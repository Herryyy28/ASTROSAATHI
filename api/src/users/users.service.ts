import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import { UserProfile } from '../database/entities/profile.entity';
import { BirthProfile } from '../database/entities/birth_profile.entity';
import { BlockchainService } from '../database/services/blockchain.service';

export interface SyncUserInput {
  firebaseUid: string;
  email?: string;
  phoneNumber?: string;
  displayName?: string;
  authProvider?: string;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(UserProfile)
    private profileRepository: Repository<UserProfile>,
    @InjectRepository(BirthProfile)
    private birthProfileRepository: Repository<BirthProfile>,
    private readonly blockchainService: BlockchainService,
  ) { }

  async findOrCreateUser(input: SyncUserInput): Promise<User> {
    const incomingProvider = (input.authProvider || 'GOOGLE').trim().toUpperCase();
    let user = await this.userRepository.findOne({
      where: { firebaseUid: input.firebaseUid },
    });

    const now = new Date();
    if (!user) {
      user = this.userRepository.create({
        firebaseUid: input.firebaseUid,
        email: input.email?.trim() || null,
        phoneNumber: input.phoneNumber?.trim() || null,
        displayName: input.displayName?.trim() || null,
        authProvider: incomingProvider,
        role: 'USER',
        lastLoginAt: now,
      });
      await this.userRepository.save(user);
      this.logger.log(`Created new user via ${incomingProvider}: ${user.id}`);

      await this.blockchainService.recordBlock('USER_REGISTERED', {
        actorUid: user.firebaseUid,
        actorEmail: user.email || '',
        phoneNumber: user.phoneNumber || '',
        displayName: user.displayName || '',
        authProvider: user.authProvider,
        targetUserId: user.id,
        summary: `New user registered via ${user.authProvider}: ${user.displayName || user.email || user.phoneNumber || user.id}`,
      });
    } else {
      const changes: Record<string, { before: unknown; after: unknown }> = {};
      const prevLogin = user.lastLoginAt ? new Date(user.lastLoginAt) : null;

      const nextEmail = input.email?.trim();
      if (nextEmail && nextEmail !== (user.email || '')) {
        changes.email = { before: user.email || '', after: nextEmail };
        user.email = nextEmail;
      }

      const nextPhone = input.phoneNumber?.trim();
      if (nextPhone && nextPhone !== (user.phoneNumber || '')) {
        changes.phoneNumber = { before: user.phoneNumber || '', after: nextPhone };
        user.phoneNumber = nextPhone;
      }

      const nextName = input.displayName?.trim();
      if (nextName && nextName !== (user.displayName || '')) {
        changes.displayName = { before: user.displayName || '', after: nextName };
        user.displayName = nextName;
      }

      // Preserve EMAIL_PASSWORD base if incoming fallback omitted it unless verified Google
      let resolvedProvider = incomingProvider;
      if (
        (user.authProvider || '').startsWith('EMAIL_PASSWORD') &&
        incomingProvider === 'GOOGLE+PHONE'
      ) {
        resolvedProvider = 'EMAIL_PASSWORD+PHONE';
      } else if (
        (user.authProvider || '').startsWith('EMAIL_PASSWORD') &&
        incomingProvider === 'GOOGLE'
      ) {
        resolvedProvider = user.authProvider;
      }
      if (resolvedProvider && user.authProvider !== resolvedProvider) {
        changes.authProvider = {
          before: user.authProvider || '',
          after: resolvedProvider,
        };
        user.authProvider = resolvedProvider;
      }

      user.lastLoginAt = now;
      await this.userRepository.save(user);

      const changedFields = Object.keys(changes);
      const isNewSession =
        !prevLogin || now.getTime() - prevLogin.getTime() > 5 * 60 * 1000;
      if (changedFields.length > 0) {
        await this.blockchainService.recordBlock('USER_ACCOUNT_UPDATED', {
          actorUid: user.firebaseUid,
          actorEmail: user.email || '',
          targetUserId: user.id,
          authProvider: user.authProvider,
          changedFields,
          changes,
          summary: `Updated account (${changedFields.join(', ')}) for ${user.displayName || user.email || user.id}`,
        });
      } else if (isNewSession) {
        await this.blockchainService.recordBlock('USER_LOGIN', {
          actorUid: user.firebaseUid,
          actorEmail: user.email || '',
          targetUserId: user.id,
          authProvider: user.authProvider,
          summary: `User signed in via ${user.authProvider}: ${user.displayName || user.email || user.phoneNumber || user.id}`,
        });
      }
    }

    return user;
  }

  private normalizeDob(raw: unknown): string | undefined {
    if (raw === undefined || raw === null) return undefined;
    const s = String(raw).trim();
    if (!s) return undefined;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (m) {
      return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    throw new BadRequestException('Invalid date of birth format. Use YYYY-MM-DD.');
  }

  async upsertProfile(
    firebaseUid: string,
    profileData: Partial<UserProfile> & { focusAreas?: string[] },
  ): Promise<UserProfile> {
    let user = await this.userRepository.findOne({
      where: { firebaseUid },
      relations: ['profiles'],
    });
    if (!user) {
      user = await this.findOrCreateUser({
        firebaseUid,
        displayName: profileData.name ? String(profileData.name).trim() : undefined,
        authProvider: 'FIREBASE',
      });
      user.profiles = [];
    }

    let resolvedFocusWeights = profileData.focusWeights;
    if (!resolvedFocusWeights && Array.isArray(profileData.focusAreas)) {
      resolvedFocusWeights = {};
      for (const area of profileData.focusAreas) {
        const clean = String(area || '').trim();
        if (clean) resolvedFocusWeights[clean] = 1;
      }
    }

    const cleanName =
      profileData.name !== undefined ? String(profileData.name).trim() : undefined;
    const safeDob = this.normalizeDob(profileData.dob);
    const latNum = Number(profileData.birthLatitude);
    const lonNum = Number(profileData.birthLongitude);

    const normalizedData: Partial<UserProfile> = {
      ...(cleanName ? { name: cleanName } : {}),
      ...(safeDob !== undefined ? { dob: safeDob as any } : {}),
      ...(profileData.birthTime !== undefined
        ? { birthTime: this.normalizeTimeTo24h(String(profileData.birthTime)) }
        : {}),
      ...(profileData.birthLatitude !== undefined && Number.isFinite(latNum)
        ? { birthLatitude: latNum }
        : {}),
      ...(profileData.birthLongitude !== undefined && Number.isFinite(lonNum)
        ? { birthLongitude: lonNum }
        : {}),
      ...(profileData.birthTimeZone !== undefined
        ? { birthTimeZone: String(profileData.birthTimeZone || '5.5') }
        : {}),
      ...(profileData.birthCity !== undefined
        ? { birthCity: String(profileData.birthCity).trim().slice(0, 200) }
        : {}),
      ...(profileData.language !== undefined
        ? {
          language: String(profileData.language)
            .trim()
            .toLowerCase()
            .slice(0, 10),
        }
        : {}),
      ...(resolvedFocusWeights !== undefined
        ? { focusWeights: resolvedFocusWeights }
        : {}),
    };

    let profile = user.profiles && user.profiles.length > 0 ? user.profiles[0] : null;
    const isNew = !profile;
    const beforeSnapshot = profile
      ? {
        name: profile.name,
        dob: profile.dob,
        birthTime: profile.birthTime,
        birthCity: profile.birthCity || '',
        birthTimeZone: profile.birthTimeZone,
        language: profile.language || 'en',
      }
      : null;

    if (profile) {
      Object.assign(profile, normalizedData);
    } else {
      profile = this.profileRepository.create({
        name: cleanName || user.displayName || 'AstroSaathi User',
        dob: (safeDob || '1995-01-01') as any,
        birthTime: '12:00:00',
        birthLatitude: 28.6139,
        birthLongitude: 77.209,
        birthTimeZone: '5.5',
        ...normalizedData,
        user,
      });
    }

    if (cleanName && cleanName !== (user.displayName || '')) {
      user.displayName = cleanName;
      await this.userRepository.save(user);
    }

    const saved = await this.profileRepository.save(profile);

    await this.blockchainService.recordBlock(
      isNew ? 'USER_PROFILE_CREATED' : 'USER_PROFILE_UPDATED',
      {
        actorUid: user.firebaseUid,
        actorEmail: user.email || '',
        targetUserId: user.id,
        profileId: saved.id,
        name: saved.name,
        dob: saved.dob,
        birthTime: saved.birthTime,
        birthCity: saved.birthCity || '',
        birthTimeZone: saved.birthTimeZone,
        language: saved.language || 'en',
        ...(beforeSnapshot ? { before: beforeSnapshot } : {}),
        summary: `${isNew ? 'Completed' : 'Updated'} birth profile for ${saved.name}${saved.birthCity ? ` (${saved.birthCity})` : ''}`,
      },
    );

    return saved;
  }

  private normalizeTimeTo24h(raw: string): string {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '12:00:00';
    const m12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
    if (m12) {
      let hour = parseInt(m12[1], 10);
      const min = m12[2];
      const sec = m12[3] || '00';
      const mer = m12[4].toUpperCase();
      if (mer === 'PM' && hour < 12) hour += 12;
      if (mer === 'AM' && hour === 12) hour = 0;
      return `${String(hour).padStart(2, '0')}:${min}:${sec}`;
    }
    const m24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (m24) {
      const hour = Math.min(23, Math.max(0, parseInt(m24[1], 10)));
      const min = Math.min(59, Math.max(0, parseInt(m24[2], 10)));
      const sec = m24[3] ? Math.min(59, Math.max(0, parseInt(m24[3], 10))) : 0;
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    }
    return '12:00:00';
  }

  async getProfile(firebaseUid: string): Promise<UserProfile | null> {
    const user = await this.userRepository.findOne({
      where: { firebaseUid },
      relations: ['profiles'],
    });
    if (!user || !user.profiles || user.profiles.length === 0) {
      return null;
    }
    return user.profiles[0];
  }

  async getFullAccountState(firebaseUid: string) {
    const user = await this.userRepository.findOne({
      where: { firebaseUid },
      relations: ['profiles'],
    });
    if (!user) {
      return {
        user: null,
        profile: null,
        birthProfiles: [],
      };
    }
    const birthProfiles = await this.birthProfileRepository.find({
      where: { userId: user.id },
      order: { isPrimary: 'DESC', createdAt: 'ASC' },
    });
    const p0 = user.profiles && user.profiles.length > 0 ? user.profiles[0] : null;
    return {
      user: {
        id: user.id,
        firebaseUid: user.firebaseUid,
        displayName: user.displayName || '',
        email: user.email || '',
        phoneNumber: user.phoneNumber || '',
        authProvider: user.authProvider || 'UNKNOWN',
        role: user.role || 'USER',
        status: user.status || 'ACTIVE',
      },
      profile: p0
        ? {
          id: p0.id,
          name: p0.name,
          dob: p0.dob,
          birthTime: p0.birthTime,
          birthLatitude: p0.birthLatitude,
          birthLongitude: p0.birthLongitude,
          birthTimeZone: p0.birthTimeZone,
          birthCity: p0.birthCity || '',
          language: p0.language || 'en',
          focusWeights: p0.focusWeights || {},
          updatedAt: p0.updatedAt,
        }
        : null,
      birthProfiles,
    };
  }

  async deleteUserByFirebaseUid(firebaseUid: string) {
    const user = await this.userRepository.findOne({ where: { firebaseUid } });
    if (!user) {
      return { success: true, deleted: false };
    }
    const snapshot = {
      actorUid: firebaseUid,
      actorEmail: user.email || '',
      targetUserId: user.id,
      displayName: user.displayName || '',
      phoneNumber: user.phoneNumber || '',
      summary: `User self-deleted account (${user.email || user.phoneNumber || user.id})`,
    };
    await this.userRepository.remove(user);
    await this.blockchainService.recordBlock('USER_SELF_DELETED', snapshot);
    this.logger.log(`User self-deleted account: ${snapshot.targetUserId}`);
    return { success: true, deleted: true, id: snapshot.targetUserId };
  }
}
