/**
 * js/app.js
 * Main SPA controller for ASHA-Dhadkan (3 screens: Home, Record Review, Follow-ups).
 * All dynamic text uses textContent to keep DOM updates safe against injection.
 */
(function (root) {
  'use strict';

  const dict = root.AshaDictionary;
  const parser = root.AshaParser;
  const riskEngine = root.AshaRisk;
  const speech = root.AshaSpeech;
  const storage = root.AshaStorage;

  const state = {
    currentScreen: 'home',
    patients: [],
    followupTab: 'due', // 'due' | 'all'
    riskFilter: 'all',  // 'all' | 'high' | 'medium' | 'low'
    isListening: false,
    activeMicTarget: null, // 'home' | 'answer-missing' | 'command'
    draft: null,
    lowConfidenceFields: [],
    invalidFields: [],
    missingQuestion: null,
    lastResultPatient: null,
    lastRiskResult: null,
    referralPatient: null,
    isSubmittingConfirm: false,
    selectedLang: 'hindi',
    inputSource: 'voice', // 'voice' | 'typed'
    reminderNotifiedToday: false
  };

  // DOM References
  const el = {
    liveStatus: document.getElementById('live-status'),
    liveAlert: document.getElementById('live-alert'),

    btnHeaderHome: document.getElementById('btn-header-home'),
    networkBadge: document.getElementById('network-badge'),
    networkBadgeText: document.getElementById('network-badge-text'),
    btnSyncNow: document.getElementById('btn-sync-now'),
    unsyncedCount: document.getElementById('unsynced-count'),
    offlineSavedBanner: document.getElementById('offline-saved-banner'),
    offlineSavedNum: document.getElementById('offline-saved-num'),
    btnToggleOfflineSim: document.getElementById('btn-toggle-offline-sim'),
    btnAshaProfile: document.getElementById('btn-asha-profile'),
    ashaProfileLabel: document.getElementById('asha-profile-label'),
    ashaProfileDialog: document.getElementById('asha-profile-dialog'),
    ashaProfileForm: document.getElementById('asha-profile-form'),
    btnCloseAshaDialog: document.getElementById('btn-close-asha-dialog'),
    inputAshaName: document.getElementById('input-asha-name'),
    inputAshaVillage: document.getElementById('input-asha-village'),
    homeReminderBanner: document.getElementById('home-reminder-banner'),
    homeReminderText: document.getElementById('home-reminder-text'),
    btnViewDueFromBanner: document.getElementById('btn-view-due-from-banner'),
    btnEnableNotifications: document.getElementById('btn-enable-notifications'),
    speakExampleText: document.getElementById('speak-example-text'),

    // Screens
    screenHome: document.getElementById('screen-home'),
    screenReview: document.getElementById('screen-review'),
    screenFollowups: document.getElementById('screen-followups'),
    homeHeading: document.getElementById('home-heading'),
    reviewHeading: document.getElementById('review-heading'),
    followupsHeading: document.getElementById('followups-heading'),

    // Home
    homeVoiceStatus: document.getElementById('home-voice-status'),
    homeVoicePrompt: document.getElementById('home-voice-prompt'),
    homeLiveTranscript: document.getElementById('home-live-transcript'),
    btnMainMic: document.getElementById('btn-main-mic'),
    micBtnLabel: document.getElementById('mic-btn-label'),
    btnHomeFollowups: document.getElementById('btn-home-followups'),
    btnHomePatients: document.getElementById('btn-home-patients'),
    badgeFollowupsDue: document.getElementById('badge-followups-due'),
    badgePatientsTotal: document.getElementById('badge-patients-total'),
    textFallbackForm: document.getElementById('text-fallback-form'),
    textFallbackInput: document.getElementById('text-fallback-input'),

    // Review
    btnReviewBack: document.getElementById('btn-review-back'),
    reviewRawTranscript: document.getElementById('review-raw-transcript'),
    reviewQuestionBox: document.getElementById('review-question-box'),
    reviewQuestionText: document.getElementById('review-question-text'),
    btnAnswerFieldMic: document.getElementById('btn-answer-field-mic'),
    btnSpeakQuestion: document.getElementById('btn-speak-question'),

    reviewConfirmPanel: document.getElementById('review-confirm-panel'),
    cardFieldName: document.getElementById('card-field-name'),
    cardFieldAge: document.getElementById('card-field-age'),
    cardFieldBp: document.getElementById('card-field-bp'),
    cardFieldSymptoms: document.getElementById('card-field-symptoms'),
    badgeNameConf: document.getElementById('badge-name-conf'),
    badgeAgeConf: document.getElementById('badge-age-conf'),
    badgeBpConf: document.getElementById('badge-bp-conf'),
    badgeSymConf: document.getElementById('badge-sym-conf'),
    inputName: document.getElementById('input-name'),
    inputAge: document.getElementById('input-age'),
    inputSys: document.getElementById('input-sys'),
    inputDia: document.getElementById('input-dia'),
    inputBloodSugar: document.getElementById('input-blood-sugar'),
    inputNextVisit: document.getElementById('input-next-visit'),
    symptomsTags: document.getElementById('symptoms-tags'),
    symptomQuickGrid: document.getElementById('symptom-quick-grid'),
    readbackSentence: document.getElementById('readback-sentence'),
    btnReplayReadback: document.getElementById('btn-replay-readback'),
    btnVoiceCommand: document.getElementById('btn-voice-command'),
    correctionTextInput: document.getElementById('correction-text-input'),
    btnApplyCorrection: document.getElementById('btn-apply-correction'),
    btnRerecord: document.getElementById('btn-rerecord'),
    btnConfirmRecord: document.getElementById('btn-confirm-record'),

    // Result
    reviewResultPanel: document.getElementById('review-result-panel'),
    riskResultCard: document.getElementById('risk-result-card'),
    riskIcon: document.getElementById('risk-icon'),
    riskLevelBadge: document.getElementById('risk-level-badge'),
    riskLevelHeading: document.getElementById('risk-level-heading'),
    riskSpokenMessage: document.getElementById('risk-spoken-message'),
    riskSummaryLine: document.getElementById('risk-summary-line'),
    riskFollowupLine: document.getElementById('risk-followup-line'),
    riskSaveBadge: document.getElementById('risk-save-badge'),
    highRiskReferralBox: document.getElementById('high-risk-referral-box'),
    highRiskSyncStatus: document.getElementById('high-risk-sync-status'),
    btnOpenReferral: document.getElementById('btn-open-referral'),
    btnResultReplay: document.getElementById('btn-result-replay'),
    btnResultFollowups: document.getElementById('btn-result-followups'),
    btnResultHome: document.getElementById('btn-result-home'),

    // Follow-ups & Patients
    btnFollowupsBack: document.getElementById('btn-followups-back'),
    tabDue: document.getElementById('tab-due'),
    tabAll: document.getElementById('tab-all'),
    tabDueCount: document.getElementById('tab-due-count'),
    tabAllCount: document.getElementById('tab-all-count'),
    patientsList: document.getElementById('patients-list'),
    patientsEmptyMsg: document.getElementById('patients-empty-msg'),
    btnResetDemo: document.getElementById('btn-reset-demo'),

    // Referral Dialog
    referralDialog: document.getElementById('referral-dialog'),
    btnCloseReferral: document.getElementById('btn-close-referral'),
    btnPrintSlip: document.getElementById('btn-print-slip'),
    slipDate: document.getElementById('slip-date'),
    slipAsha: document.getElementById('slip-asha'),
    slipSyncTag: document.getElementById('slip-sync-tag'),
    slipName: document.getElementById('slip-name'),
    slipAge: document.getElementById('slip-age'),
    slipBp: document.getElementById('slip-bp'),
    slipSymptoms: document.getElementById('slip-symptoms'),
    slipRisk: document.getElementById('slip-risk'),
    slipFollowup: document.getElementById('slip-followup')
  };

  function announce(message, urgent) {
    const region = urgent ? el.liveAlert : el.liveStatus;
    if (!region) return;
    region.textContent = '';
    setTimeout(() => {
      region.textContent = message;
    }, 50);
  }

  function todayISO() {
    return dict.offsetDateISO(0);
  }

  function formatDateDisplay(isoStr) {
    if (!isoStr) return 'तय नहीं';
    const parts = isoStr.split('-');
    if (parts.length !== 3) return isoStr;
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  function isFollowupDue(patient) {
    if (patient.followupDone) return false;
    if (!patient.nextVisitDate) return false;
    return patient.nextVisitDate <= todayISO();
  }

  function getDuePatients(list) {
    // Show all pending follow-ups (overdue, today, and upcoming)
    return list.filter((p) => !p.followupDone && (p.nextVisitDate || p.riskLevel === 'high'));
  }

  function updateReminderBanner(list) {
    const today = todayISO();
    const dueTodayOrOverdue = list.filter(
      (p) => !p.followupDone && p.nextVisitDate && p.nextVisitDate <= today
    );
    if (dueTodayOrOverdue.length === 0) {
      el.homeReminderBanner.hidden = true;
      return;
    }
    el.homeReminderBanner.hidden = false;
    const overdueCount = dueTodayOrOverdue.filter((p) => p.nextVisitDate < today).length;
    const todayCount = dueTodayOrOverdue.filter((p) => p.nextVisitDate === today).length;
    const parts = [];
    if (todayCount > 0) parts.push(`आज ${todayCount} फॉलो-अप बाकी`);
    if (overdueCount > 0) parts.push(`${overdueCount} समय से बाकी (Overdue)`);
    el.homeReminderText.textContent = `रिमाइंडर: ${parts.join(' • ')}`;

    if ('Notification' in root) {
      if (Notification.permission === 'default') {
        el.btnEnableNotifications.hidden = false;
      } else if (Notification.permission === 'granted') {
        el.btnEnableNotifications.hidden = true;
        if (!state.reminderNotifiedToday && todayCount > 0) {
          state.reminderNotifiedToday = true;
          try {
            new Notification('आशा आवाज़ — आज का फॉलो-अप', {
              body: `आज ${todayCount} मरीज़ों की जाँच बाकी है।`,
              icon: 'icons/icon-192.png'
            });
          } catch (_err) {
            // ignore in restricted contexts
          }
        }
      } else {
        el.btnEnableNotifications.hidden = true;
      }
    }
  }

  function symptomLabelsString(symptomIds) {
    if (!symptomIds || symptomIds.length === 0) return 'कोई विशेष लक्षण नहीं';
    return symptomIds
      .map((id) => {
        const found = dict.SYMPTOM_DICTIONARY.find((s) => s.id === id);
        return found ? found.labelHi : id;
      })
      .join(', ');
  }

  // =========================================================================
  // NAVIGATION (3-SCREEN SPA)
  // =========================================================================
  function showScreen(screenName, options) {
    speech.stopListening();
    setListeningUI(false, null);

    state.currentScreen = screenName;
    el.screenHome.hidden = screenName !== 'home';
    el.screenReview.hidden = screenName !== 'review';
    el.screenFollowups.hidden = screenName !== 'followups';

    if (screenName === 'home') {
      document.title = 'होम | आशा आवाज़ (ASHA Awaaz)';
      updateCountsAndNetworkUI();
      el.homeHeading.focus();
    } else if (screenName === 'review') {
      document.title = 'रिकॉर्ड जाँच | आशा आवाज़ (ASHA Awaaz)';
      el.reviewHeading.focus();
    } else if (screenName === 'followups') {
      document.title = 'फॉलो-अप और मरीज़ | आशा आवाज़ (ASHA Awaaz)';
      if (options && options.tab) {
        state.followupTab = options.tab;
      }
      renderFollowupsScreen();
      el.followupsHeading.focus();
    }
  }

  // =========================================================================
  // NETWORK, OFFLINE SAVE & SYNC
  // =========================================================================
  function updateAshaProfileUI() {
    const profile = storage.getAshaProfile();
    if (profile && profile.ashaName) {
      el.ashaProfileLabel.textContent = profile.village
        ? `${profile.ashaName} (${profile.village})`
        : profile.ashaName;
    } else {
      el.ashaProfileLabel.textContent = 'आशा पहचान जोड़ें';
    }
  }

  function openAshaProfileDialog() {
    const profile = storage.getAshaProfile();
    el.inputAshaName.value = profile ? profile.ashaName : '';
    el.inputAshaVillage.value = profile ? profile.village : '';
    if (typeof el.ashaProfileDialog.showModal === 'function') {
      el.ashaProfileDialog.showModal();
    } else {
      el.ashaProfileDialog.setAttribute('open', '');
    }
  }

  function updateCountsAndNetworkUI() {
    state.patients = storage.loadPatients();
    const dueList = getDuePatients(state.patients);
    const unsynced = state.patients.filter((p) => !p.synced).length;
    const online = storage.isAppOnline();
    const simOffline = storage.getSimulatedOffline();

    el.badgeFollowupsDue.textContent = String(dueList.length);
    el.badgePatientsTotal.textContent = String(state.patients.length);
    el.tabDueCount.textContent = String(dueList.length);
    el.tabAllCount.textContent = String(state.patients.length);

    el.networkBadge.className = `status-pill ${online ? 'status-online' : 'status-offline'}`;
    el.networkBadgeText.textContent = online ? 'ऑनलाइन' : 'ऑफ़लाइन';

    el.btnToggleOfflineSim.setAttribute('aria-pressed', simOffline ? 'true' : 'false');
    el.btnToggleOfflineSim.textContent = simOffline ? 'ऑफ़लाइन टेस्ट: चालू' : 'ऑफ़लाइन टेस्ट: बंद';

    if (unsynced > 0) {
      el.offlineSavedBanner.hidden = false;
      el.offlineSavedNum.textContent = String(unsynced);
      el.btnSyncNow.hidden = !online;
      el.unsyncedCount.textContent = String(unsynced);
    } else {
      el.offlineSavedBanner.hidden = true;
      el.btnSyncNow.hidden = true;
    }

    updateReminderBanner(state.patients);
  }

  async function handleSyncNow(auto) {
    if (!storage.isAppOnline()) return;
    const res = await storage.syncToServer((retryRes) => {
      updateCountsAndNetworkUI();
      if (state.currentScreen === 'followups') renderFollowupsScreen();
      if (retryRes && retryRes.acceptedIds && state.lastResultPatient) {
        if (retryRes.acceptedIds.includes(state.lastResultPatient.id)) {
          state.lastResultPatient.synced = true;
          updateResultSyncUI(state.lastResultPatient);
        }
      }
    });
    updateCountsAndNetworkUI();
    if (state.currentScreen === 'followups') {
      renderFollowupsScreen();
    }
    if (res.syncedCount > 0) {
      const msg = `${res.syncedCount} रिकॉर्ड PHC सर्वर पर सिंक हो गए।`;
      announce(msg, false);
      if (state.lastResultPatient && res.acceptedIds.includes(state.lastResultPatient.id)) {
        state.lastResultPatient.synced = true;
        updateResultSyncUI(state.lastResultPatient);
      }
      if (!auto) {
        speech.speak(msg);
      }
    }
  }

  // =========================================================================
  // MIC / VOICE INPUT HANDLERS
  // =========================================================================
  function setListeningUI(active, target) {
    state.isListening = active;
    state.activeMicTarget = active ? target : null;

    el.btnMainMic.setAttribute('aria-pressed', active && target === 'home' ? 'true' : 'false');
    el.micBtnLabel.textContent = active && target === 'home' ? 'सुन रहा है... (रोकें)' : 'बोलने के लिए दबाएं';

    el.btnAnswerFieldMic.setAttribute(
      'aria-pressed',
      active && target === 'answer-missing' ? 'true' : 'false'
    );
    el.btnAnswerFieldMic.textContent =
      active && target === 'answer-missing' ? '⏹ सुन रहा है...' : '🎤 बोलकर बताएं';

    el.btnVoiceCommand.setAttribute('aria-pressed', active && target === 'command' ? 'true' : 'false');
  }

  function handleHomeMicToggle() {
    if (state.isListening) {
      speech.stopListening();
      setListeningUI(false, null);
      return;
    }

    el.homeVoiceStatus.hidden = false;
    el.homeVoicePrompt.textContent = 'अब बोलें (जैसे: कमला देवी, 58 साल, BP 160 बटा 100...)';
    el.homeLiveTranscript.textContent = '';

    speech.startListening({
      onStart: () => {
        setListeningUI(true, 'home');
      },
      onInterim: (interim) => {
        el.homeLiveTranscript.textContent = interim;
      },
      onResult: (transcript, confidence) => {
        setListeningUI(false, null);
        el.homeLiveTranscript.textContent = transcript;
        processInitialInput(transcript, confidence);
      },
      onError: (msg, code) => {
        setListeningUI(false, null);
        el.homeVoiceStatus.hidden = false;
        const showCode = code && !['empty', 'no-speech'].includes(code);
        el.homeVoicePrompt.textContent = showCode ? `${msg} (${code})` : msg;
        announce(msg, true);
        if (code === 'empty' || code === 'no-speech') {
          speech.speak(msg);
        }
      },
      onEnd: () => {
        setListeningUI(false, null);
      }
    });
  }

  async function processInitialInput(transcript, confidence, source) {
    state.inputSource = source || 'voice';
    let parsed = parser.parseTranscript(transcript, confidence);

    if (parsed.empty || parsed.veryLowConfidence) {
      const retryMsg = 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए।';
      el.homeVoiceStatus.hidden = false;
      el.homeVoicePrompt.textContent = retryMsg;
      el.homeLiveTranscript.textContent = transcript || '';
      announce(retryMsg, true);
      speech.speak(retryMsg);
      return;
    }

    // Optional server-side Claude parse enhancement when online (4.5s timeout, silent fallback)
    if (storage.isAppOnline()) {
      try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 4500);
        const resp = await fetch('/api/parse', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ transcript, confidence })
        });
        clearTimeout(tid);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.usedLlm && data.parsed && data.parsed.record) {
            parsed = data.parsed;
          }
        }
      } catch (_err) {
        // Silent fallback to local rule-based parser
      }
    }

    el.homeVoiceStatus.hidden = true;
    openReviewWithParsed(parsed);
  }

  // =========================================================================
  // SCREEN 2: RECORD REVIEW & CONFIRMATION
  // =========================================================================
  function openReviewWithParsed(parsed) {
    state.draft = {
      id: storage.generateUUID(),
      name: parsed.record.name || '',
      age: parsed.record.age || '',
      systolic: parsed.record.systolic || '',
      diastolic: parsed.record.diastolic || '',
      bloodSugar: parsed.record.bloodSugar || '',
      symptoms: parsed.record.symptoms || [],
      nextVisitDate: parsed.record.nextVisitDate || ''
    };
    state.lowConfidenceFields = parsed.lowConfidenceFields || [];
    state.invalidFields = parsed.invalidFields || [];
    state.lastResultPatient = null;
    state.lastRiskResult = null;
    state.isSubmittingConfirm = false;

    el.reviewRawTranscript.textContent = parsed.rawTranscript || '';
    el.reviewConfirmPanel.hidden = false;
    el.reviewResultPanel.hidden = true;
    el.correctionTextInput.value = '';

    showScreen('review');
    renderReviewFields(true);
  }

  function renderSymptomChips() {
    // Active symptom tags
    el.symptomsTags.replaceChildren();
    if (!state.draft.symptoms || state.draft.symptoms.length === 0) {
      const emptySpan = document.createElement('span');
      emptySpan.className = 'symptom-tag-empty';
      emptySpan.textContent = 'कोई लक्षण दर्ज नहीं';
      el.symptomsTags.appendChild(emptySpan);
    } else {
      for (const symId of state.draft.symptoms) {
        const info = dict.SYMPTOM_DICTIONARY.find((s) => s.id === symId);
        const tag = document.createElement('span');
        tag.className = 'symptom-tag';
        tag.textContent = info ? info.labelHi : symId;
        el.symptomsTags.appendChild(tag);
      }
    }

    // Quick toggle buttons
    el.symptomQuickGrid.replaceChildren();
    for (const item of dict.SYMPTOM_DICTIONARY) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'symptom-toggle-btn';
      const active = state.draft.symptoms.includes(item.id);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.textContent = item.labelHi;
      btn.addEventListener('click', () => {
        if (state.draft.symptoms.includes(item.id)) {
          state.draft.symptoms = state.draft.symptoms.filter((s) => s !== item.id);
        } else {
          state.draft.symptoms = state.draft.symptoms.concat(item.id);
        }
        renderSymptomChips();
        updateReadbackAndQuestion(false);
      });
      el.symptomQuickGrid.appendChild(btn);
    }
  }

  function renderReviewFields(shouldSpeak) {
    const d = state.draft;
    el.inputName.value = d.name || '';
    el.inputAge.value = d.age !== '' && d.age !== null ? String(d.age) : '';
    el.inputSys.value = d.systolic !== '' && d.systolic !== null ? String(d.systolic) : '';
    el.inputDia.value = d.diastolic !== '' && d.diastolic !== null ? String(d.diastolic) : '';
    el.inputBloodSugar.value = d.bloodSugar !== '' && d.bloodSugar !== null ? String(d.bloodSugar) : '';
    el.inputNextVisit.value = d.nextVisitDate || '';

    renderSymptomChips();
    updateReadbackAndQuestion(shouldSpeak);
  }

  function syncDraftFromInputs() {
    if (!state.draft) return;
    state.draft.name = el.inputName.value.trim();

    const ageRaw = parser.toAsciiDigits(el.inputAge.value).trim();
    const ageNum = parseInt(ageRaw, 10);
    state.draft.age = ageRaw && !Number.isNaN(ageNum) ? ageNum : '';

    const sysRaw = parser.toAsciiDigits(el.inputSys.value).trim();
    const sysNum = parseInt(sysRaw, 10);
    state.draft.systolic = sysRaw && !Number.isNaN(sysNum) ? sysNum : '';

    const diaRaw = parser.toAsciiDigits(el.inputDia.value).trim();
    const diaNum = parseInt(diaRaw, 10);
    state.draft.diastolic = diaRaw && !Number.isNaN(diaNum) ? diaNum : '';

    const sugarRaw = parser.toAsciiDigits(el.inputBloodSugar.value).trim();
    const sugarNum = parseInt(sugarRaw, 10);
    state.draft.bloodSugar = sugarRaw && !Number.isNaN(sugarNum) ? sugarNum : '';

    state.draft.nextVisitDate = el.inputNextVisit.value || '';
  }

  function validateDraftForHighlights() {
    const d = state.draft;
    const inv = [];

    if (d.age !== '' && !parser.isValidAge(Number(d.age))) {
      inv.push('age');
    }
    if (
      (d.systolic !== '' || d.diastolic !== '') &&
      !parser.isValidBP(Number(d.systolic), Number(d.diastolic))
    ) {
      inv.push('bp');
    }

    // Merge parser invalidFields if field is still empty after an invalid utterance
    for (const f of state.invalidFields) {
      if (!inv.includes(f)) inv.push(f);
    }

    const nameMissing = !d.name;
    const ageBad = !d.age || inv.includes('age');
    const bpBad = !d.systolic || !d.diastolic || inv.includes('bp');

    el.cardFieldName.classList.toggle('is-missing', nameMissing);
    el.cardFieldAge.classList.toggle('is-missing', ageBad);
    el.cardFieldBp.classList.toggle('is-missing', bpBad);

    const lowSet = new Set(state.lowConfidenceFields);
    el.cardFieldName.classList.toggle('is-low-confidence', !nameMissing && lowSet.has('name'));
    el.cardFieldAge.classList.toggle('is-low-confidence', !ageBad && lowSet.has('age'));
    el.cardFieldBp.classList.toggle('is-low-confidence', !bpBad && lowSet.has('bp'));
    el.cardFieldSymptoms.classList.toggle('is-low-confidence', lowSet.has('symptoms'));

    el.badgeNameConf.hidden = !(!nameMissing && lowSet.has('name'));
    el.badgeAgeConf.hidden = !(!ageBad && lowSet.has('age'));
    el.badgeBpConf.hidden = !(!bpBad && lowSet.has('bp'));
    el.badgeSymConf.hidden = !lowSet.has('symptoms');

    return inv;
  }

  function updateReadbackAndQuestion(shouldSpeak) {
    const inv = validateDraftForHighlights();
    const missing = parser.getMissingFieldPrompt(state.draft, inv);
    state.missingQuestion = missing;

    const readbackText = parser.buildReadbackText({
      name: state.draft.name,
      age: Number(state.draft.age) || null,
      systolic: Number(state.draft.systolic) || null,
      diastolic: Number(state.draft.diastolic) || null,
      bloodSugar: Number(state.draft.bloodSugar) || null,
      symptoms: state.draft.symptoms
    });
    el.readbackSentence.textContent = readbackText;

    if (missing) {
      el.reviewQuestionBox.hidden = false;
      el.reviewQuestionText.textContent = missing.prompt;
      if (shouldSpeak) {
        speech.speak(missing.prompt);
      }
    } else if (state.lowConfidenceFields.length > 0) {
      el.reviewQuestionBox.hidden = false;
      el.reviewQuestionText.textContent = 'पीले रंग वाले खाने जाँच लें। ' + readbackText;
      if (shouldSpeak) {
        speech.speak(readbackText);
      }
    } else {
      el.reviewQuestionBox.hidden = true;
      if (shouldSpeak && readbackText) {
        speech.speak(readbackText);
      }
    }
  }

  function showReviewHint(msg) {
    el.reviewQuestionBox.hidden = false;
    el.reviewQuestionText.textContent = msg;
    announce(msg, false);
  }

  function applyVoiceCommandText(text, expectedMissingField) {
    const cmd = parser.parseFollowupVoiceCommand(text, expectedMissingField);
    if (cmd.type === 'empty') {
      speech.speak('आवाज़ साफ़ नहीं आई, दोबारा बोलिए।');
      return;
    }
    if (cmd.type === 'confirm') {
      handleConfirmRecord();
      return;
    }
    if (cmd.type === 'reject') {
      handleRerecord();
      return;
    }
    if (cmd.type === 'invalid') {
      const msg = cmd.message || 'दोबारा बोलिए।';
      el.reviewQuestionBox.hidden = false;
      el.reviewQuestionText.textContent = msg;
      speech.speak(msg);
      return;
    }
    if (cmd.type === 'patch') {
      if (cmd.patch.name) {
        state.draft.name = cmd.patch.name;
        state.lowConfidenceFields = state.lowConfidenceFields.filter((f) => f !== 'name');
      }
      if (cmd.patch.age !== undefined) {
        state.draft.age = cmd.patch.age;
        state.invalidFields = state.invalidFields.filter((f) => f !== 'age');
        state.lowConfidenceFields = state.lowConfidenceFields.filter((f) => f !== 'age');
      }
      if (cmd.patch.systolic !== undefined && cmd.patch.diastolic !== undefined) {
        state.draft.systolic = cmd.patch.systolic;
        state.draft.diastolic = cmd.patch.diastolic;
        state.invalidFields = state.invalidFields.filter((f) => f !== 'bp');
        state.lowConfidenceFields = state.lowConfidenceFields.filter((f) => f !== 'bp');
      }
      if (cmd.patch.addSymptoms) {
        for (const s of cmd.patch.addSymptoms) {
          if (!state.draft.symptoms.includes(s)) {
            state.draft.symptoms.push(s);
          }
        }
        state.lowConfidenceFields = state.lowConfidenceFields.filter((f) => f !== 'symptoms');
      }
      renderReviewFields(true);
      return;
    }

    // Unknown command
    const helpMsg = 'समझ नहीं आया। "हाँ", "नहीं" या जैसे "BP 150 by 95" बोलें।';
    showReviewHint(helpMsg);
    speech.speak(helpMsg);
  }

  function handleAnswerMissingMic() {
    if (state.isListening) {
      speech.stopListening();
      setListeningUI(false, null);
      return;
    }
    const targetField = state.missingQuestion ? state.missingQuestion.field : null;
    speech.startListening({
      onStart: () => setListeningUI(true, 'answer-missing'),
      onResult: (transcript) => {
        setListeningUI(false, null);
        applyVoiceCommandText(transcript, targetField);
      },
      onError: (msg) => {
        setListeningUI(false, null);
        showReviewHint(msg);
        speech.speak(msg);
      },
      onEnd: () => setListeningUI(false, null)
    });
  }

  function handleVoiceCommandMic() {
    if (state.isListening) {
      speech.stopListening();
      setListeningUI(false, null);
      return;
    }
    const targetField = state.missingQuestion ? state.missingQuestion.field : null;
    speech.startListening({
      onStart: () => setListeningUI(true, 'command'),
      onResult: (transcript) => {
        setListeningUI(false, null);
        applyVoiceCommandText(transcript, targetField);
      },
      onError: (msg) => {
        setListeningUI(false, null);
        showReviewHint(msg);
        speech.speak(msg);
      },
      onEnd: () => setListeningUI(false, null)
    });
  }

  function handleRerecord() {
    speech.stopListening();
    speech.stopSpeaking();
    showScreen('home');
    el.homeVoiceStatus.hidden = false;
    el.homeVoicePrompt.textContent = 'फिर से बोलने के लिए बड़ा माइक बटन दबाएं।';
    el.homeLiveTranscript.textContent = '';
  }

  async function handleConfirmRecord() {
    if (state.isSubmittingConfirm) return;
    syncDraftFromInputs();

    const d = state.draft;
    const ageNum = parseInt(d.age, 10);
    const sysNum = parseInt(d.systolic, 10);
    const diaNum = parseInt(d.diastolic, 10);
    const sugarNum = d.bloodSugar === '' ? null : Number(d.bloodSugar);

    // Enforce bounds before saving
    if (!parser.isValidBP(sysNum, diaNum)) {
      state.invalidFields = ['bp'];
      updateReadbackAndQuestion(true);
      el.inputSys.focus();
      return;
    }
    if (!parser.isValidAge(ageNum)) {
      state.invalidFields = ['age'];
      updateReadbackAndQuestion(true);
      el.inputAge.focus();
      return;
    }
    if (sugarNum !== null && (!Number.isInteger(sugarNum) || sugarNum < 20 || sugarNum > 2000)) {
      showReviewHint('ब्लड शुगर की संख्या 20 से 2000 mg/dL के बीच दर्ज करें।');
      el.inputBloodSugar.focus();
      return;
    }
    if (!d.name) {
      updateReadbackAndQuestion(true);
      el.inputName.focus();
      return;
    }

    state.isSubmittingConfirm = true;
    const profile = storage.getAshaProfile() || { ashaName: 'आशा कार्यकर्ता', village: 'मोतिहारी' };
    const cleanRecord = {
      id: d.id && d.id.length > 8 ? d.id : storage.generateUUID(),
      name: d.name,
      age: ageNum,
      systolic: sysNum,
      diastolic: diaNum,
      bloodSugar: sugarNum,
      symptoms: d.symptoms.slice(),
      nextVisitDate: d.nextVisitDate || '',
      pregnancy: d.symptoms.includes('pregnant'),
      newborn: d.symptoms.includes('newborn'),
      ashaName: profile.ashaName || 'आशा कार्यकर्ता',
      village: profile.village || 'मोतिहारी',
      source: state.inputSource || 'voice',
      recordedAt: new Date().toISOString(),
      rawTranscript: el.reviewRawTranscript.textContent || ''
    };

    const riskResult = await riskEngine.assessPatientRisk(cleanRecord);

    const savedPatient = Object.assign({}, cleanRecord, {
      riskLevel: riskResult.riskLevel,
      riskMessage: riskResult.messageHi,
      nextVisitDate: riskResult.followUpDate,
      followupDone: false,
      synced: false,
      createdAt: todayISO()
    });

    storage.addOrUpdatePatient(savedPatient);
    await storage.enqueueForSync(savedPatient);

    // Attempt immediate real sync when online
    if (storage.isAppOnline()) {
      const syncRes = await storage.syncToServer();
      if (syncRes && Array.isArray(syncRes.acceptedIds) && syncRes.acceptedIds.includes(savedPatient.id)) {
        savedPatient.synced = true;
      }
    }

    updateCountsAndNetworkUI();

    state.lastResultPatient = savedPatient;
    state.lastRiskResult = riskResult;
    state.isSubmittingConfirm = false;

    renderRiskResultCard(savedPatient, riskResult);
  }

  function updateResultSyncUI(patient) {
    if (!patient) return;
    if (patient.synced) {
      el.riskSaveBadge.textContent = 'PHC को सूचना भेजी गई ✓';
      el.riskSaveBadge.classList.add('is-synced');
      if (el.highRiskSyncStatus) {
        el.highRiskSyncStatus.textContent = 'PHC को सूचना भेजी गई ✓ (लाइव डैशबोर्ड पर दिख रहा है)';
      }
    } else {
      el.riskSaveBadge.textContent = 'ऑफ़लाइन: इंटरनेट आते ही भेजी जाएगी';
      el.riskSaveBadge.classList.remove('is-synced');
      if (el.highRiskSyncStatus) {
        el.highRiskSyncStatus.textContent = 'ऑफ़लाइन: इंटरनेट आते ही PHC को भेजी जाएगी';
      }
    }
  }

  function renderRiskResultCard(patient, riskResult) {
    el.reviewConfirmPanel.hidden = true;
    el.reviewResultPanel.hidden = false;

    el.riskResultCard.className = `risk-card risk-${riskResult.riskLevel}`;
    el.riskIcon.textContent = riskResult.icon;
    el.riskLevelBadge.textContent = riskResult.badgeText;
    el.riskLevelHeading.textContent = riskResult.headline;
    el.riskSpokenMessage.textContent = riskResult.messageHi;

    el.riskSummaryLine.textContent =
      `${patient.name}, ${patient.age} साल • BP ${patient.systolic}/${patient.diastolic}` +
      (patient.symptoms.length ? ` • ${symptomLabelsString(patient.symptoms)}` : '');

    el.riskFollowupLine.textContent = `अगली फॉलो-अप तारीख: ${formatDateDisplay(patient.nextVisitDate)}`;

    updateResultSyncUI(patient);

    el.highRiskReferralBox.hidden = riskResult.riskLevel !== 'high';

    announce(riskResult.spokenFullHi, riskResult.riskLevel === 'high');
    speech.speak(riskResult.spokenFullHi);
  }

  // =========================================================================
  // SCREEN 3: FOLLOW-UPS & PATIENTS LIST
  // =========================================================================
  function buildPatientCardElement(p, today) {
    const li = document.createElement('li');
    li.className = `patient-card risk-${p.riskLevel}`;

    const header = document.createElement('div');
    header.className = 'patient-card-header';

    const info = document.createElement('div');
    const nameEl = document.createElement('h2');
    nameEl.className = 'patient-name';
    nameEl.textContent = p.name;

    const metaEl = document.createElement('p');
    metaEl.className = 'patient-meta';
    metaEl.textContent = `${p.age} साल • BP ${p.systolic}/${p.diastolic}`;

    info.append(nameEl, metaEl);

    const riskTag = document.createElement('span');
    riskTag.className = `patient-risk-tag risk-${p.riskLevel}`;
    riskTag.textContent =
      p.riskLevel === 'high'
        ? '🔴 ज़्यादा खतरा'
        : p.riskLevel === 'medium'
          ? '🟡 मध्यम खतरा'
          : '🟢 कम खतरा';

    header.append(info, riskTag);

    const symEl = document.createElement('p');
    symEl.className = 'patient-symptoms-line';
    symEl.textContent = `लक्षण: ${symptomLabelsString(p.symptoms)}`;

    const badges = document.createElement('div');
    badges.className = 'patient-badges-row';

    const dueBadge = document.createElement('span');
    dueBadge.className = 'due-badge';
    if (p.followupDone) {
      dueBadge.classList.add('is-done');
      dueBadge.textContent = '✔ विज़िट पूरी हुई';
    } else if (p.nextVisitDate && p.nextVisitDate < today) {
      dueBadge.classList.add('is-overdue');
      dueBadge.textContent = `बाकी (तारीख: ${formatDateDisplay(p.nextVisitDate)})`;
    } else if (p.nextVisitDate === today) {
      dueBadge.classList.add('is-overdue');
      dueBadge.textContent = 'आज फॉलो-अप बाकी';
    } else {
      dueBadge.textContent = `फॉलो-अप: ${formatDateDisplay(p.nextVisitDate)}`;
    }
    badges.appendChild(dueBadge);

    const syncBadge = document.createElement('span');
    syncBadge.className = `saved-offline-pill ${p.synced ? 'is-synced' : ''}`;
    syncBadge.textContent = p.synced ? 'PHC को भेजी गई ✓' : 'ऑफ़लाइन सेव';
    badges.appendChild(syncBadge);

    const actions = document.createElement('div');
    actions.className = 'patient-card-actions';

    const btnRecheck = document.createElement('button');
    btnRecheck.type = 'button';
    btnRecheck.className = 'btn-card-action primary';
    btnRecheck.textContent = 'दोबारा जाँच';
    btnRecheck.addEventListener('click', () => {
      openReviewWithParsed({
        rawTranscript: `${p.name}, ${p.age} साल, BP ${p.systolic}/${p.diastolic}`,
        record: {
          name: p.name,
          age: p.age,
          systolic: p.systolic,
          diastolic: p.diastolic,
          symptoms: p.symptoms.slice(),
          nextVisitDate: ''
        },
        lowConfidenceFields: [],
        invalidFields: []
      });
    });
    actions.appendChild(btnRecheck);

    if (p.riskLevel === 'high') {
      const btnSlip = document.createElement('button');
      btnSlip.type = 'button';
      btnSlip.className = 'btn-card-action';
      btnSlip.textContent = '📄 PHC पर्ची';
      btnSlip.addEventListener('click', () => openReferralDialog(p));
      actions.appendChild(btnSlip);
    }

    const btnDone = document.createElement('button');
    btnDone.type = 'button';
    btnDone.className = 'btn-card-action';
    btnDone.textContent = p.followupDone ? 'फिर बाकी करें' : '✔ पूरा हुआ';
    btnDone.addEventListener('click', () => {
      storage.markFollowupDone(p.id);
      renderFollowupsScreen();
      handleSyncNow(true);
    });
    actions.appendChild(btnDone);

    li.append(header, symEl, badges, actions);
    return li;
  }

  function renderFollowupsScreen() {
    state.patients = storage.loadPatients();
    updateCountsAndNetworkUI();

    const isDueTab = state.followupTab === 'due';
    el.tabDue.classList.toggle('tab-active', isDueTab);
    el.tabDue.setAttribute('aria-selected', isDueTab ? 'true' : 'false');
    el.tabAll.classList.toggle('tab-active', !isDueTab);
    el.tabAll.setAttribute('aria-selected', !isDueTab ? 'true' : 'false');

    document.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.classList.toggle('chip-active', chip.dataset.riskFilter === state.riskFilter);
    });

    let items = isDueTab ? getDuePatients(state.patients) : state.patients.slice();
    if (state.riskFilter !== 'all') {
      items = items.filter((p) => p.riskLevel === state.riskFilter);
    }

    const riskOrder = { high: 0, medium: 1, low: 2 };
    items.sort((a, b) => {
      const rDiff = (riskOrder[a.riskLevel] ?? 3) - (riskOrder[b.riskLevel] ?? 3);
      if (rDiff !== 0) return rDiff;
      return String(a.nextVisitDate || '').localeCompare(String(b.nextVisitDate || ''));
    });

    el.patientsList.replaceChildren();
    el.patientsEmptyMsg.hidden = items.length > 0;

    const today = todayISO();

    if (isDueTab && items.length > 0) {
      const groups = [
        {
          key: 'overdue',
          title: '🔴 समय से बाकी (Overdue)',
          cls: 'group-overdue',
          list: items.filter((p) => p.nextVisitDate && p.nextVisitDate < today)
        },
        {
          key: 'today',
          title: '🟡 आज का फॉलो-अप (Today)',
          cls: 'group-today',
          list: items.filter((p) => !p.nextVisitDate || p.nextVisitDate === today)
        },
        {
          key: 'upcoming',
          title: '🔵 आने वाले फॉलो-अप (Upcoming)',
          cls: 'group-upcoming',
          list: items.filter((p) => p.nextVisitDate && p.nextVisitDate > today)
        }
      ];

      for (const g of groups) {
        if (g.list.length === 0) continue;
        const section = document.createElement('div');
        const heading = document.createElement('h2');
        heading.className = `followup-group-title ${g.cls}`;
        heading.textContent = `${g.title} (${g.list.length})`;
        const ul = document.createElement('ul');
        ul.className = 'patients-list';
        for (const p of g.list) {
          ul.appendChild(buildPatientCardElement(p, today));
        }
        section.append(heading, ul);
        el.patientsList.appendChild(section);
      }
    } else if (items.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'patients-list';
      for (const p of items) {
        ul.appendChild(buildPatientCardElement(p, today));
      }
      el.patientsList.appendChild(ul);
    }
  }

  // =========================================================================
  // PRINTABLE PHC REFERRAL SLIP DIALOG
  // =========================================================================
  function openReferralDialog(patient) {
    if (!patient) return;
    state.referralPatient = patient;

    el.slipDate.textContent = formatDateDisplay(patient.createdAt ? patient.createdAt.slice(0, 10) : todayISO());
    if (el.slipAsha) {
      el.slipAsha.textContent = patient.ashaName
        ? `${patient.ashaName}${patient.village ? ` (${patient.village})` : ''}`
        : 'आशा कार्यकर्ता';
    }
    if (el.slipSyncTag) {
      el.slipSyncTag.textContent = patient.synced
        ? 'PHC को सूचना भेजी गई ✓'
        : 'ऑफ़लाइन: इंटरनेट आते ही भेजी जाएगी';
    }
    el.slipName.textContent = patient.name;
    el.slipAge.textContent = `${patient.age} साल`;
    el.slipBp.textContent = `${patient.systolic}/${patient.diastolic} mmHg`;
    el.slipSymptoms.textContent = symptomLabelsString(patient.symptoms);
    el.slipRisk.textContent = 'ज़्यादा खतरा — तुरंत PHC रेफर';
    el.slipFollowup.textContent = formatDateDisplay(patient.nextVisitDate);

    if (typeof el.referralDialog.showModal === 'function') {
      el.referralDialog.showModal();
    } else {
      el.referralDialog.setAttribute('open', '');
    }
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  function initEvents() {
    el.btnHeaderHome.addEventListener('click', () => showScreen('home'));
    el.btnReviewBack.addEventListener('click', () => showScreen('home'));
    el.btnFollowupsBack.addEventListener('click', () => showScreen('home'));

    el.btnMainMic.addEventListener('click', handleHomeMicToggle);

    el.btnHomeFollowups.addEventListener('click', () =>
      showScreen('followups', { tab: 'due' })
    );
    el.btnHomePatients.addEventListener('click', () =>
      showScreen('followups', { tab: 'all' })
    );

    // Text fallback submit
    el.textFallbackForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = el.textFallbackInput.value.trim();
      if (!text) {
        const msg = 'कृपया कुछ लिखें या माइक दबाएं।';
        el.homeVoiceStatus.hidden = false;
        el.homeVoicePrompt.textContent = msg;
        announce(msg, true);
        return;
      }
      processInitialInput(text, 1, 'typed');
    });

    // Demo chips (mic-free quick test)
    document.querySelectorAll('.demo-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const sampleText = chip.dataset.sample || '';
        el.textFallbackInput.value = sampleText;
        processInitialInput(sampleText, 1, 'typed');
      });
    });

    // Language / Dialect chips
    const langExamples = {
      hindi: '"सुनीता देवी, 34 साल, BP 150/95, सिर दर्द, 3 दिन बाद दोबारा देखना है"',
      hinglish: '"Sunita Devi, 34 saal, BP 150/95, sir dard, 3 din baad dobara dekhna hai."',
      bhojpuri: '"गीता देवी, 45 बरस, BP 140/90, करेजा में दर्द, कपार दर्द, कल देखाई"',
      maithili: '"सीता देवी, 30 साल, गर्भवती, BP 145/92, माथा घूम रहल अछि, परसों देखना है"'
    };
    document.querySelectorAll('.lang-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const lang = chip.dataset.lang || 'hindi';
        state.selectedLang = lang;
        document.querySelectorAll('.lang-chip').forEach((c) => {
          c.classList.toggle('chip-active', c.dataset.lang === lang);
        });
        if (el.speakExampleText && langExamples[lang]) {
          el.speakExampleText.innerHTML = `उदाहरण: <strong>${langExamples[lang]}</strong>`;
        }
      });
    });

    // Reminder banner & Notifications
    if (el.btnViewDueFromBanner) {
      el.btnViewDueFromBanner.addEventListener('click', () =>
        showScreen('followups', { tab: 'due' })
      );
    }
    if (el.btnEnableNotifications) {
      el.btnEnableNotifications.addEventListener('click', async () => {
        if ('Notification' in root && Notification.requestPermission) {
          await Notification.requestPermission();
          updateCountsAndNetworkUI();
        }
      });
    }

    // ASHA Identity dialog
    if (el.btnAshaProfile) {
      el.btnAshaProfile.addEventListener('click', openAshaProfileDialog);
    }
    if (el.btnCloseAshaDialog) {
      el.btnCloseAshaDialog.addEventListener('click', () => el.ashaProfileDialog.close());
    }
    if (el.ashaProfileForm) {
      el.ashaProfileForm.addEventListener('submit', (e) => {
        e.preventDefault();
        storage.saveAshaProfile(el.inputAshaName.value, el.inputAshaVillage.value);
        updateAshaProfileUI();
        el.ashaProfileDialog.close();
      });
    }

    // Manual input edits in Review screen keep read-back live
    [el.inputName, el.inputAge, el.inputSys, el.inputDia, el.inputBloodSugar, el.inputNextVisit].forEach((inp) => {
      inp.addEventListener('input', () => {
        syncDraftFromInputs();
        state.invalidFields = [];
        updateReadbackAndQuestion(false);
      });
    });

    el.btnReplayReadback.addEventListener('click', () => {
      if (el.readbackSentence.textContent) {
        speech.speak(el.readbackSentence.textContent);
      }
    });

    el.btnSpeakQuestion.addEventListener('click', () => {
      if (el.reviewQuestionText.textContent) {
        speech.speak(el.reviewQuestionText.textContent);
      }
    });

    el.btnAnswerFieldMic.addEventListener('click', handleAnswerMissingMic);
    el.btnVoiceCommand.addEventListener('click', handleVoiceCommandMic);

    el.btnApplyCorrection.addEventListener('click', () => {
      const txt = el.correctionTextInput.value.trim();
      if (!txt) return;
      const targetField = state.missingQuestion ? state.missingQuestion.field : null;
      applyVoiceCommandText(txt, targetField);
      el.correctionTextInput.value = '';
    });

    el.correctionTextInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        el.btnApplyCorrection.click();
      }
    });

    el.btnRerecord.addEventListener('click', handleRerecord);
    el.btnConfirmRecord.addEventListener('click', handleConfirmRecord);

    // Result actions
    el.btnOpenReferral.addEventListener('click', () =>
      openReferralDialog(state.lastResultPatient)
    );
    el.btnResultReplay.addEventListener('click', () => {
      if (state.lastRiskResult) {
        speech.speak(state.lastRiskResult.spokenFullHi);
      }
    });
    el.btnResultFollowups.addEventListener('click', () =>
      showScreen('followups', { tab: 'due' })
    );
    el.btnResultHome.addEventListener('click', () => {
      el.textFallbackInput.value = '';
      showScreen('home');
    });

    // Follow-ups screen tabs & filters
    el.tabDue.addEventListener('click', () => {
      state.followupTab = 'due';
      renderFollowupsScreen();
    });
    el.tabAll.addEventListener('click', () => {
      state.followupTab = 'all';
      renderFollowupsScreen();
    });
    document.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.riskFilter = chip.dataset.riskFilter || 'all';
        renderFollowupsScreen();
      });
    });

    el.btnResetDemo.addEventListener('click', () => {
      storage.resetDemoPatients();
      renderFollowupsScreen();
      announce('5 सैंपल मरीज़ फिर से लोड हो गए।', false);
    });

    // Referral modal dialog close & print
    el.btnCloseReferral.addEventListener('click', () => {
      el.referralDialog.close('close');
    });
    el.referralDialog.addEventListener('close', () => {
      el.referralDialog.returnValue = '';
    });
    el.btnPrintSlip.addEventListener('click', () => {
      root.print();
    });

    // Online / Offline & Sync listeners
    el.btnSyncNow.addEventListener('click', () => handleSyncNow(false));
    el.btnToggleOfflineSim.addEventListener('click', () => {
      const next = !storage.getSimulatedOffline();
      storage.setSimulatedOffline(next);
      updateCountsAndNetworkUI();
      if (!next) {
        handleSyncNow(true);
      } else {
        announce('ऑफ़लाइन टेस्ट मोड चालू है। नए रिकॉर्ड फ़ोन में सेव होंगे।', false);
      }
    });

    root.addEventListener('online', () => {
      updateCountsAndNetworkUI();
      handleSyncNow(true);
    });
    root.addEventListener('offline', () => {
      updateCountsAndNetworkUI();
    });
  }

  function registerServiceWorker() {
    if (
      'serviceWorker' in navigator &&
      (root.location.protocol === 'https:' || root.location.hostname === 'localhost' || root.location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('sw.js').catch(() => {
        // Ignore registration errors in restricted contexts
      });
    }
  }

  function init() {
    state.patients = storage.loadPatients();
    initEvents();
    updateAshaProfileUI();
    updateCountsAndNetworkUI();
    showScreen('home');
    const browserHint = speech.getBrowserHintHi();
    if (browserHint) {
      el.homeVoiceStatus.hidden = false;
      el.homeVoicePrompt.textContent = browserHint;
    }
    registerServiceWorker();
    if (storage.isAppOnline()) {
      handleSyncNow(true);
    }
    if (!storage.getAshaProfile()) {
      openAshaProfileDialog();
    }
  }

  init();
})(window);
