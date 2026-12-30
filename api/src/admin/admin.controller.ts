import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Header,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { Throttle } from '@nestjs/throttler';

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /// Direct Email + Password login for allowlisted team admins (returns signed Admin JWT)
  @Post('auth/login')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async loginWithPassword(
    @Body() body: { email?: string; password?: string },
  ) {
    return this.adminService.loginAdminWithPassword(
      body?.email || '',
      body?.password || '',
    );
  }

  /// Change the currently signed-in admin's password cleanly
  @Post('auth/change-password')
  @UseGuards(AuthGuard, AdminGuard)
  async changePassword(
    @Req() req: any,
    @Body() body: { currentPassword?: string; newPassword?: string },
  ) {
    return this.adminService.changeAdminPassword(
      { uid: req.user.uid, email: req.user.email },
      body?.currentPassword || '',
      body?.newPassword || '',
    );
  }

  /// Event logger called by authenticated client upon sign-in/up/payments
  @Post('log-event')
  @UseGuards(AuthGuard)
  async logEvent(
    @Req() req: any,
    @Body()
    dto: {
      actionType: string;
      userEmail?: string;
      phoneNumber?: string;
      name?: string;
      authProvider?: string;
      details?: any;
    },
  ) {
    return this.adminService.logEvent({
      actionType: dto.actionType,
      userId: req.user.uid,
      userEmail: req.user.email || dto.userEmail || '',
      phoneNumber: req.user.phoneNumber || dto.phoneNumber || '',
      name: req.user.name || dto.name || '',
      authProvider: dto.authProvider || '',
      details: dto.details,
    });
  }

  /// Admin KPI stats (protected by AdminGuard)
  @Get('stats')
  @UseGuards(AuthGuard, AdminGuard)
  async getStats() {
    return this.adminService.getDashboardStats();
  }

  /// Authorized founder / team admin allowlist & recent session status
  @Get('team')
  @UseGuards(AuthGuard, AdminGuard)
  async getTeam() {
    return this.adminService.getAdminTeamStatus();
  }

  /// Record explicit Admin Panel Enter / Exit session lifecycle events
  @Post('session-event')
  @UseGuards(AuthGuard, AdminGuard)
  async recordSessionEvent(
    @Req() req: any,
    @Body()
    body: {
      event?: string;
      reason?: string;
      tab?: string;
      tabsVisited?: string[];
      sessionDurationSec?: number;
      pageUrl?: string;
    },
  ) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip = String(
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]) ||
        req.ip ||
        '',
    ).trim();
    const userAgent = String(req.headers?.['user-agent'] || '');
    return this.adminService.recordAdminSessionEvent(
      { uid: req.user.uid, email: req.user.email },
      { ...body, ip, userAgent },
    );
  }

  /// Growth & city/provider analytics (7d or 30d)
  @Get('analytics')
  @UseGuards(AuthGuard, AdminGuard)
  async getAnalytics(@Query('days') days?: string) {
    const parsedDays = Math.min(Math.max(parseInt(days || '14', 10) || 14, 7), 90);
    return this.adminService.getAnalytics(parsedDays);
  }

  /// Recent audit/activity log entries
  @Get('activity')
  @UseGuards(AuthGuard, AdminGuard)
  async getActivity(
    @Query('limit') limit?: string,
    @Query('actionType') actionType?: string,
    @Query('search') search?: string,
  ) {
    const parsedLimit = Math.min(Math.max(parseInt(limit || '100', 10) || 100, 1), 250);
    return this.adminService.getRecentActivity(parsedLimit, { actionType, search });
  }

  /// Filtered user list JSON API
  @Get('users')
  @UseGuards(AuthGuard, AdminGuard)
  async listUsers(
    @Query('search') search?: string,
    @Query('provider') provider?: string,
    @Query('status') status?: string,
    @Query('language') language?: string,
    @Query('hasProfile') hasProfile?: string,
    @Query('city') city?: string,
    @Query('plan') plan?: string,
  ) {
    return this.adminService.listUsers({
      search,
      provider,
      status,
      language,
      hasProfile,
      city,
      plan,
    });
  }

  /// Full user detail + saved birth profiles + subscriptions + recent logs
  @Get('users/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async getUserDetail(@Param('id') id: string) {
    return this.adminService.getUserDetail(id);
  }

  /// Edit core user account fields directly from Admin Panel
  @Patch('users/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async updateUserDetails(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.adminService.updateUserDetails(id, body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Create primary birth profile from Admin Panel
  @Post('users/:id/profiles')
  @UseGuards(AuthGuard, AdminGuard)
  async createUserProfileByAdmin(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.adminService.upsertUserProfileByAdmin(id, null, body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Edit primary birth profile from Admin Panel
  @Patch('users/:id/profiles/:profileId')
  @UseGuards(AuthGuard, AdminGuard)
  async updateUserProfileByAdmin(
    @Req() req: any,
    @Param('id') id: string,
    @Param('profileId') profileId: string,
    @Body() body: any,
  ) {
    return this.adminService.upsertUserProfileByAdmin(id, profileId, body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Edit saved family birth profile from Admin Panel
  @Patch('users/:id/birth-profiles/:bpId')
  @UseGuards(AuthGuard, AdminGuard)
  async updateFamilyProfileByAdmin(
    @Req() req: any,
    @Param('id') id: string,
    @Param('bpId') bpId: string,
    @Body() body: any,
  ) {
    return this.adminService.updateFamilyProfileByAdmin(id, bpId, body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Suspend / reactivate a user account
  @Patch('users/:id/status')
  @UseGuards(AuthGuard, AdminGuard)
  async updateUserStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.adminService.updateUserStatus(id, body?.status, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Switch user role (USER <-> ADMIN)
  @Patch('users/:id/role')
  @UseGuards(AuthGuard, AdminGuard)
  async updateUserRole(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { role: string },
  ) {
    return this.adminService.updateUserRole(id, body?.role, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Delete user and their associated profiles (Play Store compliance)
  @Delete('users/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async deleteUser(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteUser(id, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Feedback & Request-a-City inbox
  @Get('feedback')
  @UseGuards(AuthGuard, AdminGuard)
  async listFeedback(@Query('status') status?: string) {
    return this.adminService.listFeedback(status);
  }

  @Patch('feedback/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async updateFeedbackStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.adminService.updateFeedbackStatus(id, body?.status, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Remote App Config & Festival/Maintenance Banner controls
  @Put('app-config')
  @UseGuards(AuthGuard, AdminGuard)
  async updateAppConfig(@Req() req: any, @Body() body: any) {
    return this.adminService.updateAppConfig(body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Banner / Config history log (reusable announcements)
  @Get('banner-history')
  @UseGuards(AuthGuard, AdminGuard)
  async getBannerHistory() {
    return this.adminService.getBannerHistory(12);
  }

  /// Subscriptions & Razorpay revenue ledger
  @Get('subscriptions')
  @UseGuards(AuthGuard, AdminGuard)
  async listSubscriptions(@Query('status') status?: string) {
    return this.adminService.listSubscriptions(status);
  }

  @Get('subscriptions/export-csv')
  @UseGuards(AuthGuard, AdminGuard)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="astrosaathi-subscriptions.csv"')
  async exportSubscriptionsCsv() {
    return this.adminService.exportSubscriptionsCsv();
  }

  /// Manual Pro Pass grant/revoke for beta testers & support
  @Post('users/:id/grant-pro')
  @UseGuards(AuthGuard, AdminGuard)
  async grantPro(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { days?: number },
  ) {
    return this.adminService.grantProPass(id, body?.days ?? 30, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  @Delete('users/:id/revoke-pro')
  @UseGuards(AuthGuard, AdminGuard)
  async revokePro(@Req() req: any, @Param('id') id: string) {
    return this.adminService.revokeProPass(id, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// AI / Content Safety Moderation Queue (Play Store AI policy)
  @Get('content-reports')
  @UseGuards(AuthGuard, AdminGuard)
  async listContentReports(@Query('status') status?: string) {
    return this.adminService.listContentReports(status);
  }

  @Patch('content-reports/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async updateContentReportStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.adminService.updateContentReportStatus(
      id,
      body?.status,
      { uid: req.user.uid, email: req.user.email },
    );
  }

  /// Festival & Vrat Calendar Manager CRUD
  @Post('festivals')
  @UseGuards(AuthGuard, AdminGuard)
  async createFestival(@Req() req: any, @Body() body: any) {
    return this.adminService.createFestival(body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  @Patch('festivals/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async updateFestival(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.adminService.updateFestival(id, body || {}, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  @Post('festivals/seed-2027')
  @UseGuards(AuthGuard, AdminGuard)
  async seedFestivals2027(@Req() req: any) {
    return this.adminService.seedFestivals2027(req.user.email || req.user.uid);
  }

  @Delete('festivals/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async deleteFestival(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteFestival(id, {
      uid: req.user.uid,
      email: req.user.email,
    });
  }

  /// Safe CSV export of registered users
  @Get('export-csv')
  @UseGuards(AuthGuard, AdminGuard)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="astrosaathi-users.csv"')
  async exportCsv() {
    return this.adminService.exportUsersCsv();
  }

  /// Legacy SQL dump (non-production + AdminGuard only)
  @Get('export-sql')
  @UseGuards(AuthGuard, AdminGuard)
  @Header('Content-Type', 'text/plain; charset=utf-8')
  async exportSql() {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException(
        'SQL Export is disabled in production environment',
      );
    }
    return this.adminService.exportFormattedSqlStatements();
  }

  /// Legacy HTML sheet routes (kept for backwards compatibility)
  @Get('dashboard')
  @UseGuards(AuthGuard, AdminGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  async getDashboard(
    @Query('search') search?: string,
    @Query('provider') provider?: string,
  ) {
    return this.adminService.renderAdminDashboardHtml({ search, provider });
  }

  @Get('developer-sheet')
  @UseGuards(AuthGuard, AdminGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  async getDeveloperSheet(
    @Query('search') search?: string,
    @Query('provider') provider?: string,
  ) {
    return this.adminService.renderAdminDashboardHtml({ search, provider });
  }
}
