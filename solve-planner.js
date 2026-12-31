/* Solve Planner — the ONE scheduling policy for a unified Solve
 * session (solve-planner.js). The proposal it implements:
 * goals/unified-solve-scheduling-across-all-subjects/files/
 * unified-solve-scheduling-proposal.md (decisions settled and
 * delegated by Matt, 2026-12-29/30 — frequencies, shares and the
 * priority order are NOT re-opened here).
 *
 * The planner deals exercise TYPES, never items and never paint:
 * the Solve Stage paints, the per-subject rotations pick items,
 * and this module decides only which type the next slot is. One
 * share/deadline table (deriveTable) is the single source every
 * consumer reads — the session wiring, the state links and the
 * simulation suite all derive from it, so the numbers a parent
 * could be shown are the numbers the code deals by.
 *
 * Priority order at every deal (proposal §2/§4, with the two
 * planner premises of 2026-12-30 folded in):
 *   eligibility (the table: a type exists only if its subject,
 *   operation and guided/range gates all pass — one derivation)
 *   → hard guards (exercise 1 is ordinary; no type twice in a
 *     row; guided starts respect the ≤3-in-any-5 cluster cap as
 *     an exact window check, a chain-footprint guard, and a
 *     phase-lock guard that keeps the other guided unit's
 *     deadline reachable)
 *   → deadlines (coverage window per ordinary type; first lesson
 *     by slot 5, a lesson at least every 10 slots; first pair
 *     complete by slot 10, a pair at least every 10 slots;
 *     shown-item debts — premise 1 — press with their own
 *     deadline) enter as convex pressure inside the one scored
 *     pick, above interest and the ledger
 *   → reinforcement chains (a lesson's practice and a pair's
 *     second half are owed at the very next slot; a pending
 *     chain pre-empts the pick, per R1)
 *   → interest boost (premise 2: taps are exploration — an item
 *     the child asked to hear boosts its type above the ledger)
 *   → deficit ledger (each type is dealt in proportion to its
 *     table share; D2 direction balance shapes ties inside a
 *     subject)
 *   → random tie-break.
 *
 * Premise 1 (visibility creates a debt): noteShown records an
 * item the child was shown as a choice; it enters the target
 * queue with a deadline (SHOWN_WINDOW slots) and its type is
 * deadline-pressed until the item is served. Visibility and
 * servability share ONE eligibility source: choice pools are
 * drawn from the same eligible set the rotations serve targets
 * from (the decode trio fix rides this rule), so nothing can be
 * shown that cannot be served.
 *
 * Premise 2 (taps are exploration): noteInterest records an
 * exploratory tap on an item that was not an attempt; the boost
 * lives below deadlines and above the deficit ledger, clears
 * when the item is served, and never touches scoring.
 *
 * Super is a position, not a type: it overlays every 5th slot,
 * shifting one slot later when that slot is a chain step (never
 * on a lesson's practice or a pair's second half).
 *
 * Pure and deterministic under an injected RNG: no DOM, no
 * storage, no timers. State is plain JSON and rides inside the
 * Solve plan record solve-session.js already persists.
 */
(function (root) {
  'use strict';

  var ORDINARY_POOL = 0.60;
  var GUIDED_POOL = 0.40;
  var UNIT_POINTS = 20;          /* lesson+practice, or the pair */
  var WINDOW_BASE = 10;          /* coverage window, slots */
  var WINDOW_SHAPES = 14;        /* window when Shapes is enabled */
  var LESSON_FIRST = 5;          /* first lesson by this slot */
  var LESSON_GAP = 10;           /* a lesson at least every N slots */
  var PAIR_FIRST = 10;           /* first pair complete by this slot */
  var PAIR_GAP = 10;             /* a pair at least every N slots */
  var SUPER_EVERY = 5;
  var CLUSTER_MAX = 3;           /* guided in any 5 consecutive slots */
  var SHOWN_WINDOW = 8;          /* shown → served within N slots */

  /* The ordinary types, derived from the enabled operations of
   * each subject — a subject with no enabled operation is off.
   * Direction names are the pages' own: math operations, the
   * reading modes, the shapes directions. */
  function ordinaryTypes(cfg) {
    var types = [];
    function add(list, make) {
      (list || []).forEach(function (op) { types.push(make(op)); });
    }
    add(cfg.mathOperations, function (op) {
      return { key: op === 'addition' ? 'add' : 'sub',
        subject: 'numbers', direction: op, kind: 'ordinary' };
    });
    add(cfg.countOperations, function (op) {
      return { key: op === 'encoding' ? 'count-enc' : 'count-dec',
        subject: 'counting', direction: op, kind: 'ordinary' };
    });
    add(cfg.wordOperations, function (op) {
      return { key: op === 'encoding' ? 'word-enc' : 'word-dec',
        subject: 'words', direction: op, kind: 'ordinary' };
    });
    add(cfg.shapesOperations, function (op) {
      return { key: op === 'find-shape' ? 'shapes-enc' : 'shapes-dec',
        subject: 'shapes', direction: op, kind: 'ordinary' };
    });
    return types;
  }

  function hasSubject(types, subject) {
    return types.some(function (t) { return t.subject === subject; });
  }

  /* THE TABLE. One derivation of shares, deadlines and the
   * coverage window from the session configuration. Guided
   * eligibility arrives pre-derived by the caller through
   * guidedEligibility (QuestRange's own predicates — the one
   * source); this function only renormalises: when a guided
   * unit is ineligible its points redistribute over the eligible
   * units by the same proportions, and when no guided unit is
   * eligible the whole guided pool folds back into the ordinary
   * pool (proposal §3.1). */
  function deriveTable(cfg) {
    var ordinary = ordinaryTypes(cfg);
    var mathOn = hasSubject(ordinary, 'numbers');
    var units = [];
    if (cfg.guided && mathOn && cfg.powerEligible) {
      units.push({ unit: 'power', points: UNIT_POINTS });
    }
    if (cfg.guided && mathOn && cfg.pairEligible) {
      units.push({ unit: 'pair', points: UNIT_POINTS });
    }
    var totalPoints = units.reduce(function (n, u) { return n + u.points; }, 0);
    var guidedPool = totalPoints ? GUIDED_POOL : 0;
    var ordinaryPool = 1 - guidedPool;
    var types = ordinary.map(function (t) {
      return { key: t.key, subject: t.subject, direction: t.direction,
        kind: 'ordinary', share: ordinary.length ? ordinaryPool / ordinary.length : 0 };
    });
    units.forEach(function (u) {
      var unitShare = guidedPool * (u.points / totalPoints);
      if (u.unit === 'power') {
        types.push({ key: 'power-lesson', subject: 'numbers', direction: null,
          kind: 'lesson', share: unitShare / 2 });
        types.push({ key: 'power-practice', subject: 'numbers', direction: null,
          kind: 'practice', share: unitShare / 2, chainOnly: true });
      } else {
        types.push({ key: 'inverse-1', subject: 'numbers', direction: null,
          kind: 'pair-1', share: unitShare / 2 });
        types.push({ key: 'inverse-2', subject: 'numbers', direction: null,
          kind: 'pair-2', share: unitShare / 2, chainOnly: true });
      }
    });
    return { types: types,
      window: hasSubject(ordinary, 'shapes') ? WINDOW_SHAPES : WINDOW_BASE,
      superEvery: SUPER_EVERY,
      power: units.some(function (u) { return u.unit === 'power'; }),
      pair: units.some(function (u) { return u.unit === 'pair'; }) };
  }

  /* Guided eligibility from QuestRange's own predicates — the
   * ONE derivation, shared by the picker, the wiring and the
   * tests. A Power lesson needs a legal lesson+practice pair:
   * at least two distinct ten-crossing problems (the range
   * module's regrouping predicate over its legal enumeration)
   * in an enabled operation. An inverse pair needs both
   * operations on and a non-empty inverse pool in range. */
  function guidedEligibility(QR, range, mathOperations) {
    var out = { power: false, pair: false };
    if (!QR || !range) return out;
    (mathOperations || []).forEach(function (op) {
      var seen = {};
      var distinct = 0;
      QR.legalProblems(op, range).forEach(function (p) {
        if (!QR.hasOnesRegrouping(op, p.a, p.b)) return;
        var k = p.a + ':' + p.b;
        if (!seen[k]) { seen[k] = true; distinct++; }
      });
      if (distinct >= 2) out.power = true;
    });
    var both = (mathOperations || []).indexOf('addition') >= 0 &&
      (mathOperations || []).indexOf('cancellation') >= 0;
    out.pair = both && QR.inversePool(range).length > 0;
    return out;
  }

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function freshState() {
    return { v: 1, slots: 0, served: {}, lastSlot: {}, lastType: null,
      recent: [], chain: null, superDue: false,
      lessonOps: {}, pairOps: {}, shown: {}, interest: {} };
  }

  /* ---------- the deal machinery (ctx = one planner) ---------- */

  function served(ctx, key) { return ctx.state.served[key] || 0; }
  function age(ctx, key, slot) { return slot - (ctx.state.lastSlot[key] || 0); }
  function isGuided(t) { return t.kind !== 'ordinary'; }

  /* The hard limit: the largest allowed gap between servings
   * (from slot 0 for a first serving). A type dealt at age ==
   * limit is exactly on time; past it, the guarantee is
   * breached. Deadlines enter the deal as convex pressure
   * inside the one scored pick (scoreFor), never as a separate
   * tier with per-kind thresholds — asymmetric thresholds are
   * what starved the 20%-share lesson to the ordinary rate in
   * the first simulation run (2026-12-30). */
  function hardLimit(ctx, t) {
    if (t.kind === 'ordinary') return ctx.table.window;
    if (t.kind === 'lesson') {
      return served(ctx, 'power-lesson') ? LESSON_GAP : LESSON_FIRST;
    }
    if (t.kind === 'pair-1') {
      return served(ctx, 'inverse-2') ? PAIR_GAP : PAIR_FIRST - 1;
    }
    return Infinity;
  }
  function slack(ctx, t, slot) { return hardLimit(ctx, t) - age(ctx, t.key, slot); }

  function guidedAt(ctx, slot, extra) {
    if (extra && extra[slot]) return true;
    var recent = ctx.state.recent;
    var i = slot - (ctx.state.slots - recent.length + 1);
    return i >= 0 && i < recent.length && recent[i].guided;
  }

  /* The cluster cap as the window property it is: a guided
   * start commits guided slots at `slot` and `slot + 1` (its
   * chain step), so every 5-window touching either must stay
   * within the cap counting history plus both new slots.
   * Checking only the trailing window missed windows that
   * accumulate from several individually legal starts plus a
   * forced chain step (simulation, 2026-12-30). Future slots
   * count as unguided — every later start re-checks its own
   * windows against the history then standing. `extra` marks
   * hypothetical guided slots for the feasibility checks. */
  function capAllows(ctx, slot, extra) {
    for (var w = slot - 4; w <= slot + 1; w++) {
      var count = 0;
      for (var s = w; s <= w + 4; s++) {
        if (s === slot || s === slot + 1) count++;
        else if (s >= 1 && s <= ctx.state.slots && guidedAt(ctx, s, extra)) count++;
        else if (extra && extra[s]) count++;
      }
      if (count > CLUSTER_MAX) return false;
    }
    return true;
  }

  /* After a guided unit starts at `slot` (chain occupying
   * slot + 1), the other guided unit must still have SOME
   * cap-legal start slot no later than its own deadline —
   * otherwise the two units phase-lock: each individually on
   * time, jointly impossible (the pair at its last slot left
   * the lesson no legal slot; simulation, 2026-12-30). */
  function otherUnitFits(ctx, t, slot) {
    var other = t.kind === 'lesson' ? ctx.byKey['inverse-1'] : ctx.byKey['power-lesson'];
    if (!other) return true;
    var extra = {};
    extra[slot] = true; extra[slot + 1] = true;
    var lastStart = (ctx.state.lastSlot[other.key] || 0) + hardLimit(ctx, other);
    for (var x = slot + 2; x <= lastStart; x++) {
      if (capAllows(ctx, x, extra)) return true;
    }
    return false;
  }

  /* The guided-start guards: the cluster cap (exact, above),
   * the chain-footprint guard (a start commits the next slot
   * to its chain step, so no other type may sit within one
   * slot of its limit), and the phase-lock guard (the other
   * guided unit must still fit afterwards). The cap never
   * yields; the footprint and phase-lock guards yield for a
   * breach-imminent candidate (the urgent pick consults the
   * relaxed list) — otherwise the two units' guards can
   * deadlock each other past both deadlines. */
  function startAllowed(ctx, t, slot, relax) {
    if (ctx.state.chain) return false;
    if (!capAllows(ctx, slot)) return false;
    if (relax) return true;
    for (var i = 0; i < ctx.table.types.length; i++) {
      var u = ctx.table.types[i];
      if (u === t || u.chainOnly) continue;
      if (slack(ctx, u, slot) <= 1) return false;
    }
    return otherUnitFits(ctx, t, slot);
  }

  function candidates(ctx, slot, guidedStarts, allowRepeat, relax) {
    return ctx.table.types.filter(function (t) {
      if (t.chainOnly) return false;
      if (!allowRepeat && t.key === ctx.state.lastType) return false;
      if (slot === 1 && t.kind !== 'ordinary') return false;
      if (isGuided(t) && !guidedStarts) return false;
      if (isGuided(t) && !startAllowed(ctx, t, slot, relax)) return false;
      return true;
    });
  }

  function pickMax(list, score) {
    var best = null; var bestScore = -Infinity;
    list.forEach(function (t) {
      var s = score(t);
      if (s > bestScore) { bestScore = s; best = t; }
    });
    return best;
  }

  /* The guided operation for a lesson (and, mirrored, the
   * pair's lead): the operation with fewer servings of that
   * guided kind this session — D2 inside the guided types. */
  function guidedOperation(ctx, kind) {
    if (ctx.mathOps.length === 1) return ctx.mathOps[0];
    var counts = kind === 'lesson' ? ctx.state.lessonOps : ctx.state.pairOps;
    var a = counts.addition || 0; var c = counts.cancellation || 0;
    if (a !== c) return a < c ? 'addition' : 'cancellation';
    var oa = served(ctx, 'add'); var oc = served(ctx, 'sub');
    if (oa !== oc) return oa < oc ? 'addition' : 'cancellation';
    return ctx.rng() < 0.5 ? 'addition' : 'cancellation';
  }

  function interestScore(ctx, t) {
    var best = 0;
    Object.keys(ctx.state.interest).forEach(function (k) {
      var it = ctx.state.interest[k];
      if (it.subject === t.subject && it.direction === t.direction) {
        if (it.count > best) best = it.count;
      }
    });
    return best;
  }

  /* Shown debts (premise 1) press on their type with their own
   * deadline: a debt due in n slots lends its type that slack,
   * whichever is tighter. */
  function debtSlackMap(ctx, slot) {
    var map = {};
    Object.keys(ctx.state.shown).forEach(function (k) {
      var d = ctx.state.shown[k];
      ctx.table.types.forEach(function (t) {
        if (t.subject === d.subject && t.direction === d.direction) {
          var s = d.due - slot;
          if (map[t.key] === undefined || s < map[t.key]) map[t.key] = s;
        }
      });
    });
    return map;
  }

  function effSlack(ctx, debtMap, t, slot) {
    var s = slack(ctx, t, slot);
    return debtMap[t.key] !== undefined && debtMap[t.key] < s
      ? debtMap[t.key] : s;
  }

  /* Breach-imminent first, guards relaxed (a deadline at its
   * last slot bends the footprint and phase-lock guards, never
   * the cap): earliest deadline wins; on an exact tie an
   * ordinary type wins — delaying it behind a guided start
   * costs two slots (the start's chain), delaying a guided
   * start behind it costs one. */
  function urgentPick(ctx, slot, debtMap) {
    var relaxed = candidates(ctx, slot, true, false, true);
    var urgent = relaxed.filter(function (t) {
      return effSlack(ctx, debtMap, t, slot) <= 0;
    });
    if (!urgent.length) return null;
    return pickMax(urgent, function (t) {
      return -effSlack(ctx, debtMap, t, slot) * 4 +
        (t.kind === 'ordinary' ? 2 : 0) + t.share;
    });
  }

  /* The one scored pick, weighted in the proposal's priority
   * order. Deadline pressure is zero while a type's slack
   * exceeds the horizon, then convex — (horizon - slack)^2 x
   * 100 — so it outweighs any interest or deficit margin well
   * before the limit and grows fastest exactly at it. The
   * horizon scales with the table's own deadline demand (sum
   * of cost/limit over dealable types, a guided unit costing
   * two slots for its chain): a saturated table (Shapes on,
   * ~0.97) must start pressing four slots out, a loose one
   * (numbers only, ~0.6) only at the last slot — a fixed
   * horizon pressed the lesson three slots early in loose
   * tables and flattened its share (simulation, 2026-12-30).
   * Interest (premise 2) sits between pressure and the deficit
   * ledger; the ledger is the base score, D2-shaped, random
   * among the leaders. Tier boundaries failed here: with
   * several types converging on one absolute deadline, ledger
   * picks spent the last feasible slots on slack-rich types
   * and the guarantee died before any due tier fired. */
  function scoreFor(ctx, debtMap, t, slot) {
    var s = effSlack(ctx, debtMap, t, slot);
    var pressure = s >= ctx.horizon ? 0 :
      (ctx.horizon - s) * (ctx.horizon - s) * 100;
    var interest = interestScore(ctx, t);
    var boost = interest > 0 ? 50 + Math.min(9, interest) : 0;
    return pressure + boost + (t.share * ctx.state.slots - served(ctx, t.key));
  }

  function scoredPick(ctx, slot, debtMap) {
    var pool = candidates(ctx, slot, true, false, false);
    if (!pool.length) pool = candidates(ctx, slot, true, true, false);
    if (!pool.length) pool = candidates(ctx, slot, false, true, false);
    var best = -Infinity;
    pool.forEach(function (t) {
      var v = scoreFor(ctx, debtMap, t, slot);
      if (v > best) best = v;
    });
    var leaders = pool.filter(function (t) {
      return scoreFor(ctx, debtMap, t, slot) >= best - 1e-9;
    });
    var behind = leaders.filter(function (t) {
      return ctx.table.types.every(function (o) {
        return o.subject !== t.subject || o.kind !== t.kind ||
          served(ctx, o.key) >= served(ctx, t.key);
      });
    });
    var finalists = behind.length ? behind : leaders;
    return finalists[Math.min(finalists.length - 1,
      Math.floor(ctx.rng() * finalists.length))];
  }

  function chooseType(ctx, slot) {
    /* Reinforcement chain: owed at the very next slot (R1). */
    if (ctx.state.chain) {
      return ctx.state.chain.step === 'practice'
        ? ctx.byKey['power-practice'] : ctx.byKey['inverse-2'];
    }
    var debtMap = debtSlackMap(ctx, slot);
    return urgentPick(ctx, slot, debtMap) || scoredPick(ctx, slot, debtMap);
  }

  function operationFor(ctx, t) {
    if (t.kind === 'lesson') return guidedOperation(ctx, 'lesson');
    if (t.kind === 'practice') return ctx.state.chain.operation;
    if (t.kind === 'pair-1') return guidedOperation(ctx, 'pair');
    if (t.kind === 'pair-2') return ctx.state.chain.operation;
    return t.direction;
  }

  /* Super's position rule: the flag lands on every 5th slot,
   * shifting one later past a chain step (state.superDue is
   * the owed flag the next slot discharges). */
  function superFor(ctx, t, slot) {
    var chainStep = t.kind === 'practice' || t.kind === 'pair-2';
    var want = ctx.superEnabled &&
      (slot % ctx.table.superEvery === 0 || ctx.state.superDue);
    if (!want) return false;
    if (chainStep) { ctx.state.superDue = true; return false; }
    ctx.state.superDue = false;
    return true;
  }

  /* The commit: serving counts move at deal time, through this
   * one recorder — the chain a start owes, the guided-operation
   * counters, the recent window the cap reads. */
  function commitDeal(ctx, t, operation, superFlag, slot) {
    var st = ctx.state;
    st.slots = slot;
    st.served[t.key] = served(ctx, t.key) + 1;
    st.lastSlot[t.key] = slot;
    st.lastType = t.key;
    st.recent.push({ key: t.key, guided: isGuided(t) });
    if (st.recent.length > 8) st.recent.shift();
    if (t.kind === 'lesson') {
      st.chain = { step: 'practice', operation: operation };
      st.lessonOps[operation] = (st.lessonOps[operation] || 0) + 1;
    } else if (t.kind === 'pair-1') {
      st.chain = { step: 'pair-2', operation: operation };
      st.pairOps[operation] = (st.pairOps[operation] || 0) + 1;
    } else if (t.kind === 'practice' || t.kind === 'pair-2') {
      st.chain = null;
    }
    return { slot: slot, type: t.key, kind: t.kind,
      subject: t.subject, direction: t.direction,
      operation: operation, super: superFlag };
  }

  /* Deal the next slot and return its record — the session
   * wiring routes by it; the planner never paints. */
  function deal(ctx) {
    var slot = ctx.state.slots + 1;
    var t = chooseType(ctx, slot);
    if (!t) return null;
    var operation = operationFor(ctx, t);
    return commitDeal(ctx, t, operation, superFor(ctx, t, slot), slot);
  }

  function itemKey(subject, itemId) { return subject + ':' + itemId; }

  function create(cfg, saved) {
    var table = deriveTable(cfg);
    var byKey = {};
    table.types.forEach(function (t) { byKey[t.key] = t; });
    /* The table's deadline demand: how much of the schedule
     * the hard limits alone would consume if every type ran
     * at its limit. It sets the pressure horizon (scoreFor). */
    var demand = 0;
    table.types.forEach(function (t) {
      if (t.chainOnly) return;
      var lim = t.kind === 'ordinary' ? table.window
        : t.kind === 'lesson' ? LESSON_GAP : PAIR_GAP;
      demand += (t.kind === 'ordinary' ? 1 : 2) / lim;
    });
    var ctx = { table: table, byKey: byKey,
      mathOps: (cfg.mathOperations || []).slice(),
      rng: cfg.rng || Math.random,
      superEnabled: !!cfg.superEnabled,
      horizon: demand >= 0.95 ? 4 : demand >= 0.85 ? 3
        : demand >= 0.7 ? 2 : 1,
      state: saved ? clone(saved) : freshState() };
    var state = ctx.state;

    /* Premise 1: an item shown as a choice enters the target
     * queue with a deadline. Re-showing does not extend it. */
    function noteShown(subject, direction, itemId) {
      var k = itemKey(subject, itemId);
      if (state.shown[k]) return;
      state.shown[k] = { subject: subject, direction: direction,
        itemId: itemId, due: state.slots + SHOWN_WINDOW };
    }

    /* Premise 2: an exploratory tap is a positive signal. */
    function noteInterest(subject, direction, itemId) {
      var k = itemKey(subject, itemId);
      var it = state.interest[k] ||
        { subject: subject, direction: direction, itemId: itemId,
          count: 0, lastSlot: 0 };
      it.count++; it.lastSlot = state.slots;
      state.interest[k] = it;
    }

    /* The item served under a deal discharges its shown debt
     * and its interest boost. */
    function noteItemServed(subject, itemId) {
      var k = itemKey(subject, itemId);
      delete state.shown[k];
      delete state.interest[k];
    }

    /* The shown item a subject+direction deal serves next: the
     * earliest-shown outstanding debt — what you show is served
     * at the next deal of its type, and deadline pressure
     * guarantees that deal lands by the debt's due slot. The
     * page-side discharge pick (the rotation's own forcePlay is
     * the serving seam). Null when nothing is owed. */
    function shownPick(subject, direction) {
      var best = null;
      Object.keys(state.shown).forEach(function (k) {
        var d = state.shown[k];
        if (d.subject !== subject || d.direction !== direction) return;
        if (!best || d.due < best.due) best = d;
      });
      return best ? best.itemId : null;
    }

    function interestPick(subject, direction) {
      var best = null;
      Object.keys(state.interest).forEach(function (k) {
        var it = state.interest[k];
        if (it.subject !== subject || it.direction !== direction) return;
        if (!best || it.count > best.count ||
            (it.count === best.count && it.lastSlot > best.lastSlot)) {
          best = it;
        }
      });
      return best ? best.itemId : null;
    }

    return { table: table,
      deal: function () { return deal(ctx); },
      noteShown: noteShown, noteInterest: noteInterest,
      noteItemServed: noteItemServed,
      shownPick: shownPick, interestPick: interestPick,
      snapshot: function () { return clone(state); },
      state: function () { return state; } };
  }

  var api = { create: create, deriveTable: deriveTable,
    guidedEligibility: guidedEligibility,
    WINDOW_BASE: WINDOW_BASE, WINDOW_SHAPES: WINDOW_SHAPES,
    LESSON_FIRST: LESSON_FIRST, LESSON_GAP: LESSON_GAP,
    PAIR_FIRST: PAIR_FIRST, PAIR_GAP: PAIR_GAP,
    SUPER_EVERY: SUPER_EVERY, SHOWN_WINDOW: SHOWN_WINDOW };
  root.SolvePlanner = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
