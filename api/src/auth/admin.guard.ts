import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { User } from '../database/entities/user.entity';

/**
 * Restricts admin routes strictly to verified admin accounts.
 * Access is granted if:
 * 1) Verified email is in `ADMIN_EMAILS` env var (comma-separated), OR
 * 2) Verified UID is in `ADMIN_UIDS` env var (comma-separated), OR
 * 3) Database `users` row has `role = 'ADMIN'` and `status != 'BLOCKED'`.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    @Optional() @InjectDataSource() private readonly dataSource?: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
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

    if (
      (uid && adminUids.includes(uid)) ||
      (email && adminEmails.includes(email))
    ) {
      return true;
    }

    // Also allow active co-admins promoted via Admin Panel ("Make Admin")
    if (this.dataSource?.isInitialized) {
      try {
        const repo = this.dataSource.getRepository(User);
        const dbUser = await repo.findOne({
          where: uid ? { firebaseUid: uid } : { email },
        });
        if (dbUser && dbUser.role === 'ADMIN' && dbUser.status !== 'BLOCKED') {
          return true;
        }
      } catch (_) {}
    }

    throw new ForbiddenException(
      'Access denied. Only configured admin accounts can view this dashboard.',
    );
  }
}
