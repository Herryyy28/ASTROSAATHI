import { Entity, Column, PrimaryColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('knowledge_books')
export class KnowledgeBook {
  @PrimaryColumn()
  id!: string; // Slug, e.g. 'bphs', 'brihat-jataka'

  @Column()
  bookNumber!: number; // 1 to 50

  @Column()
  title!: string;

  @Column()
  author!: string;

  @Column({ default: 'Classical Jyotish' })
  category!: string;

  @Column()
  archiveSearchUrl!: string;

  @Column({ nullable: true })
  verifiedItemUrl?: string;

  @Column({ default: 'Standard Edition' })
  edition!: string;

  @Column({ default: 'Sanskrit & English' })
  language!: string;

  @Column({ nullable: true })
  publicationYear?: string;

  @Column({ default: 'Research Reference' })
  rightsStatus!: string;

  @Column({ default: 'Pending Upload' })
  fileAvailability!: string; // 'Available' | 'Pending Upload' | 'Restricted'

  @Column({ nullable: true })
  localFilePath?: string;

  @Column({ default: 'Pending' })
  ocrStatus!: string; // 'Digital Text' | 'OCR Processed' | 'Pending' | 'N/A'

  @Column({ default: 'Unindexed' })
  indexingStatus!: string; // 'Indexed' | 'Unindexed' | 'Processing' | 'Failed'

  @Column({ default: 'unverified' })
  ingestionStatus!: 'unverified' | 'rights_review' | 'authorized' | 'ready_to_ingest' | 'indexed' | 'failed';

  @Column({ default: false })
  isSearchOnlyUrl!: boolean;

  @Column({ nullable: true })
  licenseNotes?: string;

  @Column({ nullable: true })
  errorMessage?: string;

  @Column({ default: 0 })
  processedPages!: number;

  @Column({ default: 0 })
  totalChunks!: number;

  @Column({ nullable: true })
  checksum?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
