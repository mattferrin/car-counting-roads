/* The victory session is the transaction boundary for both quests. */
(function (root) {
  'use strict';

  function copy(value) { return JSON.parse(JSON.stringify(value)); }

  function newJourney(obligation = null) {
    return { sessionId: (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)), nextId: 1,
      active: null, obligation, reservation: null, presentation: null };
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
   * lesson and its required transfer are how you proceed. */
  function cadenceConfig(gentle) {
    return gentle
      ? { firstDue: 4, intervalBase: 10, intervalSpread: 2, maxPower: 2 }
      : { firstDue: 2, intervalBase: 6, intervalSpread: 1, maxPower: 2 };
  }
  function freshSession(gentle) {
    var config = cadenceConfig(gentle);
    return { wins: 0, powerCount: 0, dueIn: config.firstDue,
      interval: config.intervalBase, pending: false, sincePower: 99,
      collection: [] };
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
    const fresh = () => freshSession(options.gentle);
    let state = Object.assign(fresh(), copy(options.initial || {}));
    state.pattern = ledger.normalizeState(state.pattern, state.collection);
    if (state.pattern.candidate) state.pattern.invitation = null;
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
          mode: legacyChoice.mode, level: options.legacyProblem.level, choice: legacyChoice, assisted: false };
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
      if (latest && latest.journey) state = latest;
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

    function preparePower(next, journey, previous) {
      if (!journey.obligation || journey.obligation.kind !== 'power' ||
          journey.obligation.problem) return;
      const operation = journey.obligation.operation;
      const problem = planPower(operation, previous);
      journey.obligation.problem = Object.assign({ operation }, problem);
    }

    function validChoice(choice) {
      return validProblem(choice) && !!patternOptions().alphabet &&
        ['star', 'regroup', 'chest'].includes(choice.stamp) &&
        ((choice.mode === 'super' && choice.stamp === 'chest' && options.mentalAnswer !== false) ||
          (choice.mode === 'normal' && choice.stamp !== 'chest')) &&
        choice.stamp === stampFor(choice, choice.mode === 'super' ? 'super' : 'ordinary');
    }

    function start(request) {
      return transact((next, journey) => {
        if (!validProblem(request) || journey.presentation ||
            (options.mentalAnswer === false && (request.mode === 'super' ||
              (request.choice && request.choice.mode === 'super')))) return null;
        const { active, obligation, reservation } = journey;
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
        journey.active = { id, kind: request.kind, operation: request.operation,
          a: request.a, b: request.b, level: request.level, choice,
          mode: choice ? choice.mode : (request.mode || 'normal'), assisted: false };
        ledger.setPendingChoice(next.pattern, choice);
        return journey.active;
      });
    }

    function reserve(choice) {
      return transact((next, journey) => {
        if (!validChoice(choice) || journey.active || journey.presentation ||
            journey.reservation || !journey.obligation ||
            journey.obligation.kind !== 'power' ||
            journey.obligation.operation !== choice.operation) return null;
        journey.reservation = copy(choice);
        return journey.reservation;
      });
    }

    function changeMode(id, mode) {
      return transact((next, journey) => {
        const active = journey.active;
        if (!active || active.id !== id || active.choice || active.kind !== 'ordinary' ||
            active.assisted || !['normal', 'super'].includes(mode) || (mode === 'super' && options.mentalAnswer === false)) return null;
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
        const eligible = !!exercise.choice && !exercise.assisted &&
          !!patternOptions().alphabet && ledger.pendingMatches(next.pattern, operation, a, b, stamp);
        const result = ledger.recordWin(next.pattern, { stamp, eligible }, patternOptions());
        if (kind === 'power') {
          const problem = planTransfer(exercise);
          if (!validProblem(Object.assign({ operation }, problem))) throw new Error('Missing required transfer');
          journey.obligation = { kind: 'transfer', operation,
            problem: Object.assign({ operation }, problem), level: exercise.level };
        } else if (kind === 'transfer') {
          journey.obligation = null;
        } else if (exercise.kind === 'reserved') {
          journey.reservation = null;
        }
        cadenceWin(next, kind, options.gentle, Math.random, options.forcePower);
        if (next.pending && !journey.obligation) {
          journey.obligation = { kind: 'power', operation, problem: null, level: exercise.level };
          preparePower(next, journey, exercise);
        }
        next.lastWinKind = kind;
        next.lastCompleted = { id, operation, a, b, stamp, eventId: result.event.id,
          level: exercise.level, mode: exercise.mode };
        const totals = ledger.totals(next.pattern);
        const after = collected(ledger, next.pattern);
        const win = { id: journey.sessionId + ':' + result.event.id, exerciseId: id, stamp, kind, a, b,
          operation, level: exercise.level, ...totals, eligible, eventId: result.event.id,
          completion: result.completion, bankedIds: result.bankedIds,
          before, after, pending: next.pending,
          bundled: totals.collected > 0 && totals.collected % 10 === 0,
          achievement: { stamp, eligible, kind,
            completion: completionSubject(result.completion),
            invitationRetired: !!result.invitationRetired,
            before: achievementBefore, after: patternContext(next.pattern) } };
        journey.active = null;
        journey.presentation = { id: win.id, operation, type: 'arithmetic',
          celebration: win.completion ? 'pattern' : 'character', win };
        return win;
      });
    }

    function patternContext(pattern) {
      return { candidate: ledger.candidateInfo(pattern), invitation: ledger.invitationInfo(pattern) };
    }

    function completionSubject(completion) {
      return completion ? { core: completion.core.slice(), kind: completion.kind } : null;
    }

    function repair(eventId, operation, allowInvitationCompletion) {
      return transact((next, journey) => {
        if (journey.presentation || journey.active || journey.obligation || journey.reservation) return null;
        const before = collected(ledger, next.pattern);
        const erased = next.pattern.events.find(event => event.id === eventId);
        const result = ledger.erase(next.pattern, eventId,
          { ...patternOptions(), allowInvitationCompletion });
        if (result.completion) {
          const bonus = result.completion.bonusId;
          if (!bonus) throw new Error('Pattern completion has no bonus');
          journey.presentation = { id: journey.sessionId + ':' + bonus, operation, type: 'repair',
            celebration: 'pattern', achievement: { completion: completionSubject(result.completion) },
            replay: { repair: true, stamp: erased.stamp, completion: result.completion,
              before, after: collected(ledger, next.pattern) } };
        }
        return result;
      });
    }

    function settle(id, status) {
      return transact((next, journey) => {
        if (!journey.presentation || journey.presentation.id !== id ||
            !['presented', 'fallback'].includes(status)) return false;
        journey.presentation = null;
        return true;
      });
    }

    function offerPattern() {
      return transact(next => {
        ledger.ensureInvitation(next.pattern, patternOptions());
        return true;
      });
    }

    if (patternOptions().alphabet) ledger.reconcile(state.pattern, patternOptions());
    preparePower(state, state.journey, state.lastCompleted || { a: 0, b: 0 });
    commit(state);
    return Object.freeze({ snapshot: () => copy(state), journey: () => copy(state.journey), required: () => copy(required() || null),
      start, reserve, changeMode, assist, complete, repair, settle, offerPattern });
  }

  const api = { create, freshSession, cadenceWin };
  root.QuestProgression = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
