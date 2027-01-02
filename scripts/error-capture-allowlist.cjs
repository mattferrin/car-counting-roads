'use strict';
/* Error-capture allowlist — the ONE place a captured runtime error
 * may be excused from failing its suite (see
 * scripts/error-capture-preload.cjs and scripts/TESTING.md,
 * "Runtime-error capture").
 *
 * An entry excuses an error only when ALL of these hold:
 *   suite    the exact entry-point file name (basename, e.g.
 *            'quest-range.test.cjs') the error was captured in;
 *   pattern  a string the error text must contain, or a RegExp it
 *            must match — always the narrowest text that identifies
 *            this specific known error, never a broad class;
 *   reason   why this error is expected and harmless IN THAT SUITE
 *            (required; an entry without a reason is ignored).
 *
 * Rules: no blanket suppression (a pattern like /error/i, a suite of
 * '*', or an entry excusing console.error wholesale defeats the gate
 * and must not be added). If a genuine app error is being excused
 * temporarily, the reason must say so and name the follow-up that
 * removes the entry. Entries are expected to be rare and to shrink,
 * never to grow by habit.
 *
 * The entries below come from the first capture triage run
 * (2026-12-27, full inventory on the PR that introduced capture):
 * every hit in the inventory was one of the two jsdom
 * not-implemented classes or startup-resilience’s deliberate
 * missing-script stimuli. No genuine app error was found or
 * excused.
 */
module.exports = [
  // assemble-pages.test.cjs: the error-trap behaviour section
  // deliberately dispatches two probe errors at the /test/ trap to
  // prove it badges, expands and logs; the errors are the stimulus
  // the section exists to exercise, asserted on directly there.
  { suite: "assemble-pages.test.cjs", pattern: "error-trap deliberate probe", reason: "Deliberate probe errors dispatched by the suite itself to verify the /test/ error trap (badge, panel, local log); asserted on directly in that section, not an app error." },
  // error-trap.test.cjs: the precision suite deliberately dispatches
  // the two errors it exists to examine at the trap window — the
  // device ResizeObserver message verbatim (no error object, as the
  // browser delivers it) and a script error carrying a real stack —
  // and asserts on the entries they produce. Same deliberate-probe
  // shape as the assemble-pages entry above; the trap's on-device
  // behaviour is unchanged (nothing is excused or ignored there).
  { suite: "error-trap.test.cjs", pattern: "ResizeObserver loop completed with undelivered notifications.", reason: "Deliberate probe dispatched by the suite itself: the 2026-12-31 device error verbatim, fired at the trap to prove the entry records file/line, breadcrumb and watcher names; asserted on directly in the suite, not an app error." },
  { suite: "error-trap.test.cjs", pattern: "boom from a script", reason: "Deliberate probe dispatched by the suite itself: a script error with a real stack, fired at the trap to prove stacks are still recorded and shown; asserted on directly in the suite, not an app error." },
  // jsdom not-implemented: window.scrollTo
  { suite: "addition-rendered.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "arrival-phases-math.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "arrival-phases.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "addition-strategic-quest.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "addition-ui.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "approach-pause-fuse.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "boundary-landings.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "cancellation-flight.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "cancellation-ui.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "celebration-next-at-start.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "durable-restore.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "floor-discard.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "floor-absence.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "find-out-why.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "idle-restore.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "inverse-arrow-geometry.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "inverse-colour-resting.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "inverse-cue-drives.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "inverse-dance-choreography.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "inverse-quest.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "keypad-answer-speaker.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "liveness-invariant.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "look-again.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "opening-song-first-tap.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-celebration.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-display.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-inverse-visit.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-power.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-redo-reliability.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-rework.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-seasonal-reliability.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-undo-return.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "pattern-victories.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "place-value-highlight.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "power-flight-freeze.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "power-next-iteration.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "power-range.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "power-song.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "power-song-dominance.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "profiles-quest.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "quantity-annotations.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "quest-audio-recovery.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "quest-completion.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "quest-prediction.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "quest-preview.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "quest-super-mystery.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "regrouping-speech.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "solve-clarity.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "stuck-next-recovery.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "ten-in-one.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "twin-parity.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  { suite: "unified-quest.test.cjs", pattern: "Not implemented: Window's scrollTo() method", reason: "jsdom does not implement window.scrollTo; browsers do. The app calls it legitimately during play - environment limitation, not an app error." },
  // jsdom not-implemented: navigation to another Document
  { suite: "adult-nav.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "durable-restore.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "environment.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "explore-wave-freeze.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "gate-clear.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "level-picker.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "liveness-invariant.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "play-capacity.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "unified-solve.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives the unified Solve plan's legitimate cross-page handoffs (location.replace) - environment limitation, not an app error." },
  { suite: "solve-plan.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives the planner plan's legitimate cross-page handoffs (location.replace) - environment limitation, not an app error." },
  { suite: "solve-acceptance.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives the planner plan's legitimate cross-page handoffs (location.replace) - environment limitation, not an app error." },
  { suite: "count-quest.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives the unified Solve plan's legitimate cross-page handoff from the Count page (location.replace) and the picker Play forward - environment limitation, not an app error." },
  { suite: "solve-stage.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives the unified Solve plan's legitimate cross-page handoff out of Shapes' pattern-visit exit (location.replace) - environment limitation, not an app error." },
  { suite: "solve-handoff.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives the unified Solve plan's legitimate cross-page handoffs (location.replace) - the Shapes pattern-visit exit and the door called directly - environment limitation, not an app error." },
  { suite: "stuck-next-recovery.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  { suite: "unified-quest.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "jsdom does not implement navigation to another Document; browsers do. The suite drives a legitimate page transition - environment limitation, not an app error." },
  // startup-resilience.test.cjs: deliberate missing-script stimuli
  { suite: "startup-resilience.test.cjs", pattern: "Not implemented: navigation to another Document", reason: "The suite's Retry-tap scenario attempts a real reload, which jsdom cannot perform; the suite itself asserts this via its own navErrors channel - expected stimulus, not an app error." },
  { suite: "startup-resilience.test.cjs", pattern: "Cannot read properties of undefined (reading 'create')", reason: "Suite deliberately omits a gameplay script whose namespace factories the controllers call at boot (window.QuestStorage.create and siblings); the window error is the manufactured missing-script stimulus this suite exists to exercise, and the suite asserts startup still degrades gracefully." },
  { suite: "startup-resilience.test.cjs", pattern: "Cannot read properties of undefined (reading 'createAttemptView')", reason: "Suite deliberately omits prediction-engine.js; the controllers' P.createAttemptView call at boot is the manufactured missing-script stimulus this suite exists to exercise, and the suite asserts startup still degrades gracefully." },
  // waiting-room.test.cjs: deliberate guard-failure stimulus
  { suite: "waiting-room.test.cjs", pattern: "injected failure", reason: "Suite deliberately dispatches an ErrorEvent at the page window to drive the startup guard into its failed state; the error is the manufactured failure stimulus this suite's failure-mode section exists to exercise, and the suite asserts the honest failure surface directly." },
];
