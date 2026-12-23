import { Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminService } from './admin.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller()
export class PublicAppController {
  constructor(private readonly adminService: AdminService) {}

  /// Public remote configuration read by the Flutter Home Screen.
  @Get('app-config')
  async getPublicAppConfig() {
    const cfg = await this.adminService.getAppConfig();
    return {
      maintenanceEnabled: cfg.maintenanceEnabled,
      maintenanceMessage: cfg.maintenanceMessage,
      bannerEnabled: cfg.bannerEnabled,
      bannerTitle: cfg.bannerTitle,
      bannerBody: cfg.bannerBody,
      minAppVersion: cfg.minAppVersion,
      aiChatEnabled: cfg.aiChatEnabled,
      updatedAt: cfg.updatedAt,
    };
  }

  /// Public festival & vrat calendar entries managed from Admin Panel.
  @Get('festivals')
  async listFestivals() {
    return this.adminService.listFestivals();
  }

  /// Authenticated user submission for Bugs, City Requests, and Festival Ideas.
  @Post('feedback')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(AuthGuard)
  async submitFeedback(
    @Req() req: any,
    @Body() body: { category?: string; cityName?: string; message?: string },
  ) {
    return this.adminService.submitFeedback({
      userId: req.user.uid,
      userEmail: req.user.email,
      category: body?.category,
      cityName: body?.cityName,
      message: body?.message,
    });
  }

  /// Play Store AI policy: report flagged AI / content response for moderation.
  @Post('reports/content')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(AuthGuard)
  async submitContentReport(
    @Req() req: any,
    @Body() body: { source?: string; reason?: string; excerpt?: string },
  ) {
    return this.adminService.submitContentReport({
      userId: req.user.uid,
      userEmail: req.user.email,
      source: body?.source,
      reason: body?.reason,
      excerpt: body?.excerpt,
    });
  }
}
