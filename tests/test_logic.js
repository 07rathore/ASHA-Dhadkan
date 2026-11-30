/**
 * tests/test_logic.js
 * Unit tests for ASHA-Dhadkan parser, spoken numbers, dialect mapping, bounds, and risk engine.
 */
'use strict';

const assert = require('node:assert/strict');
const dict = require('../js/dictionary.js');
const parser = require('../js/parser.js');
const risk = require('../js/risk.js');

let passed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  });
}

test('Parses Kamla Devi Hinglish example accurately', () => {
  const res = parser.parseTranscript(
    'Kamla Devi, 58 saal, BP 160 by 100, chhati mein bharipan, saans phool rahi hai.',
    0.92
  );
  assert.equal(res.veryLowConfidence, false);
  assert.equal(res.record.name, 'Kamla Devi');
  assert.equal(res.record.age, 58);
  assert.equal(res.record.systolic, 160);
  assert.equal(res.record.diastolic, 100);
  assert.ok(res.record.symptoms.includes('chest_pain'));
  assert.ok(res.record.symptoms.includes('breathlessness'));
  assert.deepEqual(res.missingFields, []);
});

test('Parses spoken Hindi & English numbers ("ek sau saath", "one sixty", Devanagari digits)', () => {
  assert.equal(parser.normalizeSpokenNumbers('BP ek sau saath by sau'), 'bp 160 by 100');
  assert.equal(parser.normalizeSpokenNumbers('बीपी एक सौ साठ बटा सौ'), 'बीपी 160 बटा 100');
  assert.equal(parser.normalizeSpokenNumbers('BP one sixty over ninety five'), 'bp 160 over 95');
  assert.equal(parser.normalizeSpokenNumbers('उम्र ५८ साल'), 'उम्र 58 साल');

  const res = parser.parseTranscript('सुनीता देवी, अट्ठावन साल, बीपी एक सौ साठ बटा सौ, चक्कर');
  assert.equal(res.record.age, 58);
  assert.equal(res.record.systolic, 160);
  assert.equal(res.record.diastolic, 100);
  assert.ok(res.record.symptoms.includes('dizziness'));
});

test('Maps Bhojpuri/Maithili/Hinglish local words to symptoms', () => {
  const res = parser.parseTranscript('Geeta Devi 45 baras BP 130/84 kareja mein dard kapar dard pet se');
  assert.equal(res.record.age, 45);
  assert.ok(res.record.symptoms.includes('chest_pain'));
  assert.ok(res.record.symptoms.includes('headache'));
  assert.ok(res.record.symptoms.includes('pregnant'));
});

test('Parses relative follow-up dates in Hindi and Hinglish', () => {
  const today = new Date(2026, 10, 30);
  assert.equal(parser.parseRelativeVisitDate('कल', today).date, '2026-12-01');
  assert.equal(parser.parseRelativeVisitDate('parso', today).date, '2026-12-02');
  assert.equal(parser.parseRelativeVisitDate('3 din baad', today).date, '2026-12-03');
  assert.equal(parser.parseRelativeVisitDate('ek hafte baad', today).date, '2026-12-07');
  assert.equal(parser.parseRelativeVisitDate('अगले सोमवार', today).date, '2026-12-07');
  assert.equal(parser.parseRelativeVisitDate('agle somvar.', today).date, '2026-12-07');
  assert.equal(parser.parseRelativeVisitDate('अगले सोमवार', new Date(2026, 11, 7)).date, '2026-12-14');
  const parsed = parser.parseTranscript('Sunita Devi 34 saal BP 120/80 ek hafte baad.');
  assert.equal(parsed.record.nextVisitDate, parser.parseRelativeVisitDate('ek hafte baad').date);
});

test('Extracts pregnancy, newborn danger signs, and numeric blood sugar', () => {
  const pregnancy = parser.parseTranscript('रीता देवी 26 साल गर्भवती BP 146/94');
  assert.ok(pregnancy.record.symptoms.includes('pregnant'));

  const newborn = parser.parseTranscript('सीता देवी 30 साल नवजात को बुखार और दूध नहीं पी रहा');
  assert.ok(newborn.record.symptoms.includes('newborn'));
  assert.ok(newborn.record.symptoms.includes('fever'));
  assert.ok(newborn.record.symptoms.includes('not_feeding'));

  const sugar = parser.parseTranscript('Sita 32 saal BP 128/80 blood sugar one eighty mg/dl');
  assert.equal(sugar.record.bloodSugar, 180);
  assert.ok(sugar.record.symptoms.includes('sugar'));
  assert.match(parser.buildReadbackText({ bloodSugar: 180, symptoms: [] }), /180 mg\/dL/);
});

test('Rejects out-of-bounds BP and Age', () => {
  const badBP = parser.parseTranscript('Ramesh 50 saal BP 320 by 190');
  assert.equal(badBP.record.systolic, null);
  assert.equal(badBP.record.diastolic, null);
  assert.ok(badBP.invalidFields.includes('bp'));
  const q1 = parser.getMissingFieldPrompt(badBP.record, badBP.invalidFields);
  assert.equal(q1.prompt, 'BP दोबारा बोलिए।');

  const badAge = parser.parseTranscript('Ramesh 135 saal BP 130 by 80');
  assert.equal(badAge.record.age, null);
  assert.ok(badAge.invalidFields.includes('age'));
});

test('Handles empty or very low confidence speech', () => {
  const emptyRes = parser.parseTranscript('   ', 0.9);
  assert.equal(emptyRes.veryLowConfidence, true);

  const noisyRes = parser.parseTranscript('kamla...', 0.25);
  assert.equal(noisyRes.veryLowConfidence, true);

  const medRes = parser.parseTranscript('Kamla Devi 58 saal BP 150 by 95', 0.6);
  assert.equal(medRes.veryLowConfidence, false);
  assert.ok(medRes.lowConfidenceFields.includes('bp'));
});

test('Detects missing field and asks only for that field', () => {
  const missingAge = parser.parseTranscript('Meera Devi, BP 150 by 95, chakkar');
  assert.deepEqual(missingAge.missingFields, ['age']);
  const q = parser.getMissingFieldPrompt(missingAge.record, missingAge.invalidFields);
  assert.equal(q.field, 'age');
  assert.equal(q.prompt, 'उम्र कितनी है?');
});

test('Supports voice confirmation, rejection, and single-field correction', () => {
  assert.equal(parser.parseFollowupVoiceCommand('हाँ').type, 'confirm');
  assert.equal(parser.parseFollowupVoiceCommand('haan sahi hai').type, 'confirm');
  assert.equal(parser.parseFollowupVoiceCommand('nahi').type, 'reject');

  const patch = parser.parseFollowupVoiceCommand('BP 150 by 95');
  assert.equal(patch.type, 'patch');
  assert.equal(patch.patch.systolic, 150);
  assert.equal(patch.patch.diastolic, 95);

  const ansAge = parser.parseFollowupVoiceCommand('58', 'age');
  assert.equal(ansAge.type, 'patch');
  assert.equal(ansAge.patch.age, 58);
});

test('Rule-based risk evaluation and mandatory disclaimer', async () => {
  const highRes = await risk.assessPatientRisk({
    name: 'Kamla Devi',
    age: 58,
    systolic: 160,
    diastolic: 100,
    symptoms: ['chest_pain', 'breathlessness']
  });
  assert.equal(highRes.riskLevel, 'high');
  assert.equal(highRes.messageHi, 'खतरा ज़्यादा है। तुरंत PHC भेजें।');
  assert.equal(highRes.disclaimerHi, 'यह डॉक्टर की सलाह नहीं है। PHC में डॉक्टर से मिलें।');

  const medRes = await risk.assessPatientRisk({
    name: 'Ramu Yadav',
    age: 54,
    systolic: 146,
    diastolic: 92,
    symptoms: ['dizziness']
  });
  assert.equal(medRes.riskLevel, 'medium');
  assert.equal(medRes.messageHi, 'खतरा मध्यम है। 3 दिन में फिर जाँच करें।');

  const lowRes = await risk.assessPatientRisk({
    name: 'Sunita Devi',
    age: 34,
    systolic: 120,
    diastolic: 80,
    symptoms: ['headache']
  });
  assert.equal(lowRes.riskLevel, 'low');
  assert.equal(lowRes.messageHi, 'खतरा कम है। 7 दिन बाद दोबारा देखें।');
});

test('Pre-loaded sample patients contain 5 records across risk levels', () => {
  const samples = dict.createSamplePatients();
  assert.equal(samples.length, 5);
  assert.ok(samples.some((p) => p.riskLevel === 'high'));
  assert.ok(samples.some((p) => p.riskLevel === 'medium'));
  assert.ok(samples.some((p) => p.riskLevel === 'low'));
});

test('Handles "umr" as age keyword and keeps filler words out of the name', () => {
  const res = parser.parseTranscript('kamla devi umr 58 saal', 1);
  assert.equal(res.record.name, 'Kamla Devi');
  assert.equal(res.record.age, 58);
  assert.deepEqual(res.missingFields, ['bp']);
  const dev = parser.parseTranscript('कमला देवी 58 साल बीपी 160 बटा 100 सीने में दर्द', 1);
  assert.equal(dev.record.name, 'कमला देवी');
  assert.equal(dev.record.systolic, 160);
  assert.ok(dev.record.symptoms.includes('chest_pain'));
});

test('Chest pain alone is escalated to high; sample patients match the engine', async () => {
  const chest = await risk.assessPatientRisk({ age: 34, systolic: 120, diastolic: 80, symptoms: ['chest_pain'] });
  assert.equal(chest.riskLevel, 'high');
  for (const p of dict.createSamplePatients()) {
    const r = await risk.assessPatientRisk(p);
    assert.equal(r.riskLevel, p.riskLevel, p.name);
  }
});

test('Pregnancy hypertension, newborn danger signs, and other danger signs are high risk', () => {
  const pregnancySystolic = risk.evaluateRiskRuleBased({
    systolic: 140,
    diastolic: 85,
    symptoms: ['pregnant']
  });
  assert.equal(pregnancySystolic.riskLevel, 'high');

  const pregnancyDiastolic = risk.evaluateRiskRuleBased({
    systolic: 135,
    diastolic: 90,
    pregnancy: true,
    symptoms: []
  });
  assert.equal(pregnancyDiastolic.riskLevel, 'high');

  assert.equal(
    risk.evaluateRiskRuleBased({ newborn: true, symptoms: ['fever'] }).riskLevel,
    'high'
  );
  assert.equal(
    risk.evaluateRiskRuleBased({ symptoms: ['newborn', 'not_feeding'] }).riskLevel,
    'high'
  );
  assert.equal(risk.evaluateRiskRuleBased({ symptoms: ['bleeding'] }).riskLevel, 'high');
});

(async () => {
  for (const t of queue) await t();
  console.log(`\nAll ${passed} tests passed!`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
