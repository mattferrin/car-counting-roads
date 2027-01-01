/* Quest Preview — the solved-standing kind's seeding
 * (quest-preview-solved.js), split from quest-preview.js at
 * that file's size cap, the way quest-preview-early.js was
 * split out ahead of it.
 *
 * kind=solved drops the reader onto a SOLVED exercise: a
 * fixed ordinary problem (SOLVED_PROBLEMS below) that stands
 * completed — the finished board, the celebration presented
 * over it, and the forward control row that state carries.
 *
 * The seed is not hand-assembled. seedSession runs the fixed
 * problem through the game's own progression committer
 * (commitSession: a throwaway QuestProgression, planned and
 * stamped exactly as PowerOfTen.create wires its own —
 * pattern invitations suspended, so the victory ledger
 * records a direct collection, as for every ordinary win):
 * start the exercise, complete it with its answer and
 * nothing remaining. The session that comes back is a
 * genuine committed win with its presentation still
 * outstanding — exactly the record a reload after a real
 * win carries — and on boot the controller's showJourney
 * re-presents that win through the win-replay path: the
 * finished board in its display form, the celebration stage
 * presented over it, and the continuation banner with the
 * review Next the replay state carries.
 *
 * The honest difference from the live win moment: a replay
 * presents the celebration stage and the banner, but it
 * does not re-run the original win sequence — no answer
 * flyer and no victory narration are replayed, by the
 * win-replay path's own design.
 *
 * Deterministic: the session id is the preview's own, the
 * problem is fixed, and the caller supplies the preview's
 * seeded RNG, so the same link seeds the same record on
 * every open. Entry-only like solve: capture never names
 * a solved state.
 */
(function (root) {
  'use strict';

  /* The fixed problem each kind=solved link commits and
   * completes, per operation: a mid-size problem legal in
   * the default 0-20 range (answer never above the maximum),
   * long enough to be a real exercise and short enough that
   * its finished board reads at a glance. Addition 8 + 5
   * crosses a ten in the ones (its win earns the regroup
   * stamp), so the completed board shows the full transfer:
   * the source side empty, thirteen standing on the
   * destination side. Cancellation reuses the solve kind's
   * problem, completed the same way. */
  var SOLVED_PROBLEMS = {
    addition: { a: 8, b: 5 },
    cancellation: { a: 17, b: 6 }
  };

  /* Run one fixed problem through a real QuestProgression
   * over the given session and return the resulting session
   * snapshot (a committed win, presentation outstanding), or
   * null when the progression refuses either act. modules:
   * { Progression, ledger, stampFor, patternPlay } — the
   * page's own modules, passed in by the caller; stampFor is
   * the Power module's (problem, kind) signature the
   * progression factory expects, adapted to its
   * (operation, a, b, kind) form here. Saves go nowhere: the
   * snapshot is the result, and the caller's overlay is the
   * only store this seed ever reaches. */
  function commitSession(modules, input) {
    var saved = null;
    var prog = modules.Progression.create({
      ledger: modules.ledger, initial: input.session,
      operation: input.operation, gentle: false, rand: input.rand,
      patternPlay: modules.patternPlay || null,
      patternOptions: function () { return { alphabet: null, rand: input.rand }; },
      invitationOptions: function () { return { alphabet: null, rand: input.rand }; },
      planPower: function () { return null; },
      planTransfer: function () { return null; },
      stampFor: function (problem, kind) {
        return modules.stampFor(problem.operation, problem.a, problem.b, kind); },
      save: function (next) { saved = JSON.parse(JSON.stringify(next)); },
      load: function () { return saved || input.session; },
      enabledOperations: function () { return ['addition', 'cancellation']; },
      mentalAnswer: function () { return true; } });
    var active = prog.start({ kind: 'ordinary', operation: input.operation,
      a: input.a, b: input.b, range: input.range, mode: 'normal' });
    if (!active) return null;
    var answer = input.operation === 'addition'
      ? input.a + input.b : input.a - input.b;
    var win = prog.complete(active.id, { operation: input.operation,
      a: input.a, b: input.b, answer: answer, remaining: 0 });
    return win ? prog.snapshot() : null;
  }

  /* The session a kind=solved link seeds: the fresh session
   * the caller built, its journey replaced by the preview's
   * own empty journey, then committed by the injected
   * committer (commitSession in the browser entry; a
   * recording stand-in in the pure suites). No committer, no
   * solved state: fail loud rather than land on an
   * almost-state. */
  function seedSession(session, spec, commitSolved, rand) {
    if (!commitSolved) {
      throw new Error('kind=solved requires a commitSolved dep');
    }
    var problem = SOLVED_PROBLEMS[spec.operation];
    var range = spec.range || { lower: 0, upper: 20 };
    session.journey = {
      sessionId: 'preview', nextId: 1,
      active: null, obligation: null, reservation: null,
      presentation: null, reservationOperation: null };
    var committed = commitSolved({
      session: session, operation: spec.operation,
      a: problem.a, b: problem.b,
      range: { lower: range.lower, upper: range.upper },
      rand: rand });
    if (!committed || !committed.journey || !committed.journey.presentation) {
      throw new Error('kind=solved: the committer produced no presentation');
    }
    return committed;
  }

  var api = { SOLVED_PROBLEMS: SOLVED_PROBLEMS,
    commitSession: commitSession, seedSession: seedSession };
  root.QuestPreviewSolved = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
