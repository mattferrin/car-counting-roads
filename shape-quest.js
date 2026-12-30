/* Shape Solve — page controller.
 *
 * A first-class Solve page: shapes as the subject, declared
 * to the shared machinery the way Count Solve declares
 * numbers. The page wears the app's own chrome, presents its
 * question in the shared equation bar and celebrates through
 * the shared QuestCelebration system (word-quest-celebration.js
 * via solve-party.js) with the app's own opening and closing
 * songs — nothing here has a song, a celebration or a speech
 * channel of its own. Speech goes through the one Shapes door
 * (shapes-voices.js: canonical name clips or silence, the
 * counted middle on the canonical number sprites, never a
 * device voice), and the session's first question waits
 * behind the shared framing gate (solve-framing.js), exactly
 * as Count Solve's arrival does.
 *
 * The two directions:
 *   find-shape (Direction A) — the shape's name is spoken
 *     (canonical clip, when it exists) and shown; three shape
 *     choices appear: the target, its true rival, and one
 *     other, drawn only from shapes already introduced.
 *   find-name (Direction B) — the shape is shown with no name
 *     given; three NAME CHIPS appear — chips carrying the name
 *     text only, never shape artwork (the target shape stands
 *     once, in the display; a shape inside a choice would give
 *     the answer away by matching).
 *
 * THE SEPARATE-SUBMIT MODEL (Matt, 2026-12-30, the model he
 * approved for Word Solve and shipped there in #312, applied
 * here the same day after his find-shape device report —
 * "hitting is submitting; shouldn't we be trying to make it
 * a two step process consistently in all exercises"): TAPS
 * NEVER ANSWER, in either direction. A tap only HEARS — it
 * speaks the tapped item's name, freely and repeatedly
 * (repetition is listening; no tap count signals a choice) —
 * and stands the item as a faint/dashed PREVIEW, freely
 * changeable. Only the ✓ button commits, through the shared
 * submit door (reading-submit.js's button factory, the same
 * mechanism Word Solve binds; the ✓ shows only while a
 * preview stands). Praise, the wrong-pick response and
 * scoring run ONLY on the first submit: the rotation's
 * signal is the first SUBMIT, never a tap. (An earlier
 * one-tap-answers draft of this fix was built and discarded
 * unpublished the same morning, on this redirect.)
 *
 * A wrong SUBMIT follows the shared Count rule (post-#294):
 * the submitted shape's own name speaks once, and nothing
 * else — no "Almost!", no fact, no chant. The preview is
 * consumed, AND the submitted item is retired for the rest
 * of the exercise — Word Solve's tried-key treatment
 * (reading-submit.js's encoding commit + reading-keyboard
 * .js's state sync, 2026-12-30): it is marked tried
 * (the `locked` class, greyed), disabled so it no longer
 * presents as a live button (the shared :disabled rule
 * flattens its ledge), and it can neither be previewed nor
 * submitted again by any path. Preview taps BEFORE any
 * submit stay unlimited and free — only a wrong submit
 * retires. Every other item, the correct one included,
 * stays live, and a new exercise starts with nothing
 * retired. Praise
 * ("Good job! You're right.") belongs to the correct submit
 * alone, and its sequence — praise, then the shape's chant,
 * whole -> counted -> whole while the outline traces one
 * side per number — is the one result the tap-result lock
 * holds for.
 *
 * The pattern step is the shared session's, hosted exactly
 * as Count Solve hosts it (shape-quest-pattern.js over
 * solve-pattern-host.js). The entry model is Count Solve's:
 * the page boots on any arrival — a well-formed /test/ state
 * link seeds its session; a Solve plan arrival (the picker's
 * Play, or another Solve page's handoff) plays its plan
 * turn; anything else plays the ordinary session the
 * Parental Settings describe. There is no flag.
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
      var j = Math.floor(Math.random() * (i + 1));
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  var spec = parseScenario(window.location.hash || '',
    window.location.pathname || '');
  /* A plan-driven arrival is consumed exactly once; it
   * carries the rotation snapshot across the page change so
   * shape progress survives the mix, like the word page's. */
  var planArrival = (!spec && window.SolveSession && window.SolveSession.shapesArrival)
    ? window.SolveSession.shapesArrival() : null;

  /* ---------- sound (session only, the shared toggle) ---------- */
  var soundToggle = window.SolveSound.create({
    button: function () { return $('sound-toggle'); },
    voices: function () { return voices; },
    party: function () { return party; }
  });
  function soundOn() { return soundToggle.on(); }

  var chantToken = 0;
  var lastChant = '';
  function stopSpeech() {
    chantToken++;
    endResult();
    if (voices && voices.stop) voices.stop();
  }

  /* ---------- the tap-result lock (the correct sequence's
   * alone, as on the Count page: a wrong pick never takes
   * it) ---------- */
  var resultLock = false;
  var replayLock = false;
  function beginResult() { resultLock = true; syncResultLock(); }
  function endResult() {
    if (!resultLock) return;
    resultLock = false;
    syncResultLock();
  }
  /* The choices' pressable state as a pure reflection of
   * the encounter state — Word Solve's keyboard sync
   * (reading-keyboard.js) applied here: a choice is disabled
   * exactly when the encounter says so — the result lock, or
   * this item retired by a wrong submit (cur.tried) — and a
   * tried item carries the `locked` class (grey in
   * shape-quest.css). Re-derived after every change, so no
   * lock release can resurrect a retired item. */
  function syncChoiceStates() {
    Array.prototype.forEach.call(
      document.querySelectorAll('.sq-choice, .sq-chip'), function (b) {
        var tried = !!(cur && cur.tried && cur.tried[b.dataset.shapeId]);
        b.disabled = !!resultLock || tried;
        b.classList.toggle('locked', tried);
      });
  }
  function syncResultLock() {
    syncChoiceStates();
    var replay = $('chant-replay');
    if (replay) replay.disabled = !!(resultLock || replayLock);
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
    report: function (info) { window.ShapeQuest.nameClips = info; }
  }) : null;
  if (voices && voices.warm) voices.warm();
  var stats = { encounters: 0, firstSubmits: 0 };
  var exercisesDone = 0;

  var patternHost = window.ShapeQuestPattern ? window.ShapeQuestPattern.create({
    eqbar: document.querySelector('.eqbar'), $: $, doc: document,
    soundOn: function () { return soundOn; },
    reducedMotion: solveParty.reducedMotion,
    returnAvailable: function () { return !!cur && !cur.complete; },
    onReturnVisit: function () {
      $('encounter').hidden = true;
      $('chant-replay').hidden = true;
    }
  }) : null;

  /* ---------- session state, as data (for the suites) ---------- */
  window.ShapeQuest.chantText = function () { return lastChant; };
  window.ShapeQuest.statText = function () {
    return 'Encounters completed: ' + stats.encounters +
      ' · First-submit completions: ' + stats.firstSubmits +
      ' · Exercises done: ' + exercisesDone +
      ' · Introduced: ' + session.introducedIds().join(', ');
  };
  window.ShapeQuest.rotationText = function () {
    return rotation.active.map(function (w) {
      return w.id + ' · stage ' + w.stage + ' · streak ' + w.streak +
        ' · encounters ' + w.encounters + ' · counter ' + rotation.counters[w.id];
    }).join('\n');
  };
  window.ShapeQuest.patternText = function () {
    var state = patternHost ? patternHost.sessionState() : null;
    var a = PP.analyze(state && state.patternPlay
      ? state.patternPlay : PP.createState());
    return 'icons: ' + (a.icons.join(', ') || '—') +
      ' · stash: ' + (a.stash || '—') + ' · cycles: ' + a.completedCycles;
  };

  /* ---------- the arrival (the session's first turn) ----------
   * Song first, finished, then the question — through the
   * shared framing gate, the Count arrival's settled model,
   * in its smallest form: the page's one question button
   * (chant-replay) carries Start while the song plays, and
   * the exercise's input is ABSENT until the question has
   * sounded. Later turns attempt no song and ask at once. */
  var arrivalPhase = 'none'; // none | song | question | open
  var arrivalGate = window.SolveFraming ? window.SolveFraming.gate() : null;
  function arrivalRender() {
    var btn = $('chant-replay');
    if (!btn) return;
    var label = btn.querySelector('span');
    if (arrivalPhase === 'song') {
      btn.hidden = false; btn.disabled = false;
      if (label) label.textContent = 'Start';
      btn.setAttribute('aria-label', 'Start');
    } else if (arrivalPhase === 'question') {
      btn.hidden = false; btn.disabled = true;
      if (label) label.textContent = 'Listen';
      btn.setAttribute('aria-label', 'Listen — the question is playing');
    } else if (arrivalPhase === 'open') {
      if (label) label.textContent = 'Hear again';
      btn.setAttribute('aria-label', 'Hear again');
      btn.disabled = false;
      btn.hidden = !(cur && cur.dir === 'find-shape');
    } else {
      btn.hidden = !(cur && cur.dir === 'find-shape' && !cur.complete);
    }
  }
  function setInput(open) {
    $('shape-choices').style.visibility = open ? '' : 'hidden';
    $('name-choices').style.visibility = open ? '' : 'hidden';
    /* The ✓ row is input too: a seeded preview can stand
     * during the arrival song, and its ✓ waits with the
     * choices until the question opens. */
    $('submit-row').style.visibility = open ? '' : 'hidden';
  }
  function arrivalBegin() {
    arrivalPhase = 'song';
    setInput(false);
    arrivalRender();
    var opening = party && party.playOpening
      ? party.playOpening('sq-arrival-' + (cur ? cur.id : '0')) : null;
    if (arrivalGate) {
      arrivalGate.arm({ attempt: opening, settle: 'finished',
        isPlaying: function () {
          return !!(party && party.openingPlaying && party.openingPlaying());
        },
        boundMs: 6000,
        run: function () {
          if (arrivalPhase !== 'song') return;
          arrivalPhase = 'question';
          arrivalRender();
          runArrivalQuestion(function () {
            if (arrivalPhase !== 'question') return;
            arrivalPhase = 'open';
            setInput(true);
            arrivalRender();
          });
        } });
    } else {
      arrivalPhase = 'open';
      setInput(true);
      arrivalRender();
    }
  }
  function runArrivalQuestion(done) {
    if (!cur) { done(); return; }
    if (cur.dir === 'find-shape') speakPromptName(done);
    else done();
  }
  $('chant-replay').addEventListener('click', function () {
    if (arrivalPhase === 'song') {
      if (party && party.fadeMusic) party.fadeMusic();
      if (arrivalGate && arrivalGate.isArmed()) arrivalGate.release();
      return;
    }
    if (arrivalPhase !== 'open' && arrivalPhase !== 'none') return;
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
    if (voices && voices.speakShapeName) {
      voices.speakShapeName(chantToken, id, voiceA(), null);
    }
  }

  /* ---------- encounter state ---------- */
  var cur = null;

  /* ---------- the ✓ submit (the shared door) ----------
   * reading-submit.js's button factory — the same mechanism
   * Word Solve binds — derives the row's visibility from
   * the encounter state alone (a preview stands, the
   * encounter not complete). This page passes its own row /
   * button elements and its own dispatch; the visibility
   * rule and the press hand-off are the shared ones. */
  var submitButton = window.ReadingSubmit ? window.ReadingSubmit.createButton({
    $: $,
    row: function () { return $('submit-row'); },
    btn: function () { return $('sq-submit'); },
    cur: function () { return cur; },
    submit: function () { submitAnswer(); }
  }) : null;
  function syncSubmit() { if (submitButton) submitButton.sync(); }

  function lightTrace(item) {
    if (!cur || !cur.displayEl) return;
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
    zone.hidden = false;
    cur.displayEl = art;
  }
  function hideDisplay() {
    $('display-zone').hidden = true;
    $('display-art').innerHTML = '';
    if (cur) cur.displayEl = null;
  }

  function startEncounter(id) {
    var shape = Bank.shape(id);
    if (!shape) { beginTurn(); return; }
    var dir = session.directionFor();
    cur = { id: id, shape: shape, dir: dir, clean: true,
      complete: false, preview: null, tried: {}, displayEl: null };
    $('encounter').hidden = false;
    hideCelebration();
    lastChant = '';
    var trio = Bank.trioFor(id, session.introducedIds(), Math.random);
    if (dir === 'find-shape') {
      $('eq-prompt').textContent = 'Find this shape:';
      $('shape-prompt').textContent = cap(shape.name);
      $('shape-prompt').setAttribute('aria-label',
        'Find this shape: ' + shape.name);
      hideDisplay();
      buildShapeChoices(trio);
    } else {
      $('eq-prompt').textContent = 'Find its name:';
      $('shape-prompt').textContent = '?';
      $('shape-prompt').setAttribute('aria-label',
        'Which shape is this? Find its name.');
      showDisplay(shape);
      buildNameChoices(trio);
    }
    /* A state link's preview seed: the named choice stands
     * as this encounter's preview on arrival (no speech —
     * the seed is a state, not a tap), so one ✓ tap
     * reproduces the submit. Consumed by the first
     * encounter that can stand it; a seed naming a shape
     * outside the dealt trio stands nothing. */
    if (session.firstPreview) {
      var seedBtn = choiceEl(session.firstPreview);
      if (seedBtn) {
        cur.preview = { id: session.firstPreview };
        seedBtn.classList.add('sq-preview');
      }
      session.firstPreview = null;
    }
    if (patternHost) patternHost.presentExercise();
    syncSubmit(); // a fresh encounter never inherits a preview
    arrivalRender();
    if (arrivalPhase !== 'song' && dir === 'find-shape') speakPromptName();
  }

  function buildShapeChoices(trio) {
    var zone = $('shape-choices');
    zone.textContent = '';
    /* The other direction's zone is EMPTIED, not merely
     * hidden: a hidden-but-populated zone can resurface
     * (a display rule defeating [hidden]) with the previous
     * exercise's live, result-marked choices standing over
     * this exercise — the 2026-12-30 device defect. */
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
    /* Emptied, not merely hidden — see buildShapeChoices.
     * At arrival no chip carries any selected/pressed state:
     * the chips are built fresh here and nothing marks one
     * until an answer lands. */
    $('shape-choices').textContent = '';
    $('shape-choices').hidden = true;
    zone.hidden = false;
    shuffled(trio).forEach(function (item) {
      var s = Bank.shape(item.id);
      /* Name text ONLY — no artwork inside a name chip, by
       * construction: the chip's label, its data-shape id
       * and the name it speaks are the one trio item's. */
      var b = el('button', 'sq-chip', s.name);
      b.type = 'button';
      b.dataset.shapeId = item.id;
      b.setAttribute('aria-label', cap(s.name));
      b.addEventListener('click', function () { onNameTap(item.id, b); });
      zone.appendChild(b);
    });
  }

  /* A tap, either direction: HEAR + PREVIEW only. It speaks
   * the tapped item's name and stands the item as the
   * dashed preview; tapping another item swaps the preview,
   * re-tapping the previewed one just hears it again.
   * Nothing is recorded, nothing locks, no response fires —
   * the ✓ is the only answer. */
  function onPreviewTap(id, btn) {
    /* A retired item neither previews nor sounds — Word's
     * hear guard, on the button and the state, so no path
     * can stand it again. */
    if (btn.disabled || !cur || cur.complete || resultLock ||
        (cur.tried && cur.tried[id])) return;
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
    Array.prototype.forEach.call(
      document.querySelectorAll('.sq-preview'), function (b) {
        b.classList.remove('sq-preview');
      });
    syncSubmit();
  }
  function choiceEl(id) {
    return document.querySelector(
      (cur && cur.dir === 'find-shape' ? '.sq-choice' : '.sq-chip') +
      '[data-shape-id="' + id + '"]');
  }

  /* The ✓ submit: the preview is consumed either way. The
   * target completes (praise + chant + celebration through
   * celebrateCommitted in completeEncounter); anything else
   * is the shared wrong-pick rule — the submitted shape's
   * name spoken once, the encounter's clean first-submit
   * spent — AND the submitted item retires (cur.tried, the
   * tried-key treatment above): it leaves the board as a
   * button for the rest of the exercise, while every other
   * item stays live. A preview naming a retired item can
   * never stand (the hear guard), and the guard below is
   * the same backstop on the submit path itself. This
   * submit is the encounter's scored signal:
   * rotation.record reads cur.clean at completion, and only
   * a wrong submit can dirty it. */
  function submitAnswer() {
    if (!cur || cur.complete || resultLock || !cur.preview) return;
    var id = cur.preview.id;
    var btn = choiceEl(id);
    clearPreview();
    if (cur.tried && cur.tried[id]) return;
    if (id === cur.id) { completeEncounter(btn); return; }
    cur.clean = false;
    cur.tried[id] = true; // tried: the state sync retires it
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
    /* The scored signal is the first SUBMIT (the rotation's
     * field keeps its shared name): cur.clean survived every
     * tap — only a wrong submit could spend it. */
    var firstSubmit = cur.clean;
    var events = rotation.record(cur.id, { firstTap: firstSubmit, naked: false });
    void events;
    session.noteEncounter();
    stats.encounters++;
    if (firstSubmit) stats.firstSubmits++;
    lastChant = Bank.chantText(cur.shape);
    /* The committed answer, through the shared commit
     * contract (solve-party.js): the praise chain first,
     * the party presentation only at its completion, so
     * the celebration song can never sound under the
     * praise or be cut by it. */
    solveParty.celebrateCommitted({
      exerciseId: 'sq-' + encountersStarted + '-' + cur.id,
      praise: function (done) {
        if (voices && voices.speakCorrectResponse) {
          /* The door takes the shape's ID (its other
           * callers pass ids); passing the shape object
           * here made the chant look the object up as an
           * id, find nothing, and settle at once — the
           * counted chant never sounded after a correct
           * submit (found in the 2026-12-30 soft-lock
           * diagnosis of this chain). */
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
      if (wasReturn) { $('encounter').hidden = false;
        patternHost.presentExercise(); return; }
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
    /* The shared Solve session's Next door: another subject's
     * turn forwards to its page; otherwise play continues
     * here. */
    if (window.SolveSession && window.SolveSession.advanceFrom &&
        window.SolveSession.advanceFrom('shapes', {
          page: 'shape-quest.html',
          theme: solveParty.currentTheme(),
          snapshot: rotation.snapshot()
        })) return;
    beginTurn();
  });

  /* ---------- turns ---------- */
  function beginTurn() {
    stopSpeech();
    var pick = session.firstPick || rotation.next();
    session.firstPick = null;
    if (!pick) return;
    if (pick.via === 'forced') rotation.forcePlay(pick.id);
    encountersStarted++;
    var isArrival = arrivalPhase === 'none';
    if (isArrival) arrivalPhase = 'song';
    startEncounter(pick.id);
    if (isArrival) arrivalBegin();
    else arrivalPhase = 'open';
  }

  function releaseGate() {
    document.body.classList.remove('quest-initializing');
    var page = document.querySelector('.page');
    if (page) page.removeAttribute('inert');
    if (window.__mathachooStartup) window.__mathachooStartup.ready();
  }

  /* ---------- boot: straight into the first exercise ---------- */
  soundToggle.update();
  if (party && party.warmJingles) party.warmJingles();
  beginTurn();
  releaseGate();
})();
