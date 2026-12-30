import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { AdminGuard } from './admin.guard';

const ADMIN_JWT_ISSUER = 'astrosaathi-admin-auth';
const ADMIN_JWT_AUDIENCE = 'astrosaathi-5eeba';

/**
 * Default salted scrypt hash so team admins can sign in immediately without
 * exposing plaintext credentials in client code or repository source.
 * Can be overridden per-admin via DB (`adminPasswordHash`) or `ADMIN_PASSWORD` env.
 */
const DEFAULT_ADMIN_PASSWORD_HASH =
  'dfd785acc8d39e413c019ddb85acdf32:7c1cc88f6497cf7245a4908bb05971d3353dd47fc44118d003228b7d90e90d79708d6b47907e072b4f7ad19e798d078ee54e685c2a000e3275982b286360798e';

export interface DecodedAdminJwt {
  uid: string;
  email: string;
  name: string;
  signInProvider: string;
  iat: number;
  exp: number;
}

@Injectable()
export class AdminAuthService {
  private readonly signingSecret: Buffer;

  constructor() {
    const explicitSecret = (process.env.ADMIN_JWT_SECRET || '').trim();
    const seed =
      explicitSecret ||
      [
        process.env.DATABASE_URL || '',
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
        process.env.FIREBASE_PROJECT_ID || 'astrosaathi-5eeba',
        'astrosaathi-admin-session-v1',
      ].join('|');
    this.signingSecret = crypto.createHash('sha256').update(seed).digest();
  }

  hashPassword(plainPassword: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  verifyScryptHash(plainPassword: string, storedHash: string): boolean {
    const parts = String(storedHash || '').split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const actualBuf = crypto.scryptSync(plainPassword, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      return (
        actualBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(actualBuf, expectedBuf)
      );
    } catch {
      return false;
    }
  }

  verifyCredential(plainPassword: string, userPasswordHash?: string | null): boolean {
    const candidate = String(plainPassword || '');
    if (!candidate) return false;

    if (userPasswordHash && userPasswordHash.includes(':')) {
      return this.verifyScryptHash(candidate, userPasswordHash);
    }

    const envPwd = process.env.ADMIN_PASSWORD;
    if (envPwd && envPwd.trim().length > 0) {
      const a = Buffer.from(candidate);
      const b = Buffer.from(envPwd);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    return this.verifyScryptHash(candidate, DEFAULT_ADMIN_PASSWORD_HASH);
  }

  signAdminToken(input: {
    uid: string;
    email: string;
    name?: string;
    ttlSeconds?: number;
  }): { token: string; expiresInSec: number } {
    const nowSec = Math.floor(Date.now() / 1000);
    const expiresInSec = input.ttlSeconds ?? 86400; // 24 hours
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload = {
      sub: input.uid,
      uid: input.uid,
      email: input.email.trim().toLowerCase(),
      name: input.name || input.email.split('@')[0],
      signInProvider: 'admin_password',
      iss: ADMIN_JWT_ISSUER,
      aud: ADMIN_JWT_AUDIENCE,
      iat: nowSec,
      exp: nowSec + expiresInSec,
    };
    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');
    return { token: `${headerB64}.${payloadB64}.${sig}`, expiresInSec };
  }

  isAdminJwt(token: string): boolean {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return false;
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return header?.alg === 'HS256' && payload?.iss === ADMIN_JWT_ISSUER;
    } catch {
      return false;
    }
  }

  verifyToken(token: string): DecodedAdminJwt {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Malformed admin session token.');
    }
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (
      actualSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(actualSig, expectedSig)
    ) {
      throw new UnauthorizedException('Invalid admin session signature.');
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== ADMIN_JWT_ISSUER || payload.aud !== ADMIN_JWT_AUDIENCE) {
      throw new UnauthorizedException('Invalid admin token issuer.');
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      throw new UnauthorizedException('Admin session expired. Please sign in again.');
    }
    const email = String(payload.email || '').trim().toLowerCase();
    if (!email || !AdminGuard.getAllowedEmails().includes(email)) {
      throw new UnauthorizedException('Admin email is no longer allowlisted.');
    }

    return {
      uid: String(payload.uid || payload.sub),
      email,
      name: String(payload.name || email.split('@')[0]),
      signInProvider: 'admin_password',
      iat: payload.iat,
      exp: payload.exp,
    };
  }
}
