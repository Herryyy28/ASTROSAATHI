import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('festivals')
export class FestivalItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  date!: string; // YYYY-MM-DD

  @Column({ type: 'varchar', length: 120 })
  titleEn!: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  titleHi!: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  titleGu!: string;

  @Column({ type: 'varchar', length: 400, default: '' })
  description!: string;

  @Column({ type: 'varchar', length: 32, default: 'FESTIVAL' })
  kind!: string; // FESTIVAL | VRAT | EKADASHI | ECLIPSE

  @Column({ type: 'text', default: '' })
  aiGuideEn!: string;

  @Column({ type: 'text', default: '' })
  aiGuideHi!: string;

  @Column({ type: 'text', default: '' })
  aiGuideGu!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
