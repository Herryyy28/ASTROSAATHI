import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('subscription_orders')
export class SubscriptionOrder {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 128 })
  userId!: string; // Firebase UID

  @Column({ type: 'varchar', length: 255, default: '' })
  userEmail!: string;

  @Column({ type: 'varchar', length: 40, default: '' })
  userPhone!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  userName!: string;

  @Column({ type: 'varchar', length: 32 })
  planId!: string; // plan_1m | plan_3m | plan_1y

  @Column({ type: 'varchar', length: 80 })
  planName!: string;

  @Column({ type: 'int' })
  amountInr!: number; // 49 | 199 | 499

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'int' })
  durationDays!: number; // 30 | 90 | 365

  @Column({ type: 'varchar', length: 120, unique: true })
  razorpayOrderId!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  razorpayPaymentId!: string | null;

  @Column({ type: 'varchar', length: 24, default: 'CREATED' })
  status!: string; // CREATED | PAID | FAILED

  @Column({ type: 'varchar', length: 40, nullable: true })
  paymentMethod!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  validFrom!: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  validUntil!: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
