/* Count Solve — page controller.
 *
 * A first-class Solve page: numbers as the subject, declared
 * to the shared machinery the way Word Solve declares words.
 * The page wears the app's own chrome, presents its question
 * in the shared equation bar and celebrates through the shared
 * QuestCelebration system (word-quest-celebration.js, the one
 * binding) with the app's own opening and closing songs —
 * nothing here has a song, a celebration or a speech channel
 * of its own. The chant speaks from the canonical number
 * recordings (counting-voices.js: the Quests' whole-number
 * sprites, canonical-or-silent — no device voice exists on
 * this page); it is spoken only, never displayed.
 *
 * The session's shape is Solve's own: the exercise, then —
 * after every counted win — the shared session's pattern
 * step, hosted exactly as Word Solve hosts it
 * (count-quest-pattern.js over solve-pattern-host.js: the
 * same PowerTen instance over the same shared session, the
 * same pattern entry, the same victory ledger and counter).
 * This page carries no pattern presentation of its own: its
 * former forked strip/palette/Undo-Redo over the pure model
 * was removed on Matt's 2026-12-29 device verdict (not
 * unified enough — undo in the wrong place, a different
 * forward button, no undo-back in the build, pattern elements
 * mid-page and leaking over other states).
 *
 * The entry model is Word Solve's: the page boots on any
 * arrival — a well-formed /test/ state link seeds its
 * session; anything else plays the ordinary session the
 * Parental Settings describe. There is no flag.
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

  /* Entry: a validated /test/ state link seeds the session;
   * every other arrival plays the ordinary session — the
   * operation the parent left on (decoding when encoding is
   * off and decoding on; encoding otherwise). */
  function ordinarySpec() {
    var settings = (window.WordQuestSettings && window.WordQuestSettings.read)
      ? window.WordQuestSettings.read() : null;
    var ops = settings && settings.countOperations;
    return { scenario: (ops && !ops.encoding && ops.decoding) ? 'decode' : 'fresh' };
  }
  var spec = parseScenario(window.location.hash || '',
    window.location.pathname || '') || ordinarySpec();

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
   * speakWrongName below — every input stays live, and
   * the next tap cuts it at the door and lands. (Round
   * one held the pad for wrong results too, the pile-up
   * fix; that protection is the correct sequence's
   * alone now — a wrong name is feedback, not a result
   * to sit through.) */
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
       * tap-commit, exactly as it always has; a multi-digit
       * answer takes STAGED entry — the digits compose in
       * the equation, a backspace edits, a check submits —
       * because per-digit commit judges each digit the
       * moment it lands and retires a "wrong" digit for the
       * whole exercise, so a digit the answer still needs
       * at a later position (the 0 of 60, after any earlier
       * tap on 0) was permanently refused and the exercise
       * could not be completed at all. The mode is declared
       * by the answer's digit count — never a toggle, never
       * a setting. */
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
    if (entry.stage <= 3) { if (!deferQuestion) playChant(); }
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
   * arrival the button is the arrival module's (Start /
   * Listen); after it, the replay LOCKS for its own lifetime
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

  /* The entry slots as data: the ONE description of what
   * the child has entered, from the encounter state alone.
   * Staged entry's display: the composed digits stand where
   * they were typed, the places still to come stay question
   * marks — the same spans the per-digit board showed,
   * filled by composition instead. */
  function entrySlots(revealed) {
    if (revealed) return [{ cls: 'q revealed', text: String(cur.value) }];
    var slots = [];
    cur.digits.forEach(function (d, i) {
      var filled = cur.staged ? i < cur.entry.length : i < cur.pos;
      slots.push(filled
        ? { cls: null, text: cur.staged ? cur.entry.charAt(i) : d }
        : { cls: 'q', text: '?' });
    });
    return slots;
  }
  function renderEquation(revealed) {
    var host = $('count-equation');
    host.classList.remove('cq-eq-centred');
    host.textContent = '';
    /* The calculator box's entry strip renders the SAME
     * slots from the SAME state in the same pass (Matt,
     * 2026-12-30: the child types at the pad, so the entry
     * display repeats at the top of the pad's box) — one
     * source of truth, two renderings, never a second
     * state that could drift. */
    var strip = $('entry-slots');
    if (strip) strip.textContent = '';
    if (!cur) return;
    entrySlots(revealed).forEach(function (s) {
      host.appendChild(el('span', s.cls, s.text));
      if (strip) strip.appendChild(el('span', s.cls, s.text));
    });
    host.setAttribute('aria-label', 'Number: ' + cur.value +
      (revealed ? '' : ' — find the missing digit'));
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
    correctWith(++chantToken, cur.value, function () {
      endResult();
      showParty(firstTap, events);
    }, function () { party.fadeMusic(); });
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
        correctWith(++chantToken, value, done,
          function () { party.fadeMusic(); });
      },
      showParty: showParty,
      rotation: rotation, stats: stats,
      cur: function () { return cur; },
      setCur: function (v) { cur = v; } };
  }

  /* ---------- the party (full, every time, IN CONTEXT) ----------
   * The win settles into the shared Solve session first —
   * the shared ledger counts it, the standing pattern stash
   * lands on it, a completing landing makes this party the
   * pattern celebration (the binding in
   * count-quest-pattern.js does the settling) — then the
   * shared party presents on this same screen. No visible
   * celebratory words: the cheer stays empty and hidden, as
   * on every Solve page. The pattern step that follows the
   * win is owed to the Next handler. */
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
    beginTurn();
  });

  /* ---------- turns ----------
   * Every turn opens directly on its exercise; the pattern
   * step belongs to the win before it, never to the turn. */
  function beginTurn() {
    /* The transition stop: every exercise change funnels
     * through here, and whatever the outgoing exercise was
     * still saying ends before the next one is dealt — no
     * sound crosses the transition (the shared exit duties
     * in solve-party.js do the same at the page boundary,
     * and the speech door's supersede covers an incoming
     * exercise whose first sound would otherwise have had
     * to wait for the old one to finish). */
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
    if (isArrival) { arrivalDone = true; arrival.begin(); }
  }

  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the first exercise ---------- */
  soundToggle.update();
  party.warmJingles();
  beginTurn();
  releaseGate();
})();
