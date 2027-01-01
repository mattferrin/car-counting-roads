/* Count Solve — page controller.
 *
 * A first-class Solve page: numbers as the subject, declared to the shared
 * machinery the way Word Solve declares words. It wears the app's own chrome,
 * presents its questions where each operation keeps them — encoding's in the
 * question box over the counted things, decoding's as the numeral in the
 * equation bar — and celebrates through the shared QuestCelebration binding,
 * with the app's own songs: no song, celebration or speech channel of its own.
 *
 * The session's shape is Solve's own: the exercise, then — after every counted
 * win — the shared session's pattern step, hosted exactly as Word Solve hosts
 * it (count-quest-pattern.js over solve-pattern-host.js); no pattern
 * presentation of its own (its former fork was removed on Matt's 2026-12-29
 * verdict). The entry model is Word Solve's: a well-formed /test/ state link
 * seeds its session; a plan-driven arrival (solve-session.js) names its own
 * operation; anything else plays the ordinary session the Parental Settings
 * describe — no flag.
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

  /* Entry: a validated /test/ state link seeds the session and always wins — it
   * never touches the plan. A plan arrival (the picker's Play, or another
   * page's handoff) carries no fragment; the plan door names its operation
   * instead. Every other arrival plays the ordinary session. */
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
    party: function () { return party; },
    /* The failed tap's retry and the loading tap's hurry
     * (solve-sound.js): both reach the ONE detector. */
    retry: function (reset) { if (countNext) countNext.retrySound(reset); },
    hurry: function () { if (countNext) countNext.hurrySound(); },
    /* The parent's hard silence (Parental settings →
     * Allow sound): the toggle's allowed gate. */
    allowed: function () {
      try {
        var cfg = window.QuestProfiles &&
          window.QuestProfiles.loadConfig(location.pathname).config;
        return !cfg || cfg.soundAllowed !== false;
      } catch (e) { return true; }
    }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  var deferQuestion = false; // the arrival turn's question is the arrival module's to run
  var lastChant = ''; // the last chant's string, as DATA (spoken, never shown)
  function stopSpeech() {
    chantToken++;
    endResult(); // a stop ends any tap result: its lock goes with it
    clearPromptGlow(); // a cut prompt leaves no part lit
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the tap-result lock ----------
   * The lock holds for ONE result only: the correct answer's
   * sequence ("Good job! You're right." + the chant) — inputs
   * disabled, the tapped key/chip wearing the result emphasis,
   * for the sequence's own lifetime (never a fixed delay; it
   * releases from the speech door's done). The pad derives
   * disabled state and emphasis from this one state on every
   * render; the decoding chips are synced in place. A WRONG pick
   * never takes it (Matt, 2026-12-29): its feedback is spoken
   * unlocked and every input stays live. */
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
    /* The seats' disabled state is the arrival controls' render. */
    if (arrival) arrival.render();
  }

  /* ---------- tap feedback ----------
   * The feedback sound — an encoding pick's name, a decoding pick's
   * count-aloud — tracked only so a later tap that starts no
   * utterance of its own (an intermediate correct digit) can still
   * cut it at the door: every speaking tap supersedes it there by
   * construction, so this flag is the silent tap's cut, nothing
   * more. The generation guards the race where a superseded
   * sound's done lands after its replacement started. No input is
   * ever disabled by this. The count-aloud is decoding's shape:
   * the picked quantity counted aloud, never named (Matt,
   * 2026-12-30). */
  var feedbackGen = 0;
  var feedbackSounding = false;
  function trackFeedback(run) {
    var gen = ++feedbackGen;
    feedbackSounding = true;
    run(function () {
      if (gen === feedbackGen) feedbackSounding = false;
    });
  }
  /* The tap-yield (Matt, 2026-12-31; the facade's rule,
   * word-quest-celebration.js): these tap-hearing doors fadeMusic before
   * speaking — songs only, never a clip. They were the gap: a pad tap or a
   * chip's count-aloud sang over the closing song. */
  function speakWrongName(value) { party.fadeMusic(); trackFeedback(function (done) { speakDigitName(value, done); }); }
  function speakCountAloud(value, onStep) { party.fadeMusic(); trackFeedback(function (done) { stepsWith(chantToken, value, onStep, done); }); }
  function cutFeedback() {
    if (!feedbackSounding) return;
    feedbackGen++;
    feedbackSounding = false;
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the shared celebration + exit duties ---------- */
  var solveParty = window.SolveParty.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: soundOn, stopSpeech: stopSpeech, visitJudge: function (handle) { if (countNext) countNext.judgeVisitSound(handle); }, visitJudgeClear: function () { if (countNext) countNext.judgeClearVisit(); }, onCommit: function () { if (patternHost) patternHost.noteCommitted(); }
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
    report: function (info) { var prev = window.CountingQuest.chantVoices; window.CountingQuest.chantVoices = info; if (info.sprites !== (prev && prev.sprites) && (info.sprites === 'ready' || info.sprites === 'missing') && countNext && countNext.noteVoicesSettled) countNext.noteVoicesSettled(); }, onSound: function () { if (countNext && countNext.notePlayback) countNext.notePlayback(); }, onSilentSettle: function (info) { if (countNext && countNext.noteSilentPresentation) countNext.noteSilentPresentation(info && info.reason); } // Repro 13: heal; Repro 19: the silent settle reports, and the channel's loads settling re-derives its probe
  }) : null;
  if (voices && voices.warm) voices.warm();
  var promptSpeaker = window.CountPrompt ? window.CountPrompt.create({ byId: $, door: function () { return voices; }, token: function () { return chantToken; }, voice: voiceA }) : null;
  var stats = { encounters: 0, firstTaps: 0 };
  var exercisesDone = 0;

  /* ---------- the shared Solve session: Pattern in the mix ----------
   * Binding: count-quest-pattern.js — completions settle there at the
   * party; the pattern steps are presented and left through it. */
  var patternHost = window.CountQuestPattern ? window.CountQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: solveParty.reducedMotion,
    visitSong: { attempt: function (key) { visitAttempt = party.playOpeningFresh('visit-' + key); return visitAttempt; },
      stop: function () { party.fadeOpening(); }, playing: function () { return party.openingPlaying(); } },
    songMuted: function () { return soundToggle.effectiveMuted(); },
    songHardMuted: function () { return soundToggle.hardMuted(); },
    songUnmute: function () { soundToggle.unmuteOrRecover(); },
    /* The strip Undo's return visit: available while one of
     * this page's own exercises is in progress; leaving it
     * resumes this exercise. */
    returnAvailable: function () {
      return !!cur && !cur.complete;
    },
    onReturnVisit: function () {
      $('encounter').hidden = true;
      /* The seats step aside with the encounter, through
       * the controls' suspension (show() lifts it). */
      if (arrival) arrival.setSuspended(true);
    }
  }) : null;

  /* ---------- the session arrival: the first turn's Ask sequencer (count-arrival.js) ---------- */
  var arrivalDone = false;
  var entryVisitStood = false; // the boot's entry visit, when it stands
  var visitAttempt = null; // the visit song's attempt handle, captured at the attempt: the deal fades the song (clearing the transport's current handle), but the Ask judge still watches the attempt that stood
  var arrival = window.CountArrival ? window.CountArrival.create({
    $: $, party: party, soundToggle: soundToggle, bar: document.querySelector('.eqbar'),
    hold: spec.scenario === 'arrival-question' ? 'question' : null,
    mode: function () { return MODE; }, cur: function () { return cur; },
    locked: function () { return !!(resultLock || replayLock); },
    judgeSound: function (opening, stood) { if (countNext) countNext.judgeSound(opening, stood); },
    runQuestion: function (done) { runArrivalQuestion(done); },
    setInput: function (open) { setArrivalInput(open); },
    stopSpeech: stopSpeech
  }) : null;
  /* The arrival's question: the encounter's own opening utterance (see
   * count-arrival.js for the sequence). It waits for its voices (Arrival Phases,
   * 2026-12-31): the old song leg gave the sprites their decode time before the
   * question ran; a boot-time deal can now reach it first, and a chant started
   * before its sprite lands marches in silence. Bounded (a stuck wait never
   * strands the arrival); a mute ends it early — a paced settle by design. The
   * pending wait is held so a press can hurry it: a Hear again press while the
   * question waits hurries THIS run instead of starting a second chant the
   * question then cuts and restarts (Repro 19 follow-up, 2027-01-01: once
   * runPlan learned to wait inside its start budget, a press's replay chant
   * could voice first and race the question's own start, stranding the arrival
   * in 'question'). The hurried run keeps runPlan's own readiness budget, so
   * hurrying starts the question, never sacrifices it. */
  var chantVoicesWait = null; // the pending wait's fire, while one stands
  function whenChantVoices(run) {
    var ready = function () {
      return !voices || !voices.spritesReady || voices.spritesReady() ||
        (voices.capable && !voices.capable()) || soundToggle.effectiveMuted();
    };
    if (ready()) { run(); return; }
    var waited = 0;
    var iv = setInterval(function () {
      waited += 100;
      if (ready() || waited >= 4000) fire();
    }, 100);
    function fire() {
      clearInterval(iv);
      if (chantVoicesWait === fire) chantVoicesWait = null;
      run();
    }
    chantVoicesWait = fire;
  }
  function hurryChantVoices() {
    if (!chantVoicesWait) return false;
    chantVoicesWait();
    return true;

  }
  function runArrivalQuestion(done) {
    if (!cur) { done(); return; }
    if (MODE === 'decoding') {
      if (cur.stage <= 2) whenChantVoices(function () { speakPrompt(cur.value, done); });
      else done();
      return;
    }
    if (cur.stage <= 3) {
      lastChant = Bank.chantText(cur.value); // the question is fixed at the deal, voices or not
      whenChantVoices(function () { playChant(done); });
    }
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
    return 'Mode: ' + MODE + ' · Scenario: ' + spec.scenario + ' · Encounters completed: ' + stats.encounters + ' · First-tap completions: ' + stats.firstTaps + ' · Exercises done: ' + exercisesDone;
  };
  window.CountingQuest.rotationText = function () {
    var lines = rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · first-taps ' + w.firstTaps +
        ' · counter ' + rotation.counters[w.id];
    });
    lines.push('retired: ' + (rotation.retired.join(', ') || '—'));
    lines.push('resting: ' + (rotation.resting.map(function (w) { return w.id; }).join(', ') || '—'));
    lines.push('parked: ' + (rotation.parked.join(', ') || '—'));
    lines.push('last played: ' + (rotation.lastPlayed || '—'));
    return lines.join('\n');
  };
  window.CountingQuest.arrivalState = function () { return arrival ? arrival.state() : 'none'; };
  window.CountingQuest.soundState = function () { return soundToggle.state(); };
  window.CountingQuest.patternText = function () {
    var state = patternHost ? patternHost.sessionState() : null;
    var a = PP.analyze(state && state.patternPlay ? state.patternPlay : PP.createState());
    return 'icons: ' + (a.icons.join(', ') || '—') +
      ' · proposal: ' + (a.proposal ? a.proposal.core.join(', ') : '—') +
      ' · stash: ' + (a.stash || '—') + ' · cycles: ' + a.completedCycles;
  };

  /* ---------- views ---------- */
  function show(section) {
    $('encounter').hidden = section !== 'encounter';
    /* The seats render from the arrival controls' one phase
     * state; showing the encounter ends their suspension. */
    if (arrival) {
      if (section === 'encounter') arrival.setSuspended(false);
      arrival.render(); }
  }

  /* ---------- encounter state ---------- */
  var cur = null;

  /* The chant dispatch: the voices module's clip chant (canonical
   * recordings, or the paced visual count); no capability settles at once. */
  function chantWith(token, value, done, begin) {
    if (voices && voices.capable && voices.capable()) {
      voices.speakChantFor(token, value, voiceA(), voiceB(), {
        begin: begin, done: done,
        onStep: function (v) { lightCars(v); }
      });
    } else { begin(); done(); }
  }
  /* The count-aloud dispatch: the counted steps alone (speakStepsFor)
   * — never the whole bookends, never the bare name. */
  function stepsWith(token, value, onStep, done) {
    if (voices && voices.capable && voices.capable()) {
      voices.speakStepsFor(token, value, voiceA(), voiceB(),
        { onStep: onStep, done: done });
    } else { done(); }
  }
  function correctWith(token, value, done, begin) {
    if (voices && voices.capable && voices.capable()) {
      unlightCars(); /* every count presentation starts from a dark group, as playChant and the replay do — without the reset this count re-lit the group the question left fully lit and no march was visible (Matt, 2027-01-01; the full account is pinned in count-quest-speech) */
      voices.speakCorrectResponse(token, value, voiceA(), voiceB(), {
        begin: begin, done: done,
        onStep: function (v) { lightCars(v); }
      });
    } else { begin(); done(); }
  }
  function speakDigitName(d, done) { if (promptSpeaker) promptSpeaker.speakDigitName(d, done); else if (done) done(); }

  function clearPromptGlow() { if (promptSpeaker) promptSpeaker.clearGlow(); }
  function speakPrompt(value, done) { if (promptSpeaker) promptSpeaker.speakPrompt(value, done); else if (done) done(); }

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
    if (!entry) { stage.deal(); return; }
    if (MODE === 'decoding') {
      window.CountingDecode.start(decodeShared(), entry);
      /* The pattern being built rides at the top. */
      if (patternHost) patternHost.presentExercise();
      return;
    }
    var value = Number(id);
    cur = { id: id, value: value, stage: entry.stage,
      digits: Bank.digitsOf(value), pos: 0, filled: '',
      /* The entry mode is the answer's own shape (Matt, 2026-12-29): a
       * one-digit answer's preview is the single tapped digit (direct); a
       * multi-digit answer takes STAGED composition — digits compose, a
       * backspace edits — because per-digit judgement would retire a "wrong"
       * digit the answer still needs later (the 0 of 60). Both are previews
       * under the separate-submit model (2026-12-30): the pad's check is the
       * only answer. Declared by the digit count — never a setting. */
      staged: Bank.digitsOf(value).length > 1, entry: '',
      preview: null,
      clean: true, complete: false,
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
    /* The pattern being built rides at the top. */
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

  /* Hear again is AUDIO ONLY (the word page's rule): it replays the chant and
   * touches nothing else. During the arrival's question hold the press is the
   * arrival module's exit; after it, the replay LOCKS for its own lifetime
   * (Word Solve's rule, Matt, 2026-12-29): a mash press inside it is ignored
   * whole, and the chain's own done frees it. One handler for the pressable
   * seats — the encoding seat's Hear again; decoding's seat binds its own press
   * in counting-decode.js. */
  function onReplayPress() {
    if (arrival && arrival.press()) return;
    /* Question still waiting for its voices: hurry it (see whenChantVoices). */
    if (arrival && arrival.active() && hurryChantVoices()) return;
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
   * The equation's slots and the entry strip's repeat of
   * them are the CountEntryDisplay factory's: one slot
   * description from the encounter state, in both hosts. */
  var entryDisplay = window.CountEntryDisplay.create({
    $: $, el: el, getCur: function () { return cur; }
  });

  /* ---------- the number ribbon (counting-alpha.js) ----------
   * The alphabet line's analogue: created for every session; it
   * paints only over a committed number, in its question's home —
   * the question box for encoding, the bar for decoding. Rendered
   * after every equation render (paint only at a committed
   * number, clear on any other render), at the decoding commit,
   * on resize. */
  var numRibbon = window.CountingAlpha ? window.CountingAlpha.create({
    $: $, el: el, cur: function () { return cur; } }) : null;
  function renderEquation(revealed) {
    entryDisplay.renderEquation(revealed);
    if (numRibbon) numRibbon.renderLine();
  }

  /* ---------- the digit pad (count-pad.js) ----------
   * The pad's construction and tap handling are the
   * CountPad factory's: both entry modes and the one
   * check submit, over this controller's live state. */
  var countPad = window.CountPad.create({
    $: $, el: el, Bank: Bank, Ledger: window.SolveSubmitLedger,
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
    /* The one result the tap-result lock holds for: the correct answer's
     * sequence — the check key wears the emphasis (the committing control in
     * both entry modes), releasing at the sequence's done. */
    beginResult({ ok: true });
    buildPad(); // the finished board goes inert under its party
    var firstTap = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstTap, naked: false });
    stats.encounters++;
    if (firstTap) stats.firstTaps++;
    /* The committed answer, through the shared commit contract (solve-party.js). */
    solveParty.celebrateCommitted({ exerciseId: 'cq-' + encountersStarted + '-' + cur.id, praise: function (done) { correctWith(++chantToken, cur.value, function () { done(false); }, function () { party.fadeMusic(); }); }, present: function () { endResult(); showParty(firstTap, events); } });
  }

  /* ---------- the decoding module's window into this
   * controller, handed over at every decode encounter. */
  function decodeShared() {
    return { Bank: Bank, $: $, el: el, mode: MODE, theme: currentTheme,
      span: function () { return session.span; },
      carGroup: function (value, arranged, mini) {
        return carGroup(value, arranged, mini === 'mini', value * 8 + (cur ? cur.stage : 1));
      },
      show: show, hideCelebration: hideCelebration,
      arrivalPress: function () { return arrival ? arrival.press() : false; },
      questionDeferred: function () { return deferQuestion; },
      skipPrompt: function () { return !!session.skipChant; },
      noteChant: function (text) { lastChant = text; },
      /* The prompt (“Tap” + the name); a Hear again tap lands here too, so the song yield rides along. */
      speakPromptName: function (value) { party.fadeMusic(); speakPrompt(value, null); },
      countAloud: speakCountAloud,
      ledger: function () { return window.SolveSubmitLedger.forCur(cur); },
      beginResult: beginResult,
      endResult: endResult,
      resultLocked: function () { return !!resultLock; },
      playCorrectFor: function (value, done) {
        /* The decoding commit: the ribbon paints behind
         * the numeral from here, as encoding's at its reveal. */
        if (numRibbon) numRibbon.renderLine();
        solveParty.celebrateCommitted({ exerciseId: 'cq-' + encountersStarted + '-' + value,
          praise: function (d) { correctWith(++chantToken, value, function () { d(false); }, function () { party.fadeMusic(); }); }, present: function () { if (done) done(); } });
      },
      showParty: showParty,
      rotation: rotation, stats: stats,
      cur: function () { return cur; }, setCur: function (v) { cur = v; } };
  }

  /* ---------- the party's present + the Next door (count-next.js) ---------- */
  var countNext = window.CountNext ? window.CountNext.create({
    $: $, party: party, theme: currentTheme,
    mode: function () { return MODE; }, cur: function () { return cur; },
    buildPad: function () { buildPad(); },
    patternHost: function () { return patternHost; },
    rotation: rotation, countOpsInForce: countOpsInForce,
    hideCelebration: hideCelebration, show: show,
    stopSpeech: stopSpeech, startEncounter: startEncounter,
    setDefer: function (v) { deferQuestion = v; },
    arrival: function () { return arrival; },
    arrivalDone: function () { return arrivalDone; },
    markArrivalDone: function () { arrivalDone = true; },

    beginArrival: function () { if (arrival) arrival.begin(visitAttempt || party.openingAttempt(), entryVisitStood); },
    dealEntry: function () { if (seed) seed.boot(); else stage.deal(); },
    renderRibbon: function () { if (numRibbon) numRibbon.renderLine(); },
    noteDeal: function () { encountersStarted++; },
    suspendSeats: function () { if (arrival) arrival.setSuspended(true); },
    soundToggle: soundToggle,
    soundKey: function () { return 'cq-' + encountersStarted + '-' + (cur ? cur.id : '0'); },
    loadVoices: function (isReset) { if (isReset && voices && voices.resetCtx) voices.resetCtx(); return voices && voices.loadEssential ? voices.loadEssential(voiceA()) : Promise.resolve(false); }, voicesClock: function () { return voices && voices.audioClock ? voices.audioClock() : null; },
    warmVoices: function () { if (voices && voices.warm) voices.warm(); },
    bumpExercisesDone: function () { exercisesDone++; } }) : null;
  /* The page's Solve Stage, built with the Next door. */
  var stage = countNext ? countNext.stage : null;
  function showParty(firstTap, events) { if (countNext) countNext.showParty(firstTap, events); }

  /* ---------- turns ----------
   * Every turn opens directly on its exercise; the pattern step belongs to
   * the win before it, never to the turn. The turns are dealt through the
   * Solve Stage (solve-stage.js), wired in count-next.js: rotation.next()
   * is the only deal, the Stage's commit the only paint, and its first
   * commit the only gate release. */

  /* ---------- the completion seed (count-seed.js) ---------- */
  var seed = window.CountSeed ? window.CountSeed.create({
    $: $, session: session, mode: MODE, bank: Bank,
    cur: function () { return cur; },
    renderEquation: renderEquation, completeEncounter: completeEncounter,
    commitEntry: function () { countPad.submitPreview(); },
    deal: function () { return stage.deal(); },
    noteChant: function (text) { lastChant = text; },
    markArrivalDone: function () { arrivalDone = true; } }) : null;

  /* ---------- boot: the entry visit, or straight in ----------
   * A session entry presents the pattern visit first; the first deal is its exit. */
  if (numRibbon) window.addEventListener('resize', numRibbon.renderLine);
  soundToggle.update();
  party.warmJingles();
  entryVisitStood = !!(patternHost &&
    (!hasStateLink || spec.scenario === 'arrival') &&
    patternHost.presentEntryVisit());
  if (entryVisitStood) {
    $('encounter').hidden = true; setArrivalInput(false);
    if (stage) stage.commitEntry(); /* the visit's entry commit releases the gate */
  }
  else if (seed) seed.boot(); else stage.deal();
})();
