/* Quest Stage — the math twins' Solve Stage wiring
 * (quest-stage.js), single-source for addition-quest.js
 * and cancellation-quest.js in the QuestPlanners pattern:
 * each controller builds ONE instance over its own live
 * slots and hands its board painter over as a dep, so a
 * change here lands in both quests at once.
 *
 * THE DOOR (solve-stage.js, PR 2): every exercise board
 * either twin paints — boot deals, Next-handler deals,
 * planned choices, required obligations, the inverse
 * pair's stages, random draws — is produced as a SPEC
 * and committed through the Stage; the Stage's paint is
 * the controller's board painter (the former newProblem
 * body, now paintProblem in each controller), and the
 * controller's public newProblem is a thin spec producer
 * over this door. The Stage's first commit is the page's
 * only release of the initial-presentation gate:
 * quest-boot.js's releaseInitialPresentation reaches the
 * page ONLY as this door's releaseGate dep.
 *
 * SPEC SOURCES. Power presentations and obligations are
 * async and cross-page, so they enter as named sources,
 * never forced synchronous: a producer names its source
 * in opts.stageSource and the spec carries it —
 *   'required'         startRequired: an active resume,
 *                      a Power/transfer obligation, a
 *                      reservation — INCLUDING the
 *                      durable-restore path, whose
 *                      continuation problem is exactly
 *                      the restored journey's active
 *                      exercise (a cross-page obligation
 *                      is committed exactly and forwarded
 *                      by quest-planners.js, and deals
 *                      here as this source on arrival);
 *   'planned-choice'   a pattern stamp choice drawn here;
 *   'planned-ordinary' a planned ordinary draw;
 *   'random'           a fresh ordinary draw;
 *   'inverse-direct'   the boot's fresh inverse pair;
 *   'inverse-stage'    the pair's in-place second stage;
 *   'win-replay'       the presentation branch's
 *                      committed-win replay (a review).
 *
 * M1 — THE REVIEW KIND. Any paint carrying
 * opts.display is a kind:'review' spec — a declared
 * re-presentation of a COMPLETED exercise, never
 * confusable with a deal. A review spec claims NO audio
 * scope (audioScope: null; the board painter's display
 * branch already skips setJingleExercise and
 * warmLookAgain, and skips the PowerOfTen authorize, so
 * it moves no planner/session bookkeeping either) —
 * that cleanliness is pinned in solve-stage.test.cjs.
 * The review kind's only producer is the win replay in
 * win-sequence.js's presentCommitted, entering as the
 * 'win-replay' source. showJourney's entry display
 * board — M1's original second producer, the
 * 'journey-review' source — was converted away on
 * 2026-12-30 under Matt's transition ruling (a moment
 * of nothing beats a moment of the wrong exercise):
 * showJourney now deals nothing at entry, so a
 * continuation or presentation entry commits the entry
 * kind below and the incoming exercise is the first
 * exercise painted; the 'journey-review' name is
 * retired with the board.
 *
 * THE ENTRY KIND. A boot whose entry surface is not an
 * exercise (the pattern-entry fork, a continuation or a
 * presentation with no board under it) commits a
 * kind:'entry' spec through settleEntry — its paint is
 * the pattern-entry attempt where the boot calls for
 * one, and nothing where the journey already presented
 * its surface — so the gate still releases exactly
 * once, from the Stage, and a boot that forwards
 * (window.__questForward set) commits nothing and its
 * gate stays closed.
 *
 * THE AUDIO SCOPE. An ordinary spec's exerciseId is
 * upgraded during its paint to the dealt exercise's own
 * progression id (deps.currentExerciseId, read after the
 * board painter authorized it), so the Stage's current
 * spec and the jingle claim the painter made name the
 * same exercise. A review spec never upgrades: it keeps
 * its problem key and claims nothing.
 *
 * No repaint is declared: the twins' board never leaves
 * the screen under the pattern view, so a pattern return
 * has nothing to re-present (SolveStage.resume stands
 * down without a repaint dep).
 *
 * deps: { pageOperation(), paint(a, b, opts),
 *   paintEntry(), currentExerciseId(), releaseGate() }.
 */
(function (root) {
  'use strict';

  function createQuestStage(deps) {
    var op = function () { return deps.pageOperation(); };
    var stage = root.SolveStage.create({
      subject: 'numbers', mode: op(),
      paint: paintSpec, releaseGate: deps.releaseGate });

    function problemKey(a, b) {
      return op() + ':' + a + ':' + b;
    }

    function paintSpec(spec) {
      if (spec.kind === 'entry') {
        return spec.paintEntry ? deps.paintEntry() : undefined;
      }
      var result = deps.paint(spec.a, spec.b, spec.opts);
      if (result === false) return false;
      if (spec.kind !== 'review') {
        var id = deps.currentExerciseId ? deps.currentExerciseId() : null;
        if (id) spec.exerciseId = id;
      }
      return result;
    }

    /* The spec producer every deal walks through: the
     * controller's dealProblem calls this with the
     * caller's own (a, b, opts); the source rides in
     * opts.stageSource and is stripped before the board
     * painter sees the opts, so no producer metadata can
     * leak into an exercise record. */
    function deal(a, b, opts) {
      opts = opts || {};
      var paintOpts = Object.assign({}, opts);
      var source = paintOpts.stageSource || 'deal';
      delete paintOpts.stageSource;
      var kind = paintOpts.display ? 'review' : 'ordinary';
      var spec = stage.commit({
        subject: 'numbers', exerciseId: problemKey(a, b),
        kind: kind, mode: op(), stage: source,
        source: source, a: a, b: b, opts: paintOpts,
        audioScope: kind === 'review' ? null : 'deal',
        arrival: false });
      return spec ? true : false;
    }

    /* The pattern-entry fork as a spec: its paint IS the
     * entry attempt, so a refused entry (no opportunity,
     * or a forward already recorded) commits nothing and
     * the boot falls through to an ordinary deal. */
    function commitEntry() {
      if (stage.released()) return true;
      return !!stage.commit({
        subject: 'numbers', exerciseId: null, kind: 'entry',
        mode: op(), stage: 'pattern-entry',
        source: 'pattern-entry', paintEntry: true,
        audioScope: null, arrival: true });
    }

    /* The boot's settle: when every source above has run
     * and the page is staying (no forward recorded) yet
     * nothing has committed — a journey presentation or
     * continuation whose surface is not an exercise board
     * — the entry commit is the gate release. A page that
     * dealt or reviewed already released at that commit;
     * a forwarding page commits nothing. */
    function settleEntry() {
      if (stage.released() || root.__questForward) return false;
      return !!stage.commit({
        subject: 'numbers',
        exerciseId: deps.currentExerciseId
          ? deps.currentExerciseId() : null,
        kind: 'entry', mode: op(),
        stage: 'boot-entry', source: 'boot-entry',
        audioScope: null, arrival: true });
    }

    return { deal: deal, commitEntry: commitEntry,
      settleEntry: settleEntry, stage: stage,
      current: function () { return stage.current(); },
      released: function () { return stage.released(); } };
  }

  var api = { create: createQuestStage };
  root.QuestStage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
