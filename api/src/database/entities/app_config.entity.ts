import { Entity, PrimaryColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity('app_config')
export class AppConfigEntity {
  @PrimaryColumn({ type: 'varchar', length: 32, default: 'default' })
  id!: string;

  @Column({ type: 'boolean', default: false })
  maintenanceEnabled!: boolean;

  @Column({ type: 'varchar', length: 300, default: '' })
  maintenanceMessage!: string;

  @Column({ type: 'boolean', default: false })
  bannerEnabled!: boolean;

  @Column({ type: 'varchar', length: 120, default: '' })
  bannerTitle!: string;

  @Column({ type: 'varchar', length: 300, default: '' })
  bannerBody!: string;

  @Column({ type: 'varchar', length: 24, default: '1.0.0' })
  minAppVersion!: string;

  @Column({ type: 'boolean', default: false })
  aiChatEnabled!: boolean;

  @Column({ type: 'int', default: 3 })
  aiFreeDailyLimit!: number;

  @Column({ type: 'int', default: 500 })
  aiDailyRequestCap!: number;

  @Column({ type: 'float', default: 0.35 })
  aiTemperature!: number;

  @Column({ type: 'text', default: '' })
  aiSystemPrompt!: string;

  @Column({ type: 'varchar', length: 400, default: 'medical diagnosis, legal guarantees, death predictions, lottery numbers' })
  aiBlockedTopics!: string;

  @Column({ type: 'int', default: 49 })
  plan1mInr!: number;

  @Column({ type: 'int', default: 129 })
  plan3mInr!: number;

  @Column({ type: 'int', default: 499 })
  plan1yInr!: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  updatedBy!: string | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
