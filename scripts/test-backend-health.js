/**
 * Comprehensive Backend Health & Integration Test Script
 * Runs with: node scripts/test-backend-health.js
 */
const { spawn } = require('child_process');
const path = require('path');

const API_DIR = path.join(__dirname, '../api');

async function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runHealthCheckSuite() {
  console.log('================================================================');
  console.log(' ASTROSAATHI: BACKEND HEALTH & STABILIZATION VERIFICATION');
  console.log('================================================================\n');

  console.log('Starting NestJS server from dist/main.js on port 3000...');
  const serverProcess = spawn('node', ['dist/main.js'], {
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
    }
  });

  let serverStarted = false;
  let serverLogs = '';

  serverProcess.stdout.on('data', (d) => {
    const str = d.toString();
    serverLogs += str;
    if (str.includes('AstroSaathi API is running') || str.includes('Nest application successfully started')) {
      serverStarted = true;
    }
  });

  serverProcess.stderr.on('data', (d) => {
    serverLogs += d.toString();
  });

  // Wait for server to bind
  let attempts = 0;
  while (!serverStarted && attempts < 80) {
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
    console.error('Failed to start server within timeout. Logs:\n', serverLogs);
    process.exit(1);
  }

  console.log('✓ NestJS backend started successfully.\n');

  const testCases = [
    {
      name: 'Root Health Endpoint (GET /health)',
      url: 'http://127.0.0.1:3000/health',
      headers: {},
      validate: (data) => data.status === 'ok' && data.database === 'connected'
    },
    {
      name: 'API Health Endpoint (GET /api/health)',
      url: 'http://127.0.0.1:3000/api/health',
      headers: {},
      validate: (data) => data.status === 'ok' && data.service === 'astrosaathi-api'
    },
    {
      name: 'Canonical Prefixed Health Endpoint (GET /api/v1/health)',
      url: 'http://127.0.0.1:3000/api/v1/health',
      headers: {},
      validate: (data) => data.status === 'ok' && data.database === 'connected' && data.astrologyProvider === 'LocalAstrologyProvider'
    },
    {
      name: 'Live Panchang Calculation (GET /api/v1/astrology/panchang)',
      url: 'http://127.0.0.1:3000/api/v1/astrology/panchang?lat=28.6139&lon=77.2090',
      headers: {},
      validate: (data) => data && data.data && data.data.tithi && data.data.nakshatra
    },
    {
      name: 'Canonical Birth-Chart Engine (GET /api/v1/astrology/birth-chart)',
      url: 'http://127.0.0.1:3000/api/v1/astrology/birth-chart?lat=28.6139&lon=77.2090&date=1995-10-15&time=14:30',
      headers: {},
      validate: (data) => data && data.lagna && data.planets && data.planets.length > 5
    },
    {
      name: '50-Book Registry Catalog (GET /api/v1/ai/books-registry)',
      url: 'http://127.0.0.1:3000/api/v1/ai/books-registry',
      headers: { 'Authorization': 'Bearer test-mock-jwt' },
      validate: (data) => data && data.totalBooks === 50 && data.totalChunks >= 15
    }
  ];

  let passed = 0;
  for (const tc of testCases) {
    try {
      const res = await fetch(tc.url, { headers: tc.headers });
      if (!res.ok) {
        console.error(`✗ ${tc.name} failed with HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();
      if (tc.validate(json)) {
        console.log(`✓ ${tc.name} — OK (${res.status})`);
        passed++;
      } else {
        console.error(`✗ ${tc.name} response validation failed:`, json);
      }
    } catch (err) {
      console.error(`✗ ${tc.name} encountered error:`, err.message);
    }
  }

  // Gracefully stop server
  serverProcess.kill('SIGTERM');
  console.log(`\nResults: ${passed}/${testCases.length} tests passed.`);

  console.log('\n================================================================');
  if (passed === testCases.length) {
    console.log(' ✓ ALL BACKEND HEALTH & STABILIZATION CHECKS PASSED');
  } else {
    console.log(' ⚠ SOME CHECKS FAILED');
  }
  console.log('================================================================\n');

  process.exit(passed === testCases.length ? 0 : 1);
}

runHealthCheckSuite().catch(console.error);
