import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard } from '../auth/admin.guard';
import { AuthGuard } from '../auth/auth.guard';
import { GrowthOpsService } from './growth_ops.service';

@Controller()
export class GrowthOpsController {
  constructor(private readonly growth: GrowthOpsService) {}

  // ── Public / User endpoints ─────────────────────────────────────────
  @Get('pricing')
  getPublicPricing() {
    return this.growth.getPricing();
  }

  @Get('active-banner')
  getActiveBanner() {
    return this.growth.getActiveBanner();
  }

  /// Public read-only feed of recent broadcast campaigns for the in-app Bell Inbox.
  @Get('notifications/feed')
  getPublicNotificationFeed() {
    return this.growth.listCampaigns();
  }

  @Post('promos/redeem')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(AuthGuard)
  redeemPromo(@Req() req: any, @Body() body: { code?: string }) {
    return this.growth.redeemPromo(req.user.uid, req.user.email || '', body?.code || '');
  }

  @Get('referral/me')
  @UseGuards(AuthGuard)
  myReferral(@Req() req: any) {
    return this.growth.getOrCreateReferral(req.user.uid);
  }

  @Post('referral/apply')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(AuthGuard)
  applyReferral(@Req() req: any, @Body() body: { code?: string }) {
    return this.growth.applyReferral(req.user.uid, body?.code || '');
  }

  @Post('ai/pdf-summary')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @UseGuards(AuthGuard)
  pdfSummary(@Body() body: any) {
    return this.growth.generatePdfSummary(body || {});
  }

  // ── Admin Growth & Ops endpoints ────────────────────────────────────
  @Get('admin/pricing')
  @UseGuards(AuthGuard, AdminGuard)
  getAdminPricing() {
    return this.growth.getPricing();
  }

  @Patch('admin/pricing')
  @UseGuards(AuthGuard, AdminGuard)
  updatePricing(@Req() req: any, @Body() body: any) {
    return this.growth.updatePricing(req.user?.email || 'admin', body);
  }

  @Get('admin/promos')
  @UseGuards(AuthGuard, AdminGuard)
  listPromos() {
    return this.growth.listPromos();
  }

  @Post('admin/promos')
  @UseGuards(AuthGuard, AdminGuard)
  createPromo(@Req() req: any, @Body() body: any) {
    return this.growth.createPromo(body, req.user?.email || req.user?.uid || 'admin');
  }

  @Patch('admin/promos/:id')
  @UseGuards(AuthGuard, AdminGuard)
  togglePromo(@Req() req: any, @Param('id') id: string, @Body() body: { active: boolean }) {
    return this.growth.togglePromo(id, body?.active !== false, req.user?.email || req.user?.uid || 'admin');
  }

  @Delete('admin/promos/:id')
  @UseGuards(AuthGuard, AdminGuard)
  deletePromo(@Req() req: any, @Param('id') id: string) {
    return this.growth.deletePromo(id, req.user?.email || req.user?.uid || 'admin');
  }

  @Get('admin/funnel')
  @UseGuards(AuthGuard, AdminGuard)
  getFunnel() {
    return this.growth.getFunnel();
  }

  @Get('admin/subscriptions/abandoned')
  @UseGuards(AuthGuard, AdminGuard)
  listAbandoned() {
    return this.growth.listAbandonedOrders();
  }

  @Post('admin/subscriptions/:orderId/grant-trial')
  @UseGuards(AuthGuard, AdminGuard)
  grantTrial(@Req() req: any, @Param('orderId') orderId: string) {
    return this.growth.grantRecoveryTrial(orderId, req.user?.email || req.user?.uid || 'admin');
  }

  @Patch('admin/users/:id/crm')
  @UseGuards(AuthGuard, AdminGuard)
  updateCrm(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { adminNotes?: string; adminTags?: string },
  ) {
    return this.growth.updateUserCrm(id, body || {}, req.user?.email || req.user?.uid || 'admin');
  }

  @Get('admin/banners')
  @UseGuards(AuthGuard, AdminGuard)
  listBanners() {
    return this.growth.listBanners();
  }

  @Post('admin/banners')
  @UseGuards(AuthGuard, AdminGuard)
  createBanner(@Req() req: any, @Body() body: any) {
    return this.growth.createBanner(req.user?.email || 'admin', body);
  }

  @Delete('admin/banners/:id')
  @UseGuards(AuthGuard, AdminGuard)
  deleteBanner(@Req() req: any, @Param('id') id: string) {
    return this.growth.deleteBanner(id, req.user?.email || req.user?.uid || 'admin');
  }

  @Get('admin/notifications/campaigns')
  @UseGuards(AuthGuard, AdminGuard)
  listCampaigns() {
    return this.growth.listCampaigns();
  }

  @Post('admin/notifications/broadcast')
  @UseGuards(AuthGuard, AdminGuard)
  broadcast(@Req() req: any, @Body() body: any) {
    return this.growth.broadcastNotification(req.user?.email || 'admin', body);
  }

  @Delete('admin/notifications/campaigns/:id')
  @UseGuards(AuthGuard, AdminGuard)
  deleteCampaign(@Req() req: any, @Param('id') id: string) {
    return this.growth.deleteCampaign(id, req.user?.email || req.user?.uid || 'admin');
  }
}
