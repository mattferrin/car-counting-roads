/* Word Solve — page controller.
 *
 * A first-class Solve page: words as the subject, so the page
 * wears the app's own chrome, presents its question in the
 * shared equation bar (renderEquation below) and celebrates
 * through the shared QuestCelebration system in the shared
 * banner. What is new stays here and in the reading engine
 * (reading-words/-rotation/-session/-decode.js). No flag, no
 * gate: a /test/ state link seeds the session it names (a
 * test affordance); every other arrival plays the ordinary
 * session. The chant speaks from canonical recordings for
 * the whole bank (reading-voices.js: verified clips,
 * canonical-or-silent — no device-voice channel); it is
 * spoken only, never displayed; the shared jingles play
 * through the shared QuestAudio transport.
 *
 * No device voice speaks for a KEY either: key taps (letter
 * sounds in both operations — a tap only hears, under the
 * separate-submit model) and the stage-4 blend run on the
 * canonical letter clips — an unvouched letter is silent,
 * and this controller initiates no device speech. */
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
   * The shared Solve toggle (solve-sound.js): the app's
   * sound-button contract; the state is this session's
   * only — nothing is stored. */
  var soundToggle = window.SolveSound.create({
    button: function () { return $('sound-toggle'); },
    voices: function () { return voices; },
    party: function () { return party; },
    /* The parent's hard silence gates the toggle by solve-sound.js's own default (parentAllowed). */
    retry: function (reset) { if (wordStage) wordStage.retrySound(reset); },
    hurry: function () { if (wordStage) wordStage.hurrySound(); }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  /* The praise chain declared to the shared commit contract (solve-party.js). */
  function praiseChain(word, pos, onstep, picked) { return function (done) { correctWith(++chantToken, word, pos, done, function () { party.fadeMusic(); }, onstep, picked); }; }
  /* The last chant's string, kept as DATA only (spoken, never
   * shown — Matt, 2026-12-28): how the suites observe it. */
  var lastChant = '';
  /* The per-key speech doors: letter NAMES (the minor
   * keys' taps, a wrong submit's feedback), letter SOUNDS
   * (both operations' key taps: a tap only hears), whole
   * WORDS (decoding's picture taps) and the stage-4 blend —
   * canonical clips through the voices module, or silence.
   * A correct submit that sets a plan off speaks its name
   * as that plan's lead instead — see reading-submit.js.
   * Every door takes its OWN token (++): riding the live
   * chant token made the tap share whatever was stepping,
   * and the channel's same-token guard swallowed it whole
   * (device, 2026-12-29). And every door first yields the
   * music (Matt, 2026-12-31: a tap's sound is intent, a
   * song is ambience — the facade's tap-yield rule, in
   * word-quest-celebration.js): fadeMusic before speaking,
   * songs only, never a speech clip. The chant and the
   * correct response already fade at their begin; these
   * doors were the gap — a settled picture tap sang its
   * word over the closing song. */
  function speakLetter(kind, key) {
    party.fadeMusic();
    if (voices && voices.speakLetter) {
      voices.speakLetter(++chantToken, kind, key, null, null, null);
    }
  }
  function speakName(letter) { speakLetter('name', letter); }
  function speakSound(sound) { speakLetter('sound', sound); }
  /* A decoding picture tap hears its word (its own token). */
  function speakWordClip(id) { party.fadeMusic(); if (voices && voices.speakWord) voices.speakWord(++chantToken, id, null, null); }
  function speakBlend(wordObj) { party.fadeMusic(); if (voices && voices.speakBlend) voices.speakBlend(++chantToken, wordObj, null, null); }
  function stopSpeech() {
    // The page's one speech stopper: token++ and clips stop.
    chantToken++;
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the shared celebration + exit duties ----------
   * Completion presents through QuestCelebration, the app's one
   * celebration system, in the shared banner above the equation;
   * the binding is word-quest-celebration.js, created by the
   * shared Solve party module (solve-party.js), which also
   * performs the exit stop-duties at the pagehide /
   * visibilitychange choke point. The page has no programmatic
   * exits — its destinations are the exit inventory's plain
   * anchors (Back, startup recovery). */
  var solveParty = window.SolveParty.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: soundOn, stopSpeech: stopSpeech, visitJudge: function (handle) { if (wordStage) wordStage.judgeVisitSound(handle); }, visitJudgeClear: function () { if (wordStage) wordStage.judgeClearVisit(); }, onCommit: function () { if (patternHost) patternHost.noteCommitted(); }, songMuted: function () { return soundToggle.effectiveMuted(); }, songHardMuted: function () { return soundToggle.hardMuted(); }, songUnmute: function () { soundToggle.unmuteOrRecover(); }
  });
  var party = solveParty.party;
  var reducedMotion = solveParty.reducedMotion;
  function hideCelebration() { solveParty.hideCelebration(); }
  function presentCelebration(patternCompletion, quietSong) {
    party.present(patternCompletion,
      quietSong ? { quietSong: true } : null);
  }
  /* The advance stop (Matt, 2026-12-29, generalised from his
   * Hear again → Next case): advancing cancels WHATEVER audio
   * is playing — the celebration's song and visuals through
   * the binding's cancel, and any in-flight chant-channel
   * speech through the page's one speech stopper — so the
   * next thing framed starts clean, whichever control started
   * the audio and whichever destination Next leads to (the
   * pattern visit included). The same stopSpeech stands at
   * startEncounter's head, by construction. Pagehide and mute
   * already perform this pair of duties; advance was missing. */
  function stopForAdvance() {
    stopSpeech();
    hideCelebration();
  }

  /* ---------- placement view (its own scenario, no game) ---------- */
  if (spec.scenario === 'placement') {
    // The REAL games.html, framed with the flag on for the session.
    $('placement').hidden = false;
    $('placement-frame').src = 'games.html#wordQuest=session';
    if (window.SolveStage) window.SolveStage.releaseGate();
    return;
  }

  /* ---------- the operation this session plays ----------
   * A decode* state link opens a DECODING session (Letters →
   * Sounds, encoding's exact inverse); every other link opens
   * encoding. The mode is fixed for the session; a plan-driven
   * arrival (solve-session.js) names its own mode instead. */
  var planArrival = window.SolveSession ? window.SolveSession.wordArrival(spec.scenario) : null;
  var MODE = planArrival ? planArrival.mode
    : spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- rotation + scenario seeding ---------- */
  var session = window.ReadingSession.create(spec, MODE);
  /* A returning word turn resumes the rotation it left with:
   * the plan carried its snapshot across the math visit. */
  if (planArrival && planArrival.snapshot) session.rotation.restore(planArrival.snapshot);
  /* The chant's alternating voices (reading-voices.js). */
  var voices = window.ReadingVoices ? window.ReadingVoices.create({
    soundOn: soundOn,
    chantToken: function () { return chantToken; },
    report: function (info) { window.ReadingQuest.chantVoices = info; },
    onSound: function () { if (wordStage && wordStage.notePlayback) wordStage.notePlayback(); }
  }) : null;
  /* The alphabet line (reading-alpha.js). */
  var alpha = window.ReadingAlpha ? window.ReadingAlpha.create({
    $: $, el: el, cur: function () { return cur; },
    mode: function () { return MODE; } }) : null;
  var rotation = session.rotation;
  /* ---------- the shared Solve session: Pattern in the mix ----------
   * The page's binding to the shared session's Pattern
   * strand lives in word-quest-pattern.js: completions
   * settle there at the party, and the pattern steps — the
   * entry visit at boot, the post-win step — are presented
   * and left through it from the Next handler. */
  /* The encounter sections, stepped aside for a pattern visit
   * and restored as they stood; the seat uses the suspension. */
  var encounterAside = null;
  function setEncounterAside(aside) {
    var ids = ['encounter', 'naked'];
    if (aside) {
      encounterAside = ids.map(function (id) { return $(id).hidden; });
      ids.forEach(function (id) { $(id).hidden = true; });
    } else if (encounterAside) {
      ids.forEach(function (id, i) { $(id).hidden = encounterAside[i]; });
      encounterAside = null;
    }
    if (arrival) arrival.setSuspended(aside);
  }
  var visitAttempt = null; // the visit song's attempt handle, captured at the attempt (the deal's fade clears the transport's current handle; the Ask judge still watches the attempt that stood)
  var patternHost = window.WordQuestPattern ? window.WordQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: reducedMotion,
    visitSong: { attempt: function (key) { visitAttempt = party.playOpeningFresh('visit-' + key); return visitAttempt; },
      stop: function () { party.fadeOpening(); }, playing: function () { return party.openingPlaying(); } },
    soundToggle: soundToggle,
    /* The strip Undo's return visit (Count's page contract):
     * available while an encounter of this page's own is in
     * progress; leaving it resumes that encounter (Next). */
    returnAvailable: function () {
      return !!cur && !cur.complete;
    },
    onReturnVisit: function () { setEncounterAside(true); }
  }) : null;
  /* Warm the active words' canonical chant clips ahead of
   * play (the math sprites' pattern): only the rotation's
   * three active words, never the whole bank. */
  if (voices && voices.warm) voices.warm(rotation.active.map(function (w) { return w.id; }));
  var stats = { encounters: 0, firstSubmits: 0, nakedReads: 0 };
  /* The one completion door (reading-session.js): finishes record through it alone. */
  var recordCompletion = window.ReadingSession.createRecorder(rotation, stats);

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
    onHear: function (btn, g) { encHear.hear(btn, g); },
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
    if (arrival) { arrival.setSuspended(false); arrival.renderSeats(); } // a standing encounter ends any seat suspension
  }

  /* ---------- session state, as data ----------
   * The grown-up corner is GONE from the page (Matt, 2026-12-28):
   * the builders live with the session module (reading-session.js). */
  var stateText = window.ReadingSession.stateText({
    mode: MODE, scenario: spec.scenario, stats: stats, rotation: rotation });
  window.ReadingQuest.chantText = function () { return lastChant; };
  window.ReadingQuest.soundState = function () { return soundToggle.state(); };
  ['statText', 'rotationText', 'logText'].forEach(function (k) { window.ReadingQuest[k] = stateText[k]; });
  /* ---------- the question, as an equation ----------
   * One renderer for every encounter kind: known letters are
   * plain spans, the asked-for unit is the dashed ? box (.q),
   * a completed word reveals its answer in the box
   * (.q.revealed); boxed spans come from the centring module. */
  function boxedSpan(cls, text) { return window.ReadingGlyphCentre ? window.ReadingGlyphCentre.boxed(cls, text) : el('span', cls, text); }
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
      if (i === target && !revealed && u.g.length > 1) {
        appendUnitSeats(host, u, filled);
        return;
      }
      if (i === target && !revealed) {
        span = boxedSpan('q', filled + '?'.repeat(u.g.length - filled.length));
        if (cur.preview) window.ReadingSubmit.paintPreview(el, span, cur.preview);
        host.appendChild(span);
      } else if (i === target && revealed) {
        span = boxedSpan('q revealed', filled || u.g);
      } else if (cur.stage === 4 && i > cur.pos) {
        span = boxedSpan('q', '?'.repeat(u.g.length));
      } else {
        span = el('span', null, filled || u.g);
      }
      host.appendChild(span);
    });
    host.setAttribute('aria-label', 'Word: ' + cur.word.word +
      (target >= 0 && !revealed ? ' — find the missing letter' : ''));
    if (window.ReadingGlyphCentre) window.ReadingGlyphCentre.centreAll(host);
    if (alpha) alpha.renderLine();
  }

  /* The asked multi-letter unit (a digraph — Matt, 2027-01-01):
   * 'sh' is ONE sound but TWO letters, so the unit renders ONE
   * SEAT PER LETTER instead of one box holding both. The letter
   * being asked wears the standard .q box with its '?'; a letter
   * still waiting wears a smaller, neutral seat (.q-wait) with
   * NO question mark yet; a letter already submitted stands
   * plain, banked like any completed letter of the word. The
   * letters are ASKED one at a time — each tap stands its
   * letter in its seat and the '?' moves on — and SUBMITTED
   * together (Matt's amendment, later the same day, reversing
   * his first ruling: the pair is judged once, as one unit —
   * the Count keypad model; the submit door owns the entry
   * and its one judgement). When the unit completes, the
   * revealed render above still shows the whole grapheme in
   * one box: the pair presents as one sound there. */
  function appendUnitSeats(host, u, filled) {
    /* The unit's standing entry (the submit-together
     * amendment): letters entered by taps but not yet
     * submitted stand in their own seats in the preview
     * treatment — the '?' seat is the first seat still
     * empty, and only seats beyond it wait. */
    var entered = cur.entered || [];
    for (var k = 0; k < u.g.length; k++) {
      if (k < filled.length) {
        host.appendChild(el('span', null, filled.charAt(k)));
      } else if (k < filled.length + entered.length) {
        var stood = boxedSpan('q', '');
        window.ReadingSubmit.paintPreview(el, stood,
          entered[k - filled.length]);
        host.appendChild(stood);
      } else if (k === filled.length + entered.length) {
        host.appendChild(boxedSpan('q', '?'));
      } else {
        host.appendChild(boxedSpan('q-wait', '\u00A0'));
      }
    }
  }

  /* ---------- normal encounter ---------- */
  function startEncounter(id) {
    stopSpeech(); // a new encounter's framing begins clean (stopForAdvance)
    var entry = rotation.entry(id);
    if (!entry) { nextTurn(); return; }
    if (entry.stage === 5) {
      window.ReadingNaked.start(nakedShared(), id);
      submitButton.sync(); // a fresh encounter never inherits a preview
      /* The pattern seat (shared host): presented now the
       * encounter stands, so the strip's Undo gate reads
       * this encounter, not the last one. */
      if (patternHost) patternHost.presentExercise();
      return;
    }
    if (MODE === 'decoding') {
      window.ReadingDecode.start(decodeShared(), entry);
      if (patternHost) patternHost.presentExercise();
      return;
    }
    var word = W.wordById(id);
    cur = window.ReadingSession.encounterState(id, entry.stage, word, {
      pos: entry.stage === 4 ? 0 : targetPos(entry), letterIdx: 0 });
    show('encounter');
    hideCelebration();
    $('decode-zone').hidden = true;
    $('pic-zone').hidden = false;
    $('scaffold-pic').hidden = true;
    $('pic-use').setAttribute('href', '#' + word.pic);
    $('captions').textContent = '';
    renderEquation(false);
    submitButton.sync(); // the new encounter's preview is null: submit inert
    /* The pattern seat, as Count seats it: after the
     * encounter stands, before its chant. */
    if (patternHost) patternHost.presentExercise();
    playChant(true);
  }

  function currentTarget() { return cur.word.units[cur.pos].g.charAt(cur.letterIdx || 0); }

  /* ---------- the chant: dispatch, framing, replay ----------
   * reading-chant.js owns it — the first-tap rescue, Hear
   * again, and the deal door. The chant token and the
   * chant's text stay here, shared with the letter speech
   * and the decode/naked windows, through these accessors. */
  var chant = window.ReadingChant.create({
    words: W, session: session, kb: kb, voices: voices, party: party,
    token: function () { return chantToken; },
    bumpToken: function () { return ++chantToken; },
    noteChant: function (text) { lastChant = text; },
    current: function () { return cur; },
    mode: function () { return MODE; },
    /* The arrival's claim on the speech button, read live. */
    arrivalPress: function () { return !!(arrival && arrival.press()); }, stage4Replay: function (done) { if (window.ReadingDecode && window.ReadingDecode.replayGuide) window.ReadingDecode.replayGuide(done); else if (done) done(); },
    judgeEncounter: function (key, handle) { wordStage.judgeEncounterSound(key, handle); },
    seatRender: function () { if (arrival) arrival.renderSeats(); },
    el: $
  });
  var playChant = chant.playChant;
  var chantWith = chant.chantWith;
  var correctWith = chant.correctWith;
  var playRivalResponse = chant.playRivalResponse;

  /* The separate submit (reading-submit.js owns the model):
   * the ✓ button and encoding's commit; the button's press
   * routes by mode — decoding's commit is its module's. */
  var encSubmit = window.ReadingSubmit.createEncodingSubmit({
    cur: function () { return cur; },
    currentTarget: function () { return currentTarget(); },
    speakName: speakName,
    renderEquation: function (revealed) { renderEquation(revealed); },
    reveal: function () { kb.reveal(); },
    playChant: function (frame, nameKey) { playChant(frame, nameKey); },
    completeEncounter: function (letter) { completeEncounter(false, letter); },
    playRivalResponse: playRivalResponse,
    syncKeyboard: function () { kb.syncMods(); kb.syncState(); },
    syncSubmit: function () { submitButton.sync(); }
  });
  var submitButton = window.ReadingSubmit.createButton({
    $: $, seated: true, cur: function () { return cur; },
    /* A multi-letter unit's entry arms the ✓ only when
     * every seat stands filled (the submit-together
     * amendment): a partial pair is never judged. */
    entryLive: function (c) {
      return !!(c.entered && c.word && c.word.units[c.pos] &&
        c.entered.length === c.word.units[c.pos].g.length);
    },
    mode: function () { return MODE; },
    submit: function () {
      if (MODE === 'decoding') { window.ReadingDecode.submit(); return; }
      encSubmit.submit();
    }
  });

  /* A live key's tap only HEARS (the separate-submit model):
   * reading-submit.js owns the hear, the preview's painting, the ✓
   * button and both commits; the keyboard module owns the board's mechanics. */
  var encHear = window.ReadingSubmit.createEncodingHear({
    cur: function () { return cur; },
    speakName: speakName,
    reveal: function () { kb.reveal(); },
    takeUpper: function () { return kb.takeUpper(); },
    letterSound: function (letter) { return W.letterSound(letter); },
    speakSound: speakSound,
    renderEquation: function (revealed) { renderEquation(revealed); },
    syncSubmit: function () { submitButton.sync(); },
    syncMods: function () { kb.syncMods(); },
    syncKeyboardState: function () { kb.syncState(); }
  });

  function completeEncounter(nakedConverted, pickedLetter) {
    if (cur.complete) return; // one completion per encounter
    var firstSubmit = cur.clean;
    var events = recordCompletion(cur.id, { firstSubmit: firstSubmit, naked: false });
    /* The board settles NOW, not when the party presents:
     * the praise and the sequence take seconds, and the
     * finished board is inert under them (cur.complete is
     * encounter state; the keyboard module derives the
     * muted, disabled look from it) — no submit can land
     * twice while the word is being celebrated. */
    cur.complete = true;
    kb.syncState();
    /* The correct answer's spoken moment (Matt, 2026-12-29):
     * the praise, then the word's own sequence, and only
     * when it ends does the party present — the celebration
     * follows the sequence, never under it. The completing
     * submit's letter NAME leads the sequence (no silent
     * submits), composed into the plan itself so it sounds
     * first and the praise follows it — a name spoken beside
     * the plan would be cut by the plan's chain replacement.
     * And the ending still reports a cut: if a press cut
     * this sequence, the party is the interrupted kind. */
    solveParty.celebrateCommitted({ exerciseId: 'wq-' + cur.id, praise: praiseChain(cur.word, cur.pos, null, pickedLetter),
      present: function (interrupted) { showParty(cur.word, firstSubmit, events, nakedConverted, interrupted); } });
  }

  /* A planner premise note, through SolveSession's doors. */
  function plannerPremise(method, id) {
    var S = window.SolveSession;
    if (S && S[method]) S[method]('words', 'decoding', id); }

  /* The decoding module's window into this controller: the
   * shared machinery both operations run on (one source). */
  function decodeShared() {
    return { W: W, $: $, el: el, mode: MODE, targetPos: targetPos,
      speakSound: speakSound, speakBlend: speakBlend, speakWord: speakWordClip, speakInstruction: chant.speakInstruction, speakGuidedTap: chant.speakGuidedTap, speakReplay: chant.speakReplay,
      show: show, renderSeats: function () { if (arrival) arrival.renderSeats(); },
      syncMods: function () { kb.syncMods(); },
      syncKeyboardState: function () { kb.syncState(); },
      syncSubmit: function () { submitButton.sync(); },
      ledger: function () { return window.SolveSubmitLedger.forCur(cur); },
      playRivalResponse: playRivalResponse,
      noteChant: function (text) { lastChant = text; },
      playCorrectFor: function (word, pos, done, onstep) {
        solveParty.celebrateCommitted({ exerciseId: 'wq-' + word.id, praise: praiseChain(word, pos, onstep),
          present: function (interrupted) { if (done) done(interrupted); } });
      },
      displayCase: function (g) { return kb.displayCase(g); },
      /* The planner premises' decoding surface: the servable
       * set (the rotation's active set), shown debts, interest. */
      eligibleIds: function () {
        return rotation.active.map(function (w) { return w.id; }); },
      noteShown: function (id) { plannerPremise('noteShown', id); },
      noteInterest: function (id) { plannerPremise('noteInterest', id); },
      showParty: showParty,
      hideCelebration: hideCelebration,
      recordCompletion: recordCompletion,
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
      showParty: showParty, hideCelebration: hideCelebration, celebrateCommitted: solveParty.celebrateCommitted,
      recordCompletion: recordCompletion,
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
  function showParty(word, firstSubmit, events, nakedRead, interrupted) {
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    /* Pattern in the mix: this completion is a counted win in
     * the SHARED Solve session, settled here at the one choke
     * point every completion — either operation, the naked
     * capstone — already funnels through (the binding in
     * word-quest-pattern.js does the settling: the shared
     * ledger records it, the standing stash lands on it, a
     * completing landing makes this party the pattern
     * celebration). The pattern step that follows the win is
     * owed to the Next handler. */
    var patternCompletion = patternHost ? patternHost.settle() : null;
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
    party.fadeMusic();
    presentCelebration(patternCompletion, !!interrupted);
  }

  /* The unified handoff lives with the Stage wiring (word-stage.js). */

  $('new-mystery').addEventListener('click', function () {
    if (patternHost && patternHost.inVisit()) {
      /* Leaving the pattern screen settles the visit through
       * the shared door the Solve pages leave it by. A return
       * visit is the exception: it resumes the encounter it
       * belongs to (Count resumes its exercise the same way) —
       * no rotation advance, no handoff; the banner closes. */
      var visitKind = patternHost.leaveVisit();
      stopForAdvance();
      if (visitKind === 'entry') { if (arrival) arrival.begin(); return; }
      if (visitKind === 'return') {
        hideCelebration();
        /* The resume rides the Stage: same spec, never re-dealt. */
        stage.resume();
        /* The stop above supersedes any chant in flight —
         * safe for a new encounter, fatal for a resumed one
         * whose current letter's choices never appeared.
         * Re-run this encounter's chant for its current
         * letter (a letter advance's own call); its finish
         * reveals them. Encoding only: decoding and the
         * naked capstone gate nothing on a chant. */
        if (cur && !cur.complete && MODE === 'encoding' &&
            cur.stage !== 5 &&
            cur.liveFor !== cur.pos + ':' + (cur.letterIdx || 0)) {
          playChant(false);
        }
        return;
      }
      /* The visit was this turn's pattern step, so the turn
       * is complete: the handoff gets its chance before the
       * next word. */
      if (wordStage.tryHandoff()) return;
      nextTurn();
      return;
    }
    stopForAdvance();
    /* The pattern step follows every counted win: when the
     * last completion planned a visit, Next presents it
     * instead of the next word, and the encounter sections
     * and the seat step aside for it. */
    if (patternHost && patternHost.presentVisit()) {
      $('encounter').hidden = true;
      $('naked').hidden = true;
      if (arrival) arrival.setSuspended(true);
      return;
    }
    if (patternHost) patternHost.clearDue();
    /* The same handoff at the plain boundary. */
    if (wordStage.tryHandoff()) return;
    nextTurn();
  });

  /* Every turn is dealt through the Solve Stage (word-stage.js):
   * rotation.next() is the only deal, the Stage's commit the only paint. */
  function nextTurn() { return stage.deal(); }

  /* ---------- the Stage wiring (word-stage.js), built before the arrival ---------- */
  var wordStage = window.WordStage.create({
    rotation: rotation, mode: MODE,
    readOps: function () {
      return window.WordQuestSettings ? WordQuestSettings.read().operations : null; },
    warm: function (ids) { if (voices && voices.warm) voices.warm(ids); },
    startEncounter: startEncounter,
    openEncounter: function (id) { chant.openEncounter(id); },
    setEncounterAside: setEncounterAside,
    patternHost: function () { return patternHost; },
    soundToggle: soundToggle, party: party,
    voices: function () { return voices; },
    cur: function () { return cur; },
    wordById: function (id) { return W.wordById(id); },
    targetPos: targetPos });
  var stage = wordStage.stage;

  var arrival = window.WordArrival ? window.WordArrival.create({
    $: $, session: session, party: party, nextTurn: nextTurn,
    beginArrival: function (openingId) { stage.commitArrival(openingId); },
    soundToggle: soundToggle,
    judgeSound: function (opening, stood) { wordStage.judgeArrivalSound(visitAttempt || opening, stood); },
    presentEntryVisit: function () { return patternHost && (!!planArrival || session.holdStart) && patternHost.presentEntryVisit(); },
    seatApplies: function () { return !$('encounter').hidden && !!cur && (MODE === 'encoding' || (MODE === 'decoding' && cur.stage === 4 && !cur.done)); },
    locked: function () { return chant.replayLocked(); },
    current: function () { return cur; }, mode: function () { return MODE; },
    renderEquation: renderEquation,
    completeEncounter: function (naked, letter) { completeEncounter(naked, letter); }
  }) : null;

  /* ---------- boot: the arrival (word-arrival.js) deals first ---------- */
  if (alpha) window.addEventListener('resize', alpha.renderLine);
  soundToggle.update();
  party.warmJingles();
  kb.seed(session.startShift, session.startCaps);
  if (arrival) arrival.start(); else nextTurn();
})();
