/**
 * db.js - SQLite persistence layer for ASHA Awaaz using better-sqlite3.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

/**
 * Return today's date in YYYY-MM-DD (local time).
 */
function getTodayISO(refDate = new Date()) {
  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, '0');
  const d = String(refDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function initDb(dbPath) {
  const resolved = dbPath === ':memory:' ? ':memory:' : path.resolve(dbPath || './data/asha-awaaz.db');
  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }

  const db = new Database(resolved);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      age INTEGER,
      systolic INTEGER,
      diastolic INTEGER,
      bloodSugar INTEGER,
      symptoms TEXT NOT NULL DEFAULT '[]',
      nextVisitDate TEXT,
      followupDone INTEGER NOT NULL DEFAULT 0,
      ashaName TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      recordedAt TEXT NOT NULL,
      riskLevel TEXT NOT NULL DEFAULT 'low',
      source TEXT NOT NULL DEFAULT 'voice',
      pregnancy INTEGER NOT NULL DEFAULT 0,
      newborn INTEGER NOT NULL DEFAULT 0,
      rawTranscript TEXT DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_records_recordedAt ON records(recordedAt);
    CREATE INDEX IF NOT EXISTS idx_records_riskLevel ON records(riskLevel);
    CREATE INDEX IF NOT EXISTS idx_records_nextVisitDate ON records(nextVisitDate);
    CREATE INDEX IF NOT EXISTS idx_records_followupDone ON records(followupDone);
  `);

  const recordColumns = db.pragma('table_info(records)');
  if (!recordColumns.some((column) => column.name === 'bloodSugar')) {
    db.exec('ALTER TABLE records ADD COLUMN bloodSugar INTEGER');
  }

  function deserializeRow(row) {
    if (!row) return null;
    let symptoms = [];
    try {
      const parsed = JSON.parse(row.symptoms || '[]');
      if (Array.isArray(parsed)) symptoms = parsed;
    } catch (_err) {
      symptoms = [];
    }
    return {
      id: row.id,
      name: row.name,
      age: row.age,
      systolic: row.systolic,
      diastolic: row.diastolic,
      bloodSugar: row.bloodSugar ?? null,
      symptoms,
      nextVisitDate: row.nextVisitDate || null,
      followupDone: Boolean(row.followupDone),
      ashaName: row.ashaName || '',
      village: row.village || '',
      recordedAt: row.recordedAt,
      riskLevel: row.riskLevel || 'low',
      source: row.source || 'voice',
      pregnancy: Boolean(row.pregnancy),
      newborn: Boolean(row.newborn),
      rawTranscript: row.rawTranscript || '',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  const checkExistsStmt = db.prepare('SELECT id FROM records WHERE id = ?');
  const insertStmt = db.prepare(`
    INSERT INTO records (
      id, name, age, systolic, diastolic, bloodSugar, symptoms, nextVisitDate,
      followupDone, ashaName, village, recordedAt, riskLevel, source,
      pregnancy, newborn, rawTranscript, createdAt, updatedAt
    ) VALUES (
      @id, @name, @age, @systolic, @diastolic, @bloodSugar, @symptoms, @nextVisitDate,
      @followupDone, @ashaName, @village, @recordedAt, @riskLevel, @source,
      @pregnancy, @newborn, @rawTranscript, @createdAt, @updatedAt
    )
    ON CONFLICT(id) DO UPDATE SET
      followupDone = excluded.followupDone,
      nextVisitDate = COALESCE(excluded.nextVisitDate, records.nextVisitDate),
      updatedAt = excluded.updatedAt
  `);

  const upsertManyTx = db.transaction((records) => {
    const now = new Date().toISOString();
    const acceptedIds = [];
    const newlyInsertedHighRisk = [];

    for (const r of records) {
      const existed = Boolean(checkExistsStmt.get(r.id));
      const row = {
        id: r.id,
        name: r.name,
        age: r.age ?? null,
        systolic: r.systolic ?? null,
        diastolic: r.diastolic ?? null,
        bloodSugar: r.bloodSugar ?? null,
        symptoms: JSON.stringify(Array.isArray(r.symptoms) ? r.symptoms : []),
        nextVisitDate: r.nextVisitDate || null,
        followupDone: r.followupDone ? 1 : 0,
        ashaName: r.ashaName || '',
        village: r.village || '',
        recordedAt: r.recordedAt || now,
        riskLevel: r.riskLevel || 'low',
        source: r.source === 'typed' ? 'typed' : 'voice',
        pregnancy: r.pregnancy ? 1 : 0,
        newborn: r.newborn ? 1 : 0,
        rawTranscript: r.rawTranscript || '',
        createdAt: r.createdAt || now,
        updatedAt: now
      };
      insertStmt.run(row);
      acceptedIds.push(r.id);

      if (!existed && row.riskLevel === 'high') {
        newlyInsertedHighRisk.push(deserializeRow(row));
      }
    }

    return { acceptedIds, newlyInsertedHighRisk };
  });

  function upsertRecords(records) {
    return upsertManyTx(records);
  }

  function getRecords({ riskLevel, limit = 200 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), 1000);
    if (riskLevel && ['high', 'medium', 'low'].includes(riskLevel)) {
      return db
        .prepare('SELECT * FROM records WHERE riskLevel = ? ORDER BY recordedAt DESC LIMIT ?')
        .all(riskLevel, safeLimit)
        .map(deserializeRow);
    }
    return db
      .prepare('SELECT * FROM records ORDER BY recordedAt DESC LIMIT ?')
      .all(safeLimit)
      .map(deserializeRow);
  }

  function getFollowups(due = 'all', refDate = new Date()) {
    const today = getTodayISO(refDate);
    let sql = 'SELECT * FROM records WHERE followupDone = 0 AND nextVisitDate IS NOT NULL';
    const params = [];

    if (due === 'today') {
      sql += " AND nextVisitDate = ? ORDER BY riskLevel = 'high' DESC, recordedAt DESC";
      params.push(today);
    } else if (due === 'overdue') {
      sql += ' AND nextVisitDate < ? ORDER BY nextVisitDate ASC';
      params.push(today);
    } else if (due === 'upcoming') {
      sql += ' AND nextVisitDate > ? ORDER BY nextVisitDate ASC';
      params.push(today);
    } else {
      sql += ' ORDER BY nextVisitDate ASC';
    }

    return db.prepare(sql).all(...params).map(deserializeRow);
  }

  function markFollowupDone(id, done = true) {
    const now = new Date().toISOString();
    const info = db
      .prepare('UPDATE records SET followupDone = ?, updatedAt = ? WHERE id = ?')
      .run(done ? 1 : 0, now, id);
    return info.changes > 0;
  }

  function getDashboardSummary(days = 7, refDate = new Date()) {
    const numDays = Math.min(Math.max(Number(days) || 7, 1), 365);
    const cutoffDate = new Date(refDate.getTime() - numDays * 24 * 60 * 60 * 1000);
    const cutoffISO = cutoffDate.toISOString();
    const today = getTodayISO(refDate);

    const windowRows = db
      .prepare('SELECT * FROM records WHERE recordedAt >= ? AND recordedAt <= ? ORDER BY recordedAt DESC')
      .all(cutoffISO, refDate.toISOString())
      .map(deserializeRow);

    const totalAllTime = db.prepare('SELECT COUNT(*) AS cnt FROM records').get().cnt;

    const byRisk = { high: 0, medium: 0, low: 0 };
    const symptomCounts = new Map();
    const ashaMap = new Map();

    for (const r of windowRows) {
      if (r.riskLevel === 'high') byRisk.high += 1;
      else if (r.riskLevel === 'medium') byRisk.medium += 1;
      else byRisk.low += 1;

      for (const sym of r.symptoms) {
        symptomCounts.set(sym, (symptomCounts.get(sym) || 0) + 1);
      }

      const ashaKey = `${r.ashaName || 'अज्ञात आशा'}||${r.village || 'अज्ञात गाँव'}`;
      if (!ashaMap.has(ashaKey)) {
        ashaMap.set(ashaKey, {
          ashaName: r.ashaName || 'अज्ञात आशा',
          village: r.village || 'अज्ञात गाँव',
          total: 0,
          high: 0,
          medium: 0,
          low: 0
        });
      }
      const entry = ashaMap.get(ashaKey);
      entry.total += 1;
      if (r.riskLevel === 'high') entry.high += 1;
      else if (r.riskLevel === 'medium') entry.medium += 1;
      else entry.low += 1;
    }

    const highRiskList = db
      .prepare("SELECT * FROM records WHERE riskLevel = 'high' AND recordedAt <= ? ORDER BY recordedAt DESC LIMIT 25")
      .all(refDate.toISOString())
      .map(deserializeRow);

    const overdueFollowups = getFollowups('overdue', refDate);
    const todayFollowups = getFollowups('today', refDate);

    const topSymptoms = Array.from(symptomCounts.entries())
      .map(([symptom, count]) => ({ symptom, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const perAsha = Array.from(ashaMap.values()).sort((a, b) => b.total - a.total);

    return {
      days: numDays,
      today,
      totalVisited: windowRows.length,
      totalAllTime,
      byRisk,
      highRiskList,
      overdueFollowups,
      todayFollowupsCount: todayFollowups.length,
      topSymptoms,
      perAsha
    };
  }

  function countRecords() {
    return db.prepare('SELECT COUNT(*) AS cnt FROM records').get().cnt;
  }

  return {
    db,
    upsertRecords,
    getRecords,
    getFollowups,
    markFollowupDone,
    getDashboardSummary,
    countRecords,
    getTodayISO
  };
}

module.exports = { initDb, getTodayISO };
