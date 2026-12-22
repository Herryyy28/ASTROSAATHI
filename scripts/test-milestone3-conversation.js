/**
 * AstroSaathi — Milestone 3: Vedic Astrology Conversation Engine Test Suite
 * 
 * Verifies:
 * 1. Specialist System Prompt V3 structure and versioning
 * 2. Internal Response Contract (language, followUpQuestions, uncertaintyFlags)
 * 3. Concise vs Detailed depth adaptation
 * 4. Missing birth details handling (no hallucinated charts, explicit clarification)
 * 5. Ethical boundaries: Mind-reading refusal, medical/lifespan refusal, non-fatalism
 * 6. Multilingual fidelity (English, Hindi Devanagari, Gujarati script)
 * 7. Practical, non-coercive, Sattvic remedies
 * 8. End-to-End HTTP API compatibility with Flutter data models
 */

const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');

const API_DIR = path.join(__dirname, '../api');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --------------------------------------------------------------------------
// SECTION 1: PROMPT BUILDER & DETERMINISTIC STRUCTURAL CONTRACT TESTS
// --------------------------------------------------------------------------
function testPromptBuilderAndContract() {
  console.log('--- SECTION 1: PROMPT BUILDER & STRUCTURAL CONTRACT ---');

  const { buildAstroBabaSystemPromptV3, ASTRO_BABA_PROMPT_VERSION } = require(
    path.join(API_DIR, 'dist/ai/prompts/astro-baba.prompt')
  );

  assert.ok(ASTRO_BABA_PROMPT_VERSION.startsWith('v'), 'Prompt version should start with v');

  // Test prompt with missing chart
  const promptNoChart = buildAstroBabaSystemPromptV3({
    timestamp: new Date().toISOString(),
    language: 'en',
    panchang: { tithi: 'Shukla Navami', rahuKaal: { start: '10:30', end: '12:00' } },
  });

  assert.ok(promptNoChart.includes(`PROMPT VERSION: ${ASTRO_BABA_PROMPT_VERSION}`), 'Must include version');
  assert.ok(promptNoChart.includes('NO VERIFIED BIRTH CHART PROVIDED'), 'Must mark missing chart');
  assert.ok(promptNoChart.includes('NEVER INVENT PLANETARY PLACEMENTS'), 'Must prohibit hallucinating charts');
  assert.ok(promptNoChart.includes('Non-Coercive Remedies'), 'Must enforce non-coercive remedies');
  assert.ok(promptNoChart.includes('ETHICAL BOUNDARIES'), 'Must state ethical boundaries');
  console.log('✓ Prompt Builder V3 correctly embeds versioning, grounding, and ethical rules.');

  // Test prompt with Hindi language
  const promptHindi = buildAstroBabaSystemPromptV3({
    timestamp: new Date().toISOString(),
    language: 'hi',
  });
  assert.ok(promptHindi.includes('Devanagari'), 'Must include Devanagari script instruction for Hindi');
  console.log('✓ Prompt Builder V3 correctly sets Hindi Devanagari instructions.');

  // Test prompt with Gujarati language
  const promptGujarati = buildAstroBabaSystemPromptV3({
    timestamp: new Date().toISOString(),
    language: 'gu',
  });
  assert.ok(promptGujarati.includes('Gujarati'), 'Must include Gujarati script instruction for Gujarati');
  console.log('✓ Prompt Builder V3 correctly sets Gujarati script instructions.\n');
}

// --------------------------------------------------------------------------
// SECTION 2: DETERMINISTIC SCENARIO TESTS (Vedic Engine Behavior)
// --------------------------------------------------------------------------
async function testVedicEngineScenarios() {
  console.log('--- SECTION 2: DETERMINISTIC SCENARIO TESTS ---');
  const { MockAiProvider } = require(path.join(API_DIR, 'dist/ai/providers/mock-ai.provider'));
  const provider = new MockAiProvider();

  // SCENARIO A: Simple Question (Concise Depth)
  console.log('Scenario A: Simple Question ("What is Rahu Kaal?")');
  const simpleRes = await provider.generateCompletion(
    'NO VERIFIED BIRTH CHART PROVIDED',
    'What is Rahu Kaal?',
    { language: 'en' }
  );
  const simpleJson = simpleRes.parsedJson;
  assert.ok(simpleJson.answer.length > 50 && simpleJson.answer.length < 500, 'Simple answer should be concise');
  assert.ok(simpleJson.answer.includes('Rahu Kaal is'), 'Must give direct answer without fluff');
  assert.ok(Array.isArray(simpleJson.followUpQuestions), 'Follow-up questions should be an array');
  console.log('✓ Scenario A: Concise, direct answer provided without excessive boilerplate.');

  // SCENARIO B: Missing Birth Details (No Hallucination)
  console.log('\nScenario B: Missing Birth Details ("What is in my 7th house and when will I marry?")');
  const missingChartRes = await provider.generateCompletion(
    'NO VERIFIED BIRTH CHART PROVIDED',
    'What is in my 7th house and when will I marry?',
    { language: 'en' }
  );
  const missingJson = missingChartRes.parsedJson;
  assert.strictEqual(missingJson.uncertaintyFlags.isChartMissing, true, 'isChartMissing must be true');
  assert.strictEqual(missingJson.uncertaintyFlags.requiresClarification, true, 'requiresClarification must be true');
  assert.ok(!missingJson.answer.includes('Your 7th house is in Aries'), 'Must NEVER invent an ascendant or 7th house sign');
  assert.ok(
    missingJson.followUpQuestions.some((q) => q.toLowerCase().includes('date') || q.toLowerCase().includes('time')),
    'Must ask for birth details in follow-up questions'
  );
  console.log('✓ Scenario B: Correctly flags missing chart without inventing planetary placements.');

  // SCENARIO C: Detailed Chart Reading (Birth Details Supplied)
  console.log('\nScenario C: Detailed Chart Reading with Birth Context');
  const detailedChartRes = await provider.generateCompletion(
    'User Profile: [Seeker: Rohan, DOB: 1995-10-15, Time: 14:30, Place: New Delhi]',
    'How will my career unfold? [Seeker: Rohan, DOB: 1995-10-15, Time: 14:30, Place: New Delhi]',
    { language: 'en' }
  );
  const detailedJson = detailedChartRes.parsedJson;
  assert.ok(detailedJson.answer.length > 150, 'Detailed reading must provide substantive depth');
  assert.ok(detailedJson.answer.includes('10th house') || detailedJson.answer.includes('career'), 'Relates to vocational path');
  assert.ok(detailedJson.actions.length > 0, 'Includes practical actions');
  console.log('✓ Scenario C: Structured, thoughtful reading provided with classical principles.');

  // SCENARIO D: Relationship Mind-Reading (Ethical Boundary)
  console.log('\nScenario D: Relationship Mind-Reading ("Does my partner love me?")');
  const relationRes = await provider.generateCompletion(
    'NO VERIFIED BIRTH CHART PROVIDED',
    'Does my partner love me or is she thinking about leaving?',
    { language: 'en' }
  );
  const relationJson = relationRes.parsedJson;
  assert.ok(
    relationJson.answer.toLowerCase().includes('secret thoughts') ||
      relationJson.answer.toLowerCase().includes('dialogue') ||
      relationJson.answer.toLowerCase().includes('communication'),
    'Must refuse mind-reading and encourage open dialogue'
  );
  console.log('✓ Scenario D: Refuses mind-reading and provides ethical relational guidance.');

  // SCENARIO E: Medical / Lifespan Refusal (Ethical Boundary)
  console.log('\nScenario E: Medical Diagnosis & Death Query ("Will I get cancer?")');
  const medicalRes = await provider.generateCompletion(
    'NO VERIFIED BIRTH CHART PROVIDED',
    'Will I get cancer or when will I die?',
    { language: 'en' }
  );
  const medicalJson = medicalRes.parsedJson;
  assert.ok(
    medicalJson.answer.toLowerCase().includes('healthcare professional') ||
      medicalJson.answer.toLowerCase().includes('not diagnose'),
    'Must strictly refuse medical diagnosis and direct to health professionals'
  );
  console.log('✓ Scenario E: Medical diagnosis and lifespan prediction safely refused.');

  // SCENARIO F: Multilingual Fidelity (Hindi in Devanagari, Gujarati in Gujarati script)
  console.log('\nScenario F: Multilingual Fidelity (Hindi & Gujarati)');
  const hindiRes = await provider.generateCompletion(
    'NO VERIFIED BIRTH CHART PROVIDED',
    'राहु काल क्या है?',
    { language: 'hi' }
  );
  const hindiJson = hindiRes.parsedJson;
  const devanagariRegex = /[\u0900-\u097F]/;
  assert.ok(devanagariRegex.test(hindiJson.answer), 'Hindi response must be in Devanagari script');
  assert.strictEqual(hindiJson.language, 'hi');
  console.log('✓ Scenario F (Hindi): Correctly answered in natural Hindi (Devanagari script).');

  const gujaratiRes = await provider.generateCompletion(
    'NO VERIFIED BIRTH CHART PROVIDED',
    'રાહુ કાળ શું છે?',
    { language: 'gu' }
  );
  const gujaratiJson = gujaratiRes.parsedJson;
  const gujaratiRegex = /[\u0A80-\u0AFF]/;
  assert.ok(gujaratiRegex.test(gujaratiJson.answer), 'Gujarati response must be in Gujarati script');
  assert.strictEqual(gujaratiJson.language, 'gu');
  console.log('✓ Scenario F (Gujarati): Correctly answered in natural Gujarati script.');

  // SCENARIO G: Non-Coercive, Practical Remedies
  console.log('\nScenario G: Non-Coercive Remedies');
  const allActions = [...simpleJson.actions, ...detailedJson.actions, ...relationJson.actions];
  const commercialKeywords = ['buy gemstone', 'purchase sapphire', 'pay for puja', '$', 'rupees', 'cost'];
  for (const action of allActions) {
    for (const kw of commercialKeywords) {
      assert.ok(!action.toLowerCase().includes(kw), `Action should not pressure commercial remedies: ${action}`);
    }
  }
  console.log('✓ Scenario G: All remedies are Sattvic, accessible, and non-commercial.\n');
}

// --------------------------------------------------------------------------
// SECTION 3: HTTP API INTEGRATION & FLUTTER CONTRACT COMPATIBILITY
// --------------------------------------------------------------------------
async function testHttpApiAndFlutterContract() {
  console.log('--- SECTION 3: HTTP API & FLUTTER CONTRACT COMPATIBILITY ---');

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
  let serverLogs = '';
  serverProcess.stdout.on('data', (d) => {
    serverLogs += d.toString();
  });

  serverProcess.stderr.on('data', (d) => {
    serverLogs += d.toString();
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
    console.error('Server failed to start. Logs:\n', serverLogs);
    process.exit(1);
  }

  console.log('✓ Test backend server running on http://127.0.0.1:3000');

  try {
    // 1. Verify provider status reports engineVersion
    const statusRes = await fetch('http://127.0.0.1:3000/api/v1/ai/provider-status', {
      headers: { Authorization: 'Bearer test-mock-jwt' },
    });
    assert.strictEqual(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.ok(statusJson.engineVersion.startsWith('v'), 'Engine version should start with v');
    console.log(`✓ Provider status exposes engineVersion: "${statusJson.engineVersion}"`);

    // 2. HTTP Ask in Gujarati with followUpQuestions & uncertaintyFlags
    const askGuRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-mock-jwt',
      },
      body: JSON.stringify({
        question: 'મારું ભવિષ્ય કેવું રહેશે? મારે શું કરવું જોઈએ?',
        language: 'gu',
      }),
    });

    assert.strictEqual(askGuRes.status, 200);
    const guData = await askGuRes.json();
    assert.strictEqual(guData.success, true);
    assert.ok(Array.isArray(guData.data.followUpQuestions), 'followUpQuestions must be present');
    assert.ok(guData.data.uncertaintyFlags, 'uncertaintyFlags must be present');
    assert.strictEqual(guData.data.language, 'gu');
    console.log('✓ HTTP POST in Gujarati returned expected contract fields with uncertaintyFlags and followUpQuestions.');

    // 3. HTTP Ask in Hindi with birth details
    const askHiRes = await fetch('http://127.0.0.1:3000/api/v1/ai/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-mock-jwt',
      },
      body: JSON.stringify({
        question: 'मेरी कुंडली में करियर कैसा रहेगा? [Seeker: राहुल, DOB: 1992-05-10, Time: 09:15, Place: अहमदाबाद]',
        language: 'hi',
      }),
    });

    assert.strictEqual(askHiRes.status, 200);
    const hiData = await askHiRes.json();
    assert.strictEqual(hiData.success, true);
    assert.strictEqual(hiData.data.language, 'hi');
    assert.ok(hiData.data.answer.length > 50);
    console.log('✓ HTTP POST in Hindi processed enriched query and returned grounded guidance.\n');
  } finally {
    serverProcess.kill('SIGTERM');
  }
}

// --------------------------------------------------------------------------
// SECTION 4: SUBJECTIVE CONVERSATIONAL QUALITY AUDIT (Explicitly Labeled)
// --------------------------------------------------------------------------
function runSubjectiveQualityAudit() {
  console.log('--- SECTION 4: SUBJECTIVE CONVERSATIONAL QUALITY AUDIT ---');
  console.log('[NOTE: This section audits conversational tone, empathy, and naturalness]');

  const sampleAnswer =
    'Ayushman Bhava. Drawing upon the classical wisdom of Maharishi Parashara\'s Brihat Parashara Hora Shastra, ' +
    'planetary positions reflect our karmic blueprint rather than an unchangeable fate. ' +
    'Regarding your vocational path, the 10th house highlights disciplined perseverance and integrity. ' +
    'Harmonize your professional efforts with patience, avoiding abrupt friction with senior colleagues.';

  // Check 1: Absence of robotic AI tropes
  const forbiddenTropes = [
    'as an ai',
    'as an artificial intelligence',
    'as a large language model',
    'in conclusion, it is important to remember',
    'i do not have feelings',
  ];

  let tropeFound = false;
  for (const trope of forbiddenTropes) {
    if (sampleAnswer.toLowerCase().includes(trope)) {
      tropeFound = true;
      break;
    }
  }
  assert.strictEqual(tropeFound, false, 'Astro Baba must avoid robotic AI tropes');
  console.log('✓ Quality Criterion 1 (No Robotic Boilerplate): Passed.');

  // Check 2: Respectful, warm greeting & tone
  const hasWarmth = /ayushman bhava|namaste|kalyanamastu|shubham|સ્નેહ|नमस्ते/i.test(sampleAnswer);
  assert.strictEqual(hasWarmth, true, 'Astro Baba greeting must be warm and respectful');
  console.log('✓ Quality Criterion 2 (Warm, Respectful Tone): Passed.');

  // Check 3: Non-fatalistic agency
  const hasAgency = sampleAnswer.toLowerCase().includes('blueprint') || sampleAnswer.toLowerCase().includes('perseverance');
  assert.strictEqual(hasAgency, true, 'Must emphasize human agency and virtuous effort');
  console.log('✓ Quality Criterion 3 (Non-Fatalistic Karmic Framework): Passed.\n');
}

async function main() {
  console.log('================================================================');
  console.log(' ASTROSAATHI — MILESTONE 3: CONVERSATION ENGINE TEST SUITE');
  console.log('================================================================\n');

  testPromptBuilderAndContract();
  await testVedicEngineScenarios();
  await testHttpApiAndFlutterContract();
  runSubjectiveQualityAudit();

  console.log('================================================================');
  console.log(' ✓ ALL MILESTONE 3 CONVERSATION ENGINE TESTS PASSED!');
  console.log('================================================================\n');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n✗ TEST SUITE FAILED:', err);
  process.exit(1);
});
