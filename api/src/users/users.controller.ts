import { Controller, Post, Get, Delete, Body, Req, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('sync')
  async syncUser(@Req() req: any, @Body() body: any) {
    const tokenProvider = String(req.user?.signInProvider || '');
    let provider = 'GOOGLE';
    if (typeof body?.authProvider === 'string' && body.authProvider.trim()) {
      provider = body.authProvider.trim().toUpperCase();
    } else if (tokenProvider === 'phone') {
      provider = 'PHONE';
    } else if (tokenProvider === 'password') {
      provider = 'EMAIL_PASSWORD';
    } else if (tokenProvider === 'google.com') {
      provider = 'GOOGLE';
    }

    const user = await this.usersService.findOrCreateUser({
      firebaseUid: req.user.uid,
      email: req.user.email || body?.email,
      phoneNumber: req.user.phoneNumber || body?.phoneNumber,
      displayName: req.user.name || body?.displayName,
      authProvider: provider,
    });
    return { success: true, data: user };
  }

  @Post('profile')
  async updateProfile(@Req() req: any, @Body() profileData: any) {
    const profile = await this.usersService.upsertProfile(req.user.uid, profileData);
    return { success: true, data: profile };
  }

  @Get('profile')
  async getProfile(@Req() req: any) {
    const profile = await this.usersService.getProfile(req.user.uid);
    return { success: true, data: profile };
  }

  /// Full account snapshot (user info + primary profile + family birth profiles) for two-way app sync
  @Get('me')
  async getFullAccount(@Req() req: any) {
    const data = await this.usersService.getFullAccountState(req.user.uid);
    return { success: true, ...data };
  }

  /// Play Store compliant self-service account & data deletion
  @Delete('me')
  async deleteMyAccount(@Req() req: any) {
    return this.usersService.deleteUserByFirebaseUid(req.user.uid);
  }
}
