import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EphemerisAiService } from './ephemeris_ai.service';

@Controller()
export class EphemerisAiController {
  constructor(private readonly svc: EphemerisAiService) {}

  @Get('ephemeris/namakaran')
  namakaran(
    @Query('dob') dob: string,
    @Query('time') time?: string,
    @Query('tzOffset') tzOffset?: string,
  ) {
    return this.svc.computeNamakaran(dob, time || '09:30', Number(tzOffset) || 5.5);
  }

  @Get('ephemeris/ekadashi-eclipses')
  ekadashiEclipses() {
    return this.svc.computeEkadashiAndEclipses();
  }

  @Post('ai/explain-simple')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  explainSimple(@Body() body: { text?: string; lang?: string }) {
    return this.svc.explainSimply(body?.text || '', body?.lang || 'en');
  }

  @Post('ai/compare-dates')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  compareDates(@Body() body: { dateA: string; dateB: string; event?: string; rashi?: string; lang?: string }) {
    return this.svc.compareDates({
      dateA: body?.dateA,
      dateB: body?.dateB,
      event: body?.event || 'Important Event',
      rashi: body?.rashi,
      lang: body?.lang,
    });
  }

  @Get('store/micro-products')
  microProducts() {
    return this.svc.getMicroProducts();
  }
}
