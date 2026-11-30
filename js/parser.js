/**
 * js/parser.js
 * Speech & text parser for Hindi, Bhojpuri, Maithili, and Hinglish health records.
 * Handles spoken numbers (Hindi + English), BP/age sanity bounds, local symptom mapping,
 * low-confidence flagging, single-field voice corrections, and read-back generation.
 */
(function (root) {
  'use strict';

  const dict =
    typeof module !== 'undefined' && module.exports
      ? require('./dictionary.js')
      : root.AshaDictionary;

  const BP_MIN_SYS = 60;
  const BP_MAX_SYS = 260;
  const BP_MIN_DIA = 40;
  const BP_MAX_DIA = 140;
  const AGE_MIN = 1;
  const AGE_MAX = 110;

  // Words that must never end up inside a patient name
  const NAME_STOPWORDS = new Set([
    'नाम', 'naam', 'name', 'मरीज़', 'मरीज', 'mareez', 'patient',
    'की', 'का', 'के', 'को', 'में', 'मे', 'से', 'है', 'हैं', 'रही', 'रहा', 'रहे', 'आ', 'हो', 'और',
    'aur', 'and', 'hai', 'hain', 'mein', 'me', 'ko', 'ki', 'ka', 'ke', 'se', 'ho', 'aa',
    'rahi', 'raha', 'rahe', 'rhi', 'rha', 'thoda', 'thodi', 'थोड़ा', 'थोड़ी', 'बहुत', 'bahut', 'lag', 'लग',
    'साल', 'saal', 'sal', 'baras', 'बरस', 'varsh', 'वर्ष', 'year', 'years', 'yrs', 'yr',
    'उम्र', 'उमर', 'umr', 'umar', 'umra', 'age',
    'bp', 'बीपी', 'वीपी', 'pressure', 'by', 'बटा', 'over'
  ]);

  /**
   * Replace Devanagari digits (०-९) with ASCII digits (0-9).
   */
  function toAsciiDigits(text) {
    return String(text || '').replace(/[०-९]/g, (ch) => dict.DEVANAGARI_DIGITS[ch] || ch);
  }

  /**
   * Convert spoken Hindi & English number sequences into numeric strings.
   * Examples:
   *  - "एक सौ साठ" -> "160"
   *  - "ek sau pachaas" -> "150"
   *  - "one sixty" -> "160"
   *  - "one hundred ninety five" -> "195"
   *  - "अट्ठावन" -> "58"
   */
  function normalizeSpokenNumbers(rawText) {
    const ascii = toAsciiDigits(rawText).toLowerCase();
    // Tokenize keeping separators so punctuation/spaces are preserved cleanly
    const parts = ascii.split(/([\s,;।.?!:/\-]+)/);

    // Extract word indices for multi-word number parsing
    const wordPositions = [];
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] && !/^[\s,;।.?!:/\-]+$/.test(parts[i])) {
        wordPositions.push(i);
      }
    }

    const out = parts.slice();
    const consumed = new Set();

    function getWord(posIdx) {
      if (posIdx < 0 || posIdx >= wordPositions.length) return null;
      const partIdx = wordPositions[posIdx];
      if (consumed.has(partIdx)) return null;
      return out[partIdx];
    }

    function isSau(w) {
      return w === 'सौ' || w === 'sau' || w === 'hundred';
    }

    for (let wIdx = 0; wIdx < wordPositions.length; wIdx++) {
      const pIdx = wordPositions[wIdx];
      if (consumed.has(pIdx)) continue;

      const w1 = out[pIdx];
      const w2 = getWord(wIdx + 1);
      const w3 = getWord(wIdx + 2);
      const w4 = getWord(wIdx + 3);

      // Pattern 1: Hindi/English "<1|2> sau [and] <0..99>" e.g., "ek sau saath", "एक सौ साठ", "one hundred sixty"
      const hMultiplier =
        w1 === 'एक' || w1 === 'ek' || w1 === 'one'
          ? 1
          : w1 === 'दो' || w1 === 'do' || w1 === 'two'
            ? 2
            : null;

      if (hMultiplier !== null && isSau(w2)) {
        let total = hMultiplier * 100;
        let advance = 2;

        // Optional "and"
        let nextOffset = 2;
        if (getWord(wIdx + nextOffset) === 'and') {
          nextOffset += 1;
        }
        const rem1 = getWord(wIdx + nextOffset);
        const rem2 = getWord(wIdx + nextOffset + 1);

        if (rem1 && Object.hasOwn(dict.HINDI_NUMBER_WORDS, rem1)) {
          total += dict.HINDI_NUMBER_WORDS[rem1];
          advance = nextOffset + 1;
        } else if (rem1 && Object.hasOwn(dict.ENGLISH_TENS, rem1)) {
          total += dict.ENGLISH_TENS[rem1];
          advance = nextOffset + 1;
          if (rem2 && Object.hasOwn(dict.ENGLISH_SMALL, rem2) && dict.ENGLISH_SMALL[rem2] < 10) {
            total += dict.ENGLISH_SMALL[rem2];
            advance = nextOffset + 2;
          }
        } else if (rem1 && Object.hasOwn(dict.ENGLISH_SMALL, rem1)) {
          total += dict.ENGLISH_SMALL[rem1];
          advance = nextOffset + 1;
        }

        out[pIdx] = String(total);
        for (let k = 1; k < advance; k++) {
          const dropIdx = wordPositions[wIdx + k];
          out[dropIdx] = '';
          consumed.add(dropIdx);
        }
        continue;
      }

      // Pattern 2: English shorthand "one sixty" / "one forty" / "two twenty" -> 160, 140, 220
      if ((w1 === 'one' || w1 === 'two') && w2) {
        const hundreds = w1 === 'one' ? 100 : 200;
        if (Object.hasOwn(dict.ENGLISH_TENS, w2)) {
          let total = hundreds + dict.ENGLISH_TENS[w2];
          let advance = 2;
          if (w3 && Object.hasOwn(dict.ENGLISH_SMALL, w3) && dict.ENGLISH_SMALL[w3] < 10) {
            total += dict.ENGLISH_SMALL[w3];
            advance = 3;
          }
          out[pIdx] = String(total);
          for (let k = 1; k < advance; k++) {
            const dropIdx = wordPositions[wIdx + k];
            out[dropIdx] = '';
            consumed.add(dropIdx);
          }
          continue;
        }
        // "one twenty five" already handled; handle "one ten" .. "one nineteen"
        if (Object.hasOwn(dict.ENGLISH_SMALL, w2) && dict.ENGLISH_SMALL[w2] >= 10) {
          out[pIdx] = String(hundreds + dict.ENGLISH_SMALL[w2]);
          const dropIdx = wordPositions[wIdx + 1];
          out[dropIdx] = '';
          consumed.add(dropIdx);
          continue;
        }
      }

      // Pattern 3: Standalone "सौ" / "sau" -> 100 (common for diastolic: "160 bata sau")
      if (isSau(w1)) {
        out[pIdx] = '100';
        continue;
      }

      // Pattern 4: English tens + ones ("ninety five" -> "95")
      if (Object.hasOwn(dict.ENGLISH_TENS, w1)) {
        let total = dict.ENGLISH_TENS[w1];
        if (w2 && Object.hasOwn(dict.ENGLISH_SMALL, w2) && dict.ENGLISH_SMALL[w2] < 10) {
          total += dict.ENGLISH_SMALL[w2];
          const dropIdx = wordPositions[wIdx + 1];
          out[dropIdx] = '';
          consumed.add(dropIdx);
        }
        out[pIdx] = String(total);
        continue;
      }

      // Pattern 5: Hindi number words 0-99
      if (Object.hasOwn(dict.HINDI_NUMBER_WORDS, w1)) {
        out[pIdx] = String(dict.HINDI_NUMBER_WORDS[w1]);
        continue;
      }

      // Pattern 6: English 0-19 (avoid converting "one" alone unless near numeric context? Keep safe: convert 2..19, and "one" -> "1" if followed by din/day)
      if (Object.hasOwn(dict.ENGLISH_SMALL, w1)) {
        if (w1 !== 'one' || w2 === 'day' || w2 === 'days') {
          out[pIdx] = String(dict.ENGLISH_SMALL[w1]);
        }
      }

      // Unused w4 reserved for future 4-word numbers
      void w4;
    }

    return out.join('').replace(/\s+/g, ' ').trim();
  }

  /**
   * Validate BP values against ASHA-Dhadkan clinical input bounds.
   */
  function isValidBP(sys, dia) {
    return (
      Number.isInteger(sys) &&
      Number.isInteger(dia) &&
      sys >= BP_MIN_SYS &&
      sys <= BP_MAX_SYS &&
      dia >= BP_MIN_DIA &&
      dia <= BP_MAX_DIA &&
      sys > dia
    );
  }

  /**
   * Validate Age against 1..110 bounds.
   */
  function isValidAge(age) {
    return Number.isInteger(age) && age >= AGE_MIN && age <= AGE_MAX;
  }

  /**
   * Extract symptoms from normalized lowercase text using the local dialect dictionary.
   */
  function extractSymptoms(normalizedText) {
    const found = [];
    const matchedPhrases = [];

    for (const item of dict.SYMPTOM_DICTIONARY) {
      // Check longer patterns first for cleaner removal
      const sortedPatterns = item.patterns.slice().sort((a, b) => b.length - a.length);
      for (const pat of sortedPatterns) {
        if (normalizedText.includes(pat)) {
          if (!found.includes(item.id)) {
            found.push(item.id);
          }
          matchedPhrases.push(pat);
        }
      }
    }

    return { symptoms: found, matchedPhrases };
  }

  function parseRelativeVisitDate(text, referenceDate = new Date()) {
    const normalizedText = normalizeSpokenNumbers(text);
    const rules = [
      { pattern: /(?:^|[\s,;।.!?])(?:कल|kal)(?=$|[\s,;।.!?])/i, days: 1 },
      { pattern: /(?:^|[\s,;।.!?])(?:परसों|परसो|parso)(?=$|[\s,;।.!?])/i, days: 2 },
      {
        pattern: /(?:^|[\s,;।.!?])(\d{1,2})\s*(?:दिन|दिनों|din|dino|days?)\s*(?:बाद|baad|later)?(?=$|[\s,;।.!?])/i,
        daysMatch: true
      },
      {
        pattern: /(?:^|[\s,;।.!?])(\d{1,2})\s*(?:हफ्ते?|हफ़्ते?|सप्ताह|hafte?|hafta|saptaah|saptah|weeks?)\s*(?:बाद|baad|later)?(?=$|[\s,;।.!?])/i,
        weeksMatch: true
      },
      {
        pattern: /(?:^|[\s,;।.!?])(?:अगले|अगला|agle|agla|next)\s+(सोमवार|सोमबार|मंगलवार|मंगलबार|बुधवार|बुध|गुरुवार|गुरूवार|बृहस्पतिवार|शुक्रवार|शनिवार|शनिचर|रविवार|इतवार|somv(?:aar|ar)|sombar|mangalv(?:aar|ar)|mangalbar|budhv(?:aar|ar)|budhvar|guruv(?:aar|ar)|guruvar|brihaspativ(?:aar|ar)|shukrav(?:aar|ar)|shaniv(?:aar|ar)|shanivar|raviv(?:aar|ar)|ravivar|itvaar|itvar)(?=$|[\s,;।.!?])/i,
        weekdayMatch: true
      }
    ];

    const weekdayIndexes = {
      'सोमवार': 1, 'सोमबार': 1, 'somvaar': 1, 'somvar': 1, 'sombar': 1,
      'मंगलवार': 2, 'मंगलबार': 2, 'mangalvaar': 2, 'mangalvar': 2, 'mangalbar': 2,
      'बुधवार': 3, 'बुध': 3, 'budhvaar': 3, 'budhvar': 3,
      'गुरुवार': 4, 'गुरूवार': 4, 'बृहस्पतिवार': 4, 'guruvaar': 4, 'guruvar': 4, 'brihaspativaar': 4, 'brihaspativar': 4,
      'शुक्रवार': 5, 'shukravaar': 5, 'shukravar': 5,
      'शनिवार': 6, 'शनिचर': 6, 'shanivaar': 6, 'shanivar': 6,
      'रविवार': 0, 'इतवार': 0, 'ravivaar': 0, 'ravivar': 0, 'itvaar': 0, 'itvar': 0
    };

    for (const rule of rules) {
      const match = normalizedText.match(rule.pattern);
      if (!match) continue;

      let days = rule.days || 0;
      if (rule.daysMatch) days = Number(match[1]);
      if (rule.weeksMatch) days = Number(match[1]) * 7;
      if (rule.weekdayMatch) {
        const target = weekdayIndexes[match[1].toLowerCase()];
        days = (target - referenceDate.getDay() + 7) % 7 || 7;
      }
      if (!Number.isInteger(days) || days < 1 || days > 365) continue;

      const date = new Date(referenceDate);
      date.setDate(date.getDate() + days);
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      return { date: iso, matchedText: match[0] };
    }

    return null;
  }

  /**
   * Title-case Latin words while leaving Devanagari intact.
   */
  function formatPatientName(rawName) {
    const cleaned = rawName
      .replace(/^[,.\s\-:]+|[,.\s\-:]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '';

    return cleaned
      .split(' ')
      .map((word) => {
        if (/^[a-z]/i.test(word)) {
          return word.charAt(0).toUpperCase() + word.slice(1);
        }
        return word;
      })
      .join(' ');
  }

  /**
   * Parse a full voice/text transcript into structured ASHA patient fields.
   * @param {string} rawTranscript
   * @param {number} [speechConfidence] Browser SpeechRecognition confidence (0..1), 0 if unavailable
   */
  function parseTranscript(rawTranscript, speechConfidence) {
    const trimmed = String(rawTranscript || '').trim();
    if (!trimmed) {
      return {
        empty: true,
        veryLowConfidence: true,
        rawTranscript: '',
        record: null,
        missingFields: ['name', 'age', 'bp'],
        invalidFields: [],
        lowConfidenceFields: []
      };
    }

    // Browser speech API often returns 0 when confidence isn't reported; only reject if explicitly > 0 and < 0.45
    const hasConfidence = typeof speechConfidence === 'number' && speechConfidence > 0;
    if (hasConfidence && speechConfidence < 0.45) {
      return {
        empty: false,
        veryLowConfidence: true,
        rawTranscript: trimmed,
        record: null,
        missingFields: [],
        invalidFields: [],
        lowConfidenceFields: []
      };
    }

    const mediumConfidence = hasConfidence && speechConfidence < 0.72;
    const normalized = normalizeSpokenNumbers(trimmed);
    let workingForName = normalized;

    // 1. Extract BP
    let systolic = null;
    let diastolic = null;
    let bpInvalid = false;

    const bpWithPrefix = normalized.match(
      /(?:bp|बीपी|वीपी|b\.p\.|pressure|रक्तचाप)\s*(?:है|is|:)?\s*(\d{1,3})\s*(?:by|बटा|बटे|upon|over|\/|aur|और|से|to|-|\s)\s*(\d{1,3})/i
    );
    const bpWithoutPrefix = normalized.match(
      /(\d{2,3})\s*(?:by|बटा|बटे|upon|over|\/)\s*(\d{2,3})/i
    );
    const bpMatch = bpWithPrefix || bpWithoutPrefix;

    if (bpMatch) {
      const sysVal = parseInt(bpMatch[1], 10);
      const diaVal = parseInt(bpMatch[2], 10);
      workingForName = workingForName.replace(bpMatch[0], ' ');
      if (isValidBP(sysVal, diaVal)) {
        systolic = sysVal;
        diastolic = diaVal;
      } else {
        bpInvalid = true;
      }
    }

    // 2. Extract Age
    let age = null;
    let ageInvalid = false;
    const ageAfterMatch = workingForName.match(
      /(\d{1,3})\s*(?:साल|saal|sal|वर्ष|varsh|baras|बरस|years?|yrs?)\b/i
    );
    const ageAfterUnicode = workingForName.match(
      /(\d{1,3})\s*(?:साल|वर्ष|बरस|की|का)/
    );
    const ageBeforeMatch = workingForName.match(
      /(?:उम्र|उमर|umar|umra|umr|age)\s*(?:है|hai|is|:)?\s*(\d{1,3})/i
    );
    const ageMatch = ageAfterMatch || ageAfterUnicode || ageBeforeMatch;

    if (ageMatch) {
      const ageVal = parseInt(ageMatch[1], 10);
      workingForName = workingForName.replace(ageMatch[0], ' ');
      if (isValidAge(ageVal)) {
        age = ageVal;
      } else {
        ageInvalid = true;
      }
    }

    // 3. Extract an optional relative next-visit date from Hindi/Hinglish speech.
    let nextVisitDate = '';
    const relativeDate = parseRelativeVisitDate(workingForName);
    if (relativeDate) {
      nextVisitDate = relativeDate.date;
      workingForName = workingForName.replace(relativeDate.matchedText, ' ');
    }

    // 4. Extract a numeric blood sugar value when one is explicitly spoken.
    let bloodSugar = null;
    const sugarMatch = workingForName.match(
      /(?:blood\s*)?sugar|शुगर|मधुमेह|खून\s*(?:की|का)?\s*शक्कर|रक्त\s*शर्करा/i
    );
    if (sugarMatch) {
      const valueMatch = workingForName.slice(sugarMatch.index + sugarMatch[0].length)
        .match(/^\s*(?:है|is|:)?\s*(\d{2,4})\s*(?:mg\s*\/?\s*dl|मि\.?\s*ग्रा\.?)?/i);
      if (valueMatch) {
        const value = Number(valueMatch[1]);
        if (Number.isInteger(value) && value >= 20 && value <= 2000) {
          bloodSugar = value;
        }
        workingForName = workingForName.replace(
          workingForName.slice(sugarMatch.index, sugarMatch.index + sugarMatch[0].length + valueMatch[0].length),
          ' '
        );
      }
    }

    // 4. Extract Symptoms
    const { symptoms, matchedPhrases } = extractSymptoms(normalized);
    for (const phrase of matchedPhrases) {
      workingForName = workingForName.split(phrase).join(' ');
    }

    // 5. Extract Name: first comma-separated segment that still has real name words
    const segments = workingForName
      .split(/[,।;.?!:/]+/)
      .map((seg) =>
        seg
          .replace(/\b\d+\b/g, ' ')
          .trim()
          .split(/\s+/)
          .filter((tok) => tok && !NAME_STOPWORDS.has(tok.toLowerCase()))
          .join(' ')
      )
      .filter(Boolean);
    const nameTokens = (segments[0] || '').split(' ').filter(Boolean).slice(0, 3);

    const name = formatPatientName(nameTokens.join(' '));

    const missingFields = [];
    if (!name) missingFields.push('name');
    if (age === null) missingFields.push('age');
    if (systolic === null || diastolic === null) missingFields.push('bp');

    const invalidFields = [];
    if (ageInvalid) invalidFields.push('age');
    if (bpInvalid) invalidFields.push('bp');

    const lowConfidenceFields = [];
    if (mediumConfidence) {
      if (name) lowConfidenceFields.push('name');
      if (age !== null) lowConfidenceFields.push('age');
      if (systolic !== null) lowConfidenceFields.push('bp');
      if (symptoms.length > 0) lowConfidenceFields.push('symptoms');
    }

    return {
      empty: false,
      veryLowConfidence: false,
      rawTranscript: trimmed,
      normalizedTranscript: normalized,
      record: {
        name,
        age,
        systolic,
        diastolic,
        symptoms,
        nextVisitDate,
        bloodSugar
      },
      missingFields,
      invalidFields,
      lowConfidenceFields
    };
  }

  /**
   * Parse a follow-up voice command during confirmation / correction / missing-field prompt.
   * Supports:
   *  - "haan" / "सही है" -> confirm
   *  - "nahi" / "गलत" -> reject
   *  - Single-field correction: "BP 150 by 95", "उम्र 60 साल", "नाम सीता देवी", "58" (when answering missing age)
   */
  function parseFollowupVoiceCommand(rawText, expectedMissingField) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return { type: 'empty' };

    const lower = toAsciiDigits(trimmed).toLowerCase().trim();

    // Check confirm / reject ONLY if it's a short phrase without numbers/medical edits
    const hasDigits = /\d/.test(lower);
    if (!hasDigits) {
      for (const p of dict.CONFIRM_PHRASES) {
        if (lower === p || lower.startsWith(p + ' ') || lower.endsWith(' ' + p)) {
          return { type: 'confirm' };
        }
      }
      for (const p of dict.REJECT_PHRASES) {
        if (lower === p || lower.startsWith(p + ' ') || lower.endsWith(' ' + p)) {
          return { type: 'reject' };
        }
      }
    }

    const normalized = normalizeSpokenNumbers(trimmed);
    const patch = {};
    const errors = [];

    // If we specifically asked for a missing field (like age or BP or name):
    if (expectedMissingField === 'age') {
      const m = normalized.match(/(\d{1,3})/);
      if (m) {
        const val = parseInt(m[1], 10);
        if (isValidAge(val)) {
          patch.age = val;
          return { type: 'patch', patch, errors };
        }
        return { type: 'invalid', field: 'age', message: 'उम्र 1 से 110 के बीच बोलिए।' };
      }
    }

    if (expectedMissingField === 'bp') {
      const m = normalized.match(/(\d{1,3})\s*(?:by|बटा|बटे|upon|over|\/|aur|और|\s)\s*(\d{1,3})/i);
      if (m) {
        const sys = parseInt(m[1], 10);
        const dia = parseInt(m[2], 10);
        if (isValidBP(sys, dia)) {
          patch.systolic = sys;
          patch.diastolic = dia;
          return { type: 'patch', patch, errors };
        }
        return { type: 'invalid', field: 'bp', message: 'BP दोबारा बोलिए।' };
      }
    }

    if (expectedMissingField === 'name') {
      const cleaned = formatPatientName(
        trimmed.replace(/(?:नाम|naam|name|है|hai)/gi, ' ')
      );
      if (cleaned) {
        patch.name = cleaned;
        return { type: 'patch', patch, errors };
      }
    }

    // General single-field correction parsing
    const bpMatch =
      normalized.match(
        /(?:bp|बीपी|वीपी|pressure)\s*(?:है|is|:)?\s*(\d{1,3})\s*(?:by|बटा|बटे|upon|over|\/|aur|और|\s)\s*(\d{1,3})/i
      ) ||
      normalized.match(/(\d{2,3})\s*(?:by|बटा|बटे|upon|over|\/)\s*(\d{2,3})/i);

    if (bpMatch) {
      const sys = parseInt(bpMatch[1], 10);
      const dia = parseInt(bpMatch[2], 10);
      if (isValidBP(sys, dia)) {
        patch.systolic = sys;
        patch.diastolic = dia;
      } else {
        errors.push('BP दोबारा बोलिए।');
      }
    }

    const ageMatch =
      normalized.match(/(\d{1,3})\s*(?:साल|saal|sal|वर्ष|varsh|baras|बरस|years?)/i) ||
      normalized.match(/(?:उम्र|उमर|umar|umra|umr|age)\s*(?:है|hai|is|:)?\s*(\d{1,3})/i);
    if (ageMatch) {
      const val = parseInt(ageMatch[1], 10);
      if (isValidAge(val)) {
        patch.age = val;
      } else {
        errors.push('उम्र 1 से 110 के बीच बोलिए।');
      }
    }

    const nameMatch = trimmed.match(/(?:नाम|naam|name)\s*(?:है|is|:)?\s*(.+)$/i);
    if (nameMatch) {
      const formatted = formatPatientName(nameMatch[1]);
      if (formatted) patch.name = formatted;
    }

    const { symptoms } = extractSymptoms(normalized);
    if (symptoms.length > 0) {
      patch.addSymptoms = symptoms;
    }

    if (errors.length > 0 && Object.keys(patch).length === 0) {
      return { type: 'invalid', message: errors[0] };
    }

    if (Object.keys(patch).length > 0) {
      return { type: 'patch', patch, errors };
    }

    return { type: 'unknown' };
  }

  /**
   * Build the calm Hindi read-back confirmation sentence.
   * Example: "कमला देवी, 58 साल, BP 160 बटा 100, छाती में दर्द / भारीपन और सांस फूलना। सही है?"
   */
  function buildReadbackText(record) {
    if (!record) return '';
    const parts = [];
    if (record.name) parts.push(record.name);
    if (record.age) parts.push(`${record.age} साल`);
    if (record.systolic && record.diastolic) {
      parts.push(`BP ${record.systolic} बटा ${record.diastolic}`);
    }
    if (record.bloodSugar) {
      parts.push(`ब्लड शुगर ${record.bloodSugar} mg/dL`);
    }

    if (record.symptoms && record.symptoms.length > 0) {
      const labels = record.symptoms
        .map((id) => {
          const item = dict.SYMPTOM_DICTIONARY.find((s) => s.id === id);
          return item ? item.labelHi : id;
        });
      if (labels.length === 1) {
        parts.push(labels[0]);
      } else {
        const last = labels.pop();
        parts.push(`${labels.join(', ')} और ${last}`);
      }
    }

    return `${parts.join(', ')}। सही है?`;
  }

  /**
   * Determine the single most urgent missing/invalid question to ask the worker.
   */
  function getMissingFieldPrompt(record, invalidFields) {
    if (invalidFields && invalidFields.includes('bp')) {
      return { field: 'bp', prompt: 'BP दोबारा बोलिए।' };
    }
    if (invalidFields && invalidFields.includes('age')) {
      return { field: 'age', prompt: 'उम्र दोबारा बोलिए।' };
    }
    if (!record.systolic || !record.diastolic) {
      return { field: 'bp', prompt: 'BP कितना है? दोबारा बोलिए।' };
    }
    if (!record.age) {
      return { field: 'age', prompt: 'उम्र कितनी है?' };
    }
    if (!record.name) {
      return { field: 'name', prompt: 'मरीज़ का नाम क्या है?' };
    }
    return null;
  }

  const api = {
    BP_MIN_SYS,
    BP_MAX_SYS,
    BP_MIN_DIA,
    BP_MAX_DIA,
    AGE_MIN,
    AGE_MAX,
    toAsciiDigits,
    normalizeSpokenNumbers,
    isValidBP,
    isValidAge,
    extractSymptoms,
    parseRelativeVisitDate,
    parseTranscript,
    parseFollowupVoiceCommand,
    buildReadbackText,
    getMissingFieldPrompt
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.AshaParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
