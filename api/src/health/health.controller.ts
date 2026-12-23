import { Controller, Get } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  async getHealth() {
    let isDbConnected = this.dataSource.isInitialized;
    if (isDbConnected) {
      try {
        await this.dataSource.query('SELECT 1');
      } catch {
        isDbConnected = false;
      }
    }
    return {
      status: isDbConnected ? 'ok' : 'degraded',
      service: 'astrosaathi-api',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      database: isDbConnected ? 'connected' : 'disconnected',
      astrologyProvider: process.env.USE_MOCK_PROVIDER === 'true' ? 'LocalAstrologyProvider' : 'AstrologyApiProvider',
      version: '1.0.0',
    };
  }
}
