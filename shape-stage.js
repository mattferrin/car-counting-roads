/* Shape Solve — the page's Solve Stage wiring and the
 * unified handoff (shape-stage.js), split from
 * shape-quest.js at the size cap the way word-stage.js
 * was split from word-quest.js.
 *
 * THE STAGE (solve-stage.js): resolveTurn resolves the
 * next exercise from the rotation (next() is the only
 * deal; a recorded opening the seed made is consumed
 * inside it) and the Stage's commit paints it through
 * paintTurn. The session's first turn is the arrival:
 * its spec carries arrival: true, startEncounter stands
 * the encounter without asking (the arrival turn's
 * question is the arrival's to run), and paintTurn runs
 * the arrival's begin after the encounter stands —
 * later turns open at once. The Stage's first commit is
 * the page's only gate release.
 *
 * THE HANDOFF: the unified Solve plan's Next-boundary
 * door, one for BOTH of the controller's Next paths —
 * the plain boundary and the pattern-visit exit. The
 * visit exit once skipped it (the M3 defect of the
 * one-paint-door investigation, 2026-12-30): leaving a
 * pattern visit dealt the next shape here even when the
 * plan's next turn belonged to another subject, where
 * Count and Word both offer the handoff first. The door
 * lives beside the deal here so no Next path can grow a
 * second, lesser exit again.
 *
 * deps: { rotation, stopSpeech(), startEncounter(id, arrivalTurn),
 *   arrivalPhase(), openPhase(),
 *   beginArrival(), noteDeal(), showEncounter(),
 *   patternHost(), theme(), soundToggle, party,
 *   soundKey(), loadVoices(), warmVoices(), renderArrival(), failedExit() }.
 *
 * This file also hosts the ✓ submit seat (createSubmitSeat,
 * split from shape-quest.js at its size cap in the
 * 2026-12-31 tap-sound build, the same reason this file
 * exists): deps { $, previewId(), rowHidden(), choiceEl(id) }.
 * The tap answers (createTapAnswers) split here in the
 * post-correct build for the same reason: deps
 * { dir(), speakItemName(id), tapPop() }.
 *
 * THE SOUND DETECTOR (solve-sound-judge.js) lives here
 * too, with the deal: judgeSound and the toggle's
 * verdict watch are at the bottom of create().
 */
(function () {
  'use strict';

  function create(deps) {
    var rotation = deps.rotation;
    var stage = window.SolveStage.create({
      subject: 'shapes', resolve: resolveTurn, paint: paintTurn,
      repaint: function () {
        deps.showEncounter();
        var host = deps.patternHost();
        if (host) host.presentExercise();
      },
      releaseGate: window.SolveStage.releaseGate });

    function resolveTurn() {
      deps.stopSpeech();
      /* The planner's shown-debt / interest pick, as on the
       * word Stage: forcePlay keeps the rotation's counters
       * the one bookkeeping. */
      var owed = window.SolveSession && window.SolveSession.planPick
        ? window.SolveSession.planPick('shapes') : null;
      var pick = (owed && rotation.forcePlay(owed)) || rotation.next();
      if (!pick) return null;
      deps.noteDeal();
      var isArrival = deps.arrivalPhase() === 'none';
      var entry = rotation.entry(pick.id);
      return { subject: 'shapes', exerciseId: pick.id,
        kind: 'ordinary', mode: null,
        stage: entry ? entry.stage : null, arrival: isArrival };
    }
    function paintTurn(spec) {
      /* Entry specs paint through the pattern host (the
       * visit is its surface); only a dealt exercise
       * paints here — the same split as Word's arrival. */
      if (spec.kind === 'entry') return;
      deps.startEncounter(spec.exerciseId, spec.arrival);
      if (spec.arrival) deps.beginArrival();
      else deps.openPhase();
      /* Later turns are judged too — every deal, never
       * latched from the arrival's verdict. (The arrival
       * turn judges through its own begin.) */
      if (!spec.arrival) judgeSound(null);
    }

    /* ---------- the sound detector (solve-sound-judge.js) ---------- */
    var soundJudge = window.SolveSoundJudge ? window.SolveSoundJudge.create({ toggle: deps.soundToggle,
      voicesClock: function () {
        return deps.voicesClock ? deps.voicesClock() : null;
      },
      onReset: function () { if (deps.party && deps.party.resetAudio) deps.party.resetAudio(); } }) : null;
    function judgeSound(opening, arrival) {
      /* One detector for the page: at every deal it
       * judges the DEALT encounter's essential set — the
       * opening song (the arrival's own attempt handle,
       * watched until it is actually playing; on later
       * turns, the song that exercise will play, judged
       * on its load) and the encounter's voice clips.
       * The key is the dealt encounter's own identity
       * (deps.soundKey), never the transport's scope. */
      if (!soundJudge) return;
      soundJudge.judge(deps.soundKey(), soundJudge.exerciseProbes({
        party: deps.party, opening: opening, arrival: !!arrival,
        loadVoices: deps.loadVoices }));
    }
    function retrySound(reset) { if (soundJudge) soundJudge.retry(reset); }
    /* The visit judgement (2026-12-31): the pattern
     * host reports the entry visit's song attempt here
     * before the first deal, and the visit's leave
     * clears it — see solve-sound-judge.js. */
    function judgeVisitSound(handle) {
      if (soundJudge) soundJudge.judgeVisit(handle, deps.party);
    }
    function judgeClearVisit() {
      if (soundJudge) soundJudge.clearVisit();
    }
    /* Demonstrated playback on this page (Repro 13),
     * fed by the voices' start choke point through the
     * page: heal the standing verdict. */
    function notePlayback() { if (soundJudge) soundJudge.notePlayback(deps.soundKey()); }
    function hurrySound() {
      if (deps.warmVoices) deps.warmVoices();
      if (deps.party && deps.party.warmJingles) deps.party.warmJingles();
    }
    /* The toggle's verdict watch: a mute change
     * re-renders the seats; a FAILED verdict landing
     * mid-question takes the arrival's muted exit at once. */
    if (deps.soundToggle) deps.soundToggle.subscribe(function () {
      deps.renderArrival();
      if (deps.soundToggle.soundFailed() && deps.arrivalPhase() === 'question') {
        deps.failedExit();
      }
    });
    if (window.ShapeQuest && deps.soundToggle) {
      window.ShapeQuest.soundState = function () { return deps.soundToggle.state(); };
    }

    function tryHandoff(picked) {
      /* No `page` in this info, deliberately — Word's and
       * Count's doors pass none either. The field is the
       * math pages' alone: advanceFrom stores it as the
       * plan's mathPage, the page every numbers turn
       * navigates to. This door once named
       * 'shape-quest.html' there, so a handoff whose next
       * turn was numbers navigated back to THIS page,
       * whose ordinary boot re-dealt its recorded opening
       * — the completed exercise, live again (the
       * 2026-12-30 pattern-exit defect). */
      return !!(window.SolveSession && window.SolveSession.advanceFrom &&
        window.SolveSession.advanceFrom('shapes', {
          theme: deps.theme(),
          snapshot: rotation.snapshot(),
          /* A visit-exit handoff leaves a selection screen:
           * the landing deals at once (one post-win screen,
           * 2027-01-02). */
          picked: !!picked,
          served: { type: deps.lastDir() === 'find-name'
              ? 'shapes-dec' : 'shapes-enc',
            itemId: rotation.lastPlayed }
        }));
    }

    return { stage: stage, tryHandoff: tryHandoff, judgeSound: judgeSound,
      retrySound: retrySound, hurrySound: hurrySound, notePlayback: notePlayback,
      judgeVisitSound: judgeVisitSound, judgeClearVisit: judgeClearVisit };
  }

  /* ---------- the ✓ seat under the previewed choice ----------
   * The ✓ stands under the PREVIEWED choice (Matt, 2026-12-30);
   * the same seat also carries the settled mark the correct
   * submit leaves behind (check-stays, Matt, 2027-01-01,
   * corrected 2027-01-02 — paintMarks, below):
   * this row is no keyboard, so the button travels to the
   * previewed choice's centre. The seat is ABSOLUTE, computed
   * from the button's UNTRANSFORMED centre: a rect includes
   * whatever translate the button already carries (settled or
   * mid-transition), so the current translate, read from the
   * computed transform in the same pass, comes back off the
   * rect before the delta is taken — otherwise every re-seat
   * lands at target − previous seat (the first build's bug,
   * Matt's device, build 3fa36e7). Idempotent: N calls land
   * the identical dx. One after-frame confirmation per sync:
   * a choice can still move after the synchronous seat, and
   * the absolute seat makes re-measuring safe. */
  function createSubmitSeat(deps) {
    var $ = deps.$;
    function ownTranslateX(elm) {
      var t = (window.getComputedStyle && window.getComputedStyle(elm).transform) || '';
      var m = /^matrix3d\(([^)]*)\)$/.exec(t) || /^matrix\(([^)]*)\)$/.exec(t);
      if (m) return parseFloat(m[1].split(',')[t.indexOf('matrix3d') === 0 ? 12 : 4]) || 0;
      m = /translateX\((-?[\d.]+)px\)/.exec(t);
      return m ? parseFloat(m[1]) || 0 : 0;
    }
    /* The one seat math, for the button and for every
     * settled mark alike: the delta that centres ELM on
     * TARGET, taken from ELM's untransformed centre. */
    function seatDx(elm, target) {
      var br = elm.getBoundingClientRect(), tr = target.getBoundingClientRect();
      return Math.round(tr.left + tr.width / 2 -
        (br.left - ownTranslateX(elm) + br.width / 2));
    }
    function position() {
      var btn = $('sq-submit');
      if (!btn) return;
      var id = deps.previewId();
      var target = (id && !deps.rowHidden()) ? deps.choiceEl(id) : null;
      if (!target) { btn.style.transform = ''; return; }
      var dx = seatDx(btn, target);
      btn.style.transform = dx ? 'translateX(' + dx + 'px)' : '';
    }
    /* ---------- the settled mark (check-stays) ----------
     * Matt's check-stays principle (2027-01-01, corrected
     * 2027-01-02): the CORRECT ANSWER keeps its check. The
     * live ✓ above is consumed by the submit, as it must
     * be — but the correct answer's record of the commit
     * stays: one settled mark (deps.settledId — the target,
     * once the encounter completes; never a wrong pick,
     * whose spent face is its record — the first build
     * marked every submitted pick, and a check standing on
     * an item no longer selected reads as a selection that
     * isn't there), dealt into the settled row in the
     * submit row's band and seated under the answer by the
     * same seat math. The mark is Word decoding's settled
     * chip mark in this page's register: the ✓'s own glyph
     * in its own footprint, greyed and quieter (the sheet's
     * dress), pure paint — an aria-hidden span,
     * pointer-events none, never a control: it cannot
     * submit, re-arm or re-score, and its tap lands on
     * nothing. The derivation re-runs at every seat sync,
     * so the mark lands in the correct submit's own frame
     * and leaves with the encounter; the row's hidden flag
     * is derived from the mark itself, so the row never
     * stands as an empty shell. */
    function markFor(id) {
      var m = document.createElement('span');
      m.className = 'sq-settled-mark';
      m.dataset.shapeId = id;
      m.setAttribute('aria-hidden', 'true');
      m.innerHTML = '<svg class="sq-settled-mark-icon" aria-hidden="true" focusable="false">' +
        '<use href="#lt-controls-check"></use></svg>';
      return m;
    }
    var standingMark = null;
    function paintMarks() {
      var row = $('settled-row');
      if (!row) return;
      var id = deps.settledId ? deps.settledId() : null;
      if (standingMark && (!id || standingMark.dataset.shapeId !== id)) {
        row.removeChild(standingMark); standingMark = null;
      }
      if (id && !standingMark) { standingMark = markFor(id); row.appendChild(standingMark); }
      if (standingMark) {
        var target = deps.choiceEl(id);
        if (target) {
          var dx = seatDx(standingMark, target);
          standingMark.style.transform = dx ? 'translateX(' + dx + 'px)' : '';
        }
      }
      row.hidden = !standingMark;
    }
    function positionAll() { position(); paintMarks(); }
    var raf = 0;
    function sync() {
      positionAll();
      if (raf || !window.requestAnimationFrame) return;
      raf = window.requestAnimationFrame(function () { raf = 0; positionAll(); });
    }
    window.addEventListener('resize', function () { positionAll(); });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { positionAll(); });
    }
    return { sync: sync };
  }

  /* ---------- the tap answers (pre-answer and settled) ----------
   * What a choice tap answers with, per direction (the
   * settled decision in shape-quest.js's header): BEFORE
   * the answer, find-name's chip speaks its name and
   * find-shape's card pops and pulses its own outline —
   * the name is the prompt's alone there. The pulse class
   * is removed on a timer just past its animation, so a
   * re-tap restarts it. ON THE SETTLED BOARD (the header's
   * AFTER THE ANSWER rule) a tap in either direction
   * speaks the tapped shape's name — find-shape's card
   * pulses too — and nothing else: the settled branch
   * stands no preview, arms no ✓ and records nothing, so
   * the settled result cannot move under it. */
  function createTapAnswers(deps) {
    function pulseCard(btn) {
      if (!btn) return;
      btn.classList.remove('sq-tap-pulse');
      void btn.offsetWidth;
      btn.classList.add('sq-tap-pulse');
      setTimeout(function () { btn.classList.remove('sq-tap-pulse'); }, 450);
    }
    function respond(id, btn) {
      if (deps.dir() === 'find-shape') { pulseCard(btn); deps.tapPop(); }
      else deps.speakItemName(id);
    }
    /* The revealed-name answer, ONE body for its two seats:
     * once a choice's name is no longer the unknown being
     * tested, its taps speak the name (neither seat pops —
     * the name is the tap's answer). The name stands
     * revealed for the SPENT choice the moment its wrong
     * submit speaks it as feedback (respondSpent — Matt,
     * 2027-01-01: the re-tap is the teaching moment), and
     * for every choice once the correct submit settles the
     * exercise (respondSettled). Unspent pre-submit taps in
     * find-shape keep respond's pop alone: their names are
     * still the prompt's alone. Find-name's chips speak on
     * every tap in every seat, as they always have.
     * The tapped item PULSES in both directions (the card
     * always did; the chip gains the same pulse,
     * 2027-01-01): under ONE VOICE AT A TIME a tap landing
     * while the post-submit narration sounds has its name
     * yielded at the door, and the pulse is what the tap
     * lands with — no tap in these seats is ever dead,
     * window or no window. */
    function speakRevealed(id, btn) {
      pulseCard(btn);
      deps.speakItemName(id);
    }
    function respondSpent(id, btn) { speakRevealed(id, btn); }
    function respondSettled(id, btn) { speakRevealed(id, btn); }
    return { respond: respond, respondSpent: respondSpent, respondSettled: respondSettled };
  }

  /* ---------- the shape string ----------
   * A decorative scatter of the TARGET shape in varied
   * sizes across the background of the question area —
   * Shapes' entry in the game's decorative-string language
   * (Counting's number ribbon, Word's alphabet line). It
   * began (2026-12-31) as a seven-glyph string across the
   * bar; Matt (2027-01-01) asked for the asked shape
   * SCATTERED across the question area, so the slot table
   * is now a true scatter: twelve glyphs spread over the
   * host's whole area, sizes varied, each turned a few
   * degrees off upright (the turn rides the item's svg via
   * --sqrot, so the landing's transform animation on the
   * item itself can never eat it). ONE uniform rule for
   * all nine shapes: this constant slot table (left %,
   * top %, size px, turn deg) never changes; only the
   * glyph does, drawn from the bank's one SVG builder, so
   * a star scatter and a heart scatter are built exactly
   * as a circle scatter is. Hosts follow the question —
   * with ONE declared variant by direction (Matt,
   * 2027-01-01: "apply it after they answer, not
   * before"): the ASKING scatter is dealt in find-name
   * only. In find-shape the choices are pictures and the
   * prompt names the target, so a pre-answer backdrop of
   * the target's glyph is a picture key — the child can
   * match the choice that looks like the backdrop instead
   * of recognising the shape — so find-shape's question
   * area stands EMPTY while asking, and the scatter's
   * only home on that page is the landing below. In
   * find-name the answer is a word and the backdrop
   * echoes the QUESTION — the pictured shape, already
   * displayed big in the display zone the scatter crosses
   * — so it adds nothing the question does not already
   * show and cannot point at any chip; it stays (the
   * Shapes owner's judgement, put to Matt via the VCR
   * chat 2027-01-01 — the one open judgement on this
   * mechanism; if he overrules, render deals nothing in
   * either direction). The landing flourish is dealt in
   * BOTH directions into the ONE band seat inside the
   * question box (see landing() below; the asking
   * scatter's hosts are the two string hosts above, of
   * which exactly one is filled per state and the other
   * emptied). Decoration only: fill-only paint
   * (the page sheet hides the outline segments and point
   * markers in string context), aria-hidden hosts,
   * pointer-events none, no animation, and the copied svg
   * carries no accessible name. Split here at
   * shape-quest.js's size cap, as this file itself was.
   * deps: { $, el(tag, cls), svgFor(shape) }. */
  function createShapeString(deps) {
    var $ = deps.$;
    var SLOTS = [
      { l: 1, s: 30, t: 14, r: -14 }, { l: 10, s: 20, t: 62, r: 18 },
      { l: 17, s: 46, t: 34, r: 8 }, { l: 27, s: 24, t: 6, r: -22 },
      { l: 33, s: 34, t: 70, r: 12 }, { l: 44, s: 54, t: 22, r: -8 },
      { l: 53, s: 22, t: 56, r: 24 }, { l: 61, s: 38, t: 4, r: 16 },
      { l: 68, s: 26, t: 76, r: -18 }, { l: 76, s: 44, t: 40, r: 6 },
      { l: 86, s: 24, t: 12, r: -12 }, { l: 90, s: 32, t: 66, r: 20 }
    ];
    function paint(item, slot, svg) {
      item.style.left = slot.l + '%';
      item.style.top = slot.t + '%';
      item.style.width = slot.s + 'px';
      item.style.height = slot.s + 'px';
      item.style.setProperty('--sqrot', slot.r + 'deg');
      item.innerHTML = svg;
    }
    function render(shape, dir) {
      var barHost = $('sq-string');
      var displayHost = $('sq-string-display');
      [barHost, displayHost].forEach(function (h) {
        if (h) h.textContent = '';
      });
      /* A new encounter clears the landing band too:
       * the flourish belongs to the answered moment,
       * never to the next question. */
      if (window.AnswerBand) {
        window.AnswerBand.clear($('sq-band'));
      }
      /* The asking scatter's declared variant (see the
       * header): find-name's display zone only. Find-shape
       * renders the emptied hosts — no target glyph stands
       * anywhere in its question area before the answer. */
      if (dir !== 'find-name' || !displayHost || !shape) return;
      var svg = deps.svgFor(shape)
        .replace(' role="img"', '')
        .replace(/ aria-label="[^"]*"/, '');
      SLOTS.forEach(function (slot) {
        var item = deps.el('span', 'sq-string-item');
        paint(item, slot, svg);
        displayHost.appendChild(item);
      });
    }
    /* The landing moment: when the correct answer lands,
     * the flourish is dealt in BOTH directions (in
     * find-name the asking scatter gives way to it; in
     * find-shape the question area stood empty while
     * asking, per the variant above). It began (Matt,
     * 2026-12-31) as gray circles, his own proposal for
     * the landing; his 2027-01-01 refinement carried the
     * answered shape in shades of gold across this
     * module's slot table; the 2027-01-02 audition then
     * moved the landing into the shared answer band
     * (below) — the record of both earlier forms stands
     * in this file's history and in shape-quest.css,
     * whose landing-item rules are retired with them. */
    function landing(dir, shape) {
      var barHost = $('sq-string');
      var displayHost = $('sq-string-display');
      [barHost, displayHost].forEach(function (h) {
        if (h) h.textContent = '';
      });
      if (!shape || !window.AnswerBand) return;
      /* The landing flourish's home (Matt's answered-
       * boxes audition, rounds 5–8, approved 2027-01-02
       * — superseding the 2027-01-01 gold refinement
       * above for the landing only): the answered shape
       * scattered around the shared band's meandering
       * line, in the streams' neutral stone dress, in
       * the band inside the question box, beneath the
       * question's content. ONE seat for both directions
       * — the bar's band (Matt's seat verdict,
       * 2027-01-02): the band belongs underneath where
       * the question was asked, inside the white box,
       * the question standing as one complete unit with
       * the band beneath it — never underneath the
       * pictured shape's display piece, where the
       * audition first seated find-name's band and
       * where it broke that unit. Find-name's display-
       * zone band seat is retired with this verdict;
       * the asking scatter above is untouched: it is
       * the question's own backdrop, and it gives way
       * here exactly as it gave way to the sprinkle
       * before. */
      var seat = $('sq-band');
      if (!seat) return;
      var svg = deps.svgFor(shape)
        .replace(' role="img"', '')
        .replace(/ aria-label="[^"]*"/, '');
      window.AnswerBand.render({
        seat: seat,
        stations: window.AnswerBand.shapeStations(svg),
        wrapCls: 'ab-shapes', pathCls: 'ab-line' });
    }
    return { render: render, landing: landing, slots: SLOTS };
  }

  window.ShapeStage = { create: create, createSubmitSeat: createSubmitSeat,
    createTapAnswers: createTapAnswers, createShapeString: createShapeString };
})();
