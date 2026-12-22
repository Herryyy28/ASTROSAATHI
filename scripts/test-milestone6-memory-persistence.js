/**
 * AstroSaathi — Milestone 6: Secure Long-Term Astro Baba AI Memory Test Suite
 *
 * Requirements & Acceptance Criteria Verified:
 * 1. Conversation & Message Persistence: Messages and conversation metadata are stored in SQLite and linked to user owner.
 * 2. Session Continuity: Continuing a conversation using its existing conversationId.
 * 3. Persistence Across Backend Restarts: Conversation history and memories survive process death/restart without data loss.
 * 4. User-Approved Long-Term Memory CRUD: Separated from raw chat; inspect (GET), save (POST), update (PATCH), delete (DELETE).
 * 5. Scriptural / Astrological Profile Reuse: Reuses verified birth chart from existing user profile instead of re-asking.
 * 6. Explicit User Consent: Memory requires user approval and is not auto-extracted from raw sensitive chat.
 * 7. Right to be Forgotten: Deletions are immediately respected in future AI context retrieval.
 * 8. Strict Cross-User Isolation & Ownership Checks: Unauthorized access or modifications by other users return HTTP 403 Forbidden.
 * 9. Token Bounding & Rolling Summarization: Threads longer than 4 messages generate compact summaries and bound prompt tokens.
 * 10. Concurrency & Duplicate Protection: Rapid duplicate submissions within 3 seconds are safely deduplicated.
 *
 * Run with: node scripts/test-milestone6-memory-persistence.js
 */

const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const API_DIR = path.join(__dirname, '../api');
module.paths.push(path.join(API_DIR, 'node_modules'));

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let activeServerProcess = null;

async function startServer(port = '3000') {
  const proc = spawn('node', ['dist/main.js'], {
    cwd: API_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: port,
      NODE_ENV: 'test',
      ALLOW_UNAUTH: 'true',
      AI_PROVIDER: 'mock',
      USE_SQLITE: 'true',
    },
  });

  let serverStarted = false;
  let serverOutput = '';

  proc.stdout.on('data', (d) => {
    const s = d.toString();
    serverOutput += s;
    if (s.includes('AstroSaathi API is running')) {
      serverStarted = true;
    }
  });

  proc.stderr.on('data', (d) => {
    const s = d.toString();
    serverOutput += s;
  });

  let attempts = 0;
  while (!serverStarted && attempts < 60) {
    await wait(400);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      if (res.ok) {
        serverStarted = true;
        break;
      }
    } catch (_) {}
    attempts++;
  }

  if (!serverStarted) {
    proc.kill('SIGTERM');
    throw new Error(`Server failed to start on port ${port}. Logs:\n${serverOutput}`);
  }

  activeServerProcess = proc;
  return proc;
}

function stopServer() {
  if (activeServerProcess) {
    activeServerProcess.kill('SIGTERM');
    activeServerProcess = null;
  }
}

async function runMilestone6TestSuite() {
  console.log('========================================================================');
  console.log('  ASTROSAATHI MILESTONE 6: SECURE LONG-TERM AI MEMORY TEST SUITE');
  console.log('========================================================================\n');

  const PORT = '3000';
  const BASE_URL = `http://127.0.0.1:${PORT}/api/v1`;

  const aliceHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer mock_token_alice',
    'x-user-id': 'user_alice_123',
    'x-user-email': 'alice@astrosaathi.com',
  };

  const bobHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer mock_token_bob',
    'x-user-id': 'user_bob_456',
    'x-user-email': 'bob@astrosaathi.com',
  };

  console.log('1. Starting initial backend server process...');
  await startServer(PORT);
  console.log('✓ Backend server running.\n');

  try {
    // ------------------------------------------------------------------------
    // TEST 1: User Profile Creation for Chart Reuse (Requirement 5)
    // ------------------------------------------------------------------------
    console.log('--- TEST 1: Verified Birth Profile Creation ---');
    const profileRes = await fetch(`${BASE_URL}/profiles`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        name: 'Alice Sharma',
        relationship: 'self',
        dob: '1995-10-15',
        birthTime: '08:30',
        birthPlace: 'New Delhi, India',
        latitude: 28.6139,
        longitude: 77.2090,
        timezone: '5.5',
        isPrimary: true,
      }),
    });
    assert.strictEqual(profileRes.status, 201, 'Should create birth profile successfully');
    const profileJson = await profileRes.json();
    assert.strictEqual(profileJson.success, true);
    const profileData = profileJson.data;
    assert.ok(profileData.id, 'Created profile must have an id');
    console.log(`✓ Alice created primary profile: ${profileData.id} (${profileData.name})`);

    // ------------------------------------------------------------------------
    // TEST 2: Conversation Creation & Automatic Profile Chart Reuse (Req 1, 2, 5)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 2: Start Conversation & Reuse Verified Profile Chart ---');
    const chat1Res = await fetch(`${BASE_URL}/ai/ask`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        question: 'Which planetary transits are influencing my career right now?',
      }),
    });
    assert.strictEqual(chat1Res.status, 200, 'Chat query should succeed');
    const chat1Json = await chat1Res.json();
    assert.strictEqual(chat1Json.success, true);
    assert.ok(chat1Json.data.conversationId, 'Response must return conversationId');
    const aliceConvId = chat1Json.data.conversationId;
    assert.ok(chat1Json.data.verifiedChart, 'Must reuse Alice primary verified birth chart');
    assert.strictEqual(chat1Json.data.verifiedChart.isCalculated, true);
    assert.strictEqual(chat1Json.data.verifiedChart.seekerName, 'Alice Sharma');
    console.log(`✓ Conversation initiated: ID=${aliceConvId}`);
    console.log(`✓ Chart successfully reused: Seeker="${chat1Json.data.verifiedChart.seekerName}", Lagna=${chat1Json.data.verifiedChart.lagna?.sign}, Moon=${chat1Json.data.verifiedChart.moonSign?.sign}`);

    // ------------------------------------------------------------------------
    // TEST 3: Duplicate Message Prevention (Requirement 10)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 3: Rapid Duplicate Message Prevention ---');
    const dupRes = await fetch(`${BASE_URL}/ai/ask`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        conversationId: aliceConvId,
        question: 'Which planetary transits are influencing my career right now?', // identical question sent rapidly
      }),
    });
    assert.strictEqual(dupRes.status, 200);
    const convDetails1 = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      headers: aliceHeaders,
    });
    const convData1 = await convDetails1.json();
    assert.strictEqual(convData1.messages.length, 1, 'Duplicate rapid question must not create duplicate DB row');
    console.log('✓ Rapid duplicate submission safely suppressed; message count remains 1.');

    // ------------------------------------------------------------------------
    // TEST 4: Continue Conversation with Existing ID (Requirement 3)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 4: Continuing Conversation via ID ---');
    const chat2Res = await fetch(`${BASE_URL}/ai/ask`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        conversationId: aliceConvId,
        question: 'What are the recommended Sattvic remedies for strengthening my Lagna lord?',
      }),
    });
    assert.strictEqual(chat2Res.status, 200);
    const chat2Json = await chat2Res.json();
    assert.strictEqual(chat2Json.data.conversationId, aliceConvId);

    const convDetails2 = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      headers: aliceHeaders,
    });
    const convData2 = await convDetails2.json();
    assert.strictEqual(convData2.messages.length, 2, 'Conversation must now have 2 chronological messages');
    console.log(`✓ Conversation continued: ${convData2.messages.length} messages persisted.`);

    // ------------------------------------------------------------------------
    // TEST 5: User-Approved Long-Term Memory CRUD (Requirements 4, 6, 7)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 5: User-Approved Long-Term Memory CRUD ---');
    // Save preferred language
    const mem1Res = await fetch(`${BASE_URL}/ai/memories`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        key: 'preferred_language',
        value: 'hi',
        category: 'preferences',
        conversationId: aliceConvId,
      }),
    });
    assert.strictEqual(mem1Res.status, 201);
    const mem1 = (await mem1Res.json()).memory;
    assert.strictEqual(mem1.key, 'preferred_language');
    assert.strictEqual(mem1.value, 'hi');
    assert.strictEqual(mem1.userApproved, true);

    // Save explanation depth
    const mem2Res = await fetch(`${BASE_URL}/ai/memories`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        key: 'explanation_depth',
        value: 'concise and actionable',
        category: 'preferences',
      }),
    });
    assert.strictEqual(mem2Res.status, 201);

    // Save personal context
    const mem3Res = await fetch(`${BASE_URL}/ai/memories`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        key: 'life_focus',
        value: 'Preparing for civil services examination',
        category: 'life_context',
      }),
    });
    assert.strictEqual(mem3Res.status, 201);
    const mem3 = (await mem3Res.json()).memory;

    // List memories
    const listMemRes = await fetch(`${BASE_URL}/ai/memories`, { headers: aliceHeaders });
    const listMem = await listMemRes.json();
    assert.strictEqual(listMem.count, 3, 'Alice should have 3 stored memories');
    console.log(`✓ Saved 3 user-approved memories (language, depth, focus).`);

    // Correct/Update memory (PATCH)
    console.log('Sub-step 5b: Correcting memory via PATCH');
    const patchRes = await fetch(`${BASE_URL}/ai/memories/${mem3.id}`, {
      method: 'PATCH',
      headers: aliceHeaders,
      body: JSON.stringify({
        value: 'Transitioning to renewable energy venture and civil services',
      }),
    });
    assert.strictEqual(patchRes.status, 200);
    const updatedMem = (await patchRes.json()).memory;
    assert.strictEqual(updatedMem.value, 'Transitioning to renewable energy venture and civil services');
    console.log(`✓ Corrected memory: [${updatedMem.key}] -> "${updatedMem.value}"`);

    // ------------------------------------------------------------------------
    // TEST 6: Persistence Across Server Restart (Requirements 1, 11, Acceptance Criteria)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 6: Persistence Across Backend Server Restart ---');
    console.log('Killing backend server process to simulate crash / restart...');
    stopServer();
    await wait(1000);

    console.log('Spawning new backend server process with existing SQLite DB...');
    await startServer(PORT);
    console.log('✓ New backend server process running.');

    // Verify conversation survives restart
    const postRestartConvRes = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      headers: aliceHeaders,
    });
    assert.strictEqual(postRestartConvRes.status, 200, 'Conversation must survive server restart');
    const postRestartConv = await postRestartConvRes.json();
    assert.strictEqual(postRestartConv.conversation.id, aliceConvId);
    assert.strictEqual(postRestartConv.messages.length, 2, 'All messages must survive server restart');
    console.log(`✓ Conversation ${aliceConvId} with ${postRestartConv.messages.length} messages survived server restart intact!`);

    // Verify memories survive restart
    const postRestartMemRes = await fetch(`${BASE_URL}/ai/memories`, { headers: aliceHeaders });
    assert.strictEqual(postRestartMemRes.status, 200, 'Memories must survive server restart');
    const postRestartMem = await postRestartMemRes.json();
    assert.strictEqual(postRestartMem.count, 3, 'All 3 memories must survive server restart');
    console.log(`✓ User-approved memories survived server restart intact!`);

    // ------------------------------------------------------------------------
    // TEST 7: AI Prompt Recall of Saved Memory in New Session (Req 4, 8)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 7: Memory Recall in a New Conversation Session ---');
    const newSessionRes = await fetch(`${BASE_URL}/ai/ask`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        question: 'What timing is favorable for taking my competitive examinations?',
      }),
    });
    assert.strictEqual(newSessionRes.status, 200);
    const newSessionData = await newSessionRes.json();
    const newConvId = newSessionData.data.conversationId;
    assert.notStrictEqual(newConvId, aliceConvId, 'Should start a new conversation if no conversationId provided');
    assert.ok(newSessionData.data.reusedMemories, 'Must retrieve authorized memories for prompt context');
    assert.ok(newSessionData.data.reusedMemories.some((m) => m.key === 'preferred_language' && m.value === 'hi'));
    assert.ok(newSessionData.data.reusedMemories.some((m) => m.key === 'life_focus'));
    console.log(`✓ New session recalled ${newSessionData.data.reusedMemories.length} authorized memories.`);

    // ------------------------------------------------------------------------
    // TEST 8: Strict Cross-User Ownership Isolation (Requirement 8)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 8: Strict Cross-User Ownership Isolation (HTTP 403 Forbidden) ---');

    // Bob tries to read Alice's conversation
    const bobConvRead = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      headers: bobHeaders,
    });
    assert.strictEqual(bobConvRead.status, 403, 'Cross-user conversation read must return 403 Forbidden');
    console.log('✓ Bob reading Alice conversation returned HTTP 403 Forbidden.');

    // Bob tries to delete Alice's conversation
    const bobConvDel = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      method: 'DELETE',
      headers: bobHeaders,
    });
    assert.strictEqual(bobConvDel.status, 403, 'Cross-user conversation delete must return 403 Forbidden');
    console.log('✓ Bob deleting Alice conversation returned HTTP 403 Forbidden.');

    // Bob tries to modify Alice's memory
    const bobMemPatch = await fetch(`${BASE_URL}/ai/memories/${mem3.id}`, {
      method: 'PATCH',
      headers: bobHeaders,
      body: JSON.stringify({ value: 'Malicious modification' }),
    });
    assert.strictEqual(bobMemPatch.status, 403, 'Cross-user memory update must return 403 Forbidden');
    console.log('✓ Bob modifying Alice memory returned HTTP 403 Forbidden.');

    // Bob tries to delete Alice's memory
    const bobMemDel = await fetch(`${BASE_URL}/ai/memories/${mem3.id}`, {
      method: 'DELETE',
      headers: bobHeaders,
    });
    assert.strictEqual(bobMemDel.status, 403, 'Cross-user memory delete must return 403 Forbidden');
    console.log('✓ Bob deleting Alice memory returned HTTP 403 Forbidden.');

    // Bob reads his own memories -> 0 memories, no leakage from Alice
    const bobMemList = await fetch(`${BASE_URL}/ai/memories`, { headers: bobHeaders });
    const bobMemData = await bobMemList.json();
    assert.strictEqual(bobMemData.count, 0, 'Bob memories must be empty; zero cross-user leakage');
    console.log('✓ Bob memory list is isolated: 0 memories found, zero cross-user leakage.');

    // ------------------------------------------------------------------------
    // TEST 9: Conversation Summarization & Token Bounding (Requirement 9)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 9: Long Conversation Summarization & Token Bounding ---');
    // Add turns 3, 4, 5 to conversation to trigger rolling summarizer
    for (let i = 3; i <= 5; i++) {
      const turnRes = await fetch(`${BASE_URL}/ai/ask`, {
        method: 'POST',
        headers: aliceHeaders,
        body: JSON.stringify({
          conversationId: aliceConvId,
          question: `Follow-up astrological inquiry #${i} regarding planetary alignments.`,
        }),
      });
      assert.strictEqual(turnRes.status, 200);
      await wait(100);
    }

    const convWithSummaryRes = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      headers: aliceHeaders,
    });
    const convWithSummary = await convWithSummaryRes.json();
    assert.strictEqual(convWithSummary.messages.length, 5, 'Should have 5 messages in total');
    assert.ok(convWithSummary.conversation.summary, 'Conversation must have generated rolling summary');
    assert.ok(convWithSummary.conversation.summary.length > 10, 'Summary must be non-empty');
    assert.ok(convWithSummary.conversation.summary.length <= 400, 'Summary must be strictly bounded');
    console.log(`✓ Rolling summary successfully generated: "${convWithSummary.conversation.summary}"`);

    // ------------------------------------------------------------------------
    // TEST 10: Right to be Forgotten — Memory Deletion (Requirements 7, 11)
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 10: Deleting Memory & Verifying Exclusion from Future Context ---');
    // Delete specific memory (preferred_language)
    const delMem1Res = await fetch(`${BASE_URL}/ai/memories/${mem1.id}`, {
      method: 'DELETE',
      headers: aliceHeaders,
    });
    assert.strictEqual(delMem1Res.status, 200);
    console.log(`✓ Memory ${mem1.id} deleted.`);

    // Confirm it is not in Alice's memories
    const verifyMemRes = await fetch(`${BASE_URL}/ai/memories`, { headers: aliceHeaders });
    const verifyMemJson = await verifyMemRes.json();
    assert.strictEqual(verifyMemJson.count, 2, 'Alice must now have only 2 memories');
    assert.ok(!verifyMemJson.memories.some((m) => m.id === mem1.id), 'Deleted memory must not appear in list');

    // Confirm it is not reused in subsequent queries
    const askAfterDelRes = await fetch(`${BASE_URL}/ai/ask`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        question: 'How do the upcoming lunar phases affect my peace of mind?',
      }),
    });
    const askAfterDelJson = await askAfterDelRes.json();
    const reusedAfterDel = askAfterDelJson.data.reusedMemories || [];
    assert.ok(!reusedAfterDel.some((m) => m.key === 'preferred_language'), 'Deleted memory must not be in prompt context');
    console.log('✓ Verified: Deleted memory is immediately excluded from subsequent AI contexts.');

    // Clear all remaining memories
    const clearAllRes = await fetch(`${BASE_URL}/ai/memories`, {
      method: 'DELETE',
      headers: aliceHeaders,
    });
    assert.strictEqual(clearAllRes.status, 200);
    const clearAllJson = await clearAllRes.json();
    assert.strictEqual(clearAllJson.deletedCount, 2);

    const emptyMemRes = await fetch(`${BASE_URL}/ai/memories`, { headers: aliceHeaders });
    const emptyMemJson = await emptyMemRes.json();
    assert.strictEqual(emptyMemJson.count, 0, 'Alice should now have 0 memories');
    console.log('✓ All memories cleared (Right to be Forgotten).');

    // ------------------------------------------------------------------------
    // TEST 11: Conversation Deletion
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 11: Conversation Deletion ---');
    const delConvRes = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      method: 'DELETE',
      headers: aliceHeaders,
    });
    assert.strictEqual(delConvRes.status, 200);

    const getDeletedConv = await fetch(`${BASE_URL}/ai/conversations/${aliceConvId}`, {
      headers: aliceHeaders,
    });
    assert.strictEqual(getDeletedConv.status, 404, 'Deleted conversation must return 404 Not Found');
    console.log(`✓ Conversation ${aliceConvId} deleted cleanly and verified 404.`);

    console.log('\n========================================================================');
    console.log('  ALL MILESTONE 6 SECURE LONG-TERM AI MEMORY TESTS PASSED SUCCESSFULLY!');
    console.log('========================================================================\n');
  } finally {
    stopServer();
  }
}

runMilestone6TestSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('TEST SUITE FAILED:', err);
    stopServer();
    process.exit(1);
  });
