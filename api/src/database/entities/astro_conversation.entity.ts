import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { AstroMessage } from './astro_message.entity';

@Entity('astro_conversations')
export class AstroConversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  userId!: string;

  @Column({ default: 'Astrology Guidance' })
  title!: string;

  @Column({ nullable: true })
  profileId?: string;

  @Column({ type: 'text', nullable: true })
  summary?: string;

  @Column({ default: 'active' })
  status!: 'active' | 'archived';

  @Column({ default: 0 })
  messageCount!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @OneToMany(() => AstroMessage, (msg) => msg.conversation)
  messages?: AstroMessage[];
}
