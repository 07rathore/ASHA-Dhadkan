'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { initDb } = require('../db.js');
const { createBiharSeedRecords } = require('../seed.js');

async function test(name, fn) {
  await fn();
  console.log(`PASS: ${name}`);
}

function makeRecord(overrides) {
  return Object.assign({
    id: 'summary-test-' + Math.random().toString(16).slice(2),
    name: 'Fictional Patient',
    age: 35,
    systolic: 120,
    diastolic: 80,
    symptoms: [],
    nextVisitDate: null,
    followupDone: false,
    ashaName: 'ASHA A',
    village: 'Village A',
    recordedAt: '2026-03-14T12:00:00.000Z',
    riskLevel: 'low',
    source: 'typed',
    pregnancy: false,
    newborn: false,
    rawTranscript: ''
  }, overrides);
}

async function testSummaryCalculations() {
  const store = initDb(':memory:');
  try {
    store.upsertRecords([
      makeRecord({
        id: 'summary-high',
        riskLevel: 'high',
        symptoms: ['chest_pain'],
        nextVisitDate: '2026-03-14'
      }),
      makeRecord({
        id: 'summary-medium',
        riskLevel: 'medium',
        symptoms: ['headache', 'dizziness'],
        nextVisitDate: '2026-03-14'
      }),
      makeRecord({
        id: 'summary-low',
        riskLevel: 'low',
        symptoms: ['headache'],
        ashaName: 'ASHA B',
        village: 'Village B',
        recordedAt: '2026-03-15T08:00:00.000Z',
        nextVisitDate: '2026-03-15'
      }),
      makeRecord({
        id: 'summary-old',
        riskLevel: 'low',
        recordedAt: '2026-03-01T12:00:00.000Z'
      }),
      makeRecord({
        id: 'summary-future',
        riskLevel: 'high',
        recordedAt: '2026-03-16T12:00:00.000Z'
      })
    ]);

    const summary = store.getDashboardSummary(7, new Date('2026-03-15T12:00:00.000Z'));
    assert.equal(summary.totalVisited, 3);
    assert.equal(summary.totalAllTime, 5);
    assert.deepEqual(summary.byRisk, { high: 1, medium: 1, low: 1 });
    assert.equal(summary.highRiskList.length, 1);
    assert.equal(summary.overdueFollowups.length, 2);
    assert.equal(summary.todayFollowupsCount, 1);
    assert.equal(summary.topSymptoms.find((item) => item.symptom === 'headache').count, 2);
    assert.equal(summary.perAsha.find((item) => item.ashaName === 'ASHA A').total, 2);
    assert.equal(summary.perAsha.length, 2);
  } finally {
    store.db.close();
  }
}

async function testDemoSeedShape() {
  const records = createBiharSeedRecords(new Date('2026-03-15T12:00:00.000Z'));
  assert.equal(records.length, 25);
  assert.equal(new Set(records.map((record) => record.ashaName)).size, 3);
  assert.equal(records.filter((record) => record.pregnancy).length, 2);
  assert.equal(records.filter((record) => record.newborn).length, 1);
  assert.ok(records.some((record) => record.riskLevel === 'high'));
  assert.ok(records.some((record) => record.riskLevel === 'medium'));
  assert.ok(records.some((record) => record.riskLevel === 'low'));
  assert.ok(records.some((record) => record.nextVisitDate < '2026-03-15' && !record.followupDone));
}

async function testDatabasePersistence() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asha-awaaz-db-test-'));
  const dbPath = path.join(tempDir, 'persistence.db');
  let store;
  try {
    store = initDb(dbPath);
    store.upsertRecords([makeRecord({
      id: 'persistent-patient',
      bloodSugar: 180,
      symptoms: ['sugar']
    })]);
    store.db.close();
    store = null;

    store = initDb(dbPath);
    assert.equal(store.countRecords(), 1);
    assert.equal(store.getRecords()[0].bloodSugar, 180);
    store.db.close();
    store = null;
  } finally {
    if (store) store.db.close();
    for (const suffix of ['', '-shm', '-wal']) {
      const file = `${dbPath}${suffix}`;
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(tempDir);
  }
}

async function testSyncIdempotencyAndLiveDashboardAuth() {
  const previousPin = process.env.PHC_PIN;
  process.env.PHC_PIN = '2468';
  const { createApp } = require('../server.js');
  const { app, store } = createApp({ dbPath: ':memory:' });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const streamAbort = new AbortController();
  let streamReader;

  try {
    const unauthorized = await fetch(`${baseUrl}/api/dashboard/summary`);
    assert.equal(unauthorized.status, 401);
    const urlPinRejected = await fetch(`${baseUrl}/api/stream?pin=2468`);
    assert.equal(urlPinRejected.status, 401);

    const wrongPin = await fetch(`${baseUrl}/api/auth/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '0000' })
    });
    assert.equal(wrongPin.status, 401);

    const auth = await fetch(`${baseUrl}/api/auth/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '2468' })
    });
    assert.equal(auth.status, 200);
    const cookie = auth.headers.get('set-cookie').split(';')[0];

    const streamResponse = await fetch(`${baseUrl}/api/stream`, {
      headers: { cookie },
      signal: streamAbort.signal
    });
    assert.equal(streamResponse.status, 200);
    streamReader = streamResponse.body.getReader();
    const decoder = new TextDecoder();
    let streamText = '';
    const connected = await streamReader.read();
    streamText += decoder.decode(connected.value, { stream: true });
    assert.match(streamText, /event: connected/);

    const newPatient = {
      id: 'api-high-risk-001',
      name: 'Fictional Pregnant Patient',
      age: 28,
      systolic: 145,
      diastolic: 90,
      bloodSugar: 180,
      symptoms: ['pregnant'],
      pregnancy: true,
      ashaName: 'ASHA A',
      village: 'Village A',
      recordedAt: new Date().toISOString(),
      source: 'typed',
      riskLevel: 'low'
    };

    const syncOnce = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ records: [newPatient] })
    });
    assert.equal(syncOnce.status, 200);
    assert.equal((await syncOnce.json()).syncedCount, 1);

    const eventDeadline = Date.now() + 3000;
    while (!streamText.includes('event: high_risk') && Date.now() < eventDeadline) {
      const next = await Promise.race([
        streamReader.read(),
        new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 250))
      ]);
      if (next.timeout) continue;
      streamText += decoder.decode(next.value, { stream: true });
    }
    assert.match(streamText, /event: high_risk/);
    assert.match(streamText, /Fictional Pregnant Patient/);

    const syncAgain = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ records: [newPatient] })
    });
    assert.equal(syncAgain.status, 200);
    assert.equal(store.countRecords(), 1);
    assert.equal(store.getRecords()[0].riskLevel, 'high');
    assert.equal(store.getRecords()[0].bloodSugar, 180);

    const dashboard = await fetch(`${baseUrl}/api/dashboard/summary`, {
      headers: { 'x-phc-pin': '2468' }
    });
    assert.equal(dashboard.status, 200);
    assert.equal((await dashboard.json()).byRisk.high, 1);
  } finally {
    streamAbort.abort();
    if (streamReader) await streamReader.cancel().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
    store.db.close();
    if (previousPin === undefined) delete process.env.PHC_PIN;
    else process.env.PHC_PIN = previousPin;
  }
}

(async () => {
  await test('Dashboard summary calculations use weekly window and follow-up dates', testSummaryCalculations);
  await test('Demo dataset has 25 fictional records across three ASHAs', testDemoSeedShape);
  await test('SQLite records and blood sugar survive closing and reopening the database', testDatabasePersistence);
  await test('PHC API protects data and syncs records idempotently with SSE alerts', testSyncIdempotencyAndLiveDashboardAuth);
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
