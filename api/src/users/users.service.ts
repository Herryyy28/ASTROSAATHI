import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import { UserProfile } from '../database/entities/profile.entity';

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
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    @InjectRepository(UserProfile) private readonly profileRepository: Repository<UserProfile>,
  ) {}

  async findOrCreateUser(input: SyncUserInput): Promise<User> {
    const provider = input.authProvider || 'GOOGLE';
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
        authProvider: provider,
        role: 'USER',
        lastLoginAt: now,
      });
      await this.userRepository.save(user);
      this.logger.log(`Created new user via ${provider}: ${user.id}`);
    } else {
      if (input.email?.trim()) user.email = input.email.trim();
      if (input.phoneNumber?.trim()) user.phoneNumber = input.phoneNumber.trim();
      if (input.displayName?.trim()) user.displayName = input.displayName.trim();
      if (provider && user.authProvider !== provider) {
        user.authProvider = provider;
      }
      user.lastLoginAt = now;
      await this.userRepository.save(user);
    }

    return user;
  }

  async upsertProfile(
    firebaseUid: string,
    profileData: Partial<UserProfile>,
  ): Promise<UserProfile> {
    const user = await this.userRepository.findOne({
      where: { firebaseUid },
      relations: ['profiles'],
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const normalizedData: Partial<UserProfile> = {
      ...(profileData.name !== undefined ? { name: String(profileData.name).trim() } : {}),
      ...(profileData.dob !== undefined ? { dob: profileData.dob } : {}),
      ...(profileData.birthTime !== undefined
        ? { birthTime: this.normalizeTimeTo24h(String(profileData.birthTime)) }
        : {}),
      ...(profileData.birthLatitude !== undefined
        ? { birthLatitude: Number(profileData.birthLatitude) }
        : {}),
      ...(profileData.birthLongitude !== undefined
        ? { birthLongitude: Number(profileData.birthLongitude) }
        : {}),
      ...(profileData.birthTimeZone !== undefined
        ? { birthTimeZone: String(profileData.birthTimeZone) }
        : {}),
      ...(profileData.birthCity !== undefined
        ? { birthCity: String(profileData.birthCity).trim().slice(0, 200) }
        : {}),
      ...(profileData.language !== undefined
        ? { language: String(profileData.language).trim().toLowerCase().slice(0, 10) }
        : {}),
      ...(profileData.focusWeights !== undefined
        ? { focusWeights: profileData.focusWeights }
        : {}),
    };

    let profile = user.profiles.length > 0 ? user.profiles[0] : null;
    if (profile) {
      Object.assign(profile, normalizedData);
    } else {
      profile = this.profileRepository.create({
        ...normalizedData,
        user,
      });
    }

    return this.profileRepository.save(profile);
  }

  private normalizeTimeTo24h(raw: string): string {
    const trimmed = raw.trim();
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
    return trimmed;
  }

  async getProfile(firebaseUid: string): Promise<UserProfile> {
    const user = await this.userRepository.findOne({
      where: { firebaseUid },
      relations: ['profiles'],
    });
    if (!user || user.profiles.length === 0) {
      throw new NotFoundException('Profile not found');
    }
    return user.profiles[0];
  }

  async deleteUserByFirebaseUid(firebaseUid: string) {
    const user = await this.userRepository.findOne({ where: { firebaseUid } });
    if (!user) {
      return { success: true, deleted: false };
    }
    await this.userRepository.remove(user);
    this.logger.log(`User self-deleted account: ${user.id}`);
    return { success: true, deleted: true, id: user.id };
  }
}
