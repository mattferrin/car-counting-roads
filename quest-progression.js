/* The victory session is the transaction boundary for both quests. */
(function (root) {
  'use strict';

  function copy(value) { return JSON.parse(JSON.stringify(value)); }

  /* Telemetry dispatch: literal, allowlisted event names only, no
   * payload, and never allowed to affect gameplay. Called only after
   * a transaction has committed (see the wrappers in create()), so a
   * failed or rejected transition emits nothing. Collection itself is
   * disabled in telemetry.js; this is a no-op while it stays off, and
   * a missing track global (older slices, tests) is equally fine. */
  function emitTelemetry(operation, phase) {
    try {
      if (typeof globalThis.track !== 'function') return;
      if (phase === 'pattern') { globalThis.track('pattern.completed'); return; }
      if (operation === 'addition') {
        if (phase === 'started') globalThis.track('addition.quest.started');
        else if (phase === 'resumed') globalThis.track('addition.quest.resumed');
        else if (phase === 'completed') globalThis.track('addition.quest.completed');
        else if (phase === 'replaced') globalThis.track('addition.quest.replaced');
        else if (phase === 'assisted') globalThis.track('addition.quest.assisted');
      } else if (operation === 'cancellation') {
        if (phase === 'started') globalThis.track('subtraction.quest.started');
        else if (phase === 'resumed') globalThis.track('subtraction.quest.resumed');
        else if (phase === 'completed') globalThis.track('subtraction.quest.completed');
        else if (phase === 'replaced') globalThis.track('subtraction.quest.replaced');
        else if (phase === 'assisted') globalThis.track('subtraction.quest.assisted');
      }
    } catch (e) { /* telemetry must never break gameplay */ }
  }

  function newJourney(obligation = null) {
    return { sessionId: (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)), nextId: 1,
      active: null, obligation, reservation: null, presentation: null,
      reservationOperation: obligation && obligation.kind === 'power'
        ? obligation.operation : null };
  }

  /* ---- mixed-operation scheduler ------------------------------------
   * The Quest is one journey across both operations. Ordinary (and
   * reserved) problems alternate between addition and cancellation
   * under a bounded-run policy; Power and its transfer always stay
   * in the triggering operation, and the stamp reserved at the
   * Power banner is planned in the CONTRAST operation, so the child
   * returns from Power to the other kind of mystery. Transitions
   * happen only when an ordinary/reserved problem starts — never
   * mid-problem, never mid-Power.
   *
   * Policy (both operations enabled): after 1 consecutive problem
   * in an operation the next ordinary switches with probability
   * 0.5; after 2 it switches for certain. So an ordinary run is at
   * most 2, each operation appears at least once in every 3
   * ordinary problems, and the long-run share is ~50/50. With a
   * single enabled operation every ordinary problem is that one.
   * operationRun counts ALL kinds (ordinary, Power, transfer,
   * super, reserved): Power + transfer extend the triggering run,
   * which is exactly why the reserved contrast problem (or, with no
   * reservation, the forced switch after transfer) lands. */
  var OPERATIONS = ['addition', 'cancellation'];
  function normalizeEnabled(enabled) {
    var ops = OPERATIONS.filter(op => Array.isArray(enabled) && enabled.includes(op));
    return ops.length ? ops : OPERATIONS.slice();
  }
  function otherOperation(op) {
    return op === 'addition' ? 'cancellation' : 'addition';
  }
  function chooseNextOperation({ enabled, lastOperation, runCount, rand } = {}) {
    var ops = normalizeEnabled(enabled);
    if (ops.length === 1) return ops[0];
    if (!ops.includes(lastOperation)) return ops[0];
    var switchProbability = runCount >= 2 ? 1 : 0.5;
    var r = rand || Math.random;
    return r() < switchProbability ? otherOperation(lastOperation) : lastOperation;
  }
  /* Fill scheduler fields on a (possibly legacy) session in place.
   * Legacy sessions derive the run from lastCompleted (one problem)
   * or start empty; nextOrdinaryOperation starts null (the entry
   * operation decides the first ordinary problem); an existing
   * Power obligation without a reservationOperation reserves in
   * its own operation, exactly as it did before mixing. */
  function normalizeScheduler(state) {
    var run = state.operationRun;
    if (!run || !OPERATIONS.includes(run.operation) ||
        !Number.isInteger(run.count) || run.count < 1) {
      var last = state.lastCompleted;
      state.operationRun = last && OPERATIONS.includes(last.operation)
        ? { operation: last.operation, count: 1 }
        : { operation: null, count: 0 };
    }
    if (!OPERATIONS.includes(state.nextOrdinaryOperation)) {
      state.nextOrdinaryOperation = null;
    }
    if (!Number.isInteger(state.superSince) || state.superSince < 0) {
      state.superSince = 0;
    }
    if (typeof state.superNext !== 'boolean') state.superNext = false;
    var journey = state.journey;
    if (journey && !OPERATIONS.includes(journey.reservationOperation)) {
      journey.reservationOperation = journey.obligation &&
        journey.obligation.kind === 'power'
        ? journey.obligation.operation : null;
    }
    return state;
  }

  function validProblem(problem) {
    return problem && Number.isInteger(problem.a) && Number.isInteger(problem.b) &&
      problem.a >= 0 && problem.b >= 0 &&
      (problem.operation === 'addition' ? problem.a <= 100 && problem.b <= 100
        : problem.operation === 'cancellation' && problem.a <= 999 && problem.a >= problem.b);
  }

  function sameProblem(a, b) {
    return a && b && a.operation === b.operation && a.a === b.a && a.b === b.b;
  }

  function collected(ledger, pattern) {
    var totals = ledger.totals(pattern);
    var events = ledger.collectedEvents(pattern);
    return { total: totals.total, collected: totals.collected,
      collectedStamps: events.map(event => event.stamp),
      active: totals.active, activeIds: ledger.activeEvents(pattern).map(event => event.id) };
  }

  /* Power cadence, as a pure state machine over session state.
   * First Power is offered on the banner after >= 2 ordinary wins
   * (4 for the gentle profile); after a Power, the next is offered
   * 6±1 wins later (10±2 gentle) — the transfer win counts in that
   * span, and the guard below also enforces >= 2 ordinary wins
   * after the transfer and never back-to-back. At most 2 Powers
   * complete per session. Power is non-optional (Matt, Dec 13):
   * once offered there is no decline, skip or exit path — the
   * lesson and its required transfer are how you proceed. A due
   * lesson the configured range cannot form (planPower returns
   * null) is deferred instead: pending clears, dueIn stays <= 0,
   * powerCount/interval are untouched, and feasibility is
   * rechecked at the next win and on reload/entry, so ordinary
   * play, rewards and pattern invitations continue meanwhile. */
  function cadenceConfig(gentle) {
    return gentle
      ? { firstDue: 4, intervalBase: 10, intervalSpread: 2, maxPower: 2 }
      : { firstDue: 2, intervalBase: 6, intervalSpread: 1, maxPower: 2 };
  }
  function freshSession(gentle) {
    var config = cadenceConfig(gentle);
    return { wins: 0, powerCount: 0, dueIn: config.firstDue,
      interval: config.intervalBase, pending: false, powerDueOperation: null,
      sincePower: 99,
      /* Inverse-pair incorporation: pairs committed this session
       * (capped like Power's lessons), the lead operation of the
       * most recent pair (the next pair leads with the other one),
       * the ones part of the most recent pair (the next pair never
       * repeats it when the range offers an alternative), and
       * ordinary wins since the last Power lesson or transfer
       * completed (a pair never schedules inside that spacing). */
      inversePairs: 0, inverseLead: null, inverseOnes: null, inverseSpacing: 99,
      /* A standing planner request for a pair (requestGuided):
       * the next completion's scheduling honours it like the
       * win-6 cadence, and a committed pair clears it. */
      inverseRequested: false,
      /* Super Mystery rotation (2026-12-25 pattern rework): Super
       * is an ordinary scheduler citizen, no longer a pattern
       * choice. superSince counts ordinary exercises since the
       * last Super (a fresh session starts at zero, so the
       * first Super is earned only after four ordinary wins);
       * superNext is the persisted flag that the next ordinary
       * exercise starts as a Super. */
      superSince: 0, superNext: false,
      collection: [], operationRun: { operation: null, count: 0 },
      nextOrdinaryOperation: null };
  }
  function nextInterval(gentle, rand) {
    var config = cadenceConfig(gentle);
    var r = rand || Math.random;
    return config.intervalBase +
      Math.floor(r() * (config.intervalSpread * 2 + 1)) - config.intervalSpread;
  }
  /* Record one completed problem. kind: 'ordinary' | 'power' |
   * 'transfer' | 'super' | 'converted'. Mutates and returns state;
   * state.pending says the NEXT problem (this banner's button) is
   * a Power Mystery. force: test-only override (true/false/null). */
  function cadenceWin(state, kind, gentle, rand, force) {
    var config = cadenceConfig(gentle);
    state.wins++;
    state.pending = false;
    if (kind === 'power') {
      state.powerCount++;
      state.sincePower = 0;
      state.interval = nextInterval(gentle, rand);
      state.dueIn = state.interval;
    } else {
      state.sincePower++;
      state.dueIn--;
      if (state.dueIn <= 0 && state.powerCount < config.maxPower &&
          (state.powerCount === 0 || state.sincePower >= 3)) {
        state.pending = true;
      }
    }
    if (force === true && kind !== 'power' && kind !== 'transfer') state.pending = true;
    if (force === false) state.pending = false;
    return state;
  }
  function create(options) {
    const { ledger, stampFor, planPower, planTransfer, patternOptions, save, load } = options;
    const rand = options.rand || Math.random;
    const enabledOperations = () => normalizeEnabled(
      options.enabledOperations ? options.enabledOperations() : OPERATIONS);
    const mentalAnswerEnabled = () => typeof options.mentalAnswer === 'function'
      ? options.mentalAnswer() !== false : options.mentalAnswer !== false;
    const invitationOptions = () => options.invitationOptions
      ? options.invitationOptions() : patternOptions();
    const fresh = () => freshSession(options.gentle);
    let state = Object.assign(fresh(), copy(options.initial || {}));
    state.pattern = ledger.normalizeState(state.pattern, state.collection);
    /* Pattern Play (2026-12-25 rework): the icon pattern is its
     * own state beside the victory ledger. First load under the
     * rework (no current-version pattern-play state stored) is
     * the upgrade boundary: a saved pattern built from old
     * exercise stamps cannot convert, so the ledger's ACTIVE
     * (pattern) events are discarded once — collected victories
     * (the top-right counter), parent config and every other
     * state are preserved exactly. Later loads see the stored
     * version and never repeat the discard. */
    const patternPlay = options.patternPlay || null;
    if (patternPlay) {
      const rawPlay = state.patternPlay;
      const upgraded = !rawPlay || rawPlay.version !== patternPlay.VERSION;
      state.patternPlay = patternPlay.normalizeState(rawPlay);
      if (upgraded && state.pattern && Array.isArray(state.pattern.events)) {
        state.pattern.events = state.pattern.events
          .filter(event => event.status === 'collected');
        state.pattern.candidate = null;
        state.pattern.invitation = null;
        state.pattern.exploration = false;
        state.pattern.explorationResponsive = false;
        state.pattern.pendingChoice = null;
        state.collection = state.pattern.events
          .filter(event => event.status === 'collected')
          .map(event => event.stamp);
      }
    }
    if (!state.journey) {
      const last = state.lastCompleted;
      let obligation = null;
      if (state.pending) obligation = { kind: 'power', problem: null,
        operation: validProblem(last) ? last.operation : options.operation };
      else if (state.lastWinKind === 'power' && validProblem(last)) {
        const transfer = planTransfer(last);
        if (transfer) obligation = { kind: 'transfer', operation: last.operation,
          problem: Object.assign({ operation: last.operation }, transfer) };
      }
      state.journey = newJourney(obligation);
      const legacyChoice = state.pattern.pendingChoice;
      if (!obligation && sameProblem(legacyChoice, options.legacyProblem) && validChoice(legacyChoice) &&
          !sameProblem(state.lastCompleted, legacyChoice)) {
        state.journey.active = { id: state.journey.sessionId + ':' + state.journey.nextId++,
          kind: 'ordinary', operation: legacyChoice.operation, a: legacyChoice.a, b: legacyChoice.b,
          mode: legacyChoice.mode, level: options.legacyProblem.level, range: options.legacyProblem.range || legacyChoice.range || null, choice: legacyChoice, assisted: false };
      } else {
        ledger.setPendingChoice(state.pattern, null);
      }
    }

    function commit(next) {
      next.collection = ledger.collectedEvents(next.pattern).map(event => event.stamp);
      save(next);
      state = next;
    }

    function refresh() {
      if (!load) return;
      const latest = load();
      if (latest && latest.journey) state = normalizeScheduler(latest);
      else if (state.journey && !latest && options.storageAvailable) {
        // The victory session was reset while this document was in history.
        state = fresh();
        state.pattern = ledger.normalizeState(null, []);
        state.journey = newJourney();
      }
    }

    function transact(change) {
      refresh();
      const next = copy(state);
      const result = change(next, next.journey);
      if (result == null || result === false) return result;
      commit(next);
      return copy(result);
    }

    function required() {
      const journey = state.journey;
      if (journey.presentation) return { kind: 'presentation', operation: journey.presentation.operation };
      return journey.active || journey.obligation || (journey.reservation &&
        { kind: 'reserved', operation: journey.reservation.operation });
    }

    /* planPower returns a committed { problem, transfer, range }
     * pair planned inside the configured range, or null when the
     * range cannot form a lesson plus distinct follow-up. A bare
     * { a, b } problem (older callers/fixtures) is accepted with
     * no stored follow-up. */
    function normalizePowerPair(planned, operation) {
      if (!planned) return null;
      const problem = planned.problem || planned;
      if (!validProblem(Object.assign({ operation }, problem))) return null;
      const transfer = planned.transfer &&
        validProblem(Object.assign({ operation }, planned.transfer)) &&
        !sameProblem(Object.assign({ operation }, planned.transfer),
          Object.assign({ operation }, problem))
        ? Object.assign({ operation }, planned.transfer) : null;
      /* Addition swaps are the same problem, never a follow-up:
       * drop a swap follow-up (completion replans practice) rather
       * than rejecting an otherwise valid lesson. (`transfer` above
       * is already known not to be the problem itself.) */
      const usableTransfer = transfer && operation === 'addition' &&
        transfer.a === problem.b && transfer.b === problem.a
        ? null : transfer;
      return { problem: Object.assign({ operation }, problem),
        transfer: usableTransfer,
        range: planned.range || null };
    }
    /* Plan the owed lesson, or defer it. Deferral clears the
     * uncommitted obligation and pending, remembers the due
     * operation, and leaves dueIn/powerCount/interval alone, so
     * no lesson credit is consumed. Returns true when a lesson
     * stands offered. An already-planned (committed) problem is
     * honoured exactly, whatever settings now say. */
    function preparePower(next, journey, previous) {
      if (!journey.obligation || journey.obligation.kind !== 'power') return false;
      if (journey.obligation.problem) return true;
      const operation = journey.obligation.operation;
      const pair = OPERATIONS.includes(operation) &&
        enabledOperations().includes(operation)
        ? normalizePowerPair(planPower(operation, previous), operation) : null;
      if (!pair) {
        journey.obligation = null;
        journey.reservationOperation = null;
        next.pending = false;
        next.powerDueOperation = OPERATIONS.includes(operation) ? operation : null;
        return false;
      }
      journey.obligation.problem = pair.problem;
      journey.obligation.transfer = pair.transfer;
      if (pair.range) journey.obligation.range = pair.range;
      next.pending = true;
      next.powerDueOperation = null;
      return true;
    }
    function powerDue(next) {
      const config = cadenceConfig(options.gentle);
      return next.dueIn <= 0 && next.powerCount < config.maxPower &&
        (next.powerCount === 0 || next.sincePower >= 3);
    }

    function validChoice(choice) {
      return validProblem(choice) && !!patternOptions().alphabet &&
        ['star', 'regroup', 'chest'].includes(choice.stamp) &&
        ((choice.mode === 'super' && choice.stamp === 'chest' && mentalAnswerEnabled()) ||
          (choice.mode === 'normal' && choice.stamp !== 'chest')) &&
        choice.stamp === stampFor(choice, choice.mode === 'super' ? 'super' : 'ordinary');
    }

    function start(request) {
      return transact((next, journey) => {
        if (!validProblem(request) || journey.presentation) return null;
        const { active, obligation, reservation } = journey;
        /* Already-committed work is honoured across settings
         * changes: an exact active resume or reserved exercise
         * starts even if independent answers, the operation, the
         * range or pattern offerability changed after commitment.
         * Only genuinely new Super starts are gated. */
        const committed = (active && sameProblem(active, request) &&
            active.kind === request.kind) ||
          (request.kind === 'reserved' && reservation && sameProblem(reservation, request));
        if (!committed && !mentalAnswerEnabled() && (request.mode === 'super' ||
            (request.choice && request.choice.mode === 'super'))) return null;
        if (active) {
          if (request.resume && sameProblem(active, request) && active.kind === request.kind) return active;
          if (active.kind !== 'ordinary' || active.choice ||
              !request.replace || request.kind !== 'ordinary') return null;
        }
        let choice = null;
        switch (request.kind) {
          case 'ordinary':
            if (obligation || reservation) return null;
            choice = request.choice || null;
            break;
          case 'power':
          case 'transfer':
            if (!obligation || obligation.kind !== request.kind ||
                !sameProblem(obligation.problem, request)) return null;
            break;
          case 'reserved':
            if (obligation || !sameProblem(reservation, request)) return null;
            choice = reservation;
            break;
          default:
            return null;
        }
        if (choice && (!sameProblem(choice, request) ||
            (request.kind !== 'reserved' && !validChoice(choice)))) return null;
        const id = journey.sessionId + ':' + journey.nextId++;
        /* Super rotation consumption: a persisted superNext flag
         * turns this fresh ordinary exercise into a Super (or is
         * cleared unused when independent answers are now off —
         * the flag never survives into a later, unrelated slot). */
        let startMode = choice ? choice.mode : (request.mode || 'normal');
        if (request.kind === 'ordinary' && !choice && next.superNext) {
          startMode = mentalAnswerEnabled() ? 'super' : 'normal';
          next.superNext = false;
        }
        journey.active = { id, kind: request.kind, operation: request.operation,
          a: request.a, b: request.b, level: request.level, range: request.range || (choice && choice.range) || null, choice,
          mode: startMode, assisted: false };
        if (request.inverse === 1) journey.active.inverse = 1;
        ledger.setPendingChoice(next.pattern, choice);
        return journey.active;
      });
    }

    function reserve(choice) {
      return transact((next, journey) => {
        if (!validChoice(choice) || journey.active || journey.presentation ||
            journey.reservation || !journey.obligation ||
            journey.obligation.kind !== 'power' ||
            (journey.reservationOperation || journey.obligation.operation) !==
              choice.operation) return null;
        journey.reservation = copy(choice);
        return journey.reservation;
      });
    }

    function changeMode(id, mode) {
      return transact((next, journey) => {
        const active = journey.active;
        if (!active || active.id !== id || active.choice || active.kind !== 'ordinary' ||
            active.assisted || !['normal', 'super'].includes(mode) || (mode === 'super' && !mentalAnswerEnabled())) return null;
        active.mode = mode;
        return active;
      });
    }

    function assist(id) {
      return transact((next, journey) => {
        const active = journey.active;
        if (!active || active.id !== id || active.mode !== 'super' || active.assisted) return null;
        active.assisted = true;
        ledger.setPendingChoice(next.pattern, null);
        return active;
      });
    }

    function complete(id, outcome) {
      return transact((next, journey) => {
        const exercise = journey.active;
        if (!exercise || exercise.id !== id || !sameProblem(exercise, outcome)) return null;
        const { a, b, operation } = exercise;
        const answer = operation === 'addition' ? a + b : a - b;
        if (outcome.answer !== answer || outcome.remaining !== 0) return null;
        let kind;
        switch (exercise.kind) {
          case 'ordinary':
          case 'reserved':
            if (exercise.mode === 'super' && !exercise.assisted && !outcome.mental) return null;
            kind = exercise.mode === 'super' && !exercise.assisted ? 'super' : 'ordinary';
            break;
          case 'power':
          case 'transfer':
            if (!journey.obligation || journey.obligation.kind !== exercise.kind ||
                !sameProblem(journey.obligation.problem, exercise)) return null;
            kind = exercise.kind;
            break;
          default:
            throw new Error('Unhandled exercise kind: ' + exercise.kind);
        }
        const stamp = stampFor(exercise, kind);
        const before = collected(ledger, next.pattern);
        const achievementBefore = patternContext(next.pattern);
        /* A committed choice keeps its arithmetic/pattern credit
         * even if invitations have since suspended for the range. */
        const eligible = !!exercise.choice && !exercise.assisted &&
          ledger.pendingMatches(next.pattern, operation, a, b, stamp);
        const result = ledger.recordWin(next.pattern, { stamp, eligible }, patternOptions());
        if (kind === 'power') {
          /* The follow-up committed with the lesson wins, even if
           * settings changed mid-lesson; older obligations without
           * one plan practice now (the planner falls back for
           * committed lessons, so this never strands). */
          /* A stored follow-up is trusted only when it is a valid
           * problem, distinct from the lesson (an addition swap is
           * the same problem), and — when the caller supplies the
           * concept check — a genuine follow-up for this lesson.
           * Anything else (older or damaged state) replans practice
           * through planTransfer instead of being served as-is. */
          const stored = journey.obligation.transfer;
          const storedUsable = stored && validProblem(stored) &&
            !sameProblem(stored, exercise) &&
            !(operation === 'addition' && stored.a === exercise.b &&
              stored.b === exercise.a) &&
            (typeof options.validFollowUp !== 'function' ||
              options.validFollowUp(exercise, stored));
          const problem = storedUsable ? stored : planTransfer(exercise);
          if (!validProblem(Object.assign({ operation }, problem))) throw new Error('Missing required transfer');
          journey.obligation = { kind: 'transfer', operation,
            problem: Object.assign({ operation }, problem), level: exercise.level, range: exercise.range || null };
          next.powerDueOperation = null;
        } else if (kind === 'transfer') {
          journey.obligation = null;
          next.powerDueOperation = null;
        } else if (exercise.kind === 'reserved') {
          journey.reservation = null;
        }
        cadenceWin(next, kind, options.gentle, rand, options.forcePower);
        /* Inverse spacing counter: a Power lesson or transfer
         * completion restarts it; ordinary wins (inverse stages
         * included — they are ordinary solves) advance it. */
        if (kind === 'power' || kind === 'transfer') next.inverseSpacing = 0;
        else if (kind === 'ordinary') {
          const spacing = next.inverseSpacing === undefined ? 99 : next.inverseSpacing;
          next.inverseSpacing = Math.min(spacing + 1, 99);
        }
        /* Scheduler: every completed kind extends (or resets) the
         * operation run. A just-created Power obligation fixes the
         * reservation operation now — the contrast operation when
         * both are enabled, else the Power operation itself — so
         * the stamp choices on this banner already plan the return
         * trip. Otherwise an existing reservation owns the next
         * ordinary operation; failing that, the bounded-run policy
         * chooses. The choice is persisted, so replans and reloads
         * never re-roll it. */
        normalizeScheduler(next);
        next.operationRun = next.operationRun.operation === operation
          ? { operation, count: next.operationRun.count + 1 }
          : { operation, count: 1 };
        // A committed inverse takes the next ordinary slot. A due lesson
        // is checked again on the second win, without spending its credit.
        if (exercise.inverse === 1) {
          next.nextOrdinaryOperation = otherOperation(operation);
        } else if (next.pending && !journey.obligation) {
          journey.obligation = { kind: 'power', operation, problem: null, level: exercise.level, range: exercise.range || null };
          if (preparePower(next, journey, exercise)) {
            const enabled = enabledOperations();
            journey.reservationOperation = enabled.length > 1 && enabled.includes(operation)
              ? otherOperation(operation) : operation;
          } else {
            /* Deferred: ordinary scheduling proceeds exactly as if
             * no lesson were due; the next win rechecks in its own
             * operation. */
            next.nextOrdinaryOperation = journey.reservation
              ? journey.reservation.operation
              : chooseNextOperation({
                enabled: enabledOperations(), lastOperation: operation,
                runCount: next.operationRun.count, rand });
          }
        } else if (journey.reservation) {
          next.nextOrdinaryOperation = journey.reservation.operation;
        } else {
          if (exercise.kind === 'reserved') journey.reservationOperation = null;
          next.nextOrdinaryOperation = chooseNextOperation({
            enabled: enabledOperations(), lastOperation: operation,
            runCount: next.operationRun.count, rand });
        }
        next.lastWinKind = kind;
        next.lastCompleted = { id, operation, a, b, stamp, eventId: result.event.id,
          level: exercise.level, range: exercise.range || null, mode: exercise.mode };
        const totals = ledger.totals(next.pattern);
        const after = collected(ledger, next.pattern);
        const win = { id: journey.sessionId + ':' + result.event.id, exerciseId: id, stamp, kind, a, b,
          operation, level: exercise.level, range: exercise.range || null, ...totals, eligible, eventId: result.event.id,
          completion: result.completion, discovery: result.discovery || null,
          bankedIds: result.bankedIds,
          before, after, pending: next.pending,
          bundled: totals.collected > 0 && totals.collected % 10 === 0,
          achievement: { stamp, eligible, kind,
            completion: completionSubject(result.completion),
            discovery: discoverySubject(result.discovery),
            guidanceAdapted: !!result.guidanceAdapted,
            explorationStarted: !!result.explorationStarted,
            before: achievementBefore, after: patternContext(next.pattern) } };
        journey.active = null;
        // Commit the exact next exercise with the receipt. Reload cannot
        // redraw it, repeat an award or overwrite a prior reservation.
        // A pair schedules only in the win-6 slot of a 10-win block,
        // only in a free slot (Power keeps precedence, as above), at
        // most twice per session like Power's lessons, and never
        // within two ordinary wins after a Power lesson or transfer
        // completed — a skipped slot is simply ordinary play and
        // consumes nothing. The slot is win 6, not win 5, because
        // the natural Power cadence (first lesson after win 2, its
        // transfer at win 4) leaves the spacing counter at 1 on
        // win 5 in every session where both are eligible, so a
        // win-5 pair could first appear at exercise 16 and never
        // appeared in a 15-win session at all (scheduler audit,
        // 2026-12-25: 0 of 1,000 simulated sessions in each
        // eligible configuration). Win 6 is the first slot where
        // the spacing rule can ever hold after that cadence. The
        // lead operation alternates pair to pair; the first pair
        // of a session leads with the scheduler's queued operation.
        // Stage 2 always takes the opposite operation (forced
        // above on the stage-1 win).
        const follow = exercise.inverse === 1;
        const inverseRange = !exercise.inverse && !journey.obligation && !journey.reservation &&
          options.inverseRange && options.inverseRange();
        const schedule = inverseRange &&
          (next.wins % 10 === 6 || next.inverseRequested === true) &&
          (next.inversePairs || 0) < 2 &&
          (next.inverseSpacing === undefined || next.inverseSpacing >= 2);
        /* The pair's numbers are drawn at commit time by the
         * caller's planner (the shared selection module's inverse
         * pool): a stage-2 follow always mirrors its stage 1 (same
         * ones part, opposite operation), while a fresh pair draws
         * a ones part that fits the range and does not repeat the
         * previous pair's. A planner that finds no fit returns
         * null and the slot stays ordinary — the pair defers,
         * consuming nothing, exactly like a Power lesson the range
         * cannot form. */
        let inverseOnes = null;
        if (follow) {
          inverseOnes = exercise.b;
        } else if (schedule && typeof options.planInverse === 'function') {
          const planned = options.planInverse(inverseRange, next.inverseOnes, rand);
          if (planned && Number.isInteger(planned.ones) &&
              planned.ones >= 2 && planned.ones <= 9) inverseOnes = planned.ones;
        }
        if (inverseOnes !== null) {
          const op = follow ? next.nextOrdinaryOperation
            : next.inverseLead ? otherOperation(next.inverseLead)
              : next.nextOrdinaryOperation;
          if (schedule) {
            next.inversePairs = (next.inversePairs || 0) + 1;
            next.inverseLead = op;
            next.inverseOnes = inverseOnes;
            next.inverseRequested = false;
          }
          journey.active = { id: journey.sessionId + ':' + journey.nextId++,
            kind: 'ordinary', operation: op,
            a: op === 'addition' ? 10 : 10 + inverseOnes, b: inverseOnes,
            range: follow ? exercise.range : inverseRange, inverse: follow ? 2 : 1,
            mode: 'normal', choice: null, assisted: false };
        }
        journey.presentation = { id: win.id, operation, type: 'arithmetic',
          celebration: win.completion ? 'pattern'
            : win.discovery ? 'pattern-discovery' : 'character', win };
        /* Super rotation scheduling (2026-12-25 rework): Super
         * joins the ordinary rotation like Power and Inverse.
         * The ONLY gate is independent answers (mentalAnswer);
         * there is no range threshold. Cadence: superSince
         * counts ordinary exercises since the last Super, and a
         * Super is scheduled only once at least four ordinary
         * exercises separate two Supers — never back-to-back,
         * at most one in any five consecutive ordinary
         * exercises, deterministic from committed history.
         * Power and Inverse take precedence: an obligation, a
         * reservation, or an inverse pair committed into the
         * next slot (journey.active set above) all defer Super
         * to a later eligible win, consuming nothing. Power/
         * transfer spacing parity with Inverse (2026-12-28):
         * the flag below may only be set when inverseSpacing —
         * ordinary wins since the last Power lesson or transfer
         * completion, reset to 0 by either and incremented by
         * every other win (updated above, beside the pair's own
         * spacing rule) — is at least 2, so a Super is never
         * the exercise immediately after a Power lesson or
         * transfer, nor after just one ordinary win following
         * one: two special events never sit back to back. */
        if (kind === 'super') {
          next.superSince = 0;
          next.superNext = false;
        } else if (kind === 'ordinary') {
          next.superSince = Math.min(99,
            (Number.isInteger(next.superSince) ? next.superSince : 0) + 1);
        }
        /* A Super never starts immediately after an inverse pair:
         * on a stage-2 completion the flag waits one ordinary
         * exercise, mirroring the pair's own post-Power spacing —
         * two special events never sit back to back. */
        if (!journey.active && !journey.obligation && !journey.reservation &&
            kind !== 'super' && exercise.inverse !== 2 && mentalAnswerEnabled() &&
            (Number.isInteger(next.superSince) ? next.superSince : 0) >= 4 &&
            (next.inverseSpacing === undefined || next.inverseSpacing >= 2)) {
          next.superNext = true;
        }
        return win;
      });
    }

    function patternContext(pattern) {
      return { candidate: ledger.candidateInfo(pattern),
        invitation: ledger.invitationInfo(pattern),
        exploration: !!pattern.exploration };
    }

    function completionSubject(completion) {
      return completion ? { core: completion.core.slice(), kind: completion.kind } : null;
    }

    /* Discovery subject for the celebration stage: the two units
     * the child just formed, identified by their exact events. */
    function discoverySubject(discovery) {
      return discovery ? { core: discovery.core.slice(), p: discovery.p,
        startId: discovery.startId, ids: discovery.ids.slice(),
        key: discovery.key, matched: discovery.matched,
        span: discovery.span } : null;
    }

    function repair(eventId, operation, allowInvitationCompletion) {
      return transact((next, journey) => {
        if (journey.presentation || journey.active || journey.obligation || journey.reservation) return null;
        const before = collected(ledger, next.pattern);
        const erased = next.pattern.events.find(event => event.id === eventId);
        const result = ledger.erase(next.pattern, eventId,
          { ...patternOptions(), allowInvitationCompletion });
        if (result.completion || result.discovery) {
          const bonus = result.completion && result.completion.bonusId;
          if (result.completion && !bonus) {
            throw new Error('Pattern completion has no bonus');
          }
          journey.presentation = {
            id: result.completion ? journey.sessionId + ':' + bonus
              : journey.sessionId + ':' + eventId + ':discovery',
            operation, type: 'repair',
            celebration: result.completion ? 'pattern' : 'pattern-discovery',
            achievement: { stamp: erased.stamp,
              completion: completionSubject(result.completion),
              discovery: discoverySubject(result.discovery) },
            replay: { repair: true, stamp: erased.stamp,
              completion: result.completion,
              discovery: result.discovery || null,
              before, after: collected(ledger, next.pattern) } };
        }
        return result;
      });
    }

    /* The Solve planner's directive door: raise a guided unit
     * the planner dealt, through the journey's own machinery —
     * a Power lesson as an obligation preparePower plans (or
     * defers without consuming, exactly like a cadence-due
     * lesson: the deferral's due-operation memory is committed
     * either way), an Inverse pair as a standing request the
     * next completion's scheduling honours. Returns whether
     * the directive stands. No second scheduler is invented:
     * the obligation and the request ride the same fields the
     * cadence itself uses. */
    function requestPowerLesson(journey, operation) {
      if (journey.active || journey.obligation || journey.reservation ||
          journey.presentation) return false;
      journey.obligation = { kind: 'power', operation, problem: null,
        level: state.lastCompleted && state.lastCompleted.level,
        range: (state.lastCompleted && state.lastCompleted.range) || null };
      if (!preparePower(state, journey,
          state.lastCompleted || { a: 0, b: 0 })) {
        commit(state);
        return false;
      }
      const enabled = enabledOperations();
      journey.reservationOperation = enabled.length > 1 &&
        enabled.includes(operation) ? otherOperation(operation) : operation;
      commit(state);
      return true;
    }

    function requestGuided(kind, operation) {
      if (!OPERATIONS.includes(operation)) return false;
      refresh();
      const journey = state.journey;
      if (kind === 'power') return requestPowerLesson(journey, operation);
      if (kind === 'inverse') {
        if ((state.inversePairs || 0) >= 2) return false;
        const spacing = state.inverseSpacing === undefined
          ? 99 : state.inverseSpacing;
        if (spacing < 2) return false;
        state.inverseRequested = true;
        commit(state);
        return true;
      }
      return false;
    }

    function settle(id, status) {
      return transact((next, journey) => {
        if (!journey.presentation || journey.presentation.id !== id ||
            !['presented', 'fallback'].includes(status)) return false;
        journey.presentation = null;
        return true;
      });
    }

    /* Config changed under a stored next operation: retarget only
     * when nothing is outstanding (active / obligation / reservation
     * / presentation are always honoured as committed) and the
     * stored next operation is now disabled. */
    function retargetNextOperation(enabled) {
      refresh(); normalizeScheduler(state);
      const ops0 = normalizeEnabled(enabled);
      const j0 = state.journey;
      if (j0.active || j0.obligation || j0.reservation || j0.presentation ||
          !state.nextOrdinaryOperation || ops0.includes(state.nextOrdinaryOperation)) {
        return null;
      }
      return transact((next, journey) => {
        normalizeScheduler(next);
        const ops = normalizeEnabled(enabled);
        if (journey.active || journey.obligation || journey.reservation ||
            journey.presentation) return null;
        if (!next.nextOrdinaryOperation || ops.includes(next.nextOrdinaryOperation)) {
          return null;
        }
        next.nextOrdinaryOperation = ops[0];
        return next.nextOrdinaryOperation;
      });
    }

    /* An uncommitted Power-banner reservation opportunity follows
     * live parent configuration: if its planned operation was
     * disabled after the obligation was created, retarget to an
     * enabled operation (contrast first). The Power/transfer
     * obligation and any committed reservation are untouched. */
    function retargetReservationOperation(enabled) {
      refresh(); normalizeScheduler(state);
      const ops0 = normalizeEnabled(enabled);
      const j0 = state.journey;
      const planned0 = j0.reservationOperation ||
        (j0.obligation && j0.obligation.operation);
      if (!j0.obligation || j0.obligation.kind !== 'power' || j0.active ||
          j0.reservation || j0.presentation || !planned0 || ops0.includes(planned0)) {
        return null;
      }
      return transact((next, journey) => {
        normalizeScheduler(next);
        const ops = normalizeEnabled(enabled);
        if (!journey.obligation || journey.obligation.kind !== 'power' ||
            journey.active || journey.reservation || journey.presentation) return null;
        const planned = journey.reservationOperation || journey.obligation.operation;
        if (!planned || ops.includes(planned)) return null;
        journey.reservationOperation =
          ops.find(op => op !== journey.obligation.operation) || ops[0];
        return journey.reservationOperation;
      });
    }

    /* The next ordinary operation, persisted. A stored enabled
     * choice is reused verbatim (replans never re-roll); the first
     * ordinary problem of a session is the entry operation when
     * enabled, else the first enabled operation. While anything is
     * outstanding the stored value is reported unchanged. */
    function ensureNextOperation(entryOperation, enabled) {
      refresh(); normalizeScheduler(state);
      const ops0 = normalizeEnabled(enabled);
      const j0 = state.journey;
      if (j0.active || j0.obligation || j0.reservation || j0.presentation) {
        return state.nextOrdinaryOperation || ops0[0];
      }
      if (state.nextOrdinaryOperation && ops0.includes(state.nextOrdinaryOperation)) {
        return state.nextOrdinaryOperation;
      }
      return transact((next, journey) => {
        normalizeScheduler(next);
        const ops = normalizeEnabled(enabled);
        if (journey.active || journey.obligation || journey.reservation ||
            journey.presentation) {
          return next.nextOrdinaryOperation || ops[0];
        }
        if (next.nextOrdinaryOperation && ops.includes(next.nextOrdinaryOperation)) {
          return next.nextOrdinaryOperation;
        }
        next.nextOrdinaryOperation = ops.includes(entryOperation) ? entryOperation : ops[0];
        return next.nextOrdinaryOperation;
      });
    }

    function nextOrdinaryOperation() {
      refresh();
      return state.nextOrdinaryOperation || null;
    }

    function offerPattern() {
      /* invitationOptions may retarget the next operation (its own
       * transact); evaluate it before opening this transact so the
       * retarget is not overwritten by a stale copy. */
      var options = invitationOptions();
      return transact(next => {
        ledger.ensureInvitation(next.pattern, options);
        return true;
      });
    }

    /* Telemetry wrappers: emit only after the underlying transaction
     * commits. Resume is not a new start and emits at most once per
     * exercise per document; a rejected/duplicate transition returns
     * null from the transaction and emits nothing; pattern completion
     * emits only when a bonus was newly committed. */
    let emittedResumeId = null;
    function startWithTelemetry(request) {
      const before = state.journey && state.journey.active
        ? copy(state.journey.active) : null;
      const result = start(request);
      if (result) {
        if (before && before.id === result.id) {
          if (emittedResumeId !== result.id) {
            emittedResumeId = result.id;
            emitTelemetry(result.operation, 'resumed');
          }
        } else {
          if (before) emitTelemetry(before.operation, 'replaced');
          emitTelemetry(result.operation, 'started');
        }
      }
      return result;
    }
    function assistWithTelemetry(id) {
      const result = assist(id);
      if (result) emitTelemetry(result.operation, 'assisted');
      return result;
    }
    function completeWithTelemetry(id, outcome) {
      const result = complete(id, outcome);
      if (result) {
        emitTelemetry(result.operation, 'completed');
        if (result.completion) emitTelemetry(result.operation, 'pattern');
      }
      return result;
    }
    function repairWithTelemetry(eventId, operation, allowInvitationCompletion) {
      const result = repair(eventId, operation, allowInvitationCompletion);
      if (result && result.completion) emitTelemetry(operation, 'pattern');
      return result;
    }

    /* Pattern Play mutation: the one transaction boundary for
     * icon-pattern edits (place / undo / redo / clear-redo).
     * Pattern editing is free by rule — it is allowed whenever
     * the UI offers it and it never touches the ledger, the
     * journey, or any counter. The mutator receives the live
     * (copied) pattern-play state and its return value is the
     * transaction result. */
    function patternPlayUpdate(mutator) {
      if (!patternPlay || typeof mutator !== 'function') return null;
      return transact(next => {
        if (!next.patternPlay) next.patternPlay = patternPlay.createState();
        const result = mutator(next.patternPlay);
        return result === undefined ? true : result;
      });
    }

    /* A counted win earned outside the arithmetic journey
     * (Word Solve hosts this same session): it records in the
     * shared victory ledger exactly once, as a direct
     * collection — eligible: false, so it never enters the
     * eligible stamp sequence, earns no stamp-pattern
     * completion and plans no cadence, obligation or journey
     * state. Returns the collected totals before/after plus
     * the recorded event id; null without the ledger. */
    function recordSharedWin(stamp) {
      if (!ledger) return null;
      return transact((next) => {
        const before = collected(ledger, next.pattern);
        const result = ledger.recordWin(next.pattern, {
          stamp: typeof stamp === 'string' && stamp ? stamp : 'star',
          eligible: false,
        }, patternOptions());
        const after = collected(ledger, next.pattern);
        return { before, after,
          eventId: result && result.event ? result.event.id : null };
      });
    }

    /* Pattern Play completion award: when a landing completes
     * the icon pattern (detected by Pattern Play at win
     * presentation, after this exercise's win was counted at
     * complete()), the victory ledger gains the pattern bonus —
     * the pattern emblem, counted and kept exactly like a
     * stamp-pattern completion's bonus. One ledger event in
     * its own transaction; Pattern Play's state and the
     * journey are untouched. */
    function awardPatternBonus() {
      return transact(next => {
        const bonus = ledger.awardPatternBonus(next.pattern);
        return { bonusId: bonus.id,
          total: ledger.totals(next.pattern).total };
      });
    }

    normalizeScheduler(state);
    if (patternOptions().alphabet) ledger.reconcile(state.pattern, patternOptions());
    if (!OPERATIONS.includes(state.powerDueOperation)) {
      state.powerDueOperation = null;
    }
    /* Reload/entry: a legacy unplanned obligation is planned (or
     * deferred) now, and a deferred due lesson is rechecked
     * against current settings when nothing else is outstanding —
     * widening the range revives it, narrowing never touches
     * committed work. */
    const entryJourney = state.journey;
    if (entryJourney.obligation && entryJourney.obligation.kind === 'power' &&
        !entryJourney.obligation.problem) {
      if (preparePower(state, entryJourney,
          state.lastCompleted || { a: 0, b: 0 })) {
        const enabled = enabledOperations();
        const op = entryJourney.obligation.operation;
        if (!OPERATIONS.includes(entryJourney.reservationOperation)) {
          entryJourney.reservationOperation = enabled.length > 1 &&
            enabled.includes(op) ? otherOperation(op) : op;
        }
      }
    } else if (!entryJourney.active && !entryJourney.obligation &&
        !entryJourney.reservation && !entryJourney.presentation &&
        powerDue(state) &&
        (state.powerDueOperation || state.pending)) {
      const op = state.powerDueOperation ||
        (validProblem(state.lastCompleted) ? state.lastCompleted.operation
          : options.operation);
      if (OPERATIONS.includes(op)) {
        entryJourney.obligation = { kind: 'power', operation: op, problem: null,
          level: state.lastCompleted && state.lastCompleted.level,
          range: (state.lastCompleted && state.lastCompleted.range) || null };
        if (preparePower(state, entryJourney,
            state.lastCompleted || { a: 0, b: 0 })) {
          const enabled = enabledOperations();
          entryJourney.reservationOperation = enabled.length > 1 &&
            enabled.includes(op) ? otherOperation(op) : op;
        }
      }
    }
    commit(state);
    return Object.freeze({ snapshot: () => copy(state), journey: () => copy(state.journey), required: () => copy(required() || null),
      start: startWithTelemetry, reserve, changeMode,
      assist: assistWithTelemetry, complete: completeWithTelemetry,
      repair: repairWithTelemetry, settle, offerPattern, patternPlayUpdate,
      awardPatternBonus, recordSharedWin, requestGuided,
      retargetNextOperation, retargetReservationOperation, ensureNextOperation, nextOrdinaryOperation });
  }

  // An inverse can finish on the opposite operation's page. Replays and
  // pattern repairs must describe the receipt, even after a reload.
  function completedMath(receipt, legacyOperation) {
    if (!receipt || typeof receipt.a !== 'number' || typeof receipt.b !== 'number') return null;
    const { a, b } = receipt;
    const op = receipt.operation || legacyOperation;
    if (!OPERATIONS.includes(op)) return null;
    return op === 'addition' ? { a, b, op: '+', answer: a + b }
      : { a, b, op: '−', answer: a - b };
  }

  const api = { create, completedMath, freshSession, cadenceWin, chooseNextOperation };
  root.QuestProgression = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
