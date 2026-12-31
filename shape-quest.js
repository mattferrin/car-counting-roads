/* Shape Solve — page controller.
 *
 * A first-class Solve page: shapes as the subject, declared to the
 * shared machinery the way Count Solve declares numbers. The page
 * wears the app's own chrome, presents its question in the shared
 * equation bar and celebrates through the shared QuestCelebration
 * system (word-quest-celebration.js via solve-party.js) — nothing
 * here has a song, celebration or speech channel of its own.
 * Speech goes through the one Shapes door (shapes-voices.js:
 * canonical name clips or silence, the counted middle on the
 * canonical number sprites, never a device voice), and the first
 * question waits behind the shared framing gate (solve-framing.js).
 *
 * The two directions: find-shape (A) — the shape's name is spoken
 * and shown; three shape choices appear: the target, its true
 * rival, and one other, drawn only from shapes already introduced.
 * find-name (B) — the shape is shown with no name given; three
 * NAME CHIPS appear, carrying the name text only, never shape
 * artwork (a shape inside a choice would give the answer away).
 *
 * THE SEPARATE-SUBMIT MODEL (Matt, 2026-12-30, approved for Word
 * Solve and shipped there in #312, applied here the same day after
 * his find-shape device report — "hitting is submitting; shouldn't
 * we be trying to make it a two step process consistently in all
 * exercises"): TAPS NEVER ANSWER, in either direction. A tap only
 * HEARS — it speaks the tapped item's name, freely and repeatedly
 * (repetition is listening; no tap count signals a choice) — and
 * stands the item as a faint/dashed PREVIEW, freely changeable.
 * Only the ✓ button commits, through the shared submit door
 * (reading-submit.js's button factory, Word Solve's own mechanism;
 * the ✓ shows only while a preview stands). Praise, the wrong-pick
 * response and scoring run ONLY on the first submit: the rotation's
 * signal is the first SUBMIT, never a tap. (A one-tap-answers draft
 * was built and discarded unpublished that morning.)
 *
 * A wrong SUBMIT follows the shared Count rule (post-#294): the
 * submitted shape's own name speaks once, and nothing else — no
 * "Almost!", no fact, no chant. The preview is consumed, AND the
 * submitted item is SPENT for the rest of the exercise — the
 * shared submit ledger's exclusion (solve-submit-ledger.js, the
 * memory Word decoding and Count consume): marked spent (the
 * `locked` class, greyed — Word's spent face), and it can neither
 * be previewed nor submitted again by any path. But spent is
 * unsubmittable only, never unhearable or unclickable (HEARING
 * NEVER ENDS, Matt, 2026-12-30): the item is NOT disabled, and
 * every later tap on it speaks its name again, like every tap
 * on every other item. Preview taps BEFORE any submit stay
 * unlimited — only a wrong submit spends. Every other item, the
 * correct one included, stays live; a new exercise starts with
 * a clean ledger. Praise ("Good job! You're right.")
 * belongs to the correct submit alone, and its sequence — praise,
 * then the shape's chant, whole -> counted -> whole while the
 * outline traces one side per number — is the one result the
 * tap-result lock holds for.
 *
 * The pattern step is the shared session's, hosted exactly as Count
 * Solve hosts it (shape-quest-pattern.js over solve-pattern-host.js).
 * The entry model is Count Solve's: the page boots on any arrival —
 * a state link seeds its session, a Solve plan arrival plays its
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
   * exactly when the result lock holds — never for a spent
   * choice, which wears the `locked` face and stays tappable
   * so its name can be heard on every tap (hearing never
   * ends); only its preview and submit are gone. */
  function syncChoiceStates() {
    Array.prototype.forEach.call(
      document.querySelectorAll('.sq-choice, .sq-chip'), function (b) {
        var spent = !!(cur && ledger().excluded(b.dataset.shapeId));
        b.disabled = !!resultLock;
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
    soundOn: soundOn, stopSpeech: stopSpeech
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
   * Song first, finished, then the question — through the shared
   * framing gate, and the seat through the ONE shared
   * arrival-controls pattern (solve-framing.js), whose single
   * phase state this block drives. This page's seat is the
   * pattern's single (lower) seat, find-shape only; the retired
   * 'Listen' face is the pattern's, not this page's. Muted, the
   * arrival opens at once. Later turns attempt no song. */
  var arrivalGate = window.SolveFraming ? window.SolveFraming.gate() : null;
  var arrivalControls = window.SolveFraming ? window.SolveFraming.arrivalControls({
    top: null, lower: $('chant-replay'), note: $('sq-muted-note'),
    muted: function () { return soundToggle.effectiveMuted(); },
    locked: function () { return !!(resultLock || replayLock); },
    applies: function () {
      return !!(cur && cur.dir === 'find-shape' && !cur.complete);
    }
  }) : null;
  function arrivalPhase() { return arrivalControls ? arrivalControls.phase() : 'none'; }
  function arrivalRender() { if (arrivalControls) arrivalControls.render(); }
  function setInput(open) {
    $('shape-choices').style.visibility = open ? '' : 'hidden';
    $('name-choices').style.visibility = open ? '' : 'hidden';
    $('submit-row').style.visibility = open ? '' : 'hidden';
  }
  function arrivalBegin() {
    if (!arrivalControls) { setInput(true); return; }
    if (soundToggle.effectiveMuted()) {
      if (arrivalGate) arrivalGate.cancel();
      arrivalControls.setPhase('open');
      setInput(true);
      return;
    }
    arrivalControls.setPhase('song');
    setInput(false);
    /* The opening's scope is the Stage's current spec; a fresh entry attempts fresh (playOpeningFresh — a previous document's claim must not refuse it). */
    var openingId = 'sq-arrival-' + (stage.current() ? stage.current().exerciseId : '0');
    var opening = party && party.playOpeningFresh ? party.playOpeningFresh(openingId) : party && party.playOpening ? party.playOpening(openingId) : null;
    if (shapeStage) shapeStage.judgeSound(opening, true);
    if (arrivalGate) {
      arrivalGate.arm({ attempt: opening, settle: 'finished',
        isPlaying: function () {
          return !!(party && party.openingPlaying && party.openingPlaying());
        },
        boundMs: 6000,
        run: function () {
          if (arrivalPhase() !== 'song') return;
          arrivalControls.setPhase('question');
          runArrivalQuestion(function () {
            if (arrivalPhase() !== 'question') return;
            arrivalControls.setPhase('open');
            setInput(true);
          });
        } });
    } else {
      arrivalControls.setPhase('open');
      setInput(true);
    }
  }
  function runArrivalQuestion(done) {
    if (!cur) { done(); return; }
    if (cur.dir === 'find-shape') speakPromptName(done);
    else done();
  }
  $('chant-replay').addEventListener('click', function () {
    if (arrivalPhase() === 'song') {
      if (party && party.fadeMusic) party.fadeMusic();
      if (arrivalGate && arrivalGate.isArmed()) arrivalGate.release();
      return;
    }
    if (arrivalPhase() !== 'open' && arrivalPhase() !== 'none') return;
    if (!cur || cur.dir !== 'find-shape' || resultLock || replayLock) return;
    replayLock = true;
    syncResultLock();
    speakPromptName(function () {
      replayLock = false;
      syncResultLock();
    });
  });

  /* ---------- voices dispatch ---------- */
  var encountersStarted = 0;
  function voiceA() { return encountersStarted % 2 === 0 ? 'boy' : 'girl'; }
  function voiceB() { return voiceA() === 'boy' ? 'girl' : 'boy'; }
  function speakPromptName(done) {
    if (voices && voices.speakShapeName) {
      voices.speakShapeName(chantToken, cur.id, voiceA(), done || function () {});
    } else if (done) done();
  }
  function speakItemName(id) {
    if (voices && voices.speakShapeName) voices.speakShapeName(chantToken, id, voiceA(), null);
  }

  /* ---------- encounter state ---------- */
  var cur = null;
  /* The encounter's wrong-submit ledger (solve-submit-ledger.js). */
  function ledger() { return window.SolveSubmitLedger.forCur(cur); }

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
  function syncSubmit() {
    if (submitButton) { submitButton.sync(); positionSubmit(); reseatSubmit(); }
  }

  /* The ✓ stands under the PREVIEWED choice (Matt, 2026-12-30):
   * this row is no keyboard, so the button travels to the
   * previewed choice's centre. The seat is ABSOLUTE, computed
   * from the button's UNTRANSFORMED centre: a button's rect
   * includes whatever translate it already carries — settled,
   * or mid-transition (the .18s travel means a re-seat almost
   * always reads a moving button) — so the current translate,
   * read from the computed transform in the same synchronous
   * pass, comes back off the rect before the delta is taken.
   * The first build read the raw rect and set the delta as the
   * seat, so every re-seat landed at target − previous seat:
   * one seat away, or off the screen entirely when the previous
   * seat was a far column (Matt's device, build 3fa36e7,
   * live-driven L→M→R→L: centres 106/270/438 seated
   * 106/438/270/106). Measured this way the seat is idempotent
   * — N calls from any starting seat land the identical dx. */
  function ownTranslateX(elm) {
    var t = (window.getComputedStyle && window.getComputedStyle(elm).transform) || '';
    var m = /^matrix3d\(([^)]*)\)$/.exec(t) || /^matrix\(([^)]*)\)$/.exec(t);
    if (m) return parseFloat(m[1].split(',')[t.indexOf('matrix3d') === 0 ? 12 : 4]) || 0;
    m = /translateX\((-?[\d.]+)px\)/.exec(t);
    return m ? parseFloat(m[1]) || 0 : 0;
  }
  function positionSubmit() {
    var btn = $('sq-submit');
    if (!btn) return;
    var target = (cur && cur.preview && !$('submit-row').hidden)
      ? choiceEl(cur.preview.id) : null;
    if (!target) { btn.style.transform = ''; return; }
    var br = btn.getBoundingClientRect(), tr = target.getBoundingClientRect();
    var dx = Math.round(tr.left + tr.width / 2 -
      (br.left - ownTranslateX(btn) + br.width / 2));
    btn.style.transform = dx ? 'translateX(' + dx + 'px)' : '';
  }
  /* One after-frame confirmation per sync: a choice can still move after
   * the synchronous seat, and the absolute seat makes re-measuring safe. */
  var submitRaf = 0;
  function reseatSubmit() {
    if (submitRaf || !window.requestAnimationFrame) return;
    submitRaf = window.requestAnimationFrame(function () {
      submitRaf = 0; positionSubmit();
    });
  }
  window.addEventListener('resize', function () { positionSubmit(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { positionSubmit(); });
  }

  function lightTrace(item) {
    if (!cur || !cur.displayEl || item.trace === null) return;
    var sel = cur.shape.countKind === 'points'
      ? '[data-point="' + item.trace + '"]'
      : '[data-seg="' + item.trace + '"]';
    var node = cur.displayEl.querySelector(sel);
    if (node) node.classList.add('lit');
  }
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

  function startEncounter(id) {
    var shape = Bank.shape(id);
    if (!shape) { beginTurn(); return; }
    var dir = session.directionFor();
    cur = { id: id, shape: shape, dir: dir, clean: true,
      complete: false, preview: null, displayEl: null };
    $('encounter').hidden = false;
    hideCelebration();
    lastChant = '';
    var trio = Bank.trioFor(id, session.introducedIds(), Math.random);
    if (dir === 'find-shape') {
      $('eq-prompt').textContent = 'Tap';
      $('shape-prompt').textContent = shape.name + '.';
      $('shape-prompt').setAttribute('aria-label', 'Tap ' + shape.name + '.');
      hideDisplay();
      buildShapeChoices(trio);
    } else {
      $('eq-prompt').textContent = 'Tap the name.';
      $('shape-prompt').textContent = '?';
      $('shape-prompt').setAttribute('aria-label', 'Tap the name.');
      showDisplay(shape);
      buildNameChoices(trio);
    }
    /* A state link's preview seed stands on arrival (no speech). */
    if (session.firstPreview) {
      var seedBtn = choiceEl(session.firstPreview);
      if (seedBtn) { cur.preview = { id: session.firstPreview }; seedBtn.classList.add('sq-preview'); }
      session.firstPreview = null;
    }
    if (patternHost) patternHost.presentExercise();
    syncSubmit(); // a fresh encounter never inherits a preview
    arrivalRender();
    if (arrivalPhase() !== 'song' && dir === 'find-shape') speakPromptName();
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
      b.dataset.shapeId = item.id;
      b.setAttribute('aria-label', cap(s.name));
      b.addEventListener('click', function () { onNameTap(item.id, b); });
      zone.appendChild(b);
    });
  }

  /* A tap, either direction: HEAR + PREVIEW only — it speaks the name and
   * stands the dashed preview; tapping another swaps it. The ✓ alone answers. */
  function onPreviewTap(id, btn) {
    if (btn.disabled || !cur || cur.complete || resultLock) return;
    /* A spent item keeps its voice (hearing never ends, Word
     * decoding's spent-picture branch): its tap speaks the name
     * and that is all — no preview stands for it. */
    if (ledger().excluded(id)) { speakItemName(id); return; }
    cur.preview = { id: id };
    Array.prototype.forEach.call(
      document.querySelectorAll('.sq-choice, .sq-chip'), function (b) {
        b.classList.toggle('sq-preview', b === btn);
      });
    speakItemName(id);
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
   * other item stays live — and still hearable on every tap (the
   * tap path's spent branch). A spent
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
    speakItemName(id);
  }

  function completeEncounter(btn) {
    if (cur.complete) return;
    cur.complete = true;
    syncSubmit(); // complete: the submit row closes with the encounter
    beginResult();
    if (btn) btn.classList.add('sq-result');
    if (cur.dir === 'find-shape') showDisplay(cur.shape);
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
  }

  $('new-mystery').addEventListener('click', function () {
    if (patternHost && patternHost.inVisit()) {
      var wasReturn = patternHost.leaveVisit() === 'return';
      hideCelebration();
      if (wasReturn) { stage.resume(); return; }
      /* The visit was this turn's pattern step, so the turn is
       * complete: the handoff gets its chance BEFORE the next shape
       * is dealt (shape-stage.js); this exit once dealt directly (M3). */
      if (shapeStage.tryHandoff()) return;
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
    songPhase: function () { if (arrivalControls) arrivalControls.setPhase('song'); },
    openPhase: function () { if (arrivalControls) arrivalControls.setPhase('open'); },
    beginArrival: arrivalBegin,
    noteDeal: function () { encountersStarted++; },
    showEncounter: function () { $('encounter').hidden = false; },
    patternHost: function () { return patternHost; },
    theme: function () { return solveParty.currentTheme(); },
    soundToggle: soundToggle, party: party, soundKey: function () { return 'sq-' + encountersStarted + '-' + (cur ? cur.id : '0'); },
    loadVoices: function (isReset) { if (isReset && voices && voices.resetCtx) voices.resetCtx(); return voices && voices.loadEssential ? voices.loadEssential(cur.id, voiceA()) : Promise.resolve(false); },
    warmVoices: function () { if (voices && voices.warm) voices.warm(); }, renderArrival: function () { arrivalRender(); },
    failedExit: function () {
      if (arrivalGate) arrivalGate.cancel();
      arrivalControls.setPhase('open'); setInput(true);
    } });
  var stage = shapeStage.stage;

  /* Every turn is dealt through the Solve Stage (shape-stage.js):
   * rotation.next() is the only deal, the Stage's commit the only paint. */
  function beginTurn() { return stage.deal(); }

  /* ---------- boot: the first deal commits through the Stage,
   * whose first commit is the gate release (SolveStage's own). */
  soundToggle.update();
  if (party && party.warmJingles) party.warmJingles();
  beginTurn();
})();
