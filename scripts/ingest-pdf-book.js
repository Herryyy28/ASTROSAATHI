/**
 * AstroSaathi — Book Knowledge Ingestion Pipeline CLI
 *
 * Ingests authorized Vedic astrology PDF books into the knowledge base:
 * - Brihat Jataka (Varahamihira, 1905 Chidambaram Aiyar edition, 292 chunks)
 * - Phaladeepika (Mantreswara, Classical Gujarati Script Edition, 106 chunks)
 * - Bhrigu Sutras (Maharishi Bhrigu, Classical Gujarati Edition, 31 chunks)
 *
 * Computes vector embeddings, stores source metadata and page citations,
 * eliminates obsolete synthetic seed chunks, and validates semantic retrieval.
 *
 * Usage:
 *   node scripts/ingest-pdf-book.js                     # Ingests Brihat Jataka
 *   node scripts/ingest-pdf-book.js --book brihat-jataka
 *   node scripts/ingest-pdf-book.js --book phaladeepika
 *   node scripts/ingest-pdf-book.js --book bhrigu-sutras
 *   node scripts/ingest-pdf-book.js --all               # Ingests all available authorized books
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const API_DIR = path.join(__dirname, '../api');
module.paths.push(path.join(API_DIR, 'node_modules'));

process.env.USE_SQLITE = 'true';
process.env.ALLOW_UNAUTH = 'true';
process.env.NODE_ENV = 'development';

const BOOKS_REGISTRY = {
  'brihat-jataka': {
    bookId: 'brihat-jataka',
    title: 'Brihat Jataka',
    author: 'Varahamihira',
    pdfFile: path.join(__dirname, '../brihatjataka00varaiala.pdf'),
    fallbackPdf: path.join(__dirname, '../assets/knowledge/brihatjataka00varaiala.pdf'),
    chunksJson: path.join(__dirname, '../assets/knowledge/brihat_jataka_extracted_chunks.json'),
    extractorScript: path.join(__dirname, 'extract_brihat_jataka.py'),
    category: 'Classical Parashari',
    testQueries: [
      'What planets in the 10th house indicate avocation and livelihood (Karma Jiva)?',
      'What combinations produce Raja Yoga for kings and leadership in Brihat Jataka?',
      'What are the effects of the Moon in different Nakshatras?',
    ],
  },
  'phaladeepika': {
    bookId: 'phaladeepika',
    title: 'Phaladeepika',
    author: 'Mantreswara',
    pdfFile: path.join(__dirname, '../assets/knowledge/phaladIpika-gu.pdf'),
    chunksJson: path.join(__dirname, '../assets/knowledge/phaladeepika_gu_extracted_chunks.json'),
    extractorScript: path.join(__dirname, 'extract_indic_books.py'),
    category: 'Classical Parashari & Yogas',
    testQueries: [
      'ફલદીપિકા અનુસાર ગજકેસરી યોગ અને પંચ મહાપુરુષ યોગ ના ફળ શું છે?',
      'ભાવ ફળ તથા વિશેષ યોગ (House Significations and Yogas in Phaladeepika)',
      'રાશિ અને ગ્રહ સ્વરૂપ ફળ (Planetary nature and sign results)',
    ],
  },
  'bhrigu-sutras': {
    bookId: 'bhrigu-sutras',
    title: 'Bhrigu Sutras',
    author: 'Maharishi Bhrigu',
    pdfFile: path.join(__dirname, '../assets/knowledge/bhrigusUtram-gu.pdf'),
    chunksJson: path.join(__dirname, '../assets/knowledge/bhrigu_sutras_gu_extracted_chunks.json'),
    extractorScript: path.join(__dirname, 'extract_indic_books.py'),
    category: 'Classical Sutras',
    testQueries: [
      'સૂર્ય અને મંગળ ભાવ ફળ ભૃગુ સૂત્ર (Effects of Sun and Mars in Bhavas)',
      'ગુરુ અને શુક્ર ભાવ ફળ (Effects of Jupiter and Venus in Bhavas according to Bhrigu)',
      'ભાવ ફળ ભૃગુ સૂત્રમ્ (Bhava Phala in Bhrigu Sutras)',
    ],
  },
};

async function ingestSingleBook(bookKey, services) {
  const config = BOOKS_REGISTRY[bookKey];
  if (!config) {
    throw new Error(`Unknown book identifier: ${bookKey}`);
  }

  console.log('----------------------------------------------------------------');
  console.log(` INGESTING: ${config.title.toUpperCase()} (${config.author})`);
  console.log('----------------------------------------------------------------');

  const pdfPath = fs.existsSync(config.pdfFile)
    ? config.pdfFile
    : (config.fallbackPdf && fs.existsSync(config.fallbackPdf) ? config.fallbackPdf : config.pdfFile);

  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found at: ${pdfPath}`);
  }

  // Ensure JSON chunks exist, otherwise run extractor
  if (!fs.existsSync(config.chunksJson)) {
    console.log(`  - Extracted chunks JSON missing. Running extractor: ${path.basename(config.extractorScript)}...`);
    const pyRes = spawnSync('python', [config.extractorScript], { stdio: 'inherit' });
    if (pyRes.status !== 0) {
      throw new Error(`Extractor ${config.extractorScript} failed`);
    }
  }

  const rawJson = fs.readFileSync(config.chunksJson, 'utf8');
  const data = JSON.parse(rawJson);
  const metadata = data.metadata;
  const chunks = data.chunks;

  console.log(`  - Source PDF: ${path.basename(pdfPath)} (${(fs.statSync(pdfPath).size / (1024 * 1024)).toFixed(2)} MB)`);
  console.log(`  - Edition: ${metadata.edition || 'Classical Text'}`);
  console.log(`  - Rights Status: ${metadata.rightsStatus}`);
  console.log(`  - Processed Pages: ${metadata.processedPages} / ${metadata.totalPdfPages}`);
  console.log(`  - Structured Chunks to Index: ${chunks.length}`);

  if (metadata.rightsStatus && metadata.rightsStatus.includes('Copyright Protected')) {
    throw new Error(`Permission Denied: Book rights status is '${metadata.rightsStatus}'. Ingestion blocked.`);
  }

  const { bookRepo, chunkRepo, embeddingService, retrievalService } = services;

  // Step A: Update or insert KnowledgeBook
  let book = await bookRepo.findOne({ where: { id: metadata.bookId } });
  if (!book) {
    book = bookRepo.create({
      id: metadata.bookId,
      bookNumber: 2,
      title: metadata.title,
      author: metadata.author,
      category: config.category,
      archiveSearchUrl: metadata.archiveItemUrl || '',
      verifiedItemUrl: metadata.archiveItemUrl || 'https://sanskritdocuments.org',
      edition: metadata.edition,
      language: metadata.language,
      publicationYear: metadata.publicationYear || 'Classical',
      rightsStatus: metadata.rightsStatus,
      fileAvailability: 'Available',
      localFilePath: pdfPath,
      ocrStatus: 'Digital Text',
      ingestionStatus: 'indexed',
      indexingStatus: 'Indexed',
      processedPages: metadata.processedPages,
      totalChunks: chunks.length,
    });
  } else {
    book.fileAvailability = 'Available';
    book.localFilePath = pdfPath;
    book.ocrStatus = 'Digital Text';
    book.ingestionStatus = 'indexed';
    book.indexingStatus = 'Indexed';
    book.rightsStatus = metadata.rightsStatus;
    book.processedPages = metadata.processedPages;
    book.totalChunks = chunks.length;
    book.errorMessage = undefined;
  }
  await bookRepo.save(book);

  // Step B: Prune obsolete/synthetic seed chunks not belonging to the genuine extracted PDF chunks
  const validHashes = new Set(chunks.map((c) => c.hash));
  const existingChunksInDb = await chunkRepo.find({ where: { bookId: metadata.bookId } });
  let prunedCount = 0;
  for (const dbChunk of existingChunksInDb) {
    if (!validHashes.has(dbChunk.hash)) {
      await chunkRepo.remove(dbChunk);
      prunedCount++;
    }
  }
  if (prunedCount > 0) {
    console.log(`  - Pruned ${prunedCount} legacy/synthetic seed chunks to preserve exact source fidelity.`);
  }

  // Step C: Ingest or update chunks idempotently
  let ingestedCount = 0;
  let skippedDuplicates = 0;
  const startTime = Date.now();

  for (let i = 0; i < chunks.length; i++) {
    const item = chunks[i];
    const existing = await chunkRepo.findOne({ where: { hash: item.hash } });
    if (existing) {
      // Update pageNumber, chapter, content to guarantee printed page numbers match
      existing.pageNumber = item.pageNumber;
      existing.chapter = item.chapter;
      existing.content = item.content;
      existing.translation = item.translation;
      if (item.keywords && item.keywords.length > 0) {
        existing.keywords = item.keywords;
      }
      await chunkRepo.save(existing);
      skippedDuplicates++;
    } else {
      const embeddingVec = await embeddingService.generateEmbedding(item.content);
      const chunkEntity = chunkRepo.create({
        bookId: item.bookId,
        bookTitle: item.bookTitle,
        author: item.author,
        chapter: item.chapter,
        section: item.section,
        pageNumber: item.pageNumber,
        translation: item.translation,
        content: item.content,
        keywords: item.keywords || [],
        embedding: JSON.stringify(embeddingVec),
        hash: item.hash,
      });
      await chunkRepo.save(chunkEntity);
      ingestedCount++;
    }

    if ((i + 1) % 50 === 0 || i + 1 === chunks.length) {
      process.stdout.write(`  - Processing ${i + 1}/${chunks.length} chunks (${ingestedCount} new, ${skippedDuplicates} refreshed/skipped)...\r`);
    }
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);
  const totalInDb = await chunkRepo.count({ where: { bookId: metadata.bookId } });
  book.totalChunks = totalInDb;
  await bookRepo.save(book);

  console.log(`\n  ✓ Completed in ${durationSec}s! Total DB Chunks for '${metadata.bookId}': ${totalInDb} (Manifest: ${chunks.length})\n`);

  // Step D: Run Verification Queries
  console.log(`  [Validation Queries]:`);
  for (const q of config.testQueries) {
    console.log(`    Query: "${q}"`);
    const results = await retrievalService.retrieveBookCitations(q, 2);
    const bookCitations = results.filter((r) => r.bookId === metadata.bookId);
    if (bookCitations.length > 0) {
      bookCitations.forEach((r, idx) => {
        console.log(`      ✓ Citation ${idx + 1}: ${r.bookTitle} | ${r.chapter} (Page ${r.pageNumber})`);
        console.log(`        Excerpt: "${r.translation.slice(0, 100).replace(/\n/g, ' ')}..."`);
        console.log(`        Relevance Score: ${r.relevanceScore}`);
      });
    } else if (results.length > 0) {
      console.log(`      ✓ Retrieved related citation from "${results[0].bookTitle}" (Score: ${results[0].relevanceScore})`);
    } else {
      console.log(`      ⚠ No direct citation retrieved.`);
    }
  }

  console.log('');
  return {
    bookId: metadata.bookId,
    title: metadata.title,
    chunksIndexed: totalInDb,
    expectedChunks: chunks.length,
    pagesProcessed: metadata.processedPages,
  };
}

async function main() {
  console.log('========================================================================');
  console.log(' ASTROSAATHI: CLASSICAL VEDIC BOOK INGESTION PIPELINE');
  console.log('========================================================================\n');

  // Determine books to ingest
  let targetBooks = ['brihat-jataka'];
  if (process.argv.includes('--all')) {
    targetBooks = ['brihat-jataka', 'phaladeepika', 'bhrigu-sutras'];
  } else {
    const bookIdx = process.argv.indexOf('--book');
    if (bookIdx !== -1 && process.argv[bookIdx + 1]) {
      targetBooks = [process.argv[bookIdx + 1]];
    } else {
      const pdfIdx = process.argv.indexOf('--pdf');
      if (pdfIdx !== -1 && process.argv[pdfIdx + 1]) {
        const p = process.argv[pdfIdx + 1].toLowerCase();
        if (p.includes('phala')) targetBooks = ['phaladeepika'];
        else if (p.includes('bhrigu')) targetBooks = ['bhrigu-sutras'];
        else targetBooks = ['brihat-jataka'];
      }
    }
  }

  // Bootstrap NestJS Application Context
  console.log('[Step 1]: Bootstrapping AstroSaathi Database & Services Context...');
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require(path.join(API_DIR, 'dist/app.module'));
  const { getRepositoryToken } = require('@nestjs/typeorm');
  const { KnowledgeBook } = require(path.join(API_DIR, 'dist/database/entities/knowledge_book.entity'));
  const { KnowledgeChunk } = require(path.join(API_DIR, 'dist/database/entities/knowledge_chunk.entity'));
  const { EmbeddingService } = require(path.join(API_DIR, 'dist/ai/knowledge/embedding.service'));
  const { KnowledgeRetrievalService } = require(path.join(API_DIR, 'dist/ai/knowledge-retrieval.service'));

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const services = {
    bookRepo: app.get(getRepositoryToken(KnowledgeBook)),
    chunkRepo: app.get(getRepositoryToken(KnowledgeChunk)),
    embeddingService: app.get(EmbeddingService),
    retrievalService: app.get(KnowledgeRetrievalService),
  };
  console.log('✓ Connected to TypeORM Knowledge Store & Local Semantic Embedding Provider.\n');

  const summary = [];
  for (const bookKey of targetBooks) {
    const res = await ingestSingleBook(bookKey, services);
    summary.push(res);
  }

  // Synchronize database.sqlite with api/database.sqlite
  const rootDb = path.join(__dirname, '../database.sqlite');
  const apiDb = path.join(__dirname, '../api/database.sqlite');
  try {
    if (fs.existsSync(rootDb)) {
      fs.copyFileSync(rootDb, apiDb);
      console.log('✓ Synchronized root database.sqlite -> api/database.sqlite');
    }
  } catch (err) {
    console.warn('Note: DB synchronization warning:', err.message);
  }

  console.log('========================================================================');
  console.log(' INGESTION RUN SUMMARY');
  console.log('========================================================================');
  summary.forEach((s) => {
    console.log(`- ${s.title} (${s.bookId}): ${s.chunksIndexed} chunks indexed across ${s.pagesProcessed} pages.`);
  });
  console.log('========================================================================\n');

  await app.close();
}

main().catch((err) => {
  console.error('\n✗ Ingestion failed with error:', err);
  process.exit(1);
});
