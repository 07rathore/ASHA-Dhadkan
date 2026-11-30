'use strict';

const { initDb } = require('./db.js');
const riskEngine = require('./js/risk.js');

const ASHAS = [
  { ashaName: 'गीता देवी', village: 'तुरकौलिया, पूर्वी चंपारण' },
  { ashaName: 'पूनम कुमारी', village: 'पिपराकोठी, पूर्वी चंपारण' },
  { ashaName: 'रीना देवी', village: 'हरसिद्धि, पूर्वी चंपारण' }
];

const DEMO_PATIENTS = [
  ['कमला देवी', 58, 160, 100, ['chest_pain', 'breathlessness'], 0, -2, false],
  ['रामू यादव', 54, 146, 92, ['dizziness', 'headache'], 1, -1, false],
  ['सुनीता देवी', 34, 120, 80, ['headache'], 1, 5, false],
  ['भूषण महतो', 63, 174, 106, ['breathlessness', 'swelling'], 0, 1, false],
  ['फूलवती कुमारी', 29, 142, 92, ['pregnant', 'dizziness'], 2, 0, false],
  ['सीमा खातून', 24, 126, 82, ['pregnant'], 3, 7, false],
  ['नन्हा शिशु', 0, null, null, ['newborn', 'fever'], 0, -1, false],
  ['शांति देवी', 48, 132, 84, ['fever'], 2, 4, false],
  ['महेश पासवान', 49, 148, 91, ['dizziness'], 4, -2, false],
  ['सरोज देवी', 67, 158, 96, ['breathlessness'], 0, -7, false],
  ['अमित कुमार', 25, 118, 76, [], 5, 6, true],
  ['ललिता देवी', 52, 140, 88, ['headache'], 3, 2, false],
  ['जमुना देवी', 44, 128, 80, ['chest_pain'], 1, 0, false],
  ['मोहम्मद सलीम', 50, 130, 85, ['bleeding'], 2, -3, false],
  ['रीता कुमारी', 36, 118, 75, [], 6, 8, false],
  ['देवेंद्र महतो', 71, 165, 104, ['dizziness'], 1, -1, false],
  ['नूरजहाँ खातून', 31, 137, 87, ['swelling'], 4, 3, false],
  ['किरण देवी', 46, 135, 88, ['headache'], 2, 5, false],
  ['बबलू यादव', 58, 148, 95, ['sugar'], 1, 1, false],
  ['सरिता देवी', 61, 133, 87, ['headache', 'dizziness'], 5, -4, false],
  ['विकास कुमार', 39, 124, 81, [], 3, 7, false],
  ['मीना देवी', 42, 145, 90, ['blurred_vision'], 0, -1, false],
  ['अब्दुल रहमान', 56, 128, 84, ['weakness'], 8, 4, false],
  ['गुड़िया देवी', 28, 122, 78, ['nausea'], 2, 6, false],
  ['राजेश पासवान', 64, 152, 94, ['swelling', 'dizziness'], 9, -2, false]
];

function shiftDate(refDate, days) {
  const date = new Date(refDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function createBiharSeedRecords(refDate = new Date()) {
  return DEMO_PATIENTS.map((patient, index) => {
    const [name, age, systolic, diastolic, symptoms, daysAgo, visitOffset, followupDone] = patient;
    const pregnancy = symptoms.includes('pregnant');
    const newborn = symptoms.includes('newborn');
    const asha = ASHAS[index % ASHAS.length];
    const recordedAt = shiftDate(refDate, -daysAgo);
    recordedAt.setUTCHours(9 + (index % 8), 0, 0, 0);
    const nextVisitDate = shiftDate(refDate, visitOffset).toISOString().slice(0, 10);
    const risk = riskEngine.evaluateRiskRuleBased({
      age,
      systolic,
      diastolic,
      symptoms,
      pregnancy,
      newborn
    });

    return {
      id: `demo-${String(index + 1).padStart(3, '0')}`,
      name,
      age,
      systolic,
      diastolic,
      bloodSugar: symptoms.includes('sugar') ? 168 : null,
      symptoms,
      nextVisitDate,
      followupDone,
      ashaName: asha.ashaName,
      village: asha.village,
      recordedAt: recordedAt.toISOString(),
      riskLevel: risk.riskLevel,
      source: 'typed',
      pregnancy,
      newborn,
      rawTranscript: ''
    };
  });
}

if (require.main === module) {
  const store = initDb(process.env.DB_PATH || './data/asha-awaaz.db');
  if (store.countRecords() > 0) {
    console.log(`Seed skipped: database already contains ${store.countRecords()} records.`);
  } else {
    const records = createBiharSeedRecords();
    store.upsertRecords(records);
    console.log(`Seeded ${records.length} fictional Bihar demo records across ${ASHAS.length} ASHAs.`);
  }
  store.db.close();
}

module.exports = { createBiharSeedRecords };
