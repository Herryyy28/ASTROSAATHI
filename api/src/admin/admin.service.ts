import { Injectable } from '@nestjs/common';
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
    @InjectRepository(UserProfile) private readonly profileRepo: Repository<UserProfile>,
    @InjectRepository(AuditBlock) private readonly auditRepo: Repository<AuditBlock>,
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
    // Prevent CSV formula injection in Excel/Sheets
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    if (/[",\n\r]/.test(s)) {
      s = `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  private escapeSql(value: unknown): string {
    return String(value ?? '').replace(/'/g, "''");
  }

  /// Record an incoming user/auth/payment event and sync user metadata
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
        authProvider: (dto.authProvider || (dto.phoneNumber ? 'PHONE' : 'GOOGLE')).toUpperCase(),
        role: 'USER',
        lastLoginAt: now,
      });
      await this.userRepo.save(user);
    } else {
      if (dto.userEmail?.trim()) user.email = dto.userEmail.trim();
      if (dto.phoneNumber?.trim()) user.phoneNumber = dto.phoneNumber.trim();
      if (dto.name?.trim()) user.displayName = dto.name.trim();
      if (dto.authProvider?.trim()) user.authProvider = dto.authProvider.trim().toUpperCase();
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

    const googleUsers = users.filter((u) => (u.authProvider || '').toUpperCase().includes('GOOGLE')).length;
    const phoneUsers = users.filter((u) => (u.authProvider || '').toUpperCase().includes('PHONE')).length;
    const emailUsers = users.filter((u) => (u.authProvider || '').toUpperCase().includes('EMAIL')).length;
    const activeToday = users.filter((u) => u.lastLoginAt && new Date(u.lastLoginAt) >= todayStart).length;

    return {
      totalUsers: users.length,
      googleUsers,
      phoneUsers,
      emailUsers,
      activeToday,
      totalProfiles,
      generatedAt: new Date().toISOString(),
    };
  }

  async listUsers(filters?: { search?: string; provider?: string }) {
    const users = await this.userRepo.find({
      relations: ['profiles'],
      order: { createdAt: 'DESC' },
    });

    const search = (filters?.search || '').trim().toLowerCase();
    const provider = (filters?.provider || '').trim().toUpperCase();

    const filtered = users.filter((u) => {
      if (provider && provider !== 'ALL') {
        if (!(u.authProvider || '').toUpperCase().includes(provider)) return false;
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
        profilesCount: u.profiles?.length || 0,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
      })),
    };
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
    sql += `-- TABLE: users\n`;
    for (const u of users) {
      sql += `INSERT INTO users (id, firebaseUid, displayName, email, phoneNumber, authProvider, role, createdAt) VALUES ('${this.escapeSql(u.id)}', '${this.escapeSql(u.firebaseUid)}', '${this.escapeSql(u.displayName)}', '${this.escapeSql(u.email)}', '${this.escapeSql(u.phoneNumber)}', '${this.escapeSql(u.authProvider)}', '${this.escapeSql(u.role)}', '${u.createdAt.toISOString()}');\n`;
    }

    sql += `\n-- TABLE: user_profiles\n`;
    for (const p of profiles) {
      const dobStr = p.dob ? new Date(p.dob).toISOString() : '';
      const weightsStr = this.escapeSql(JSON.stringify(p.focusWeights || {}));
      const createdStr = p.createdAt ? new Date(p.createdAt).toISOString() : '';
      sql += `INSERT INTO user_profiles (id, name, dob, birthTime, birthLatitude, birthLongitude, birthTimeZone, focusWeights, createdAt) VALUES ('${this.escapeSql(p.id)}', '${this.escapeSql(p.name)}', '${dobStr}', '${this.escapeSql(p.birthTime)}', ${Number(p.birthLatitude || 0)}, ${Number(p.birthLongitude || 0)}, '${this.escapeSql(p.birthTimeZone)}', '${weightsStr}', '${createdStr}');\n`;
    }

    sql += `\n-- TABLE: audit_blocks\n`;
    for (const b of blocks) {
      sql += `INSERT INTO audit_blocks (blockIndex, actionType, dataPayload, previousHash, hash, nonce, timestamp) VALUES (${Number(b.blockIndex)}, '${this.escapeSql(b.actionType)}', '${this.escapeSql(b.dataPayload)}', '${this.escapeSql(b.previousHash)}', '${this.escapeSql(b.hash)}', ${Number(b.nonce)}, '${b.timestamp.toISOString()}');\n`;
    }
    return sql;
  }

  /// Renders a clean, XSS-safe, responsive Admin Users Dashboard
  async renderAdminDashboardHtml(filters?: { search?: string; provider?: string }): Promise<string> {
    const stats = await this.getDashboardStats();
    const { users } = await this.listUsers(filters);
    const recentLogs = await this.auditRepo.find({
      order: { blockIndex: 'DESC' },
      take: 25,
    });

    const searchVal = this.escapeHtml(filters?.search || '');
    const providerVal = (filters?.provider || 'ALL').toUpperCase();
    const fmtDate = (d: Date | string | null | undefined) => {
      if (!d) return '—';
      try {
        return new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
      } catch {
        return this.escapeHtml(d);
      }
    };

    const badge = (provider: string) => {
      const p = provider.toUpperCase();
      if (p.includes('GOOGLE')) return `<span class="badge b-google">Google</span>`;
      if (p.includes('PHONE')) return `<span class="badge b-phone">Mobile</span>`;
      if (p.includes('EMAIL')) return `<span class="badge b-email">Email</span>`;
      return `<span class="badge">${this.escapeHtml(provider)}</span>`;
    };

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AstroSaathi Admin — Users Dashboard</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; background: #f7f7fc; color: #25283a; }
    header { background: linear-gradient(135deg, #27317f, #3f4db8, #7668d8); color: #fff; padding: 20px 28px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    header h1 { margin: 0; font-size: 20px; }
    header p { margin: 4px 0 0; font-size: 12.5px; opacity: 0.85; }
    .btn { background: #fff; color: #3f4db8; padding: 9px 14px; border-radius: 999px; font-weight: 600; font-size: 12.5px; text-decoration: none; border: none; cursor: pointer; }
    main { max-width: 1280px; margin: 22px auto; padding: 0 20px 40px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .kpi { background: #fff; border: 1px solid #e6e7f5; border-top: 3px solid #3f4db8; border-radius: 14px; padding: 14px 16px; }
    .kpi.g { border-top-color: #2563eb; } .kpi.p { border-top-color: #16a34a; } .kpi.a { border-top-color: #d97706; }
    .kpi .num { font-size: 26px; font-weight: 800; line-height: 1.1; }
    .kpi .lbl { font-size: 12px; color: #6f748d; margin-top: 4px; }
    .toolbar { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; align-items: center; }
    input, select { padding: 9px 12px; border: 1px solid #d7dbf4; border-radius: 10px; font-size: 13px; background: #fff; color: #25283a; }
    input { min-width: 240px; flex: 1; }
    button.primary { background: #3f4db8; color: #fff; padding: 9px 16px; border: none; border-radius: 10px; font-weight: 600; cursor: pointer; font-size: 13px; }
    .card { background: #fff; border: 1px solid #e6e7f5; border-radius: 16px; overflow: hidden; margin-bottom: 22px; }
    .card-hdr { padding: 14px 18px; border-bottom: 1px solid #eef0fa; display: flex; justify-content: space-between; align-items: center; }
    .card-hdr h2 { margin: 0; font-size: 15px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th { text-align: left; padding: 10px 14px; background: #eef0fa; color: #525770; font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; }
    td { padding: 11px 14px; border-bottom: 1px solid #f2f3fa; vertical-align: middle; }
    tr:last-child td { border-bottom: none; }
    .badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #eef0fa; color: #3f4db8; }
    .b-google { background: #dbeafe; color: #1d4ed8; }
    .b-phone { background: #dcfce7; color: #15803d; }
    .b-email { background: #fef3c7; color: #b45309; }
    .empty { padding: 28px; text-align: center; color: #6f748d; font-size: 13px; }
    .mono { font-family: ui-monospace, Consolas, monospace; font-size: 11.5px; color: #525770; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>AstroSaathi Admin Dashboard</h1>
      <p>Private user management console · Protected by Firebase Auth + AdminGuard</p>
    </div>
    <a class="btn" href="/admin/export-csv">Export Users CSV</a>
  </header>
  <main>
    <div class="kpis">
      <div class="kpi"><div class="num">${stats.totalUsers}</div><div class="lbl">Total Registered Users</div></div>
      <div class="kpi g"><div class="num">${stats.googleUsers}</div><div class="lbl">Google Sign-Ups</div></div>
      <div class="kpi p"><div class="num">${stats.phoneUsers}</div><div class="lbl">Mobile Number Logins</div></div>
      <div class="kpi a"><div class="num">${stats.activeToday}</div><div class="lbl">Active Today</div></div>
      <div class="kpi"><div class="num">${stats.totalProfiles}</div><div class="lbl">Saved Birth Profiles</div></div>
    </div>

    <form class="toolbar" method="GET" action="/admin/dashboard">
      <input type="text" name="search" placeholder="Search by name, email, phone, or UID…" value="${searchVal}" />
      <select name="provider">
        <option value="ALL"${providerVal === 'ALL' ? ' selected' : ''}>All Providers</option>
        <option value="GOOGLE"${providerVal === 'GOOGLE' ? ' selected' : ''}>Google</option>
        <option value="PHONE"${providerVal === 'PHONE' ? ' selected' : ''}>Mobile Number</option>
        <option value="EMAIL"${providerVal === 'EMAIL' ? ' selected' : ''}>Email</option>
      </select>
      <button type="submit" class="primary">Filter</button>
    </form>

    <div class="card">
      <div class="card-hdr">
        <h2>Users (${users.length})</h2>
        <span class="mono">Updated ${this.escapeHtml(fmtDate(stats.generatedAt))}</span>
      </div>
      <div class="table-wrap">
        ${users.length === 0
          ? `<div class="empty">No users match this filter yet.</div>`
          : `<table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile Number</th>
                  <th>Email</th>
                  <th>Provider</th>
                  <th>Profiles</th>
                  <th>Joined</th>
                  <th>Last Login</th>
                </tr>
              </thead>
              <tbody>
                ${users
                  .map(
                    (u) => `<tr>
                      <td><strong>${this.escapeHtml(u.displayName || '—')}</strong></td>
                      <td class="mono">${this.escapeHtml(u.phoneNumber || '—')}</td>
                      <td>${this.escapeHtml(u.email || '—')}</td>
                      <td>${badge(u.authProvider)}</td>
                      <td>${Number(u.profilesCount)}</td>
                      <td>${this.escapeHtml(fmtDate(u.createdAt))}</td>
                      <td>${this.escapeHtml(fmtDate(u.lastLoginAt))}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`}
      </div>
    </div>

    <div class="card">
      <div class="card-hdr"><h2>Recent Activity Log (${recentLogs.length})</h2></div>
      <div class="table-wrap">
        ${recentLogs.length === 0
          ? `<div class="empty">No activity logs recorded yet.</div>`
          : `<table>
              <thead><tr><th>#</th><th>Action</th><th>Details</th><th>Time</th></tr></thead>
              <tbody>
                ${recentLogs
                  .map(
                    (b) => `<tr>
                      <td class="mono">#${Number(b.blockIndex)}</td>
                      <td><span class="badge">${this.escapeHtml(b.actionType)}</span></td>
                      <td class="mono">${this.escapeHtml((b.dataPayload || '').slice(0, 140))}</td>
                      <td>${this.escapeHtml(fmtDate(b.timestamp))}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`}
      </div>
    </div>
  </main>
</body>
</html>`;
  }
}
