import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/**
 * Strictly restricts ALL admin routes to the configured owner allowlist ONLY.
 * No database role escalation can bypass this check.
 *
 * Configure in Render Environment:
 *   ADMIN_EMAILS=prajapatiherry05@gmail.com,chetanbavaliya420@gmail.com
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private static readonly DEFAULT_ALLOWED_EMAILS = [
    'prajapatiherry05@gmail.com',
    'chetanbavaliya420@gmail.com',
  ];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.uid) {
      throw new ForbiddenException('Admin access requires authentication.');
    }

    const envEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const adminEmails =
      envEmails.length > 0 ? envEmails : AdminGuard.DEFAULT_ALLOWED_EMAILS;

    const adminUids = (process.env.ADMIN_UIDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const email = String(user.email || '').trim().toLowerCase();
    const uid = String(user.uid || '').trim();

    const isAllowed =
      (email && adminEmails.includes(email)) ||
      (uid && adminUids.includes(uid));

    if (!isAllowed) {
      throw new ForbiddenException(
        'Access denied. Only authorized owner accounts can access the Admin Panel.',
      );
    }

    return true;
  }
}
