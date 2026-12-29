/* Word Solve — page controller.
 *
 * A first-class Solve page: words as the subject, so the page
 * wears the app's own chrome, presents its question in the
 * shared equation bar (renderEquation below) and celebrates
 * through the shared QuestCelebration system in the shared
 * banner. What is new stays here and in the reading engine
 * (reading-words/-rotation/-session/-decode.js). The page is
 * part of the app — no flag, no gate: a /test/ state link
 * seeds the session it names (a test affordance), and every
 * other arrival plays the ordinary session. The chant speaks
 * from canonical
 * recordings for the whole bank (reading-voices.js: verified
 * clips, canonical-or-silent — the chant has no device-voice
 * channel); it is spoken only, never displayed; the shared
 * jingles play through the shared QuestAudio transport
 * (word-quest-celebration.js).
 *
 * No device voice speaks for a KEY either: the key taps
 * (decoding's letter sounds, encoding's letter names) and
 * the stage-4 blend run on the canonical letter clips
 * (reading-voices.js; reading-letter-clips.js vouches) — an
 * unvouched letter is silent, the party speaks nothing, and
 * this controller initiates no device speech of any kind. */
(function () {
  'use strict';

  var W = window.ReadingWords;
  var R = window.ReadingRotation;

  /* State-link parsing lives with the session setup it seeds
   * (reading-session.js): one parser, re-exported for the suites. */
  var parseScenario = window.ReadingSession.parseScenario;
  window.ReadingQuest = { parseScenario: parseScenario,
    SCENARIOS: window.ReadingSession.SCENARIOS };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* The state link, if any: the parser (reading-session.js)
   * answers only on /test/ paths and only for a well-formed
   * link; anything else — the picker, a bookmark, a malformed
   * fragment, any other path — is an ordinary arrival and
   * plays the ordinary session, the bank as the persisted
   * parent settings shape it, from the top. */
  var spec = parseScenario(window.location.hash || '',
    window.location.pathname) || { scenario: 'fresh' };

  /* Back is a plain JS-free anchor (exit inventory E4): its href
   * carries the state-link fragment, so the picker arrival is
   * recorded as direct entry. No script rewrites it. */

  /* ---------- sound ----------
   * The toggle follows the app's sound-button contract
   * (aria-pressed, the lt sound icons); the state is this
   * session's only — nothing is stored. */
  var soundOn = true;
  function updateSoundToggle() {
    var btn = $('sound-toggle');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(soundOn));
    btn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
    var use = btn.querySelector('use');
    if (use) use.setAttribute('href',
      soundOn ? '#lt-controls-sound-on' : '#lt-controls-sound-off');
  }
  $('sound-toggle').addEventListener('click', function () {
    soundOn = !soundOn;
    if (!soundOn) {
      if (voices && voices.stop) voices.stop();
      party.cancelAudio(); // the jingles stop with everything else
    }
    updateSoundToggle();
  });

  var chantToken = 0;
  /* The last chant's string, kept as DATA only (spoken, never
   * shown — Matt, 2026-12-28): how the suites observe it. */
  var lastChant = '';
  /* The per-key speech doors: letter NAMES (encoding's
   * minor-key taps and wrong-pick feedback), letter SOUNDS
   * (decoding's key taps) and the stage-4 blend — canonical
   * letter clips through the voices module, or silence. */
  function speakLetter(kind, key) {
    if (voices && voices.speakLetter) {
      voices.speakLetter(chantToken, kind, key, null, null, null);
    }
  }
  function speakName(letter) { speakLetter('name', letter); }
  function speakSound(sound) { speakLetter('sound', sound); }
  function speakBlend(wordObj) {
    if (voices && voices.speakBlend) {
      voices.speakBlend(chantToken, wordObj, null, null);
    }
  }
  function stopSpeech() {
    // The page's one speech stopper: token++ and clips stop.
    chantToken++;
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- exit stop-duties: the Solve choke point ----------
   * One pagehide handler performs every stop duty, in the twin
   * Solve controllers' shape (token++, stopSpeech, celebration
   * cancelAudio); hiding the page stops audio the same way. The
   * page has no programmatic exits — its destinations are the
   * exit inventory's plain anchors (Back, startup recovery). */
  window.addEventListener('pagehide', function () {
    stopSpeech();
    party.cancelAudio();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopSpeech(); party.cancelAudio(); }
  });

  /* ---------- the shared celebration ----------
   * Completion presents through QuestCelebration, the app's one
   * celebration system, in the shared banner above the equation;
   * the binding is word-quest-celebration.js. */
  var party = window.WordQuestCelebration.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: function () { return soundOn; },
    theme: currentTheme, reducedMotion: reducedMotion
  });
  function currentTheme() {
    return document.body.dataset.theme === 'mermaids' ? 'mermaids' : 'cars';
  }
  function reducedMotion() {
    return !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function hideCelebration() { party.cancel(); }
  function presentCelebration(patternCompletion) {
    party.present(patternCompletion);
  }

  /* ---------- placement view (its own scenario, no game) ---------- */
  if (spec.scenario === 'placement') {
    // The REAL games.html, framed with the flag on for the session.
    $('placement').hidden = false;
    $('placement-frame').src = 'games.html#wordQuest=session';
    releaseGate();
    return;
  }

  /* ---------- the operation this session plays ----------
   * A decode* state link opens a DECODING session (Letters →
   * Sounds, encoding's exact inverse); every other link opens
   * encoding. The mode is fixed for the session. */
  var MODE = spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- rotation + scenario seeding ---------- */
  var session = window.ReadingSession.create(spec, MODE);
  /* The chant's alternating voices (reading-voices.js) are part
   * of the game itself: every session's chants run through them. */
  var voices = window.ReadingVoices ? window.ReadingVoices.create({
    soundOn: function () { return soundOn; },
    chantToken: function () { return chantToken; },
    report: function (info) { window.ReadingQuest.chantVoices = info; }
  }) : null;
  /* The alphabet line lives in reading-alpha.js; it belongs
   * to the completion moment of every encoding encounter, so
   * the controller creates it for every session. It paints
   * only over a completed word — never during the question. */
  var alpha = window.ReadingAlpha ? window.ReadingAlpha.create({
    $: $, el: el,
    cur: function () { return cur; },
    mode: function () { return MODE; }
  }) : null;
  var rotation = session.rotation;
  /* ---------- the shared Solve session: Pattern in the mix ----------
   * Pattern is not a Numbers strand (Matt, 2026-12-29: "not
   * 100% subject isolation"): the pattern step, the victory
   * ledger and the top-right counter are ONE shared session
   * across every Solve page, so this page hosts the same
   * PowerTen instance the Solve pages host, over the same
   * session key their controllers compute — no copy of the
   * board, the ledger or the celebration exists here. The
   * arithmetic journey is simply never presented on this
   * page; word wins settle into the shared session at the
   * party (showParty), and the pattern step that follows a
   * counted win is presented and left through the shared
   * pattern entry (quest-pattern-entry.js), exactly as on
   * the Solve pages. The word rotation lives outside the
   * shared session and is never touched by an interlude. */
  function patternParentConfig() {
    if (!window.QuestProfiles) return null;
    return window.QuestProfiles.loadConfig(location.pathname).config;
  }
  var patternHost = null;
  var patternEntryUi = null;
  var patternVisitDue = false;
  var patternInVisit = false;
  if (window.PowerOfTen && window.QuestProfiles && window.QuestPatternEntry) {
    patternHost = window.PowerOfTen.create(
      document.querySelector('.eqbar'), 'addition', {
        gentle: false,
        sessionKey: 'counting-worlds:' +
          window.QuestProfiles.storageKeyFor(location.pathname) + ':default',
        engine: window.AdditionEngine || null,
        engines: {
          addition: window.AdditionEngine || null,
          cancellation: window.CancellationEngine || null
        },
        enabledOperations: function () {
          var config = patternParentConfig();
          if (!config || config.needsResolution || !config.modes.guided) return [];
          return window.QuestProfiles.enabledOperations(config);
        },
        range: function () {
          var config = patternParentConfig();
          return config ? config.range : { lower: 0, upper: 20 };
        },
        guidedEnabled: function () {
          var config = patternParentConfig();
          return !!config && !config.needsResolution && !!config.modes.guided;
        },
        mentalAnswer: function () {
          var config = patternParentConfig();
          return !!config && window.QuestProfiles
            .effectiveIndependentAnswers(config, 'default');
        },
        canStartChoice: function () { return true; },
        soundOn: function () { return soundOn; },
        reducedMotion: reducedMotion
      });
    /* The pattern entry's controller slots (patternEntry /
     * solved / the prediction control) belong to the Solve
     * controllers' solving state, which this page does not
     * have; the visit state here is patternInVisit above,
     * and refreshProfile has nothing profile-driven to
     * repaint — the host reads the parent configuration live
     * through its hooks on every call. */
    patternEntryUi = window.QuestPatternEntry.create({
      getPowerTen: function () { return patternHost; },
      refreshProfile: function () {},
      getCelebrateBanner: function () { return $('celebrate-banner'); },
      getCheerEl: function () { return $('cheer'); },
      getNewMysteryBtn: function () { return $('new-mystery'); },
      getNormalMysteryBtn: function () { return null; },
      setPatternEntry: function () {},
      setSolved: function () {},
      updatePredictionControl: function () {}
    });
  }
  /* Warm the active words' canonical chant clips ahead of
   * play (the math sprites' pattern): only the rotation's
   * three active words, never the whole bank. */
  if (voices && voices.warm) {
    voices.warm(rotation.active.map(function (w) { return w.id; }));
  }
  var stats = { encounters: 0, firstTaps: 0, nakedReads: 0 };

  /* ---------- encounter state ---------- */
  var cur = null; // {id, stage, word, pos, letterIdx, clean, wrong:Set, nakedStage}
  /* The keyboard surface and its case machine live in
   * reading-keyboard.js: the board's rendered state is a pure
   * reflection of the encounter state above, re-derived there
   * after every change and every rebuild. */
  var kb = window.ReadingKeyboard.create({
    $: $, el: el, W: W,
    cur: function () { return cur; },
    currentTarget: function () { return currentTarget(); },
    onPick: function (btn, g) { onPick(btn, g); },
    speakName: speakName
  });

  function targetPos(entry) {
    var len = W.wordById(entry.id).units.length;
    if (entry.stage === 1) return 0;
    if (entry.stage === 2) return len - 1;
    return Math.floor(len / 2); // stage 3: middle
  }

  function show(section) {
    ['encounter', 'naked'].forEach(function (id) { $(id).hidden = id !== section; });
    document.body.classList.toggle('wq-naked', section === 'naked');
    $('chant-replay').hidden =
      !(section === 'encounter' && MODE === 'encoding' && !!cur);
  }

  /* ---------- session state, as data ----------
   * The grown-up corner is GONE from the page (Matt, 2026-12-28):
   * these builders format live state as text for the suites. */
  function statText() {
    return 'Mode: ' + MODE +
      ' · Scenario: ' + spec.scenario +
      ' · Encounters completed: ' + stats.encounters +
      ' · First-tap completions: ' + stats.firstTaps +
      ' · Naked reads: ' + stats.nakedReads;
  }
  function rotationText() {
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-taps ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  }
  function logText() { return rotation.log.slice(-14).join('\n'); }
  window.ReadingQuest.chantText = function () { return lastChant; };
  window.ReadingQuest.statText = statText;
  window.ReadingQuest.rotationText = rotationText;
  window.ReadingQuest.logText = logText;

  /* ---------- the question, as an equation ----------
   * One renderer for every encounter kind, painting into the
   * shared .equation element: known letters stand as plain spans,
   * the asked-for unit is the equation's own dashed ? box (.q),
   * later units in a whole-word encounter wait as ? boxes, and a
   * completed word reveals its answer in the box (.q.revealed).
   * Decoding paints its own spans into the same element. */
  function renderEquation(revealed) {
    var host = $('word-equation');
    host.textContent = '';
    if (!cur) return;
    var target = cur.stage === 5 ? -1
      : cur.stage === 4 ? cur.pos
      : targetPos({ id: cur.id, stage: cur.stage });
    cur.word.units.forEach(function (u, i) {
      var filled = cur['filled' + i] || '';
      var span;
      if (i === target && !revealed) {
        span = el('span', 'q', filled + '?'.repeat(u.g.length - filled.length));
      } else if (i === target && revealed) {
        span = el('span', 'q revealed', filled || u.g);
      } else if (cur.stage === 4 && i > cur.pos) {
        span = el('span', 'q', '?'.repeat(u.g.length));
      } else {
        span = el('span', null, filled || u.g);
      }
      host.appendChild(span);
    });
    host.setAttribute('aria-label', 'Word: ' + cur.word.word +
      (target >= 0 && !revealed ? ' — find the missing letter' : ''));
    if (alpha) alpha.renderLine();
  }

  /* ---------- normal encounter ---------- */
  function startEncounter(id) {
    var entry = rotation.entry(id);
    if (!entry) { nextTurn(); return; }
    if (entry.stage === 5) { window.ReadingNaked.start(nakedShared(), id); return; }
    if (MODE === 'decoding') { window.ReadingDecode.start(decodeShared(), entry); return; }
    var word = W.wordById(id);
    cur = { id: id, stage: entry.stage, word: word,
      pos: entry.stage === 4 ? 0 : targetPos(entry), letterIdx: 0,
      clean: true, wrong: {}, locked: {}, complete: false,
      choicesShown: false, liveFor: null, liveSet: null };
    show('encounter');
    hideCelebration();
    $('decode-zone').hidden = true;
    $('pic-zone').hidden = false;
    $('scaffold-pic').hidden = true;
    $('pic-use').setAttribute('href', '#' + word.pic);
    $('captions').textContent = '';
    renderEquation(false);
    playChant();
  }

  function currentTarget() { return cur.word.units[cur.pos].g.charAt(cur.letterIdx || 0); }

  function playChant() {
    // Spoken only: the chant's text is recorded as data (lastChant), never rendered.
    lastChant = W.chantDisplay(cur.word, cur.pos);
    $('trio-zone').hidden = true;
    if (session.skipChant) {
      session.skipChant = false;
      kb.reveal();
      return;
    }
    runChant(++chantToken, true);
  }

  /* The chant, spoken. No start gate: an attempt that never
   * begins stays pending, and the FIRST TAP ANYWHERE plays
   * it (below) — no "tap to start" element, ever. */
  var pendingChant = null;
  /* The one chant dispatch: the voices module's clip chant —
   * canonical clips, or a visual-only settle when the module
   * is absent or the word has no verified clips. The chant
   * has no device-speech path (retired 2026-12-28). */
  function chantWith(token, word, pos, done, begin) {
    if (voices && voices.speakChantFor) {
      voices.speakChantFor(token, word, pos, done, begin);
    } else { begin(); done(); }
  }
  /* The correct answer's dispatch, the chant dispatch's
   * sibling: the voices module's correct response (the
   * greater praise, then the word's own sequence) — clips,
   * or a visual-only settle when the module is absent or
   * the word has no verified clips. */
  function correctWith(token, word, pos, done, begin, onstep) {
    if (voices && voices.speakCorrectResponse) {
      voices.speakCorrectResponse(token, word, pos, done, begin, onstep);
    } else { begin(); done(); }
  }
  /* The rival tap's answer, both operations: the voices module's
   * canonical rival response (praise, then the rival word's own
   * chant) — clips or silence, never the retired rival line. */
  function playRivalResponse(rivalId) {
    if (voices && voices.speakRivalResponse) {
      voices.speakRivalResponse(chantToken, rivalId, null, null);
    }
  }
  function runChant(token, armWatchdog, keepBoard) {
    var started = false, done = false;
    var finish = function () {
      done = true;
      if (token !== chantToken) return;
      pendingChant = null;
      // A replay's finish leaves the board exactly as it
      // stands; only a chant whose choices never appeared
      // reveals them.
      if (!keepBoard || !cur.choicesShown) kb.reveal();
    };
    var begin = function () {
      started = true;
      // The narration-begins fade, the twins' own discipline:
      // the opening song yields the moment the chant starts.
      party.fadeOpening();
    };
    chantWith(token, cur.word, cur.pos, finish, begin);
    if (!armWatchdog) return;
    setTimeout(function () {
      if (started || done || token !== chantToken) return;
      // Never began: wait for the first tap to play it.
      pendingChant = { token: token };
    }, 1200);
  }
  document.addEventListener('pointerdown', function () {
    if (!pendingChant || !cur) return;
    var token = pendingChant.token;
    pendingChant = null;
    if (token !== chantToken) return;
    runChant(token, false);
  });

  /* There is no chant skip (Matt, 2026-12-28): only the Next
   * button skips, and Next belongs to the completed word; the
   * sound toggle covers the rest. The watchdog and first-tap
   * replay above are rescues, not controls, and stay. */
  /* Hear again is AUDIO ONLY (Matt, 2026-12-29): it replays
   * the chant and touches nothing else — no re-render, no
   * re-roll, no state change beyond the chant token that
   * supersedes the old audio. The keyboard's state is the
   * encounter's, and listening again cannot lose it. (The
   * replay's finish still reveals the choices when they
   * never appeared — a chant first tapped mid-play.) */
  $('chant-replay').addEventListener('click', function () {
    if (!cur || MODE !== 'encoding') return;
    lastChant = W.chantDisplay(cur.word, cur.pos);
    runChant(++chantToken, true, true);
  });

  function onPick(btn, letter) {
    if (btn.disabled) return;
    var wasUpper = kb.takeUpper(); // a pick consumes the one-shot, never Caps
    if (letter === currentTarget()) {
      cur['filled' + cur.pos] = (cur['filled' + cur.pos] || '') +
        (wasUpper ? letter.toUpperCase() : letter);
      if (cur['filled' + cur.pos].length < cur.word.units[cur.pos].g.length) {
        cur.letterIdx++;
        renderEquation(false);
        kb.reveal();
      } else if (cur.stage === 4 && cur.pos < cur.word.units.length - 1) {
        cur.pos++; cur.letterIdx = 0;
        renderEquation(false);
        playChant();
      } else {
        renderEquation(true); // the finished word, revealed in its box
        completeEncounter(false);
      }
    } else {
      cur.clean = false;
      cur.locked[letter] = true; // state: any re-render keeps this key locked
      if (cur.rival && letter === cur.rival.rivalLetter) {
        // A wrong pick that still teaches a true fact: the
        // rival's moment is this tap (praise + its own chant).
        playRivalResponse(cur.rival.rivalId);
      } else {
        speakName(letter); // minimal feedback: the letter's name, softly
      }
    }
    kb.syncMods();
    kb.syncState();
  }

  function completeEncounter(nakedConverted) {
    if (cur.complete) return; // one completion per encounter
    var firstTap = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstTap, naked: false });
    stats.encounters++;
    if (firstTap) stats.firstTaps++;
    /* The board settles NOW, not when the party presents:
     * the praise and the sequence take seconds, and the
     * finished board is inert under them (cur.complete is
     * encounter state; the keyboard module derives the
     * muted, disabled look from it) — no pick can land
     * twice, or at all, while the word is being celebrated. */
    cur.complete = true;
    kb.syncState();
    /* The correct answer's spoken moment (Matt, 2026-12-29):
     * the greater praise, then the word's own sequence, and
     * only when it ends does the party present — the
     * celebration follows the sequence, never under it.
     * (Encoding's chant sounds before the answer, so this
     * completion sequence is new here: the symmetric half
     * of decoding's reward, one shape for both operations.) */
    correctWith(++chantToken, cur.word, cur.pos, function () {
      showParty(cur.word, firstTap, events, nakedConverted);
    }, function () { party.fadeOpening(); });
  }

  /* The decoding module's window into this controller: the
   * shared machinery both operations run on (one source),
   * handed over at the start of every decode encounter. */
  function decodeShared() {
    return { W: W, $: $, el: el, mode: MODE, targetPos: targetPos,
      speakSound: speakSound, speakBlend: speakBlend, show: show,
      syncMods: function () { kb.syncMods(); },
      syncKeyboardState: function () { kb.syncState(); },
      playRivalResponse: playRivalResponse,
      noteChant: function (text) { lastChant = text; },
      playCorrectFor: function (word, pos, done, onstep) {
        correctWith(++chantToken, word, pos, done,
          function () { party.fadeOpening(); }, onstep);
      },
      displayCase: function (g) { return kb.displayCase(g); },
      showParty: showParty,
      hideCelebration: hideCelebration,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; },
      takeSkipTrace: function () {
        var v = session.skipTrace; session.skipTrace = false; return v;
      } };
  }

  function nakedShared() {
    return { W: W, $: $, show: show,
      noteChant: function (text) { lastChant = text; },
      renderEquation: renderEquation, playChant: playChant,
      showParty: showParty, hideCelebration: hideCelebration,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * Completion never leaves the screen she is on, and it never
   * mentions the rival (Matt, 2026-12-28): the rival's moment
   * is its tap, in both operations. No visible celebratory
   * words at all — the cheer stays empty and hidden, as on the
   * Solve pages — and no spoken line either: the party's
   * sound is the shared celebration song, via the hook. */
  function showParty(word, firstTap, events, nakedRead) {
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    /* Pattern in the mix: this completion is a counted win in
     * the SHARED Solve session, settled here at the one choke
     * point every completion — either operation, the naked
     * capstone — already funnels through. The win records in
     * the shared victory ledger (the top-right counter counts
     * it exactly as it counts a Solve win), the standing
     * pattern stash lands on it, and a completing landing
     * makes this party the pattern celebration, presented by
     * the shared celebration below. The pattern step that
     * follows the win is owed to the Next handler. */
    var patternCompletion = null;
    if (patternHost) {
      patternCompletion = patternHost.settleSharedWin('star').completion;
      patternVisitDue = patternHost.patternVisitDue();
    }
    if (nakedRead) {
      $('said-btn').disabled = true; $('notyet-btn').disabled = true;
      $('mic-btn').disabled = true;
    } else {
      // The finished board goes inert under its celebration —
      // as encounter STATE (cur.complete), so the board's
      // disabled, muted look is re-derived by the keyboard
      // module on every later render, Hear again included,
      // and Next is the one live thing on the board.
      if (cur) cur.complete = true;
      kb.syncState();
    }
    party.fadeOpening();
    presentCelebration(patternCompletion);
  }

  $('new-mystery').addEventListener('click', function () {
    if (patternInVisit) {
      /* Leaving the pattern screen settles the visit through
       * the shared door the Solve pages leave it by; the word
       * rotation then resumes exactly where it left off — the
       * interlude never touches it. (The controllers clear
       * the pattern-entry phase in their newProblem; the next
       * encounter is this page's, so the clear lives here.) */
      patternInVisit = false;
      patternEntryUi.openContinuation('');
      document.body.classList.remove('pattern-entry');
      hideCelebration();
      nextTurn();
      return;
    }
    hideCelebration();
    /* The pattern step follows every counted win — its
     * cadence in Solve, unchanged: when the last completion
     * planned a visit, Next presents it (the shared pattern
     * entry over the same shared session) instead of the
     * next word, and the encounter sections step aside. */
    if (patternVisitDue && patternEntryUi &&
        patternEntryUi.showPatternEntry()) {
      patternVisitDue = false;
      patternInVisit = true;
      $('encounter').hidden = true;
      $('naked').hidden = true;
      $('chant-replay').hidden = true;
      return;
    }
    patternVisitDue = false;
    nextTurn();
  });

  /* Every encounter opens with the app's opening song, attempted
   * through the shared transport the way Solve's startExerciseSong
   * attempts it: scoped to this turn's exercise id, so the song
   * sounds once per encounter and the chant fades it. */
  var turnSeq = 0;
  function nextTurn() {
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (voices && voices.warm) {
      voices.warm(rotation.active.map(function (w) { return w.id; }));
    }
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    startEncounter(pick.id);
    party.playOpening('wq-' + (++turnSeq) + '-' + pick.id);
  }

  /* ---------- the initial gate ----------
   * The page starts behind the static initial-presentation gate
   * (.quest-initializing + inert .page), like every quest page;
   * the controller releases it as it renders the first activity. */
  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the first exercise ----------
   * No start gate: entering lands directly on the first
   * exercise; the scenario's seeded case state applies as it
   * opens. */
  if (alpha) window.addEventListener('resize', alpha.renderLine);
  updateSoundToggle();
  party.warmJingles();
  kb.seed(session.startShift, session.startCaps);
  nextTurn();
  releaseGate();
})();
