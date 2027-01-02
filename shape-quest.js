/* Shape Solve — page controller.
 *
 * A first-class Solve page: shapes as the subject, declared to the shared machinery the way
 * Count Solve declares numbers. The page wears the app's own chrome, presents its question in
 * the shared equation bar and celebrates through the shared QuestCelebration system
 * (word-quest-celebration.js via solve-party.js) — nothing here has a song, celebration or
 * speech channel of its own. Speech goes through the one Shapes door (shapes-voices.js:
 * canonical clips or silence, never a device voice), and the first question waits behind the
 * shared framing gate (solve-framing.js).
 *
 * The two directions: find-shape (A) — the prompt speaks the sentence "Tap <name>." and shows
 * ONE written line, "Tap <name>" (no period on screen or in its aria-label — the sentence lives
 * in the spoken clips); three choices appear: target, true rival, one other, drawn only from
 * shapes already introduced. find-name (B) — the shape is shown unnamed; the prompt speaks
 * "Tap the name.", shows "Tap the name"; three NAME CHIPS appear, carrying name text only,
 * never shape artwork (artwork would give the answer away).
 *
 * THE SEPARATE-SUBMIT MODEL (Matt, 2026-12-30, #312's model applied here the same day): TAPS
 * NEVER ANSWER, in either direction. A tap only HEARS (its per-direction answer, below) and
 * stands the item as a faint/dashed PREVIEW, freely changeable. Only the ✓ button commits,
 * through the shared submit door (reading-submit.js's button factory; the ✓ shows only while
 * a preview stands). Praise, the wrong-pick response and scoring run ONLY on the first
 * submit: the rotation's signal is the first SUBMIT, never a tap.
 *
 * CHECK-STAYS (Matt, 2027-01-01; corrected 2027-01-02): the CORRECT ANSWER keeps its check.
 * The live ✓ is consumed by the submit, but once the correct submit settles the encounter
 * the seat (shape-stage.js) paints a settled mark — the ✓'s glyph, greyed and quieter, pure
 * paint, never a control — under the correct answer alone, in both directions, for as long
 * as its tile stands. A WRONG pick keeps no check: the first build marked every submitted
 * pick, and a check standing on an item that is no longer the selected answer reads as a
 * selection that isn't there (Matt's correction, from watching the landed build) — the
 * wrong pick's spent face is its record. Word decoding's settled chip mark is the register;
 * the settledId derivation is the source.
 *
 * WHO SPEAKS THE NAME (Matt's settled decision, 2026-12-31, superseding the hearing-never-ends
 * reading shipped the day before): exactly one side per direction may speak a shape's name.
 * Matt's catch: in find-shape BOTH the prompt and every choice tap spoke it, so the child could
 * match sounds instead of recognising shapes. In FIND-SHAPE the name is the PROMPT's alone — the
 * prompt's spoken line, on arrival and on Hear again — and a choice tap speaks NO name: it
 * answers with the door's one identical non-verbal pop and a brief outline pulse on the tapped
 * card, target, rivals and spent alike — the recorded, named EXCEPTION to hearing-never-ends,
 * this direction only: no tap is ever dead, but the name is not a tap's to speak here. In
 * FIND-NAME the rule flips with the direction and hearing-never-ends stands whole: a chip tap
 * speaks the chip's name on every tap; the prompt speaks only "Tap the name".
 *
 * A wrong SUBMIT follows the shared Count rule (post-#294): the submitted shape's own name
 * speaks once, and nothing else. The preview is consumed, AND the submitted item is SPENT for
 * the exercise — the shared submit ledger's exclusion (solve-submit-ledger.js): marked spent
 * (the `locked` class, greyed — Word's spent face), never previewable or submittable again by
 * any path. But spent is unsubmittable only, never unanswerable or unclickable (HEARING NEVER
 * ENDS, Matt, 2026-12-30): the item is NOT disabled, and every later tap on it is answered
 * again — the chip's name in find-name, the pop and pulse in find-shape. Preview taps BEFORE
 * any submit stay unlimited — only a wrong submit spends. Praise ("Good job! You're right.")
 * belongs to the correct submit alone, and its sequence — praise, then the shape's chant,
 * whole -> counted -> whole while the outline traces one side per number — is the one result
 * the tap-result lock holds for.
 *
 * AFTER THE ANSWER (Matt, 2026-12-31, from his Drop 6 play): the one-side rule protects the
 * name only while it is unknown. Once the correct submit settles the exercise, the name is the
 * lesson's content — so every post-correct tap, during the celebration and for as long as the
 * tiles remain, speaks the tapped shape's name (cards pulse too): memorisation, hearing-never-
 * ends' post-answer form. Nothing else changes — no preview, no ✓ arm, no re-score, the
 * advance stands — and pre-answer taps are untouched.
 * The pattern step is the shared session's, hosted exactly as Count Solve hosts it
 * (shape-quest-pattern.js over solve-pattern-host.js). The entry model is Count Solve's: the
 * page boots on any arrival — a state link seeds its session, a Solve plan arrival plays its
 * plan turn, anything else plays the ordinary session. No flag.
 */
(function () {
  'use strict';

  var Bank = window.ShapesBank;
  var PP = window.PatternPlay;

  var parseScenario = window.ShapesSession.parseScenario;
  window.ShapeQuest = { parseScenario: parseScenario };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function shuffled(items) {
    var out = items.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = out[i];
      out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  var spec = parseScenario(window.location.hash || '',
    window.location.pathname || '');
  /* A plan-driven arrival is consumed exactly once; it carries the rotation snapshot across the page change, like Word's. */
  var planArrival = (!spec && window.SolveSession && window.SolveSession.shapesArrival)
    ? window.SolveSession.shapesArrival() : null;

  /* ---------- sound (session only, the shared toggle) ---------- */
  var soundToggle = window.SolveSound.create({
    button: function () { return $('sound-toggle'); },
    voices: function () { return voices; },
    party: function () { return party; },
    /* The parent's hard silence gates the toggle by solve-sound.js's own default (parentAllowed). */
    retry: function (reset) { if (shapeStage) shapeStage.retrySound(reset); },
    hurry: function () { if (shapeStage) shapeStage.hurrySound(); }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  var lastChant = '';
  function stopSpeech() {
    chantToken++;
    endResult();
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the tap-result lock (the correct sequence's alone, as on Count: a wrong pick never takes it) ---------- */
  var resultLock = false;
  var replayLock = false;
  function beginResult() { resultLock = true; syncResultLock(); }
  function endResult() {
    if (!resultLock) return;
    resultLock = false;
    syncResultLock();
  }
  /* The choices' pressable state as a pure reflection of the
   * encounter state (Word Solve's keyboard sync): disabled
   * exactly when the result lock holds AND the exercise is
   * not yet settled — never for a spent choice (the `locked`
   * face, tappable) and never on a settled board. */
  function syncChoiceStates() {
    Array.prototype.forEach.call(
      document.querySelectorAll('.sq-choice, .sq-chip'), function (b) {
        var spent = !!(cur && ledger().excluded(b.dataset.shapeId));
        b.disabled = !!resultLock && !(cur && cur.complete);
        b.classList.toggle('locked', spent);
      });
  }
  function syncResultLock() {
    syncChoiceStates();
    /* The seat's disabled state is the arrival controls' render. */
    if (arrivalControls) arrivalControls.render();
  }

  /* ---------- the shared celebration + exit duties ---------- */
  var solveParty = window.SolveParty.create({
    banner: $('celebrate-banner'), cheer: $('cheer'), next: $('new-mystery'),
    soundOn: soundOn, stopSpeech: stopSpeech, visitJudge: function (handle) { if (shapeStage) shapeStage.judgeVisitSound(handle); }, visitJudgeClear: function () { if (shapeStage) shapeStage.judgeClearVisit(); }, onCommit: function () { if (patternHost) patternHost.noteCommitted(); }, songMuted: function () { return soundToggle.effectiveMuted(); }, songHardMuted: function () { return soundToggle.hardMuted(); }, songUnmute: function () { soundToggle.unmuteOrRecover(); }, patternHost: function () { return patternHost; }, settleAside: function () { $('encounter').hidden = true; $('chant-replay').hidden = true; }
  });
  var party = solveParty.party;
  function hideCelebration() { solveParty.hideCelebration(); }

  /* ---------- session, voices, pattern ---------- */
  var session = window.ShapesSession.create(spec);
  var rotation = session.rotation;
  if (planArrival && planArrival.snapshot) {
    try { rotation.restore(planArrival.snapshot); } catch (e) {}
  }
  var voices = window.ShapesVoices ? window.ShapesVoices.create({
    soundOn: soundOn,
    chantToken: function () { return chantToken; },
    report: function (info) { window.ShapeQuest.nameClips = info; }, onSound: function () { if (shapeStage && shapeStage.notePlayback) shapeStage.notePlayback(); } // Repro 13: heal
  }) : null;
  if (voices && voices.warm) voices.warm();
  var stats = { encounters: 0, firstSubmits: 0 };
  var exercisesDone = 0;

  var patternHost = window.ShapeQuestPattern ? window.ShapeQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: solveParty.reducedMotion,
    visitSong: { attempt: function (key) { visitAttempt = party.playOpeningFresh('visit-' + key); return visitAttempt; },
      stop: function () { party.fadeOpening(); }, playing: function () { return party.openingPlaying(); } },
    soundToggle: soundToggle, stopSpeech: stopSpeech,
    celebrationSeatCovers: function () { return !!(party.hasSing && party.hasSing()) && !!(patternHost && patternHost.mergedVisit()); },
    returnAvailable: function () { return !!cur && !cur.complete; },
    onReturnVisit: function () { $('encounter').hidden = true; $('chant-replay').hidden = true; }
  }) : null;

  /* ---------- session state, as data (for the suites) ---------- */
  window.ShapeQuest.chantText = function () { return lastChant; };
  window.ShapeQuest.statText = function () {
    return 'Encounters completed: ' + stats.encounters + ' · First-submit completions: ' +
      stats.firstSubmits + ' · Exercises done: ' + exercisesDone + ' · Introduced: ' + session.introducedIds().join(', ');
  };
  window.ShapeQuest.rotationText = function () {
    return rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak + ' · encounters ' + w.encounters + ' · counter ' + rotation.counters[w.id];
    }).join('\n');
  };
  window.ShapeQuest.patternText = function () {
    var state = patternHost ? patternHost.sessionState() : null;
    var a = PP.analyze(state && state.patternPlay ? state.patternPlay : PP.createState());
    return 'icons: ' + (a.icons.join(', ') || '—') + ' · stash: ' + (a.stash || '—') +
      ' · cycles: ' + a.completedCycles;
  };

  /* ---------- the arrival (the session's first turn) ----------
   * The pattern visit is the arrival (solve-framing.js carries
   * the rule); this block is the arrival turn's Ask sequencer —
   * the question, then open, through the shared framing gate
   * armed with no song attempt — and the seat renders through
   * the ONE shared arrival-controls pattern, whose single phase
   * state this block drives. This page's seat is the pattern's
   * single (lower) seat, standing in BOTH directions since
   * 2026-12-31; the retired 'Listen' face is the pattern's. */
  var arrivalGate = window.SolveFraming ? window.SolveFraming.gate() : null;
  var arrivalControls = window.SolveFraming ? window.SolveFraming.arrivalControls({
    top: null, lower: $('chant-replay'), note: $('sq-muted-note'),
    soundToggle: soundToggle,
    locked: function () { return !!(resultLock || replayLock); },
    applies: function () {
      return !!(cur && !cur.complete);
    }
  }) : null;
  function arrivalPhase() { return arrivalControls ? arrivalControls.phase() : 'none'; }
  function arrivalRender() { if (arrivalControls) arrivalControls.render(); }
  function setInput(open) {
    $('shape-choices').style.visibility = open ? '' : 'hidden';
    $('name-choices').style.visibility = open ? '' : 'hidden';
    $('submit-row').style.visibility = open ? '' : 'hidden';
  }
  var entryVisitStood = false; // the boot's entry visit, when it stands
  var visitAttempt = null; // the visit song's attempt handle, captured at the attempt (the deal's fade clears the transport's current handle; the Ask judge still watches the attempt that stood)
  function arrivalBegin() {
    if (!arrivalControls) { setInput(true); return; }
    if (soundToggle.effectiveMuted()) {
      if (arrivalGate) arrivalGate.cancel();
      arrivalControls.setPhase('open');
      setInput(true);
      return;
    }
    /* Judge this deal's essential sound: the visit's own attempt handle when a visit stood — never a scope lookup — and the ordinary probe set when none did (the Repro 9 rule). */
    if (shapeStage) shapeStage.judgeSound(visitAttempt || (party ? party.openingAttempt() : null), entryVisitStood);
    setInput(false);
    if (arrivalGate) {
      arrivalGate.arm({ attempt: null, run: function () {
        if (arrivalPhase() === 'open') return;
        askThenOpen();
      } });
    } else askThenOpen();
  }
  /* The Ask sequence's one shape, gated or not. */
  function askThenOpen() {
    arrivalControls.setPhase('question');
    runArrivalQuestion(function () {
      if (arrivalPhase() !== 'question') return;
      arrivalControls.setPhase('open');
      setInput(true);
    });
  }
  function runArrivalQuestion(done) { if (!cur) { done(); return; } speakPromptSentence(done); }
  $('chant-replay').addEventListener('click', function () {
    if (arrivalPhase() !== 'open' && arrivalPhase() !== 'none') return;
    if (!cur || resultLock || replayLock) return;
    replayLock = true;
    syncResultLock();
    yieldSongs(); speakPromptSentence(function () { // a Hear again tap yields the music too
      replayLock = false;
      syncResultLock();
    });
  });

  /* ---------- voices dispatch ---------- */
  var encountersStarted = 0;
  function voiceA() { return encountersStarted % 2 === 0 ? 'boy' : 'girl'; }
  function voiceB() { return voiceA() === 'boy' ? 'girl' : 'boy'; }
  /* The prompt's spoken sentence, word for word what the page
   * writes: find-shape's names the target; find-name's, none. */
  function speakPromptSentence(done) {
    if (voices && voices.speakPromptSentence) {
      var kind = cur.dir === 'find-shape' ? 'tap-shape-' + cur.id : 'tap-the-name';
      voices.speakPromptSentence(chantToken, kind, voiceA(), done || function () {});
    } else if (done) done();
  }
  /* The tap-yield (Matt, 2026-12-31; the facade's rule in
   * word-quest-celebration.js): these tap-hearing doors —
   * name, pop, Hear again — yield the music first; songs
   * only, never the praise/chant clips (#404's settlement). */
  function yieldSongs() { if (party && party.fadeMusic) party.fadeMusic(); }
  function speakItemName(id, narration) { yieldSongs(); if (!voices) return; if (narration && voices.speakSubmitName) voices.speakSubmitName(chantToken, id, voiceA(), null); else if (voices.speakShapeName) voices.speakShapeName(chantToken, id, voiceA(), null); } /* One dispatch, the door's two name entries: the plain call is a tap answer (speakShapeName — it yields while a narration holds the voice); narration=true is the wrong submit's name (speakSubmitName — narration itself, holding the voice while it sounds). ONE VOICE AT A TIME, Matt, 2027-01-01. */
  function tapPop() { yieldSongs(); if (voices && voices.tapPop) voices.tapPop(); }
  var tapAnswers = window.ShapeStage ? window.ShapeStage.createTapAnswers({
    dir: function () { return cur ? cur.dir : null; },
    speakItemName: speakItemName, tapPop: tapPop }) : null; // pre-answer + settled
  var tapResponse = tapAnswers ? tapAnswers.respond : function () {},
    spentTap = tapAnswers ? tapAnswers.respondSpent : function () {}, postAnswerTap = tapAnswers ? tapAnswers.respondSettled : function () {};

  /* ---------- encounter state ---------- */
  var cur = null;
  function ledger() { return window.SolveSubmitLedger.forCur(cur); } // the encounter's wrong-submit ledger

  /* ---------- the ✓ submit (the shared door) ----------
   * reading-submit.js's button factory — Word Solve's own mechanism —
   * derives the row's visibility from the encounter state alone. */
  var submitButton = window.ReadingSubmit ? window.ReadingSubmit.createButton({
    $: $,
    row: function () { return $('submit-row'); },
    btn: function () { return $('sq-submit'); },
    cur: function () { return cur; },
    submit: function () { submitAnswer(); }
  }) : null;
  /* The ✓'s seat under the previewed choice lives in
   * shape-stage.js (createSubmitSeat) — split there at
   * this file's size cap, as shape-stage.js itself was. */
  var submitSeat = window.ShapeStage ? window.ShapeStage.createSubmitSeat({
    $: $,
    previewId: function () { return cur && cur.preview ? cur.preview.id : null; },
    rowHidden: function () { return $('submit-row').hidden; },
    choiceEl: choiceEl,
    /* The settled pick (check-stays, as corrected): the correct
     * answer alone, and only once the encounter completes —
     * derived at every seat sync. A wrong pick is never in it:
     * its spent face is its record. */
    settledId: function () {
      return cur && cur.complete ? cur.id : null;
    }
  }) : null;
  function syncSubmit() {
    if (submitButton) submitButton.sync();
    if (submitSeat) submitSeat.sync();
  }

  function lightTrace(item) {
    if (!cur || !cur.displayEl || item.trace === null) return;
    var sel = cur.shape.countKind === 'points'
      ? '[data-point="' + item.trace + '"]'
      : '[data-seg="' + item.trace + '"]';
    var node = cur.displayEl.querySelector(sel);
    if (node) node.classList.add('lit');
  }
  var shapeString = window.ShapeStage ? window.ShapeStage.createShapeString({ $: $, el: el, svgFor: function (s) { return Bank.svgFor(s); } }) : null;
  function showDisplay(shape) {
    var zone = $('display-zone');
    var art = $('display-art');
    art.innerHTML = Bank.svgFor(shape);
    zone.hidden = false; cur.displayEl = art;
  }
  function hideDisplay() {
    $('display-zone').hidden = true; $('display-art').innerHTML = '';
    if (cur) cur.displayEl = null;
  }

  function startEncounter(id, arrivalTurn) {
    var shape = Bank.shape(id);
    if (!shape) { beginTurn(); return; }
    /* A planner plan's standing deal names the direction. */
    var deal = window.SolveSession && window.SolveSession.currentDeal
      ? window.SolveSession.currentDeal() : null;
    var dir = deal && deal.subject === 'shapes' && deal.direction
      ? deal.direction : session.directionFor();
    cur = { id: id, shape: shape, dir: dir, clean: true,
      complete: false, preview: null, displayEl: null };
    $('encounter').hidden = false;
    hideCelebration();
    lastChant = '';
    var trio = Bank.trioFor(id, session.introducedIds(), Math.random);
    if (dir === 'find-shape') {
      $('sq-prompt-name').textContent = shape.name;
      $('eq-prompt').setAttribute('aria-label', 'Tap ' + shape.name);
      hideDisplay();
      buildShapeChoices(trio);
    } else {
      $('sq-prompt-name').textContent = 'the name';
      $('eq-prompt').setAttribute('aria-label', 'Tap the name');
      showDisplay(shape);
      buildNameChoices(trio);
    }
    if (shapeString) shapeString.render(shape, cur.dir);
    /* A state link's preview seed stands on arrival. */
    if (session.firstPreview) {
      var seedBtn = choiceEl(session.firstPreview);
      if (seedBtn) { cur.preview = { id: session.firstPreview }; seedBtn.classList.add('sq-preview'); }
      session.firstPreview = null;
    }
    if (patternHost) patternHost.presentExercise();
    syncSubmit(); // a fresh encounter never inherits a preview
    arrivalRender();
    if (!arrivalTurn) speakPromptSentence();
  }

  function buildShapeChoices(trio) {
    var zone = $('shape-choices');
    zone.textContent = '';
    /* The other direction's zone is EMPTIED, not merely hidden: a
     * hidden-but-populated zone can resurface over this one (2026-12-30). */
    $('name-choices').textContent = '';
    $('name-choices').hidden = true;
    zone.hidden = false;
    shuffled(trio).forEach(function (item) {
      var s = Bank.shape(item.id);
      var b = el('button', 'sq-choice');
      b.type = 'button';
      b.dataset.soundTap = '';
      b.dataset.shapeId = item.id;
      b.setAttribute('aria-label', cap(s.name));
      b.innerHTML = Bank.svgFor(s);
      b.addEventListener('click', function () { onShapeTap(item.id, b); });
      zone.appendChild(b);
    });
  }

  function buildNameChoices(trio) {
    var zone = $('name-choices');
    zone.textContent = '';
    /* Emptied, not merely hidden — see buildShapeChoices. */
    $('shape-choices').textContent = '';
    $('shape-choices').hidden = true;
    zone.hidden = false;
    shuffled(trio).forEach(function (item) {
      var s = Bank.shape(item.id);
      /* Name text ONLY — no artwork inside a name chip, by construction:
       * label, data-shape id and spoken name are the one trio item's. */
      var b = el('button', 'sq-chip', s.name);
      b.type = 'button';
      b.dataset.soundTap = '';
      b.dataset.shapeId = item.id;
      b.setAttribute('aria-label', cap(s.name));
      b.addEventListener('click', function () { onNameTap(item.id, b); });
      zone.appendChild(b);
    });
  }

  /* A tap, either direction: HEAR + PREVIEW only — it answers
   * (tapResponse: find-name's name, find-shape's pop + pulse) and
   * stands the dashed preview; tapping another swaps it. The ✓
   * alone answers; a spent or settled tap hears its revealed name. */
  function onPreviewTap(id, btn) {
    if (btn.disabled || !cur) return;
    /* The settled board (AFTER THE ANSWER): the lock does not gate it. */
    if (cur.complete) { postAnswerTap(id, btn); return; }
    if (resultLock) return;
    /* A spent item keeps its answer (hearing never ends, Word
     * decoding's spent-picture branch): its tap speaks its name —
     * the wrong submit revealed it, so the re-tap teaches it
     * (Matt, 2027-01-01) — and that is all: no preview stands for it. */
    if (ledger().excluded(id)) { spentTap(id, btn); return; }
    cur.preview = { id: id };
    Array.prototype.forEach.call(
      document.querySelectorAll('.sq-choice, .sq-chip'), function (b) {
        b.classList.toggle('sq-preview', b === btn);
      });
    tapResponse(id, btn);
    syncSubmit();
  }
  function onShapeTap(id, btn) { onPreviewTap(id, btn); }
  function onNameTap(id, btn) { onPreviewTap(id, btn); }

  function clearPreview() {
    if (cur) cur.preview = null;
    Array.prototype.forEach.call(document.querySelectorAll('.sq-preview'),
      function (b) { b.classList.remove('sq-preview'); });
    syncSubmit();
  }
  function choiceEl(id) {
    return document.querySelector(
      (cur && cur.dir === 'find-shape' ? '.sq-choice' : '.sq-chip') +
      '[data-shape-id="' + id + '"]');
  }

  /* The ✓ submit: the preview is consumed either way. The target
   * completes (praise + chant + celebration, in completeEncounter);
   * anything else is the shared wrong-pick rule — the submitted
   * shape's name spoken once, the clean first-submit spent — AND
   * the submitted item is spent in the shared ledger: excluded
   * from preview and submit for the rest of the exercise, every
   * other item stays live — and still answerable on every tap
   * (the tap path's spent branch). A spent
   * item can never stand as a preview; the check below is the
   * same backstop on the submit path. This submit is the scored
   * signal: rotation.record reads cur.clean at completion, and
   * only a wrong submit can dirty it. */
  function submitAnswer() {
    if (!cur || cur.complete || resultLock || !cur.preview) return;
    var id = cur.preview.id;
    var btn = choiceEl(id);
    clearPreview();
    if (ledger().excluded(id)) return;
    if (id === cur.id) { completeEncounter(btn); return; }
    cur.clean = false;
    ledger().recordWrong(id); // spent: the state sync paints its face
    syncChoiceStates();
    syncSubmit(); // the live check withdraws with the consumed preview; no check settles on a wrong pick
    speakItemName(id, true);
  }

  function completeEncounter(btn) {
    if (cur.complete) return;
    cur.complete = true;
    syncSubmit(); // complete: the submit row closes, and the correct answer's settled check lands in the same frame
    beginResult();
    if (btn) btn.classList.add('sq-result');
    if (cur.dir === 'find-shape') showDisplay(cur.shape);
    if (shapeString) shapeString.landing(cur.dir, cur.shape); // the answer lands: the flourish sprinkles the ANSWERED shape in the scatter's seat
    /* The scored signal is the first SUBMIT (the rotation's field
     * keeps its shared name): only a wrong submit could spend it. */
    var firstSubmit = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstSubmit, naked: false });
    void events;
    session.noteEncounter();
    stats.encounters++;
    if (firstSubmit) stats.firstSubmits++;
    lastChant = Bank.chantText(cur.shape);
    /* The committed answer, through the shared commit contract
     * (solve-party.js): the praise chain first, the presentation
     * only at its completion, so the song never sounds under praise. */
    solveParty.celebrateCommitted({
      exerciseId: 'sq-' + encountersStarted + '-' + cur.id,
      praise: function (done) {
        if (voices && voices.speakCorrectResponse) {
          /* The door takes the shape's ID; passing the object made the
           * chant settle at once, unsounded (2026-12-30 soft-lock diagnosis). */
          voices.speakCorrectResponse(++chantToken, cur.id, voiceA(), voiceB(), {
            begin: function () { if (party && party.fadeMusic) party.fadeMusic(); },
            onStep: lightTrace,
            done: function () { done(false); }
          });
        } else done(false);
      },
      present: function () { endResult(); showParty(firstSubmit); }
    });
  }

  /* ---------- the party (full, every time, IN CONTEXT) ---------- */
  function showParty(firstTap) {
    void firstTap;
    $('cheer').textContent = '';
    $('cheer').hidden = true;
    var patternCompletion = patternHost ? patternHost.settle() : null;
    exercisesDone++;
    if (party && party.fadeMusic) party.fadeMusic();
    party.present(patternCompletion);
    solveParty.watchPartySettle(); /* one post-win screen (2027-01-02): the owed visit stands here as the party settles */
  }

  $('new-mystery').addEventListener('click', function () {
    if (patternHost && patternHost.inVisit()) {
      var visitKind = patternHost.leaveVisit();
      hideCelebration();
      if (visitKind === 'return') { stage.resume(); return; }
      if (visitKind === 'entry') { beginTurn(); return; }
      /* The visit was this turn's pattern step, so the turn is
       * complete: the handoff gets its chance BEFORE the next shape
       * is dealt (shape-stage.js); this exit once dealt directly (M3). */
      if (shapeStage.tryHandoff(true)) return;
      beginTurn();
      return;
    }
    hideCelebration();
    if (patternHost && patternHost.presentVisit()) {
      $('encounter').hidden = true;
      $('chant-replay').hidden = true;
      return;
    }
    if (patternHost) patternHost.clearDue();
    /* The same handoff at the plain boundary. */
    if (shapeStage.tryHandoff()) return;
    beginTurn();
  });

  /* ---------- turns: the Stage wiring (shape-stage.js) ---------- */
  var shapeStage = window.ShapeStage.create({
    rotation: rotation, stopSpeech: stopSpeech,
    startEncounter: startEncounter, arrivalPhase: arrivalPhase,
    openPhase: function () { if (arrivalControls) arrivalControls.setPhase('open'); },
    beginArrival: arrivalBegin,
    noteDeal: function () { encountersStarted++; },
    showEncounter: function () { $('encounter').hidden = false; },
    patternHost: function () { return patternHost; },
    theme: function () { return solveParty.currentTheme(); },
    lastDir: function () { return cur ? cur.dir : null; },
    soundToggle: soundToggle, party: party, soundKey: function () { return 'sq-' + encountersStarted + '-' + (cur ? cur.id : '0'); },
    loadVoices: function (isReset) { if (isReset && voices && voices.resetCtx) voices.resetCtx(); return voices && voices.loadEssential ? voices.loadEssential(cur.id, voiceA()) : Promise.resolve(false); },
    voicesClock: function () { return voices && voices.audioClock ? voices.audioClock() : null; },
    warmVoices: function () { if (voices && voices.warm) voices.warm(); }, renderArrival: function () { arrivalRender(); },
    failedExit: function () {
      if (arrivalGate) arrivalGate.cancel();
      arrivalControls.setPhase('open'); setInput(true);
    } });
  var stage = shapeStage.stage;

  /* Every turn is dealt through the Solve Stage (shape-stage.js). */
  function beginTurn() { return stage.deal(); }

  /* ---------- boot: the entry visit, or straight in ----------
   * A session entry (no state link) presents the pattern
   * visit first; the first deal is then the visit's exit.
   * A state link deals at once. The deal commits through
   * the Stage, whose first commit is the gate release. */
  soundToggle.update();
  if (party && party.warmJingles) party.warmJingles();
  entryVisitStood = !!(patternHost && !spec && !(planArrival && planArrival.picked) && patternHost.presentEntryVisit());
  if (entryVisitStood) stage.commitEntry(); /* the visit's entry commit releases the gate */
  else beginTurn();
})();
