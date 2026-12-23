import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

@Injectable()
export class FirebaseService {
  private readonly logger = new Logger(FirebaseService.name);
  public static initMode: 'cert' | 'public_certs' | 'error' = 'public_certs';
  public static initError = '';

  private readonly projectId: string;
  private cachedCerts: Record<string, string> = {};
  private certsExpireAt = 0;

  constructor() {
    this.projectId = process.env.FIREBASE_PROJECT_ID || 'astrosaathi-5eeba';

    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (rawJson && rawJson.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(rawJson.trim());
        // Only use cert() when a real service-account private key JSON is supplied.
        if (
          parsed.type === 'service_account' &&
          typeof parsed.private_key === 'string' &&
          typeof parsed.client_email === 'string'
        ) {
          parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
          if (!admin.apps.length) {
            admin.initializeApp({
              credential: admin.credential.cert(parsed),
              projectId: parsed.project_id || this.projectId,
            });
          }
          FirebaseService.initMode = 'cert';
          FirebaseService.initError = '';
          this.logger.log(
            `Firebase Admin initialized via cert for project: ${parsed.project_id || this.projectId}`,
          );
          return;
        }
        // User may have accidentally pasted google-services.json — fall back safely to public certs!
        this.logger.warn(
          'FIREBASE_SERVICE_ACCOUNT_JSON is not a service_account private key; using keyless Google public-cert verification.',
        );
      } catch (error: any) {
        this.logger.warn(
          `Could not parse FIREBASE_SERVICE_ACCOUNT_JSON (${String(error?.message || error).slice(0, 80)}); using keyless Google public-cert verification.`,
        );
      }
    }

    FirebaseService.initMode = 'public_certs';
    FirebaseService.initError = '';
    this.logger.log(
      `Firebase ID token verification initialized via Google public x509 certs for project: ${this.projectId}`,
    );
  }

  async verifyToken(token: string): Promise<admin.auth.DecodedIdToken> {
    if (FirebaseService.initMode === 'cert' && admin.apps.length) {
      return admin.auth().verifyIdToken(token);
    }
    return this.verifyWithGooglePublicCerts(token);
  }

  /**
   * Cryptographically verifies a Firebase RS256 ID token against Google's
   * official public x509 certificates (no private service-account key required).
   * Follows: https://firebase.google.com/docs/auth/admin/verify-id-tokens
   */
  private async verifyWithGooglePublicCerts(
    token: string,
  ): Promise<admin.auth.DecodedIdToken> {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Malformed JWT token');
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8'),
    );
    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    );

    if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
      throw new Error('Invalid token header algorithm or key id');
    }

    const certs = await this.getGooglePublicCerts(header.kid);
    const certPem = certs[header.kid];
    if (!certPem) {
      throw new Error(`Unknown Firebase signing key id: ${header.kid}`);
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signature = Buffer.from(signatureB64, 'base64url');
    if (!verifier.verify(certPem, signature)) {
      throw new Error('Invalid token signature');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIssuer = `https://securetoken.google.com/${this.projectId}`;

    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      throw new Error('Token has expired');
    }
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) {
      throw new Error('Token issued-at time is invalid');
    }
    if (payload.aud !== this.projectId) {
      throw new Error(`Invalid token audience: ${payload.aud}`);
    }
    if (payload.iss !== expectedIssuer) {
      throw new Error(`Invalid token issuer: ${payload.iss}`);
    }
    if (
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      payload.sub.length > 128
    ) {
      throw new Error('Invalid token subject');
    }
    if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 120) {
      throw new Error('Invalid token auth_time');
    }

    return {
      ...payload,
      uid: payload.sub,
    } as admin.auth.DecodedIdToken;
  }

  private async getGooglePublicCerts(
    requiredKid?: string,
  ): Promise<Record<string, string>> {
    const now = Date.now();
    if (
      now < this.certsExpireAt &&
      (!requiredKid || this.cachedCerts[requiredKid])
    ) {
      return this.cachedCerts;
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(GOOGLE_CERTS_URL, {
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          throw new Error(`Failed to fetch Google public certs (${res.status})`);
        }
        const certs = (await res.json()) as Record<string, string>;
        const cc = res.headers.get('cache-control') || '';
        const maxAgeMatch = cc.match(/max-age=(\d+)/i);
        const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;

        this.cachedCerts = certs;
        this.certsExpireAt = now + maxAgeSec * 1000;
        return certs;
      } catch (err) {
        if (attempt === 1) {
          if (Object.keys(this.cachedCerts).length > 0 && (!requiredKid || this.cachedCerts[requiredKid])) {
            this.logger.warn('Using stale cached Google public certs after fetch failure.');
            return this.cachedCerts;
          }
          throw err;
        }
      }
    }
    return this.cachedCerts;
  }
}
