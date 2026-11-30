/**
 * js/risk.js
 * Triage risk assessment for ASHA-Dhadkan.
 * Uses transparent rule-based scoring with a clearly marked placeholder
 * hook (`runCardioSenseAI`) for future CardioSense AI model integration.
 *
 * SAFETY RULE: This module is a triage and paperwork assistant only.
 * It must NEVER diagnose conditions, name medicines, or recommend doses.
 */
(function (root) {
  'use strict';

  const dict =
    typeof module !== 'undefined' && module.exports
      ? require('./dictionary.js')
      : root.AshaDictionary;

  const MANDATORY_DISCLAIMER = 'यह डॉक्टर की सलाह नहीं है। PHC में डॉक्टर से मिलें।';

  /**
   * -------------------------------------------------------------------------
   * CARDIOSENSE AI MODEL PLACEHOLDER
   * -------------------------------------------------------------------------
   * Replace the body of this function when the CardioSense AI endpoint or
   * on-device TFLite/WebGPU model is ready.
   *
   * Expected input:
   *   { name, age, systolic, diastolic, symptoms: string[], nextVisitDate }
   * Expected output:
   *   {
   *     source: 'cardiosense-ai' | 'rule-based-fallback',
   *     score: number,        // 0..100 or risk score
   *     riskLevel: 'low' | 'medium' | 'high'
   *   } | null (return null to fall back to rule-based scoring)
   */
  async function runCardioSenseAI(record) {
    // Placeholder: CardioSense AI model not yet connected in offline prototype.
    void record;
    return null;
  }

  /**
   * Rule-based cardiovascular triage score.
   * Factors include BP, age, symptoms, pregnancy, newborn danger signs, and danger signs.
   */
  function evaluateRiskRuleBased(record) {
    const sys = Number(record.systolic) || 0;
    const dia = Number(record.diastolic) || 0;
    const age = Number(record.age) || 0;
    const symptoms = Array.isArray(record.symptoms) ? record.symptoms : [];

    const hasHighBP = sys >= 140 || dia >= 90;
    const hasSevereBP = sys >= 160 || dia >= 100;
    const hasAgeOver50 = age > 50;
    const hasChestSymptom = symptoms.includes('chest_pain');
    const hasBreathlessness = symptoms.includes('breathlessness');
    const hasRedFlagSymptom = hasChestSymptom || hasBreathlessness;
    const pregnant = Boolean(record.pregnancy) || symptoms.includes('pregnant');
    const newborn = Boolean(record.newborn) || symptoms.includes('newborn');
    const pregnancyWithHighBP = pregnant && hasHighBP;
    const newbornWithDangerSign =
      newborn && (symptoms.includes('fever') || symptoms.includes('not_feeding'));
    const hasDangerSign = symptoms.some((s) => ['bleeding', 'seizure', 'unconscious'].includes(s));
    const hasOtherRiskSymptoms = symptoms.some((s) =>
      ['dizziness', 'blurred_vision', 'swelling', 'pregnant', 'sugar'].includes(s)
    );

    let score = 0;
    if (hasHighBP) score += 2;
    if (hasSevereBP) score += 2;
    if (hasAgeOver50) score += 1;
    if (hasChestSymptom) score += 2;
    if (hasBreathlessness) score += 2;
    if (hasOtherRiskSymptoms) score += 1;

    let riskLevel = 'low';
    if (
      hasSevereBP ||
      hasChestSymptom || // any chest pain/heaviness is escalated (conservative triage)
      (hasChestSymptom && hasBreathlessness) ||
      (hasRedFlagSymptom && (hasHighBP || hasAgeOver50)) ||
      pregnancyWithHighBP ||
      newbornWithDangerSign ||
      hasDangerSign ||
      score >= 5
    ) {
      riskLevel = 'high';
    } else if (hasHighBP || hasRedFlagSymptom || score >= 2) {
      riskLevel = 'medium';
    }

    return formatRiskResult(riskLevel, score, record, 'rule-based');
  }

  /**
   * Format standardized calm Hindi messages, colors, and follow-up interval.
   */
  function formatRiskResult(riskLevel, score, record, source) {
    const configs = {
      low: {
        level: 'low',
        icon: '🟢',
        badgeText: 'कम खतरा (Low)',
        headline: 'स्थिति सामान्य / कम खतरा',
        messageHi: 'खतरा कम है। 7 दिन बाद दोबारा देखें।',
        suggestedDays: 7
      },
      medium: {
        level: 'medium',
        icon: '🟡',
        badgeText: 'मध्यम खतरा (Medium)',
        headline: 'ध्यान रखें — मध्यम खतरा',
        messageHi: 'खतरा मध्यम है। 3 दिन में फिर जाँच करें।',
        suggestedDays: 3
      },
      high: {
        level: 'high',
        icon: '🔴',
        badgeText: 'ज़्यादा खतरा (High)',
        headline: 'तुरंत अस्पताल भेजें',
        messageHi: 'खतरा ज़्यादा है। तुरंत PHC भेजें।',
        suggestedDays: 1
      }
    };

    const cfg = configs[riskLevel] || configs.low;
    const followUpDate =
      record && record.nextVisitDate
        ? record.nextVisitDate
        : dict.offsetDateISO(cfg.suggestedDays);

    return {
      source,
      score,
      riskLevel: cfg.level,
      icon: cfg.icon,
      badgeText: cfg.badgeText,
      headline: cfg.headline,
      messageHi: cfg.messageHi,
      disclaimerHi: MANDATORY_DISCLAIMER,
      spokenFullHi: `${cfg.messageHi} ${MANDATORY_DISCLAIMER}`,
      followUpDate
    };
  }

  /**
   * Unified triage runner: tries CardioSense AI placeholder first,
   * then falls back seamlessly to rule-based scoring.
   */
  async function assessPatientRisk(record) {
    try {
      const aiResult = await runCardioSenseAI(record);
      if (aiResult && aiResult.riskLevel) {
        return formatRiskResult(aiResult.riskLevel, aiResult.score || 0, record, 'cardiosense-ai');
      }
    } catch (_err) {
      // Safe fallback to rule-based triage if AI model fails or is offline
    }
    return evaluateRiskRuleBased(record);
  }

  const api = {
    MANDATORY_DISCLAIMER,
    runCardioSenseAI,
    evaluateRiskRuleBased,
    assessPatientRisk
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.AshaRisk = api;
})(typeof window !== 'undefined' ? window : globalThis);
