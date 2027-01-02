/* Word Solve — the stage-4 GUIDE (split from
 * reading-decode.js at the size cap, in the
 * reading-trace-geometry.js shape): the guided tap-by-letter
 * sequence for decoding's whole-word blend.
 *
 * Stage 4 was a cliff (Matt, 2026-12-31): the word and its
 * enlarged keys stood with arrows and a walking highlight,
 * but nothing told the child what to do — no instruction,
 * written or spoken, and no Hear again. The guide leads her
 * letter by letter:
 * - for the current letter, an instruction that is WRITTEN
 *   in the question card ("Tap letter C" — the decode-prompt line
 *   in word-quest.html) and SPOKEN through the one speech
 *   door, in the encounter's TEACHING voice, replayable
 *   through the screen's Hear again seat, which this stage
 *   now carries like every other prompt screen;
 * - on her in-order tap, the letter's sound and the
 *   congratulations sound as one plan (the sound in the
 *   teaching voice, the praise in the OTHER canonical
 *   voice — the praise voice — so she learns which voice
 *   teaches and which celebrates);
 * - then a short beat of quiet (GUIDE_GAP_MS) before the
 *   next letter's instruction is written and spoken.
 * The final letter IS the guide's, like every step
 * (2027-01-01: it once fell through to the plain path,
 * whose blend started in the tap's own frame and cut
 * the letter's sound before it could play): its sound
 * sounds as the guide's plan, and only when that plan
 * ends does the completion — the blend and its
 * celebration, whose correct-answer sequence carries
 * the praise — begin, through the decode module's
 * complete dep. The final plan carries NO praise of its
 * own: the completion's is the one "Good job!" (the two
 * together doubled it, Matt's device, 2027-01-01).
 *
 * The two voices are roles within the encounter: the
 * teaching voice leads the whole word, the praise voice
 * answers every step; the lead flips per stage-4 encounter,
 * the channel's own alternation rhythm. The written
 * instruction, the lit letter and the underline always
 * agree about which letter is current: the lit letter
 * follows the GUIDE's letter (guidePos), which advances
 * only when the next instruction is issued, while the
 * underline (the encounter's seq, advanced by tapped()
 * itself) records her taps the moment they land.
 * The current letter and its KEY read as one live pair
 * (Matt, 2027-01-01): both wear the pair ring (the decode
 * module renders it from the same guide letter), and a
 * tap pulses BOTH in the tap's own frame — the pair
 * treatment and pulse are the decode module's rendering
 * of this module's state (deps.pulsePair), never a
 * second mechanism here.
 *
 * The spoken instruction is a phrase clip
 * (tap-letter-<letter>, reading-plans.js): it speaks
 * only when the canonical generation path has produced
 * and Whisper-gated it — canonical or silent, never a
 * substitute voice — and the written instruction, the
 * praise and the sounds carry the stage either way.
 * The decode module owns the encounter; this factory owns
 * the sequence, over deps that reach back into it. */
(function () {
  'use strict';

  var GUIDE_GAP_MS = 650;

  /* The deal machinery (extracted from create, 2027-01-02,
   * at the size cap — the factory-extraction pattern): a
   * fresh encounter's voice roles and first position, the
   * deal's paint, and the lit letter's position. The
   * teaching lead flips per encounter, held here. shared:
   * { cur(), active(), paint(), issue(), bumpRun() } —
   * bumpRun retires the previous encounter's gap timers in
   * the owning create. */
  function createDeal(deps, shared) {
    var teachGirl = true; // the teaching lead, flipping per encounter
  /* A fresh encounter: every deal retires the previous
   * encounter's timers; a stage-4 deal takes its voice
   * roles (teaching lead flipping per encounter) and
   * starts at the first letter, not yet instructed. */
  function begin(c, isStage4) {
    shared.bumpRun();
    if (deps.clearPairPulse) deps.clearPairPulse();
    if (!isStage4 || !c) return;
    c.guideTeach = teachGirl ? 'girl' : 'boy';
    c.guidePraise = teachGirl ? 'boy' : 'girl';
    teachGirl = !teachGirl;
    c.guidePos = 0;
    c.guideInstructedFor = -1;
  }

  /* The deal's paint: the prompt stands only where the
   * guide leads (a stage-4 prompt can never leak into
   * another stage), and its first instruction lands with
   * the encounter. */
  function deal() {
    shared.paint();
    if (shared.active()) shared.issue();
  }

  /* The lit letter's position: the guide's letter, so
   * the highlight agrees with the instruction. */
  function pos() {
    var c = shared.cur();
    if (!c) return 0;
    return typeof c.guidePos === 'number' ? c.guidePos : c.seq;
  }
    return { begin: begin, deal: deal, pos: pos };
  }

  function create(deps) {
    var run = 0;          // invalidates a prior encounter's gap timers

    function cur() { return deps.cur(); }
    function active() {
      var c = cur();
      return !!(c && c.decoding && c.stage === 4 && !c.done &&
        c.seq < c.word.units.length);
    }

    /* The written instruction: the letter named exactly as
     * its key wears it (the board's case machine decides),
     * standing in the question card — or hidden, in every
     * state the guide is not leading. */
    function paint() {
      var p = deps.$('decode-prompt');
      if (!p) return;
      if (!active()) { p.hidden = true; return; }
      var shown = deps.displayCase(cur().word.units[cur().guidePos].g);
      deps.$('decode-prompt-letter').textContent = shown;
      p.setAttribute('aria-label', 'Tap letter ' + shown);
      p.hidden = false;
    }

    /* Issue the instruction for the encounter's current
     * letter: the lit letter, the written line and the
     * spoken phrase move together, so the three can never
     * disagree. */
    function issue() {
      var c = cur();
      /* The active check comes FIRST: a stale gap timer
       * can fire issue() into a finished encounter (a fast
       * final tap outrunning the previous step's timer),
       * and clearing the pair there would tear down the
       * final letter's hold the completion just seated.
       * On a live guide the clear is the step advance's
       * own: the new instruction retires the old pulse. */
      if (!active()) { paint(); return; }
      if (deps.clearPairPulse) deps.clearPairPulse();
      c.guidePos = c.seq;
      c.guideInstructedFor = c.seq;
      deps.renderSlots();
      paint();
      deps.renderSeats();
      deps.speakInstruction(c.word.units[c.guidePos].g, c.guideTeach, null);
    }

    /* The gap's far side: after a step's praise ends, a
     * beat of quiet, then the next instruction — unless
     * the encounter moved on without this timer (a fresh
     * deal, a completion, or a fast tapper already
     * instructed for her letter). */
    function schedule(r) {
      setTimeout(function () {
        if (r !== run) return;
        var c = cur();
        if (!active()) return;
        if (c.guideInstructedFor === c.seq) return;
        issue();
      }, GUIDE_GAP_MS);
    }

    /* An in-order tap — EVERY step, the final letter
     * included: progress (seq, the underline, the rebuilt
     * board) lands in the tap's own frame; the letter's
     * sound and the congratulations sound as ONE guided
     * plan (never the plain sound door — the praise chain
     * would cut it or be cut by it); the plan's end starts
     * the gap, or, on the final letter, hands over to the
     * completion (deps.complete) — the blend is built of
     * the three sounds, so the third completes first.
     * Returns true when the tap was the guide's. */
    function tapped(letter) {
      var c = cur();
      if (!active()) return false;
      if (letter !== c.word.units[c.seq].g) return false;
      var unit = c.word.units[c.seq];
      c.seq++;
      /* The pair pulse seats BEFORE the renders, in the
       * tap's own frame (Matt, 2027-01-01): the tapped
       * letter in the word and its key are born wearing
       * the pulse, so both react WITH the tap and the
       * sound's start — never sequenced after the clip. */
      if (deps.pulsePair) deps.pulsePair(c.seq - 1);
      deps.renderSlots();
      deps.rebuildBoard();
      var r = run;
      var last = c.seq >= c.word.units.length;
      /* The final step's plan is the letter's sound ALONE:
       * the praise it hands over to lives in the completion
       * (the correct-answer sequence opens with it) — when
       * the guide's plan carried its own praise too, "Good
       * job!" sounded twice at the finish (Matt's device,
       * 2027-01-01). Every earlier step keeps its praise:
       * no completion follows those. */
      deps.speakGuidedTap(unit.sound, c.guideTeach,
        last ? null : c.guidePraise,
        function () {
          if (r !== run) return;
          if (last) { if (deps.complete) deps.complete(); }
          else schedule(r);
        });
      return true;
    }

    /* The completion: no pending gap timer may instruct a
     * finished word, and the guide's prompt and Hear again
     * seat retire with it. The pair does NOT clear here:
     * it retires through retirePair, which converts the
     * final letter's standing pulse into the hold the
     * completion's opening wears — the earlier letters
     * kept the ring for their whole step, and the final
     * letter, the climax, gets at least that (Matt's
     * device, 2027-01-01). */
    function finish() {
      run++;
      if (deps.retirePair) deps.retirePair();
      else if (deps.clearPairPulse) deps.clearPairPulse();
      paint();
      deps.renderSeats();
    }

    /* Hear again replays the CURRENT instruction through
     * the replay door: the phrase itself when vouched,
     * otherwise the letter's sound (the interim) — the
     * seat is never dead; done always fires, so the
     * replay lock always releases. */
    function replay(done) {
      var c = cur();
      if (!active()) { if (done) done(); return; }
      paint();
      deps.speakReplay(c.word.units[c.guidePos].g,
        c.word.units[c.guidePos].sound, c.guideTeach,
        function () { if (done) done(); });
    }

    var dealParts = createDeal(deps, {
      cur: cur, active: active, paint: paint, issue: issue,
      bumpRun: function () { run++; } });
    return { begin: dealParts.begin, deal: dealParts.deal,
      pos: dealParts.pos, tapped: tapped,
      finish: finish, replay: replay, paint: paint };
  }

  window.ReadingGuide = { create: create, guideGapMs: GUIDE_GAP_MS };
})();
