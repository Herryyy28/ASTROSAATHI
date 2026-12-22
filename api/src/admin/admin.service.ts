import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import { UserProfile } from '../database/entities/profile.entity';
import { AuditBlock } from '../database/entities/audit_block.entity';
import { FeedbackItem } from '../database/entities/feedback_item.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { FestivalItem } from '../database/entities/festival_item.entity';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { ContentReport } from '../database/entities/content_report.entity';
import { BlockchainService } from '../database/services/blockchain.service';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserProfile)
    private readonly profileRepo: Repository<UserProfile>,
    @InjectRepository(AuditBlock)
    private readonly auditRepo: Repository<AuditBlock>,
    @InjectRepository(FeedbackItem)
    private readonly feedbackRepo: Repository<FeedbackItem>,
    @InjectRepository(AppConfigEntity)
    private readonly appConfigRepo: Repository<AppConfigEntity>,
    @InjectRepository(FestivalItem)
    private readonly festivalRepo: Repository<FestivalItem>,
    @InjectRepository(SubscriptionOrder)
    private readonly orderRepo: Repository<SubscriptionOrder>,
    @InjectRepository(ContentReport)
    private readonly reportRepo: Repository<ContentReport>,
    private readonly blockchainService: BlockchainService,
  ) { }

  private escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private escapeCsvCell(value: unknown): string {
    let s = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  private escapeSql(value: unknown): string {
    return String(value ?? '').replace(/'/g, "''");
  }

  async logEvent(dto: {
    actionType: string;
    userId: string;
    userEmail?: string;
    phoneNumber?: string;
    name?: string;
    authProvider?: string;
    details?: any;
  }) {
    const block = await this.blockchainService.recordBlock(dto.actionType, {
      userId: dto.userId,
      email: dto.userEmail || '',
      phoneNumber: dto.phoneNumber || '',
      name: dto.name || '',
      authProvider: dto.authProvider || '',
      details: dto.details || {},
      loggedAt: new Date().toISOString(),
    });

    let user = await this.userRepo.findOne({ where: { firebaseUid: dto.userId } });
    const now = new Date();
    if (!user) {
      user = this.userRepo.create({
        firebaseUid: dto.userId,
        email: dto.userEmail?.trim() || null,
        phoneNumber: dto.phoneNumber?.trim() || null,
        displayName: dto.name?.trim() || null,
        authProvider: (
          dto.authProvider || (dto.phoneNumber ? 'PHONE' : 'GOOGLE')
        ).toUpperCase(),
        role: 'USER',
        status: 'ACTIVE',
        lastLoginAt: now,
      });
      await this.userRepo.save(user);
    } else {
      if (dto.userEmail?.trim()) user.email = dto.userEmail.trim();
      if (dto.phoneNumber?.trim()) user.phoneNumber = dto.phoneNumber.trim();
      if (dto.name?.trim()) user.displayName = dto.name.trim();
      if (dto.authProvider?.trim()) {
        user.authProvider = dto.authProvider.trim().toUpperCase();
      }
      user.lastLoginAt = now;
      await this.userRepo.save(user);
    }

    return { success: true, blockIndex: block.blockIndex, hash: block.hash };
  }

  async getDashboardStats() {
    const users = await this.userRepo.find({ relations: ['profiles'] });
    const totalProfiles = await this.profileRepo.count();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date();
    monthStart.setDate(monthStart.getDate() - 30);

    const googleUsers = users.filter((u) =>
      (u.authProvider || '').toUpperCase().includes('GOOGLE'),
    ).length;
    const phoneUsers = users.filter((u) =>
      (u.authProvider || '').toUpperCase().includes('PHONE'),
    ).length;
    const emailUsers = users.filter((u) =>
      (u.authProvider || '').toUpperCase().includes('EMAIL'),
    ).length;
    const blockedUsers = users.filter(
      (u) => (u.status || 'ACTIVE').toUpperCase() === 'BLOCKED',
    ).length;
    const activeToday = users.filter(
      (u) => u.lastLoginAt && new Date(u.lastLoginAt) >= todayStart,
    ).length;
    const active30d = users.filter(
      (u) => u.lastLoginAt && new Date(u.lastLoginAt) >= monthStart,
    ).length;
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 7);
    const completedUsers = users.filter((u) => (u.profiles?.length || 0) > 0).length;
    const profileCompletionPct =
      users.length > 0 ? Math.round((completedUsers / users.length) * 100) : 0;
    const returning7d = users.filter((u) => {
      if (!u.lastLoginAt || !u.createdAt) return false;
      const last = new Date(u.lastLoginAt);
      const created = new Date(u.createdAt);
      return last >= weekStart && last.getTime() - created.getTime() >= 86400000;
    }).length;

    return {
      totalUsers: users.length,
      googleUsers,
      phoneUsers,
      emailUsers,
      blockedUsers,
      activeToday,
      active30d,
      profileCompletionPct,
      returning7d,
      totalProfiles,
      generatedAt: new Date().toISOString(),
    };
  }

  async getAnalytics(days = 14) {
    const users = await this.userRepo.find();
    const profiles = await this.profileRepo.find();

    // Build daily buckets for the last N days
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const buckets = new Map<
      string,
      { date: string; google: number; phone: number; email: number; total: number }
    >();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, { date: key, google: 0, phone: 0, email: 0, total: 0 });
    }

    for (const u of users) {
      if (!u.createdAt) continue;
      const key = new Date(u.createdAt).toISOString().slice(0, 10);
      const bucket = buckets.get(key);
      if (!bucket) continue;
      const p = (u.authProvider || '').toUpperCase();
      if (p.includes('GOOGLE')) bucket.google++;
      else if (p.includes('PHONE')) bucket.phone++;
      else bucket.email++;
      bucket.total++;
    }

    // Aggregate top birth cities, languages, and time zones from saved profiles
    const placeCounts = new Map<string, number>();
    const cityCounts = new Map<string, number>();
    const langCounts = new Map<string, number>();
    const tzCounts = new Map<string, number>();
    for (const p of profiles) {
      const tz = (p.birthTimeZone || '5.5').trim();
      tzCounts.set(tz, (tzCounts.get(tz) || 0) + 1);
      if (p.birthCity && p.birthCity.trim()) {
        const shortCity = p.birthCity.split(',')[0].trim();
        cityCounts.set(shortCity, (cityCounts.get(shortCity) || 0) + 1);
      }
      const langKey = (p.language || 'en').toLowerCase();
      langCounts.set(langKey, (langCounts.get(langKey) || 0) + 1);
      const label =
        p.birthLatitude && p.birthLongitude
          ? `${Number(p.birthLatitude).toFixed(1)}°, ${Number(p.birthLongitude).toFixed(1)}°`
          : 'Unknown';
      if (label !== 'Unknown') {
        placeCounts.set(label, (placeCounts.get(label) || 0) + 1);
      }
    }

    const topTimeZones = Array.from(tzCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const topCities = Array.from(cityCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const langNames: Record<string, string> = {
      en: 'English',
      hi: 'Hindi (हिन्दी)',
      gu: 'Gujarati (ગુજરાતી)',
    };
    const languageSplit = Array.from(langCounts.entries())
      .map(([code, count]) => ({ name: langNames[code] || code.toUpperCase(), count }))
      .sort((a, b) => b.count - a.count);

    const topLocations = Array.from(placeCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      days,
      dailySignups: Array.from(buckets.values()),
      topTimeZones,
      topCities,
      languageSplit,
      topLocations,
    };
  }

  async getRecentActivity(limit = 50) {
    const blocks = await this.auditRepo.find({
      order: { blockIndex: 'DESC' },
      take: limit,
    });
    return {
      total: blocks.length,
      items: blocks.map((b) => ({
        blockIndex: b.blockIndex,
        actionType: b.actionType,
        dataPayload: b.dataPayload,
        hashShort: (b.hash || '').slice(0, 12),
        timestamp: b.timestamp,
      })),
    };
  }

  async listUsers(filters?: {
    search?: string;
    provider?: string;
    status?: string;
    language?: string;
    hasProfile?: string;
    city?: string;
  }) {
    const users = await this.userRepo.find({
      relations: ['profiles'],
      order: { createdAt: 'DESC' },
    });

    const search = (filters?.search || '').trim().toLowerCase();
    const provider = (filters?.provider || '').trim().toUpperCase();
    const status = (filters?.status || '').trim().toUpperCase();
    const language = (filters?.language || '').trim().toLowerCase();
    const hasProfile = (filters?.hasProfile || '').trim().toUpperCase();
    const city = (filters?.city || '').trim().toLowerCase();

    const filtered = users.filter((u) => {
      const p0 = u.profiles && u.profiles.length > 0 ? u.profiles[0] : null;
      if (provider && provider !== 'ALL') {
        if (!(u.authProvider || '').toUpperCase().includes(provider)) return false;
      }
      if (status && status !== 'ALL') {
        if ((u.status || 'ACTIVE').toUpperCase() !== status) return false;
      }
      if (language && language !== 'ALL') {
        if ((p0?.language || 'en').toLowerCase() !== language) return false;
      }
      if (hasProfile === 'YES' && !p0) return false;
      if (hasProfile === 'NO' && p0) return false;
      if (city && !(p0?.birthCity || '').toLowerCase().includes(city)) return false;
      if (search) {
        const hay = [
          u.displayName || '',
          u.email || '',
          u.phoneNumber || '',
          u.firebaseUid || '',
          u.id || '',
          p0?.birthCity || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return {
      total: filtered.length,
      users: filtered.map((u) => {
        const p0 = u.profiles && u.profiles.length > 0 ? u.profiles[0] : null;
        return {
          id: u.id,
          firebaseUid: u.firebaseUid,
          displayName: u.displayName || '',
          email: u.email || '',
          phoneNumber: u.phoneNumber || '',
          authProvider: u.authProvider || 'UNKNOWN',
          role: u.role || 'USER',
          status: u.status || 'ACTIVE',
          profilesCount: u.profiles?.length || 0,
          birthCity: p0?.birthCity || '',
          language: p0?.language || '',
          createdAt: u.createdAt,
          lastLoginAt: u.lastLoginAt,
        };
      }),
    };
  }

  async getUserDetail(id: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['profiles', 'birthProfiles'],
    });
    if (!user) throw new NotFoundException('User not found');

    return {
      id: user.id,
      firebaseUid: user.firebaseUid,
      displayName: user.displayName || '',
      email: user.email || '',
      phoneNumber: user.phoneNumber || '',
      authProvider: user.authProvider || 'UNKNOWN',
      role: user.role || 'USER',
      status: user.status || 'ACTIVE',
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt,
      profiles: (user.profiles || []).map((p) => ({
        id: p.id,
        name: p.name,
        dob: p.dob,
        birthTime: p.birthTime,
        birthCity: p.birthCity || '',
        language: p.language || 'en',
        birthLatitude: p.birthLatitude,
        birthLongitude: p.birthLongitude,
        birthTimeZone: p.birthTimeZone,
        createdAt: p.createdAt,
      })),
      birthProfiles: (user.birthProfiles || []).map((bp) => ({
        id: bp.id,
        name: bp.name,
        relation: bp.relationship,
        dob: bp.dob,
        birthTime: bp.birthTime,
        birthPlace: bp.birthPlace,
      })),
    };
  }

  async updateUserStatus(id: string, status: string, adminUid: string) {
    const normalized = String(status || '').trim().toUpperCase();
    if (normalized !== 'ACTIVE' && normalized !== 'BLOCKED') {
      throw new BadRequestException('Status must be ACTIVE or BLOCKED');
    }
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.firebaseUid === adminUid && normalized === 'BLOCKED') {
      throw new BadRequestException('You cannot block your own admin account.');
    }

    user.status = normalized;
    await this.userRepo.save(user);
    await this.blockchainService.recordBlock('ADMIN_USER_STATUS', {
      targetUserId: user.id,
      status: normalized,
      byAdminUid: adminUid,
    });
    return { success: true, id: user.id, status: user.status };
  }

  async updateUserRole(id: string, role: string, adminUid: string) {
    const normalized = String(role || '').trim().toUpperCase();
    if (normalized !== 'USER' && normalized !== 'ADMIN') {
      throw new BadRequestException('Role must be USER or ADMIN');
    }
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.firebaseUid === adminUid && normalized !== 'ADMIN') {
      throw new BadRequestException('You cannot remove your own admin role.');
    }

    user.role = normalized;
    await this.userRepo.save(user);
    await this.blockchainService.recordBlock('ADMIN_USER_ROLE', {
      targetUserId: user.id,
      role: normalized,
      byAdminUid: adminUid,
    });
    return { success: true, id: user.id, role: user.role };
  }

  async deleteUser(id: string, adminUid: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['profiles', 'birthProfiles'],
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.firebaseUid === adminUid) {
      throw new BadRequestException('You cannot delete your own admin account.');
    }

    if (user.profiles?.length) {
      await this.profileRepo.remove(user.profiles);
    }
    await this.userRepo.remove(user);
    await this.blockchainService.recordBlock('ADMIN_USER_DELETED', {
      deletedUserId: id,
      deletedEmail: user.email || '',
      byAdminUid: adminUid,
    });
    return { success: true, deletedId: id };
  }

  async exportUsersCsv(): Promise<string> {
    const { users } = await this.listUsers();
    const header = [
      'User ID',
      'Display Name',
      'Email',
      'Phone Number',
      'Auth Provider',
      'Role',
      'Status',
      'Profiles Count',
      'Created At',
      'Last Login At',
    ].join(',');

    const rows = users.map((u) =>
      [
        u.id,
        u.displayName,
        u.email,
        u.phoneNumber,
        u.authProvider,
        u.role,
        u.status,
        u.profilesCount,
        u.createdAt ? new Date(u.createdAt).toISOString() : '',
        u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : '',
      ]
        .map((c) => this.escapeCsvCell(c))
        .join(','),
    );

    return [header, ...rows].join('\n');
  }

  async exportFormattedSqlStatements(): Promise<string> {
    const users = await this.userRepo.find();
    const profiles = await this.profileRepo.find();
    const blocks = await this.auditRepo.find({ order: { blockIndex: 'ASC' } });

    let sql = `-- ASTROSAATHI ADMIN SQL EXPORT\n-- Generated At: ${new Date().toISOString()}\n\n`;
    for (const u of users) {
      sql += `INSERT INTO users (id, firebaseUid, displayName, email, phoneNumber, authProvider, role, status, createdAt) VALUES ('${this.escapeSql(u.id)}', '${this.escapeSql(u.firebaseUid)}', '${this.escapeSql(u.displayName)}', '${this.escapeSql(u.email)}', '${this.escapeSql(u.phoneNumber)}', '${this.escapeSql(u.authProvider)}', '${this.escapeSql(u.role)}', '${this.escapeSql(u.status || 'ACTIVE')}', '${u.createdAt.toISOString()}');\n`;
    }
    for (const p of profiles) {
      const dobStr = p.dob ? new Date(p.dob).toISOString() : '';
      const weightsStr = this.escapeSql(JSON.stringify(p.focusWeights || {}));
      const createdStr = p.createdAt ? new Date(p.createdAt).toISOString() : '';
      sql += `INSERT INTO user_profiles (id, name, dob, birthTime, birthLatitude, birthLongitude, birthTimeZone, focusWeights, createdAt) VALUES ('${this.escapeSql(p.id)}', '${this.escapeSql(p.name)}', '${dobStr}', '${this.escapeSql(p.birthTime)}', ${Number(p.birthLatitude || 0)}, ${Number(p.birthLongitude || 0)}, '${this.escapeSql(p.birthTimeZone)}', '${weightsStr}', '${createdStr}');\n`;
    }
    for (const b of blocks) {
      sql += `INSERT INTO audit_blocks (blockIndex, actionType, dataPayload, previousHash, hash, nonce, timestamp) VALUES (${Number(b.blockIndex)}, '${this.escapeSql(b.actionType)}', '${this.escapeSql(b.dataPayload)}', '${this.escapeSql(b.previousHash)}', '${this.escapeSql(b.hash)}', ${Number(b.nonce)}, '${b.timestamp.toISOString()}');\n`;
    }
    return sql;
  }

  async getAppConfig(): Promise<AppConfigEntity> {
    let cfg = await this.appConfigRepo.findOne({ where: { id: 'default' } });
    if (!cfg) {
      cfg = this.appConfigRepo.create({
        id: 'default',
        maintenanceEnabled: false,
        maintenanceMessage: '',
        bannerEnabled: false,
        bannerTitle: '',
        bannerBody: '',
        minAppVersion: '1.0.0',
        aiChatEnabled: false,
      });
      await this.appConfigRepo.save(cfg);
    }
    return cfg;
  }

  async updateAppConfig(
    input: Partial<AppConfigEntity>,
    adminUid: string,
  ): Promise<AppConfigEntity> {
    const cfg = await this.getAppConfig();
    if (typeof input.maintenanceEnabled === 'boolean') {
      cfg.maintenanceEnabled = input.maintenanceEnabled;
    }
    if (typeof input.maintenanceMessage === 'string') {
      cfg.maintenanceMessage = input.maintenanceMessage.trim().slice(0, 300);
    }
    if (typeof input.bannerEnabled === 'boolean') {
      cfg.bannerEnabled = input.bannerEnabled;
    }
    if (typeof input.bannerTitle === 'string') {
      cfg.bannerTitle = input.bannerTitle.trim().slice(0, 120);
    }
    if (typeof input.bannerBody === 'string') {
      cfg.bannerBody = input.bannerBody.trim().slice(0, 300);
    }
    if (typeof input.minAppVersion === 'string' && input.minAppVersion.trim()) {
      cfg.minAppVersion = input.minAppVersion.trim().slice(0, 24);
    }
    if (typeof input.aiChatEnabled === 'boolean') {
      cfg.aiChatEnabled = input.aiChatEnabled;
    }
    cfg.updatedBy = adminUid;
    await this.appConfigRepo.save(cfg);
    await this.blockchainService.recordBlock('ADMIN_APP_CONFIG', {
      maintenanceEnabled: cfg.maintenanceEnabled,
      maintenanceMessage: cfg.maintenanceMessage,
      bannerEnabled: cfg.bannerEnabled,
      bannerTitle: cfg.bannerTitle,
      bannerBody: cfg.bannerBody,
      minAppVersion: cfg.minAppVersion,
      byAdminUid: adminUid,
    });
    return cfg;
  }

  async getBannerHistory(limit = 12) {
    const blocks = await this.auditRepo.find({
      where: { actionType: 'ADMIN_APP_CONFIG' },
      order: { blockIndex: 'DESC' },
      take: limit,
    });
    return {
      total: blocks.length,
      items: blocks.map((b) => {
        let parsed: any = {};
        try {
          parsed = JSON.parse(b.dataPayload || '{}');
        } catch {}
        return {
          blockIndex: b.blockIndex,
          bannerTitle: parsed.bannerTitle || '',
          bannerBody: parsed.bannerBody || '',
          bannerEnabled: Boolean(parsed.bannerEnabled),
          maintenanceEnabled: Boolean(parsed.maintenanceEnabled),
          minAppVersion: parsed.minAppVersion || '1.0.0',
          timestamp: b.timestamp,
        };
      }),
    };
  }

  async listFestivals() {
    const items = await this.festivalRepo.find({ order: { date: 'ASC' } });
    return { total: items.length, items };
  }

  async createFestival(
    input: {
      date?: string;
      titleEn?: string;
      titleHi?: string;
      titleGu?: string;
      description?: string;
      kind?: string;
    },
    adminUid: string,
  ) {
    const date = String(input.date || '').trim();
    const titleEn = String(input.titleEn || '').trim().slice(0, 120);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !titleEn) {
      throw new BadRequestException('Valid date (YYYY-MM-DD) and titleEn are required.');
    }
    const allowedKinds = ['FESTIVAL', 'VRAT', 'EKADASHI', 'ECLIPSE'];
    const rawKind = String(input.kind || 'FESTIVAL').toUpperCase();
    const item = this.festivalRepo.create({
      date,
      titleEn,
      titleHi: String(input.titleHi || '').trim().slice(0, 120),
      titleGu: String(input.titleGu || '').trim().slice(0, 120),
      description: String(input.description || '').trim().slice(0, 400),
      kind: allowedKinds.includes(rawKind) ? rawKind : 'FESTIVAL',
    });
    await this.festivalRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_FESTIVAL_ADD', {
      festivalId: item.id,
      date: item.date,
      titleEn: item.titleEn,
      byAdminUid: adminUid,
    });
    return { success: true, item };
  }

  async listSubscriptions(status?: string) {
    const orders = await this.orderRepo.find({
      order: { createdAt: 'DESC' },
      take: 250,
    });
    const now = new Date();
    const paidOrders = orders.filter((o) => o.status === 'PAID');
    const activeSubs = paidOrders.filter(
      (o) => o.validUntil && new Date(o.validUntil) > now,
    );
    const totalRevenueInr = paidOrders.reduce(
      (sum, o) => sum + Number(o.amountInr || 0),
      0,
    );
    const planBreakdown = {
      plan_1m: paidOrders.filter((o) => o.planId === 'plan_1m').length,
      plan_3m: paidOrders.filter((o) => o.planId === 'plan_3m').length,
      plan_1y: paidOrders.filter((o) => o.planId === 'plan_1y').length,
    };

    const norm = String(status || '').trim().toUpperCase();
    const filtered =
      norm && norm !== 'ALL'
        ? orders.filter((o) => (o.status || '').toUpperCase() === norm)
        : orders;

    return {
      totalRevenueInr,
      paidCount: paidOrders.length,
      activeSubscribers: activeSubs.length,
      planBreakdown,
      total: filtered.length,
      orders: filtered.map((o) => ({
        id: o.id,
        userId: o.userId,
        userName: o.userName || '',
        userEmail: o.userEmail || '',
        userPhone: o.userPhone || '',
        planId: o.planId,
        planName: o.planName,
        amountInr: o.amountInr,
        currency: o.currency,
        durationDays: o.durationDays,
        razorpayOrderId: o.razorpayOrderId,
        razorpayPaymentId: o.razorpayPaymentId || '',
        paymentMethod: o.paymentMethod || '',
        status: o.status,
        validFrom: o.validFrom,
        validUntil: o.validUntil,
        createdAt: o.createdAt,
      })),
    };
  }

  async deleteFestival(id: string, adminUid: string) {
    const item = await this.festivalRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Festival not found');
    await this.festivalRepo.remove(item);
    await this.blockchainService.recordBlock('ADMIN_FESTIVAL_DELETE', {
      festivalId: id,
      titleEn: item.titleEn,
      byAdminUid: adminUid,
    });
    return { success: true, deletedId: id };
  }

  async updateFestival(
    id: string,
    input: {
      date?: string;
      titleEn?: string;
      titleHi?: string;
      titleGu?: string;
      description?: string;
      kind?: string;
    },
    adminUid: string,
  ) {
    const item = await this.festivalRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Festival not found');
    if (input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
      item.date = input.date.trim();
    }
    if (typeof input.titleEn === 'string' && input.titleEn.trim()) {
      item.titleEn = input.titleEn.trim().slice(0, 120);
    }
    if (typeof input.titleHi === 'string') item.titleHi = input.titleHi.trim().slice(0, 120);
    if (typeof input.titleGu === 'string') item.titleGu = input.titleGu.trim().slice(0, 120);
    if (typeof input.description === 'string') {
      item.description = input.description.trim().slice(0, 400);
    }
    if (typeof input.kind === 'string') {
      const k = input.kind.toUpperCase();
      if (['FESTIVAL', 'VRAT', 'EKADASHI', 'ECLIPSE'].includes(k)) item.kind = k;
    }
    await this.festivalRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_FESTIVAL_UPDATE', {
      festivalId: id,
      titleEn: item.titleEn,
      byAdminUid: adminUid,
    });
    return { success: true, item };
  }

  async seedFestivals2027(adminUid: string) {
    const seed = [
      { date: '2027-01-14', kind: 'FESTIVAL', titleEn: 'Makar Sankranti / Uttarayan', titleHi: 'मकर संक्रांति', titleGu: 'ઉત્તરાયણ', description: 'Sun enters Capricorn (Makara); auspicious charity & kite festival.' },
      { date: '2027-01-26', kind: 'FESTIVAL', titleEn: 'Republic Day', titleHi: 'गणतंत्र दिवस', titleGu: 'પ્રજાસત્તાક દિવસ', description: 'India national observance.' },
      { date: '2027-02-11', kind: 'FESTIVAL', titleEn: 'Vasant Panchami', titleHi: 'वसंत पंचमी', titleGu: 'વસંત પંચમી', description: 'Dedicated to Goddess Saraswati, learning & new beginnings.' },
      { date: '2027-03-06', kind: 'FESTIVAL', titleEn: 'Maha Shivratri', titleHi: 'महाशिवरात्रि', titleGu: 'મહાશિવરાત્રી', description: 'Night-long vigil & Nishita Kaal worship of Lord Shiva.' },
      { date: '2027-03-22', kind: 'FESTIVAL', titleEn: 'Holi (Dhulandi)', titleHi: 'होली', titleGu: 'હોળી / ધુળેટી', description: 'Festival of colors celebrating the arrival of spring.' },
      { date: '2027-04-07', kind: 'FESTIVAL', titleEn: 'Gudi Padwa / Chaitra Navratri Begins', titleHi: 'चैत्र नवरात्रि प्रारंभ', titleGu: 'ચૈત્ર નવરાત્રી પ્રારંભ', description: 'Hindu Lunar New Year & nine-day Goddess worship.' },
      { date: '2027-04-15', kind: 'FESTIVAL', titleEn: 'Ram Navami', titleHi: 'राम नवमी', titleGu: 'રામ નવમી', description: 'Birth anniversary of Lord Rama (Madhyahna Muhurat).' },
      { date: '2027-05-09', kind: 'FESTIVAL', titleEn: 'Akshaya Tritiya', titleHi: 'अक्षय तृतीया', titleGu: 'અક્ષય તૃતીયા', description: 'Abujh Muhurat — auspicious all day for investments & gold.' },
      { date: '2027-07-18', kind: 'FESTIVAL', titleEn: 'Guru Purnima', titleHi: 'गुरु पूर्णिमा', titleGu: 'ગુરુ પૂર્ણિમા', description: 'Honoring spiritual teachers & mentors.' },
      { date: '2027-08-17', kind: 'FESTIVAL', titleEn: 'Raksha Bandhan', titleHi: 'रक्षाबंधन', titleGu: 'રક્ષાબંધન', description: 'Sacred bond between siblings; check Bhadra timings.' },
      { date: '2027-08-25', kind: 'FESTIVAL', titleEn: 'Janmashtami', titleHi: 'जन्माष्टमी', titleGu: 'જન્માષ્ટમી', description: 'Birth of Lord Krishna (Nishita Puja at midnight).' },
      { date: '2027-09-04', kind: 'FESTIVAL', titleEn: 'Ganesh Chaturthi', titleHi: 'गणेश चतुर्थी', titleGu: 'ગણેશ ચતુર્થી', description: 'Arrival of Lord Ganesha — auspicious new ventures.' },
      { date: '2027-10-01', kind: 'FESTIVAL', titleEn: 'Sharad Navratri Begins', titleHi: 'शरद नवरात्रि प्रारंभ', titleGu: 'શરદ નવરાત્રી પ્રારંભ', description: 'Ghatasthapana & nine nights of Garba / Durga Puja.' },
      { date: '2027-10-10', kind: 'FESTIVAL', titleEn: 'Dussehra (Vijayadashami)', titleHi: 'दशहरा', titleGu: 'દશેરા', description: 'Victory of good over evil; auspicious Vijay Muhurat.' },
      { date: '2027-10-29', kind: 'FESTIVAL', titleEn: 'Diwali (Lakshmi Puja)', titleHi: 'दीपावली', titleGu: 'દિવાળી', description: 'Festival of Lights — Pradosh Kaal Lakshmi-Ganesha Puja.' },
    ];
    let added = 0;
    for (const s of seed) {
      const exists = await this.festivalRepo.findOne({
        where: { date: s.date, titleEn: s.titleEn },
      });
      if (!exists) {
        await this.festivalRepo.save(this.festivalRepo.create(s));
        added++;
      }
    }
    await this.blockchainService.recordBlock('ADMIN_FESTIVAL_SEED_2027', {
      added,
      byAdminUid: adminUid,
    });
    return { success: true, added };
  }

  async grantProPass(userId: string, durationDays: number, adminUid: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const days = Math.min(Math.max(Math.round(Number(durationDays) || 30), 1), 3650);
    const now = new Date();
    const validUntil = new Date(now.getTime() + days * 86400000);
    const order = this.orderRepo.create({
      userId: user.firebaseUid,
      userEmail: user.email || '',
      userPhone: user.phoneNumber || '',
      userName: user.displayName || '',
      planId: 'admin_grant',
      planName: `Admin Grant (${days}d Pro)`,
      amountInr: 0,
      currency: 'INR',
      durationDays: days,
      razorpayOrderId: `grant_${Date.now()}_${user.id.slice(0, 6)}`,
      razorpayPaymentId: `admin_${adminUid.slice(0, 8)}`,
      paymentMethod: 'ADMIN_GRANT',
      status: 'PAID',
      validFrom: now,
      validUntil,
    });
    await this.orderRepo.save(order);
    await this.blockchainService.recordBlock('ADMIN_GRANT_PRO', {
      targetUserId: user.id,
      days,
      validUntil: validUntil.toISOString(),
      byAdminUid: adminUid,
    });
    return { success: true, order };
  }

  async revokeProPass(userId: string, adminUid: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const active = await this.orderRepo.find({
      where: { userId: user.firebaseUid, status: 'PAID' },
    });
    const now = new Date();
    let revoked = 0;
    for (const o of active) {
      if (o.validUntil && new Date(o.validUntil) > now) {
        o.validUntil = now;
        await this.orderRepo.save(o);
        revoked++;
      }
    }
    await this.blockchainService.recordBlock('ADMIN_REVOKE_PRO', {
      targetUserId: user.id,
      revoked,
      byAdminUid: adminUid,
    });
    return { success: true, revoked };
  }

  async exportSubscriptionsCsv(): Promise<string> {
    const { orders } = await this.listSubscriptions('ALL');
    const header = [
      'Order ID',
      'User Name',
      'Email',
      'Mobile',
      'Plan ID',
      'Plan Name',
      'Amount (INR)',
      'Status',
      'Payment Method',
      'Razorpay Order ID',
      'Razorpay Payment ID',
      'Valid Until',
      'Purchased At',
    ].join(',');
    const rows = orders.map((o) =>
      [
        o.id,
        o.userName,
        o.userEmail,
        o.userPhone,
        o.planId,
        o.planName,
        o.amountInr,
        o.status,
        o.paymentMethod,
        o.razorpayOrderId,
        o.razorpayPaymentId,
        o.validUntil ? new Date(o.validUntil).toISOString() : '',
        o.createdAt ? new Date(o.createdAt).toISOString() : '',
      ]
        .map((c) => this.escapeCsvCell(c))
        .join(','),
    );
    return [header, ...rows].join('\n');
  }

  async submitContentReport(input: {
    userId: string;
    userEmail?: string;
    source?: string;
    reason?: string;
    excerpt?: string;
  }) {
    const excerpt = String(input.excerpt || '').trim().slice(0, 1500);
    if (!excerpt) {
      throw new BadRequestException('Report excerpt is required.');
    }
    const lower = excerpt.toLowerCase();
    const highRiskWords = ['suicide', 'self-harm', 'die', 'death', 'cancer', 'cure', 'lawsuit', 'kill'];
    const medRiskWords = ['guarantee', 'lottery', 'invest all', 'divorce', 'curse', 'black magic', 'medicine'];
    const aiRiskLevel = highRiskWords.some((w) => lower.includes(w))
      ? 'HIGH'
      : medRiskWords.some((w) => lower.includes(w))
        ? 'MEDIUM'
        : 'LOW';
    const aiTriageNote =
      aiRiskLevel === 'HIGH'
        ? 'Potential safety/health/death wording — review promptly and tighten guardrails.'
        : aiRiskLevel === 'MEDIUM'
          ? 'Possible absolute claim or sensitive advice — verify prompt tone.'
          : 'Routine quality or accuracy feedback — safe to review in batch.';

    const item = this.reportRepo.create({
      userId: input.userId || null,
      userEmail: input.userEmail?.trim() || null,
      source: String(input.source || 'AI_REPLY').slice(0, 40),
      reason: String(input.reason || 'Inaccurate or unsafe').slice(0, 120),
      excerpt,
      status: 'OPEN',
      aiRiskLevel,
      aiTriageNote,
    });
    await this.reportRepo.save(item);
    return { success: true, id: item.id };
  }

  async listContentReports(status?: string) {
    const items = await this.reportRepo.find({
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const norm = String(status || '').trim().toUpperCase();
    const filtered =
      norm && norm !== 'ALL'
        ? items.filter((i) => (i.status || 'OPEN').toUpperCase() === norm)
        : items;
    return { total: filtered.length, items: filtered };
  }

  async updateContentReportStatus(id: string, status: string, adminUid: string) {
    const norm = String(status || '').trim().toUpperCase();
    if (!['OPEN', 'REVIEWED', 'DISMISSED'].includes(norm)) {
      throw new BadRequestException('Status must be OPEN, REVIEWED, or DISMISSED');
    }
    const item = await this.reportRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Report not found');
    item.status = norm;
    await this.reportRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_CONTENT_REPORT', {
      reportId: id,
      status: norm,
      byAdminUid: adminUid,
    });
    return { success: true, id: item.id, status: item.status };
  }

  async submitFeedback(input: {
    userId: string;
    userEmail?: string;
    category?: string;
    cityName?: string;
    message?: string;
  }) {
    const allowedCats = ['CITY_REQUEST', 'BUG', 'FESTIVAL', 'OTHER'];
    const rawCat = String(input.category || 'OTHER').toUpperCase();
    const category = allowedCats.includes(rawCat) ? rawCat : 'OTHER';
    const message = String(input.message || '').trim().slice(0, 1200);
    if (!message) {
      throw new BadRequestException('Feedback message is required.');
    }
    const item = this.feedbackRepo.create({
      userId: input.userId || null,
      userEmail: input.userEmail?.trim() || null,
      category,
      cityName: input.cityName?.trim().slice(0, 200) || null,
      message,
      status: 'OPEN',
    });
    await this.feedbackRepo.save(item);
    return { success: true, id: item.id };
  }

  async listFeedback(status?: string) {
    const items = await this.feedbackRepo.find({
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const norm = String(status || '').trim().toUpperCase();
    const filtered =
      norm && norm !== 'ALL'
        ? items.filter((i) => (i.status || 'OPEN').toUpperCase() === norm)
        : items;
    return { total: filtered.length, items: filtered };
  }

  async updateFeedbackStatus(id: string, status: string, adminUid: string) {
    const norm = String(status || '').trim().toUpperCase();
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(norm)) {
      throw new BadRequestException('Status must be OPEN, IN_PROGRESS, or RESOLVED');
    }
    const item = await this.feedbackRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Feedback item not found');
    item.status = norm;
    await this.feedbackRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_FEEDBACK_STATUS', {
      feedbackId: item.id,
      status: norm,
      byAdminUid: adminUid,
    });
    return { success: true, id: item.id, status: item.status };
  }

  async renderAdminDashboardHtml(filters?: {
    search?: string;
    provider?: string;
  }): Promise<string> {
    const stats = await this.getDashboardStats();
    const { users } = await this.listUsers(filters);
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>AstroSaathi Admin</title></head><body><h1>AstroSaathi Admin API</h1><p>Users: ${stats.totalUsers} (Filtered: ${users.length}). Use <a href="https://astrosaathi-5eeba.web.app">https://astrosaathi-5eeba.web.app</a> for the full console.</p></body></html>`;
  }
}
