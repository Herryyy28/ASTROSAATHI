import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('feedback_items')
export class FeedbackItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  userId!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userEmail!: string | null;

  @Column({ type: 'varchar', length: 40, default: 'OTHER' })
  category!: string; // CITY_REQUEST | BUG | FESTIVAL | OTHER

  @Column({ type: 'varchar', length: 200, nullable: true })
  cityName!: string | null;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'varchar', length: 24, default: 'OPEN' })
  status!: string; // OPEN | IN_PROGRESS | RESOLVED

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
