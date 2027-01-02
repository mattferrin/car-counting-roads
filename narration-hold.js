/* The narration hold — ONE VOICE AT A TIME's channel
 * ownership, single-sourced (Matt, 2027-01-01): while a
 * post-submit narration sequence is speaking, taps on
 * the choices still land visually but do not speak over
 * it. The rule first landed inside Shape Solve's door
 * (shapes-voices.js, PR-train interim); Matt's ruling
 * the same night — deduplication is unconditional, silos
 * bound change impact, not ownership of copies — gives
 * the hold ONE home here, consumed by all three Solve
 * speech doors (Count's counting-voices.js, Word's
 * reading-voices.js, Shape Solve's shapes-voices.js)
 * behind this contract, with no copy in any door:
 *
 *   hold()      a narration entry takes the voice and
 *               gets back its release. Holds nest by
 *               count (a correct response can begin
 *               while a wrong submit's name is still
 *               sounding); the voice is held while any
 *               count stands. The release is idempotent
 *               and effective exactly once: at the
 *               narration chain's settle, at the bound,
 *               or never again once supersede /
 *               releaseAll has moved the generation —
 *               whichever comes first, and no path
 *               releases twice.
 *   held()      whether any hold stands. A door's tap
 *               entries consult it and yield: the tap
 *               settles at once, loads and sounds
 *               nothing, and queues nothing — a burst
 *               during the window never replays as a
 *               backlog, and the narration is never
 *               interrupted to make room.
 *   narrate(end) a narration entry's end, wrapped: it
 *               supersedes at the begin, takes a hold,
 *               and returns the end the entry's chain
 *               settles through — the wrapped end
 *               releases the hold exactly once, then
 *               fires the entry's own end. The shape
 *               every door's response chain already
 *               has (an end that fires on completion,
 *               on a cut, and on the silent settle).
 *   supersede() a BEGIN duty: a new utterance that
 *               audibly cuts what is sounding (a door's
 *               begin/stop machinery, a Hear again
 *               replay of the question) releases every
 *               standing hold exactly once, here, at
 *               the begin — never left standing behind
 *               the bound, never released a second time
 *               when the cut chain settles. A Sing
 *               start's preemption runs through the
 *               doors' stop duty (releaseAll), so a
 *               preemption stop IS the one release.
 *   releaseAll() the STOP/RESET duty: the door's stop
 *               and reset release every hold with the
 *               transport, generation-bumped like
 *               supersede, so a hold taken before a
 *               stop can never release one taken after.
 *
 * THE BOUND: every hold releases itself at the bound
 * (BOUND_MS, the commit contract's own order of bound —
 * solve-party.js's COMMIT_BOUND_MS is the same 20s) so
 * a narration chain that never settles — the dead-
 * audio hang that contract's watchdog covers — cannot
 * keep the voice past the presentation the fallback
 * guarantees. The bound is read AT TAKE TIME (deps.
 * boundMs: a number, or a function returning one; the
 * namespace's BOUND_MS is the default it reads), so a
 * suite can shorten it the way suites shorten
 * SolveParty's, and a door with its own knob (Shape
 * Solve's ShapesVoices.NARRATION_HOLD_BOUND_MS) passes
 * a reader for it. The mechanism is bookkeeping only:
 * no audio, no DOM — the doors own their transports
 * and their audible cuts; this module owns the voice's
 * occupancy and nothing else. */
(function (root) {
  'use strict';

  var BOUND_MS = 20000;

  function create(deps) {
    deps = deps || {};
    function boundMs() {
      var b = deps.boundMs;
      if (typeof b === 'function') b = b();
      if (b == null && root.NarrationHold) b = root.NarrationHold.BOUND_MS;
      return b || BOUND_MS;
    }
    var gen = 0, holds = 0;
    function hold() {
      var myGen = gen;
      holds++;
      var released = false;
      var timer = setTimeout(release, boundMs());
      if (timer && typeof timer.unref === 'function') timer.unref();
      function release() {
        if (released) return;
        released = true;
        clearTimeout(timer);
        if (myGen === gen && holds > 0) holds--;
      }
      return release;
    }
    /* One mechanics under both duties' names: every
     * standing hold's occupancy ends now, and its own
     * release — whenever the cut chain reaches it —
     * lands on a moved generation and does nothing. */
    function clear() { gen++; holds = 0; }
    function narrate(onend) {
      clear();
      var release = hold();
      return function (interrupted) {
        release();
        if (onend) onend(interrupted);
      };
    }
    return { hold: hold, narrate: narrate,
      held: function () { return holds > 0; },
      supersede: clear, releaseAll: clear };
  }

  root.NarrationHold = { create: create, BOUND_MS: BOUND_MS };
})(typeof window === 'undefined' ? globalThis : window);
