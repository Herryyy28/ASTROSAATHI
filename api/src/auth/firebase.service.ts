import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';

@Injectable()
export class FirebaseService {
  private readonly logger = new Logger(FirebaseService.name);

  constructor() {
    if (!admin.apps.length) {
      try {
        const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
        if (rawJson && rawJson.trim().startsWith('{')) {
          const parsed = JSON.parse(rawJson);
          admin.initializeApp({
            credential: admin.credential.cert(parsed),
          });
          this.logger.log(
            'Firebase Admin initialized from FIREBASE_SERVICE_ACCOUNT_JSON.',
          );
        } else {
          admin.initializeApp({
            credential: admin.credential.applicationDefault(),
          });
          this.logger.log(
            'Firebase Admin initialized from application default credentials.',
          );
        }
      } catch (error) {
        this.logger.error('Failed to initialize Firebase Admin', error);
      }
    }
  }

  async verifyToken(token: string): Promise<admin.auth.DecodedIdToken> {
    return admin.auth().verifyIdToken(token);
  }
}
