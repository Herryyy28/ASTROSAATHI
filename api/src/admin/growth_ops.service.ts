import { createHash } from 'crypto';
import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import * as admin from 'firebase-admin';
import {
  BlockchainService,
  buildFieldDiffs,
  formatDiffSummary,
} from '../database/services/blockchain.service';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { AstroMessage } from '../database/entities/astro_message.entity';
import { BirthProfile } from '../database/entities/birth_profile.entity';
import { NotificationCampaign } from '../database/entities/notification_campaign.entity';
import { PromoCode } from '../database/entities/promo_code.entity';
import { ScheduledBanner } from '../database/entities/scheduled_banner.entity';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { User } from '../database/entities/user.entity';

@Injectable()
export class GrowthOpsService {
  private readonly geminiKey: string | null;
  private readonly geminiModel: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly blockchainService: BlockchainService,
    @InjectRepository(PromoCode) private readonly promoRepo: Repository<PromoCode>,
    @InjectRepository(ScheduledBanner) private readonly bannerRepo: Repository<ScheduledBanner>,
    @InjectRepository(NotificationCampaign) private readonly notifRepo: Repository<NotificationCampaign>,
    @InjectRepository(AppConfigEntity) private readonly configRepo: Repository<AppConfigEntity>,
    @InjectRepository(SubscriptionOrder) private readonly orderRepo: Repository<SubscriptionOrder>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(BirthProfile) private readonly birthRepo: Repository<BirthProfile>,
    @InjectRepository(AstroMessage) private readonly msgRepo: Repository<AstroMessage>,
  ) {
    const raw =
      this.configService.get<string>('GEMINI_API_KEY') ||
      this.configService.get<string>('GOOGLE_API_KEY') ||
      '';
    this.geminiKey = raw.trim().length > 10 && !raw.includes('placeholder') ? raw.trim() : null;
    this.geminiModel = this.configService.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
  }

  private async getConfig() {
    let cfg = await this.configRepo.findOne({ where: { id: 'default' } });
    if (!cfg) {
      cfg = await this.configRepo.save(this.configRepo.create({ id: 'default' }));
    }
    return cfg;
  }

  // ── Live Pricing Editor ─────────────────────────────────────────────
  async getPricing() {
    const cfg = await this.getConfig();
    const p1 = cfg.plan1mInr ?? 49;
    const p3 = cfg.plan3mInr ?? 129;
    const p12 = cfg.plan1yInr ?? 499;
    return {
      currency: 'INR',
      plan1mInr: p1,
      plan3mInr: p3,
      plan1yInr: p12,
      plans: [
        { id: 'plan_1m', name: '1 Month Ad-Free & AI', amountInr: p1, durationDays: 30, badge: 'Starter' },
        { id: 'plan_3m', name: '3 Months Ad-Free & AI', amountInr: p3, durationDays: 90, badge: 'Popular' },
        { id: 'plan_1y', name: '1 Year Pro Ad-Free & AI', amountInr: p12, durationDays: 365, badge: 'Best Value' },
      ],
    };
  }

  async updatePricing(adminEmail: string, body: any) {
    const cfg = await this.getConfig();
    const beforePricing = {
      plan1mInr: cfg.plan1mInr ?? 49,
      plan3mInr: cfg.plan3mInr ?? 129,
      plan1yInr: cfg.plan1yInr ?? 499,
    };
    if (Number.isFinite(Number(body?.plan1mInr))) {
      cfg.plan1mInr = Math.max(1, Math.min(10000, Math.round(Number(body.plan1mInr))));
    }
    if (Number.isFinite(Number(body?.plan3mInr))) {
      cfg.plan3mInr = Math.max(1, Math.min(30000, Math.round(Number(body.plan3mInr))));
    }
    if (Number.isFinite(Number(body?.plan1yInr))) {
      cfg.plan1yInr = Math.max(1, Math.min(100000, Math.round(Number(body.plan1yInr))));
    }
    cfg.updatedBy = adminEmail;
    await this.configRepo.save(cfg);

    const afterPricing = {
      plan1mInr: cfg.plan1mInr,
      plan3mInr: cfg.plan3mInr,
      plan1yInr: cfg.plan1yInr,
    };
    const changes = buildFieldDiffs(beforePricing, afterPricing, {
      plan1mInr: '1 Month Price (₹)',
      plan3mInr: '3 Months Price (₹)',
      plan1yInr: '1 Year Price (₹)',
    });

    await this.blockchainService.recordBlock('ADMIN_PRICING_UPDATED', {
      place: 'Growth & Offers → Live Pricing',
      actorEmail: adminEmail,
      before: beforePricing,
      after: afterPricing,
      changes,
      plan1mInr: cfg.plan1mInr,
      plan3mInr: cfg.plan3mInr,
      plan1yInr: cfg.plan1yInr,
      summary: formatDiffSummary(
        changes,
        `Updated live pricing: 1M ₹${cfg.plan1mInr}, 3M ₹${cfg.plan3mInr}, 1Y ₹${cfg.plan1yInr}`,
      ),
    });
    return this.getPricing();
  }

  // ── Promo Codes & Launch Coupons ────────────────────────────────────
  async listPromos() {
    const items = await this.promoRepo.find({ order: { createdAt: 'DESC' } });
    return { total: items.length, items };
  }

  async createPromo(body: any, adminEmail = 'admin') {
    const code = String(body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) throw new BadRequestException('Promo code must be at least 3 letters/digits.');
    const existing = await this.promoRepo.findOne({ where: { code } });
    if (existing) throw new BadRequestException(`Promo code ${code} already exists.`);
    const item = this.promoRepo.create({
      code,
      discountPercent: Math.max(0, Math.min(100, Math.round(Number(body?.discountPercent) || 0))),
      freeProDays: Math.max(0, Math.min(365, Math.round(Number(body?.freeProDays) || 0))),
      maxUses: Math.max(1, Math.min(100000, Math.round(Number(body?.maxUses) || 100))),
      expiresAt: body?.expiresAt ? new Date(body.expiresAt) : null,
      active: body?.active !== false,
      note: String(body?.note || '').trim().slice(0, 200),
    });
    const saved = await this.promoRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_PROMO_CREATED', {
      place: 'Growth & Offers → Promo Codes',
      actorEmail: adminEmail,
      promoId: saved.id,
      code: saved.code,
      discountPercent: saved.discountPercent,
      freeProDays: saved.freeProDays,
      maxUses: saved.maxUses,
      changes: [{ field: 'promo', label: 'Created Promo', before: '', after: saved.code }],
      summary: `Created promo ${saved.code} (${saved.freeProDays > 0 ? `${saved.freeProDays}d Pro` : `${saved.discountPercent}% off`})`,
    });
    return saved;
  }

  async togglePromo(id: string, active: boolean, adminEmail = 'admin') {
    const p = await this.promoRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Promo not found.');
    const prevActive = Boolean(p.active);
    p.active = Boolean(active);
    const saved = await this.promoRepo.save(p);
    await this.blockchainService.recordBlock('ADMIN_PROMO_TOGGLED', {
      place: 'Growth & Offers → Promo Codes',
      actorEmail: adminEmail,
      promoId: saved.id,
      code: saved.code,
      active: saved.active,
      changes: [
        {
          field: 'active',
          label: `Promo ${saved.code}`,
          before: prevActive ? 'ACTIVE' : 'PAUSED',
          after: saved.active ? 'ACTIVE' : 'PAUSED',
        },
      ],
      summary: `${saved.active ? 'Activated' : 'Paused'} promo code ${saved.code}`,
    });
    return saved;
  }

  async deletePromo(id: string, adminEmail = 'admin') {
    const p = await this.promoRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Promo not found.');
    const code = p.code;
    await this.promoRepo.remove(p);
    await this.blockchainService.recordBlock('ADMIN_PROMO_DELETED', {
      place: 'Growth & Offers → Promo Codes',
      actorEmail: adminEmail,
      promoId: id,
      code,
      changes: [{ field: 'promo', label: 'Deleted Promo', before: code, after: 'DELETED' }],
      summary: `Deleted promo code ${code}`,
    });
    return { deleted: true, id };
  }

  async redeemPromo(uid: string, email: string, rawCode: string) {
    const code = String(rawCode || '').trim().toUpperCase();
    const promo = await this.promoRepo.findOne({ where: { code } });
    if (!promo || !promo.active) throw new BadRequestException('Invalid or inactive promo code.');
    if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) {
      throw new BadRequestException('This promo code has expired.');
    }
    if (promo.usedCount >= promo.maxUses) {
      throw new BadRequestException('This promo code has reached its usage limit.');
    }
    promo.usedCount += 1;
    await this.promoRepo.save(promo);

    if (promo.freeProDays > 0) {
      const now = new Date();
      const validUntil = new Date(now.getTime() + promo.freeProDays * 86400000);
      await this.orderRepo.save(
        this.orderRepo.create({
          userId: uid,
          userEmail: email || '',
          userName: email || 'Promo User',
          planId: 'plan_promo',
          planName: `Promo ${promo.code} (${promo.freeProDays}d Pro)`,
          amountInr: 0,
          currency: 'INR',
          durationDays: promo.freeProDays,
          razorpayOrderId: `promo_${promo.code}_${Date.now()}`,
          status: 'PAID',
          paymentMethod: 'PROMO_CODE',
          validFrom: now,
          validUntil,
        }),
      );
      await this.blockchainService.recordBlock('USER_PROMO_REDEEMED', {
        actorUid: uid,
        actorEmail: email || '',
        code: promo.code,
        freeProDays: promo.freeProDays,
        summary: `Redeemed promo ${promo.code} for ${promo.freeProDays}d free Pro`,
      });
      return {
        ok: true,
        type: 'FREE_PRO',
        freeProDays: promo.freeProDays,
        validUntil,
        message: `Unlocked ${promo.freeProDays} free Pro days!`,
      };
    }
    await this.blockchainService.recordBlock('USER_PROMO_REDEEMED', {
      actorUid: uid,
      actorEmail: email || '',
      code: promo.code,
      discountPercent: promo.discountPercent,
      summary: `Validated discount promo ${promo.code} (${promo.discountPercent}% off)`,
    });
    return {
      ok: true,
      type: 'DISCOUNT',
      discountPercent: promo.discountPercent,
      message: `Code ${promo.code} gives ${promo.discountPercent}% off!`,
    };
  }

  // ── Onboarding Funnel & Drop-Off Metrics ────────────────────────────
  async getFunnel() {
    const [signedIn, mobileRows, birthRows, aiUsersRows, checkoutRows, paidRows] = await Promise.all([
      this.userRepo.count(),
      this.userRepo.createQueryBuilder('u').where("u.phoneNumber IS NOT NULL AND u.phoneNumber != ''").getCount(),
      this.birthRepo.createQueryBuilder('b').select('COUNT(DISTINCT b.userId)', 'cnt').getRawOne(),
      this.msgRepo.createQueryBuilder('m').select('COUNT(DISTINCT m.userId)', 'cnt').getRawOne(),
      this.orderRepo.createQueryBuilder('o').select('COUNT(DISTINCT o.userId)', 'cnt').getRawOne(),
      this.orderRepo.createQueryBuilder('o').where("o.status = 'PAID'").select('COUNT(DISTINCT o.userId)', 'cnt').getRawOne(),
    ]);
    const steps = [
      { label: 'Signed In (Google / Email)', count: signedIn },
      { label: 'Mobile OTP Verified', count: mobileRows },
      { label: 'Birth Profile Saved', count: Number(birthRows?.cnt || 0) },
      { label: 'Used AI Chat', count: Number(aiUsersRows?.cnt || 0) },
      { label: 'Started Checkout', count: Number(checkoutRows?.cnt || 0) },
      { label: 'Paid / Pro Subscriber', count: Number(paidRows?.cnt || 0) },
    ];
    return { steps };
  }

  // ── Abandoned / Failed Checkout Recovery ────────────────────────────
  async listAbandonedOrders() {
    const cutoff = new Date(Date.now() - 15 * 60 * 1000);
    const all = await this.orderRepo.find({ order: { createdAt: 'DESC' }, take: 100 });
    const items = all.filter(
      (o) =>
        o.status === 'FAILED' ||
        (o.status === 'CREATED' && new Date(o.createdAt) < cutoff),
    );
    return { total: items.length, items };
  }

  async grantRecoveryTrial(orderId: string, adminEmail = 'admin') {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found.');
    const now = new Date();
    const validUntil = new Date(now.getTime() + 3 * 86400000);
    const trial = this.orderRepo.create({
      userId: order.userId,
      userEmail: order.userEmail,
      userPhone: order.userPhone,
      userName: order.userName,
      planId: 'plan_recovery_trial',
      planName: '3-Day Recovery Trial',
      amountInr: 0,
      currency: 'INR',
      durationDays: 3,
      razorpayOrderId: `recovery_${Date.now()}_${order.id.slice(0, 6)}`,
      status: 'PAID',
      paymentMethod: 'ADMIN_RECOVERY',
      validFrom: now,
      validUntil,
    });
    const saved = await this.orderRepo.save(trial);
    await this.blockchainService.recordBlock('ADMIN_RECOVERY_TRIAL_GRANTED', {
      actorEmail: adminEmail,
      targetUserId: order.userId,
      targetEmail: order.userEmail || '',
      originalOrderId: order.id,
      summary: `Granted 3-day recovery trial to ${order.userEmail || order.userName || order.userId}`,
    });
    return saved;
  }

  // ── Mini-CRM Notes & Tags ───────────────────────────────────────────
  async updateUserCrm(
    userId: string,
    body: { adminNotes?: string; adminTags?: string },
    adminEmail = 'admin',
  ) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');
    const beforeCrm = {
      adminTags: user.adminTags || '',
      adminNotes: user.adminNotes || '',
    };
    if (typeof body?.adminNotes === 'string') user.adminNotes = body.adminNotes.trim().slice(0, 2000);
    if (typeof body?.adminTags === 'string') user.adminTags = body.adminTags.trim().slice(0, 240);
    await this.userRepo.save(user);
    const afterCrm = {
      adminTags: user.adminTags || '',
      adminNotes: user.adminNotes || '',
    };
    const changes = buildFieldDiffs(beforeCrm, afterCrm, {
      adminTags: 'CRM Tags',
      adminNotes: 'CRM Notes',
    });
    await this.blockchainService.recordBlock('ADMIN_USER_CRM_UPDATED', {
      place: 'Users → CRM Notes & Tags',
      actorEmail: adminEmail,
      targetUserId: user.id,
      targetEmail: user.email || '',
      before: beforeCrm,
      after: afterCrm,
      changes,
      adminTags: user.adminTags || '',
      summary: formatDiffSummary(
        changes,
        `Updated CRM notes/tags for ${user.displayName || user.email || user.id}`,
      ),
    });
    return { id: user.id, adminNotes: user.adminNotes, adminTags: user.adminTags };
  }

  // ── Scheduled Banners & History ─────────────────────────────────────
  async listBanners() {
    const items = await this.bannerRepo.find({ order: { startsAt: 'DESC' } });
    return { total: items.length, items };
  }

  async getActiveBanner() {
    const now = new Date();
    const active = await this.bannerRepo.findOne({
      where: {
        active: true,
        startsAt: LessThanOrEqual(now),
        endsAt: MoreThanOrEqual(now),
      },
      order: { startsAt: 'DESC' },
    });
    return { active: active || null };
  }

  async createBanner(adminEmail: string, body: any) {
    const title = String(body?.title || '').trim();
    if (!title) throw new BadRequestException('Banner title is required.');
    const startsAt = body?.startsAt ? new Date(body.startsAt) : new Date();
    const endsAt = body?.endsAt ? new Date(body.endsAt) : new Date(startsAt.getTime() + 86400000 * 2);
    if (endsAt <= startsAt) throw new BadRequestException('End date must be after start date.');
    const item = this.bannerRepo.create({
      title: title.slice(0, 120),
      body: String(body?.body || '').trim().slice(0, 300),
      startsAt,
      endsAt,
      active: body?.active !== false,
      createdBy: adminEmail,
    });
    const saved = await this.bannerRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_BANNER_CREATED', {
      place: 'Growth & Offers → Scheduled Banners',
      actorEmail: adminEmail,
      bannerId: saved.id,
      title: saved.title,
      startsAt: saved.startsAt,
      endsAt: saved.endsAt,
      changes: [{ field: 'banner', label: 'Scheduled Banner', before: '', after: saved.title }],
      summary: `Scheduled banner "${saved.title}"`,
    });
    return saved;
  }

  async deleteBanner(id: string, adminEmail = 'admin') {
    const b = await this.bannerRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Banner not found.');
    const title = b.title;
    await this.bannerRepo.remove(b);
    await this.blockchainService.recordBlock('ADMIN_BANNER_DELETED', {
      place: 'Growth & Offers → Scheduled Banners',
      actorEmail: adminEmail,
      bannerId: id,
      title,
      changes: [{ field: 'banner', label: 'Deleted Banner', before: title, after: 'DELETED' }],
      summary: `Deleted scheduled banner "${title}"`,
    });
    return { deleted: true, id };
  }

  // ── Push Notification Broadcaster (FCM) ─────────────────────────────
  async listCampaigns() {
    const items = await this.notifRepo.find({ order: { createdAt: 'DESC' }, take: 40 });
    return { total: items.length, items };
  }

  async deleteCampaign(id: string, adminEmail = 'admin') {
    const c = await this.notifRepo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found.');
    const title = c.title;
    await this.notifRepo.remove(c);
    await this.blockchainService.recordBlock('ADMIN_NOTIFICATION_DELETED', {
      place: 'Growth & Offers → Push Broadcaster',
      actorEmail: adminEmail,
      campaignId: id,
      title,
      changes: [{ field: 'campaign', label: 'Deleted Broadcast', before: title, after: 'DELETED' }],
      summary: `Unpublished notification campaign "${title}"`,
    });
    return { deleted: true, id };
  }

  async broadcastNotification(adminEmail: string, body: any) {
    const title = String(body?.title || '').trim().slice(0, 120);
    const msg = String(body?.body || '').trim().slice(0, 320);
    const audience = String(body?.audience || 'ALL').toUpperCase();
    if (!title || !msg) throw new BadRequestException('Title and message are required.');

    const topicMap: Record<string, string> = {
      ALL: 'astrosaathi_all',
      EN: 'astrosaathi_en',
      HI: 'astrosaathi_hi',
      GU: 'astrosaathi_gu',
      FREE: 'astrosaathi_free',
      PRO: 'astrosaathi_pro',
    };
    const topic = topicMap[audience] || 'astrosaathi_all';

    let status = 'QUEUED_NO_CREDS';
    let note = 'Logged campaign. Real FCM send requires service-account credentials on Render (org policy currently blocks private keys).';
    try {
      if (admin.apps.length > 0 && process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim().startsWith('{')) {
        await admin.messaging().send({
          topic,
          notification: { title, body: msg },
        });
        status = 'SENT';
        note = `Dispatched to FCM topic ${topic}.`;
      }
    } catch (e: any) {
      status = 'QUEUED_NO_CREDS';
      note = `Saved to history (${e?.message || 'FCM send skipped'}).`;
    }

    const row = this.notifRepo.create({
      title,
      body: msg,
      audience,
      status,
      note: note.slice(0, 240),
      sentBy: adminEmail,
    });
    const saved = await this.notifRepo.save(row);
    await this.blockchainService.recordBlock('ADMIN_NOTIFICATION_BROADCAST', {
      place: 'Growth & Offers → Push Broadcaster',
      actorEmail: adminEmail,
      campaignId: saved.id,
      title: saved.title,
      audience: saved.audience,
      status: saved.status,
      changes: [{ field: 'broadcast', label: `Sent (${saved.audience})`, before: '', after: saved.title }],
      summary: `Broadcast "${saved.title}" to ${saved.audience} (${saved.status})`,
    });
    return saved;
  }

  // ── Family Referral Codes ───────────────────────────────────────────
  async getOrCreateReferral(firebaseUid: string) {
    let user = await this.userRepo.findOne({ where: { firebaseUid } });
    const generated =
      'AS' +
      createHash('sha256')
        .update(firebaseUid)
        .digest('hex')
        .slice(0, 6)
        .toUpperCase();
    if (!user) return { referralCode: generated, referredCount: 0, rewardSummary: 'Invite family → both get 3 ad-free days!' };
    if (!user.referralCode) {
      user.referralCode = generated;
      await this.userRepo.save(user);
    }
    const referredCount = await this.userRepo.count({ where: { referredBy: user.referralCode } });
    return {
      referralCode: user.referralCode,
      referredCount,
      rewardSummary: 'Invite family → both get 3 ad-free days!',
    };
  }

  async applyReferral(firebaseUid: string, rawCode: string) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code.startsWith('AS') || code.length < 6) {
      throw new BadRequestException('Enter a valid AstroSaathi invite code (e.g. AS1A2B3C).');
    }
    const me = await this.userRepo.findOne({ where: { firebaseUid } });
    if (!me) throw new NotFoundException('User profile not synced yet.');
    if (me.referredBy) throw new BadRequestException('You already applied a referral code.');
    if (me.referralCode === code) throw new BadRequestException('You cannot apply your own invite code.');
    const inviter = await this.userRepo.findOne({ where: { referralCode: code } });
    if (!inviter) throw new NotFoundException('Invite code not found.');
    me.referredBy = code;
    await this.userRepo.save(me);

    const now = new Date();
    const validUntil = new Date(now.getTime() + 3 * 86400000);
    for (const target of [me, inviter]) {
      await this.orderRepo.save(
        this.orderRepo.create({
          userId: target.firebaseUid,
          userEmail: target.email || '',
          userName: target.displayName || target.email || 'Referral Reward',
          planId: 'plan_referral',
          planName: 'Referral Reward (3d Ad-Free)',
          amountInr: 0,
          currency: 'INR',
          durationDays: 3,
          razorpayOrderId: `ref_${code}_${target.id.slice(0, 6)}_${Date.now()}`,
          status: 'PAID',
          paymentMethod: 'REFERRAL',
          validFrom: now,
          validUntil,
        }),
      );
    }
    await this.blockchainService.recordBlock('USER_REFERRAL_APPLIED', {
      actorUid: firebaseUid,
      actorEmail: me.email || '',
      referralCode: code,
      inviterUserId: inviter.id,
      inviterEmail: inviter.email || '',
      summary: `Applied invite code ${code} (+3d Pro for both users)`,
    });
    return { ok: true, message: 'Referral applied! Both of you unlocked 3 ad-free Pro days.' };
  }

  // ── AI Executive Summary for PDF Export ─────────────────────────────
  async generatePdfSummary(input: {
    userName?: string;
    moonSign?: string;
    ascendant?: string;
    mahadasha?: string;
  }) {
    const name = input.userName || 'Seeker';
    const prompt = `Write a polished 1-paragraph Vedic astrology executive summary (max 110 words) for a downloadable Kundli PDF report for ${name}. Lagna: ${input.ascendant || 'natal chart'}, Moon Sign: ${input.moonSign || 'natal moon'}, Mahadasha: ${input.mahadasha || 'current period'}. Focus on strengths, mindful growth, and calm encouragement.`;
    if (this.geminiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.35, maxOutputTokens: 280 },
            }),
          },
        );
        if (res.ok) {
          const data = await res.json();
          const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (txt) return { mode: 'gemini', summary: txt };
        }
      } catch (_) {}
    }
    return {
      mode: 'local',
      summary: `${name}, your Vedic chart highlights a thoughtful blend of resilience and purpose${input.ascendant ? ` guided by your ${input.ascendant}` : ''}${input.moonSign ? ` and ${input.moonSign} Moon` : ''}. Your current${input.mahadasha ? ` ${input.mahadasha}` : ''} period favors steady effort, honest relationships, and disciplined financial habits over hurried shortcuts. Prioritize auspicious Choghadiya and Abhijit windows for major beginnings, practice calm daily reflection, and review your chart transits each quarter to stay aligned with long-term growth.`,
    };
  }
}
