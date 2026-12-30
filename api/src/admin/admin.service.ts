import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import { UserProfile } from '../database/entities/profile.entity';
import { BirthProfile } from '../database/entities/birth_profile.entity';
import { AuditBlock } from '../database/entities/audit_block.entity';
import { FeedbackItem } from '../database/entities/feedback_item.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { FestivalItem } from '../database/entities/festival_item.entity';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { ContentReport } from '../database/entities/content_report.entity';
import { AdminGuard } from '../auth/admin.guard';
import { AdminAuthService } from '../auth/admin-auth.service';
import {
  BlockchainService,
  buildFieldDiffs,
  formatDiffSummary,
} from '../database/services/blockchain.service';

export interface AdminActor {
  uid: string;
  email?: string;
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserProfile)
    private readonly profileRepo: Repository<UserProfile>,
    @InjectRepository(BirthProfile)
    private readonly birthProfileRepo: Repository<BirthProfile>,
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
    private readonly adminAuthService: AdminAuthService,
  ) { }

  private static readonly UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  private assertUuid(id: string, label = 'Record') {
    if (!id || !AdminService.UUID_RE.test(String(id).trim())) {
      throw new NotFoundException(`${label} not found`);
    }
  }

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
    const actorEmail = dto.userEmail?.trim() || '';
    const block = await this.blockchainService.recordBlock(dto.actionType, {
      actorUid: dto.userId,
      actorEmail,
      userId: dto.userId,
      email: actorEmail,
      phoneNumber: dto.phoneNumber || '',
      name: dto.name || '',
      authProvider: dto.authProvider || '',
      details: dto.details || {},
      summary:
        dto.details?.summary ||
        `${dto.actionType} by ${dto.name || actorEmail || dto.phoneNumber || dto.userId}`,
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

  private inferPlaceFromAction(actionType: string): string {
    if (actionType.startsWith('ADMIN_SESSION')) return 'Admin Panel Session';
    if (actionType === 'ADMIN_USER_EDITED') return 'Users → Account Info';
    if (actionType === 'ADMIN_USER_PROFILE_EDITED') return 'Users → Birth Profile';
    if (actionType === 'ADMIN_FAMILY_PROFILE_EDITED') return 'Users → Family Profile';
    if (actionType === 'ADMIN_USER_STATUS') return 'Users → Account Status';
    if (actionType === 'ADMIN_USER_ROLE') return 'Users → Account Role';
    if (actionType === 'ADMIN_USER_DELETED') return 'Users → Delete Account';
    if (actionType === 'ADMIN_USER_CRM_UPDATED') return 'Users → CRM Notes & Tags';
    if (actionType.includes('GRANT_PRO') || actionType.includes('REVOKE_PRO')) {
      return 'Users → Membership / Pro';
    }
    if (actionType === 'ADMIN_APP_CONFIG') return 'App Controls';
    if (actionType.startsWith('ADMIN_FESTIVAL')) return 'Festivals Manager';
    if (actionType === 'ADMIN_AI_CONFIG') return 'AI Command Center';
    if (actionType.startsWith('ADMIN_KNOWLEDGE')) return 'AI Command → Knowledge RAG';
    if (actionType === 'ADMIN_PRICING_UPDATED') return 'Growth & Offers → Live Pricing';
    if (actionType.startsWith('ADMIN_PROMO')) return 'Growth & Offers → Promo Codes';
    if (actionType.startsWith('ADMIN_BANNER')) return 'Growth & Offers → Banners';
    if (actionType.startsWith('ADMIN_NOTIFICATION')) return 'Growth & Offers → Push Broadcaster';
    if (actionType === 'ADMIN_RECOVERY_TRIAL_GRANTED') return 'Growth & Offers → Checkout Recovery';
    if (actionType === 'ADMIN_CONTENT_REPORT') return 'Moderation Queue';
    if (actionType === 'ADMIN_FEEDBACK_STATUS') return 'Feedback Inbox';
    if (actionType.includes('PAYMENT')) return 'Payments / Subscriptions';
    if (actionType.includes('PROFILE')) return 'Mobile App → Birth Profile';
    if (actionType.startsWith('USER_')) return 'Mobile App → User Account';
    return 'System';
  }

  private summarizeUserAgent(ua: string): string {
    const s = ua || '';
    if (!s) return 'Unknown device';
    const browser = /Edg\//.test(s)
      ? 'Edge'
      : /Chrome\//.test(s)
        ? 'Chrome'
        : /Firefox\//.test(s)
          ? 'Firefox'
          : /Safari\//.test(s)
            ? 'Safari'
            : 'Browser';
    const os = /Android/.test(s)
      ? 'Android'
      : /iPhone|iPad/.test(s)
        ? 'iOS'
        : /Windows/.test(s)
          ? 'Windows'
          : /Mac OS/.test(s)
            ? 'macOS'
            : /Linux/.test(s)
              ? 'Linux'
              : 'Device';
    return `${browser} · ${os}`;
  }

  private formatDuration(sec: number): string {
    const s = Math.max(0, Math.round(sec || 0));
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }

  async recordAdminSessionEvent(
    actor: AdminActor,
    input: {
      event?: string;
      reason?: string;
      tab?: string;
      tabsVisited?: string[];
      sessionDurationSec?: number;
      pageUrl?: string;
      ip?: string;
      userAgent?: string;
    },
  ) {
    const event =
      String(input.event || 'ENTER').trim().toUpperCase() === 'EXIT'
        ? 'EXIT'
        : 'ENTER';
    const reason = String(input.reason || (event === 'ENTER' ? 'DASHBOARD_OPEN' : 'LOGOUT'))
      .trim()
      .slice(0, 60);
    const tab = String(input.tab || 'overview').trim().slice(0, 40);
    const tabsVisited = Array.isArray(input.tabsVisited)
      ? input.tabsVisited.map((t) => String(t).trim()).filter(Boolean).slice(0, 15)
      : [];
    const durationSec = Math.max(0, Math.round(Number(input.sessionDurationSec) || 0));
    const device = this.summarizeUserAgent(input.userAgent || '');
    const email = actor.email || actor.uid;

    const actionType =
      event === 'EXIT' ? 'ADMIN_SESSION_EXIT' : 'ADMIN_SESSION_ENTER';
    const summary =
      event === 'ENTER'
        ? `Admin ${email} entered panel (${reason}) on ${device}`
        : `Admin ${email} exited panel (${reason}) after ${this.formatDuration(durationSec)}${tabsVisited.length ? ` · Visited: ${tabsVisited.join(', ')}` : ''
        }`;

    const block = await this.blockchainService.recordBlock(actionType, {
      byAdminUid: actor.uid,
      byAdminEmail: email,
      place: 'Admin Panel Session',
      event,
      reason,
      tab,
      tabsVisited,
      sessionDurationSec: durationSec,
      sessionDurationLabel: this.formatDuration(durationSec),
      device,
      ip: String(input.ip || '').slice(0, 64),
      userAgent: String(input.userAgent || '').slice(0, 240),
      pageUrl: String(input.pageUrl || '').slice(0, 200),
      summary,
    });

    if (event === 'ENTER' && actor.uid && actor.email) {
      try {
        const cleanEmail = actor.email.trim().toLowerCase();
        let dbUser = await this.userRepo.findOne({
          where: { firebaseUid: actor.uid },
        });
        if (!dbUser && cleanEmail) {
          dbUser = await this.userRepo
            .createQueryBuilder('u')
            .where('LOWER(u.email) = :email', { email: cleanEmail })
            .getOne();
        }
        if (!dbUser) {
          dbUser = this.userRepo.create({
            firebaseUid: actor.uid,
            email: cleanEmail,
            authProvider: 'GOOGLE',
            role: 'ADMIN',
            status: 'ACTIVE',
            lastLoginAt: new Date(),
          });
          await this.userRepo.save(dbUser);
        } else {
          if (dbUser.role !== 'ADMIN') dbUser.role = 'ADMIN';
          dbUser.lastLoginAt = new Date();
          await this.userRepo.save(dbUser);
        }
      } catch { }
    }

    return { success: true, blockIndex: block.blockIndex, actionType };
  }

  async getAdminTeamStatus() {
    const allowedEmails = AdminGuard.getAllowedEmails();
    const [users, recentBlocks] = await Promise.all([
      this.userRepo.find({ order: { lastLoginAt: 'DESC' } }),
      this.auditRepo.find({ order: { blockIndex: 'DESC' }, take: 300 }),
    ]);

    const sessionBlocks = recentBlocks
      .filter((b) => b.actionType.startsWith('ADMIN_SESSION_'))
      .map((b) => this.parseAuditBlock(b));

    const members = allowedEmails.map((email) => {
      const user = users.find(
        (u) => (u.email || '').trim().toLowerCase() === email,
      );
      const lastEnter = sessionBlocks.find(
        (s) =>
          s.actionType === 'ADMIN_SESSION_ENTER' &&
          s.actor.toLowerCase() === email,
      );
      const lastExit = sessionBlocks.find(
        (s) =>
          s.actionType === 'ADMIN_SESSION_EXIT' &&
          s.actor.toLowerCase() === email,
      );
      return {
        email,
        displayName: user?.displayName || email.split('@')[0],
        role: 'ADMIN',
        status: user?.status || 'ACTIVE',
        hasSignedIn: Boolean(user || lastEnter),
        lastEnterAt: lastEnter?.timestamp || user?.lastLoginAt || null,
        lastExitAt: lastExit?.timestamp || null,
        lastDevice: lastEnter?.device || '',
      };
    });

    return {
      total: members.length,
      members,
    };
  }

  async loginAdminWithPassword(rawEmail: string, rawPassword: string) {
    const email = String(rawEmail || '').trim().toLowerCase();
    const password = String(rawPassword || '');
    if (!email || !password) {
      throw new BadRequestException('Enter both email and password.');
    }

    const allowed = AdminGuard.getAllowedEmails();
    if (!allowed.includes(email)) {
      throw new UnauthorizedException(
        `Access denied for ${email}. Only authorized team emails can sign in.`,
      );
    }

    let dbUser = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    const valid = this.adminAuthService.verifyCredential(
      password,
      dbUser?.adminPasswordHash,
    );
    if (!valid) {
      await this.blockchainService.recordBlock('ADMIN_LOGIN_FAILED', {
        place: 'Admin Panel Login',
        byAdminEmail: email,
        summary: `Invalid password attempt for ${email}`,
      });
      throw new UnauthorizedException('Incorrect admin email or password.');
    }

    const now = new Date();
    if (!dbUser) {
      dbUser = this.userRepo.create({
        firebaseUid: `admin:${email}`,
        email,
        displayName: email.split('@')[0],
        authProvider: 'ADMIN_PASSWORD',
        role: 'ADMIN',
        status: 'ACTIVE',
        lastLoginAt: now,
      });
      dbUser = await this.userRepo.save(dbUser);
    } else {
      if (dbUser.role !== 'ADMIN') dbUser.role = 'ADMIN';
      dbUser.lastLoginAt = now;
      await this.userRepo.save(dbUser);
    }

    const uid = dbUser.firebaseUid || dbUser.id;
    const { token, expiresInSec } = this.adminAuthService.signAdminToken({
      uid,
      email,
      name: dbUser.displayName || email.split('@')[0],
    });

    return {
      success: true,
      token,
      expiresInSec,
      user: {
        id: dbUser.id,
        email,
        displayName: dbUser.displayName || email.split('@')[0],
        role: 'ADMIN',
      },
    };
  }

  async changeAdminPassword(
    actor: AdminActor,
    currentPassword: string,
    newPassword: string,
  ) {
    const email = String(actor.email || '').trim().toLowerCase();
    if (!email) throw new UnauthorizedException('Missing admin email.');
    if (!newPassword || newPassword.length < 6 || newPassword.length > 128) {
      throw new BadRequestException('New password must be 6 to 128 characters.');
    }

    let dbUser = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .getOne();

    const valid = this.adminAuthService.verifyCredential(
      currentPassword,
      dbUser?.adminPasswordHash,
    );
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const newHash = this.adminAuthService.hashPassword(newPassword);
    if (!dbUser) {
      dbUser = this.userRepo.create({
        firebaseUid: actor.uid || `admin:${email}`,
        email,
        displayName: email.split('@')[0],
        authProvider: 'ADMIN_PASSWORD',
        role: 'ADMIN',
        status: 'ACTIVE',
        adminPasswordHash: newHash,
        lastLoginAt: new Date(),
      });
    } else {
      dbUser.adminPasswordHash = newHash;
    }
    await this.userRepo.save(dbUser);

    await this.blockchainService.recordBlock('ADMIN_PASSWORD_CHANGED', {
      place: 'App Controls → Authorized Admin Team',
      byAdminUid: actor.uid,
      byAdminEmail: email,
      summary: `Updated Admin Panel password for ${email}`,
    });

    return { success: true, message: 'Admin password updated successfully.' };
  }

  private parseAuditBlock(b: AuditBlock) {
    let details: Record<string, any> = {};
    try {
      const parsed = JSON.parse(b.dataPayload || '{}');
      if (parsed && typeof parsed === 'object') details = parsed;
    } catch {
      details = { raw: b.dataPayload };
    }
    const actor = String(
      details.byAdminEmail ||
      details.actorEmail ||
      details.email ||
      details.userEmail ||
      details.byAdminUid ||
      details.actorUid ||
      details.userId ||
      'System',
    ).trim();
    const target = String(
      details.targetEmail ||
      details.deletedEmail ||
      details.targetUserId ||
      details.deletedUserId ||
      details.code ||
      details.orderId ||
      details.festivalId ||
      details.reportId ||
      details.feedbackId ||
      details.bannerId ||
      details.campaignId ||
      details.profileId ||
      details.targetResource ||
      '',
    ).trim();

    let changes: Array<{ field: string; label: string; before: unknown; after: unknown }> =
      Array.isArray(details.changes) ? details.changes : [];
    if (changes.length === 0 && details.before && details.after && typeof details.before === 'object' && typeof details.after === 'object') {
      changes = buildFieldDiffs(details.before, details.after);
    }

    const place = String(
      details.place || this.inferPlaceFromAction(b.actionType),
    ).trim();
    const summary = String(
      details.summary ||
      details.note ||
      `${b.actionType}${target ? ` · ${target}` : ''}`,
    ).trim();

    return {
      id: b.id,
      blockIndex: b.blockIndex,
      actionType: b.actionType,
      isAdminAction: b.actionType.startsWith('ADMIN_'),
      place,
      actor,
      target,
      summary,
      changes,
      device: String(details.device || ''),
      ip: String(details.ip || ''),
      sessionDurationLabel: String(details.sessionDurationLabel || ''),
      tabsVisited: Array.isArray(details.tabsVisited) ? details.tabsVisited : [],
      details,
      dataPayload: b.dataPayload,
      hashShort: (b.hash || '').slice(0, 12),
      previousHashShort: (b.previousHash || '').slice(0, 12),
      timestamp: b.timestamp,
    };
  }

  async getRecentActivity(
    limit = 100,
    filters?: { actionType?: string; search?: string },
  ) {
    const fetchLimit = Math.min(Math.max(limit * 3, 250), 800);
    const [blocks, totalStored, chainIntegrity] = await Promise.all([
      this.auditRepo.find({
        order: { blockIndex: 'DESC' },
        take: fetchLimit,
      }),
      this.auditRepo.count(),
      this.blockchainService.verifyChainIntegrity(),
    ]);

    const allParsed = blocks.map((b) => this.parseAuditBlock(b));
    const lastEnter = allParsed.find((i) => i.actionType === 'ADMIN_SESSION_ENTER') || null;
    const lastExit = allParsed.find((i) => i.actionType === 'ADMIN_SESSION_EXIT') || null;
    const adminSessionsCount = allParsed.filter((i) => i.actionType.startsWith('ADMIN_SESSION')).length;
    const adminChangesCount = allParsed.filter(
      (i) => i.actionType.startsWith('ADMIN_') && !i.actionType.startsWith('ADMIN_SESSION'),
    ).length;

    const actionFilter = (filters?.actionType || '').trim().toUpperCase();
    const search = (filters?.search || '').trim().toLowerCase();

    let items = allParsed;
    if (actionFilter && actionFilter !== 'ALL') {
      items = items.filter((item) => {
        if (actionFilter === 'ADMIN_SESSION') return item.actionType.startsWith('ADMIN_SESSION');
        if (actionFilter === 'ADMIN_CHANGES') {
          return item.actionType.startsWith('ADMIN_') && !item.actionType.startsWith('ADMIN_SESSION');
        }
        if (actionFilter === 'ADMIN') return item.actionType.startsWith('ADMIN_');
        if (actionFilter === 'USER') return item.actionType.startsWith('USER_');
        if (actionFilter === 'PROFILE') return item.actionType.includes('PROFILE');
        if (actionFilter === 'PAYMENT') {
          return item.actionType.includes('PAYMENT') || item.actionType.includes('PRO') || item.actionType.includes('PROMO');
        }
        return item.actionType.toUpperCase().includes(actionFilter);
      });
    }
    if (search) {
      items = items.filter((item) =>
        [
          item.actionType,
          item.place,
          item.actor,
          item.target,
          item.summary,
          item.device,
          item.ip,
          item.dataPayload,
        ]
          .join(' ')
          .toLowerCase()
          .includes(search),
      );
    }

    const sliced = items.slice(0, limit);
    return {
      total: sliced.length,
      filteredTotal: items.length,
      totalStored,
      chainIntegrity,
      adminSummary: {
        lastEnter: lastEnter
          ? {
            actor: lastEnter.actor,
            timestamp: lastEnter.timestamp,
            device: lastEnter.device,
            ip: lastEnter.ip,
            reason: lastEnter.details?.reason || '',
          }
          : null,
        lastExit: lastExit
          ? {
            actor: lastExit.actor,
            timestamp: lastExit.timestamp,
            duration: lastExit.sessionDurationLabel,
            reason: lastExit.details?.reason || '',
            tabsVisited: lastExit.tabsVisited,
          }
          : null,
        adminSessionsCount,
        adminChangesCount,
      },
      items: sliced,
    };
  }

  async listUsers(filters?: {
    search?: string;
    provider?: string;
    status?: string;
    language?: string;
    hasProfile?: string;
    city?: string;
    plan?: string;
  }) {
    const [users, paidOrders] = await Promise.all([
      this.userRepo.find({
        relations: ['profiles', 'birthProfiles'],
        order: { createdAt: 'DESC' },
      }),
      this.orderRepo.find({ where: { status: 'PAID' } }),
    ]);

    const now = new Date();
    const activeProByUid = new Map<string, string>();
    for (const o of paidOrders) {
      if (o.validUntil && new Date(o.validUntil) > now) {
        if (!activeProByUid.has(o.userId)) {
          activeProByUid.set(o.userId, o.planName || 'Pro');
        }
      }
    }

    const search = (filters?.search || '').trim().toLowerCase();
    const provider = (filters?.provider || '').trim().toUpperCase();
    const status = (filters?.status || '').trim().toUpperCase();
    const language = (filters?.language || '').trim().toLowerCase();
    const hasProfile = (filters?.hasProfile || '').trim().toUpperCase();
    const city = (filters?.city || '').trim().toLowerCase();
    const plan = (filters?.plan || '').trim().toUpperCase();

    const filtered = users.filter((u) => {
      const p0 = u.profiles && u.profiles.length > 0 ? u.profiles[0] : null;
      const isPro = activeProByUid.has(u.firebaseUid);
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
      if (plan === 'PRO' && !isPro) return false;
      if (plan === 'FREE' && isPro) return false;
      if (city && !(p0?.birthCity || '').toLowerCase().includes(city)) return false;
      if (search) {
        const hay = [
          u.displayName || '',
          u.email || '',
          u.phoneNumber || '',
          u.firebaseUid || '',
          u.id || '',
          u.adminTags || '',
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
          familyCount: u.birthProfiles?.length || 0,
          birthCity: p0?.birthCity || '',
          language: p0?.language || '',
          isPro: activeProByUid.has(u.firebaseUid),
          activePlanName: activeProByUid.get(u.firebaseUid) || '',
          adminTags: u.adminTags || '',
          createdAt: u.createdAt,
          lastLoginAt: u.lastLoginAt,
        };
      }),
    };
  }

  async getUserDetail(id: string) {
    this.assertUuid(id, 'User');
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['profiles', 'birthProfiles'],
    });
    if (!user) throw new NotFoundException('User not found');

    const [orders, recentBlocks] = await Promise.all([
      this.orderRepo.find({
        where: { userId: user.firebaseUid },
        order: { createdAt: 'DESC' },
        take: 15,
      }),
      this.auditRepo.find({
        order: { blockIndex: 'DESC' },
        take: 250,
      }),
    ]);

    const now = new Date();
    const activeSub = orders.find(
      (o) => o.status === 'PAID' && o.validUntil && new Date(o.validUntil) > now,
    );

    const needles = [user.id, user.firebaseUid, user.email || '']
      .map((s) => s.toLowerCase())
      .filter((s) => s.length > 3);
    const recentActivity = recentBlocks
      .filter((b) => {
        const lower = (b.dataPayload || '').toLowerCase();
        return needles.some((n) => lower.includes(n));
      })
      .slice(0, 25)
      .map((b) => this.parseAuditBlock(b));

    return {
      id: user.id,
      firebaseUid: user.firebaseUid,
      displayName: user.displayName || '',
      email: user.email || '',
      phoneNumber: user.phoneNumber || '',
      authProvider: user.authProvider || 'UNKNOWN',
      role: user.role || 'USER',
      status: user.status || 'ACTIVE',
      adminNotes: user.adminNotes || '',
      adminTags: user.adminTags || '',
      referralCode: user.referralCode || '',
      referredBy: user.referredBy || '',
      isPro: Boolean(activeSub),
      activePlanName: activeSub?.planName || '',
      activeValidUntil: activeSub?.validUntil || null,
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
        focusWeights: p.focusWeights || {},
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      birthProfiles: (user.birthProfiles || []).map((bp) => ({
        id: bp.id,
        name: bp.name,
        relationship: bp.relationship,
        relation: bp.relationship,
        dob: bp.dob,
        birthTime: bp.birthTime,
        birthPlace: bp.birthPlace,
        latitude: bp.latitude,
        longitude: bp.longitude,
        timezone: bp.timezone,
        isPrimary: Boolean(bp.isPrimary),
      })),
      subscriptions: orders.map((o) => ({
        id: o.id,
        planId: o.planId,
        planName: o.planName,
        amountInr: o.amountInr,
        status: o.status,
        paymentMethod: o.paymentMethod || '',
        validUntil: o.validUntil,
        createdAt: o.createdAt,
      })),
      recentActivity,
    };
  }

  async updateUserDetails(
    id: string,
    input: {
      displayName?: string;
      email?: string;
      phoneNumber?: string;
      authProvider?: string;
      adminNotes?: string;
      adminTags?: string;
    },
    actor: AdminActor,
  ) {
    this.assertUuid(id, 'User');
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const before: Record<string, unknown> = {
      displayName: user.displayName || '',
      email: user.email || '',
      phoneNumber: user.phoneNumber || '',
      authProvider: user.authProvider || '',
      adminTags: user.adminTags || '',
    };

    if (typeof input.displayName === 'string') {
      user.displayName = input.displayName.trim().slice(0, 140) || null;
    }
    if (typeof input.email === 'string') {
      user.email = input.email.trim().slice(0, 180) || null;
    }
    if (typeof input.phoneNumber === 'string') {
      user.phoneNumber = input.phoneNumber.trim().slice(0, 40) || null;
    }
    if (typeof input.authProvider === 'string' && input.authProvider.trim()) {
      user.authProvider = input.authProvider.trim().toUpperCase().slice(0, 40);
    }
    if (typeof input.adminNotes === 'string') {
      user.adminNotes = input.adminNotes.trim().slice(0, 2000);
    }
    if (typeof input.adminTags === 'string') {
      user.adminTags = input.adminTags.trim().slice(0, 240);
    }

    await this.userRepo.save(user);
    const after: Record<string, unknown> = {
      displayName: user.displayName || '',
      email: user.email || '',
      phoneNumber: user.phoneNumber || '',
      authProvider: user.authProvider || '',
      adminTags: user.adminTags || '',
    };

    const changes = buildFieldDiffs(before, after, {
      displayName: 'Name',
      email: 'Email',
      phoneNumber: 'Mobile',
      authProvider: 'Provider',
      adminTags: 'CRM Tags',
    });

    await this.blockchainService.recordBlock('ADMIN_USER_EDITED', {
      place: 'Users → Account Info',
      targetUserId: user.id,
      targetEmail: user.email || '',
      byAdminUid: actor.uid,
      byAdminEmail: actor.email || actor.uid,
      before,
      after,
      changes,
      summary: formatDiffSummary(
        changes,
        `Edited user "${user.displayName || user.email || user.id}"`,
      ),
    });

    return this.getUserDetail(id);
  }

  async upsertUserProfileByAdmin(
    userId: string,
    profileId: string | null,
    input: {
      name?: string;
      dob?: string;
      birthTime?: string;
      birthCity?: string;
      birthTimeZone?: string;
      birthLatitude?: number;
      birthLongitude?: number;
      language?: string;
    },
    actor: AdminActor,
  ) {
    this.assertUuid(userId, 'User');
    if (profileId) this.assertUuid(profileId, 'Profile');
    if (input.dob && !/^\d{4}-\d{2}-\d{2}$/.test(input.dob.trim())) {
      throw new BadRequestException('DOB must be in YYYY-MM-DD format.');
    }
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['profiles'],
    });
    if (!user) throw new NotFoundException('User not found');

    let profile: UserProfile | null = null;
    if (profileId) {
      profile = await this.profileRepo.findOne({ where: { id: profileId } });
    } else if (user.profiles && user.profiles.length > 0) {
      profile = user.profiles[0];
    }

    const before = profile
      ? {
        name: profile.name,
        dob: profile.dob,
        birthTime: profile.birthTime,
        birthCity: profile.birthCity || '',
        birthTimeZone: profile.birthTimeZone,
        language: profile.language || 'en',
      }
      : null;

    if (!profile) {
      profile = this.profileRepo.create({
        user,
        name: String(input.name || user.displayName || 'AstroSaathi User').trim(),
        dob: (input.dob ? new Date(input.dob) : new Date('1995-01-01')) as any,
        birthTime: String(input.birthTime || '12:00:00').trim(),
        birthLatitude: Number.isFinite(Number(input.birthLatitude))
          ? Number(input.birthLatitude)
          : 28.6139,
        birthLongitude: Number.isFinite(Number(input.birthLongitude))
          ? Number(input.birthLongitude)
          : 77.209,
        birthTimeZone: String(input.birthTimeZone || '5.5').trim(),
        birthCity: String(input.birthCity || 'New Delhi, India').trim().slice(0, 200),
        language: String(input.language || 'en').trim().toLowerCase().slice(0, 10),
      });
    } else {
      if (typeof input.name === 'string' && input.name.trim()) {
        profile.name = input.name.trim().slice(0, 255);
      }
      if (typeof input.dob === 'string' && input.dob.trim()) {
        profile.dob = input.dob.trim() as any;
      }
      if (typeof input.birthTime === 'string' && input.birthTime.trim()) {
        profile.birthTime = input.birthTime.trim().slice(0, 24);
      }
      if (typeof input.birthCity === 'string') {
        profile.birthCity = input.birthCity.trim().slice(0, 200);
      }
      if (typeof input.birthTimeZone === 'string' && input.birthTimeZone.trim()) {
        profile.birthTimeZone = input.birthTimeZone.trim().slice(0, 100);
      }
      if (Number.isFinite(Number(input.birthLatitude))) {
        profile.birthLatitude = Number(input.birthLatitude);
      }
      if (Number.isFinite(Number(input.birthLongitude))) {
        profile.birthLongitude = Number(input.birthLongitude);
      }
      if (typeof input.language === 'string' && input.language.trim()) {
        profile.language = input.language.trim().toLowerCase().slice(0, 10);
      }
    }

    if (profile.name && profile.name !== (user.displayName || '')) {
      user.displayName = profile.name;
      await this.userRepo.save(user);
    }

    const saved = await this.profileRepo.save(profile);
    const afterProfile = {
      name: saved.name,
      dob: saved.dob,
      birthTime: saved.birthTime,
      birthCity: saved.birthCity || '',
      birthTimeZone: saved.birthTimeZone,
      language: saved.language || 'en',
    };
    const changes = buildFieldDiffs(before || {}, afterProfile, {
      name: 'Profile Name',
      dob: 'DOB',
      birthTime: 'Birth Time',
      birthCity: 'Birth City',
      birthTimeZone: 'Timezone',
      language: 'Language',
    });
    await this.blockchainService.recordBlock('ADMIN_USER_PROFILE_EDITED', {
      place: 'Users → Birth Profile',
      targetUserId: user.id,
      targetEmail: user.email || '',
      profileId: saved.id,
      byAdminUid: actor.uid,
      byAdminEmail: actor.email || actor.uid,
      before,
      after: afterProfile,
      changes,
      summary: formatDiffSummary(
        changes,
        `Edited birth profile for ${saved.name}${saved.birthCity ? ` (${saved.birthCity})` : ''}`,
      ),
    });

    return this.getUserDetail(userId);
  }

  async updateFamilyProfileByAdmin(
    userId: string,
    bpId: string,
    input: {
      name?: string;
      relationship?: string;
      dob?: string;
      birthTime?: string;
      birthPlace?: string;
      timezone?: string;
      isPrimary?: boolean;
    },
    actor: AdminActor,
  ) {
    this.assertUuid(userId, 'User');
    this.assertUuid(bpId, 'Family birth profile');
    const bp = await this.birthProfileRepo.findOne({
      where: { id: bpId, userId },
    });
    if (!bp) throw new NotFoundException('Family birth profile not found');

    const before = {
      name: bp.name,
      relationship: bp.relationship,
      dob: bp.dob,
      birthTime: bp.birthTime,
      birthPlace: bp.birthPlace,
    };

    if (typeof input.name === 'string' && input.name.trim()) {
      bp.name = input.name.trim().slice(0, 120);
    }
    if (typeof input.relationship === 'string' && input.relationship.trim()) {
      bp.relationship = input.relationship.trim().slice(0, 40);
    }
    if (typeof input.dob === 'string' && input.dob.trim()) {
      bp.dob = input.dob.trim().slice(0, 20);
    }
    if (typeof input.birthTime === 'string' && input.birthTime.trim()) {
      bp.birthTime = input.birthTime.trim().slice(0, 24);
    }
    if (typeof input.birthPlace === 'string' && input.birthPlace.trim()) {
      bp.birthPlace = input.birthPlace.trim().slice(0, 160);
    }
    if (typeof input.timezone === 'string' && input.timezone.trim()) {
      bp.timezone = input.timezone.trim().slice(0, 32);
    }
    if (typeof input.isPrimary === 'boolean') {
      if (input.isPrimary) {
        await this.birthProfileRepo.update({ userId }, { isPrimary: false });
      }
      bp.isPrimary = input.isPrimary;
    }

    await this.birthProfileRepo.save(bp);
    const afterFamily = {
      name: bp.name,
      relationship: bp.relationship,
      dob: bp.dob,
      birthTime: bp.birthTime,
      birthPlace: bp.birthPlace,
    };
    const changes = buildFieldDiffs(before, afterFamily, {
      name: 'Name',
      relationship: 'Relation',
      dob: 'DOB',
      birthTime: 'Birth Time',
      birthPlace: 'Birth Place',
    });
    await this.blockchainService.recordBlock('ADMIN_FAMILY_PROFILE_EDITED', {
      place: 'Users → Family Profile',
      targetUserId: userId,
      profileId: bp.id,
      byAdminUid: actor.uid,
      byAdminEmail: actor.email || actor.uid,
      before,
      after: afterFamily,
      changes,
      summary: formatDiffSummary(
        changes,
        `Edited family profile "${bp.name}" (${bp.relationship})`,
      ),
    });

    return this.getUserDetail(userId);
  }

  async updateUserStatus(id: string, status: string, actor: AdminActor | string) {
    this.assertUuid(id, 'User');
    const normalized = String(status || '').trim().toUpperCase();
    if (normalized !== 'ACTIVE' && normalized !== 'BLOCKED') {
      throw new BadRequestException('Status must be ACTIVE or BLOCKED');
    }
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.firebaseUid === adminUid && normalized === 'BLOCKED') {
      throw new BadRequestException('You cannot block your own admin account.');
    }

    const previous = user.status || 'ACTIVE';
    user.status = normalized;
    await this.userRepo.save(user);
    await this.blockchainService.recordBlock('ADMIN_USER_STATUS', {
      place: 'Users → Account Status',
      targetUserId: user.id,
      targetEmail: user.email || '',
      previousStatus: previous,
      status: normalized,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'status', label: 'Status', before: previous, after: normalized }],
      summary: `Changed status of ${user.displayName || user.email || user.id}: ${previous} → ${normalized}`,
    });
    return { success: true, id: user.id, status: user.status };
  }

  async updateUserRole(id: string, role: string, actor: AdminActor | string) {
    this.assertUuid(id, 'User');
    const normalized = String(role || '').trim().toUpperCase();
    if (normalized !== 'USER' && normalized !== 'ADMIN') {
      throw new BadRequestException('Role must be USER or ADMIN');
    }
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.firebaseUid === adminUid && normalized !== 'ADMIN') {
      throw new BadRequestException('You cannot remove your own admin role.');
    }

    const previous = user.role || 'USER';
    user.role = normalized;
    await this.userRepo.save(user);
    await this.blockchainService.recordBlock('ADMIN_USER_ROLE', {
      place: 'Users → Account Role',
      targetUserId: user.id,
      targetEmail: user.email || '',
      previousRole: previous,
      role: normalized,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'role', label: 'Role', before: previous, after: normalized }],
      summary: `Changed role of ${user.displayName || user.email || user.id}: ${previous} → ${normalized}`,
    });
    return { success: true, id: user.id, role: user.role };
  }

  async deleteUser(id: string, actor: AdminActor | string) {
    this.assertUuid(id, 'User');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['profiles', 'birthProfiles'],
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.firebaseUid === adminUid) {
      throw new BadRequestException('You cannot delete your own admin account.');
    }

    const deletedEmail = user.email || '';
    const deletedName = user.displayName || '';
    if (user.profiles?.length) {
      await this.profileRepo.remove(user.profiles);
    }
    await this.userRepo.remove(user);
    await this.blockchainService.recordBlock('ADMIN_USER_DELETED', {
      place: 'Users → Delete Account',
      deletedUserId: id,
      deletedEmail,
      deletedName,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [
        {
          field: 'account',
          label: 'Deleted User',
          before: deletedName || deletedEmail || id,
          after: 'DELETED',
        },
      ],
      summary: `Deleted user "${deletedName || deletedEmail || id}" & associated data`,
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
    actor: AdminActor | string,
  ): Promise<AppConfigEntity> {
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const cfg = await this.getAppConfig();
    const beforeCfg = {
      maintenanceEnabled: Boolean(cfg.maintenanceEnabled),
      maintenanceMessage: cfg.maintenanceMessage || '',
      bannerEnabled: Boolean(cfg.bannerEnabled),
      bannerTitle: cfg.bannerTitle || '',
      bannerBody: cfg.bannerBody || '',
      minAppVersion: cfg.minAppVersion || '1.0.0',
      aiChatEnabled: Boolean(cfg.aiChatEnabled),
    };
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
    cfg.updatedBy = adminEmail;
    await this.appConfigRepo.save(cfg);

    const afterCfg = {
      maintenanceEnabled: Boolean(cfg.maintenanceEnabled),
      maintenanceMessage: cfg.maintenanceMessage || '',
      bannerEnabled: Boolean(cfg.bannerEnabled),
      bannerTitle: cfg.bannerTitle || '',
      bannerBody: cfg.bannerBody || '',
      minAppVersion: cfg.minAppVersion || '1.0.0',
      aiChatEnabled: Boolean(cfg.aiChatEnabled),
    };
    const changes = buildFieldDiffs(beforeCfg, afterCfg, {
      maintenanceEnabled: 'Maintenance Mode',
      maintenanceMessage: 'Maintenance Message',
      bannerEnabled: 'Banner Enabled',
      bannerTitle: 'Banner Title',
      bannerBody: 'Banner Body',
      minAppVersion: 'Min App Version',
      aiChatEnabled: 'AI Chat Flag',
    });

    await this.blockchainService.recordBlock('ADMIN_APP_CONFIG', {
      place: 'App Controls',
      ...afterCfg,
      before: beforeCfg,
      after: afterCfg,
      changes,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      summary: formatDiffSummary(
        changes,
        `Updated live app config (banner=${cfg.bannerEnabled}, maint=${cfg.maintenanceEnabled}, minVer=${cfg.minAppVersion})`,
      ),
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
        } catch { }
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
    actor: AdminActor | string,
  ) {
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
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
      place: 'Festivals Manager',
      festivalId: item.id,
      date: item.date,
      titleEn: item.titleEn,
      kind: item.kind,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [
        { field: 'festival', label: 'Added Festival', before: '', after: `${item.titleEn} (${item.date})` },
      ],
      summary: `Added festival "${item.titleEn}" (${item.date})`,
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

  async deleteFestival(id: string, actor: AdminActor | string) {
    this.assertUuid(id, 'Festival');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const item = await this.festivalRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Festival not found');
    await this.festivalRepo.remove(item);
    await this.blockchainService.recordBlock('ADMIN_FESTIVAL_DELETE', {
      place: 'Festivals Manager',
      festivalId: id,
      titleEn: item.titleEn,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'festival', label: 'Deleted Festival', before: item.titleEn, after: 'DELETED' }],
      summary: `Deleted festival "${item.titleEn}"`,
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
    actor: AdminActor | string,
  ) {
    this.assertUuid(id, 'Festival');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const item = await this.festivalRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Festival not found');
    const beforeFest = {
      date: item.date,
      kind: item.kind,
      titleEn: item.titleEn,
      titleHi: item.titleHi || '',
      titleGu: item.titleGu || '',
      description: item.description || '',
    };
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
    const afterFest = {
      date: item.date,
      kind: item.kind,
      titleEn: item.titleEn,
      titleHi: item.titleHi || '',
      titleGu: item.titleGu || '',
      description: item.description || '',
    };
    const changes = buildFieldDiffs(beforeFest, afterFest, {
      date: 'Date',
      kind: 'Type',
      titleEn: 'Title (EN)',
      titleHi: 'Title (HI)',
      titleGu: 'Title (GU)',
      description: 'Note',
    });
    await this.blockchainService.recordBlock('ADMIN_FESTIVAL_UPDATE', {
      place: 'Festivals Manager',
      festivalId: id,
      titleEn: item.titleEn,
      date: item.date,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      before: beforeFest,
      after: afterFest,
      changes,
      summary: formatDiffSummary(
        changes,
        `Updated festival "${item.titleEn}" (${item.date})`,
      ),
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

  async grantProPass(userId: string, durationDays: number, actor: AdminActor | string) {
    this.assertUuid(userId, 'User');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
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
      place: 'Users → Membership / Pro',
      targetUserId: user.id,
      targetEmail: user.email || '',
      days,
      validUntil: validUntil.toISOString(),
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'proPass', label: 'Pro Pass', before: 'Free / Expired', after: `${days}d Pro` }],
      summary: `Granted ${days}-day Pro pass to ${user.displayName || user.email || user.id}`,
    });
    return { success: true, order };
  }

  async revokeProPass(userId: string, actor: AdminActor | string) {
    this.assertUuid(userId, 'User');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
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
      place: 'Users → Membership / Pro',
      targetUserId: user.id,
      targetEmail: user.email || '',
      revoked,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'proPass', label: 'Pro Pass', before: `${revoked} active pass(es)`, after: 'REVOKED' }],
      summary: `Revoked Pro pass (${revoked} active pass(es)) for ${user.displayName || user.email || user.id}`,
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
    await this.blockchainService.recordBlock('CONTENT_REPORT_SUBMITTED', {
      reportId: item.id,
      actorUid: item.userId || '',
      actorEmail: item.userEmail || '',
      riskLevel: item.aiRiskLevel,
      reason: item.reason,
      summary: `User flagged AI content (${item.aiRiskLevel} risk): ${item.reason}`,
    });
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

  async updateContentReportStatus(
    id: string,
    status: string,
    actor: AdminActor | string,
  ) {
    this.assertUuid(id, 'Report');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const norm = String(status || '').trim().toUpperCase();
    if (!['OPEN', 'REVIEWED', 'DISMISSED'].includes(norm)) {
      throw new BadRequestException('Status must be OPEN, REVIEWED, or DISMISSED');
    }
    const item = await this.reportRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Report not found');
    const prevStatus = item.status || 'OPEN';
    item.status = norm;
    await this.reportRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_CONTENT_REPORT', {
      place: 'Moderation Queue',
      reportId: id,
      previousStatus: prevStatus,
      status: norm,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'status', label: 'Report Status', before: prevStatus, after: norm }],
      summary: `Content report ${id.slice(0, 8)}: ${prevStatus} → ${norm}`,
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
    await this.blockchainService.recordBlock('USER_FEEDBACK_SUBMITTED', {
      feedbackId: item.id,
      actorUid: item.userId || '',
      actorEmail: item.userEmail || '',
      category: item.category,
      cityName: item.cityName || '',
      summary: `User submitted ${item.category}${item.cityName ? ` (${item.cityName})` : ''}`,
    });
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

  async updateFeedbackStatus(
    id: string,
    status: string,
    actor: AdminActor | string,
  ) {
    this.assertUuid(id, 'Feedback item');
    const adminUid = typeof actor === 'string' ? actor : actor.uid;
    const adminEmail = typeof actor === 'string' ? actor : actor.email || actor.uid;
    const norm = String(status || '').trim().toUpperCase();
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(norm)) {
      throw new BadRequestException('Status must be OPEN, IN_PROGRESS, or RESOLVED');
    }
    const item = await this.feedbackRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Feedback item not found');
    const prevStatus = item.status || 'OPEN';
    item.status = norm;
    await this.feedbackRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_FEEDBACK_STATUS', {
      place: 'Feedback Inbox',
      feedbackId: item.id,
      previousStatus: prevStatus,
      status: norm,
      byAdminUid: adminUid,
      byAdminEmail: adminEmail,
      changes: [{ field: 'status', label: 'Feedback Status', before: prevStatus, after: norm }],
      summary: `Feedback ${item.id.slice(0, 8)} (${item.category}): ${prevStatus} → ${norm}`,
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
