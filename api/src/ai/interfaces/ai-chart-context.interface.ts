/**
 * Typed Verified Chart Context for AI Grounding
 * Represents calculations performed exclusively by the backend calculation engine.
 */

export interface VerifiedPlanetPlacement {
  id: string;
  name: string;
  sign: string;
  house: number;
  degree: number;
  nakshatra: string;
  pada: number;
  retrograde: boolean;
}

export interface VerifiedChartContext {
  isCalculated: boolean;
  profileId?: string;
  seekerName?: string;
  birthDetails?: {
    date: string;
    time: string;
    location: string;
    latitude: number;
    longitude: number;
    timezone: string;
    isTimeApproximate?: boolean;
  };
  lagna: {
    sign: string;
    degree?: number;
    isCalculated: boolean;
  };
  moonSign: {
    sign: string;
    nakshatra: string;
    pada: number;
    degree: number;
  };
  planets: Record<string, VerifiedPlanetPlacement>;
  houses: Record<number, { sign: string; planets: string[] }>;
  unsupportedFeatures: {
    divisionalCharts: { available: boolean; reason: string };
    detailedDashas: { available: boolean; reason: string };
  };
  calculatedAt: string;
  engineVersion: string;
  ayanamsa: string;
  houseSystem: string;
}
