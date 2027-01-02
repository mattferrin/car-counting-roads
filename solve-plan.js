/* Solve Plan — the planner-backed half of the Solve session
 * (solve-session.js holds the registry, the plan record and
 * the legacy alternation engine; this file is loaded after it
 * on every Solve page and the picker).
 *
 * When the picker writes a plan with a planner configuration
 * (begin receives plannerCfg), the unified Solve planner
 * (solve-planner.js) deals the session: solve-session's
 * begin/advanceFrom delegate here whenever a plan carries
 * planner state, and the standing deal — never a rotation
 * counter — decides what plays next and where a handoff goes.
 * Plans without planner state (written before the planner
 * existed, in an already-open tab) keep the legacy engine
 * untouched; this file is not consulted for them.
 *
 * The contracts this half keeps:
 *  - the planner deals, the Stage paints: nothing here
 *    renders or picks content inside an exercise;
 *  - counters move at deal time through the planner's own
 *    recorder (its commit), and a page that served something
 *    other than the deal reports it at the boundary —
 *    correctServed rewrites the ledger to what was served;
 *  - shown/interest premises ride the same door: pages call
 *    SolveSession.noteShown / noteInterest / planPick, which
 *    live here, and the planner's queues stay the one record.
 */
(function (root) {
  'use strict';

  function core() { return root.SolveSession && root.SolveSession._core; }

  function plannerFor(plan) {
    if (!plan || !plan.planner || !root.SolvePlanner) return null;
    return root.SolvePlanner.create(plan.planner.cfg, plan.planner.state);
  }

  /* The standing deal written onto the plan record: the
   * pending marks and the per-subject modes all derive from
   * it, so an arrival door reads exactly what was dealt. */
  function applyDeal(plan, deal) {
    plan.deal = deal;
    plan.turn = deal.slot - 1;
    plan.pendingWord = deal.subject === 'words';
    plan.pendingCount = deal.subject === 'counting';
    plan.pendingShapes = deal.subject === 'shapes';
    if (deal.subject === 'words') plan.wordMode = deal.direction;
    if (deal.subject === 'counting') plan.countMode = deal.direction;
    if (deal.subject === 'numbers') {
      plan.mathPage = deal.operation === 'cancellation'
        ? 'cancellation-quest.html' : 'addition-quest.html';
    }
  }

  /* begin()'s planner branch: deal slot 1 (the entry deal —
   * cfg.firstDeal names the page the picker linked to) and
   * record the planner on the plan. Returns false when no
   * planner is available or nothing can be dealt, and begin
   * falls back to its legacy marks. */
  function beginInto(plan, opts) {
    if (!root.SolvePlanner || !opts.plannerCfg) return false;
    var cfg = opts.plannerCfg;
    if (opts.firstDeal) {
      cfg = Object.assign({}, cfg, { firstDeal: opts.firstDeal });
    }
    var planner = root.SolvePlanner.create(cfg);
    var first = planner.deal();
    if (!first) return false;
    plan.planner = { cfg: cfg, state: planner.snapshot() };
    applyDeal(plan, first);
    return true;
  }

  /* What a page reports as served, in the planner's type
   * vocabulary. Rotation pages pass their type directly;
   * the math pages pass the completed exercise's facts
   * (kind / operation / inverse step), mapped here — the one
   * translation. Absent or unrecognised reports settle as
   * "the deal was served as dealt". */
  var MATH_KINDS = { power: 'power-lesson', transfer: 'power-practice' };
  function normaliseServed(subject, served) {
    if (!served) return null;
    if (served.type) {
      return { type: served.type, operation: served.operation || null,
        itemId: served.itemId || null };
    }
    if (subject !== 'numbers') return null;
    if (served.inverse === 1 || served.inverse === 2) {
      return { type: 'inverse-' + served.inverse,
        operation: served.operation || null, itemId: null };
    }
    if (MATH_KINDS[served.kind]) {
      return { type: MATH_KINDS[served.kind],
        operation: served.operation || null, itemId: null };
    }
    if (served.operation === 'addition') {
      return { type: 'add', operation: 'addition', itemId: null };
    }
    if (served.operation === 'cancellation') {
      return { type: 'sub', operation: 'cancellation', itemId: null };
    }
    return null;
  }

  /* Settle the standing deal against what the page reports
   * as served: a substitution rewrites the planner's ledger
   * (correctServed), and a served item discharges its shown
   * debt and interest. */
  function settleServed(plan, planner, subject, servedRaw) {
    var served = normaliseServed(subject, servedRaw);
    if (!served) return;
    var standing = plan.deal;
    if (!standing || served.type !== standing.type ||
        (served.operation && standing.operation &&
         served.operation !== standing.operation)) {
      planner.correctServed(served.type, served.operation);
    }
    if (served.itemId) planner.noteItemServed(subject, served.itemId);
  }

  /* Route by the new deal: a different subject navigates
   * through the shared arrivals; the same subject in a new
   * direction reloads through its own arrival door so the
   * Stage deals the new direction's exercise; anything else
   * plays on in place (the page consumes currentDeal()). */
  function route(c, plan, subject, info, deal) {
    if (deal.subject !== subject) {
      var arrival = c.arrivals[deal.subject];
      c.navigate(arrival ? arrival[1](plan) : plan.mathPage);
      return true;
    }
    var playedMode = subject === 'words' ? (info.wordMode || plan.wordMode)
      : subject === 'counting' ? (info.countMode || plan.countMode) : null;
    if (playedMode && deal.direction !== playedMode &&
        (subject === 'words' || subject === 'counting')) {
      c.navigate(c.arrivals[subject][1](plan));
      return true;
    }
    return false;
  }

  /* advanceFrom's planner path: settle, deal, route. */
  function advance(plan, subject, info) {
    var c = core();
    if (!c) return false;
    var planner = plannerFor(plan);
    if (!planner) return false;
    settleServed(plan, planner, subject, info.served);
    if (info.page) plan.mathPage = info.page;
    if (info.theme) {
      plan.theme = (info.theme === 'mermaids' || info.theme === 'cars')
        ? info.theme : plan.theme;
    }
    c.storeSnapshot(plan, subject, info.snapshot);
    var deal = planner.deal();
    plan.planner.state = planner.snapshot();
    if (!deal) { c.save(plan); return false; }
    applyDeal(plan, deal);
    c.save(plan);
    return route(c, plan, subject, info, deal);
  }

  /* The standing deal, for pages that play on in place (the
   * math pages consume a guided deal; the shapes page reads
   * its direction). Null when no planner plan stands. */
  function currentDeal() {
    var c = core();
    var plan = c ? c.read() : null;
    return plan && plan.deal ? plan.deal : null;
  }

  /* The item the planner wants served at the standing deal:
   * an outstanding shown debt first, then expressed interest
   * — the rotation serves it through its own forcePlay seam,
   * so its bookkeeping stays the one recorder. */
  function planPick(subject) {
    var c = core();
    var plan = c ? c.read() : null;
    if (!plan || !plan.deal || plan.deal.subject !== subject) return null;
    var planner = plannerFor(plan);
    if (!planner) return null;
    return planner.shownPick(subject, plan.deal.direction) ||
      planner.interestPick(subject, plan.deal.direction);
  }

  function notePremise(method, subject, direction, itemId) {
    var c = core();
    var plan = c ? c.read() : null;
    var planner = plannerFor(plan);
    if (!planner) return;
    planner[method](subject, direction, itemId);
    plan.planner.state = planner.snapshot();
    c.save(plan);
  }

  function noteShown(subject, direction, itemId) {
    notePremise('noteShown', subject, direction, itemId);
  }
  function noteInterest(subject, direction, itemId) {
    notePremise('noteInterest', subject, direction, itemId);
  }

  /* The numbers arrival's picked reading (one post-win
   * screen, 2027-01-02): the math pages carry no pending
   * mark — their turn is read from the plan itself — so
   * their boot asks this door (merged onto SolveSession
   * below, with this module's other doors). It answers
   * (and consumes) the plan's picked-exit mark only when
   * the standing turn is the numbers turn; a mark
   * addressed to another subject's landing is left for
   * that page's own arrival door. */
  function pickedArrival() {
    var c = core();
    var plan = c ? c.read() : null;
    if (!plan || !plan.pickedExit) return false;
    var standing = plan.planner
      ? (plan.deal ? plan.deal.subject : null)
      : root.SolveSession.subjectForTurn(plan, plan.turn);
    if (standing !== 'numbers') return false;
    plan.pickedExit = false;
    c.save(plan);
    return true;
  }

  var api = { beginInto: beginInto, advance: advance,
    currentDeal: currentDeal, planPick: planPick,
    noteShown: noteShown, noteInterest: noteInterest,
    pickedArrival: pickedArrival };
  root.SolvePlan = api;
  if (root.SolveSession) {
    root.SolveSession.currentDeal = currentDeal;
    root.SolveSession.planPick = planPick;
    root.SolveSession.noteShown = noteShown;
    root.SolveSession.noteInterest = noteInterest;
    root.SolveSession.pickedArrival = pickedArrival;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
