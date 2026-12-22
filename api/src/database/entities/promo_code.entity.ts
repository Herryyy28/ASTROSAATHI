import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('promo_codes')
export class PromoCode {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 32, unique: true })
  code!: string;

  @Column({ type: 'int', default: 0 })
  discountPercent!: number;

  @Column({ type: 'int', default: 0 })
  freeProDays!: number;

  @Column({ type: 'int', default: 100 })
  maxUses!: number;

  @Column({ type: 'int', default: 0 })
  usedCount!: number;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt!: Date | null;

  @Column({ type: 'boolean', default: true })
  active!: boolean;

  @Column({ type: 'varchar', length: 200, default: '' })
  note!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
