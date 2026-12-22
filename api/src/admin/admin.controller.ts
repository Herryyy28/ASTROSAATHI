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

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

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
  async getActivity(@Query('limit') limit?: string) {
    const parsedLimit = Math.min(Math.max(parseInt(limit || '50', 10) || 50, 1), 200);
    return this.adminService.getRecentActivity(parsedLimit);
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
  ) {
    return this.adminService.listUsers({
      search,
      provider,
      status,
      language,
      hasProfile,
      city,
    });
  }

  /// Full user detail + saved birth profiles for the User Detail Drawer
  @Get('users/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async getUserDetail(@Param('id') id: string) {
    return this.adminService.getUserDetail(id);
  }

  /// Suspend / reactivate a user account
  @Patch('users/:id/status')
  @UseGuards(AuthGuard, AdminGuard)
  async updateUserStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.adminService.updateUserStatus(id, body?.status, req.user.uid);
  }

  /// Switch user role (USER <-> ADMIN)
  @Patch('users/:id/role')
  @UseGuards(AuthGuard, AdminGuard)
  async updateUserRole(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { role: string },
  ) {
    return this.adminService.updateUserRole(id, body?.role, req.user.uid);
  }

  /// Delete user and their associated profiles (Play Store compliance)
  @Delete('users/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async deleteUser(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteUser(id, req.user.uid);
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
    return this.adminService.updateFeedbackStatus(id, body?.status, req.user.uid);
  }

  /// Remote App Config & Festival/Maintenance Banner controls
  @Put('app-config')
  @UseGuards(AuthGuard, AdminGuard)
  async updateAppConfig(@Req() req: any, @Body() body: any) {
    return this.adminService.updateAppConfig(body || {}, req.user.uid);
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
    return this.adminService.grantProPass(id, body?.days ?? 30, req.user.uid);
  }

  @Delete('users/:id/revoke-pro')
  @UseGuards(AuthGuard, AdminGuard)
  async revokePro(@Req() req: any, @Param('id') id: string) {
    return this.adminService.revokeProPass(id, req.user.uid);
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
      req.user.uid,
    );
  }

  /// Festival & Vrat Calendar Manager CRUD
  @Post('festivals')
  @UseGuards(AuthGuard, AdminGuard)
  async createFestival(@Req() req: any, @Body() body: any) {
    return this.adminService.createFestival(body || {}, req.user.uid);
  }

  @Patch('festivals/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async updateFestival(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.adminService.updateFestival(id, body || {}, req.user.uid);
  }

  @Post('festivals/seed-2027')
  @UseGuards(AuthGuard, AdminGuard)
  async seedFestivals2027(@Req() req: any) {
    return this.adminService.seedFestivals2027(req.user.uid);
  }

  @Delete('festivals/:id')
  @UseGuards(AuthGuard, AdminGuard)
  async deleteFestival(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteFestival(id, req.user.uid);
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
