/**
 * Browser-basierter Sprachdialog (Web Speech API: SpeechRecognition + speechSynthesis)
 * für die Begegnung am Dönerstand:
 *
 * Schritt 1: „Servus! Was wollen Sie – Döner oder Käsespätzle?“
 *   -> Richtige Antwort: „Döner“
 * Schritt 2: „Alles klar, ein Döner! Darf’s ein Weißwurst-Döner sein?“
 *   -> Richtige Antwort: „Nein, auf keinen Fall!“
 * Schritt 3: Verkäufer schneidet am Spieß und serviert den klassischen Döner.
 */
export function createVoiceDialogSystem({
  onVendorLine = () => {},
  onOptionsChange = () => {},
  onTranscript = () => {},
  onListeningChange = () => {},
  onSpeakingChange = () => {},
  onDiagnostic = () => {},
  onOrderConfirmed = () => {},
  onVendorGreet = () => {}
} = {}) {
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const hasTTS = typeof window.speechSynthesis !== 'undefined';

  const state = {
    step: 'idle', // 'idle' | 'ask_dish' | 'ask_weisswurst' | 'serving' | 'done'
    soundEnabled: true,
    autoListen: false, // Erst auf Klick oder nach erfolgreichem Mic-Start aktivieren (verhindert stille Browser-Blocks)
    isListening: false,
    isSpeaking: false,
    lastSpokenText: '',
    activeUtterance: null, // Starke Referenz gegen Chrome-GC-Bug
    speakTimer: null,
    fallbackSpeakTimer: null,
    fallbackEndTimer: null,
    recognition: null,
    germanVoice: null,
    hasRecognition: Boolean(SpeechRecognitionCtor),
    hasTTS
  };

  function pickGermanVoice() {
    if (!hasTTS) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    const deVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('de'));
    // Bevorzuge tiefe männliche deutsche Stimmen (macOS: Rocko, Reed, Eddy, Grandpa; Chrome/Win: Markus, Martin, Stefan)
    state.germanVoice =
      deVoices.find((v) => /rocko|reed|markus|martin|stefan|conrad|killian/i.test(v.name)) ||
      deVoices.find((v) => /eddy|grandpa|male|mann/i.test(v.name)) ||
      deVoices.find((v) => v.lang.toLowerCase().startsWith('de-at')) ||
      deVoices.find((v) => v.lang.toLowerCase().startsWith('de-de')) ||
      deVoices[0] ||
      null;
  }

  if (hasTTS) {
    pickGermanVoice();
    window.speechSynthesis.onvoiceschanged = pickGermanVoice;
  }

  function unlockAudio() {
    if (!hasTTS) return;
    pickGermanVoice();
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch (_) {
      // ignorieren
    }
  }

  function stopListening() {
    if (state.recognition && state.isListening) {
      try {
        state.recognition.stop();
      } catch (_) {
        // ignorieren
      }
    }
    state.isListening = false;
    onListeningChange(false, '');
  }

  function stopSpeaking() {
    clearTimeout(state.speakTimer);
    clearTimeout(state.fallbackSpeakTimer);
    clearTimeout(state.fallbackEndTimer);
    if (hasTTS) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // ignorieren
      }
    }
    state.activeUtterance = null;
    state.isSpeaking = false;
    onSpeakingChange(false);
  }

  function startFallbackJawAnim(text) {
    clearTimeout(state.fallbackEndTimer);
    state.isSpeaking = true;
    onSpeakingChange(true);
    const ms = Math.min(5200, Math.max(1500, (text || '').length * 58));
    state.fallbackEndTimer = setTimeout(() => {
      if (!window.speechSynthesis?.speaking) {
        state.isSpeaking = false;
        onSpeakingChange(false);
      }
    }, ms);
  }

  function speak(text, { listenAfter = false } = {}) {
    state.lastSpokenText = text;
    onVendorLine(text);
    stopListening();

    if (!hasTTS || !state.soundEnabled) {
      if (!hasTTS) {
        onDiagnostic('Sprachausgabe (speechSynthesis) wird in diesem Browser nicht unterstützt.');
      }
      // Auch ohne Ton bewegt Söder beim Text-Sprechen sichtbar Kiefer & Mund!
      startFallbackJawAnim(text);
      return;
    }

    clearTimeout(state.speakTimer);
    clearTimeout(state.fallbackSpeakTimer);
    clearTimeout(state.fallbackEndTimer);
    pickGermanVoice();
    // Kiefer-/Mund-Animation sofort mit dem Textstart aktivieren (wird bei echtem TTS von onstart/onend übernommen)
    startFallbackJawAnim(text);

    // Wichtiger Fix für macOS/Chrome: cancel() und speak() NICHT im selben Tick ausführen
    const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (wasBusy) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // ignorieren
      }
    }

    const doSpeak = () => {
      try {
        window.speechSynthesis.resume();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'de-DE';
        utter.rate = 0.94;
        utter.pitch = 0.72; // Tiefe männliche Stimmlage
        utter.volume = 1.0;
        if (state.germanVoice) utter.voice = state.germanVoice;

        // Starke Referenz halten, damit Chrome die Utterance nicht vorzeitig abräumt
        state.activeUtterance = utter;

        let started = false;
        let startedAt = 0;
        utter.onstart = () => {
          started = true;
          startedAt = performance.now();
          clearTimeout(state.fallbackSpeakTimer);
          clearTimeout(state.fallbackEndTimer);
          state.isSpeaking = true;
          onSpeakingChange(true);
        };
        const finish = (fromError = false) => {
          clearTimeout(state.fallbackSpeakTimer);
          state.activeUtterance = null;
          const spokeLongEnough = started && (performance.now() - startedAt) >= 250;
          if (!fromError && spokeLongEnough) {
            clearTimeout(state.fallbackEndTimer);
            state.isSpeaking = false;
            onSpeakingChange(false);
          } else if (!state.isSpeaking) {
            // TTS ist sofort abgebrochen/stumm – Fallback-Kieferanimation laufen lassen
            startFallbackJawAnim(text);
          }
          if (listenAfter && state.autoListen && state.hasRecognition && (state.step === 'ask_dish' || state.step === 'ask_weisswurst')) {
            setTimeout(() => startListening(), 250);
          }
        };
        utter.onend = () => finish(false);
        utter.onerror = (ev) => {
          finish(true);
          if (ev?.error && ev.error !== 'interrupted' && ev.error !== 'canceled') {
            onDiagnostic(`Sprachausgabe blockiert (${ev.error}) – klick auf „🔊 Vorlesen“ oder öffne die Seite in Chrome/Safari.`);
          }
        };

        window.speechSynthesis.speak(utter);

        // Falls Browser Autoplay ohne Klick blockiert hat, nach 750ms hilfreichen Hinweis anzeigen
        setTimeout(() => {
          if (!started && state.activeUtterance === utter && !window.speechSynthesis.speaking) {
            onDiagnostic(`Kein Ton hörbar? Klick auf „🔊 Vorlesen“ (oder öffne ${window.location.href} direkt in Chrome/Safari).`);
          }
        }, 750);
      } catch (err) {
        onDiagnostic('Sprachausgabe konnte nicht gestartet werden: ' + (err?.message || err));
      }
    };

    if (wasBusy) {
      state.speakTimer = setTimeout(doSpeak, 75);
    } else {
      doSpeak();
    }
  }

  function replayLastLine() {
    if (state.lastSpokenText) {
      onDiagnostic('');
      speak(state.lastSpokenText, { listenAfter: false });
    }
  }

  function updateOptionsForStep() {
    if (state.step === 'ask_dish') {
      onOptionsChange([
        { label: '🥙 Döner', value: 'Döner', primary: true },
        { label: '🧀 Käsespätzle', value: 'Käsespätzle', primary: false }
      ]);
    } else if (state.step === 'ask_weisswurst') {
      onOptionsChange([
        { label: '🙅 Nein, auf keinen Fall!', value: 'Nein, auf keinen Fall', primary: true },
        { label: '🥨 Ja, Weißwurst-Döner!', value: 'Ja, Weißwurst-Döner', primary: false }
      ]);
    } else if (state.step === 'done') {
      onOptionsChange([
        { label: '🔄 Nochmal bestellen', value: '__restart__', primary: true }
      ]);
    } else {
      onOptionsChange([]);
    }
  }

  function startDialog() {
    state.step = 'ask_dish';
    onTranscript('');
    onDiagnostic('');
    updateOptionsForStep();
    onVendorGreet();
    speak('Servus! Wos wollen Sie – an Döner oder Kässpatzn?', { listenAfter: true });
  }

  function normalizeText(str) {
    return (str || '')
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const FREESTYLE_RULES = [
    {
      pattern: /(foto|selfie|insta|instagram|tiktok|bild|kamera|blog|influencer)/,
      reply: 'Für Instagram? Moment, ich halt den Daumen hoch – Bavaria Kebab geht viral!',
      greet: true
    },
    {
      pattern: /(politik|csu|kanzler|berlin|ampel|wahl|minister|bayern|muenchen|munchen|soeder|soder)/,
      reply: 'Politik machen wir erst nach dem Döner – erst mal ordentlich stärken, Bayern first!'
    },
    {
      pattern: /(spezi|ayran|bier|mass|trinken|getraenk|durst|cola|wasser)/,
      reply: 'Ein eiskaltes Spezi oder ein frischer Ayran? Steht alles griffbereit da rechts im Kühlschrank!'
    },
    {
      pattern: /(preis|kostet|kosten|euro|teuer|geld|zahlen|bezahlen|karte)/,
      reply: 'Sechs Euro fünfzig für echte Spitzenqualität vom Spieß – das ist noch grundsolide Haushaltspolitik!'
    },
    {
      pattern: /(vegan|vegetarisch|veggie|tofu|fleischlos)/,
      reply: 'Vegan? Also mein Spieß dreht sich hier aus voller Überzeugung – aber Salat und Knoblauchsoße hab ich reichlich!'
    },
    {
      pattern: /(scharf|knoblauch|sosse|sauce|zwiebel|salat|rotkohl|alles)/,
      reply: 'Schön scharf mit extra Knoblauchsoße – genau so gehört sich das, ohne Kompromisse!'
    },
    {
      pattern: /(muetze|mutze|messer|spiess|spies|schuerze|tracht|janker|krawatte|anzug)/,
      reply: 'Schick, gell? Beste bayerische Handwerkskunst – damit schneidet sich der Spieß fast von selbst!'
    },
    {
      pattern: /(servus|hallo|hi\b|guten tag|gruess gott|gruss gott|moin|wie geht)/,
      reply: 'Servus! Mir geht’s blendend, der Spieß dreht sich wie geschmiert – was darf’s sein?',
      greet: true
    },
    {
      pattern: /(danke|dankeschoen|tschuess|tschuss|ciao|pfiat|wiedersehen|super|lecker|geil|cool)/,
      reply: 'Gern geschehen! Pfiat di, lass es dir schmecken und komm bald wieder vorbei!',
      greet: true
    }
  ];

  const FALLBACK_FREESTYLE = [
    'Interessanter Punkt! Aber am wichtigsten bleibt doch: Ein ordentlicher Döner macht den Tag erst richtig rund.',
    'Haha, da sagst du was! Hier hinter der Theke lösen wir jedes Problem mit frischem Fleisch vom Spieß.',
    'Gute Frage – ich würd sagen, das klären wir am besten bei einem heißen Döner mit allem!',
    'Jetzt mal ganz unter uns: Hauptsache der Spieß dreht sich und die Soße stimmt!',
    'Des merk ich mir! Aber zuerst brauchst du mal was Gescheites in den Magen.',
    'Schöne Idee – da mach ich gleich ein Foto für Instagram draus, sobald der Döner fertig ist!',
    'Bayern hält zusammen, vor allem an der Döner-Theke!'
  ];
  let lastFallbackIdx = -1;

  function pickRandomFallback() {
    let idx = Math.floor(Math.random() * FALLBACK_FREESTYLE.length);
    if (idx === lastFallbackIdx) {
      idx = (idx + 1) % FALLBACK_FREESTYLE.length;
    }
    lastFallbackIdx = idx;
    return FALLBACK_FREESTYLE[idx];
  }

  function matchFreestyle(norm) {
    for (const rule of FREESTYLE_RULES) {
      if (rule.pattern.test(norm)) {
        if (rule.greet) onVendorGreet();
        return rule.reply;
      }
    }
    return null;
  }

  function handleUserInput(rawText) {
    if (!rawText) return;
    if (rawText === '__restart__') {
      startDialog();
      return;
    }

    onTranscript(`Du: „${rawText}“`);
    const norm = normalizeText(rawText);

    if (state.step === 'ask_dish') {
      const wantsDoener = /(doener|doner|kebab|kebap|dueruem|durum|fleisch)/.test(norm);
      const wantsSpaetzle = /(kaese|kase|spaetzle|spatzle|nudel)/.test(norm);

      if (wantsDoener) {
        state.step = 'ask_weisswurst';
        updateOptionsForStep();
        speak('Basst scho, a Döner – mit scharf und ohne Populismus! Darf’s a Weißwurst-Döner sei?', { listenAfter: true });
      } else if (wantsSpaetzle) {
        updateOptionsForStep();
        speak('Ja, kannst du dir abholen bei deiner Mama dahoam, ned bei mir! Also – doch lieber an Döner?', { listenAfter: true });
      } else {
        const free = matchFreestyle(norm);
        updateOptionsForStep();
        if (free) {
          speak(`${free} Also: Döner oder Käsespätzle?`, { listenAfter: true });
        } else {
          const line = pickRandomFallback();
          speak(`${line} Möchten Sie jetzt einen Döner oder Käsespätzle?`, { listenAfter: true });
        }
      }
    } else if (state.step === 'ask_weisswurst') {
      const saysNo = /(nein|auf keinen fall|keinen fall|niemals|bloss nicht|nicht|normal|klassisch|ohne weisswurst|nee|ne\b|no\b)/.test(norm);
      const saysYes = /(^ja\b|jawohl|gerne|klar|ok|okay|weisswurst|wurst|sicher)/.test(norm);

      if (saysNo) {
        state.step = 'serving';
        updateOptionsForStep();
        speak('Haha, sehr vernünftig! Einmal klassischer Döner frisch vom Spieß – kimmt sofort!', { listenAfter: false });
        onOrderConfirmed('klassisch', () => {
          state.step = 'done';
          updateOptionsForStep();
          speak('Bittschön, Ihr frischer Döner! Lass da’s schmecka!', { listenAfter: false });
        });
      } else if (saysYes) {
        updateOptionsForStep();
        speak('Oha, mutig! Aber ehrlich gesagt: Weißwurst gehört ins Wasserbad, nicht auf den Spieß. Lieber doch kein Weißwurst-Döner?', { listenAfter: true });
      } else {
        const free = matchFreestyle(norm);
        updateOptionsForStep();
        if (free) {
          speak(`${free} Und jetzt mal ehrlich: Weißwurst-Döner – ja oder auf keinen Fall?`, { listenAfter: true });
        } else {
          speak('Also, darf’s ein Weißwurst-Döner sein – oder lieber auf keinen Fall?', { listenAfter: true });
        }
      }
    } else if (state.step === 'done') {
      const free = matchFreestyle(norm);
      if (free) {
        speak(free, { listenAfter: true });
      } else {
        const line = pickRandomFallback();
        speak(line, { listenAfter: true });
      }
    }
  }

  function startListening() {
    if (!SpeechRecognitionCtor) {
      const msg = `Spracherkennung wird von diesem Browser nicht bereitgestellt. Öffne ${window.location.href} in Chrome/Safari – oder nutze hier Textfeld / Buttons.`;
      onListeningChange(false, 'Nicht unterstützt');
      onDiagnostic(msg);
      return;
    }
    if (state.isListening) {
      stopListening();
      return;
    }

    stopSpeaking();
    onDiagnostic('');
    const rec = new SpeechRecognitionCtor();
    rec.lang = 'de-DE';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    let finalTranscript = '';

    rec.onstart = () => {
      state.isListening = true;
      state.autoListen = true; // Mikrofon funktioniert in diesem Browser!
      onListeningChange(true, 'Höre zu … sprich jetzt!');
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      const preview = (finalTranscript || interim).trim();
      if (preview) onTranscript(`Du: „${preview}“`);
    };

    rec.onerror = (e) => {
      state.isListening = false;
      let diag = '';
      if (e.error === 'network' || e.error === 'service-not-allowed') {
        diag = `Spracherkennung in diesem eingebetteten Browser blockiert (kein Google Speech-Dienst). Öffne ${window.location.href} in Chrome oder Safari für echte Mikrofon-Steuerung – oder tippe/klicke hier.`;
      } else if (e.error === 'not-allowed' || e.error === 'audio-capture') {
        diag = 'Mikrofon-Zugriff wurde blockiert oder kein Mikrofon gefunden. Bitte Mikrofon im Browser erlauben – oder Textfeld/Buttons nutzen.';
      } else if (e.error === 'no-speech') {
        diag = 'Nichts verstanden – klick erneut auf 🎤 Antworten oder nutze die Buttons.';
      } else {
        diag = `Spracherkennung-Hinweis: ${e.error}`;
      }
      onListeningChange(false, e.error);
      onDiagnostic(diag);
    };

    rec.onend = () => {
      state.isListening = false;
      onListeningChange(false, '');
      if (finalTranscript.trim()) {
        handleUserInput(finalTranscript.trim());
      }
    };

    state.recognition = rec;
    try {
      rec.start();
    } catch (err) {
      state.isListening = false;
      onListeningChange(false, 'Fehler');
      onDiagnostic('Mikrofon konnte nicht gestartet werden – bitte in Chrome/Safari öffnen oder Buttons nutzen.');
    }
  }

  function setSoundEnabled(enabled) {
    state.soundEnabled = Boolean(enabled);
    if (!state.soundEnabled) stopSpeaking();
  }

  function reset() {
    stopListening();
    stopSpeaking();
    state.step = 'idle';
    onTranscript('');
    onDiagnostic('');
    onOptionsChange([]);
  }

  return {
    state,
    unlockAudio,
    startDialog,
    replayLastLine,
    startListening,
    stopListening,
    handleUserInput,
    setSoundEnabled,
    reset
  };
}
