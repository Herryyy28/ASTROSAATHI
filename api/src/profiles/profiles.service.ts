import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BirthProfile } from '../database/entities/birth_profile.entity';
import { User } from '../database/entities/user.entity';
import { BlockchainService } from '../database/services/blockchain.service';

export interface BirthProfileDto {
  id: string;
  userId: string;
  name: string;
  relationship: string;
  dob: string;
  birthTime: string;
  birthPlace: string;
  latitude: number;
  longitude: number;
  timezone: string;
  isPrimary: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

@Injectable()
export class ProfilesService {
  constructor(
    @InjectRepository(BirthProfile)
    private readonly birthProfileRepo: Repository<BirthProfile>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly blockchainService: BlockchainService,
  ) {}

  private async resolveOrCreateUser(firebaseUid: string): Promise<User> {
    let user = await this.userRepo.findOne({ where: { firebaseUid } });
    if (!user) {
      user = this.userRepo.create({
        firebaseUid,
        authProvider: 'FIREBASE',
        role: 'USER',
        status: 'ACTIVE',
        lastLoginAt: new Date(),
      });
      user = await this.userRepo.save(user);
    }
    return user;
  }

  private toDto(entity: BirthProfile): BirthProfileDto {
    return {
      id: entity.id,
      userId: entity.userId,
      name: entity.name,
      relationship: entity.relationship || 'Self',
      dob: entity.dob,
      birthTime: entity.birthTime,
      birthPlace: entity.birthPlace,
      latitude: Number(entity.latitude ?? 28.6139),
      longitude: Number(entity.longitude ?? 77.209),
      timezone: entity.timezone || '5.5',
      isPrimary: Boolean(entity.isPrimary),
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  async getProfiles(firebaseUid: string): Promise<BirthProfileDto[]> {
    const user = await this.userRepo.findOne({ where: { firebaseUid } });
    if (!user) return [];
    const rows = await this.birthProfileRepo.find({
      where: { userId: user.id },
      order: { isPrimary: 'DESC', createdAt: 'ASC' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async createProfile(
    firebaseUid: string,
    data: Partial<Omit<BirthProfileDto, 'userId' | 'id'>>,
  ): Promise<BirthProfileDto> {
    const name = String(data?.name || '').trim();
    const dob = String(data?.dob || '').trim();
    const birthTime = String(data?.birthTime || '12:00').trim();
    const birthPlace = String(data?.birthPlace || 'New Delhi, India').trim();
    if (!name || !dob) {
      throw new BadRequestException('Name and Date of Birth are required.');
    }

    const user = await this.resolveOrCreateUser(firebaseUid);
    const existingCount = await this.birthProfileRepo.count({
      where: { userId: user.id },
    });
    const makePrimary = Boolean(data?.isPrimary) || existingCount === 0;
    if (makePrimary && existingCount > 0) {
      await this.birthProfileRepo.update(
        { userId: user.id },
        { isPrimary: false },
      );
    }

    const created = this.birthProfileRepo.create({
      userId: user.id,
      name: name.slice(0, 120),
      relationship: String(data?.relationship || 'Family').trim().slice(0, 40) || 'Family',
      dob: dob.slice(0, 20),
      birthTime: birthTime.slice(0, 24),
      birthPlace: birthPlace.slice(0, 160),
      latitude: Number.isFinite(Number(data?.latitude)) ? Number(data?.latitude) : 28.6139,
      longitude: Number.isFinite(Number(data?.longitude)) ? Number(data?.longitude) : 77.209,
      timezone: String(data?.timezone || '5.5').trim().slice(0, 32),
      isPrimary: makePrimary,
    });
    const saved = await this.birthProfileRepo.save(created);

    await this.blockchainService.recordBlock('PROFILE_FAMILY_CREATED', {
      actorUid: firebaseUid,
      actorEmail: user.email || '',
      targetUserId: user.id,
      profileId: saved.id,
      name: saved.name,
      relationship: saved.relationship,
      dob: saved.dob,
      birthPlace: saved.birthPlace,
      summary: `Added family profile "${saved.name}" (${saved.relationship})`,
    });

    return this.toDto(saved);
  }

  async updateProfile(
    firebaseUid: string,
    id: string,
    data: Partial<Omit<BirthProfileDto, 'userId' | 'id'>>,
  ): Promise<BirthProfileDto | null> {
    const user = await this.userRepo.findOne({ where: { firebaseUid } });
    if (!user) return null;
    const target = await this.birthProfileRepo.findOne({
      where: { id, userId: user.id },
    });
    if (!target) return null;

    const before = this.toDto(target);
    if (typeof data?.name === 'string' && data.name.trim()) {
      target.name = data.name.trim().slice(0, 120);
    }
    if (typeof data?.relationship === 'string' && data.relationship.trim()) {
      target.relationship = data.relationship.trim().slice(0, 40);
    }
    if (typeof data?.dob === 'string' && data.dob.trim()) {
      target.dob = data.dob.trim().slice(0, 20);
    }
    if (typeof data?.birthTime === 'string' && data.birthTime.trim()) {
      target.birthTime = data.birthTime.trim().slice(0, 24);
    }
    if (typeof data?.birthPlace === 'string' && data.birthPlace.trim()) {
      target.birthPlace = data.birthPlace.trim().slice(0, 160);
    }
    if (Number.isFinite(Number(data?.latitude))) {
      target.latitude = Number(data?.latitude);
    }
    if (Number.isFinite(Number(data?.longitude))) {
      target.longitude = Number(data?.longitude);
    }
    if (typeof data?.timezone === 'string' && data.timezone.trim()) {
      target.timezone = data.timezone.trim().slice(0, 32);
    }
    if (data?.isPrimary === true) {
      await this.birthProfileRepo.update(
        { userId: user.id },
        { isPrimary: false },
      );
      target.isPrimary = true;
    }

    const saved = await this.birthProfileRepo.save(target);
    await this.blockchainService.recordBlock('PROFILE_FAMILY_UPDATED', {
      actorUid: firebaseUid,
      actorEmail: user.email || '',
      targetUserId: user.id,
      profileId: saved.id,
      name: saved.name,
      before: {
        name: before.name,
        relationship: before.relationship,
        dob: before.dob,
        birthTime: before.birthTime,
        birthPlace: before.birthPlace,
      },
      after: {
        name: saved.name,
        relationship: saved.relationship,
        dob: saved.dob,
        birthTime: saved.birthTime,
        birthPlace: saved.birthPlace,
      },
      summary: `Updated family profile "${saved.name}" (${saved.relationship})`,
    });

    return this.toDto(saved);
  }

  async setPrimary(firebaseUid: string, id: string): Promise<BirthProfileDto | null> {
    const user = await this.userRepo.findOne({ where: { firebaseUid } });
    if (!user) return null;
    const target = await this.birthProfileRepo.findOne({
      where: { id, userId: user.id },
    });
    if (!target) return null;

    await this.birthProfileRepo.update({ userId: user.id }, { isPrimary: false });
    target.isPrimary = true;
    const saved = await this.birthProfileRepo.save(target);

    await this.blockchainService.recordBlock('PROFILE_PRIMARY_SET', {
      actorUid: firebaseUid,
      actorEmail: user.email || '',
      targetUserId: user.id,
      profileId: saved.id,
      name: saved.name,
      summary: `Set primary birth profile to "${saved.name}"`,
    });

    return this.toDto(saved);
  }

  async deleteProfile(firebaseUid: string, id: string): Promise<boolean> {
    const user = await this.userRepo.findOne({ where: { firebaseUid } });
    if (!user) return false;
    const target = await this.birthProfileRepo.findOne({
      where: { id, userId: user.id },
    });
    if (!target) return false;

    const removedName = target.name;
    const wasPrimary = target.isPrimary;
    await this.birthProfileRepo.remove(target);

    if (wasPrimary) {
      const remaining = await this.birthProfileRepo.find({
        where: { userId: user.id },
        order: { createdAt: 'ASC' },
        take: 1,
      });
      if (remaining.length > 0) {
        remaining[0].isPrimary = true;
        await this.birthProfileRepo.save(remaining[0]);
      }
    }

    await this.blockchainService.recordBlock('PROFILE_FAMILY_DELETED', {
      actorUid: firebaseUid,
      actorEmail: user.email || '',
      targetUserId: user.id,
      profileId: id,
      name: removedName,
      summary: `Deleted family profile "${removedName}"`,
    });

    return true;
  }
}
