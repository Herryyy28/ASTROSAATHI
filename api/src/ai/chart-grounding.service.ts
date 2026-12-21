import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import * as crypto from 'crypto';
import { AstrologySyncService } from '../astrology/astrology-sync.service';
import { ProfilesService } from '../profiles/profiles.service';
import { LocationData } from '../core/location/location.service';
import { VerifiedChartContext, VerifiedPlanetPlacement } from './interfaces/ai-chart-context.interface';

export interface ResolveChartRequest {
  profileId?: string;
  birthDetails?: {
    date: string;
    time?: string;
    location?: string;
    latitude?: number;
    longitude?: number;
    timezone?: string;
    name?: string;
  };
  question?: string;
  requestingUserId?: string;
}

@Injectable()
export class ChartGroundingService {
  private readonly logger = new Logger(ChartGroundingService.name);
  // In-memory memoization cache for calculated charts
  private readonly chartCache = new Map<string, VerifiedChartContext>();

  constructor(
    private readonly syncService: AstrologySyncService,
    private readonly profilesService: ProfilesService,
  ) {}

  /**
   * Resolves, calculates, and verifies the birth chart context for AI grounding.
   */
  async resolveChartContext(req: ResolveChartRequest): Promise<VerifiedChartContext> {
    // 1. Resolve Profile from DB if profileId supplied
    let dob = req.birthDetails?.date;
    let timeStr = req.birthDetails?.time;
    let lat = req.birthDetails?.latitude;
    let lon = req.birthDetails?.longitude;
    let tz = req.birthDetails?.timezone || '5.5';
    let seekerName = req.birthDetails?.name;
    let isTimeApproximate = false;

    if (req.profileId) {
      if (!req.requestingUserId) {
        throw new ForbiddenException('User authentication context required to access birth profiles.');
      }

      // Check ownership
      const userProfiles = await this.profilesService.getProfiles(req.requestingUserId);
      const matched = userProfiles.find((p) => p.id === req.profileId);
      if (!matched) {
        this.logger.warn(`User ${req.requestingUserId} attempted unauthorized access to profile ${req.profileId}`);
        throw new ForbiddenException('Access to the requested birth profile is unauthorized.');
      }

      dob = matched.dob;
      timeStr = matched.birthTime;
      lat = matched.latitude;
      lon = matched.longitude;
      tz = matched.timezone || tz;
      seekerName = matched.name;
    } else if (!req.birthDetails && req.requestingUserId) {
      // Milestone 6 Requirement 5: Reuse existing verified birth-chart & profile data
      const userProfiles = await this.profilesService.getProfiles(req.requestingUserId);
      if (userProfiles.length > 0) {
        const primary = userProfiles.find((p) => p.isPrimary) || userProfiles[0];
        req.profileId = primary.id;
        dob = primary.dob;
        timeStr = primary.birthTime;
        lat = primary.latitude;
        lon = primary.longitude;
        tz = primary.timezone || tz;
        seekerName = primary.name;
        this.logger.log(`Automatically reused verified profile ${primary.id} for user ${req.requestingUserId}`);
      }
    }

    // 2. Fallback: Parse embedded birth details from question (Flutter client format: [Seeker: ..., DOB: ..., Time: ..., Place: ...])
    if (!dob && req.question) {
      const match = req.question.match(/\[Seeker:\s*([^,]+),\s*DOB:\s*([^,]+),\s*Time:\s*([^,]+),\s*Place:\s*([^\]]+)\]/i);
      if (match) {
        seekerName = match[1].trim();
        dob = match[2].trim();
        timeStr = match[3].trim();
        // Location will use default or passed location
      }
    }

    // 3. Check if we have valid birth inputs
    if (!dob) {
      return this.createUncalculatedContext('No birth date provided for chart calculation.');
    }

    let parsedDob = new Date(dob);
    if (isNaN(parsedDob.getTime())) {
      // Try parsing YYYY-MM-DD or DD-MM-YYYY
      const parts = dob.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          parsedDob = new Date(`${parts[0]}-${parts[1]}-${parts[2]}T00:00:00Z`);
        } else if (parts[2].length === 4) {
          parsedDob = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00Z`);
        }
      }
    }

    if (isNaN(parsedDob.getTime())) {
      return this.createUncalculatedContext(`Invalid birth date format: "${dob}".`);
    }

    // Time handling
    if (!timeStr || !timeStr.includes(':')) {
      timeStr = '12:00';
      isTimeApproximate = true;
    } else {
      const [hh, mm] = timeStr.split(':');
      parsedDob.setHours(parseInt(hh, 10) || 12);
      parsedDob.setMinutes(parseInt(mm, 10) || 0);
    }

    const latitude = lat !== undefined && !isNaN(lat) ? lat : 28.6139; // New Delhi fallback
    const longitude = lon !== undefined && !isNaN(lon) ? lon : 77.2090;

    const locationObj: LocationData = {
      latitude,
      longitude,
      timeZone: tz,
    };

    // 4. Memoization / Cache Check with Anonymized Hash Reference
    const cacheKey = `chart-${req.profileId || 'adhoc'}-${parsedDob.toISOString()}-${timeStr}-${latitude}-${longitude}`;
    const safeRef = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 8);
    if (this.chartCache.has(cacheKey)) {
      this.logger.log(`[ChartGrounding] Cache hit for chart (ref=${safeRef})`);
      return this.chartCache.get(cacheKey)!;
    }

    // 5. Perform Real Astronomical Calculation
    try {
      this.logger.log(`[ChartGrounding] Performing verified ephemeris calculation (ref=${safeRef})`);
      const [chartRes, planetsRes] = await Promise.all([
        this.syncService.syncBirthChart(parsedDob, timeStr, locationObj),
        this.syncService.syncPlanetaryPositions(parsedDob, locationObj),
      ]);

      const lagnaSign = chartRes?.data?.ascendant || 'Aries';

      const signs = [
        'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
        'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'
      ];
      const lagnaIndex = signs.indexOf(lagnaSign) >= 0 ? signs.indexOf(lagnaSign) : 0;

      const verifiedPlanets: Record<string, VerifiedPlanetPlacement> = {};
      const housePlacements: Record<number, { sign: string; planets: string[] }> = {};

      for (let h = 1; h <= 12; h++) {
        const signIdx = (lagnaIndex + (h - 1)) % 12;
        housePlacements[h] = { sign: signs[signIdx], planets: [] };
      }

      if (planetsRes?.data) {
        for (const [key, p] of Object.entries<any>(planetsRes.data)) {
          const pSign = p.sign || 'Aries';
          const pSignIndex = signs.indexOf(pSign) >= 0 ? signs.indexOf(pSign) : 0;
          let calculatedHouse = ((pSignIndex - lagnaIndex) % 12) + 1;
          if (calculatedHouse <= 0) calculatedHouse += 12;

          const placement: VerifiedPlanetPlacement = {
            id: p.name ? p.name.toLowerCase() : key.toLowerCase(),
            name: p.name || key,
            sign: pSign,
            house: calculatedHouse,
            degree: parseFloat((p.degree ?? (p.longitude % 30)).toFixed(2)),
            nakshatra: p.nakshatra || 'Unknown',
            pada: p.pada || 1,
            retrograde: !!p.isRetrograde,
          };

          verifiedPlanets[placement.id] = placement;
          if (housePlacements[calculatedHouse]) {
            housePlacements[calculatedHouse].planets.push(placement.name);
          }
        }
      }

      const moon = verifiedPlanets['moon'] || {
        sign: 'Unknown',
        nakshatra: 'Unknown',
        pada: 1,
        degree: 0,
      };

      const result: VerifiedChartContext = {
        isCalculated: true,
        profileId: req.profileId,
        seekerName,
        birthDetails: {
          date: dob,
          time: timeStr,
          location: `${latitude}, ${longitude}`,
          latitude,
          longitude,
          timezone: tz,
          isTimeApproximate,
        },
        lagna: {
          sign: lagnaSign,
          isCalculated: true,
        },
        moonSign: {
          sign: moon.sign,
          nakshatra: moon.nakshatra,
          pada: moon.pada,
          degree: moon.degree,
        },
        planets: verifiedPlanets,
        houses: housePlacements,
        unsupportedFeatures: {
          divisionalCharts: {
            available: false,
            reason: 'Divisional charts (D9 Navamsha, D10 Dashamsha) are not currently calculated by the local astronomy engine.',
          },
          detailedDashas: {
            available: false,
            reason: 'Detailed Vimshottari dasha sub-periods (Antardasha/Pratyantardasha) are not currently computed by the local astronomy engine.',
          },
        },
        calculatedAt: new Date().toISOString(),
        engineVersion: 'LocalAstronomyEngine-1.0',
        ayanamsa: 'Lahiri (Chitrapaksha)',
        houseSystem: 'Equal House / Whole Sign from Janma Lagna',
      };

      this.chartCache.set(cacheKey, result);
      return result;
    } catch (err: any) {
      this.logger.error(`Failed to calculate chart: ${err.message}`);
      return this.createUncalculatedContext(`Calculation failed: ${err.message}`);
    }
  }

  private createUncalculatedContext(reason: string): VerifiedChartContext {
    return {
      isCalculated: false,
      lagna: { sign: 'Unknown', isCalculated: false },
      moonSign: { sign: 'Unknown', nakshatra: 'Unknown', pada: 1, degree: 0 },
      planets: {},
      houses: {},
      unsupportedFeatures: {
        divisionalCharts: { available: false, reason },
        detailedDashas: { available: false, reason },
      },
      calculatedAt: new Date().toISOString(),
      engineVersion: 'LocalAstronomyEngine-1.0',
      ayanamsa: 'Lahiri (Chitrapaksha)',
      houseSystem: 'Equal House / Whole Sign from Janma Lagna',
    };
  }
}
