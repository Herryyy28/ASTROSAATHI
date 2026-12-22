import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('notification_campaigns')
export class NotificationCampaign {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'varchar', length: 320 })
  body!: string;

  @Column({ type: 'varchar', length: 24, default: 'ALL' })
  audience!: string; // ALL | EN | HI | GU | FREE | PRO

  @Column({ type: 'varchar', length: 32, default: 'QUEUED' })
  status!: string; // SENT | QUEUED_NO_CREDS | FAILED

  @Column({ type: 'varchar', length: 240, default: '' })
  note!: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  sentBy!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
