import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('content_reports')
export class ContentReport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  userId!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userEmail!: string | null;

  @Column({ type: 'varchar', length: 40, default: 'AI_REPLY' })
  source!: string; // AI_REPLY | CONTENT

  @Column({ type: 'varchar', length: 120, default: 'Inaccurate or unsafe' })
  reason!: string;

  @Column({ type: 'text' })
  excerpt!: string;

  @Column({ type: 'varchar', length: 24, default: 'OPEN' })
  status!: string; // OPEN | REVIEWED | DISMISSED

  @Column({ type: 'varchar', length: 16, default: 'LOW' })
  aiRiskLevel!: string; // LOW | MEDIUM | HIGH

  @Column({ type: 'varchar', length: 240, default: '' })
  aiTriageNote!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
