import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export type MemoryCategory = 'preference' | 'life_context' | 'astrological_focus' | 'remedy_tracking';

@Entity('astro_memories')
export class AstroMemory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  userId!: string;

  @Column({ default: 'life_context' })
  category!: MemoryCategory;

  @Column()
  key!: string; // e.g. 'preferred_language', 'explanation_depth', 'career_goal', 'family_context'

  @Column({ type: 'text' })
  value!: string; // e.g. 'Detailed classical analysis with Sanskrit verses', 'Seeking promotion to Executive Director in IT'

  @Column({ default: true })
  userApproved!: boolean; // Only explicitly user-approved memories can be stored/recalled

  @Column({ nullable: true })
  sourceConversationId?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
