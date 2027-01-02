/* Quest Preview — the planner kind's seeding
 * (quest-preview-planner.js), split from quest-preview.js at
 * that file's size cap, the way quest-preview-solved.js was
 * split out ahead of it.
 *
 * kind=planner seeds a Solve plan record (solve-session's
 * own format) into the preview overlay with the unified
 * planner already standing at a named stage, built by
 * driving a real SolvePlanner through its own deals — the
 * seeded state is one the dealer itself reaches, never a
 * hand-assembled snapshot. quest-preview.js delegates here
 * through its planFor wrapper, which injects the two things
 * this module may not own: the deterministic mulberry32 and
 * the preview theme. A missing module disables only this
 * kind: the wrapper returns null and no plan is seeded. */
(function (root) {
  'use strict';

  function record(spec, deps, baseCfg, deal, state) {
    return {
      v: 1, subjects: ['numbers', 'counting', 'words', 'shapes'],
      turn: deal.slot - 1,
      mathPage: spec.operation === 'cancellation'
        ? 'cancellation-quest.html' : 'addition-quest.html',
      theme: deps.theme,
      wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
      countMode: 'encoding', countSnapshot: null, pendingCount: false,
      shapesSnapshot: null, pendingShapes: false,
      planner: { cfg: baseCfg, state: state },
      deal: deal };
  }

  /* The stored cfg carries no rng, so the live page's
   * planner replays a seeded state under Math.random. A
   * capture that stands BEFORE its named deal (the pair
   * and lesson captures below) is therefore accepted only
   * when the deal is forced by the state itself: probing
   * the snapshot on clones across this battery — fixed
   * seeds and the constant extremes — must deal the named
   * deal for the link's operation every time. */
  function probeDeals(spec, deps, baseCfg, state, kind) {
    var probeRngs = [
      function () { return deps.mulberry32(11); },
      function () { return deps.mulberry32(222); },
      function () { return deps.mulberry32(3333); },
      function () { return function () { return 0; }; },
      function () { return function () { return 0.999999999; }; },
      function () { return function () { return 0.42; }; } ];
    for (var p = 0; p < probeRngs.length; p++) {
      var probe = deps.createPlanner(Object.assign({}, baseCfg,
        { rng: probeRngs[p]() }), state);
      var dealt = probe.deal();
      if (!dealt || dealt.kind !== kind ||
          dealt.operation !== spec.operation) return false;
    }
    return true;
  }

  /* The pair stage's capture: one deal before the pair's
   * first half, never on it. A guided deal is raised at the
   * boundary that DEALS it: SolvePlan.advance deals, then
   * the same Next invocation consumes the directive. A
   * pair-1 that merely stands while the entry visit exits
   * is advanced to its chain step instead, so the pair
   * request is never planted and the stage's own label
   * ("press Next to plant the pair request") fails. The
   * capture stands at the state the dealer reached just
   * before dealing the pair's first half, probed (above) to
   * deal exactly that next: the first Next deals pair-1
   * and plants the request. One attempt's drive: up to 40
   * deals of the attempt's planner; null when it never
   * deals a probed pair-1 for the operation. */
  function pairCapture(spec, deps, baseCfg, planner) {
    var prevDeal = null, prevState = null, deal = null;
    for (var i = 0; i < 40; i++) {
      prevState = planner.snapshot();
      prevDeal = deal;
      deal = planner.deal();
      if (!deal) break;
      if (deal.kind === 'pair-1' && deal.operation === spec.operation &&
          prevDeal && probeDeals(spec, deps, baseCfg, prevState, 'pair-1')) {
        return record(spec, deps, baseCfg, prevDeal, prevState);
      }
    }
    return null;
  }

  /* The lesson stage's capture: one deal before the
   * lesson, never on it. A guided deal is raised at the
   * boundary that DEALS it: SolvePlan.advance deals, then
   * the same Next invocation consumes the directive. A
   * lesson that merely stands while the entry visit exits
   * is advanced to its chain step instead, and the
   * directive never raises it. The stage's original
   * choreography — the lesson surviving an intervening
   * exercise to be raised by that exercise's Next — is
   * one the dealer never performs, and the capture it
   * would need (an ordinary deal standing, the lesson
   * dealt at the SECOND boundary) is unreachable in the
   * planner's own dynamics: the no-repeat guard bars the
   * operation's own ordinary deal at the first boundary,
   * and the post-win correction's rewind makes the other
   * operation's deal the most starved pick at the second
   * (probed exhaustively over dealer-reached states when
   * the pair stage was fixed; see that change's record).
   * The label therefore promises the flow this capture
   * makes true: the pattern visit stands first, and the
   * first Next deals the lesson and raises it on this
   * page. The capture stands at the state the dealer
   * reached just before dealing the lesson for the
   * operation, probed (above) to deal exactly that at
   * the page's first boundary — one advance with no
   * served report, the entry visit's exit. One attempt's
   * drive: up to 40 deals of the attempt's planner; null
   * when it never deals a probed lesson for the
   * operation. */
  function lessonCapture(spec, deps, baseCfg, planner) {
    var prevDeal = null, prevState = null, deal = null;
    for (var i = 0; i < 40; i++) {
      prevState = planner.snapshot();
      prevDeal = deal;
      deal = planner.deal();
      if (!deal) break;
      if (deal.kind === 'lesson' && deal.operation === spec.operation &&
          prevDeal && probeDeals(spec, deps, baseCfg, prevState, 'lesson')) {
        return record(spec, deps, baseCfg, prevDeal, prevState);
      }
    }
    return null;
  }

  /* The Solve plan record a kind=planner link seeds
   * (solve-session's own format, the planner branch of
   * begin): an all-enabled configuration driven through a
   * real planner's own deals until the capture for the
   * link's stage stands. The pair and lesson stages stand
   * one deal earlier than their names (pairCapture /
   * lessonCapture above); `due` stands on its named deal.
   * `due` is the only stage a single drive may miss (the
   * operation's first service can land well before its
   * deadline), so the drive retries under derived seeds,
   * deterministically from the link's seed. deps:
   * { createPlanner(cfg, state), deriveTable,
   * guidedEligibility(range, operations), mulberry32,
   * theme }. */
  function planFor(spec, deps) {
    var range = spec.range || { lower: 0, upper: 20 };
    var elig = deps.guidedEligibility(range, ['addition', 'cancellation']);
    var baseCfg = {
      mathOperations: ['addition', 'cancellation'],
      countOperations: ['encoding', 'decoding'],
      wordOperations: ['encoding', 'decoding'],
      shapesOperations: ['find-shape', 'find-name'],
      guided: true, powerEligible: !!elig.power,
      pairEligible: !!elig.pair, superEnabled: true };
    var type = spec.operation === 'addition' ? 'add' : 'sub';
    var window = deps.deriveTable(baseCfg).window;
    /* The `due` stage's capture predicate, the only stage
     * still captured on its named deal: the first service
     * standing at the deadline's edge — the coverage
     * window's last two slots (with every subject on the
     * window is 14), where only deadline pressure — not
     * the ledger — can have brought it. */
    function captured(deal, planner) {
      if (!deal) return false;
      return deal.type === type && deal.slot >= window - 1 &&
        planner.snapshot().served[type] === 1;
    }
    for (var attempt = 0; attempt < 200; attempt++) {
      var cfg = Object.assign({}, baseCfg,
        { rng: deps.mulberry32(spec.seed * 1000 + attempt) });
      var planner = deps.createPlanner(cfg);
      if (spec.stage === 'pair') {
        var found = pairCapture(spec, deps, baseCfg, planner);
        if (found) return found;
        continue;
      }
      if (spec.stage === 'lesson') {
        var foundLesson = lessonCapture(spec, deps, baseCfg, planner);
        if (foundLesson) return foundLesson;
        continue;
      }
      var deal = null;
      for (var j = 0; j < 40 && !captured(deal, planner); j++) {
        deal = planner.deal();
      }
      if (!captured(deal, planner)) continue;
      return record(spec, deps, baseCfg, deal, planner.snapshot());
    }
    return null;
  }

  var api = { planFor: planFor };
  root.QuestPreviewPlanner = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
