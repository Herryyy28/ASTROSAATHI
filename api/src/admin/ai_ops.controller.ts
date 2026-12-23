import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard } from '../auth/admin.guard';
import { AuthGuard } from '../auth/auth.guard';
import { AiOpsService } from './ai_ops.service';

@Controller()
export class AiOpsController {
  constructor(private readonly aiOps: AiOpsService) {}

  // ── Admin AI Command Center (AdminGuard protected) ──────────────────
  @Get('admin/ai/metrics')
  @UseGuards(AuthGuard, AdminGuard)
  getMetrics() {
    return this.aiOps.getAiMetrics();
  }

  @Get('admin/ai/config')
  @UseGuards(AuthGuard, AdminGuard)
  getConfig() {
    return this.aiOps.getAiConfig();
  }

  @Patch('admin/ai/config')
  @UseGuards(AuthGuard, AdminGuard)
  updateConfig(@Req() req: any, @Body() body: any) {
    return this.aiOps.updateAiConfig(req.user?.email || 'admin', body);
  }

  @Post('admin/ai/translate')
  @UseGuards(AuthGuard, AdminGuard)
  translate(@Body() body: { title?: string; body?: string }) {
    return this.aiOps.translateToRegional(body?.title || '', body?.body || '');
  }

  @Post('admin/ai/summarize-feedback')
  @UseGuards(AuthGuard, AdminGuard)
  summarizeFeedback() {
    return this.aiOps.summarizeFeedback();
  }

  @Post('admin/ai/founder-digest')
  @UseGuards(AuthGuard, AdminGuard)
  founderDigest() {
    return this.aiOps.generateFounderDigest();
  }

  @Get('admin/knowledge')
  @UseGuards(AuthGuard, AdminGuard)
  listKnowledge() {
    return this.aiOps.listKnowledgeChunks();
  }

  @Post('admin/knowledge')
  @UseGuards(AuthGuard, AdminGuard)
  addKnowledge(@Req() req: any, @Body() body: any) {
    return this.aiOps.addKnowledgeChunk(body, req.user?.email || req.user?.uid || 'admin');
  }

  @Delete('admin/knowledge/:id')
  @UseGuards(AuthGuard, AdminGuard)
  deleteKnowledge(@Req() req: any, @Param('id') id: string) {
    return this.aiOps.deleteKnowledgeChunk(id, req.user?.email || req.user?.uid || 'admin');
  }

  // ── User App AI Endpoints ───────────────────────────────────────────
  @Get('festivals/:id/guide')
  getFestivalGuide(@Param('id') id: string, @Query('lang') lang?: string) {
    return this.aiOps.getFestivalGuide(id, lang || 'en');
  }

  @Post('ai/daily-brief')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseGuards(AuthGuard)
  dailyBrief(@Body() body: any) {
    return this.aiOps.generateDailyBrief(body || {});
  }

  @Post('ai/year-heatmap')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseGuards(AuthGuard)
  yearHeatmap(@Body() body: any) {
    return this.aiOps.generateYearHeatmap(body || {});
  }

  @Post('ai/remedy-plan')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseGuards(AuthGuard)
  remedyPlan(@Body() body: any) {
    return this.aiOps.generateRemedyPlan(body || {});
  }
}
