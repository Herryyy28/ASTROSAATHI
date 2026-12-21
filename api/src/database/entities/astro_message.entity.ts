import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { AstroConversation } from './astro_conversation.entity';

@Entity('astro_messages')
export class AstroMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  userId!: string;

  @Index()
  @Column()
  conversationId!: string;

  @ManyToOne(() => AstroConversation, (conv) => conv.messages, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'conversationId' })
  conversation?: AstroConversation;

  @Column({ type: 'text' })
  userQuestion!: string;

  @Column({ type: 'text' })
  aiAnswer!: string;

  @Column({ type: 'simple-json', nullable: true })
  contextData: any;

  @CreateDateColumn()
  createdAt!: Date;
}
