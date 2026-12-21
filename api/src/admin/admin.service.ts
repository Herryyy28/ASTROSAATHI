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
import { BlockchainService } from '../database/services/blockchain.service';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserProfile)
    private readonly profileRepo: Repository<UserProfile>,
    @InjectRepository(AuditBlock)
    private readonly auditRepo: Repository<AuditBlock>,
    private readonly blockchainService: BlockchainService,
  ) {}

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

    return {
      totalUsers: users.length,
      googleUsers,
      phoneUsers,
      emailUsers,
      blockedUsers,
      activeToday,
      active30d,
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

    // Aggregate top birth places / time zones from saved profiles
    const placeCounts = new Map<string, number>();
    const tzCounts = new Map<string, number>();
    for (const p of profiles) {
      const tz = (p.birthTimeZone || 'IST (UTC+5:30)').trim();
      tzCounts.set(tz, (tzCounts.get(tz) || 0) + 1);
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

    const topLocations = Array.from(placeCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      days,
      dailySignups: Array.from(buckets.values()),
      topTimeZones,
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
  }) {
    const users = await this.userRepo.find({
      relations: ['profiles'],
      order: { createdAt: 'DESC' },
    });

    const search = (filters?.search || '').trim().toLowerCase();
    const provider = (filters?.provider || '').trim().toUpperCase();
    const status = (filters?.status || '').trim().toUpperCase();

    const filtered = users.filter((u) => {
      if (provider && provider !== 'ALL') {
        if (!(u.authProvider || '').toUpperCase().includes(provider)) return false;
      }
      if (status && status !== 'ALL') {
        if ((u.status || 'ACTIVE').toUpperCase() !== status) return false;
      }
      if (search) {
        const hay = [
          u.displayName || '',
          u.email || '',
          u.phoneNumber || '',
          u.firebaseUid || '',
          u.id || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return {
      total: filtered.length,
      users: filtered.map((u) => ({
        id: u.id,
        firebaseUid: u.firebaseUid,
        displayName: u.displayName || '',
        email: u.email || '',
        phoneNumber: u.phoneNumber || '',
        authProvider: u.authProvider || 'UNKNOWN',
        role: u.role || 'USER',
        status: u.status || 'ACTIVE',
        profilesCount: u.profiles?.length || 0,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
      })),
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

  async renderAdminDashboardHtml(filters?: {
    search?: string;
    provider?: string;
  }): Promise<string> {
    const stats = await this.getDashboardStats();
    const { users } = await this.listUsers(filters);
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>AstroSaathi Admin</title></head><body><h1>AstroSaathi Admin API</h1><p>Users: ${stats.totalUsers} (Filtered: ${users.length}). Use <a href="https://astrosaathi-5eeba.web.app">https://astrosaathi-5eeba.web.app</a> for the full console.</p></body></html>`;
  }
}
