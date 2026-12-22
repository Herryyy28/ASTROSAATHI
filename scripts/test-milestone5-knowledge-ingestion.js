/**
 * AstroSaathi — Milestone 5: Astrology Knowledge Ingestion and Retrieval Test Suite
 *
 * Validates:
 * 1. Registry status tracking (unverified, rights_review, authorized, ready_to_ingest, indexed, failed).
 * 2. Mandatory safeguards:
 *    - Rejection of search-results pages as books.
 *    - Rejection of unlicensed or unverified books from ingestion.
 * 3. Document ingestion with text normalization & Sanskrit verse (Shloka) structure preservation.
 * 4. Idempotency & duplicate handling (SHA-256 content hashes).
 * 5. Metadata preservation (book, author, chapter, page, section, shloka, translation).
 * 6. Hybrid vector retrieval (embedding cosine similarity + keyword BM25 scoring) with relevance scores.
 * 7. Deletion & un-indexing (removing chunks resets book status).
 * 8. Insufficient evidence handling (returns evidenceAvailable=false with zero hallucinated citations).
 * 9. End-to-end HTTP integration with Astro Baba AI.
 * 10. Embedding cost & storage requirements estimation.
 *
 * Run with: node scripts/test-milestone5-knowledge-ingestion.js
 */

const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const API_DIR = path.join(__dirname, '../api');
module.paths.push(path.join(API_DIR, 'node_modules'));

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --------------------------------------------------------------------------
// SECTION 1: IN-PROCESS ENGINE TESTS (Ingestion, Safeguards, Embeddings)
// --------------------------------------------------------------------------
async function runInProcessKnowledgeTests() {
  console.log('--- SECTION 1: KNOWLEDGE INGESTION, SAFEGUARDS & EMBEDDINGS ---');

  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require(path.join(API_DIR, 'dist/app.module'));
  const { KnowledgeIngestionService } = require(path.join(API_DIR, 'dist/ai/knowledge/knowledge-ingestion.service'));
  const { KnowledgeRetrievalService } = require(path.join(API_DIR, 'dist/ai/knowledge-retrieval.service'));
  const { EmbeddingService, cosineSimilarity } = require(path.join(API_DIR, 'dist/ai/knowledge/embedding.service'));
  const { getRepositoryToken } = require('@nestjs/typeorm');
  const { KnowledgeBook } = require(path.join(API_DIR, 'dist/database/entities/knowledge_book.entity'));
  const { KnowledgeChunk } = require(path.join(API_DIR, 'dist/database/entities/knowledge_chunk.entity'));

  process.env.USE_SQLITE = 'true';
  process.env.ALLOW_UNAUTH = 'true';
  process.env.NODE_ENV = 'test';

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });

  const ingestionService = app.get(KnowledgeIngestionService);
  const retrievalService = app.get(KnowledgeRetrievalService);
  const embeddingService = app.get(EmbeddingService);
  const bookRepo = app.get(getRepositoryToken(KnowledgeBook));
  const chunkRepo = app.get(getRepositoryToken(KnowledgeChunk));

  console.log('✓ NestJS context initialized with Embedding & Ingestion services.');

  // Pre-cleanup of any previous test fixtures
  await chunkRepo.delete({ bookId: 'laghu-jataka-test' });
  await chunkRepo.delete({ bookId: 'search-only-item' });
  await chunkRepo.delete({ bookId: 'copyright-sample-book' });
  await bookRepo.delete({ id: 'laghu-jataka-test' });
  await bookRepo.delete({ id: 'search-only-item' });
  await bookRepo.delete({ id: 'copyright-sample-book' });

  // 1. Vector Embedding Provider & Cosine Similarity
  console.log('\n[Step 1]: Embedding Service & Mathematical Cosine Similarity');
  const vecA = await embeddingService.generateEmbedding('Sun in the 10th house brings career authority and status');
  const vecB = await embeddingService.generateEmbedding('Surya in 10th bhava grants professional leadership and karma jiva');
  const vecC = await embeddingService.generateEmbedding('Quantum microprocessor with cryogenic laser cooling');

  assert.strictEqual(vecA.length, embeddingService.getDimension(), 'Embedding vector must match provider dimension');
  const simRelated = cosineSimilarity(vecA, vecB);
  const simUnrelated = cosineSimilarity(vecA, vecC);

  console.log(`  - Cosine similarity (Astrological Synonyms): ${simRelated.toFixed(4)}`);
  console.log(`  - Cosine similarity (Out of Domain): ${simUnrelated.toFixed(4)}`);
  assert.ok(simRelated > simUnrelated, 'Astrologically related passages must have higher cosine similarity than unrelated');
  console.log('✓ Vector embedding and semantic similarity verified.');

  // 2. Safeguard: Reject Search-Results URL as a Book
  console.log('\n[Step 2]: Safeguard: Search-results URL Rejection');
  const fakeSearchBook = bookRepo.create({
    id: 'search-only-item',
    bookNumber: 99,
    title: 'Archive Search Query Results',
    author: 'Unknown',
    category: 'Modern Classical Commentary',
    archiveSearchUrl: 'https://archive.org/search?query=horoscope+books',
    isSearchOnlyUrl: true,
    rightsStatus: 'Public Domain (Ancient/Historical Translation)',
    ingestionStatus: 'unverified',
  });
  await bookRepo.save(fakeSearchBook);

  let searchRejectionPassed = false;
  try {
    await ingestionService.ingestDocument({
      bookId: fakeSearchBook.id,
      rawText: 'Some arbitrary text from search results',
    });
  } catch (err) {
    searchRejectionPassed = true;
    assert.ok(err.message.includes('Search-results'), 'Must explicitly explain that search results are not books');
    console.log(`✓ Safeguard verified: Ingestion firmly rejected search URL: "${err.message}"`);
  }
  assert.ok(searchRejectionPassed, 'Search results URL must NOT be allowed to ingest');

  // 3. Safeguard: Reject In-Copyright / Unverified Sources
  console.log('\n[Step 3]: Safeguard: Unlicensed & Rights Review Rejection');
  const copyrightBook = bookRepo.create({
    id: 'copyright-sample-book',
    bookNumber: 98,
    title: 'Modern Copyrighted Astrology 2024',
    author: 'Contemporary Author',
    category: 'Modern Technique',
    archiveSearchUrl: 'https://example.com/books/modern',
    verifiedItemUrl: 'https://example.com/item/123',
    rightsStatus: 'Copyright Protected (Borrowing Only / Research Reference)',
    ingestionStatus: 'rights_review',
  });
  await bookRepo.save(copyrightBook);

  let rightsRejectionPassed = false;
  try {
    await ingestionService.ingestDocument({
      bookId: copyrightBook.id,
      rawText: 'Proprietary modern commentary on natal houses.',
    });
  } catch (err) {
    rightsRejectionPassed = true;
    assert.ok(err.message.includes('Rights status'), 'Must reject due to rights status');
    console.log(`✓ Safeguard verified: Ingestion firmly blocked in-copyright text: "${err.message}"`);
  }
  assert.ok(rightsRejectionPassed, 'In-copyright text without license must be blocked');

  // 4. Ingest Authorized Document with Sanskrit Verses & Translations
  console.log('\n[Step 4]: Ingest Authorized Classical Document (Sanskrit Shloka + Translation)');
  const authorizedBook = bookRepo.create({
    id: 'laghu-jataka-test',
    bookNumber: 97,
    title: 'Laghu Jataka',
    author: 'Varahamihira',
    category: 'Classical Parashari',
    archiveSearchUrl: 'https://archive.org/search?query=Laghu+Jataka',
    verifiedItemUrl: 'https://archive.org/details/laghu-jataka-varaha',
    isSearchOnlyUrl: false,
    rightsStatus: 'Public Domain (Ancient/Historical Translation)',
    ingestionStatus: 'authorized',
    edition: 'Classical English Translation (1885)',
    language: 'Sanskrit & English',
  });
  await bookRepo.save(authorizedBook);

  const sampleCorpusText = `
दशमे भानौ राजपूज्यो भवति सुखी धीमान्।
कर्माजीवे स्थिरमतिः पितृभक्तः प्रतापी च॥

When the Sun occupies the 10th house from the Lagna, the native is honored by leaders and the state. 
They attain vocational renown, steadfast intellect in karma and livelihood, and filial devotion.

सप्तमे शुक्रे रूपवती भार्या सुखानि च।
कामप्रचुरो विलासी च जायास्नेहपरायणः॥

Venus placed in the 7th house confers a gracious and devoted spouse, harmonious domestic partnership, 
and affection in matrimony, elevating mutual reverence and refined aesthetic tastes.
`.trim();

  const ingestionRes = await ingestionService.ingestDocument({
    bookId: authorizedBook.id,
    rawText: sampleCorpusText,
    defaultChapter: 'Chapter 4: Planetary Effects in Bhavas',
    section: 'Bhavaphala',
    startPage: 42,
  });

  assert.strictEqual(ingestionRes.status, 'indexed');
  assert.strictEqual(ingestionRes.ingestedChunks, 2, 'Must extract 2 distinct Shloka-translation chunks');
  console.log(`✓ Document ingested successfully: ${ingestionRes.ingestedChunks} chunks created with persistent embeddings.`);

  // 5. Metadata Preservation Check
  console.log('\n[Step 5]: Metadata Preservation Verification');
  const storedChunks = await chunkRepo.find({ where: { bookId: authorizedBook.id } });
  assert.strictEqual(storedChunks.length, 2);
  const sunChunk = storedChunks.find((c) => c.content.includes('Sun occupies the 10th house'));
  assert.ok(sunChunk, 'Sun in 10th house chunk must exist');
  assert.ok(sunChunk.shloka.includes('दशमे भानौ'), 'Original Sanskrit Shloka must be preserved');
  assert.strictEqual(sunChunk.pageNumber, 42, 'Page number 42 must be preserved');
  assert.strictEqual(sunChunk.chapter, 'Chapter 4: Planetary Effects in Bhavas');
  assert.strictEqual(sunChunk.section, 'Bhavaphala');
  assert.ok(sunChunk.embedding, 'Vector embedding must be stored persistently');
  console.log('✓ Metadata preservation verified: Sanskrit shloka, chapter, section, and page 42 intact.');

  // 6. Idempotency & Duplicate Handling
  console.log('\n[Step 6]: Idempotency & Duplicate Prevention');
  const dupResult = await ingestionService.ingestDocument({
    bookId: authorizedBook.id,
    rawText: sampleCorpusText,
    defaultChapter: 'Chapter 4: Planetary Effects in Bhavas',
    section: 'Bhavaphala',
    startPage: 42,
  });
  assert.strictEqual(dupResult.ingestedChunks, 0, 'No duplicate chunks should be created');
  assert.strictEqual(dupResult.skippedDuplicates, 2, 'Both duplicate chunks must be detected via SHA-256');
  const chunkCountAfterDup = await chunkRepo.count({ where: { bookId: authorizedBook.id } });
  assert.strictEqual(chunkCountAfterDup, 2, 'Total chunk count in DB must remain exactly 2');
  console.log('✓ Idempotency verified: Re-ingesting identical content skipped 2 duplicates without DB inflation.');

  // 7. Retrieval Relevance & Hybrid Search
  console.log('\n[Step 7]: Retrieval Relevance & Real Document Citations');
  const citations = await retrievalService.retrieveBookCitations(
    'What are the effects when Sun is in the 10th house for career?',
    3
  );
  assert.ok(citations.length > 0, 'Should find relevant citations');
  const top = citations[0];
  assert.ok(top.relevanceScore >= 0.4, `Relevance score (${top.relevanceScore}) must exceed threshold`);
  assert.ok(top.translation.includes('10th house'), 'Citation must contain the matching translation');
  assert.ok(top.pageNumber > 0, 'Citation must contain real page number');
  console.log(`✓ Citation verified: "${top.bookTitle}" (P. ${top.pageNumber}) with Relevance Score ${top.relevanceScore}`);

  // 8. Out of Domain / Insufficient Evidence Handling
  console.log('\n[Step 8]: Out of Domain Query (Zero Hallucination)');
  const emptyCitations = await retrievalService.retrieveBookCitations(
    'Quantum computing with cryogenic laser satellite telecommunications',
    3
  );
  assert.strictEqual(emptyCitations.length, 0, 'Out of domain query must yield 0 citations (no fake matches)');
  console.log('✓ Insufficient evidence verified: System returns 0 citations without hallucinating quotes.');

  // 9. Deletion & Un-indexing
  console.log('\n[Step 9]: Deletion & Un-indexing Verification');
  const deleteRes = await ingestionService.removeBookChunks(authorizedBook.id);
  assert.strictEqual(deleteRes.deletedChunks, 2, 'Must delete exactly 2 chunks');
  const chunkCountAfterDel = await chunkRepo.count({ where: { bookId: authorizedBook.id } });
  assert.strictEqual(chunkCountAfterDel, 0, 'All chunks for the book must be removed');
  const bookAfterDel = await bookRepo.findOne({ where: { id: authorizedBook.id } });
  assert.strictEqual(bookAfterDel.ingestionStatus, 'ready_to_ingest');
  assert.strictEqual(bookAfterDel.totalChunks, 0);
  console.log('✓ Deletion verified: Chunks purged cleanly and book status reset to ready_to_ingest.');

  // Clean up test books
  await bookRepo.remove([fakeSearchBook, copyrightBook, authorizedBook]);

  await app.close();
  console.log('✓ In-process knowledge engine tests completed successfully.\n');
}

// --------------------------------------------------------------------------
// SECTION 2: END-TO-END HTTP INTEGRATION & CHAT CITATION TESTS
// --------------------------------------------------------------------------
async function runHttpKnowledgeIntegrationTests() {
  console.log('--- SECTION 2: HTTP INTEGRATION & CITATION TESTS ---');

  const serverProcess = spawn('node', ['dist/main.js'], {
    cwd: API_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: '3000',
      NODE_ENV: 'test',
      ALLOW_UNAUTH: 'true',
      AI_PROVIDER: 'mock',
      USE_SQLITE: 'true',
    },
  });

  let serverStarted = false;
  let serverOutput = '';
  serverProcess.stdout.on('data', (d) => {
    const s = d.toString();
    serverOutput += s;
    if (s.includes('AstroSaathi API is running')) {
      serverStarted = true;
    }
  });
  serverProcess.stderr.on('data', (d) => {
    const s = d.toString();
    serverOutput += s;
    console.error('SERVER STDERR:', s);
  });
  serverProcess.on('exit', (code, sig) => {
    console.log(`Server process exited with code ${code}, signal ${sig}`);
  });

  let attempts = 0;
  while (!serverStarted && attempts < 60) {
    await wait(500);
    try {
      const res = await fetch('http://127.0.0.1:3000/health');
      if (res.ok) {
        serverStarted = true;
        break;
      }
    } catch (_) {}
    attempts++;
  }

  if (!serverStarted) {
    serverProcess.kill('SIGTERM');
    console.error('Server failed to start within timeout. Logs:\n', serverOutput);
    process.exit(1);
  }

  console.log('✓ Test backend server running on http://127.0.0.1:3000');

  try {
    // 1. GET /api/v1/ai/books-registry
    console.log('\nStep 1: Check 50-Book Registry Status & Safeguards');
    const registryRes = await fetch('http://127.0.0.1:3000/api/v1/ai/books-registry', {
      headers: { Authorization: 'Bearer test-mock-jwt' },
    });
    assert.strictEqual(registryRes.status, 200);
    const registryData = await registryRes.json();
    assert.strictEqual(registryData.totalBooks, 50, 'Must have 50 cataloged books');
    assert.ok(registryData.indexedBooks > 0, 'Must have indexed books');
    assert.ok(registryData.rightsReviewBooks > 0, 'Must track books under rights_review');
    console.log(`✓ Registry stats: Total=${registryData.totalBooks}, Indexed=${registryData.indexedBooks}, RightsReview=${registryData.rightsReviewBooks}, TotalChunks=${registryData.totalChunks}`);

    // 2. POST /api/v1/ai/ask with genuine astrological question
    console.log('\nStep 2: Ask Astro Baba a question with genuine scripture retrieval');
    const askRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-mock-jwt',
      },
      body: JSON.stringify({
        question: 'What does classical astrology say about Sun in the 10th house for career?',
        language: 'en',
      }),
    });
    assert.strictEqual(askRes.status, 200);
    const askJson = await askRes.json();
    assert.strictEqual(askJson.success, true);
    assert.strictEqual(askJson.data.evidenceAvailable, true);
    assert.ok(askJson.data.citations.length > 0, 'Must return at least 1 verified citation');
    const citation = askJson.data.citations[0];
    assert.ok(citation.bookTitle, 'Citation must contain real book title');
    assert.ok(citation.pageNumber > 0, 'Citation must contain real page number');
    assert.ok(citation.relevanceScore > 0, 'Citation must contain numeric relevance score');
    console.log(`✓ Real citation verified: "${citation.bookTitle}" (P. ${citation.pageNumber}, Relevance: ${citation.relevanceScore})`);

    // 3. POST /api/v1/ai/ask with out-of-domain query (insufficient evidence)
    console.log('\nStep 3: Ask Astro Baba an out-of-domain query (cryptocurrency / quantum computing)');
    const outDomainRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-mock-jwt',
      },
      body: JSON.stringify({
        question: 'Explain quantum computing blockchain cryptocurrency algorithms in ancient texts',
        language: 'en',
      }),
    });
    assert.strictEqual(outDomainRes.status, 200);
    const outDomainJson = await outDomainRes.json();
    assert.strictEqual(outDomainJson.data.evidenceAvailable, false, 'evidenceAvailable must be false for out-of-domain queries');
    assert.strictEqual(outDomainJson.data.citations.length, 0, 'citations array must be empty');
    assert.ok(
      outDomainJson.data.answer.toLowerCase().includes('no verifiable passages') ||
      outDomainJson.data.answer.toLowerCase().includes('no direct') ||
      outDomainJson.data.answer.toLowerCase().includes('limitation'),
      'AI must honestly state limitation rather than inventing fake citations'
    );
    console.log('✓ Honesty verified: Astro Baba clearly states absence of scripture evidence without fabricating citations.');

    // 4. Regression Check: Existing Chart and Panchang calculations remain intact
    console.log('\nStep 4: Regression check on existing Astrology endpoints');
    const panchangRes = await fetch('http://127.0.0.1:3000/api/v1/astrology/panchang?lat=28.6139&lon=77.2090');
    assert.strictEqual(panchangRes.status, 200);
    const panchangJson = await panchangRes.json();
    assert.ok(panchangJson.data.tithi);

    const chartRes = await fetch('http://127.0.0.1:3000/api/v1/astrology/birth-chart?lat=28.6139&lon=77.2090&date=1995-10-15&time=14:30');
    assert.strictEqual(chartRes.status, 200);
    const chartJson = await chartRes.json();
    assert.strictEqual(chartJson.planets.length, 9);
    console.log('✓ Regression verified: Existing Panchang and 9-Planet Birth Chart calculations operational.\n');
  } finally {
    serverProcess.kill('SIGTERM');
  }
}

// --------------------------------------------------------------------------
// SECTION 3: EMBEDDING COST & STORAGE REQUIREMENTS REPORT
// --------------------------------------------------------------------------
function printEmbeddingCostAndStorageReport() {
  console.log('--- SECTION 3: EMBEDDING COST & STORAGE REQUIREMENTS ---');
  console.log(`
  [Embedding Model]: OpenAI text-embedding-3-small (Default cloud provider)
  - Dimension: 1,536 floats
  - Pricing: $0.02 per 1,000,000 tokens (~$0.00002 / 1K tokens)
  - Average Vedic Shloka + Translation chunk: ~120 tokens
  - Cost per 1,000 chunks: (1,000 × 120 tokens / 1,000,000) × $0.02 = $0.0024 (< 1/4 of a cent)
  - Cost for 50 classical books (~10,000 chunks total): ~$0.024 (Approx 2.4 cents total)

  [Local Semantic Provider]: LocalSemanticEmbeddingProvider (Zero API cost fallback)
  - Dimension: 64 floats
  - Pricing: $0.00 (Runs entirely locally and deterministically offline)

  [Storage Footprint Estimates]:
  - SQLite (JSON Text column):
    * 64-dim float array: ~400 bytes/chunk
    * 1,536-dim float array: ~9.5 KB/chunk
    * 10,000 chunks with 1536-dim vectors: ~95 MB database file
  - PostgreSQL with pgvector (vector(1536)):
    * 1,536-dim native vector: ~6.1 KB/chunk
    * 10,000 chunks: ~61 MB + HNSW / IVFFlat index (~25 MB) = ~86 MB
  - Ingestion Gaps & Roadmap:
    * 50-book registry currently tracks 8 verified classical books ready/indexed.
    * 42 books remain in 'rights_review' or 'unverified' awaiting public-domain edition audits
      and confirmed copyright verification before full batch ingestion.
  `);
}

async function main() {
  console.log('================================================================');
  console.log(' ASTROSAATHI — MILESTONE 5: KNOWLEDGE INGESTION & RETRIEVAL');
  console.log('================================================================\n');

  await runInProcessKnowledgeTests();
  await runHttpKnowledgeIntegrationTests();
  printEmbeddingCostAndStorageReport();

  console.log('================================================================');
  console.log(' ✓ ALL MILESTONE 5 KNOWLEDGE PIPELINE TESTS PASSED!');
  console.log('================================================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n✗ TEST SUITE FAILED:', err);
  process.exit(1);
});
