import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

@Entity('knowledge_chunks')
export class KnowledgeChunk {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  bookId!: string;

  @Column()
  bookTitle!: string;

  @Column()
  author!: string;

  @Column()
  chapter!: string;

  @Column({ default: 1 })
  pageNumber!: number;

  @Column({ nullable: true })
  section?: string;

  @Column('text', { nullable: true })
  shloka?: string; // Original Sanskrit (Devanagari / IAST)

  @Column('text')
  translation!: string;

  @Column('text', { nullable: true })
  commentary?: string;

  @Column('simple-array', { nullable: true })
  keywords: string[] = [];

  @Column('text', { nullable: true })
  embedding?: string; // JSON string of float vector, or pgvector

  @Column('text')
  content!: string; // Full composite searchable text

  @Index()
  @Column({ unique: true })
  hash!: string; // SHA256 / MD5 for idempotency and duplicate prevention

  @CreateDateColumn()
  createdAt!: Date;
}
