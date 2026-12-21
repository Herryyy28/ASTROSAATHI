import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';

@Injectable()
export class FirebaseService {
  private readonly logger = new Logger(FirebaseService.name);
  public static initMode: 'cert' | 'default' | 'error' = 'default';
  public static initError = '';

  constructor() {
    if (!admin.apps.length) {
      const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      try {
        if (rawJson && rawJson.trim().startsWith('{')) {
          const parsed = JSON.parse(rawJson.trim());
          // Ensure literal "\n" sequences in private_key become real newlines
          if (typeof parsed.private_key === 'string') {
            parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
          }
          admin.initializeApp({
            credential: admin.credential.cert(parsed),
            projectId: parsed.project_id || 'astrosaathi-5eeba',
          });
          FirebaseService.initMode = 'cert';
          FirebaseService.initError = '';
          this.logger.log(
            `Firebase Admin initialized via cert for project: ${parsed.project_id || 'unknown'}`,
          );
        } else {
          admin.initializeApp({
            credential: admin.credential.applicationDefault(),
            projectId: process.env.FIREBASE_PROJECT_ID || 'astrosaathi-5eeba',
          });
          FirebaseService.initMode = 'default';
          FirebaseService.initError = rawJson
            ? 'FIREBASE_SERVICE_ACCOUNT_JSON does not start with {'
            : 'FIREBASE_SERVICE_ACCOUNT_JSON is empty/missing';
          this.logger.warn(
            `Firebase Admin fell back to applicationDefault: ${FirebaseService.initError}`,
          );
        }
      } catch (error: any) {
        FirebaseService.initMode = 'error';
        FirebaseService.initError = String(error?.message || error).slice(0, 140);
        this.logger.error(
          `Failed to initialize Firebase Admin: ${FirebaseService.initError}`,
        );
      }
    }
  }

  async verifyToken(token: string): Promise<admin.auth.DecodedIdToken> {
    if (!admin.apps.length) {
      throw new Error(`Firebase Admin not initialized: ${FirebaseService.initError}`);
    }
    return admin.auth().verifyIdToken(token);
  }
}
