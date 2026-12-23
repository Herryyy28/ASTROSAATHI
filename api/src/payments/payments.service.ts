import {
  Injectable,
  BadRequestException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import * as crypto from 'crypto';
import * as https from 'https';
import { BlockchainService } from '../database/services/blockchain.service';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';

export interface SubscriptionPlanDef {
  id: string;
  name: string;
  amountInr: number;
  durationDays: number;
  badge: string;
  features: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanDef[] = [
  {
    id: 'plan_1m',
    name: '1 Month Ad-Free & AI',
    amountInr: 49,
    durationDays: 30,
    badge: 'Starter',
    features: ['Zero Ads', 'Unlimited AI AstroBaba Chats', 'Cloud Family Backup'],
  },
  {
    id: 'plan_3m',
    name: '3 Months Ad-Free & AI',
    amountInr: 129,
    durationDays: 90,
    badge: 'Popular',
    features: ['Zero Ads', 'Unlimited AI AstroBaba Chats', 'Priority Kundli & Match PDFs'],
  },
  {
    id: 'plan_1y',
    name: '1 Year Pro Ad-Free & AI',
    amountInr: 499,
    durationDays: 365,
    badge: 'Best Value',
    features: ['Zero Ads for 1 Full Year', 'Unlimited AI AstroBaba Chats', 'All Reports & Match Cards'],
  },
];

export const ONE_TIME_PACKS: SubscriptionPlanDef[] = [
  {
    id: 'pack_ai_5',
    name: '5 AI Question Pack',
    amountInr: 19,
    durationDays: 365,
    badge: 'One-Time',
    features: ['5 Extra AI Chats', 'No Auto-Pay', 'Never Expires'],
  },
  {
    id: 'pdf_varshaphal_2027',
    name: '2027 Year-Ahead PDF',
    amountInr: 49,
    durationDays: 365,
    badge: 'One-Time',
    features: ['Full 12-Month Forecast', 'AI Executive Summary', 'Print & Share'],
  },
  {
    id: 'pdf_marriage_match',
    name: 'Marriage Compatibility PDF',
    amountInr: 79,
    durationDays: 365,
    badge: 'One-Time',
    features: ['36-Point Gun Milan', 'Dosha Analysis', 'AI Compatibility Summary'],
  },
];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly keyId: string;
  private readonly keySecret: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly blockchainService: BlockchainService,
    @InjectRepository(SubscriptionOrder)
    private readonly orderRepo: Repository<SubscriptionOrder>,
    @InjectRepository(AppConfigEntity)
    private readonly appConfigRepo: Repository<AppConfigEntity>,
  ) {
    this.keyId = this.configService.get<string>('RAZORPAY_KEY_ID', '');
    this.keySecret = this.configService.get<string>('RAZORPAY_KEY_SECRET', '');
    if (!this.keyId || !this.keySecret) {
      this.logger.warn(
        'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not set — live order creation disabled until configured.',
      );
    }
  }

  private async getLivePlans(): Promise<{ plans: SubscriptionPlanDef[]; freeAiChatLimit: number }> {
    let p1 = 49;
    let p3 = 129;
    let p12 = 499;
    let freeAiChatLimit = 3;
    try {
      const cfg = await this.appConfigRepo.findOne({ where: { id: 'default' } });
      if (cfg) {
        if (cfg.plan1mInr > 0) p1 = cfg.plan1mInr;
        if (cfg.plan3mInr > 0) p3 = cfg.plan3mInr;
        if (cfg.plan1yInr > 0) p12 = cfg.plan1yInr;
        if (cfg.aiFreeDailyLimit >= 0) freeAiChatLimit = cfg.aiFreeDailyLimit;
      }
    } catch (_) { }
    const plans = SUBSCRIPTION_PLANS.map((p) => {
      if (p.id === 'plan_1m') return { ...p, amountInr: p1 };
      if (p.id === 'plan_3m') return { ...p, amountInr: p3 };
      if (p.id === 'plan_1y') return { ...p, amountInr: p12 };
      return p;
    });
    return { plans, freeAiChatLimit };
  }

  async getPlans() {
    const { plans, freeAiChatLimit } = await this.getLivePlans();
    return {
      currency: 'INR',
      razorpayConfigured: Boolean(this.keyId && this.keySecret),
      freeAiChatLimit,
      plans,
      oneTimePacks: ONE_TIME_PACKS,
    };
  }

  private async findPlan(planId?: string): Promise<SubscriptionPlanDef> {
    const { plans } = await this.getLivePlans();
    const plan = [...plans, ...ONE_TIME_PACKS].find((p) => p.id === planId);
    if (!plan) {
      throw new BadRequestException(
        'Invalid planId. Choose plan_1m, plan_3m, plan_1y, pack_ai_5, pdf_varshaphal_2027, or pdf_marriage_match.',
      );
    }
    return plan;
  }

  /// Creates a REAL Razorpay Order with server-enforced LIVE pricing from Admin AppConfig.
  async createOrder(
    planId: string,
    user: { uid: string; email?: string; phoneNumber?: string; name?: string },
  ) {
    const plan = await this.findPlan(planId);
    if (!this.keyId || !this.keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay keys are not configured on the server yet. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Render Environment.',
      );
    }

    const amountInPaise = plan.amountInr * 100;
    const receipt = `astro_${plan.id}_${Date.now()}`;

    try {
      const orderData = await this.callRazorpayAPI('/v1/orders', {
        amount: amountInPaise,
        currency: 'INR',
        receipt,
        notes: {
          planId: plan.id,
          planName: plan.name,
          userId: user.uid,
          userEmail: user.email || '',
          app: 'AstroSaathi',
        },
      });

      const record = this.orderRepo.create({
        userId: user.uid,
        userEmail: user.email || '',
        userPhone: user.phoneNumber || '',
        userName: user.name || '',
        planId: plan.id,
        planName: plan.name,
        amountInr: plan.amountInr,
        currency: 'INR',
        durationDays: plan.durationDays,
        razorpayOrderId: orderData.id,
        status: 'CREATED',
      });
      await this.orderRepo.save(record);

      await this.blockchainService.recordBlock('PAYMENT_ORDER_CREATED', {
        orderId: orderData.id,
        planId: plan.id,
        amountInr: plan.amountInr,
        userId: user.uid,
        userEmail: user.email || '',
        actorUid: user.uid,
        actorEmail: user.email || '',
        summary: `Started Razorpay checkout for ${plan.name} (₹${plan.amountInr})`,
      });

      return {
        success: true,
        data: {
          orderId: orderData.id,
          keyId: this.keyId,
          amountPaise: amountInPaise,
          amountInr: plan.amountInr,
          currency: 'INR',
          planId: plan.id,
          planName: plan.name,
          durationDays: plan.durationDays,
        },
      };
    } catch (error: any) {
      const msg = error?.message || String(error);
      this.logger.error(`Razorpay order creation failed: ${msg}`);
      throw new BadRequestException(`Failed to create Razorpay order: ${msg}`);
    }
  }

  /// Verifies Razorpay HMAC-SHA256 signature using timingSafeEqual and activates subscription in Postgres.
  async verifyPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
    user: { uid: string; email?: string; phoneNumber?: string; name?: string },
  ) {
    if (!orderId || !paymentId || !signature) {
      throw new BadRequestException('Missing payment verification parameters.');
    }
    if (!this.keySecret) {
      throw new ServiceUnavailableException(
        'Server RAZORPAY_KEY_SECRET is not configured.',
      );
    }

    const order = await this.orderRepo.findOne({
      where: { razorpayOrderId: orderId },
    });
    if (!order) {
      throw new BadRequestException('Order not found.');
    }
    if (order.userId !== user.uid) {
      throw new BadRequestException('Order does not belong to this user.');
    }
    if (order.status === 'PAID') {
      return {
        success: true,
        alreadyVerified: true,
        validUntil: order.validUntil,
        planId: order.planId,
        planName: order.planName,
      };
    }

    const expectedHex = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'hex');
    const expBuf = Buffer.from(expectedHex, 'hex');
    const isValid =
      sigBuf.length === expBuf.length &&
      sigBuf.length > 0 &&
      crypto.timingSafeEqual(sigBuf, expBuf);

    if (!isValid) {
      order.status = 'FAILED';
      await this.orderRepo.save(order);
      await this.blockchainService.recordBlock('PAYMENT_SIGNATURE_MISMATCH', {
        orderId,
        paymentId,
        userId: user.uid,
        actorUid: user.uid,
        actorEmail: user.email || '',
        summary: `Payment signature verification failed for order ${orderId}`,
      });
      throw new BadRequestException('Invalid Razorpay signature.');
    }

    let method: string | null = null;
    try {
      const details = await this.callRazorpayAPI(
        `/v1/payments/${paymentId}`,
        null,
        'GET',
      );
      method = details?.method || null;
    } catch { }

    const now = new Date();
    const validUntil = new Date(now.getTime() + order.durationDays * 86400000);
    order.razorpayPaymentId = paymentId;
    order.paymentMethod = method;
    order.status = 'PAID';
    order.validFrom = now;
    order.validUntil = validUntil;
    if (user.email) order.userEmail = user.email;
    if (user.phoneNumber) order.userPhone = user.phoneNumber;
    if (user.name) order.userName = user.name;
    await this.orderRepo.save(order);

    await this.blockchainService.recordBlock('PAYMENT_VERIFIED_SUCCESS', {
      orderId,
      paymentId,
      planId: order.planId,
      amountInr: order.amountInr,
      userId: user.uid,
      userEmail: order.userEmail,
      actorUid: user.uid,
      actorEmail: order.userEmail || '',
      validUntil: validUntil.toISOString(),
      summary: `Completed ₹${order.amountInr} payment for ${order.planName}`,
    });

    return {
      success: true,
      planId: order.planId,
      planName: order.planName,
      amountInr: order.amountInr,
      validFrom: now.toISOString(),
      validUntil: validUntil.toISOString(),
    };
  }

  /// Returns the user's current active entitlement & purchase history.
  async getMySubscription(userId: string) {
    const now = new Date();
    const active = await this.orderRepo.findOne({
      where: { userId, status: 'PAID', validUntil: MoreThan(now) },
      order: { validUntil: 'DESC' },
    });
    const history = await this.orderRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    return {
      isPremium: Boolean(active),
      adFree: Boolean(active),
      unlimitedAiChat: Boolean(active),
      activePlanId: active?.planId || null,
      activePlanName: active?.planName || 'Free Plan',
      validUntil: active?.validUntil || null,
      orders: history.map((o) => ({
        id: o.id,
        planId: o.planId,
        planName: o.planName,
        amountInr: o.amountInr,
        status: o.status,
        razorpayOrderId: o.razorpayOrderId,
        razorpayPaymentId: o.razorpayPaymentId,
        validUntil: o.validUntil,
        createdAt: o.createdAt,
      })),
    };
  }

  async getLedger(userId: string) {
    const sub = await this.getMySubscription(userId);
    return { success: true, ...sub };
  }

  private callRazorpayAPI(
    path: string,
    payload: any,
    method: 'POST' | 'GET' = 'POST',
  ): Promise<any> {
    return new Promise((resolve, reject) => {
      const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
        'base64',
      );
      const dataStr = payload ? JSON.stringify(payload) : '';
      const options: https.RequestOptions = {
        hostname: 'api.razorpay.com',
        port: 443,
        path,
        method,
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(dataStr) } : {}),
        },
      };

      const req = https.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body || '{}');
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
              resolve(parsed);
            } else {
              reject(
                new Error(
                  parsed?.error?.description ||
                  `Razorpay HTTP ${res.statusCode}`,
                ),
              );
            }
          } catch {
            reject(new Error('Invalid JSON response from Razorpay'));
          }
        });
      });

      req.on('error', reject);
      if (payload) req.write(dataStr);
      req.end();
    });
  }
}
