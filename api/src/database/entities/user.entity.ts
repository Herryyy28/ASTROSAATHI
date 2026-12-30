import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { UserProfile } from './profile.entity';
import { BirthProfile } from './birth_profile.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  phoneNumber!: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  displayName!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  firebaseUid!: string;

  @Column({ type: 'varchar', length: 50, default: 'GOOGLE' })
  authProvider!: string;

  @Column({ type: 'varchar', length: 20, default: 'USER' })
  role!: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status!: string;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  adminNotes!: string | null;

  @Column({ type: 'varchar', length: 240, default: '' })
  adminTags!: string;

  @Column({ type: 'varchar', length: 24, nullable: true })
  referralCode!: string | null;

  @Column({ type: 'varchar', length: 24, nullable: true })
  referredBy!: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  adminPasswordHash!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @OneToMany(() => UserProfile, profile => profile.user)
  profiles!: UserProfile[];

  @OneToMany(() => BirthProfile, birthProfile => birthProfile.user)
  birthProfiles!: BirthProfile[];
}
