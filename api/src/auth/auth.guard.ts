import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { FirebaseService } from './firebase.service';
import { AdminAuthService } from './admin-auth.service';

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(
    private readonly firebaseService: FirebaseService,
    private readonly adminAuthService: AdminAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or malformed Authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Missing authentication token');
    }

    try {
      if (this.adminAuthService.isAdminJwt(token)) {
        const decodedAdmin = this.adminAuthService.verifyToken(token);
        request.user = {
          uid: decodedAdmin.uid,
          email: decodedAdmin.email,
          phoneNumber: '',
          name: decodedAdmin.name,
          signInProvider: decodedAdmin.signInProvider,
        };
        return true;
      }

      const decodedToken = await this.firebaseService.verifyToken(token);
      request.user = {
        uid: decodedToken.uid,
        email: decodedToken.email || '',
        phoneNumber: decodedToken.phone_number || '',
        name: decodedToken.name || '',
        signInProvider: decodedToken.firebase?.sign_in_provider || '',
      };
      return true;
    } catch (error: any) {
      const reason = error?.code || error?.message || 'unknown';
      this.logger.warn(
        `Token verification failed: ${String(reason).slice(0, 120)}`,
      );
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException(
        `Invalid or expired authentication token (${FirebaseService.initMode === 'cert' || FirebaseService.initMode === 'public_certs' ? 'verify_failed' : FirebaseService.initMode})`,
      );
    }
  }
}
