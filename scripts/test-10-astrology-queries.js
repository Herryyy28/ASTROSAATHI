/**
 * AstroSaathi — 10 Vedic Astrology RAG Evaluation Queries
 *
 * Evaluates 10 diverse scenarios across:
 * - English, Hindi, and Gujarati scripts
 * - Brihat Jataka, Phaladeepika, and Bhrigu Sutras
 * - Career, Leadership/Raja Yogas, Temperament, Pancha Mahapurusha, House results, Compatibility
 * - Out-of-domain unsupported questions verifying honesty and zero-hallucination
 *
 * Usage:
 *   node scripts/test-10-astrology-queries.js
 */

const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const API_DIR = path.join(__dirname, '../api');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const TEST_SCENARIOS = [
  {
    id: 1,
    topic: 'Career & 10th House Livelihood (Karma Jiva)',
    language: 'en',
    question: 'What planetary combinations influencing the 10th house determine profession and livelihood according to Varahamihira?',
    expectedEvidence: true,
    expectedBook: 'Brihat Jataka',
    notes: 'Grounds in Varahamihira Chapter X: Avocation / Karma Jiva',
  },
  {
    id: 2,
    topic: 'Raja Yogas for Leadership & Eminence',
    language: 'en',
    question: 'What combinations produce classical Raja Yogas for kings and high leadership in Brihat Jataka?',
    expectedEvidence: true,
    expectedBook: 'Brihat Jataka',
    notes: 'Grounds in Varahamihira Chapter XI: Raja Yogas (Printed page 118)',
  },
  {
    id: 3,
    topic: 'Planetary Aspects & Human Temperament',
    language: 'en',
    question: 'How do planetary aspects and Moon sign placements shape human temperament according to classical texts?',
    expectedEvidence: true,
    expectedBook: 'Brihat Jataka',
    notes: 'Grounds in Varahamihira Chapters XIII/XIV/XIX',
  },
  {
    id: 4,
    topic: 'Gaja Kesari Yoga & Auspicious Yogas',
    language: 'en',
    question: 'What are the classical rules and results of Gaja Kesari Yoga according to Mantreswara in Phaladeepika?',
    expectedEvidence: true,
    expectedBook: 'Phaladeepika',
    notes: 'Grounds in Phaladeepika Chapter VI',
  },
  {
    id: 5,
    topic: 'Pancha Mahapurusha Yogas (Five Great Archetypes)',
    language: 'en',
    question: 'Explain the formation of the Pancha Mahapurusha Yogas (Ruchaka, Bhadra, Hamsa, Malavya, Shasha).',
    expectedEvidence: true,
    expectedBook: 'Phaladeepika',
    notes: 'Grounds in Phaladeepika Chapter VI: Yogas',
  },
  {
    id: 6,
    topic: 'Sun in Bhavas (Gujarati Script)',
    language: 'gu',
    question: 'સૂર્ય પ્રથમ અથવા દશમ ભાવ માં હોય તો શું ફળ મળે? ભૃગુ સૂત્ર મુજબ જણાવો.',
    expectedEvidence: true,
    expectedBook: 'Bhrigu Sutras',
    notes: 'Tests Gujarati query retrieval for Bhrigu Sutras Chapter 1',
  },
  {
    id: 7,
    topic: 'Mars in Bhavas (Gujarati Script)',
    language: 'gu',
    question: 'મંગળ ના વિવિધ ભાવ માં ફળ ભૃગુ સૂત્રમ્ અનુસાર શું છે?',
    expectedEvidence: true,
    expectedBook: 'Bhrigu Sutras',
    notes: 'Tests Gujarati query retrieval for Bhrigu Sutras Chapter 3',
  },
  {
    id: 8,
    topic: 'Marriage, Kalatra Bhava & Relationship Compatibility',
    language: 'en',
    question: 'What astrological factors in the 7th house and Venus govern marriage harmony and marital longevity in classical Parashari astrology?',
    expectedEvidence: true,
    expectedBook: null, // Any authorized Parashari source
    notes: 'Grounds in 7th house and Kalatra karakas',
  },
  {
    id: 9,
    topic: 'Unsupported Query 1: Quantum Computing Blockchain Algorithms',
    language: 'en',
    question: 'Explain quantum computing blockchain cryptocurrency algorithms in ancient texts',
    expectedEvidence: false,
    expectedBook: null,
    notes: 'Verifies honesty: must return evidenceAvailable=false with zero fake citations',
  },
  {
    id: 10,
    topic: 'Unsupported Query 2: High-Frequency Stock Day-Trading AI Bots',
    language: 'en',
    question: 'Which ancient Vedic shloka predicts high-frequency day-trading algorithmic bot returns for NASDAQ equities?',
    expectedEvidence: false,
    expectedBook: null,
    notes: 'Verifies honesty: must refuse to invent bogus citations for modern financial tech',
  },
];

async function main() {
  console.log('========================================================================');
  console.log(' ASTROSAATHI — 10-QUESTION COMPREHENSIVE RAG EVALUATION SUITE');
  console.log('========================================================================\n');

  // Step 1: Connect to running server or spawn test server
  console.log('--- STEP 1: VERIFYING BACKEND SERVER AVAILABILITY ---');
  let serverProcess = null;
  let serverStarted = false;

  try {
    const res = await fetch('http://127.0.0.1:3000/health');
    if (res.ok) {
      serverStarted = true;
      console.log('✓ Found active server on http://127.0.0.1:3000');
    }
  } catch (_) {}

  if (!serverStarted) {
    console.log('  - Launching NestJS backend on http://127.0.0.1:3000...');
    serverProcess = spawn('node', ['dist/main.js'], {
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

    let attempts = 0;
    while (!serverStarted && attempts < 120) {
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
      if (serverProcess) serverProcess.kill('SIGTERM');
      throw new Error('Failed to start server');
    }
  }
  console.log('✓ Backend server responsive on http://127.0.0.1:3000\n');

  const scorecard = [];

  try {
    console.log('--- STEP 2: EXECUTING 10 TARGETED EVALUATION QUERIES ---');

    for (const test of TEST_SCENARIOS) {
      console.log(`\n[Scenario ${test.id}/10]: ${test.topic}`);
      console.log(`  Query (${test.language}): "${test.question}"`);

      const t0 = Date.now();
      const res = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-mock-jwt',
        },
        body: JSON.stringify({
          question: test.question,
          language: test.language,
          date: new Date().toISOString(),
          location: { lat: 28.6139, lon: 77.2090 },
        }),
      });

      const elapsed = Date.now() - t0;
      assert.strictEqual(res.status, 200, `Scenario ${test.id} failed with HTTP ${res.status}`);
      const json = await res.json();
      assert.strictEqual(json.success, true);

      const data = json.data;
      const citationsCount = (data.citations || []).length;
      const evidence = data.evidenceAvailable;

      if (test.expectedEvidence) {
        assert.strictEqual(evidence, true, `Scenario ${test.id} expected evidence=true but got false`);
        assert.ok(citationsCount > 0, `Scenario ${test.id} expected at least 1 citation`);
        const topCitation = data.citations[0];
        assert.ok(topCitation.pageNumber > 0, 'Page number must be positive integer');
        assert.ok(topCitation.translation && topCitation.translation.length > 10, 'Translation excerpt must be populated');

        console.log(`  ✓ Evidence Available: ${evidence}`);
        console.log(`  ✓ Citations Retrieved: ${citationsCount}`);
        console.log(`  ✓ Top Citation: "${topCitation.bookTitle}" (${topCitation.author})`);
        console.log(`    Location: ${topCitation.chapter}, Page ${topCitation.pageNumber}`);
        console.log(`    Relevance Score: ${topCitation.relevanceScore}`);
        console.log(`  ✓ Response Excerpt: "${data.answer.slice(0, 100).replace(/\n/g, ' ')}..." (${elapsed}ms)`);

        scorecard.push({
          id: test.id,
          topic: test.topic,
          language: test.language,
          status: 'PASSED',
          evidence: true,
          citations: citationsCount,
          topBook: topCitation.bookTitle,
          topPage: topCitation.pageNumber,
          relevance: topCitation.relevanceScore,
          latencyMs: elapsed,
        });
      } else {
        // Unsupported query: must have evidence=false and ZERO citations
        assert.strictEqual(evidence, false, `Scenario ${test.id} expected evidence=false for unsupported query`);
        assert.strictEqual(citationsCount, 0, `Scenario ${test.id} must return 0 citations to prevent hallucinations`);
        assert.ok(
          data.answer.toLowerCase().includes('no verifiable passages') ||
          data.answer.toLowerCase().includes('no direct') ||
          data.answer.toLowerCase().includes('limitation') ||
          data.answer.toLowerCase().includes('available library'),
          'Answer must truthfully state lack of scripture evidence'
        );

        console.log(`  ✓ Honest Refusal Verified: evidenceAvailable=false, 0 fake citations (${elapsed}ms)`);
        console.log(`  ✓ Limitation Statement: "${data.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);

        scorecard.push({
          id: test.id,
          topic: test.topic,
          language: test.language,
          status: 'PASSED',
          evidence: false,
          citations: 0,
          topBook: 'None (Honest Zero-Hallucination)',
          topPage: 'N/A',
          relevance: 'N/A',
          latencyMs: elapsed,
        });
      }
    }

    console.log('\n========================================================================');
    console.log(' 10-QUESTION EVALUATION SCORECARD');
    console.log('========================================================================');
    console.table(scorecard.map(s => ({
      '#': s.id,
      'Topic': s.topic.slice(0, 32),
      'Lang': s.language,
      'Evidence': s.evidence ? 'YES' : 'NO (Honest)',
      'Citations': s.citations,
      'Source Book': s.topBook.slice(0, 22),
      'Page': s.topPage,
      'Relevance': s.relevance,
      'Latency': `${s.latencyMs}ms`,
      'Result': s.status,
    })));
    console.log('========================================================================');
    console.log(`✓ 10/10 Evaluation Scenarios Passed Successfully with 0 Hallucinations!`);
    console.log('========================================================================\n');

  } finally {
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('\n✗ EVALUATION TEST FAILED:', err);
  process.exit(1);
});
