import { BadRequestException } from '@nestjs/common';

export interface ValidatedChatRequest {
  question: string;
  date: Date;
  location: {
    latitude: number;
    longitude: number;
    timeZone: string;
  };
  language: 'en' | 'hi' | 'gu';
  userId: string;
  conversationId?: string;
  saveMemoryConsent?: boolean;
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
}

export class AiChatValidator {
  private static userRateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
  private static readonly MAX_REQUESTS_PER_MINUTE = 20;

  static validate(
    rawBody: {
      question?: string;
      date?: string;
      lat?: any;
      lon?: any;
      tz?: any;
      language?: string;
      conversationId?: string;
      saveMemoryConsent?: boolean;
      profileId?: string;
      birthDetails?: any;
    },
    user?: { uid: string; email?: string }
  ): ValidatedChatRequest {
    // 1. Conversation Ownership
    if (!user || !user.uid) {
      throw new BadRequestException('User authentication context is required for chat conversations.');
    }
    const userId = user.uid;

    // 2. Question validation
    if (!rawBody || typeof rawBody.question !== 'string' || rawBody.question.trim().length === 0) {
      throw new BadRequestException('The "question" field is required and cannot be empty.');
    }
    const cleanQuestion = rawBody.question.trim();
    if (cleanQuestion.length < 2) {
      throw new BadRequestException('Question must be at least 2 characters long.');
    }
    if (cleanQuestion.length > 1000) {
      throw new BadRequestException('Question exceeds maximum permitted length of 1000 characters.');
    }

    // 3. Date validation
    let parsedDate = new Date();
    if (rawBody.date) {
      parsedDate = new Date(rawBody.date);
      if (isNaN(parsedDate.getTime())) {
        throw new BadRequestException('Invalid ISO date string provided.');
      }
    }

    // 4. Location coordinates validation
    const lat = rawBody.lat !== undefined ? parseFloat(rawBody.lat) : 28.6139; // New Delhi fallback
    const lon = rawBody.lon !== undefined ? parseFloat(rawBody.lon) : 77.2090;
    if (isNaN(lat) || lat < -90 || lat > 90) {
      throw new BadRequestException('Latitude must be a valid number between -90 and 90.');
    }
    if (isNaN(lon) || lon < -180 || lon > 180) {
      throw new BadRequestException('Longitude must be a valid number between -180 and 180.');
    }

    // 5. Language validation
    const rawLang = (rawBody.language || 'en').toLowerCase();
    const allowedLanguages: ('en' | 'hi' | 'gu')[] = ['en', 'hi', 'gu'];
    if (!allowedLanguages.includes(rawLang as any)) {
      throw new BadRequestException(`Language '${rawBody.language}' is not supported. Supported: 'en', 'hi', 'gu'.`);
    }

    // 6. Optional Conversation ID validation
    let cleanConversationId: string | undefined;
    if (rawBody.conversationId) {
      if (typeof rawBody.conversationId !== 'string' || rawBody.conversationId.trim().length === 0) {
        throw new BadRequestException('conversationId must be a valid non-empty string.');
      }
      cleanConversationId = rawBody.conversationId.trim();
    }

    // 7. Validate birthDetails if supplied directly
    let cleanBirthDetails: ValidatedChatRequest['birthDetails'] | undefined;
    if (rawBody.birthDetails && typeof rawBody.birthDetails === 'object') {
      const bd = rawBody.birthDetails;
      if (typeof bd.date !== 'string' || bd.date.trim().length === 0) {
        throw new BadRequestException('birthDetails.date must be a valid date string (e.g. YYYY-MM-DD).');
      }
      const parsedBdDate = new Date(bd.date.trim());
      if (isNaN(parsedBdDate.getTime()) && !/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(bd.date.trim()) && !/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(bd.date.trim())) {
        throw new BadRequestException('birthDetails.date is not a valid recognized date format.');
      }

      let bdLat: number | undefined;
      if (bd.latitude !== undefined && bd.latitude !== null && bd.latitude !== '') {
        bdLat = parseFloat(bd.latitude);
        if (isNaN(bdLat) || bdLat < -90 || bdLat > 90) {
          throw new BadRequestException('birthDetails.latitude must be between -90 and 90.');
        }
      }

      let bdLon: number | undefined;
      if (bd.longitude !== undefined && bd.longitude !== null && bd.longitude !== '') {
        bdLon = parseFloat(bd.longitude);
        if (isNaN(bdLon) || bdLon < -180 || bdLon > 180) {
          throw new BadRequestException('birthDetails.longitude must be between -180 and 180.');
        }
      }

      cleanBirthDetails = {
        date: bd.date.trim(),
        time: typeof bd.time === 'string' ? bd.time.trim() : undefined,
        location: typeof bd.location === 'string' ? bd.location.trim() : undefined,
        latitude: bdLat,
        longitude: bdLon,
        timezone: typeof bd.timezone === 'string' ? bd.timezone.trim() : undefined,
        name: typeof bd.name === 'string' ? bd.name.trim().slice(0, 100) : undefined,
      };
    }

    // 8. Rate Limiting Check
    this.checkRateLimit(userId);

    return {
      question: cleanQuestion,
      date: parsedDate,
      location: {
        latitude: lat,
        longitude: lon,
        timeZone: rawBody.tz ? String(rawBody.tz) : '5.5',
      },
      language: rawLang as 'en' | 'hi' | 'gu',
      userId,
      conversationId: cleanConversationId,
      saveMemoryConsent: Boolean(rawBody.saveMemoryConsent),
      profileId: rawBody.profileId ? String(rawBody.profileId).trim() : undefined,
      birthDetails: cleanBirthDetails,
    };
  }

  private static checkRateLimit(userId: string): void {
    const now = Date.now();
    const bucket = this.userRateLimitBuckets.get(userId);

    if (!bucket || now > bucket.resetAt) {
      this.userRateLimitBuckets.set(userId, { count: 1, resetAt: now + 60000 });
      return;
    }

    if (bucket.count >= this.MAX_REQUESTS_PER_MINUTE) {
      throw new BadRequestException('Rate limit exceeded: Maximum 20 chat questions per minute.');
    }

    bucket.count++;
  }
}
