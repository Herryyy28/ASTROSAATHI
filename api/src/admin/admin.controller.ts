import {
  Controller,
  Get,
  Post,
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

  /// Paginated/filtered user list JSON API (protected by AdminGuard)
  @Get('users')
  @UseGuards(AuthGuard, AdminGuard)
  async listUsers(
    @Query('search') search?: string,
    @Query('provider') provider?: string,
  ) {
    return this.adminService.listUsers({ search, provider });
  }

  /// Clean, XSS-safe HTML Admin Users Dashboard (protected by AdminGuard)
  @Get('dashboard')
  @UseGuards(AuthGuard, AdminGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  async getDashboard(
    @Query('search') search?: string,
    @Query('provider') provider?: string,
  ) {
    return this.adminService.renderAdminDashboardHtml({ search, provider });
  }

  /// Safe CSV export of registered users (protected by AdminGuard)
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

  /// Legacy alias mapped to the new XSS-safe admin dashboard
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
