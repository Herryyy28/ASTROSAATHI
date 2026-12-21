import { Injectable } from '@nestjs/common';
import { AstrologySyncService } from '../astrology/astrology-sync.service';
import { GamePlanEngine } from '../astrology/engines/game-plan.engine';
import { MuhuratEngine } from '../astrology/engines/muhurat.engine';
import { LocationData } from '../core/location/location.service';
import { TimeService } from '../core/time/time.service';
import { ChartGroundingService, ResolveChartRequest } from './chart-grounding.service';
import { VerifiedChartContext } from './interfaces/ai-chart-context.interface';

export interface AiContext {
  timestamp: string;
  timeZone: string;
  location: { lat: number; lon: number };
  gamePlan: any;
  panchang: any;
  planets: any;
  muhurat: any;
  verifiedChart?: VerifiedChartContext;
}

@Injectable()
export class ContextBuilder {
  constructor(
    private readonly syncService: AstrologySyncService,
    private readonly gamePlanEngine: GamePlanEngine,
    private readonly muhuratEngine: MuhuratEngine,
    private readonly timeService: TimeService,
    private readonly chartGrounding: ChartGroundingService,
  ) {}

  async buildRealTimeContext(
    date: Date,
    location: LocationData,
    chartReq?: ResolveChartRequest,
  ): Promise<AiContext> {
    // 1. Fetch structured calculated real-time data
    const { panchang, planets } = await this.syncService.getCombinedData(date, location);

    // 2. Generate personalized deterministic scores
    const focusWeights = { Career: 1.0, Love: 1.0, Money: 1.0 };
    const gamePlan = this.gamePlanEngine.generateDailyGamePlan(date, planets, panchang, focusWeights).data;

    // 3. Generate Muhurat
    const muhurat = this.muhuratEngine.calculateMuhurat('General', date, location, panchang).data;

    // 4. Resolve Verified Birth Chart (if profileId, birth details, or enriched question provided)
    let verifiedChart: VerifiedChartContext | undefined;
    if (chartReq) {
      verifiedChart = await this.chartGrounding.resolveChartContext(chartReq);
    }

    return {
      timestamp: this.timeService.getCurrentUtcTime().toISOString(),
      timeZone: location.timeZone,
      location: { lat: location.latitude, lon: location.longitude },
      gamePlan,
      panchang,
      planets,
      muhurat,
      verifiedChart,
    };
  }
}
