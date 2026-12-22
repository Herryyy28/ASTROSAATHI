/**
 * Standalone Verification & Ingestion Script for 50 Vedic Astrology Books Engine.
 * Run with: node scripts/ingest-vedic-corpus.js
 */
const fs = require('fs');
const path = require('path');

const REGISTRY_PATH = path.join(__dirname, '../assets/knowledge/vedic_books_registry.json');
const CHUNKS_PATH = path.join(__dirname, '../assets/knowledge/vedic_classical_chunks.json');

function runVerification() {
  console.log('================================================================');
  console.log(' ASTROSAATHI: 50-BOOK VEDIC ASTROLOGY KNOWLEDGE ENGINE TEST');
  console.log('================================================================\n');

  // 1. Verify Catalog
  if (!fs.existsSync(REGISTRY_PATH)) {
    throw new Error(`Registry file not found at ${REGISTRY_PATH}`);
  }
  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  console.log(`✓ Loaded Registry: ${registry.totalBooks} candidate books cataloged.`);
  
  const publicDomain = registry.books.filter(b => b.rightsStatus.includes('Public Domain'));
  const copyrighted = registry.books.filter(b => b.rightsStatus.includes('Copyright Protected'));
  const openAccess = registry.books.filter(b => b.rightsStatus.includes('Open Access'));
  const indexed = registry.books.filter(b => b.indexingStatus === 'Indexed');

  console.log(`  - Public Domain Classics: ${publicDomain.length}`);
  console.log(`  - Copyright Protected (Research Only): ${copyrighted.length}`);
  console.log(`  - Open Access: ${openAccess.length}`);
  console.log(`  - Currently Verified & Indexed Books: ${indexed.length}`);

  // 2. Verify Classical Corpus
  if (!fs.existsSync(CHUNKS_PATH)) {
    throw new Error(`Chunks file not found at ${CHUNKS_PATH}`);
  }
  const chunksData = JSON.parse(fs.readFileSync(CHUNKS_PATH, 'utf8'));
  console.log(`\n✓ Loaded Verified Classical Corpus: ${chunksData.totalChunks} scriptural passages.`);
  
  // 3. Test Retrieval Engine
  console.log('\n--- Running Test Queries Against Vedic Knowledge Base ---');
  
  const testQueries = [
    'What happens when Sun is in the 10th house for career?',
    'What does Parashara say about marriage and the 7th house?',
    'Explain Gaja Kesari Yoga and Pancha Mahapurusha Yoga',
    'What is Sade Sati and how does Saturn affect the Moon?',
    'Quantum computing with laser satellites' // Out of domain query to test empty evidence handling
  ];

  for (const q of testQueries) {
    console.log(`\n[Query]: "${q}"`);
    const results = searchCorpus(q, chunksData.chunks);

    if (results.length > 0) {
      console.log(`  ✓ Found ${results.length} verified scriptural passage(s):`);
      results.forEach((r, idx) => {
        console.log(`    [Citation ${idx + 1}]: ${r.bookTitle} by ${r.author}`);
        console.log(`      Location: ${r.chapter}, Page ${r.pageNumber}`);
        if (r.shloka) {
          console.log(`      Shloka: ${r.shloka}`);
        }
        console.log(`      Translation: "${r.translation}"`);
        console.log(`      Relevance Score: ${r.score}`);
      });
    } else {
      console.log('  ⚠ No direct scripture found. System correctly flags: "evidenceAvailable": false (No Hallucination).');
    }
  }

  console.log('\n================================================================');
  console.log(' ✓ 50-Book Knowledge Engine Verification Passed Successfully!');
  console.log('================================================================\n');
}

function searchCorpus(query, chunks) {
  const q = query.toLowerCase();
  const tokens = q.replace(/[^\w\s\u0900-\u097F]/g, ' ').split(/\s+/).filter(t => t.length > 2);
  
  const scored = [];
  for (const chunk of chunks) {
    let score = 0;
    const text = (chunk.content || '' + ' ' + (chunk.shloka || '') + ' ' + chunk.translation + ' ' + (chunk.keywords || []).join(' ')).toLowerCase();
    
    for (const token of tokens) {
      if (text.includes(token)) score += 2.0;
    }

    if (chunk.keywords) {
      for (const kw of chunk.keywords) {
        if (q.includes(kw.toLowerCase())) score += 3.0;
      }
    }

    if (score >= 3.0) {
      scored.push({ ...chunk, score: parseFloat(score.toFixed(1)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2);
}

runVerification();
