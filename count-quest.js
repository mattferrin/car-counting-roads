/* Count Solve — page controller.
 *
 * A first-class Solve page: numbers as the subject, declared
 * to the shared machinery the way Word Solve declares words.
 * It wears the app's own chrome, presents its question in
 * the shared equation bar and celebrates through the shared
 * QuestCelebration binding, with the app's own songs —
 * nothing here has a song, celebration or speech channel of
 * its own. The chant speaks from the canonical number
 * recordings (counting-voices.js, canonical-or-silent — no
 * device voice exists on this page); spoken only, never shown.
 *
 * The session's shape is Solve's own: the exercise, then —
 * after every counted win — the shared session's pattern
 * step, hosted exactly as Word Solve hosts it
 * (count-quest-pattern.js over solve-pattern-host.js). This
 * page carries no pattern presentation of its own: its
 * former fork was removed on Matt's 2026-12-29 verdict.
 *
 * The entry model is Word Solve's: the page boots on any
 * arrival — a well-formed /test/ state link seeds its
 * session; a plan-driven arrival (the one unified Solve
 * session, solve-session.js) names its own operation and
 * carries the counting rotation across the page change;
 * anything else plays the ordinary session the Parental
 * Settings describe. There is no flag.
 */
(function () {
  'use strict';

  var Bank = window.CountingBank;
  var PP = window.PatternPlay;

  var parseScenario = window.CountingSession.parseScenario;
  window.CountingQuest = { parseScenario: parseScenario,
    SCENARIOS: window.CountingSession.SCENARIOS };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* Entry: a validated /test/ state link seeds the session
   * and always wins — it never touches the plan. A plan
   * arrival (the picker's Play, or another Solve page's
   * handoff) carries no fragment, and the plan door names
   * its operation instead. Every other arrival plays the
   * ordinary session (below). */
  function countOpsInForce() {
    var settings = (window.WordQuestSettings && window.WordQuestSettings.read)
      ? window.WordQuestSettings.read() : null;
    return settings && settings.countOperations;
  }
  function ordinarySpec() {
    var ops = countOpsInForce();
    return { scenario: (ops && !ops.encoding && ops.decoding) ? 'decode' : 'fresh' };
  }
  var rawHash = window.location.hash || '';
  var parsedSpec = parseScenario(rawHash,
    window.location.pathname || '');
  var hasStateLink = !!(rawHash && rawHash !== '#' && parsedSpec);
  var planArrival = (!hasStateLink && window.SolveSession)
    ? window.SolveSession.countArrival() : null;
  var spec = hasStateLink ? parsedSpec : planArrival
    ? { scenario: planArrival.mode === 'decoding' ? 'decode' : 'fresh' }
    : parsedSpec || ordinarySpec();

  /* ---------- sound (session only, the shared toggle) ---------- */
  var soundToggle = window.SolveSound.create({
    button: function () { return $('sound-toggle'); },
    voices: function () { return voices; },
    party: function () { return party; }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  var deferQuestion = false; // the arrival turn's question is the arrival module's to run
  var lastChant = ''; // the last chant's string, as DATA (spoken, never shown)
  function stopSpeech() {
    chantToken++;
    endResult(); // a stop ends any tap result: its lock goes with it
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the tap-result lock ----------
   * The lock holds for ONE result only: the correct
   * answer's sequence ("Good job! You're right." + the
   * number's chant). While it plays, the inputs are
   * disabled and the tapped key or chip wears the result
   * emphasis, so the celebration is heard whole; the
   * lock is the sequence's own lifetime, never a fixed
   * delay — it releases from the speech door's done.
   * The pad derives disabled state and emphasis from
   * this one state on every render (the board-done
   * pattern); the decoding chips are synced in place.
   * A WRONG pick never takes it (Matt's near-miss
   * correction, 2026-12-29): its whole feedback is the
   * picked number's name, spoken unlocked through
   * speakWrongName below — every input stays live. */
  var resultLock = null; // { digit } on the pad, { chipEl } in decoding
  var replayLock = false; // Hear again's own lock, for its replay's lifetime
  function beginResult(mark) {
    resultLock = mark;
    syncResultLock();
  }
  function endResult() {
    if (!resultLock) return;
    resultLock = null;
    syncResultLock();
  }
  function syncResultLock() {
    if (cur && cur.decoding) {
      var chips = document.querySelectorAll('.cq-chip');
      Array.prototype.forEach.call(chips, function (chip) {
        chip.disabled = !!resultLock;
        chip.classList.toggle('cq-result',
          !!(resultLock && resultLock.chipEl === chip));
      });
    } else if (cur) {
      buildPad();
    }
    var replay = $('chant-replay');
    if (replay) replay.disabled = !!(resultLock || replayLock);
    /* The entry strip's second seat of the same control
     * (count-quest.html's calculator box) disables in
     * lockstep — one control, two seats, one state. */
    var stripReplay = $('entry-replay');
    if (stripReplay) stripReplay.disabled = !!(resultLock || replayLock);
  }

  /* ---------- wrong-pick feedback ----------
   * A wrong pick's name, tracked only so a later tap
   * that starts no utterance of its own (an intermediate
   * correct digit) can still cut it at the door: every
   * speaking tap supersedes it there by construction,
   * so this flag is the silent tap's cut, nothing more.
   * The generation guards the race where a superseded
   * name's done lands after its replacement started.
   * No input is ever disabled by this. */
  var feedbackGen = 0;
  var feedbackSounding = false;
  function speakWrongName(value) {
    var gen = ++feedbackGen;
    feedbackSounding = true;
    speakDigitName(value, function () {
      if (gen === feedbackGen) feedbackSounding = false;
    });
  }
  function cutFeedback() {
    if (!feedbackSounding) return;
    feedbackGen++;
    feedbackSounding = false;
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the shared celebration + exit duties ---------- */
  var solveParty = window.SolveParty.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: soundOn, stopSpeech: stopSpeech
  });
  var party = solveParty.party;
  var currentTheme = solveParty.currentTheme;
  function hideCelebration() { solveParty.hideCelebration(); }

  /* ---------- the operation this session plays ---------- */
  var MODE = spec.scenario.indexOf('decode') === 0 ? 'decoding' : 'encoding';

  /* ---------- session, voices, pattern ---------- */
  var session = window.CountingSession.create(spec, MODE);
  var rotation = session.rotation;
  /* A returning counting turn resumes the rotation it left
   * with (the word page's restore, verbatim). */
  if (planArrival && planArrival.snapshot) {
    rotation.restore(planArrival.snapshot);
  }
  var voices = window.CountingVoices ? window.CountingVoices.create({
    soundOn: soundOn,
    chantToken: function () { return chantToken; },
    report: function (info) { window.CountingQuest.chantVoices = info; }
  }) : null;
  if (voices && voices.warm) voices.warm();
  var stats = { encounters: 0, firstTaps: 0 };
  var exercisesDone = 0;

  /* ---------- the shared Solve session: Pattern in the mix ----------
   * The page's binding to the shared session's Pattern
   * strand lives in count-quest-pattern.js (the host over
   * the shared session, the win settlement, the pattern
   * entry): counting completions settle there at the party,
   * and the pattern step that follows a counted win is
   * presented and left through it from the Next handler
   * below. Absent the binding, the page plays as before. */
  var patternHost = window.CountQuestPattern ? window.CountQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: solveParty.reducedMotion,
    /* The strip Undo's return visit: available while one of
     * this page's own exercises is in progress, and the
     * encounter steps aside for it exactly as it does for a
     * post-win visit. Leaving it resumes this exercise. */
    returnAvailable: function () {
      return !!cur && !cur.complete;
    },
    onReturnVisit: function () {
      $('encounter').hidden = true;
      $('chant-replay').hidden = true;
    }
  }) : null;

  /* ---------- the session arrival (count-arrival.js) ----------
   * The first turn's framing: song, then question, then input,
   * through the shared framing gate; later turns never see it. */
  var arrivalDone = false;
  var arrival = window.CountArrival ? window.CountArrival.create({
    $: $, party: party,
    hold: spec.scenario === 'arrival' ? 'song'
      : spec.scenario === 'arrival-question' ? 'question' : null,
    mode: function () { return MODE; },
    openingId: function () { return 'cq-arrival-' + (cur ? cur.id : '0'); },
    runQuestion: function (done) { runArrivalQuestion(done); },
    setInput: function (open) { setArrivalInput(open); },
    stopSpeech: stopSpeech
  }) : null;
  /* The arrival's question: the encounter's own opening
   * utterance (see count-arrival.js for the sequence). */
  function runArrivalQuestion(done) {
    if (!cur) { done(); return; }
    if (MODE === 'decoding') {
      if (cur.stage <= 2) speakDigitName(cur.value, done);
      else done();
      return;
    }
    if (cur.stage <= 3) playChant(done);
    else { lastChant = ''; done(); }
  }
  function setArrivalInput(open) {
    var zone = MODE === 'decoding' ? 'decode-zone' : 'digit-zone';
    $(zone).hidden = !open;
  }

  /* The chant's voices alternate per encounter, the word
   * chant's discipline: this encounter's whole number speaks
   * in voice A, its counted steps in voice B. */
  var encountersStarted = 0;
  function voiceA() { return encountersStarted % 2 === 0 ? 'boy' : 'girl'; }
  function voiceB() { return voiceA() === 'boy' ? 'girl' : 'boy'; }

  var carGroup = window.CountingCars.create({
    el: el, theme: currentTheme }).carGroup;

  /* ---------- session state, as data (for the suites) ---------- */
  window.CountingQuest.chantText = function () { return lastChant; };
  window.CountingQuest.statText = function () {
    return 'Mode: ' + MODE +
      ' · Scenario: ' + spec.scenario +
      ' · Encounters completed: ' + stats.encounters +
      ' · First-tap completions: ' + stats.firstTaps +
      ' · Exercises done: ' + exercisesDone;
  };
  window.CountingQuest.rotationText = function () {
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-taps ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('resting: ' + (rotation.resting.map(function (w) {
      return w.id; }).join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  };
  window.CountingQuest.arrivalState = function () {
    return arrival ? arrival.state() : 'none'; };
  window.CountingQuest.patternText = function () {
    var state = patternHost ? patternHost.sessionState() : null;
    var a = PP.analyze(state && state.patternPlay
      ? state.patternPlay : PP.createState());
    return 'icons: ' + (a.icons.join(', ') || '—') +
      ' · proposal: ' + (a.proposal ? a.proposal.core.join(', ') : '—') +
      ' · stash: ' + (a.stash || '—') +
      ' · cycles: ' + a.completedCycles;
  };

  /* ---------- views ---------- */
  function show(section) {
    $('encounter').hidden = section !== 'encounter';
    $('chant-replay').hidden = !(section === 'encounter' &&
      MODE === 'encoding' && !!cur);
  }

  /* ---------- encounter state ---------- */
  var cur = null;

  /* The chant dispatch: the voices module's clip chant —
   * canonical recordings, or the paced visual count when the
   * sprites are not in hand. No audio capability at all
   * settles at once, the word page's module-absent path. */
  function chantWith(token, value, done, begin) {
    if (voices && voices.capable && voices.capable()) {
      voices.speakChantFor(token, value, voiceA(), voiceB(), {
        begin: begin, done: done,
        onStep: function (v) { lightCars(v); }
      });
    } else { begin(); done(); }
  }
  function correctWith(token, value, done, begin) {
    if (voices && voices.capable && voices.capable()) {
      voices.speakCorrectResponse(token, value, voiceA(), voiceB(), {
        begin: begin, done: done,
        onStep: function (v) { lightCars(v); }
      });
    } else { begin(); done(); }
  }
  function speakDigitName(d, done) {
    if (voices && voices.speakName) {
      voices.speakName(chantToken, d, voiceA(), done);
    } else if (done) done();
  }

  function lightCars(upto) {
    if (!cur || !cur.carEls) return;
    cur.carEls.forEach(function (carEl) {
      if (Number(carEl.dataset.count) <= upto) {
        carEl.classList.add('cq-car-lit');
      }
    });
  }
  function unlightCars() {
    if (!cur || !cur.carEls) return;
    cur.carEls.forEach(function (carEl) {
      carEl.classList.remove('cq-car-lit');
    });
  }

  /* ---------- encoding encounter ---------- */
  function startEncounter(id) {
    var entry = rotation.entry(id);
    if (!entry) { beginTurn(); return; }
    if (MODE === 'decoding') {
      window.CountingDecode.start(decodeShared(), entry);
      /* The pattern being built rides this exercise at the
       * top, as it does a Solve exercise. */
      if (patternHost) patternHost.presentExercise();
      return;
    }
    var value = Number(id);
    cur = { id: id, value: value, stage: entry.stage,
      digits: Bank.digitsOf(value), pos: 0, filled: '',
      /* The entry mode is the answer's own shape (Matt,
       * 2026-12-29): a one-digit answer takes direct
       * tap-commit; a multi-digit answer takes STAGED entry
       * — digits compose, a backspace edits, a check submits
       * — because per-digit commit would retire a "wrong"
       * digit the answer still needs later (the 0 of 60).
       * Declared by the digit count — never a setting. */
      staged: Bank.digitsOf(value).length > 1, entry: '',
      clean: true, locked: {}, complete: false,
      rival: Bank.rivalFor(value, session.span, Math.random),
      carEls: [] };
    show('encounter');
    hideCelebration();
    $('decode-zone').hidden = true;
    $('digit-zone').hidden = false;
    $('quantity-zone').hidden = false;
    $('question-box').hidden = false;
    $('eq-prompt').hidden = true;
    var qz = $('quantity-zone');
    qz.textContent = '';
    var group = carGroup(value, entry.stage <= 2, false,
      value * 8 + entry.stage);
    qz.appendChild(group);
    cur.carEls = Array.prototype.slice.call(
      group.querySelectorAll('.cq-car'));
    renderEquation(false);
    buildPad();
    $('captions').textContent = '';
    /* The pattern being built rides this exercise at the
     * top, as it does a Solve exercise. */
    if (patternHost) patternHost.presentExercise();
    if (entry.stage <= 3) { if (!deferQuestion && !session.skipChant) playChant(); }
    else lastChant = '';
  }

  function playChant(done) {
    lastChant = Bank.chantText(cur.value);
    unlightCars();
    runChant(++chantToken, done);
  }
  function runChant(token, done) {
    chantWith(token, cur.value, done || function () {}, function () {
      party.fadeMusic();
    });
  }

  /* Hear again is AUDIO ONLY (the word page's rule): it
   * replays the chant and touches nothing else. During the
   * arrival the button is the arrival module's (Start
   * until the first question, Hear again ever after); after
   * it, the replay LOCKS for its own lifetime
   * (Word Solve's rule, Matt, 2026-12-29): a mash press
   * inside it is ignored whole, and the chain's own done,
   * played out or cut, frees it. */
  /* One replay handler for both seats of the control:
   * the eqbar's Hear again and the calculator box's entry
   * strip repeat (Matt, 2026-12-30) — the same press, the
   * same lock, the same chant through the same door. */
  function onReplayPress() {
    if (arrival && arrival.press()) return;
    if (!cur || MODE !== 'encoding' || resultLock || replayLock) return;
    lastChant = Bank.chantText(cur.value);
    unlightCars();
    replayLock = true;
    syncResultLock();
    runChant(++chantToken, function () {
      replayLock = false;
      syncResultLock();
    });
  }
  $('chant-replay').addEventListener('click', onReplayPress);
  $('entry-replay').addEventListener('click', onReplayPress);

  /* ---------- the entry display (count-entry-display.js) ----------
   * The equation's slots — and, since the calculator box,
   * the entry strip's repeat of them — are the
   * CountEntryDisplay factory's: one slot description
   * from the encounter state, rendered into both hosts. */
  var entryDisplay = window.CountEntryDisplay.create({
    $: $, el: el, getCur: function () { return cur; }
  });

  /* ---------- the number ribbon (counting-alpha.js) ----------
   * The alphabet line's analogue: created for every session;
   * it paints only over a committed number, behind the
   * equation. The controller renders it after every equation
   * render (the word page's discipline: its render paints
   * only when the equation shows the committed number, and
   * clears on any other render), at the decoding commit,
   * and on resize. */
  var numRibbon = window.CountingAlpha ? window.CountingAlpha.create({
    $: $, el: el, cur: function () { return cur; } }) : null;
  function renderEquation(revealed) {
    entryDisplay.renderEquation(revealed);
    if (numRibbon) numRibbon.renderLine();
  }

  /* ---------- the digit pad (count-pad.js) ----------
   * The pad's construction and tap handling are the
   * CountPad factory's: both entry modes (direct commit
   * for one-digit answers, staged composition for
   * multi-digit ones) over this controller's live state. */
  var countPad = window.CountPad.create({
    $: $, el: el, Bank: Bank,
    getCur: function () { return cur; },
    getResultLock: function () { return resultLock; },
    cutFeedback: cutFeedback,
    speakWrongName: speakWrongName,
    renderEquation: function (revealed) { renderEquation(revealed); },
    completeEncounter: function () { completeEncounter(); }
  });
  var buildPad = countPad.buildPad;

  function completeEncounter() {
    if (cur.complete) return;
    cur.complete = true;
    if (numRibbon) numRibbon.renderLine();
    /* The one result the tap-result lock holds for: the
     * correct answer's sequence — the final digit wears
     * the emphasis in direct mode, the check key in staged
     * mode, releasing at the sequence's done. */
    beginResult(cur.staged ? { ok: true }
      : { digit: cur.digits[cur.digits.length - 1] });
    buildPad(); // the finished board goes inert under its party
    var firstTap = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstTap, naked: false });
    stats.encounters++;
    if (firstTap) stats.firstTaps++;
    /* The committed answer, through the shared commit contract (solve-party.js). */
    solveParty.celebrateCommitted({ exerciseId: 'cq-' + encountersStarted + '-' + cur.id, praise: function (done) { correctWith(++chantToken, cur.value, function () { done(false); }, function () { party.fadeMusic(); }); },
      present: function () { endResult(); showParty(firstTap, events); } });
  }

  /* ---------- the decoding module's window into this
   * controller: the shared machinery both operations run
   * on, handed over at the start of every decode encounter. */
  function decodeShared() {
    return { Bank: Bank, $: $, el: el, mode: MODE, theme: currentTheme,
      span: function () { return session.span; },
      carGroup: function (value, arranged, mini) {
        return carGroup(value, arranged, mini === 'mini',
          value * 8 + (cur ? cur.stage : 1));
      },
      show: show, hideCelebration: hideCelebration,
      questionDeferred: function () { return deferQuestion; },
      skipPrompt: function () { return !!session.skipChant; },
      noteChant: function (text) { lastChant = text; },
      speakPromptName: function (value) {
        if (voices && voices.speakName) {
          voices.speakName(chantToken, value, voiceA(), null);
        }
      },
      speakWrongName: speakWrongName,
      beginResult: beginResult,
      endResult: endResult,
      resultLocked: function () { return !!resultLock; },
      playCorrectFor: function (value, done) {
        /* The decoding commit: the ribbon paints behind the
         * numeral from this moment, as encoding's paints at
         * its revealed render. */
        if (numRibbon) numRibbon.renderLine();
        solveParty.celebrateCommitted({ exerciseId: 'cq-' + encountersStarted + '-' + value,
          praise: function (d) { correctWith(++chantToken, value, function () { d(false); }, function () { party.fadeMusic(); }); }, present: function () { if (done) done(); } });
      },
      showParty: showParty,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * The win settles into the shared Solve session first
   * (count-quest-pattern.js does the settling), then the
   * shared party presents on this same screen. No visible
   * celebratory words: the cheer stays empty and hidden, as
   * on every Solve page. The pattern step is the Next
   * handler's, below. */
  function showParty(firstTap, events) {
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    if (cur) cur.complete = true;
    if (MODE === 'encoding') buildPad();
    var patternCompletion = patternHost ? patternHost.settle() : null;
    exercisesDone++;
    party.fadeMusic();
    party.present(patternCompletion);
  }

  /* The unified handoff, one door for both Next paths below
   * (the word page's trySolveHandoff, twin for twin). */
  function tryCountHandoff() {
    return !!(window.SolveSession && SolveSession.advanceFrom('counting', {
      theme: currentTheme, snapshot: rotation.snapshot(),
      countOps: countOpsInForce(), countMode: MODE }));
  }

  $('new-mystery').addEventListener('click', function () {
    if (patternHost && patternHost.inVisit()) {
      /* Leaving the pattern screen settles the visit through
       * the shared door the Solve pages leave it by; the
       * counting rotation then resumes exactly where it
       * left off — the interlude never touches it. A return
       * visit (from the strip Undo) resumes the exercise it
       * came from instead of dealing the next one. */
      var wasReturn = patternHost.leaveVisit() === 'return';
      hideCelebration();
      if (wasReturn) { show('encounter'); return; }
      /* The visit was this turn's pattern step, so the turn
       * is complete: the handoff gets its chance first. */
      if (tryCountHandoff()) return;
      beginTurn();
      return;
    }
    hideCelebration();
    /* The pattern step follows every counted win — its
     * cadence in Solve, unchanged: when the last completion
     * planned a visit, Next presents it (the shared pattern
     * entry over the same shared session) instead of the
     * next exercise, and the encounter steps aside. */
    if (patternHost && patternHost.presentVisit()) {
      $('encounter').hidden = true;
      $('chant-replay').hidden = true;
      return;
    }
    if (patternHost) patternHost.clearDue();
    /* The same handoff at the plain boundary. */
    if (tryCountHandoff()) return;
    beginTurn();
  });

  /* ---------- turns ----------
   * Every turn opens directly on its exercise; the pattern
   * step belongs to the win before it, never to the turn. */
  function beginTurn() {
    /* The transition stop: every exercise change funnels
     * through here, and whatever the outgoing exercise was
     * still saying ends before the next one is dealt — no
     * sound crosses the transition. */
    stopSpeech();
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    encountersStarted++;
    /* The session's first turn is the ARRIVAL: its question
     * is deferred to the arrival module, behind the opening
     * song. Later turns ask at once and attempt no song. */
    var isArrival = !!arrival && !arrivalDone;
    deferQuestion = isArrival;
    startEncounter(pick.id);
    deferQuestion = false;
    /* A fresh exercise's render clears any ribbon the last
     * completion left (decoding renders its numeral outside
     * the equation wrapper, so the clear rides the turn). */
    if (numRibbon) numRibbon.renderLine();
    if (isArrival) { arrivalDone = true; arrival.begin(); }
  }

  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the first exercise ---------- */
  if (numRibbon) window.addEventListener('resize', numRibbon.renderLine);
  soundToggle.update();
  party.warmJingles();
  /* A completion-seeded session (the ribbon links) has no
   * arrival: its first exercise completes at boot, below,
   * and the opening song's turn never happens. */
  if (session.startCompleted) arrivalDone = true;
  beginTurn();
  /* The ribbon links land on the completion moment itself:
   * the seeded encounter completes through the correct
   * door — the entry's own committed state for encoding,
   * the target chip's own click for decoding — the finished
   * number already showing, its ribbon behind it. */
  if (session.startCompleted && cur && !cur.complete) {
    if (MODE === 'decoding') {
      var targetChip = document.querySelector('.cq-chip[data-role="target"]');
      if (targetChip) targetChip.click();
    } else {
      if (cur.staged) cur.entry = String(cur.value);
      else { cur.filled = cur.digits.join(''); cur.pos = cur.digits.length; }
      lastChant = Bank.chantText(cur.value);
      renderEquation(true);
      completeEncounter();
    }
  }
  releaseGate();
})();
