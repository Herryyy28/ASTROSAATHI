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

    let profile = user.profiles.length > 0 ? user.profiles[0] : null;
    if (profile) {
      Object.assign(profile, profileData);
    } else {
      profile = this.profileRepository.create({
        ...profileData,
        user,
      });
    }

    return this.profileRepository.save(profile);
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
}
