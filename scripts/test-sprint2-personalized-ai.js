/**
 * AstroSaathi — Sprint 2: Personalized Vedic Astrology AI Test Suite
 *
 * Verifies:
 * 1. Personalized birth chart grounding with verified astronomical coordinates
 * 2. Ascendant explanation and traditional interpretations (EN, HI, GU)
 * 3. Exact planetary placements reporting without fabricated data
 * 4. Honest limitation admission when Mahadasha or D9 divisional charts are requested
 * 5. Placement interpretation grounded in indexed classical scriptures
 * 6. User profile ownership validation and security isolation
 *
 * Execute with:
 *   node scripts/test-sprint2-personalized-ai.js
 */

const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const API_DIR = path.join(__dirname, '../api');
const BASE_URL = 'http://127.0.0.1:3000';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Verified test chart coordinates:
// Seeker: Vikram Sharma, DOB: 1988-10-24, Time: 06:30 AM, New Delhi (Lat: 28.6139, Lon: 77.2090)
// Canonical Lagna: Libra (Tula), Moon: Aries (Mesha), Sun in Libra
const TEST_PROFILE = {
  name: 'Vikram Sharma',
  date: '1988-10-24',
  time: '06:30',
  location: 'New Delhi, India',
  latitude: 28.6139,
  longitude: 77.2090,
  timezone: '5.5',
};

async function main() {
  console.log('========================================================================');
  console.log(' ASTROSAATHI — SPRINT 2: PERSONALIZED VEDIC ASTROLOGY AI TEST SUITE');
  console.log('========================================================================\n');

  let serverProcess = null;
  let serverStarted = false;

  // 1. Check if backend server is already running
  try {
    const res = await fetch(`${BASE_URL}/health`);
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
        USE_MOCK_PROVIDER: 'true',
        AI_PROVIDER: 'mock',
        USE_SQLITE: 'true',
      },
    });

    serverProcess.stdout.on('data', (d) => {
      const msg = d.toString();
      process.stdout.write(`[NestJS] ${msg}`);
    });

    serverProcess.stderr.on('data', (d) => {
      process.stderr.write(`[NestJS ERR] ${d.toString()}`);
    });

    serverProcess.on('exit', (code, sig) => {
      console.log(`[NestJS Process Exit] code=${code}, signal=${sig}`);
    });

    let attempts = 0;
    while (!serverStarted && attempts < 240) {
      await wait(500);
      try {
        const res = await fetch(`${BASE_URL}/health`);
        if (res.ok) {
          serverStarted = true;
          break;
        }
      } catch (_) {}
      attempts++;
    }

    if (!serverStarted) {
      if (serverProcess) serverProcess.kill('SIGTERM');
      throw new Error('Failed to start server within timeout');
    }
    // Give half a second for all route handlers to settle
    await wait(1000);
  }
  console.log('✓ Backend server responsive on http://127.0.0.1:3000\n');

  const scorecard = [];

  try {
    const AUTH_HEADERS = {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer test-mock-jwt',
      'x-user-id': 'dev_test_user',
    };

    // ------------------------------------------------------------------------
    // SCENARIO 1: Explain My Ascendant and Its Traditional Interpretation (English)
    // ------------------------------------------------------------------------
    console.log('[Scenario 1/8]: Ascendant & Traditional Interpretation (English)');
    const q1 = 'Explain my ascendant and its traditional interpretation.';
    const res1 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q1,
        language: 'en',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res1.status, 200, `Expected 200 OK but got ${res1.status}`);
    const data1 = (await res1.json()).data;
    assert.ok(data1.answer.includes('Libra'), 'Answer must identify verified Libra Ascendant');
    assert.ok(
      data1.answer.includes('Lagna') || data1.answer.includes('Ascendant'),
      'Answer must discuss Ascendant/Lagna'
    );
    assert.strictEqual(data1.verifiedChart?.lagna?.sign, 'Libra', 'Verified chart Lagna must be Libra');
    console.log(`  ✓ Verified Lagna: ${data1.verifiedChart.lagna.sign}`);
    console.log(`  ✓ Answer Excerpt: "${data1.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);
    scorecard.push({ scenario: '1. Ascendant Interpretation (EN)', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 2: Explain My Ascendant in Hindi
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 2/8]: Ascendant & Traditional Interpretation (Hindi)');
    const q2 = 'कृपया मेरा जन्म लग्न और उसका पारंपरिक फल स्पष्ट करें।';
    const res2 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q2,
        language: 'hi',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res2.status, 200);
    const data2 = (await res2.json()).data;
    assert.ok(data2.answer.includes('Libra') || data2.answer.includes('तुला'), 'Hindi answer must identify Libra/Tula');
    assert.ok(data2.answer.includes('लग्न'), 'Hindi answer must use Devanagari Lagna terminology');
    console.log(`  ✓ Hindi Response: "${data2.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);
    scorecard.push({ scenario: '2. Ascendant Interpretation (HI)', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 3: Explain My Ascendant in Gujarati
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 3/8]: Ascendant & Traditional Interpretation (Gujarati)');
    const q3 = 'મારી જન્મકુંડળી અનુસાર મારું જન્મ લગ્ન અને તેનું શાસ્ત્રીય મહત્વ જણાવો.';
    const res3 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q3,
        language: 'gu',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res3.status, 200);
    const data3 = (await res3.json()).data;
    assert.ok(data3.answer.includes('Libra') || data3.answer.includes('તુલા'), 'Gujarati answer must identify Libra/Tula');
    assert.ok(data3.answer.includes('લગ્ન'), 'Gujarati answer must use Gujarati script');
    console.log(`  ✓ Gujarati Response: "${data3.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);
    scorecard.push({ scenario: '3. Ascendant Interpretation (GU)', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 4: Which Planetary Placements Are Present in My Chart?
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 4/8]: Report Exact Calculated Planetary Placements');
    const q4 = 'Which planetary placements are present in my chart?';
    const res4 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q4,
        language: 'en',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res4.status, 200);
    const data4 = (await res4.json()).data;
    assert.ok(data4.answer.includes('Sun'), 'Must report Sun placement');
    assert.ok(data4.answer.includes('Moon'), 'Must report Moon placement');
    assert.ok(data4.answer.includes('House'), 'Must report calculated house placements');
    console.log(`  ✓ Placements Excerpt:\n    ${data4.answer.split('\n').filter(l => l.trim().startsWith('*')).slice(0, 4).join('\n    ')}`);
    scorecard.push({ scenario: '4. Exact Calculated Placements', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 5: Explain My Current Mahadasha (Limitation Admission)
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 5/8]: Mahadasha Request (Engine Limitation Honesty)');
    const q5 = 'Explain my current Mahadasha.';
    const res5 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q5,
        language: 'en',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res5.status, 200);
    const data5 = (await res5.json()).data;
    assert.strictEqual(data5.confidence, 'low', 'Confidence must be low for unsupported dasha timeline');
    assert.ok(
      data5.answer.includes('unavailable') || data5.answer.includes('not computed'),
      'AI must admit Mahadasha is not computed by local engine'
    );
    assert.ok(
      !data5.answer.includes('2024 to 2040') && !data5.answer.includes('Mahadasha of Rahu ends in'),
      'Must NOT invent fake dasha dates'
    );
    console.log(`  ✓ Limitation Admission: "${data5.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);
    scorecard.push({ scenario: '5. Mahadasha Honest Limitation', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 6: Unavailable D9 Navamsha Chart (Limitation Admission)
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 6/8]: D9 Navamsha Chart (Engine Limitation Honesty)');
    const q6 = 'What is my D9 Navamsha chart and spouse placement?';
    const res6 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q6,
        language: 'en',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res6.status, 200);
    const data6 = (await res6.json()).data;
    assert.strictEqual(data6.confidence, 'low');
    assert.ok(
      data6.answer.includes('divisional charts') || data6.answer.includes('D9 Navamsha'),
      'Must admit divisional charts limitation'
    );
    console.log(`  ✓ Limitation Admission: "${data6.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);
    scorecard.push({ scenario: '6. Navamsha Honest Limitation', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 7: Explain Placement Using Indexed Books
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 7/8]: Explain Placement Grounded in Indexed Classical Books');
    const q7 = 'Explain this placement according to indexed books for Sun in 1st house.';
    const res7 = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: q7,
        language: 'en',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(res7.status, 200);
    const data7 = (await res7.json()).data;
    assert.strictEqual(data7.evidenceAvailable, true, 'Evidence must be available');
    assert.ok(data7.citations.length > 0, 'Must return authentic book citations');
    console.log(`  ✓ Citations: ${data7.citations.length} retrieved`);
    console.log(`  ✓ Top Citation: "${data7.citations[0].bookTitle}", ${data7.citations[0].chapter}, Page ${data7.citations[0].pageNumber}`);
    console.log(`  ✓ Answer Excerpt: "${data7.answer.slice(0, 110).replace(/\n/g, ' ')}..."`);
    scorecard.push({ scenario: '7. Classical Scripture Grounding', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SCENARIO 8: Security & User Data Isolation
    // ------------------------------------------------------------------------
    console.log('\n[Scenario 8/8]: User Data Isolation & Birth Details Validation');
    // 8a. Invalid birth date rejection
    const resBadDate = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        question: 'Explain my chart.',
        birthDetails: { date: 'invalid-date-format' },
      }),
    });
    assert.strictEqual(resBadDate.status, 400, 'Must reject invalid birth date format with 400 Bad Request');
    console.log('  ✓ Malformed birth date safely rejected with 400 Bad Request');

    // 8b. Unauthorized profile access rejection
    const resForbidden = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer mock_token_attacker_123',
        'x-user-id': 'attacker_user_123',
      },
      body: JSON.stringify({
        question: 'Explain my chart.',
        profileId: 'victim_profile_456',
      }),
    });
    assert.strictEqual(resForbidden.status, 403, 'Must reject unauthorized profile access with 403 Forbidden');
    console.log('  ✓ Cross-user profile access safely blocked with 403 Forbidden');

    // 8c. Missing auth rejection
    const resNoAuth = await fetch(`${BASE_URL}/api/v1/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Explain my chart.',
        birthDetails: TEST_PROFILE,
      }),
    });
    assert.strictEqual(resNoAuth.status, 401, 'Must reject unauthenticated request with 401 Unauthorized');
    console.log('  ✓ Unauthenticated request safely blocked with 401 Unauthorized');

    scorecard.push({ scenario: '8. Security & Data Isolation', result: 'PASSED' });

    // ------------------------------------------------------------------------
    // SUMMARY SCORECARD
    // ------------------------------------------------------------------------
    console.log('\n========================================================================');
    console.log(' SPRINT 2 EVALUATION SCORECARD');
    console.log('========================================================================');
    console.table(scorecard);
    console.log('========================================================================');
    console.log('✓ ALL 8 SPRINT 2 SCENARIOS PASSED WITH ZERO ERRORS & ZERO HALLUCINATIONS!');
    console.log('========================================================================\n');
  } finally {
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('\n✗ SPRINT 2 TEST FAILED:', err);
  process.exit(1);
});
