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
 * from canonical recordings for the whole bank
 * (reading-voices.js: verified clips, canonical-or-silent —
 * the chant has no device-voice channel); it is spoken only,
 * never displayed; the shared jingles play through the
 * shared QuestAudio transport (word-quest-celebration.js).
 *
 * No device voice speaks for a KEY either: the key taps
 * (letter sounds in both operations — a tap only hears,
 * under the separate-submit model; the names are the minor
 * keys' and the submits') and the stage-4 blend run on the
 * canonical letter clips (reading-voices.js vouches) — an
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
   * The shared Solve toggle (solve-sound.js): the app's
   * sound-button contract; the state is this session's
   * only — nothing is stored. */
  var soundToggle = window.SolveSound.create({
    button: function () { return $('sound-toggle'); },
    voices: function () { return voices; },
    party: function () { return party; }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  /* The praise chain declared to the shared commit contract (solve-party.js). */
  function praiseChain(word, pos, onstep, picked) { return function (done) { correctWith(++chantToken, word, pos, done, function () { party.fadeMusic(); }, onstep, picked); }; }
  /* The last chant's string, kept as DATA only (spoken, never
   * shown — Matt, 2026-12-28): how the suites observe it. */
  var lastChant = '';
  /* The per-key speech doors: letter NAMES (the minor
   * keys' taps, a wrong submit's feedback and the correct
   * submits nothing follows), letter SOUNDS (both
   * operations' key taps: a tap only hears), whole WORDS
   * (decoding's picture taps) and the stage-4 blend —
   * canonical clips through the voices module, or silence.
   * A correct submit that sets a plan off speaks its name
   * as that plan's lead instead — see reading-submit.js.
   * And every door here takes its OWN token (++), like
   * every speech start: riding the live chant token made
   * the tap share whatever was stepping, and the channel's
   * same-token guard swallowed it whole (device,
   * 2026-12-29). */
  function speakLetter(kind, key) {
    if (voices && voices.speakLetter) {
      voices.speakLetter(++chantToken, kind, key, null, null, null);
    }
  }
  function speakName(letter) { speakLetter('name', letter); }
  function speakSound(sound) { speakLetter('sound', sound); }
  /* A decoding picture tap hears its word (its own token). */
  function speakWordClip(id) {
    if (voices && voices.speakWord) {
      voices.speakWord(++chantToken, id, null, null);
    }
  }
  function speakBlend(wordObj) {
    if (voices && voices.speakBlend) {
      voices.speakBlend(++chantToken, wordObj, null, null);
    }
  }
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
    soundOn: soundOn, stopSpeech: stopSpeech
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
   * the binding's cancel, and any in-flight speech on the
   * chant channel (a Hear again replay, a correct or rival
   * sequence) through the page's one speech stopper — so the
   * next thing framed starts clean, whichever control started
   * the audio and whichever destination Next leads to (the
   * pattern visit included). The same stopSpeech stands at
   * startEncounter's head: a new encounter's framing begins
   * silent of the old one by construction, not by each
   * caller's memory. Pagehide and mute already perform this
   * same pair of duties; the advance was the door missing it. */
  function stopForAdvance() {
    stopSpeech();
    hideCelebration();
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
  /* The chant's alternating voices (reading-voices.js) are part
   * of the game itself: every session's chants run through them. */
  var voices = window.ReadingVoices ? window.ReadingVoices.create({
    soundOn: soundOn,
    chantToken: function () { return chantToken; },
    report: function (info) { window.ReadingQuest.chantVoices = info; }
  }) : null;
  /* The alphabet line (reading-alpha.js): created for every
   * session; it paints only over a completed word. */
  var alpha = window.ReadingAlpha ? window.ReadingAlpha.create({
    $: $, el: el, cur: function () { return cur; },
    mode: function () { return MODE; } }) : null;
  var rotation = session.rotation;
  /* ---------- the shared Solve session: Pattern in the mix ----------
   * The page's binding to the shared session's Pattern
   * strand lives in word-quest-pattern.js (the host over
   * the shared session, the win settlement, the pattern
   * entry): word completions settle there at the party,
   * and the pattern step that follows a counted win is
   * presented and left through it from the Next handler
   * below. Absent the binding, the page plays as before. */
  /* The encounter sections, stepped aside for a pattern
   * visit and restored exactly as they stood: which sections
   * are up is encounter state, so the restore is verbatim. */
  var encounterAside = null;
  function setEncounterAside(aside) {
    var ids = ['encounter', 'naked', 'chant-replay'];
    if (aside) {
      encounterAside = ids.map(function (id) { return $(id).hidden; });
      ids.forEach(function (id) { $(id).hidden = true; });
    } else if (encounterAside) {
      ids.forEach(function (id, i) { $(id).hidden = encounterAside[i]; });
      encounterAside = null;
    }
  }
  var patternHost = window.WordQuestPattern ? window.WordQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: reducedMotion,
    /* The strip Undo's return visit (Count's page contract):
     * available while an encounter of this page's own is in
     * progress; the encounter steps aside for it as it stood,
     * and leaving it resumes that encounter (Next, below). */
    returnAvailable: function () {
      return !!cur && !cur.complete;
    },
    onReturnVisit: function () { setEncounterAside(true); }
  }) : null;
  /* Warm the active words' canonical chant clips ahead of
   * play (the math sprites' pattern): only the rotation's
   * three active words, never the whole bank. */
  if (voices && voices.warm) {
    voices.warm(rotation.active.map(function (w) { return w.id; }));
  }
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

  var seatSection = null; // the section show() last stood up
  function show(section) {
    ['encounter', 'naked'].forEach(function (id) { $(id).hidden = id !== section; });
    document.body.classList.toggle('wq-naked', section === 'naked');
    seatSection = section;
    /* The seat renders from the shared arrival controls'
     * one phase state (solve-framing.js, via the arrival
     * binding): this page's seatApplies dep below carries
     * the rule this line used to write by hand — the seat
     * belongs to an encoding encounter, nothing else. */
    if (arrival) arrival.renderSeats();
  }

  /* ---------- session state, as data ----------
   * The grown-up corner is GONE from the page (Matt, 2026-12-28):
   * the builders live with the session module (reading-session.js). */
  var stateText = window.ReadingSession.stateText({
    mode: MODE, scenario: spec.scenario, stats: stats, rotation: rotation });
  window.ReadingQuest.chantText = function () { return lastChant; };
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
      if (i === target && !revealed) {
        span = boxedSpan('q', filled + '?'.repeat(u.g.length - filled.length));
        if (cur.preview) window.ReadingSubmit.paintPreview(el, span, cur.preview, filled, u);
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
   * reading-chant.js owns it — the framing gate, the first-tap
   * rescue, Hear again, and the encounter's opening-song
   * attempt. The chant token and the chant's text stay here,
   * shared with the letter speech and the decode/naked
   * windows, and reach it through these accessors. */
  var chant = window.ReadingChant.create({
    words: W, session: session, kb: kb, voices: voices, party: party,
    token: function () { return chantToken; },
    bumpToken: function () { return ++chantToken; },
    noteChant: function (text) { lastChant = text; },
    current: function () { return cur; },
    mode: function () { return MODE; },
    /* The arrival owns the speech button until the session
     * begins (the Start handoff, either mode), read live. */
    arrivalPress: function () { return !!(arrival && arrival.press()); },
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
     * follows the sequence, never under it. (Encoding's
     * chant sounds before the answer, so this completion
     * sequence is the symmetric half of decoding's reward.)
     * The completing submit's letter NAME leads the sequence
     * (no silent submits): composed into the plan itself, so
     * it sounds first and the praise follows it — a name
     * spoken beside the plan would be cut by the plan's own
     * chain replacement before it could sound. And the
     * ending still reports a cut: if a press cut this
     * sequence, the party it lands is the interrupted,
     * songless kind. */
    solveParty.celebrateCommitted({ exerciseId: 'wq-' + cur.id, praise: praiseChain(cur.word, cur.pos, null, pickedLetter),
      present: function (interrupted) { showParty(cur.word, firstSubmit, events, nakedConverted, interrupted); } });
  }

  /* The decoding module's window into this controller: the
   * shared machinery both operations run on (one source). */
  function decodeShared() {
    return { W: W, $: $, el: el, mode: MODE, targetPos: targetPos,
      speakSound: speakSound, speakBlend: speakBlend, speakWord: speakWordClip,
      show: show,
      syncMods: function () { kb.syncMods(); },
      syncKeyboardState: function () { kb.syncState(); },
      syncSubmit: function () { submitButton.sync(); },
      playRivalResponse: playRivalResponse,
      noteChant: function (text) { lastChant = text; },
      playCorrectFor: function (word, pos, done, onstep) {
        solveParty.celebrateCommitted({ exerciseId: 'wq-' + word.id, praise: praiseChain(word, pos, onstep),
          present: function (interrupted) { if (done) done(interrupted); } });
      },
      displayCase: function (g) { return kb.displayCase(g); },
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

  /* The unified handoff, one door for both Next paths below:
   * the shared plan (solve-session.js) may hand the session to
   * a math turn, carrying the rotation snapshot with it. */
  function trySolveHandoff() {
    var ops = window.WordQuestSettings ? WordQuestSettings.read().operations : null;
    return !!(window.SolveSession && SolveSession.advanceFrom('words', {
      snapshot: rotation.snapshot(), wordOps: ops, wordMode: MODE }));
  }

  $('new-mystery').addEventListener('click', function () {
    if (patternHost && patternHost.inVisit()) {
      /* Leaving the pattern screen settles the visit through
       * the shared door the Solve pages leave it by. A return
       * visit is the exception: it resumes the encounter it
       * belongs to (Count resumes its exercise the same way) —
       * no rotation advance, no handoff; the banner closes. */
      var wasReturn = patternHost.leaveVisit() === 'return';
      stopForAdvance();
      if (wasReturn) {
        hideCelebration();
        setEncounterAside(false);
        patternHost.presentExercise();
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
      if (trySolveHandoff()) return;
      nextTurn();
      return;
    }
    stopForAdvance();
    /* The pattern step follows every counted win — its
     * cadence in Solve, unchanged: when the last completion
     * planned a visit, Next presents it (the shared pattern
     * entry over the same shared session) instead of the
     * next word, and the encounter sections step aside. */
    if (patternHost && patternHost.presentVisit()) {
      $('encounter').hidden = true;
      $('naked').hidden = true;
      $('chant-replay').hidden = true;
      return;
    }
    if (patternHost) patternHost.clearDue();
    /* The same handoff at the plain boundary. */
    if (trySolveHandoff()) return;
    nextTurn();
  });

  function nextTurn() {
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (voices && voices.warm) {
      voices.warm(rotation.active.map(function (w) { return w.id; }));
    }
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    startEncounter(pick.id);
    chant.openEncounter(pick.id);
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

  var arrival = window.WordArrival ? window.WordArrival.create({
    $: $, session: session, party: party, nextTurn: nextTurn,
    current: function () { return cur; }, mode: function () { return MODE; },
    muted: function () { return soundToggle.effectiveMuted(); },
    seatApplies: function () {
      return seatSection === 'encounter' && MODE === 'encoding' && !!cur;
    },
    renderEquation: renderEquation,
    completeEncounter: function (naked, letter) { completeEncounter(naked, letter); }
  }) : null;
  /* A mute change re-renders the seat from the same phase
   * state (the muted rendering is the controls' own). */
  if (arrival) soundToggle.subscribe(function () { arrival.renderSeats(); });

  /* ---------- boot: the arrival (word-arrival.js) deals first ---------- */
  if (alpha) window.addEventListener('resize', alpha.renderLine);
  soundToggle.update();
  party.warmJingles();
  kb.seed(session.startShift, session.startCaps);
  if (arrival) arrival.start(); else nextTurn();
  releaseGate();
})();
