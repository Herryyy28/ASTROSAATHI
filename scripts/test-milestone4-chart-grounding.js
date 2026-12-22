/**
 * AstroSaathi — Milestone 4: Ground AI Answers in Real Chart Calculations
 * 
 * Verifies:
 * 1. AI receives structured data produced by the real chart calculation engine.
 * 2. Planetary positions, Lagna, houses, and nakshatras match backend calculations.
 * 3. Unsupported calculations (Divisional D9/D10, detailed sub-dashas) are explicitly unavailable.
 * 4. Missing / invalid birth details trigger clarification rather than hallucinated charts.
 * 5. Caching / memoization avoids redundant recalculations.
 * 6. User authorization: Profile charts are accessible ONLY to the authorized user (403 on cross-user access).
 * 7. Regression check: Existing /astrology/birth-chart and /panchang remain 100% intact.
 */

const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');

const API_DIR = path.join(__dirname, '../api');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --------------------------------------------------------------------------
// SECTION 1: IN-PROCESS ENGINE ACCURACY & GROUNDING TESTS
// --------------------------------------------------------------------------
async function runEngineGroundingUnitTests() {
  console.log('--- SECTION 1: IN-PROCESS CHART ENGINE & GROUNDING TESTS ---');

  const { ChartGroundingService } = require(path.join(API_DIR, 'dist/ai/chart-grounding.service'));
  const { AstrologySyncService } = require(path.join(API_DIR, 'dist/astrology/astrology-sync.service'));
  const { LocalAstrologyProvider } = require(path.join(API_DIR, 'dist/astrology/providers/local-astrology.provider'));
  const { ProfilesService } = require(path.join(API_DIR, 'dist/profiles/profiles.service'));

  const provider = new LocalAstrologyProvider();
  const syncService = new AstrologySyncService(provider, { get: () => null });
  const profilesService = new ProfilesService();
  const groundingService = new ChartGroundingService(syncService, profilesService);

  // 1. Calculate chart for a known historical test case: Oct 15, 1995, 14:30 New Delhi
  const testDob = '1995-10-15';
  const testTime = '14:30';
  const testLat = 28.6139;
  const testLon = 77.2090;

  const chart = await groundingService.resolveChartContext({
    birthDetails: {
      date: testDob,
      time: testTime,
      latitude: testLat,
      longitude: testLon,
      name: 'Rohan Sharma',
    },
    requestingUserId: 'user_1',
  });

  assert.strictEqual(chart.isCalculated, true, 'Chart must be successfully calculated');
  assert.strictEqual(chart.engineVersion, 'LocalAstronomyEngine-1.0');
  assert.strictEqual(chart.ayanamsa, 'Lahiri (Chitrapaksha)');
  assert.strictEqual(chart.houseSystem, 'Equal House / Whole Sign from Janma Lagna');

  // Verify planets count (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu = 9)
  const planetKeys = Object.keys(chart.planets);
  assert.ok(planetKeys.length >= 9, 'Must calculate at least 9 classical Vedic planets');
  assert.ok(planetKeys.includes('sun'), 'Sun must be present');
  assert.ok(planetKeys.includes('moon'), 'Moon must be present');
  assert.ok(planetKeys.includes('rahu'), 'Rahu must be present');
  assert.ok(planetKeys.includes('ketu'), 'Ketu must be present');

  // Verify Sun calculation on Oct 15: Sun must be in Virgo or Libra depending on exact Lahiri ayanamsa
  const sun = chart.planets['sun'];
  assert.ok(sun.sign === 'Virgo' || sun.sign === 'Libra', `Sun sign should be Virgo or Libra, got: ${sun.sign}`);
  assert.ok(sun.house >= 1 && sun.house <= 12, 'Sun house must be between 1 and 12');
  assert.ok(sun.degree >= 0 && sun.degree <= 30, 'Sun degree must be between 0 and 30');
  assert.ok(sun.nakshatra && sun.nakshatra !== 'Unknown', 'Sun nakshatra must be calculated');
  console.log(`✓ Real Engine Calculation verified: Sun in ${sun.sign} (House ${sun.house}, ${sun.degree}°, ${sun.nakshatra})`);

  // Verify Lagna calculation
  assert.ok(chart.lagna.sign, 'Lagna sign must be calculated');
  assert.strictEqual(chart.lagna.isCalculated, true);
  console.log(`✓ Janma Lagna verified: ${chart.lagna.sign}`);

  // 2. Verify Unsupported Features are explicitly marked unavailable rather than fabricated
  assert.strictEqual(chart.unsupportedFeatures.divisionalCharts.available, false);
  assert.ok(chart.unsupportedFeatures.divisionalCharts.reason.includes('not currently calculated'));
  assert.strictEqual(chart.unsupportedFeatures.detailedDashas.available, false);
  console.log('✓ Unsupported calculations (D9 Navamsha, detailed micro-dashas) are explicitly marked unavailable.');

  // 3. Verify Memoization / Caching
  const startTime = Date.now();
  const cachedChart = await groundingService.resolveChartContext({
    birthDetails: {
      date: testDob,
      time: testTime,
      latitude: testLat,
      longitude: testLon,
      name: 'Rohan Sharma',
    },
    requestingUserId: 'user_1',
  });
  const duration = Date.now() - startTime;
  assert.strictEqual(cachedChart, chart, 'Cached chart instance must be returned by reference');
  assert.ok(duration < 20, 'Memoized cache hit must return virtually instantaneously (<20ms)');
  console.log(`✓ Memoization verified: Second identical calculation served from memory cache in ${duration}ms.`);

  // 4. Missing inputs handling (No fabrication)
  const emptyContext = await groundingService.resolveChartContext({
    question: 'How is my luck today?',
    requestingUserId: 'user_1',
  });
  assert.strictEqual(emptyContext.isCalculated, false, 'Should not calculate chart when birth details are missing');
  assert.strictEqual(emptyContext.lagna.isCalculated, false);
  console.log('✓ Missing birth details correctly returns uncalculated context without inventing values.\n');
}

// --------------------------------------------------------------------------
// SECTION 2: END-TO-END HTTP INTEGRATION & AUTHORIZATION PRIVACY TESTS
// --------------------------------------------------------------------------
async function runHttpIntegrationAndPrivacyTests() {
  console.log('--- SECTION 2: HTTP INTEGRATION & PRIVACY TESTS ---');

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
    serverOutput += d.toString();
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
    console.error('Server failed to start. Output:\n', serverOutput);
    process.exit(1);
  }

  console.log('✓ Test backend server running on http://127.0.0.1:3000');

  try {
    // 1. Create a Birth Profile for User A
    console.log('\nStep 1: Create a verified birth profile for User A (user_alice)');
    const createProfileRes = await fetch('http://127.0.0.1:3000/api/v1/profiles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock_token_alice', // Authenticated as user_alice
      },
      body: JSON.stringify({
        name: 'Alice Kundli',
        relationship: 'Self',
        dob: '1990-04-12',
        birthTime: '08:15',
        birthPlace: 'Mumbai, India',
        latitude: 19.0760,
        longitude: 72.8777,
        timezone: '5.5',
        isPrimary: true,
      }),
    });

    assert.strictEqual(createProfileRes.status, 201, 'Profile creation should return 201');
    const profileData = await createProfileRes.json();
    const aliceProfileId = profileData.data?.id || profileData.id;
    assert.ok(aliceProfileId, 'Created profile must have an ID');
    console.log(`✓ Profile created for Alice with ID: ${aliceProfileId}`);

    // 2. Query AI using Alice's own profileId as Alice
    console.log('\nStep 2: User Alice asks Astro Baba using her own profileId');
    const aliceAskRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock_token_alice',
      },
      body: JSON.stringify({
        question: 'What does my birth chart reveal about my career prospects?',
        profileId: aliceProfileId,
        language: 'en',
      }),
    });

    assert.strictEqual(aliceAskRes.status, 200, 'Authorized profile query should return 200');
    const aliceAskJson = await aliceAskRes.json();
    assert.strictEqual(aliceAskJson.success, true);
    assert.ok(aliceAskJson.data.verifiedChart, 'Response must contain verifiedChart object');
    assert.strictEqual(aliceAskJson.data.verifiedChart.isCalculated, true);
    assert.strictEqual(aliceAskJson.data.verifiedChart.seekerName, 'Alice Kundli');
    assert.ok(aliceAskJson.data.verifiedChart.lagna.sign, 'Lagna sign must be present');
    console.log(`✓ Alice received verified chart: Lagna=${aliceAskJson.data.verifiedChart.lagna.sign}, Moon=${aliceAskJson.data.verifiedChart.moonSign.sign}`);

    // 3. User B (Bob) attempts unauthorized access to Alice's profileId
    console.log('\nStep 3: User Bob (mock_token_bob) attempts to access Alice\'s profileId');
    const bobAskRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock_token_bob', // Different user!
      },
      body: JSON.stringify({
        question: 'Read Alice\'s birth chart for me',
        profileId: aliceProfileId,
        language: 'en',
      }),
    });

    assert.strictEqual(bobAskRes.status, 403, 'Cross-user profile access MUST return 403 Forbidden');
    const bobErrJson = await bobAskRes.json();
    assert.ok(bobErrJson.message.includes('unauthorized'), 'Error message must reflect authorization failure');
    console.log('✓ Security verified: Cross-user chart access firmly blocked with HTTP 403 Forbidden.');

    // 4. Query AI asking for unsupported divisional chart
    console.log('\nStep 4: Query AI asking for unsupported D9 Navamsha chart');
    const navamshaRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock_token_alice',
      },
      body: JSON.stringify({
        question: 'Calculate my exact Navamsha D9 chart and sub-periods',
        profileId: aliceProfileId,
        language: 'en',
      }),
    });

    assert.strictEqual(navamshaRes.status, 200);
    const navamshaJson = await navamshaRes.json();
    assert.ok(
      navamshaJson.data.answer.toLowerCase().includes('unavailable') ||
        navamshaJson.data.answer.toLowerCase().includes('not currently calculated') ||
        navamshaJson.data.answer.toLowerCase().includes('not computed'),
      'AI must honestly state that D9 Navamsha is unavailable rather than fabricating fake degrees'
    );
    console.log('✓ Honesty verified: AI explicitly states divisional D9 chart is unavailable rather than fabricating.');

    // 5. Existing Chart & Panchang API Regression Check
    console.log('\nStep 5: Regression check on existing /astrology/birth-chart and /astrology/panchang');
    const directChartRes = await fetch(
      'http://127.0.0.1:3000/api/v1/astrology/birth-chart?lat=28.6139&lon=77.2090&date=1995-10-15&time=14:30'
    );
    assert.strictEqual(directChartRes.status, 200);
    const directChartData = await directChartRes.json();
    assert.ok(directChartData.lagna, 'Lagna must exist');
    assert.strictEqual(directChartData.planets.length, 9, 'All 9 classical planets must be computed');

    const panchangRes = await fetch('http://127.0.0.1:3000/api/v1/astrology/panchang?lat=28.6139&lon=77.2090');
    assert.strictEqual(panchangRes.status, 200);
    const panchangData = await panchangRes.json();
    assert.ok(panchangData.data.tithi, 'Tithi must exist');
    assert.ok(panchangData.data.rahuKaal, 'Rahu Kaal must exist');
    console.log('✓ Regression verified: Existing /astrology/birth-chart (9 planets) and /astrology/panchang intact.\n');
  } finally {
    serverProcess.kill('SIGTERM');
  }
}

async function main() {
  console.log('================================================================');
  console.log(' ASTROSAATHI — MILESTONE 4: GROUND AI IN REAL CALCULATIONS');
  console.log('================================================================\n');

  await runEngineGroundingUnitTests();
  await runHttpIntegrationAndPrivacyTests();

  console.log('================================================================');
  console.log(' ✓ ALL MILESTONE 4 CHART GROUNDING TESTS PASSED!');
  console.log('================================================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n✗ TEST SUITE FAILED:', err);
  process.exit(1);
});
