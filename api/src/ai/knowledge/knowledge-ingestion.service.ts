import { Injectable, Logger, OnModuleInit, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import { KnowledgeBook } from '../../database/entities/knowledge_book.entity';
import { KnowledgeChunk } from '../../database/entities/knowledge_chunk.entity';
import { VEDIC_BOOKS_50_CATALOG, VedicBookEntry } from './vedic-books-catalog';
import { VEDIC_CLASSICAL_CHUNKS, VedicClassicalChunkData } from './vedic-classical-chunks';
import { EmbeddingService } from './embedding.service';

export interface IngestDocumentOptions {
  bookId: string;
  filePath?: string;
  rawText?: string;
  defaultChapter?: string;
  section?: string;
  startPage?: number;
  skipRightsCheck?: boolean; // For explicit admin overrides
}

export interface IngestionResult {
  bookId: string;
  bookTitle: string;
  status: 'indexed' | 'failed' | 'skipped';
  ingestedChunks: number;
  skippedDuplicates: number;
  message?: string;
}

@Injectable()
export class KnowledgeIngestionService implements OnModuleInit {
  private readonly logger = new Logger(KnowledgeIngestionService.name);

  constructor(
    @InjectRepository(KnowledgeBook)
    private readonly bookRepo: Repository<KnowledgeBook>,
    @InjectRepository(KnowledgeChunk)
    private readonly chunkRepo: Repository<KnowledgeChunk>,
    private readonly embeddingService: EmbeddingService,
  ) {}

  async onModuleInit() {
    await this.seedBookCatalogAndClassicalCorpus();
  }

  /**
   * Initializes the 50-book catalog in the database and seeds verified classical passages with embeddings.
   * Ensures strict rights tracking: search-only URLs are flagged, and only authorized/public-domain
   * texts can be indexed.
   */
  async seedBookCatalogAndClassicalCorpus(): Promise<{ booksSeeded: number; chunksSeeded: number }> {
    this.logger.log('Synchronizing 50 Vedic Astrology Books catalog with strict rights safeguards...');
    let booksCount = 0;

    for (const item of VEDIC_BOOKS_50_CATALOG) {
      const existing = await this.bookRepo.findOne({ where: { id: item.id } });
      const isSearchOnly = !item.verifiedItemUrl && item.archiveSearchUrl.includes('/search?');
      
      let mappedIngestionStatus: 'unverified' | 'rights_review' | 'authorized' | 'ready_to_ingest' | 'indexed' | 'failed' = 'unverified';
      if (item.indexingStatus === 'Indexed') {
        mappedIngestionStatus = 'indexed';
      } else if (item.rightsStatus.includes('Copyright Protected')) {
        mappedIngestionStatus = 'rights_review';
      } else if (item.verifiedItemUrl) {
        mappedIngestionStatus = 'authorized';
      }

      if (!existing) {
        const book = this.bookRepo.create({
          id: item.id,
          bookNumber: item.bookNumber,
          title: item.title,
          author: item.author,
          category: item.category,
          archiveSearchUrl: item.archiveSearchUrl,
          verifiedItemUrl: item.verifiedItemUrl,
          isSearchOnlyUrl: isSearchOnly,
          edition: item.edition,
          language: item.language,
          publicationYear: item.publicationYear,
          rightsStatus: item.rightsStatus,
          ingestionStatus: mappedIngestionStatus,
          fileAvailability: item.fileAvailability,
          ocrStatus: item.ocrStatus,
          indexingStatus: item.indexingStatus,
          processedPages: item.processedPages,
          totalChunks: item.totalChunks,
        });
        await this.bookRepo.save(book);
        booksCount++;
      } else {
        // Ensure status alignment for existing books
        existing.ingestionStatus = mappedIngestionStatus;
        existing.isSearchOnlyUrl = isSearchOnly;
        await this.bookRepo.save(existing);
      }
    }

    this.logger.log('Seeding verified classical knowledge chunks with embeddings...');
    let chunksCount = 0;
    for (const chunkData of VEDIC_CLASSICAL_CHUNKS) {
      // If this book is already fully indexed with real PDF extractions, skip synthetic seed chunks
      const existingBook = await this.bookRepo.findOne({ where: { id: chunkData.bookId } });
      if (existingBook && existingBook.indexingStatus === 'Indexed' && existingBook.localFilePath) {
        continue;
      }
      const hash = chunkData.hash || this.computeHash(`${chunkData.bookId}_${chunkData.chapter}_${chunkData.pageNumber}_${chunkData.content}`);
      const existing = await this.chunkRepo.findOne({ where: { hash } });
      if (!existing) {
        // Calculate semantic vector embedding for persistent vector retrieval
        const embeddingVec = await this.embeddingService.generateEmbedding(chunkData.content);
        
        const chunk = this.chunkRepo.create({
          bookId: chunkData.bookId,
          bookTitle: chunkData.bookTitle,
          author: chunkData.author,
          chapter: chunkData.chapter,
          pageNumber: chunkData.pageNumber,
          section: 'Classical Fundamentals',
          shloka: chunkData.shloka,
          translation: chunkData.translation,
          commentary: chunkData.commentary,
          keywords: chunkData.keywords,
          content: chunkData.content,
          embedding: JSON.stringify(embeddingVec),
          hash: hash,
        });
        await this.chunkRepo.save(chunk);
        chunksCount++;
      }
    }

    this.logger.log(`Synchronization complete: ${booksCount} new catalog entries, ${chunksCount} new chunks indexed.`);
    return { booksSeeded: booksCount, chunksSeeded: chunksCount };
  }

  /**
   * Normalizes document text while carefully preserving Sanskrit verse structure (Shlokas with danda । or ॥)
   * and removing OCR artifacts/line-wrap hyphens.
   */
  normalizeDocumentText(rawText: string): string {
    if (!rawText) return '';
    return rawText
      // Replace Windows CRLF with LF
      .replace(/\r\n/g, '\n')
      // Fix hyphenated line breaks (e.g. "astro-\nlogy" -> "astrology")
      .replace(/(\w+)-\n(\w+)/g, '$1$2')
      // Normalize multiple horizontal spaces into single space without destroying newlines
      .replace(/[ \t]+/g, ' ')
      // Normalize excessive empty lines to double newlines (paragraph boundary)
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * Shloka-aware text chunker that preserves Sanskrit verse structure, chapter, section, and page references.
   */
  chunkVedicText(
    text: string,
    metadata: { bookId: string; bookTitle: string; author: string; chapter: string; section?: string; pageNumber: number }
  ): Partial<KnowledgeChunk>[] {
    const normalized = this.normalizeDocumentText(text);
    const chunks: Partial<KnowledgeChunk>[] = [];
    
    // Split by double newline or Shloka closing markers (॥ or danda)
    const rawSections = normalized.split(/\n\s*\n/);

    for (let i = 0; i < rawSections.length; i++) {
      const sectionText = rawSections[i].trim();
      if (sectionText.length < 25) continue; // Skip noise

      // Detect Sanskrit verses if enclosed in Devanagari or ending with double danda ॥
      const isShloka = /[\u0900-\u097F]+/.test(sectionText) || sectionText.includes('॥') || sectionText.includes('।');
      
      let shloka: string | undefined;
      let translation: string = sectionText;

      if (isShloka) {
        shloka = sectionText;
        // If next section is translation, pair them together
        if (i + 1 < rawSections.length && !/[\u0900-\u097F]{10,}/.test(rawSections[i + 1])) {
          translation = rawSections[i + 1].trim();
          i++; // Advance past translation
        } else {
          translation = 'Classical Sanskrit verse on fundamental Vedic principles.';
        }
      }

      const compositeContent = `${metadata.bookTitle} - ${metadata.chapter} [P.${metadata.pageNumber}${metadata.section ? ', ' + metadata.section : ''}]: ${shloka ? shloka + ' ' : ''}${translation}`.trim();
      const hash = this.computeHash(`${metadata.bookId}_${metadata.chapter}_${metadata.pageNumber}_${metadata.section || ''}_${shloka || ''}_${translation}`);

      chunks.push({
        bookId: metadata.bookId,
        bookTitle: metadata.bookTitle,
        author: metadata.author,
        chapter: metadata.chapter,
        section: metadata.section || 'General',
        pageNumber: metadata.pageNumber,
        shloka,
        translation,
        content: compositeContent,
        keywords: this.extractKeywords(compositeContent),
        hash,
      });
    }

    return chunks;
  }

  /**
   * Ingest an authorized document into the knowledge engine.
   * Enforces mandatory safeguards:
   * 1. Search-results pages cannot be ingested as books.
   * 2. Unverified or in-copyright sources without rights clearance are rejected.
   * 3. Idempotently skips duplicates via SHA-256 hash.
   * 4. Calculates persistent vector embeddings.
   * 5. Runs post-ingestion verification before updating status to 'indexed'.
   */
  async ingestDocument(options: IngestDocumentOptions): Promise<IngestionResult> {
    const book = await this.bookRepo.findOne({ where: { id: options.bookId } });
    if (!book) {
      throw new NotFoundException(`Book with id '${options.bookId}' not found in registry.`);
    }

    // SAFEGUARD 1: Rights & Permission verification (strictly enforced first)
    if (!options.skipRightsCheck) {
      if (book.rightsStatus.includes('Copyright Protected') || book.ingestionStatus === 'rights_review') {
        throw new ForbiddenException(
          `Cannot ingest book '${book.title}': Rights status is '${book.rightsStatus}'. Ingestion is permitted only for authorized public domain or explicitly licensed texts.`
        );
      }
      if (book.ingestionStatus === 'unverified') {
        throw new ForbiddenException(
          `Cannot ingest book '${book.title}': Status is 'unverified'. Verification and copyright review are required before ingestion.`
        );
      }
    }

    // SAFEGUARD 2: Reject Search-Results URLs
    if (book.isSearchOnlyUrl && !book.verifiedItemUrl) {
      book.ingestionStatus = 'failed';
      book.errorMessage = 'Search-results page cannot be treated as a book. A verified edition URL or authorized document file is required.';
      await this.bookRepo.save(book);
      throw new BadRequestException(book.errorMessage);
    }

    // Load content: from filePath or rawText
    let contentToProcess = options.rawText || '';
    if (!contentToProcess && options.filePath) {
      if (!fs.existsSync(options.filePath)) {
        throw new NotFoundException(`File not found at path: ${options.filePath}`);
      }
      contentToProcess = fs.readFileSync(options.filePath, 'utf8');
    }

    if (!contentToProcess || contentToProcess.trim().length === 0) {
      throw new BadRequestException(`No content provided for ingestion of book '${book.title}'.`);
    }

    // Chunk text
    const chunks = this.chunkVedicText(contentToProcess, {
      bookId: book.id,
      bookTitle: book.title,
      author: book.author,
      chapter: options.defaultChapter || 'Chapter 1',
      section: options.section,
      pageNumber: options.startPage || 1,
    });

    if (chunks.length === 0) {
      throw new BadRequestException('Content was too short or contained no valid textual sections for chunking.');
    }

    let ingested = 0;
    let skipped = 0;

    for (const chunkData of chunks) {
      const existing = await this.chunkRepo.findOne({ where: { hash: chunkData.hash } });
      if (existing) {
        skipped++;
      } else {
        // Generate persistent embedding
        const embedding = await this.embeddingService.generateEmbedding(chunkData.content!);

        const chunk = this.chunkRepo.create({
          ...chunkData,
          embedding: JSON.stringify(embedding),
        });
        await this.chunkRepo.save(chunk);
        ingested++;
      }
    }

    // SAFEGUARD 3: Verification Check before setting status to 'indexed'
    const totalBookChunks = await this.chunkRepo.count({ where: { bookId: book.id } });
    if (totalBookChunks === 0) {
      book.ingestionStatus = 'failed';
      book.indexingStatus = 'Failed';
      book.errorMessage = 'Ingestion produced zero persistent chunks in the database.';
      await this.bookRepo.save(book);
      return {
        bookId: book.id,
        bookTitle: book.title,
        status: 'failed',
        ingestedChunks: 0,
        skippedDuplicates: skipped,
        message: book.errorMessage,
      };
    }

    // Verified successfully
    book.ingestionStatus = 'indexed';
    book.indexingStatus = 'Indexed';
    book.totalChunks = totalBookChunks;
    book.errorMessage = undefined;
    await this.bookRepo.save(book);

    this.logger.log(`Successfully ingested ${ingested} chunks (${skipped} duplicates skipped) for '${book.title}'.`);
    return {
      bookId: book.id,
      bookTitle: book.title,
      status: 'indexed',
      ingestedChunks: ingested,
      skippedDuplicates: skipped,
    };
  }

  /**
   * Delete / remove all indexed chunks for a book and reset its ingestion status.
   */
  async removeBookChunks(bookId: string): Promise<{ deletedChunks: number; bookId: string }> {
    const book = await this.bookRepo.findOne({ where: { id: bookId } });
    if (!book) {
      throw new NotFoundException(`Book with id '${bookId}' not found.`);
    }

    const chunks = await this.chunkRepo.find({ where: { bookId } });
    const count = chunks.length;
    if (count > 0) {
      await this.chunkRepo.remove(chunks);
    }

    book.totalChunks = 0;
    book.indexingStatus = 'Unindexed';
    book.ingestionStatus = book.rightsStatus.includes('Copyright') ? 'rights_review' : 'ready_to_ingest';
    await this.bookRepo.save(book);

    this.logger.log(`Removed ${count} chunks for book '${book.title}'. Status reset to '${book.ingestionStatus}'.`);
    return { deletedChunks: count, bookId };
  }

  /**
   * Returns current statistics across the 50-book registry with breakdown by status.
   */
  async getRegistryStats() {
    const totalBooks = await this.bookRepo.count();
    const indexedBooks = await this.bookRepo.count({ where: { ingestionStatus: 'indexed' } });
    const authorizedBooks = await this.bookRepo.count({ where: { ingestionStatus: 'authorized' } });
    const rightsReviewBooks = await this.bookRepo.count({ where: { ingestionStatus: 'rights_review' } });
    const failedBooks = await this.bookRepo.count({ where: { ingestionStatus: 'failed' } });
    const totalChunks = await this.chunkRepo.count();
    const books = await this.bookRepo.find({ order: { bookNumber: 'ASC' } });

    return {
      totalBooks,
      indexedBooks,
      authorizedBooks,
      rightsReviewBooks,
      failedBooks,
      totalChunks,
      books,
    };
  }

  computeHash(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  private extractKeywords(text: string): string[] {
    const lower = text.toLowerCase();
    const candidateKeywords = [
      'sun', 'surya', 'moon', 'chandra', 'mars', 'mangal', 'mercury', 'budh',
      'jupiter', 'guru', 'venus', 'shukra', 'saturn', 'shani', 'rahu', 'ketu',
      'lagna', '1st house', '2nd house', '3rd house', '4th house', '5th house',
      '6th house', '7th house', '8th house', '9th house', '10th house', '11th house', '12th house',
      'career', 'job', 'business', 'wealth', 'marriage', 'spouse', 'relationship',
      'raja yoga', 'gaja kesari', 'pancha mahapurusha', 'dasha', 'vimshottari',
      'sade sati', 'muhurta', 'abhijit', 'remedies', 'shanti', 'japa', 'dana'
    ];

    return candidateKeywords.filter(k => lower.includes(k));
  }
}
