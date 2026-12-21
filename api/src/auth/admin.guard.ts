import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/**
 * Restricts admin routes strictly to verified admin accounts.
 * Configure via environment variables in api/.env (never commit real values):
 *   ADMIN_EMAILS=owner@example.com,admin2@example.com
 *   ADMIN_UIDS=firebaseUid1,firebaseUid2
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.uid) {
      throw new ForbiddenException('Admin access requires authentication.');
    }

    const adminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const adminUids = (process.env.ADMIN_UIDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const email = String(user.email || '').trim().toLowerCase();
    const uid = String(user.uid || '').trim();

    const isAllowed =
      (uid && adminUids.includes(uid)) ||
      (email && adminEmails.includes(email));

    if (!isAllowed) {
      throw new ForbiddenException(
        'Access denied. Only configured admin accounts can view this dashboard.',
      );
    }

    return true;
  }
}
