import { Module, Global } from '@nestjs/common';
import { FirebaseService } from './firebase.service';
import { AdminAuthService } from './admin-auth.service';
import { AuthGuard } from './auth.guard';

@Global()
@Module({
  providers: [FirebaseService, AdminAuthService, AuthGuard],
  exports: [FirebaseService, AdminAuthService, AuthGuard],
})
export class AuthModule {}
