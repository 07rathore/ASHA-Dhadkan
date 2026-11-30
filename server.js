/**
 * server.js - Express server for ASHA Awaaz (आशा आवाज़).
 * Serves the static offline-first PWA AND the REST + SSE backend API.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { initDb } = require('./db.js');
const parser = require('./js/parser.js');
const riskEngine = require('./js/risk.js');

function loadDotEnvIfPresent() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
        process.env[key] = val;
      }
    }
  } catch (_err) {
    // ignore malformed .env
  }
}

loadDotEnvIfPresent();

function sanitizeString(val, maxLen = 100) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[<>{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function validateAndNormalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Record must be an object' };
  }

  const id = sanitizeString(String(raw.id || ''), 64);
  if (!id || id.length < 4) {
    return { error: 'Record id (UUID) is required' };
  }

  const name = sanitizeString(String(raw.name || ''), 100);
  if (!name) {
    return { error: `Record ${id}: patient name is required` };
  }

  let age = null;
  if (raw.age !== null && raw.age !== undefined && raw.age !== '') {
    const n = Number(raw.age);
    if (!Number.isInteger(n) || n < 0 || n > 110) {
      return { error: `Record ${id}: age must be an integer between 0 and 110` };
    }
    age = n;
  }

  let systolic = null;
  if (raw.systolic !== null && raw.systolic !== undefined && raw.systolic !== '') {
    const s = Number(raw.systolic);
    if (!Number.isInteger(s) || s < 60 || s > 260) {
      return { error: `Record ${id}: systolic BP must be between 60 and 260` };
    }
    systolic = s;
  }

  let diastolic = null;
  if (raw.diastolic !== null && raw.diastolic !== undefined && raw.diastolic !== '') {
    const d = Number(raw.diastolic);
    if (!Number.isInteger(d) || d < 40 || d > 140) {
      return { error: `Record ${id}: diastolic BP must be between 40 and 140` };
    }
    diastolic = d;
  }

  if (systolic !== null && diastolic !== null && systolic <= diastolic) {
    return { error: `Record ${id}: systolic BP must be greater than diastolic BP` };
  }

  let bloodSugar = null;
  if (raw.bloodSugar !== null && raw.bloodSugar !== undefined && raw.bloodSugar !== '') {
    const value = Number(raw.bloodSugar);
    if (!Number.isInteger(value) || value < 20 || value > 2000) {
      return { error: `Record ${id}: blood sugar must be an integer between 20 and 2000 mg/dL` };
    }
    bloodSugar = value;
  }

  const symptoms = Array.isArray(raw.symptoms)
    ? raw.symptoms
        .map((s) => sanitizeString(String(s || ''), 40))
        .filter(Boolean)
        .slice(0, 20)
    : [];

  let nextVisitDate = null;
  if (raw.nextVisitDate) {
    const dStr = sanitizeString(String(raw.nextVisitDate), 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      return { error: `Record ${id}: nextVisitDate must be YYYY-MM-DD` };
    }
    nextVisitDate = dStr;
  }

  const pregnancy = Boolean(raw.pregnancy) || symptoms.includes('pregnant');
  const newborn = Boolean(raw.newborn) || symptoms.includes('newborn');

  if (pregnancy && !symptoms.includes('pregnant')) symptoms.push('pregnant');
  if (newborn && !symptoms.includes('newborn')) symptoms.push('newborn');

  // Always compute riskLevel from deterministic rules when BP or symptoms are present
  const riskResult = riskEngine.evaluateRiskRuleBased({
    age,
    systolic,
    diastolic,
    bloodSugar,
    symptoms,
    pregnancy,
    newborn,
    nextVisitDate
  });

  const validLevels = ['low', 'medium', 'high'];
  const riskLevel = validLevels.includes(riskResult.riskLevel)
    ? riskResult.riskLevel
    : validLevels.includes(raw.riskLevel)
      ? raw.riskLevel
      : 'low';

  let recordedAt = new Date().toISOString();
  if (raw.recordedAt) {
    const parsedDate = new Date(raw.recordedAt);
    if (!Number.isNaN(parsedDate.getTime())) {
      recordedAt = parsedDate.toISOString();
    }
  }

  return {
    record: {
      id,
      name,
      age,
      systolic,
      diastolic,
      bloodSugar,
      symptoms,
      nextVisitDate: nextVisitDate || riskResult.followUpDate,
      followupDone: Boolean(raw.followupDone),
      ashaName: sanitizeString(String(raw.ashaName || ''), 80),
      village: sanitizeString(String(raw.village || ''), 80),
      recordedAt,
      riskLevel,
      source: raw.source === 'typed' ? 'typed' : 'voice',
      pregnancy,
      newborn,
      rawTranscript: sanitizeString(String(raw.rawTranscript || ''), 500)
    }
  };
}

function createRateLimiter({ windowMs = 60_000, max = 120 } = {}) {
  const hits = new Map();
  return function rateLimitMiddleware(req, res, next) {
    if (req.path === '/api/stream' || req.path === '/api/health') return next();
    const key = req.ip || req.socket?.remoteAddress || 'local';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }
    return next();
  };
}

async function parseWithClaudeOptional(transcript, ruleResult) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return { usedLlm: false, parsed: ruleResult };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  const systemPrompt = [
    'You extract structured rural Indian health-register fields from a short Hindi, Hinglish, Bhojpuri, or Maithili transcript.',
    'Return ONLY valid JSON with no markdown or commentary.',
    'Schema: {"name": string|null, "age": number|null, "systolic": number|null, "diastolic": number|null, "bloodSugar": number|null, "symptoms": string[], "nextVisitDays": number|null, "nextVisitDate": "YYYY-MM-DD"|null, "pregnancy": boolean, "newborn": boolean}.',
    'Allowed symptom IDs: chest_pain, breathlessness, dizziness, headache, blurred_vision, swelling, pregnant, newborn, sugar, bleeding, fever, not_feeding, seizure, unconscious.',
    'NEVER diagnose, NEVER name medicines, NEVER suggest doses, NEVER output risk levels.'
  ].join(' ');

  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey.trim(),
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 250,
        system: systemPrompt,
        messages: [{ role: 'user', content: transcript }]
      })
    });

    clearTimeout(timeoutId);
    if (!resp.ok) {
      return { usedLlm: false, parsed: ruleResult };
    }

    const data = await resp.json();
    const text = data?.content?.[0]?.text || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { usedLlm: false, parsed: ruleResult };
    }
    const llm = JSON.parse(jsonMatch[0]);

    // Merge: rule-based wins on BP and age numerics if both are present and valid
    const mergedRecord = Object.assign({}, ruleResult.record);
    if (!mergedRecord.name && typeof llm.name === 'string' && llm.name.trim()) {
      mergedRecord.name = sanitizeString(llm.name, 100);
    }
    if (mergedRecord.age === null && Number.isInteger(llm.age) && llm.age >= 0 && llm.age <= 110) {
      mergedRecord.age = llm.age;
    }
    if (
      mergedRecord.systolic === null &&
      Number.isInteger(llm.systolic) &&
      llm.systolic >= 60 &&
      llm.systolic <= 260
    ) {
      mergedRecord.systolic = llm.systolic;
    }
    if (
      mergedRecord.diastolic === null &&
      Number.isInteger(llm.diastolic) &&
      llm.diastolic >= 40 &&
      llm.diastolic <= 140
    ) {
      mergedRecord.diastolic = llm.diastolic;
    }
    if (
      mergedRecord.bloodSugar === null &&
      Number.isInteger(llm.bloodSugar) &&
      llm.bloodSugar >= 20 &&
      llm.bloodSugar <= 2000
    ) {
      mergedRecord.bloodSugar = llm.bloodSugar;
    }

    if (Array.isArray(llm.symptoms)) {
      const combined = new Set(mergedRecord.symptoms || []);
      for (const s of llm.symptoms) {
        if (typeof s === 'string' && s.trim()) combined.add(s.trim());
      }
      mergedRecord.symptoms = Array.from(combined);
    }
    if (llm.pregnancy && !mergedRecord.symptoms.includes('pregnant')) {
      mergedRecord.symptoms.push('pregnant');
    }
    if (llm.newborn && !mergedRecord.symptoms.includes('newborn')) {
      mergedRecord.symptoms.push('newborn');
    }
    mergedRecord.pregnancy = Boolean(llm.pregnancy) || mergedRecord.symptoms.includes('pregnant');
    mergedRecord.newborn = Boolean(llm.newborn) || mergedRecord.symptoms.includes('newborn');

    if (!mergedRecord.nextVisitDate) {
      if (typeof llm.nextVisitDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(llm.nextVisitDate)) {
        mergedRecord.nextVisitDate = llm.nextVisitDate;
      } else if (Number.isInteger(llm.nextVisitDays) && llm.nextVisitDays >= 0 && llm.nextVisitDays <= 365) {
        const d = new Date();
        d.setDate(d.getDate() + llm.nextVisitDays);
        mergedRecord.nextVisitDate = d.toISOString().slice(0, 10);
      }
    }

    const missingFields = [];
    if (!mergedRecord.name) missingFields.push('name');
    if (mergedRecord.age === null) missingFields.push('age');
    if (mergedRecord.systolic === null || mergedRecord.diastolic === null) missingFields.push('bp');

    return {
      usedLlm: true,
      parsed: Object.assign({}, ruleResult, {
        record: mergedRecord,
        missingFields
      })
    };
  } catch (_err) {
    clearTimeout(timeoutId);
    return { usedLlm: false, parsed: ruleResult };
  }
}

function createApp({ dbPath, seedIfEmpty = false } = {}) {
  const app = express();
  const store = initDb(dbPath || process.env.DB_PATH || './data/asha-awaaz.db');

  if (seedIfEmpty && store.countRecords() === 0) {
    try {
      const { createBiharSeedRecords } = require('./seed.js');
      const seeded = createBiharSeedRecords();
      store.upsertRecords(seeded);
      console.log(`Seeded ${seeded.length} demo records into SQLite.`);
    } catch (err) {
      console.warn('Auto-seed skipped:', err.message);
    }
  }

  const sseClients = new Set();

  function broadcastHighRisk(record) {
    const payload = `event: high_risk\ndata: ${JSON.stringify(record)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch (_err) {
        sseClients.delete(res);
      }
    }
  }

  function requirePhcPin(req, res, next) {
    const expectedPin = String(process.env.PHC_PIN || '1234');
    let streamPin = '';
    if (req.path === '/api/stream' && req.headers.cookie) {
      const cookie = req.headers.cookie.split(';').map((part) => part.trim())
        .find((part) => part.startsWith('asha_phc_stream_pin='));
      if (cookie) {
        try {
          streamPin = decodeURIComponent(cookie.slice('asha_phc_stream_pin='.length));
        } catch (_err) {
          streamPin = '';
        }
      }
    }
    const provided = String(req.headers['x-phc-pin'] || streamPin);
    if (provided !== expectedPin) {
      return res.status(401).json({ error: 'Unauthorized: invalid PHC PIN' });
    }
    return next();
  }

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', createRateLimiter({ windowMs: 60_000, max: 180 }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'asha-awaaz',
      timestamp: new Date().toISOString(),
      dbRecords: store.countRecords(),
      llmEnabled: Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim())
    });
  });

  // Verify PHC PIN
  app.post('/api/auth/verify', (req, res) => {
    const expectedPin = String(process.env.PHC_PIN || '1234');
    const pin = String(req.body?.pin || '');
    if (pin !== expectedPin) {
      return res.status(401).json({ ok: false, error: 'गलत PIN (Invalid PIN)' });
    }
    res.setHeader(
      'Set-Cookie',
      `asha_phc_stream_pin=${encodeURIComponent(pin)}; Path=/api/stream; HttpOnly; SameSite=Strict`
    );
    return res.json({ ok: true });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.setHeader(
      'Set-Cookie',
      'asha_phc_stream_pin=; Path=/api/stream; HttpOnly; SameSite=Strict; Max-Age=0'
    );
    return res.json({ ok: true });
  });

  // Optional LLM-assisted transcript parsing (always merges with rule-based parser)
  app.post('/api/parse', async (req, res) => {
    const transcript = sanitizeString(String(req.body?.transcript || ''), 600);
    const confidence = typeof req.body?.confidence === 'number' ? req.body.confidence : 0.9;
    if (!transcript) {
      return res.status(400).json({ error: 'transcript is required' });
    }

    const ruleResult = parser.parseTranscript(transcript, confidence);
    const merged = await parseWithClaudeOptional(transcript, ruleResult);
    return res.json(merged);
  });

  // Idempotent batch sync from ASHA PWA
  app.post('/api/sync', (req, res) => {
    const body = Array.isArray(req.body) ? req.body : req.body?.records;
    if (!Array.isArray(body)) {
      return res.status(400).json({ error: 'Expected an array of records or { records: [...] }' });
    }
    if (body.length > 200) {
      return res.status(400).json({ error: 'Maximum 200 records per sync batch' });
    }

    const normalized = [];
    for (const item of body) {
      const check = validateAndNormalizeRecord(item);
      if (check.error) {
        return res.status(400).json({ error: check.error });
      }
      normalized.push(check.record);
    }

    const { acceptedIds, newlyInsertedHighRisk } = store.upsertRecords(normalized);
    for (const hr of newlyInsertedHighRisk) {
      broadcastHighRisk(hr);
    }

    return res.json({
      ok: true,
      acceptedIds,
      syncedCount: acceptedIds.length
    });
  });

  // Protected PHC Dashboard endpoints
  app.get('/api/records', requirePhcPin, (req, res) => {
    const riskLevel = req.query.risk;
    const limit = req.query.limit;
    res.json({ records: store.getRecords({ riskLevel, limit }) });
  });

  app.get('/api/followups', requirePhcPin, (req, res) => {
    const due = req.query.due || 'all';
    if (!['today', 'overdue', 'upcoming', 'all'].includes(due)) {
      return res.status(400).json({ error: 'due must be today, overdue, upcoming, or all' });
    }
    return res.json({ followups: store.getFollowups(due) });
  });

  app.patch('/api/records/:id/followup', requirePhcPin, (req, res) => {
    const id = sanitizeString(req.params.id, 64);
    const done = Boolean(req.body?.followupDone);
    const updated = store.markFollowupDone(id, done);
    if (!updated) {
      return res.status(404).json({ error: 'Record not found' });
    }
    return res.json({ ok: true, id, followupDone: done });
  });

  app.get('/api/dashboard/summary', requirePhcPin, (req, res) => {
    const days = Number(req.query.days) || 7;
    res.json(store.getDashboardSummary(days));
  });

  // Server-Sent Events for live high-risk alerts on PHC Dashboard
  app.get('/api/stream', requirePhcPin, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch (_err) {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Block direct static access to server/db/test/env files
  const blockedPrefixes = ['/server.js', '/db.js', '/seed.js', '/package', '/data', '/tests', '/.env', '/.git'];
  app.use((req, res, next) => {
    if (blockedPrefixes.some((p) => req.path.startsWith(p))) {
      return res.status(404).send('Not found');
    }
    return next();
  });

  // Support /dashboard as an alias for /dashboard.html
  app.get('/dashboard', (_req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
  });

  app.use(express.static(path.join(__dirname), { index: 'index.html' }));

  // JSON error handler for API routes
  app.use('/api', (err, _req, res, _next) => {
    console.error('API Error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, store, broadcastHighRisk };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  const shouldSeed = process.env.SEED_DEMO !== 'false';
  const { app } = createApp({ seedIfEmpty: shouldSeed });
  app.listen(port, () => {
    console.log(`ASHA Awaaz server listening on http://localhost:${port}`);
  });
}

module.exports = { createApp, validateAndNormalizeRecord };
