/**
 * js/speech.js
 * Browser SpeechRecognition (tap-to-talk bursts) and SpeechSynthesis wrapper
 * with Hindi (hi-IN) as default. Degrades gracefully when mic/speech APIs are unavailable.
 */
(function (root) {
  'use strict';

  const SpeechRecognitionCtor =
    root.SpeechRecognition || root.webkitSpeechRecognition || null;

  let activeRecognition = null;
  let cachedHindiVoice = null;

  function findHindiVoice() {
    if (!('speechSynthesis' in root)) return null;
    const voices = root.speechSynthesis.getVoices() || [];
    const exact = voices.find((v) => v.lang && v.lang.toLowerCase() === 'hi-in');
    if (exact) return exact;
    const prefix = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));
    return prefix || null;
  }

  if ('speechSynthesis' in root) {
    cachedHindiVoice = findHindiVoice();
    root.speechSynthesis.addEventListener('voiceschanged', () => {
      cachedHindiVoice = findHindiVoice();
    });
  }

  function isRecognitionSupported() {
    return Boolean(SpeechRecognitionCtor);
  }

  function isSynthesisSupported() {
    return 'speechSynthesis' in root && typeof root.SpeechSynthesisUtterance === 'function';
  }

  /**
   * Speak short, calm Hindi text using Web Speech Synthesis.
   */
  function speak(text, onEnd) {
    if (!text) {
      if (onEnd) onEnd();
      return;
    }
    if (!isSynthesisSupported()) {
      if (onEnd) onEnd();
      return;
    }

    try {
      root.speechSynthesis.cancel();
      const utterance = new root.SpeechSynthesisUtterance(text);
      utterance.lang = 'hi-IN';
      utterance.rate = 0.92; // Calm, clear pace
      utterance.pitch = 1.0;

      if (!cachedHindiVoice) {
        cachedHindiVoice = findHindiVoice();
      }
      if (cachedHindiVoice) {
        utterance.voice = cachedHindiVoice;
      }

      if (onEnd) {
        utterance.onend = onEnd;
        utterance.onerror = onEnd;
      }

      root.speechSynthesis.speak(utterance);
    } catch (_err) {
      if (onEnd) onEnd();
    }
  }

  function stopSpeaking() {
    if (isSynthesisSupported()) {
      try {
        root.speechSynthesis.cancel();
      } catch (_err) {
        // ignore
      }
    }
  }

  /**
   * Stop any active short-burst recognition session.
   */
  function stopListening() {
    if (activeRecognition) {
      try {
        activeRecognition.stop();
      } catch (_err) {
        // ignore
      }
      activeRecognition = null;
    }
  }

  /**
   * Start a single tap-to-talk burst in hi-IN.
   * @param {Object} handlers
   *   - onStart()
   *   - onInterim(text)
   *   - onResult(transcript, confidence)
   *   - onError(userMessageHi, code)
   *   - onEnd()
   */
  function startListening(handlers) {
    if (!isRecognitionSupported()) {
      if (handlers && handlers.onError) {
        handlers.onError(
          'इस ब्राउज़र में माइक उपलब्ध नहीं है। नीचे लिखकर या डेमो बटन से जाँच करें।',
          'unsupported'
        );
      }
      return false;
    }

    stopSpeaking();
    stopListening();

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'hi-IN';
    recognition.continuous = false; // Short burst for noisy rural environments
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';
    let finalConfidence = 0;
    let lastInterim = '';
    let settled = false;

    recognition.onstart = () => {
      if (handlers && handlers.onStart) handlers.onStart();
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const alt = res[0];
        if (!alt) continue;
        if (res.isFinal) {
          finalTranscript += (finalTranscript ? ' ' : '') + alt.transcript;
          if (typeof alt.confidence === 'number') {
            finalConfidence = alt.confidence;
          }
        } else {
          interim += alt.transcript;
        }
      }

      if (interim) {
        lastInterim = interim;
        if (handlers && handlers.onInterim) handlers.onInterim(interim);
      }
    };

    recognition.onerror = (event) => {
      settled = true; // prevents onend from reporting a second "empty" error
      activeRecognition = null;
      const errCode = event && event.error ? event.error : 'unknown';
      if (errCode === 'aborted') {
        // User tapped stop or another screen took over: not an error to show.
        return;
      }
      let msg = 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए।';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        msg = 'माइक की अनुमति बंद है। ब्राउज़र में माइक अनुमति दें (Allow) या नीचे लिखें।';
      } else if (errCode === 'audio-capture') {
        msg = 'माइक नहीं मिला। दूसरा ऐप माइक इस्तेमाल कर रहा हो तो उसे बंद करें, या नीचे लिखें।';
      } else if (errCode === 'no-speech') {
        msg = 'कुछ सुनाई नहीं दिया। माइक के पास बोलिए और दोबारा दबाएं।';
      } else if (errCode === 'network' || errCode === 'language-not-supported') {
        msg = 'आवाज़ पहचान के लिए इंटरनेट चाहिए (Chrome में)। अभी नीचे लिखकर जाँच करें।';
      }
      if (handlers && handlers.onError) {
        handlers.onError(msg, errCode);
      }
    };

    recognition.onend = () => {
      activeRecognition = null;
      if (!settled) {
        settled = true;
        const spoken = finalTranscript.trim() || lastInterim.trim();
        if (spoken) {
          if (handlers && handlers.onResult) {
            // Interim-only text has no confidence score (0 = unknown, not rejected)
            handlers.onResult(spoken, finalTranscript.trim() ? finalConfidence : 0);
          }
        } else if (handlers && handlers.onError) {
          handlers.onError('आवाज़ साफ़ नहीं आई, दोबारा बोलिए।', 'empty');
        }
      }
      if (handlers && handlers.onEnd) handlers.onEnd();
    };

    activeRecognition = recognition;
    try {
      recognition.start();
      return true;
    } catch (_err) {
      activeRecognition = null;
      if (handlers && handlers.onError) {
        handlers.onError('माइक शुरू नहीं हो सका, दोबारा दबाएं।', 'start-failed');
      }
      return false;
    }
  }

  /**
   * Returns a short Hindi hint when the browser is likely to have weak Hindi voice
   * recognition (Safari/Firefox/no support), otherwise ''.
   */
  function getBrowserHintHi() {
    const ua = (root.navigator && root.navigator.userAgent) || '';
    const isChromium = /Chrome|CriOS|Edg\//.test(ua);
    const isSafari = /Safari/.test(ua) && !isChromium;
    if (!isRecognitionSupported()) {
      return 'इस ब्राउज़र में माइक नहीं चलेगा। Chrome में खोलें, या नीचे लिखकर जाँच करें।';
    }
    if (isSafari) {
      return 'हिंदी माइक के लिए Chrome में खोलना बेहतर है। Safari में आवाज़ अक्सर नहीं पकड़ी जाती।';
    }
    return '';
  }

  root.AshaSpeech = {
    getBrowserHintHi,
    isRecognitionSupported,
    isSynthesisSupported,
    speak,
    stopSpeaking,
    startListening,
    stopListening
  };
})(typeof window !== 'undefined' ? window : globalThis);
