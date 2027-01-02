/* Shared questions and board cues. The quests still execute each move. */
(function (root) {
  'use strict';

  /* One crossing, any ten: the base's ones digit plus the operand
   * passes the next ten (addition) or the operand takes the base
   * below its round ten (subtraction). The anchor is that ten —
   * 10 for 7 + 5 and 12 − 5, 30 for 27 + 8, 40 for 43 − 7 — so
   * the two-question structure is identical at every tens digit. */
  function plan(operation, a, b) {
    var add = operation === 'addition';
    var base = add ? Math.max(a, b) : a;
    var operand = add ? Math.min(a, b) : b;
    if (!Number.isInteger(base) || !Number.isInteger(operand) ||
        operand < 2 || operand >= 10 || base < 2 || base % 10 === 0 ||
        (!add && base <= 10)) return null;
    var ones = base % 10;
    var distance = add ? 10 - ones : ones;
    if (operand <= distance) return null;
    var anchor = add ? base + distance : base - distance;
    return { base: base, operand: operand, distance: distance, anchor: anchor,
      remainder: operand - distance, answer: add ? base + operand : base - operand };
  }

  /* URLs never override parent configuration or rewards. */

  /* Ordinary play delegates to quest-range.js: exact enumeration
   * of the configured inclusive range, positive operands,
   * subtraction first >= second, answer never above the maximum,
   * preferred regrouping mix renormalized over attainable
   * categories, and a legal fallback when no preferred category
   * exists. No fixed bands, no rejection sampling, no fabricated
   * problems. */
  function ordinaryProblem(operation, range, options) {
    if (!root.QuestRange) return null;
    return root.QuestRange.ordinaryProblem(operation, range, options || {});
  }

  /* Power numbers respect the parent's configured range exactly,
   * by construction: crossingProblems enumerates FROM the one
   * legal-problem set in quest-range.js (operands in the
   * inclusive range, answer never above the maximum — the
   * minimum bounds the starting numbers only, never the answer),
   * so the lesson AND its follow-up practice inherit the range
   * contract instead of re-stating it, and both demonstrate the
   * crossing concept plan() defines. Feasibility is enumerated,
   * never inferred from range thresholds: a lesson is offered only
   * when at least two distinct crossing problems exist for the
   * operation (addition deduped commutatively), so a distinct
   * follow-up is guaranteed before the lesson starts. Ranges that
   * cannot form two — narrow, equal-bound, or with a lower bound
   * above the single-digit operand the lesson splits — defer.
   * Within the feasible pool the tier shape is preserved: about
   * 60% cross the first ten when both tiers are attainable (the
   * share renormalizes over the tiers that exist), and the gentle
   * profile stays on the first ten. Within a tier the draw is by
   * ANSWER first — every distinct answer the tier can teach is
   * equally likely, then a problem making that answer is drawn
   * uniformly — so no answer (11 and 12 used to take ~32% of
   * lessons between them under the old small-operand weighting)
   * dominates, and a new lesson never repeats the previous
   * lesson's answer when a different answer with a viable
   * follow-up exists. */
  function normalizePowerRange(range) {
    if (root.QuestRange) return root.QuestRange.normalizeRange(range);
    var source = range && typeof range === 'object' ? range : {};
    function clamp(value, fallback) {
      var n = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(n)) n = fallback;
      return Math.max(0, Math.min(100, Math.round(n)));
    }
    var lower = clamp(source.lower, 0);
    var upper = clamp(source.upper, 20);
    if (lower > upper) lower = upper;
    return { lower: lower, upper: upper };
  }
  function crossingProblems(operation, range, options) {
    var gentle = !!(options && options.gentle);
    var seen = {};
    var out = [];
    if (!root.QuestRange) return out;
    /* The lesson pool is exactly the crossing subset of the ONE
     * legal-problem enumeration in quest-range.js: Power never
     * re-implements range bounds (its own bounds loop is how the
     * answer rule was once missed here), so a spec's answer —
     * plan()'s base ± operand, the same resultOf — is <= upper
     * by construction. The split parts (distance, remainder,
     * anchor) carry no bounds of their own: they are parts of an
     * in-range operand and its in-range answer. */
    root.QuestRange.legalProblems(operation, range).forEach(function (p) {
      var spec = plan(operation, p.a, p.b);
      if (!spec) return;
      if (gentle && spec.anchor !== 10) return;
      var key = spec.base + ',' + spec.operand;
      if (seen[key]) return;
      seen[key] = true;
      out.push(spec);
    });
    return out;
  }
  function sameSpec(x, y) {
    return !!x && !!y && x.base === y.base && x.operand === y.operand;
  }
  function previousSpec(operation, previous) {
    if (!previous || (previous.operation && previous.operation !== operation)) return null;
    return plan(operation, previous.a, previous.b);
  }
  function presentProblem(operation, spec, rand) {
    var r = rand || Math.random;
    return operation === 'addition' && r() < 0.5
      ? { a: spec.operand, b: spec.base } : { a: spec.base, b: spec.operand };
  }
  /* The follow-up practice: the SAME need (distance to the ten) as
   * the lesson, but a different remainder and, where possible, a
   * different decade — 27 + 8 (need 3, left 5) is followed by e.g.
   * 37 + 6 (need 3, left 3) — so the child reuses the move, not
   * the memorised answer. Relaxation order: different decade
   * first, then any different remainder, then any same-need
   * problem, then the nearest need. The follow-up is always a
   * distinct crossing problem, never the lesson or its commutative
   * swap; avoiding the just-won previous problem is preferred
   * within each tier. Null when the pool holds no distinct
   * follow-up. */
  function chooseFollowUp(operation, spec, pool, rand, previous) {
    var r = rand || Math.random;
    var candidates = pool.filter(function (c) { return !sameSpec(c, spec); });
    if (!candidates.length) return null;
    var tiers = [
      candidates.filter(function (c) {
        return c.distance === spec.distance && c.remainder !== spec.remainder &&
          c.anchor !== spec.anchor;
      }),
      candidates.filter(function (c) {
        return c.distance === spec.distance && c.remainder !== spec.remainder;
      }),
      candidates.filter(function (c) { return c.distance === spec.distance; })
    ];
    var tier = null;
    for (var i = 0; i < tiers.length; i++) {
      if (tiers[i].length) { tier = tiers[i]; break; }
    }
    if (!tier) {
      var nearest = Math.min.apply(null, candidates.map(function (c) {
        return Math.abs(c.distance - spec.distance);
      }));
      tier = candidates.filter(function (c) {
        return Math.abs(c.distance - spec.distance) === nearest;
      });
      var diffRemainder = tier.filter(function (c) {
        return c.remainder !== spec.remainder;
      });
      if (diffRemainder.length) tier = diffRemainder;
    }
    if (previous) {
      var fresh = tier.filter(function (c) { return !sameSpec(c, previous); });
      if (fresh.length) tier = fresh;
    }
    return tier[Math.min(tier.length - 1, Math.floor(r() * tier.length))];
  }
  /* One committed lesson + follow-up pair, or null when the range
   * cannot support both. The pair is planned together at offer
   * time so a later settings change or reload cannot strand the
   * follow-up. */
  function powerPair(operation, previous, range, options) {
    options = options || {};
    if (!root.QuestRange) return null;
    var r = options.rand || Math.random;
    var pool = crossingProblems(operation, range, options);
    if (pool.length < 2) return null;
    var prev = previousSpec(operation, previous);
    var lessons = pool;
    if (prev) {
      var withoutPrevious = pool.filter(function (c) { return !sameSpec(c, prev); });
      if (withoutPrevious.length) lessons = withoutPrevious;
    }
    /* Draw one lesson + follow-up pair from a candidate pool:
     * the tier split is unchanged (~60% first ten when both tiers
     * exist), but within the tier the ANSWER is drawn uniformly
     * among the distinct answers present, then the problem is
     * drawn uniformly among that answer's problems — no operand
     * weighting, so no answer dominates the lesson. */
    function drawPair(candidates0) {
      var firstTen = candidates0.filter(function (c) { return c.anchor === 10; });
      var laterTen = candidates0.filter(function (c) { return c.anchor !== 10; });
      var candidates = !laterTen.length ? firstTen
        : !firstTen.length ? laterTen
        : r() < 0.6 ? firstTen : laterTen;
      if (!candidates.length) return null;
      /* The answer-first draw itself is the shared primitive in
       * quest-range.js (drawByKey): one source for every exercise
       * type's uniform-by-key draw. */
      var lesson = root.QuestRange.drawByKey(candidates,
        function (c) { return c.answer; }, r);
      var followUp = chooseFollowUp(operation, lesson, pool, r, prev);
      if (!followUp) return null;
      return { problem: presentProblem(operation, lesson, r),
        transfer: presentProblem(operation, followUp, r),
        range: normalizePowerRange(range) };
    }
    /* Anti-repeat at the answer level: 9+3, 8+4, 7+5 and 6+6 are
     * different problems but the same lesson to the child — all
     * answer 12. When the previous problem's answer can be
     * excluded without emptying the pool or stranding the
     * follow-up, draw from the answer-filtered pool; otherwise
     * fall back to the unfiltered pool, so a lesson the old draw
     * would have offered is never deferred by this rule. */
    if (prev) {
      var differentAnswer = lessons.filter(function (c) {
        return c.answer !== prev.answer;
      });
      if (differentAnswer.length) {
        var pair = drawPair(differentAnswer);
        if (pair) return pair;
      }
    }
    return drawPair(lessons);
  }
  function freshProblem(operation, previous, range, options) {
    var pair = powerPair(operation, previous, range, options);
    return pair ? pair.problem : null;
  }
  /* Follow-up for an already-committed lesson. In-range first;
   * options.legacy enumerates without the range, only so a lesson
   * committed under earlier settings (or an older session) always
   * has its required practice and never deadlocks. DECLARED
   * EXCEPTION to the range contract: the legacy pool spans the
   * full 0-100 range and serves ONLY lessons already committed
   * under earlier settings; a newly offered lesson never draws
   * from it. */
  function transferProblem(operation, spec, range, options) {
    options = options || {};
    if (!spec) return null;
    var pool = options.legacy
      ? crossingProblems(operation, { lower: 0, upper: 100 }, options)
      : crossingProblems(operation, range, options);
    var picked = chooseFollowUp(operation, spec, pool, options.rand,
      previousSpec(operation, options.previous));
    return picked ? presentProblem(operation, picked, options.rand) : null;
  }

  /* Victory-token stamps. One token per completed problem, same
   * size for every kind; only the stamp differs. Priority: the
   * treasure chest and the Power/transfer bolts name how the win
   * happened, then hundred-crossing, then regrouping, then plain. */
  function stampFor(operation, a, b, kind) {
    if (kind === 'super') return 'chest';
    if (kind === 'power') return 'power';
    if (kind === 'transfer') return 'transfer';
    if (kind === 'converted') return 'regroup';
    var crossesHundred = operation === 'addition'
      ? Math.floor(Math.max(a, b) / 100) < Math.floor((a + b) / 100)
      : a >= 100 && a - b < 100;
    if (crossesHundred) return 'hundred';
    if (hasOnesRegrouping(operation, a, b)) return 'regroup';
    return 'star';
  }

  /* Pattern Victories choice planning. The banner offers explicitly
   * planned categories — star (plain, no regrouping) and regroup
   * (crossing a ten) — each pre-drawn exactly as chosen. Chest is
   * an ordinary-distribution problem played independently; it is
   * not a genuine arithmetic category and never substitutes for a
   * missing star/regroup category. When fewer than two genuine
   * categories are attainable for the planned operation, pattern
   * invitations suspend for that opportunity and existing pattern
   * state/credit is preserved. */
  var PATTERN_ALPHABET = ['star', 'regroup'];
  function patternCategories(operation, range, gentle) {
    if (!root.QuestRange) return [];
    return root.QuestRange.patternCategories(operation, range, { gentle: !!gentle });
  }
  function planCategoryProblem(operation, range, stamp, options) {
    if (!root.QuestRange) return null;
    return root.QuestRange.planCategoryProblem(operation, range, stamp, options || {});
  }

  /* Collection denominations: rows of ten bundle into a ten-bar,
   * ten bars into a hundred bundle. The parts always sum to the
   * total — that is the counting integrity the shelf teaches. */
  function denominations(total) {
    total = Math.max(0, Math.floor(total) || 0);
    return { hundreds: Math.floor(total / 100),
      tens: Math.floor((total % 100) / 10), ones: total % 10, total: total };
  }

  function hasOnesRegrouping(operation, a, b) {
    return operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10;
  }

  function create(row, operation, hooks, storageKey) {
    var doc = row.ownerDocument;
    var panel = doc.createElement('section');
    panel.className = 'power-ten';
    panel.hidden = true;
    var add = operation === 'addition';
    var sign = add ? '+' : '\u2212';
    panel.innerHTML = '<div class="power-ten-title"></div>' +
      '<p class="power-ten-caption" aria-hidden="true"></p>' +
      '<div class="power-ten-lesson">' +
        '<div class="power-ten-split" role="group" aria-label="The operand split into two parts">' +
          '<span class="power-ten-operand"></span><span class="power-ten-branches" aria-hidden="true"></span>' +
          '<span class="power-ten-parts"><span data-part="0"></span><span class="power-ten-plus">+</span><span data-part="1"></span></span>' +
        '</div>' +
        '<div class="power-ten-equations">' +
          '<div class="power-ten-bridge"><span class="power-ten-base"></span> ' + sign + ' <span data-part="0"></span> = <strong class="power-ten-anchor">10</strong></div>' +
          '<div class="power-ten-remainder"><strong class="power-ten-anchor-2">10</strong> ' + sign + ' <span data-part="1"></span> = <span class="power-ten-result">\u2026</span></div>' +
        '</div>' +
      '</div><div class="power-ten-choices" role="group"></div><span class="power-ten-status" role="status"></span>';
    var rail = doc.querySelector('.quantity-equation-row');
    (rail || row).after(panel);

    /* Choreography overlay: actual connecting lines and group
     * outlines, drawn in DOCUMENT coordinates above the board.
     * The overlay is absolutely positioned at the document origin,
     * so scrolling carries lines and boxes with the cars/tiles
     * they annotate — no scroll handler, no lag, no misalignment
     * in either direction. Pointer-events none; recomputed only
     * on resize (layout change), never on scroll. */
    var overlay = doc.createElement('div');
    overlay.className = 'power-ten-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = '<svg class="power-ten-lines" aria-hidden="true"></svg>';
    doc.body.appendChild(overlay);
    var svg = overlay.querySelector('svg');

    /* ---- session state: cadence + victory collection ----
     * One session = one browser tab session (sessionStorage): it
     * survives reloads and switching between the addition and
     * subtraction quests in the same tab, is shared across both
     * quests per profile, and starts at zero in a new tab/browser
     * session. The quests pass hooks.sessionKey (environment +
     * profile); the storageKey argument still scopes the older
     * per-quest observations.
     *
     * One exception, deliberate: while a journey has work in
     * progress (an active exercise, an unsettled win presentation,
     * or a Power/transfer obligation or reservation still owed),
     * persist() also mirrors the session into localStorage. iOS
     * discards backgrounded tabs/apps wholesale — sessionStorage
     * and all — so a game left open and returned to came back as
     * a brand-new arrival and bounced to the landing gate, the
     * unfinished exercise gone with it. The mirror lets a return
     * after that discard (or any relaunch) restore the unfinished
     * exercise exactly; the owner accepted that a deliberate
     * close/reopen therefore also restores it, since the platform
     * offers no signal that tells the two apart. The mirror is
     * removed the moment the journey settles idle, so a finished
     * session never resurrects: wins and the collection still
     * start at zero in a genuinely new session, exactly as
     * before. */
    var gentle = !!hooks.gentle;
    var sessionKey = hooks.sessionKey || (storageKey + ':session');
    var PV = root.PatternVictories;
    var durableKey = 'mathachoo:durable:' + sessionKey;
    function journeyInProgress(session) {
      var journey = session && session.journey;
      return !!(journey && (journey.active || journey.presentation ||
        journey.obligation || journey.reservation));
    }
    function validSession(stored) {
      return !!(stored && Array.isArray(stored.collection) &&
        Number.isInteger(stored.wins));
    }
    function loadSession() {
      try {
        var stored = JSON.parse(root.sessionStorage.getItem(sessionKey));
        if (validSession(stored)) return stored;
      } catch (e) {}
      /* The tab session is gone (discarded while backgrounded, a
       * relaunch, a new tab) but an unfinished journey was
       * mirrored durably: restore it and rehydrate the session,
       * so play continues from the exercise as left. A mirror
       * whose journey is no longer in progress, or that fails the
       * session shape check, is discarded whole. */
      try {
        var durable = JSON.parse(root.localStorage.getItem(durableKey));
        if (validSession(durable) && journeyInProgress(durable)) {
          try { root.sessionStorage.setItem(sessionKey, JSON.stringify(durable)); }
          catch (e) {}
          return durable;
        }
      } catch (e) {}
      return null;
    }
    var initial = loadSession() || root.QuestProgression.freshSession(gentle);
    function currentRange() {
      var range = hooks.range ? hooks.range() : null;
      return root.QuestRange ? root.QuestRange.normalizeRange(range)
        : { lower: 0, upper: 20 };
    }
    function mentalAnswerEnabled() {
      return typeof hooks.mentalAnswer === 'function'
        ? hooks.mentalAnswer() !== false : hooks.mentalAnswer !== false;
    }
    function guidedEnabled() {
      return typeof hooks.guidedEnabled === 'function'
        ? hooks.guidedEnabled() !== false : hooks.guidedEnabled !== false;
    }
    /* The pattern system exists for every non-gentle profile so an
     * earned sequence remains visible/paused and committed credit
     * is preserved. Whether an invitation/fork may be offered is a
     * separate per-operation feasibility question. */
    function patternEnabled() {
      return !!PV && !gentle && !!(hooks.engine || hooks.engines);
    }
    function patternOfferable(nextOp) {
      return patternEnabled() && guidedEnabled() &&
        patternCategories(nextOp, currentRange(), gentle).length >= 2;
    }
    function nextPatternOperation() {
      var journey = session && session.journey;
      var ops = enabledOps();
      if (journey && journey.obligation && journey.obligation.kind === 'power' &&
          !journey.active && !journey.reservation && !journey.presentation) {
        if (progression && progression.retargetReservationOperation) {
          progression.retargetReservationOperation(ops);
          updateSession();
          journey = session.journey;
        }
        var planned = journey.reservationOperation || journey.obligation.operation;
        return ops.indexOf(planned) !== -1 ? planned : ops[0];
      }
      if (progression && progression.retargetNextOperation) {
        progression.retargetNextOperation(ops);
        updateSession();
      }
      if (session && ops.indexOf(session.nextOrdinaryOperation) !== -1) {
        return session.nextOrdinaryOperation;
      }
      return ops.indexOf(operation) !== -1 ? operation : ops[0];
    }
    /* Mixed Quest: both engines ride on both pages (hooks.engines),
     * so the next ordinary/reserved problem can be planned in the
     * other operation exactly as drawn. hooks.engine stays the page
     * operation's engine for older callers. */
    function enabledOps() {
      var ops = hooks.enabledOperations ? hooks.enabledOperations() : null;
      var list = ['addition', 'cancellation'].filter(function (op) {
        return !ops || ops.indexOf(op) !== -1;
      });
      return list;
    }
    function engineFor(op) {
      return (hooks.engines && hooks.engines[op]) ||
        (op === operation ? hooks.engine : null);
    }
    function operationBadge(op) {
      var badge = doc.createElement('span');
      badge.className = 'operation-badge operation-badge-' + op;
      badge.dataset.operation = op;
      badge.setAttribute('aria-hidden', 'true');
      /* SVG bars, not a text glyph: font metrics sit +/\u2212 low in
       * the circle; drawn bars centre exactly at every size. */
      badge.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path d="' + (op === 'addition' ? 'M12 5v14M5 12h14' : 'M5 12h14') +
        '" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>';
      return badge;
    }
    function operationWords(op) {
      return op === 'addition' ? 'adding' : 'taking away';
    }
    function patternOptions() {
      /* Pattern Rework (2026-12-25): the victory ledger no longer
       * builds patterns from exercise stamps, so it is never
       * offered an alphabet — every win records as a direct
       * collection (exactly once), and the icon pattern lives in
       * pattern-play state instead. */
      return { alphabet: null, rand: Math.random };
    }
    function invitationOptions() {
      return { alphabet: null, rand: Math.random };
    }
    var storageAvailable = true;
    function persist(next) {
      try { root.sessionStorage.setItem(sessionKey, JSON.stringify(next)); }
      catch (e) { storageAvailable = false; }
      /* Durable mirror (see loadSession): keep a localStorage copy
       * only while the journey has work in progress; remove it as
       * soon as the journey settles idle, so a completed exercise
       * — and a finished session — never resurrects. A mirror
       * failure never marks the session storage unavailable: the
       * session copy stays authoritative. */
      try {
        if (journeyInProgress(next)) {
          root.localStorage.setItem(durableKey, JSON.stringify(next));
        } else {
          root.localStorage.removeItem(durableKey);
        }
      } catch (e) {}
    }
    var progression = root.QuestProgression.create({
      ledger: PV, initial: initial, operation: operation, mentalAnswer: mentalAnswerEnabled,
      legacyProblem: hooks.legacyProblem && Object.assign({ operation: operation, range: currentRange() }, hooks.legacyProblem),
      gentle: gentle, forcePower: root.InverseQuest && root.InverseQuest.preview ? false : null,
      inverseRange: function () {
        return root.InverseQuest && !root.InverseQuest.preview && guidedEnabled() &&
          enabledOps().length === 2 && root.InverseQuest.inRange(currentRange()) && currentRange();
      },
      /* The pair itself is drawn by the shared selection module
       * (quest-range.js inversePair, reached through InverseQuest):
       * uniform over the ones parts whose ten, ones part and total
       * all lie in the configured range, never repeating the
       * previous pair's ones part when an alternative exists, and
       * null — defer this slot, consume nothing — when the range
       * fits no pair at all. */
      planInverse: function (range, previousOnes, rand) {
        return root.InverseQuest && root.InverseQuest.choosePair
          ? root.InverseQuest.choosePair(range, previousOnes, rand) : null;
      },
      enabledOperations: function () { return enabledOps(); },
      rand: hooks.rand,
      load: function () { return storageAvailable ? loadSession() : progression.snapshot(); },
      get storageAvailable() { return storageAvailable; },
      save: persist, patternOptions: patternOptions, invitationOptions: invitationOptions,
      patternPlay: root.PatternPlay || null,
      stampFor: function (problem, kind) {
        if (problem.inverse) return problem.inverse === 1 ? 'outward' : 'inverse';
        return gentle ? 'shell' : stampFor(problem.operation, problem.a, problem.b, kind);
      },
      /* A new lesson is planned as a committed pair inside the
       * configured range, or not at all: null defers the due
       * lesson without consuming credit. The gentle profile stays
       * on the first ten; every other decade the range can form
       * is enumerated. */
      planPower: function (op, previous) {
        var override = hooks.forcedPower && op === operation && hooks.forcedPower();
        if (override) {
          var overrideSpec = plan(op, override.a, override.b);
          return { problem: override, range: currentRange(),
            transfer: overrideSpec && (transferProblem(op, overrideSpec,
              currentRange(), { gentle: gentle }) ||
              transferProblem(op, overrideSpec, null,
                { gentle: gentle, legacy: true })) };
        }
        return powerPair(op, previous, currentRange(), { gentle: gentle });
      },
      /* Practice for a committed lesson: in the current range when
       * a distinct crossing problem exists there, otherwise the
       * legacy unrestricted choice, so a settings change after
       * commitment can never strand the required follow-up. */
      planTransfer: function (problem) {
        var spec = plan(problem.operation, problem.a, problem.b);
        if (!spec) return null;
        return transferProblem(problem.operation, spec, currentRange(),
            { gentle: gentle }) ||
          transferProblem(problem.operation, spec, null,
            { gentle: gentle, legacy: true });
      },
      /* The concept check for a stored follow-up: it must itself
       * cross a ten and be a different crossing problem from the
       * lesson (canonical base/operand, so an addition swap of the
       * lesson never qualifies). */
      validFollowUp: function (lesson, followUp) {
        if (!followUp) return false;
        var lessonSpec = plan(lesson.operation, lesson.a, lesson.b);
        var followSpec = plan(followUp.operation || lesson.operation,
          followUp.a, followUp.b);
        return !!followSpec && !(lessonSpec &&
          followSpec.base === lessonSpec.base &&
          followSpec.operand === lessonSpec.operand);
      }
    });
    var session = progression.snapshot();
    function updateSession() { session = progression.snapshot(); }
    function offerPattern() { progression.offerPattern(); updateSession(); }
    function obligation(kind) {
      var owed = session.journey.obligation;
      return owed && owed.kind === kind ? owed : null;
    }
    function awaitingPresentation() { return !!session.journey.presentation; }

    /* ---- banner furniture: victory shelf,
     * header count chip, identity badge. All injected here so both
     * quests share one implementation; the shelf lives inside the
     * celebration banner (hidden while solving), the chip is the
     * only trace during a problem. ---- */
    var banner = doc.querySelector('#celebrate-banner');
    var bannerHome = doc.querySelector('[data-quest-banner-home]');
    var bannerButton = doc.querySelector('#new-mystery');
    var shelf = doc.createElement('div');
    shelf.className = 'victory-shelf';
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Victory collection');
    /* Persistent live region announcing fusion results; shelf
     * re-renders would destroy a region inside it. */
    /* Shared pattern prompt: lives directly above the shelf
     * (below the celebration rewards), shown exactly while
     * actionable pattern choices are on offer — every entry path,
     * independent of celebration/cheer text. */
    var patternPrompt = doc.createElement('p');
    patternPrompt.className = 'pattern-prompt';
    patternPrompt.textContent = 'What comes next?';
    patternPrompt.hidden = true;
    var fusionLive = doc.createElement('span');
    fusionLive.className = 'fusion-live visually-hidden';
    fusionLive.setAttribute('aria-live', 'polite');
    fusionLive.setAttribute('role', 'status');
    /* Pattern context strip: while a problem is being solved the
     * shelf (same node, never a clone) lives here so the building
     * sequence and its future slots stay visible without implying
     * the choices are actionable yet. At completion/entry it
     * returns to the banner. */
    var patternStrip = doc.querySelector('#quest-pattern-strip');
    /* The crossing-a-ten (regroup stamp) next-problem choice. It
     * sits between New Mystery and the mode switch so the fork
     * arrows land left / centre / right on the three truthful
     * choices. Hidden whenever pattern choices are not on offer
     * (gentle, Easy, Power pending, transfer next). */
    var regroupButton = doc.createElement('button');
    regroupButton.type = 'button';
    regroupButton.id = 'regroup-mystery';
    regroupButton.className = 'new-mystery regroup-mystery';
    regroupButton.hidden = true;
    regroupButton.disabled = true;
    if (banner && bannerButton) {
      bannerButton.before(shelf);
      shelf.after(fusionLive);
      bannerButton.after(regroupButton);
    }
    /* The visit's Sing (Matt, approved 2026-12-31): the
     * shared song control seated in the visit row's right
     * cluster, immediately before the banner's Next. It
     * rides the visit-song facade — a press while quiet is
     * attemptVisitSong itself (a fresh claim, from the top,
     * on every surface), a press while singing is
     * stopVisitSong — and its face reads the surface's own
     * reports: the host's patternSongPlaying for "is it
     * really sounding" and patternSongMuted for the
     * muted face (the two-silences rule: absent only
     * under the parent's hard silence, patternSongHardMuted;
     * a muted press runs patternSongUnmute, the sound
     * icon's own unmute/recovery door). It stands
     * exactly while a pattern visit stands
     * (patternVisitActive — which already excludes a
     * standing celebration presentation, whose own Sing is
     * the celebration's), and it never pulses an
     * invitation: the pattern page is calm utility. Built
     * once here; the component's poll keeps the face true
     * as the visit comes and goes. */
    var visitSing = null;
    var visitQC = root.QuestCelebration;
    if (banner && bannerButton && visitQC && visitQC.buildSing) {
      visitSing = visitQC.buildSing(doc, {
        className: 'visit-sing',
        ariaLabel: 'Play the pattern song',
        song: {
          playing: function () {
            return !!(hooks.patternSongPlaying && hooks.patternSongPlaying());
          },
          start: function () { attemptVisitSong(); },
          stop: function () { stopVisitSong(); }
        },
        muted: function () {
          return !!(hooks.patternSongMuted && hooks.patternSongMuted());
        },
        hardMuted: function () {
          return !!(hooks.patternSongHardMuted &&
            hooks.patternSongHardMuted());
        },
        unmute: function () {
          if (hooks.patternSongUnmute) hooks.patternSongUnmute();
        },
        /* The start's speech preemption (Matt, 2027-01-01):
         * the host's relay of the page's one speech stopper
         * — a visit Sing start silences a sounding Hear
         * again replay before the song. Hosts with no
         * speech door (the arithmetic pages) pass no hook
         * and the start is as before. */
        stopSpeech: function () {
          if (hooks.patternSpeechStop) hooks.patternSpeechStop();
        },
        /* One post-win screen (2027-01-02): on the merged
         * screen the celebration seat serves both songs, so
         * the visit's own Sing stands down there — the host
         * says when its celebration seat covers the visit
         * (hooks.visitSingCovered). Hosts without a covering
         * seat keep the visit Sing exactly as before. */
        active: function () {
          return patternVisitActive() &&
            !(hooks.visitSingCovered && hooks.visitSingCovered());
        }
      });
      bannerButton.before(visitSing);
    }
    var superButton = doc.querySelector('#super-mystery');
    var normalButton = doc.querySelector('#normal-mystery');
    /* Pattern presentation state. plannedChoices maps stamp ->
     * pre-drawn problem for the banner currently on offer;
     * choiceButtons maps stamp -> the actual button carrying it.
     * shelfAnimGen guards every delayed animation callback so a
     * rapid tap / navigation can never mutate the current shelf. */
    var plannedChoices = null;
    var choiceButtons = {};
    var eraserArmed = false;
    var eraserCued = false;
    var shelfAnimGen = 0;
    var completionShown = null;
    var discoveryShown = null;
    /* ---- Pattern Play (2026-12-25 rework) state ----
     * The icon pattern is pattern-play state inside the session;
     * every mutation goes through progression.patternPlayUpdate
     * (the same transaction boundary as everything else) and the
     * display refreshes from a fresh snapshot. Timing is the
     * STASH model (Matt, 2026-12-25, decision B): the pattern
     * step precedes the exercise it belongs to — the child's
     * selection is stashed, pending, and lands (flying as the
     * win's +1 face) only when that exercise completes. The
     * ledger counts each win exactly once at complete(),
     * stash or no stash. */
    var PP = root.PatternPlay || null;
    var patternVisitKey = null;
    /* The palette's atomic-reveal gate (Matt, 2026-12-31: the
     * pattern picker must never show one set of pieces while the
     * other is still loading — first the core ten alone, then
     * the holiday row popping in ABOVE them and shoving every
     * core button down, measured at +141px on an 800px tablet).
     * The palette therefore reveals exactly once per pattern
     * visit, in its final form, when the seasonal lifecycle has
     * SETTLED for this page: the holiday flag is set (a pack is
     * active), or the loader's own settle marker
     * (body[data-seasonal-state], written only by
     * holiday-effects.js) reports 'none' (no pack due) or
     * 'failed'. While the season is unsettled the palette space
     * holds a neutral loading treatment and NO option buttons.
     * Two freezes keep a revealed set from ever changing under
     * a finger mid-visit: a 'failed' settle, and the bound
     * below expiring while the pack is still loading, both
     * reveal the core tray alone and freeze it for the rest of
     * the visit (a pack landing later joins from the NEXT
     * visit). A settled 'none' does not freeze: a season
     * turning in at midnight may still repaint the palette —
     * atomically, settled-to-settled, in one render. */
    var PALETTE_SEASON_BOUND_MS = 3000;
    var paletteGate = { visitKey: undefined, frozen: false,
      boundTimer: null };
    function clearPaletteBound() {
      if (paletteGate.boundTimer != null) {
        root.clearTimeout(paletteGate.boundTimer);
        paletteGate.boundTimer = null;
      }
    }
    function startPaletteBound() {
      if (paletteGate.boundTimer != null) return;
      var key = paletteGate.visitKey;
      paletteGate.boundTimer = root.setTimeout(function () {
        paletteGate.boundTimer = null;
        if (paletteGate.visitKey !== key ||
            paletteGate.visitKey !== patternVisitKey) return;
        var flag = doc.body.dataset.holiday || '';
        var state = doc.body.dataset.seasonalState || '';
        if (flag || state === 'active' || state === 'none' ||
            state === 'failed') { renderPatternSurface(); return; }
        paletteGate.frozen = true;
        renderPatternSurface();
      }, PALETTE_SEASON_BOUND_MS);
    }
    /* 'full' (seasonal row + core tray), 'core' (core tray
     * alone) or 'wait' (season unsettled: no options yet). */
    function paletteGateDecision() {
      if (paletteGate.visitKey !== patternVisitKey) {
        paletteGate.visitKey = patternVisitKey;
        paletteGate.frozen = false;
        clearPaletteBound();
      }
      if (paletteGate.frozen) return 'core';
      var flag = doc.body.dataset.holiday || '';
      var state = doc.body.dataset.seasonalState || '';
      if (flag || state === 'active') { clearPaletteBound(); return 'full'; }
      if (state === 'failed') {
        paletteGate.frozen = true;
        clearPaletteBound();
        return 'core';
      }
      if (state === 'none') { clearPaletteBound(); return 'core'; }
      startPaletteBound();
      return 'wait';
    }
    /* The honest intermediate while the season settles: a
     * neutral loading ring in the palette's own space. It is
     * not option-shaped and carries no fake pieces, so nothing
     * about it can be misread as a partial or disabled set. */
    function patternPaletteLoading() {
      var block = doc.createElement('div');
      block.className = 'pattern-play-palette-loading';
      block.setAttribute('role', 'status');
      block.setAttribute('aria-label', 'Loading pattern pieces');
      return block;
    }
    /* A pattern completion landed by the win being presented:
     * set by presentWin from the milestone PP.landStash
     * reports, reset at every presentWin entry, and read by
     * the quest controller (patternCompletion) in the same
     * synchronous beat, before presentWin's first await — so
     * the win's own celebration IS the pattern celebration:
     * the completed pattern, whole, dancing in the win
     * banner's celebration display instead of the vehicle
     * scene (Matt, 2026-12-25 17:49/17:51, superseding the
     * same-day held-at-the-next-pattern-step rendering: one
     * celebration, at the win). patternBonusReward is the
     * completion's emblem award on the same landing: the
     * pattern bonus committed to the ledger at the landing,
     * flown to the rewards right after the win's +1
     * (Matt, 2026-12-25 17:52). */
    var winPatternCelebration = null;
    var patternBonusReward = null;
    function patternPlayEnabled() {
      return !!PP && !!progression && guidedEnabled();
    }
    function patternPlayState() {
      return session && session.patternPlay ? session.patternPlay : null;
    }
    function patternVisitActive() {
      return patternPlayEnabled() &&
        doc.body.classList.contains('pattern-entry') &&
        !session.journey.presentation && !reviewPending();
    }
    function patternPlayMutate(mutator) {
      var result = progression.patternPlayUpdate(mutator);
      updateSession();
      return result;
    }
    function renderPatternSurface() {
      renderShelf(null);
      renderFork();
      renderPatternPrompt();
    }
    /* The arithmetic review is a presentation-only boundary. Keep the
     * exact planned choices, progression receipts and reward ledger. */
    var reviewPhase = '';
    var reviewReceipt = false;
    var reviewWatchdog = null;
    var reviewNext = doc.createElement('button');
    reviewNext.type = 'button';
    reviewNext.id = 'review-next';
    reviewNext.className = 'new-mystery review-next';
    reviewNext.textContent = 'Next';
    reviewNext.hidden = true;
    reviewNext.disabled = true;
    banner.appendChild(reviewNext);
    reviewNext.addEventListener('click', advanceReview);

    function reviewPending() {
      return reviewPhase === 'waiting' || reviewPhase === 'ready';
    }
    function reviewHistoryOnly() {
      return reviewPending() && !completionShown && !discoveryShown &&
        !fusionShown && !collectedOverride;
    }
    function setReviewPhase(next) {
      reviewPhase = next;
      if (next !== 'ready') reviewReceipt = false;
      if (next !== 'waiting' && reviewWatchdog) {
        root.clearTimeout(reviewWatchdog);
        reviewWatchdog = null;
      }
      doc.body.classList.toggle('quest-review-waiting', next === 'waiting');
      doc.body.classList.toggle('quest-review-ready', next === 'ready');
      reviewNext.hidden = next !== 'ready';
      reviewNext.disabled = reviewNext.hidden || !!(hooks.canStartChoice && !hooks.canStartChoice());
      reviewNext.classList.toggle('show', !reviewNext.hidden);
    }
    /* Review is ready only once the celebration receipt has
     * landed AND every reward/presentation beat has settled:
     * regrouping waves, completion/discovery structure and the
     * collected-row lag all play out in full first. */
    function maybeReviewReady() {
      if (reviewPhase === 'waiting' && reviewReceipt &&
          plannedChoices && reviewHistoryOnly()) {
        setReviewPhase('ready');
        armSettledVisit();
        return true;
      }
      return false;
    }
    /* One post-win screen (Matt, 2027-01-02): when the
     * standing presentation's PERFORMANCE ends, the ready
     * review settles into the pattern visit in place: the
     * visit comes to the win screen instead of the review
     * Next ferrying the player to a second screen. The arm
     * waits on the performance door
     * (hooks.presentationPerformanceDone), never on the
     * song: the landing comes as the performance ends
     * whether the celebration song is sounding, stopped,
     * or finished, and no song event — its ending, a Stop
     * press — can trigger or hold it (Matt, 2027-01-02).
     * The ready beat itself is the
     * receipt (performance start), so the review Next stands
     * through the performance exactly as before, and a tap
     * advances through the same transition at any moment;
     * the settled transition is that tap's own move, taken
     * at the presentation's end. A review superseded before
     * then (the tap itself, a new win) leaves the arm inert,
     * and a re-presentation (the seat's replay) mints a
     * fresh performance door: the captured promise settles
     * as cancelled, the arm sees the door has moved, and
     * re-binds to the current presentation instead of
     * settling the party that just re-staged. A host with
     * no performance door (or a
     * transition the guards refuse at that moment) keeps
     * the standing review Next as the way forward. One hold:
     * a win whose screen carries a replay the child may
     * still choose (the completed pair's song button —
     * hooks.reviewSettleHeld) is never settled out from
     * under that choice; its review Next stands. */
    var settledVisitArm = 0;
    function armSettledVisit() {
      var arm = ++settledVisitArm;
      (function bind() {
        var door = null;
        try {
          door = hooks.presentationPerformanceDone &&
            hooks.presentationPerformanceDone();
        } catch (e) { door = null; }
        if (!door || !door.then) return;
        door.then(function () {
          if (arm !== settledVisitArm || reviewPhase !== 'ready') return;
          var current = null;
          try {
            current = hooks.presentationPerformanceDone &&
              hooks.presentationPerformanceDone();
          } catch (e) { current = null; }
          if (current && current !== door) { bind(); return; }
          if (hooks.reviewSettleHeld && hooks.reviewSettleHeld()) return;
          enterReviewVisit();
        });
      })();
    }
    function attemptVisitSong() {
      if (hooks.patternSong) hooks.patternSong(patternVisitKey);
    }
    function stopVisitSong() {
      if (hooks.patternSongStop) hooks.patternSongStop();
    }
    /* The review's move into the pattern visit, shared by the
     * automatic ready beat above and the review Next's tap:
     * every guard is the tap's own, so a refusal leaves the
     * standing screen untouched. This move neither selects
     * nor replans an exercise. */
    function enterReviewVisit() {
      if (awaitingPresentation() || !plannedChoices ||
          (hooks.canStartChoice && !hooks.canStartChoice())) return false;
      setReviewPhase('');
      /* The pattern view takes the page from here: a
       * completed lesson's speak button is parked out of the
       * shared banner before the hand-off, so it cannot ride
       * the banner into the pattern view's own choices. */
      parkSpeak();
      if (hooks.onReviewAdvance) hooks.onReviewAdvance();
      doc.body.classList.add('pattern-entry');
      gateButtons().forEach(function (button) { button.disabled = button.hidden; });
      renderBannerOffer();
      renderShelf(null);
      renderFork();
      attemptVisitSong();
      return true;
    }
    function advanceReview() {
      if (reviewPhase !== 'ready') return false;
      if (!enterReviewVisit()) return false;
      try { root.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) {}
      var first = gateButtons().find(function (button) {
        return !button.hidden && !button.disabled;
      });
      if (first && first.focus) first.focus({ preventScroll: true });
      return true;
    }
    /* ---- return liveness ----
     * Every beat that can release the continuation gate — the
     * celebration receipt (finishPresentation), the reward
     * flights, the review watchdog below — is an in-page timer
     * or promise. A page left idle can lose those beats without
     * losing the page itself: iOS suspends and discards timers,
     * animations and audio while a tab sits in the background,
     * and the child who returns finds the win exactly as
     * committed but its Next disabled forever, because nothing
     * re-examines the pending state. (Device report, 2026-12-24:
     * a completed 63 − 9 left idle came back with Next flat and
     * dead indefinitely.)
     *
     * The controllers therefore report every return to a visible
     * page via recoverOnReturn(). If a presentation receipt or
     * the arithmetic review is still pending, a short foreground
     * grace is armed — armed BY the return, in a live page, not
     * a timer left running across the idle — keyed to the exact
     * pending episode, so a later win can never be settled by an
     * earlier return's timer. Whatever is still pending when the
     * grace fires settles to the already-committed state: the
     * presentation through finishPresentation with the
     * 'fallback' status (the beat did not complete as presented;
     * settle() is id-keyed, so a late normal receipt cannot
     * double-settle), and a stalled review exactly as the review
     * watchdog settles it. A celebration genuinely playing again
     * after the return defers the settle in short rechecks up to
     * a hard bound. No rewards move here: accounting was
     * committed before any of these beats began. */
    var returnRecoveryTimer = null;
    var returnRecoveryKey = null;
    var returnRecoveryDeadline = 0;
    var RETURN_RECOVERY_GRACE_MS = 5000;
    var RETURN_RECOVERY_RECHECK_MS = 3000;
    var RETURN_RECOVERY_BOUND_MS = 30000;
    function settleStalledReview() {
      shelfAnimGen++;
      doc.querySelectorAll('.victory-flight, .reward-one-flight')
        .forEach(function (n) { n.remove(); });
      settlePresentation();
    }
    function runReturnRecovery() {
      returnRecoveryTimer = null;
      if (doc.hidden) return;
      var key = returnRecoveryKey;
      returnRecoveryKey = null;
      var presentation = session.journey.presentation;
      if (presentation && key === 'p:' + presentation.id) {
        var live = false;
        if (hooks.presentationLive) {
          try { live = !!hooks.presentationLive(); } catch (e) {}
        }
        if (live && Date.now() < returnRecoveryDeadline) {
          returnRecoveryKey = key;
          returnRecoveryTimer = root.setTimeout(runReturnRecovery,
            RETURN_RECOVERY_RECHECK_MS);
          return;
        }
        if (hooks.onPresentationRecovered) {
          try { hooks.onPresentationRecovered(presentation.id); }
          catch (e) {}
        }
        finishPresentation(presentation.id, 'fallback');
        if (reviewPhase === 'waiting' && plannedChoices) {
          settleStalledReview();
        }
        return;
      }
      if (!presentation && reviewPhase === 'waiting' && plannedChoices &&
          (key === 'review' || (key && key.indexOf('p:') === 0))) {
        /* The armed episode's receipt landed through the normal
         * chain after all; its review beats are the ones that
         * died. Settle them as the review watchdog would. */
        settleStalledReview();
      }
    }
    function recoverOnReturn() {
      if (doc.hidden) return false;
      var presentation = session.journey.presentation;
      if (!presentation && reviewPhase !== 'waiting') return false;
      if (!returnRecoveryTimer) {
        returnRecoveryKey = presentation
          ? 'p:' + presentation.id : 'review';
        returnRecoveryDeadline = Date.now() + RETURN_RECOVERY_BOUND_MS;
        returnRecoveryTimer = root.setTimeout(runReturnRecovery,
          RETURN_RECOVERY_GRACE_MS);
      }
      return true;
    }

    function gateButtons() {
      return [bannerButton, regroupButton, superButton, normalButton].filter(Boolean);
    }
    function isPatternCelebration(presentation) {
      return !!presentation && (presentation.celebration === 'pattern' ||
        presentation.celebration === 'pattern-discovery');
    }
    function renderPatternPrompt() {
      /* Pattern Rework: "What comes next?" shows on the pattern
       * screen itself (the visit), not only over fork choices. */
      patternPrompt.hidden = !((patternPlayEnabled() && patternVisitActive()) ||
        (!reviewPending() && plannedChoices &&
        doc.body.classList.contains('pattern-choices') &&
        !isPatternCelebration(session.journey.presentation)));
    }
    function applyCompletionGate() {
      var presentation = session.journey.presentation;
      doc.body.classList.toggle('pattern-completion-gated',
        isPatternCelebration(presentation));
      if (presentation || reviewPending()) gateButtons().forEach(function (button) { button.disabled = true; });
      renderPatternPrompt();
    }
    /* The one derived presentation state (PV.derivePresentation),
     * plus presentation-only lags: the collected row and chip may
     * trail the committed ledger by one beat while stamps are in
     * flight, so a win is never shown in two places at once.
     * fusionShown is the temporary constituents -> numeral tile
     * beat. All settle instantly on interruption. */
    var currentPresentation = null;
    var collectedOverride = null;
    var chipOverride = null;
    var fusionShown = null;
    var chip = doc.createElement('span');
    chip.className = 'victory-chip';
    var eqbar = doc.querySelector('.eqbar');
    /* Consolidated rewards: star counter first, then the pale-gold
     * numerical reward groups, in one compact right-aligned row
     * above and outside the equation card. */
    var rewardRow = doc.createElement('div');
    rewardRow.className = 'reward-row';
    var rewardGroups = doc.createElement('div');
    rewardGroups.className = 'reward-groups';
    rewardGroups.setAttribute('role', 'group');
    rewardGroups.setAttribute('aria-label', 'Collected victories');
    rewardRow.append(chip, rewardGroups);
    /* Rewards head the upper journey region: insert above the
     * pattern strip / banner home, not merely above the equation,
     * so the order stays rewards -> pattern/celebration -> equation. */
    var journey = doc.querySelector('.journey-region');
    var anchor = journey || eqbar;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(rewardRow, anchor);
    var reservationBadge = doc.createElement('span');
    reservationBadge.className = 'quest-reservation';
    reservationBadge.hidden = true;
    if (eqbar) eqbar.appendChild(reservationBadge);
    function renderReservation() {
      var reserved = session.journey.reservation;
      var active = session.journey.active;
      reservationBadge.hidden = !reserved || !!(active && active.kind === 'reserved' && active.assisted);
      if (!reservationBadge.hidden) {
        reservationBadge.replaceChildren(doc.createTextNode('For you'),
          operationBadge(reserved.operation), tokenEl(reserved.stamp));
      }
    }
    var identityBadge = doc.createElement('span');
    identityBadge.className = 'power-identity-badge';
    identityBadge.setAttribute('aria-hidden', 'true');
    identityBadge.innerHTML = iconHtml('controls/power-bolt');
    identityBadge.hidden = true;
    doc.body.appendChild(identityBadge);
    /* Operation arrival cue: when a problem starts in a different
     * operation than the last completed one, a brief non-blocking
     * sign cue names the switch — groups converging under + for
     * adding, pairs crossed out under \u2212 with the remainder lit
     * for taking away. It never gates input (pointer-events none),
     * announces through its live region, and settles to a static
     * fade under reduced motion. No new audio. */
    var operationCue = doc.createElement('div');
    operationCue.className = 'operation-cue';
    operationCue.hidden = true;
    operationCue.setAttribute('aria-live', 'polite');
    operationCue.setAttribute('role', 'status');
    doc.body.appendChild(operationCue);
    var operationCueTimer = null;
    function showOperationCue(op) {
      var last = session.lastCompleted;
      if (!last || !last.operation || last.operation === op) return false;
      var dots = function (cls, count) {
        var group = '<span class="operation-cue-group ' + cls + '">';
        for (var i = 0; i < count; i++) group += '<span class="operation-cue-dot"></span>';
        return group + '</span>';
      };
      var visual = op === 'addition'
        ? dots('cue-converge-left', 3) + dots('cue-converge-right', 2)
        : '<span class="operation-cue-group cue-pairs">' +
            '<span class="operation-cue-pair"></span>' +
            '<span class="operation-cue-pair"></span></span>' +
            dots('cue-remainder', 2);
      operationCue.dataset.operation = op;
      operationCue.classList.toggle('reduced-motion', !!reduced());
      operationCue.innerHTML = '<span class="operation-cue-sign" aria-hidden="true">' +
        (op === 'addition' ? '+' : '\u2212') + '</span>' +
        '<span class="operation-cue-visual" aria-hidden="true">' + visual + '</span>' +
        '<span class="operation-cue-text">Now ' + operationWords(op) + '</span>';
      operationCue.hidden = false;
      /* Restart the entrance even on a rapid second switch. */
      operationCue.classList.remove('show');
      void operationCue.offsetWidth;
      operationCue.classList.add('show');
      /* The cue stays long enough to actually read (2.4s), fades
       * gently, never blocks input, and dismisses early on the
       * first meaningful tap. The board's operator medallion
       * pulses in sync so the eye lands where the sign lives. */
      var badge = doc.querySelector('.plus-badge, .minus-badge');
      if (badge) {
        badge.classList.remove('operator-pulse');
        void badge.offsetWidth;
        badge.classList.add('operator-pulse');
      }
      if (operationCueTimer) root.clearTimeout(operationCueTimer);
      var dismissCue = function () {
        if (operationCueTimer) root.clearTimeout(operationCueTimer);
        operationCueTimer = null;
        doc.removeEventListener('pointerdown', dismissCue, true);
        operationCue.classList.remove('show');
        if (badge) badge.classList.remove('operator-pulse');
        root.setTimeout(function () { operationCue.hidden = true; }, 380);
      };
      doc.addEventListener('pointerdown', dismissCue, true);
      operationCueTimer = root.setTimeout(dismissCue, 2400);
      return true;
    }
    /* The lesson's song button (Matt, 2026-12-28; Sing,
     * 2026-12-31): the shared Sing component
     * (QuestCelebration.buildSing) — the same pill the
     * inverse pair offers — wearing the lesson's own class
     * as its declared variant. Between lessons it is PARKED
     * in the lesson panel's own title row, hidden; when the
     * lesson completes it seats in the celebration banner's
     * right cluster, immediately before the banner's Next
     * (QuestCelebration.seatSing), so the song is found
     * where the completing hand already travels. This is
     * one of the two lesson-completion seats, so it
     * declares the invitation and pulses once as it seats.
     * The component routes the presses by the song's real
     * state: START sings the full "Make a Ten" from the top
     * through the transport hook the quest supplies (the
     * song is preempting, so a start also fades whatever
     * else is sounding); STOP fades it and stills the
     * dance — hearing it again is a fresh press on the
     * quiet face (the Sing rule, retiring the 2026-12-28
     * press-while-sounding restart). With no song hook, or
     * sound off, the control is absent (the component's
     * muted rule) rather than inert. With no shared
     * component (a harness boot that never loaded
     * quest-celebration.js) the lesson has no song button
     * at all, exactly as it has no celebration controller
     * there — the button is that module's furniture. */
    var QC = root.QuestCelebration;
    /* Sing-scroll (Matt, 2026-12-31): the button seats
     * beside Next at the bottom of the page, but the song's
     * show — the dancing cars, the green ten — plays up on
     * the board, and a child who taps Sing from down at
     * Next hears the song and sees none of it: nothing in
     * the replay path ever scrolled. A press that actually
     * starts the song first frames the song's stage — the
     * panel and the focal ten, through the lesson's own
     * frameFocal — once, at the tap. A press that starts
     * nothing never moves the view, and the song's
     * choreography itself is untouched. */
    function frameSpeakStage() {
      var A = anchors();
      frameFocal([panel].concat(focalTenCars(A.anchorCars)));
    }
    var speakBtn = QC && QC.buildSing ? QC.buildSing(doc, {
      className: 'power-ten-speak',
      ariaLabel: 'Play the Make a Ten song',
      invite: true,
      song: {
        /* One Sing (Matt, Jan 1): the pill is the surface's
         * ONE song control — while the celebration's
         * CLOSING song sounds (it auto-plays at the party),
         * the pill wears the stop face for THAT song too,
         * and a stop tap routes to the closing song first;
         * the lesson song is neither started nor faded by
         * it. Once the closing song ends, the pill is the
         * lesson song's again. */
        playing: function () {
          return !!((hooks.song && hooks.song.playingSong &&
            hooks.song.playingSong()) ||
            (hooks.closingSongPlaying && hooks.closingSongPlaying()));
        },
        start: function () {
          if (!hooks.song || !hooks.song.playSong) return;
          frameSpeakStage();
          hooks.song.playSong();
          startSongDance('song');
        },
        stop: function () {
          if (hooks.closingSongPlaying && hooks.closingSongPlaying() &&
              hooks.closingSongStop) {
            hooks.closingSongStop();
            return;
          }
          if (hooks.song && hooks.song.fadeSong) hooks.song.fadeSong();
          stopSongDance();
        }
      },
      muted: function () {
        if (!hooks.song || !hooks.song.playSong) return true;
        return !!(hooks.soundOn && !hooks.soundOn());
      },
      hardMuted: function () {
        return !!(hooks.soundHardMuted && hooks.soundHardMuted());
      },
      unmute: function () {
        if (hooks.soundUnmute) hooks.soundUnmute();
      }
    }) : null;
    if (speakBtn) {
      speakBtn.hidden = true;
      panel.querySelector('.power-ten-title').appendChild(speakBtn);
    }
    /* Song cue dance (Matt, 2026-12-28): while a "Make a
     * Ten" piece sings, the lesson's own numbers — and the
     * board cars — dance the lyric's move at the lyric's
     * moment, on the shared depth arc (depth.css): the split
     * operand and its parts on "split the small one", the
     * part and the bridge on "Add/Take the part", the ten as
     * it lands on "we made a ten", the remainder and result
     * on their lines. The cue times are declared data in the
     * transport (POWER_CUES, beside the slices); this runner
     * only resolves each move to the elements the lesson is
     * already presenting, so the composition meaning of the
     * lesson's own choreography is deepened, never replaced.
     * The Speak replay runs the same runner with the derived
     * full-song cue list — a re-performance, not audio alone.
     * Presentation only: every failure here is silent. */
    var SONG_CUE_CLASSES = ['song-cue-dance', 'song-cue-ten-glow'];
    /* Cue claims: a cue's cleanup may only strip an element
     * that no LATER cue has claimed since (Matt, 2026-12-29:
     * the first 'hooray' lit the ten, then the previous cue's
     * cleanup — whose targets are the same cars — stripped
     * it 150ms later). Each fire stamps its elements with
     * its sequence number; a cleanup removes a class only
     * where its own stamp still stands. */
    var songCueSeq = 0;
    var songCueClaims = new Map();
    /* While a dance runs, its boxes re-sync to their cars
     * every frame (the same syncBoxes the resize redraw
     * uses): a box placed once and left is stranded by the
     * board's own reframes — the focal scroll, the banner
     * arriving — and reads as misaligned (Matt, 2026-12-29).
     * The loop lives exactly as long as the dance. */
    var songDanceActive = false;
    var songBoxFrame = null;
    /* The replay keeps the ten emphasised for its whole
     * length (Matt, 2026-12-29): the answer never takes the
     * box during the song — the hold that used to begin only
     * at the final line now begins at the first note — and
     * the ten wears its cluster boxes from the start (the
     * first ten's, until the final cue re-draws them around
     * the completed ten), so the emphasis never hands off
     * to the answer and back. One mechanism: the same hold
     * and the same boxes the final cue engages, engaged at
     * the start instead. */
    function engageSongHold() {
      if (!songFinalSnap || !songFinalSnap.anchor.length) return;
      sweepStrayTenBoxes();
      holdTenEmphasis();
      drawSongTenBox(focalTenCars(songFinalSnap.anchor));
    }
    function startSongBoxLoop() {
      if (songBoxFrame !== null) return;
      var step = function () {
        songBoxFrame = null;
        if (!songDanceActive) return;
        syncBoxes();
        songBoxFrame = root.requestAnimationFrame(step);
      };
      songBoxFrame = root.requestAnimationFrame(step);
    }
    var songDanceTimers = [];
    /* The song's ten box is one box PER CLUSTER of the ten
     * (Matt, 2026-12-29): a single rectangle around a split
     * ten — part in the grid, part across the corridor —
     * spans everything between the parts, the taken-away
     * car inside the outline included, and reads as
     * emphasising eleven. Each spatially-connected group
     * of the ten gets its own tight box; together they say
     * "these parts are one ten". */
    var songDanceTenBoxes = [];
    /* The focal ten (Matt, 2026-12-31): on a later-ten
     * lesson (anchor 20, 30, 40…) the anchor group holds
     * every ten the board had, but the split made or found
     * exactly ONE of them — in addition the ten the loose
     * ones and the flown-in part complete (the anchor
     * group's last ten cars, in the quests' canonical DOM
     * order, where the flown-in cars land last), in
     * subtraction the ten the rest will be taken from (the
     * anchor group's last ten cars likewise). The green
     * ten emphasis is a quantifier: it must always contain
     * exactly ten cars, so every ten box, dance and glow
     * resolves through this helper. Callers pass only
     * anchor-state lists (question 2's snapshot, the
     * question-1 completion capture, or a fresh anchors()
     * read while the board still sits on the anchor) —
     * never a finished board. A list of ten or fewer IS
     * the focal ten (the first-ten lessons, where focal
     * and anchor coincide), so those lessons are
     * unchanged. */
    function focalTenCars(anchorCars) {
      if (!anchorCars || anchorCars.length <= 10) return anchorCars || [];
      return anchorCars.slice(-10);
    }
    function clearSongTenBox() {
      songDanceTenBoxes.forEach(function (box) {
        var i = boxSpecs.findIndex(function (s) { return s.el === box; });
        if (i >= 0) boxSpecs.splice(i, 1);
        box.remove();
      });
      songDanceTenBoxes = [];
    }
    /* Remove any tenbox the song did not draw (the lesson's
     * own completion box wears the same class): during the
     * replay the tenbox belongs to the song's cluster boxes
     * alone, so the ten's outline never hands off to a
     * different box mid-song. */
    function sweepStrayTenBoxes() {
      overlay.querySelectorAll('.power-ten-tenbox').forEach(function (n) {
        if (n.classList.contains('power-ten-finalbox')) return;
        if (songDanceTenBoxes.indexOf(n) >= 0) return;
        var i = boxSpecs.findIndex(function (s) { return s.el === n; });
        if (i >= 0) boxSpecs.splice(i, 1);
        n.remove();
      });
    }
    function clusterTenGroups(els) {
      var items = els.filter(Boolean).map(function (el) {
        return { el: el, r: rectOf(el) };
      }).filter(function (x) { return !!x.r; });
      var parent = items.map(function (_, i) { return i; });
      function find(i) { return parent[i] === i ? i : (parent[i] = find(parent[i])); }
      function near(a, b) {
        var gx = Math.max(a.left - b.right, b.left - a.right, 0);
        var gy = Math.max(a.top - b.bottom, b.top - a.bottom, 0);
        var tol = Math.min(a.width, a.height, b.width, b.height) * 0.9;
        return gx <= tol && gy <= tol;
      }
      items.forEach(function (x, i) {
        items.forEach(function (y, j) {
          if (j > i && near(x.r, y.r)) parent[find(j)] = find(i);
        });
      });
      var groups = {};
      items.forEach(function (x, i) {
        var rootIdx = find(i);
        if (!groups[rootIdx]) groups[rootIdx] = [];
        groups[rootIdx].push(x.el);
      });
      return Object.keys(groups).map(function (k) { return groups[k]; });
    }
    function drawSongTenBox(anchor, outerCars) {
      clearSongTenBox();
      clusterTenGroups(anchor).forEach(function (group) {
        try {
          /* The settled completion only (outerCars passed):
           * where a cluster of the ten IS the answer's own
           * cars — subtraction, where the cars that stayed
           * are both — its green box rings OUTSIDE the
           * answer's blue box instead of painting over the
           * same rectangle, so both outlines read and the
           * ten's stays the outer, more prominent one
           * (Matt, 2026-12-30). */
          var outer = !!outerCars && outerCars.length === group.length &&
            group.every(function (el) { return outerCars.indexOf(el) >= 0; });
          var box = boxAround(group, COLORS.green, false, 'power-ten-tenbox', outer ? 11 : 5);
          if (box) songDanceTenBoxes.push(box);
        } catch (e) { /* presentation only */ }
      });
    }
    /* The completed lesson's settled ten (Matt, 2026-12-30):
     * arriving at the answer creates the blue final box, and
     * that must not retire the ten's own outline — the
     * settled state carries BOTH boxes, the ten's green
     * drawn through the same cluster machinery as the
     * song's, from the same completed-ten snapshot the
     * replay resolves against (question 1's completion
     * anchor is the fallback). The boxes live in
     * songDanceTenBoxes, so the existing lifecycle
     * (stopSongDance, clearArt at the next challenge)
     * retires them exactly like the dance's own. */
    function drawCompletionTenBox() {
      var anchor = focalTenCars((songFinalSnap && songFinalSnap.anchor.length)
        ? songFinalSnap.anchor : completionTenAnchor);
      if (!anchor || !anchor.length) return;
      var finalCars = [];
      try { finalCars = anchors().finalCars || []; } catch (e) { /* presentation only */ }
      drawSongTenBox(anchor, finalCars);
    }
    /* The big-10 callout (Matt, 2026-12-31): a fairly large
     * green "10" standing near the focal ten — in the free
     * margin right of the top garage on a tablet, in the
     * garage's own count lane on a phone — with smooth
     * drawn arcs to the green boxes that name the ten:
     * "that is a 10", named on the board itself. It
     * appears at the ten's moment (the completion/landing
     * beat, with the focal box), stays through the second
     * question, retires at the second answer, and returns
     * at the settle standing with the outlines. It adds
     * no beats and no timers: it rides the focal box's
     * beats and is still while the song performs.
     *
     * Everything renders in the choreography overlay
     * (document coordinates), so scrolling carries the
     * numeral and the arrowheads with the board — no
     * scroll handler, recomputed only on layout change
     * (redraw), exactly like the boxes and lines it stands
     * with. The arcs are DRAWN (Matt, 2026-12-31;
     * reworked 2027-01-01 after his device verdict on the
     * first drawn build): at the callout's standing
     * moment, once everything has settled, a dot lands by
     * the numeral and draws each arc as one continuous
     * stroke — line growing behind the dot, the dot
     * staying down at the tip while the hand-drawn head
     * pencils in — through ArrowRender.drawArc, the
     * inverse diagram's own animator. A re-render
     * (resize, the settle's syncs) shows the arcs whole:
     * the drawing belongs to the moment's arrival, not to
     * geometry refreshes. The numeral wears the ten's own
     * green: it is the ten's name-tag, the same referent
     * as the green focal box. */
    var calloutState = null;
    var calloutSvg = null, calloutNum = null;
    var calloutDraws = [];
    function cancelCalloutDraws() {
      calloutDraws.forEach(function (h) { if (h && h.cancel) h.cancel(); });
      calloutDraws = [];
    }
    function clearTenCallout() {
      cancelCalloutDraws();
      calloutState = null;
      if (calloutSvg) { calloutSvg.remove(); calloutSvg = null; }
      if (calloutNum) { calloutNum.remove(); calloutNum = null; }
    }
    function syncCallout() { if (calloutState) renderCallout(); }
    /* The same showing, re-asserted: the settle names
     * the ten twice with nothing cleared between (the
     * result beat, then the settled-outlines redraw after
     * the celebration) — one standing moment, not two,
     * so the drawn flag carries over and the second
     * assertion stands the arcs whole instead of drawing
     * them again. */
    function sameCalloutGroups(a, b) {
      if (!a || !b || a.length !== b.length) return false;
      return a.every(function (g, i) {
        return g.length === b[i].length &&
          g.every(function (el, j) { return el === b[i][j]; });
      });
    }
    function showTenCallout(groups, intermediate) {
      var kept = (groups || []).filter(function (g) { return g && g.length; });
      if (!kept.length) { clearTenCallout(); return; }
      var same = !!(calloutState &&
        sameCalloutGroups(calloutState.groups, kept));
      var drawn = !!(same && calloutState.drawn);
      /* The intermediate showing (the ten just made or
       * landed, the second question standing) routes its
       * lane-seat arc Matt's way (2027-01-01): off the
       * numeral's left side, up to the middle of the box.
       * The final showings keep the route he called
       * perfect — the flag is theirs to not set, and a
       * re-asserted showing carries its own route with
       * its drawn flag. */
      var route = same ? calloutState.route
        : (intermediate ? 'side' : 'top');
      calloutState = { groups: kept, drawn: drawn, route: route };
      renderCallout();
    }
    /* The callout's arrowheads come from ArrowRender, the
     * one shared arrow construction (arrow-render.js) —
     * the inverse diagram's hand-drawn head, drawn in the
     * shaft's own path. No per-feature head math lives
     * here. */
    /* The focal row's band: the rowband the group sits in,
     * and the band above it (falling back to the group's own
     * rect, padded to the grid, where no band resolves). */
    function calloutBandFor(grid, groupRect) {
      var band = null, above = null;
      if (grid) {
        var bands = Array.prototype.slice.call(grid.querySelectorAll('.rowband'));
        var gcy = groupRect.top + groupRect.height / 2;
        bands.forEach(function (b) {
          var r = rectOf(b);
          if (!r || !r.height) return;
          if (!band || Math.abs(r.top + r.height / 2 - gcy) <
              Math.abs(band.top + band.height / 2 - gcy)) band = r;
        });
        if (band) bands.forEach(function (b) {
          var r = rectOf(b);
          if (!r || !r.height || r === band) return;
          if (r.bottom <= band.top + 2 && (!above || r.bottom > above.bottom)) above = r;
        });
      }
      if (!band || !band.height) {
        var gr = grid ? rectOf(grid) : groupRect;
        band = { left: gr.left - 3, right: gr.right + 3,
          top: groupRect.top - 8, bottom: groupRect.bottom + 8,
          width: gr.width + 6, height: groupRect.height + 16 };
      }
      return { band: band, above: above };
    }
    /* The numeral's seat. Where the page margin right of
     * the board column can hold it (a tablet, either
     * orientation), it stands in that margin level with
     * the crack above the focal row: full size at a 24px
     * gap in a wide margin, a 10px gap and a margin-capped
     * size in a narrow one — still well above the panel's
     * anchor numeral, and still at the crack, which is
     * the seat that matters.
     *
     * Where the margin cannot hold even that (a phone),
     * the numeral drops into the focal garage's own count
     * lane, at the lane's right end, directly under the
     * ten it names, inside the same box (Matt's device
     * verdict on the first phone build, 2026-12-31: long
     * arrows routed down the board's edge to a numeral in
     * a different box read as pointing at "110" and
     * muddied the board). From the lane the numeral draws
     * its arcs to the moment's green boxes like any seat
     * (2027-01-01): the rejected thing was the routed
     * straight line to a faraway numeral, not the arcs
     * themselves. The lane seat keeps clear of the lane's
     * own count content, shrinking to fit the free span,
     * and gives up entirely below a readable size — the
     * green focal box alone still names the ten. */
    function calloutSeatFor(grid, band, above) {
      var crackY = above ? (above.bottom + band.top) / 2
        : band.top + band.height / 2;
      var bandFont = Math.max(34, Math.min(96, Math.round(band.height * 1.5)));
      var side = grid && grid.closest ? grid.closest('.side') : null;
      var sideRect = side ? rectOf(side) : null;
      var sideRight = sideRect && sideRect.width ? sideRect.right : band.right;
      var pageW = doc.documentElement.clientWidth || root.innerWidth || 0;
      var margin = pageW ? pageW - sideRight : 0;
      var seat = { crackY: crackY, kind: 'crack', pageW: pageW,
        fontSize: bandFont, left: sideRight + 24, top: 0 };
      if (pageW && margin < 118) {
        if (margin >= 46) {
          seat.fontSize = Math.max(30, Math.min(bandFont,
            Math.floor((margin - 16) / 1.24)));
          seat.left = sideRight + 10;
        } else {
          return calloutLaneSeat(side, bandFont, crackY);
        }
      }
      seat.numW = Math.round(seat.fontSize * 1.24);
      seat.numH = seat.fontSize;
      if (seat.kind === 'crack') seat.top = crackY - seat.fontSize / 2;
      return seat;
    }
    /* The phone seat: the focal garage's own count lane.
     * The numeral sizes to the lane, keeps clear of the
     * lane's own count content (the rightmost leaf rect in
     * the lane), and gives up below a readable size. */
    function calloutLaneSeat(side, bandFont, crackY) {
      var seat = { crackY: crackY, kind: 'lane', fontSize: bandFont, left: 0, top: 0 };
      var lane = side ? side.querySelector('.count-lane') : null;
      var laneRect = lane ? rectOf(lane) : null;
      if (!laneRect || laneRect.height < 34) { seat.kind = 'none'; return seat; }
      seat.fontSize = Math.min(bandFont, Math.floor(laneRect.height - 6));
      /* The lane's own content is its count display: the
       * leaves carrying text (the count's digits, any
       * stepped trail numbers). Full-width background
       * leaves (the bracket layer) carry no text and are
       * not content the numeral must clear. */
      var occupied = 0;
      lane.querySelectorAll('*').forEach(function (n) {
        if ((n.children && n.children.length) || !n.textContent.trim()) return;
        var r = rectOf(n);
        if (r && r.width) occupied = Math.max(occupied, r.right);
      });
      var numW = Math.round(seat.fontSize * 1.24);
      seat.left = laneRect.right - 8 - numW;
      if (occupied && seat.left < occupied + 10) {
        seat.fontSize = Math.floor((laneRect.right - 18 - occupied) / 1.24);
        if (seat.fontSize < 30) { seat.kind = 'none'; return seat; }
        numW = Math.round(seat.fontSize * 1.24);
        seat.left = laneRect.right - 8 - numW;
      }
      seat.numW = numW;
      seat.numH = seat.fontSize;
      seat.top = laneRect.top + (laneRect.height - seat.fontSize) / 2;
      return seat;
    }
    function renderCallout() {
      if (!calloutState) return;
      var groups = calloutState.groups;
      var gridGroup = null, extras = [];
      groups.forEach(function (g) {
        if (!gridGroup && g[0].closest && g[0].closest('.grid')) gridGroup = g;
        else extras.push(g);
      });
      if (!gridGroup) gridGroup = groups[0];
      var grid = gridGroup[0].closest ? gridGroup[0].closest('.grid') : null;
      var groupRect = rectOf(gridGroup);
      if (!groupRect || !groupRect.width) { clearTenCallout(); return; }
      var found = calloutBandFor(grid, groupRect);
      var band = found.band;
      var seat = calloutSeatFor(grid, band, found.above);
      if (seat.kind === 'none') { clearTenCallout(); return; }
      var crackY = seat.crackY, fontSize = seat.fontSize;
      var numLeft = seat.left, numTop = seat.top;
      /* The no-op check comes before any mutation (even
       * sizeOverlay's): re-renders ride the final box's
       * mutation-driven settle sync, and an unchanged
       * geometry must not feed it. */
      var sigEarly = [band.left, band.top, band.width, band.height, crackY,
        numLeft, numTop, fontSize, seat.kind].join('|') + '#' +
        extras.map(function (g) { var r = rectOf(g); return r ? [r.left, r.top, r.width, r.height].join(',') : ''; }).join('#');
      if (calloutSvg && calloutState.sig === sigEarly) return;
      calloutState.sig = sigEarly;
      var dims = sizeOverlay();
      if (!calloutSvg) {
        calloutSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        calloutSvg.setAttribute('class', 'power-ten-callout-svg');
        calloutSvg.setAttribute('aria-hidden', 'true');
        overlay.appendChild(calloutSvg);
        calloutNum = doc.createElement('div');
        calloutNum.className = 'power-ten-bignum';
        calloutNum.textContent = '10';
        overlay.appendChild(calloutNum);
      }
      calloutSvg.setAttribute('viewBox', '0 0 ' + dims.width + ' ' + dims.height);
      cancelCalloutDraws();
      while (calloutSvg.firstChild) calloutSvg.removeChild(calloutSvg.firstChild);
      calloutNum.style.left = numLeft + 'px';
      calloutNum.style.top = numTop + 'px';
      calloutNum.style.fontSize = fontSize + 'px';
      /* The arrows draw on the showing's first render
       * only; a re-render of the same showing (the
       * settle's syncs, a resize) stands them whole. */
      var animate = !calloutState.drawn;
      calloutState.drawn = true;
      var gridBox = calloutBoxOf(gridGroup);
      var farBoxes = extras.map(calloutBoxOf).filter(function (b) { return !!b; });
      if (gridBox) drawCalloutArrows(seat, gridBox, farBoxes, animate,
        calloutState.route);
    }
    /* A callout target's box — and Matt's hard geometry
     * rule (2027-01-01, the 9 + 7 settle): an arrow draws
     * BETWEEN items; its end, and the head pencilled
     * there, stop AT the target box's outer edge with a
     * hair of empty space, never crossing or painting
     * over the outline. So a target is the ACTUAL outline
     * the moment drew — a live ten-box whose target is
     * this group (pad 5, or 11 for the settle's outer
     * ring) — not an approximation of it; without a live
     * box, the cars' rect at the standard pad 5. Every
     * tip then sits CALLOUT_GAP beyond that edge: the
     * head lies along the arc behind the tip, and the
     * dot (radius 5) parks on the tip while the head
     * draws, so 5 is the hair that keeps even the pencil
     * off the line. */
    var CALLOUT_GAP = 5;
    function calloutBoxOf(group) {
      var r = rectOf(group);
      if (!r || !r.width) return null;
      var pad = 5;
      for (var i = boxSpecs.length - 1; i >= 0; i--) {
        var s = boxSpecs[i];
        if (s.target && s.target.length === group.length &&
            s.el.classList && s.el.classList.contains('power-ten-tenbox') &&
            group.every(function (el) { return s.target.indexOf(el) >= 0; })) {
          pad = s.pad || 5;
          break;
        }
      }
      return outlineRect({ left: r.left - pad, right: r.right + pad,
        top: r.top - pad, bottom: r.bottom + pad,
        width: r.width + 2 * pad, height: r.height + 2 * pad });
    }
    function outlineRect(r) {
      return { left: r.left, right: r.right, top: r.top,
        bottom: r.bottom, width: r.width, height: r.height,
        cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    }
    /* One smooth arc from a start point to a tip, bowed
     * toward the floor side of its travel (the empty side
     * for every callout arc: leftward arcs bulge down,
     * rising arcs bulge down-left, into the garage's
     * empty floor — never up into the rows). */
    function calloutBowedArc(from, tip) {
      var dx = tip.x - from.x, dy = tip.y - from.y;
      var dist = Math.hypot(dx, dy) || 1;
      var bow = Math.max(14, Math.min(42, dist * 0.2));
      return [{ from: from, to: tip, ctrl: {
        x: (from.x + tip.x) / 2 + dy / dist * bow,
        y: (from.y + tip.y) / 2 - dx / dist * bow } }];
    }
    /* A two-box moment's arc (Matt, 2027-01-01: the
     * curves passed his live-play verdict; the
     * ENDPOINTS are his correction). ONE natural curve,
     * bowed gently away from the moment's other box so
     * the pair fans — that construction is unchanged.
     * What the endpoints are:
     *  - START: anchored on the centre of the big
     *    "10", but the stroke itself begins a breath
     *    clear of the digit — where the centre line
     *    exits the numeral's own box, plus a hair —
     *    near the digit, never on top of it.
     *  - END: the head lands at the box's VERTICAL
     *    CENTRE, on its near vertical edge, the gap
     *    short of the outline, aimed into the box.
     *    (The centre-line tip this replaces met
     *    whichever edge the line happened to cross —
     *    the stayed box's bottom end, and for the
     *    cancelled group a point up on the garage
     *    roof: the head never reached its box.) */
    function calloutDirectArc(centre, glyph, box, other) {
      var dx = box.cx - centre.x, dy = box.cy - centre.y;
      var dist = Math.hypot(dx, dy) || 1;
      var ux = dx / dist, uy = dy / dist;
      var tip = centre.x >= box.cx
        ? { x: box.right + CALLOUT_GAP, y: box.cy }
        : { x: box.left - CALLOUT_GAP, y: box.cy };
      var clearX = Math.abs(ux) > 1e-6
        ? (glyph.w / 2) / Math.abs(ux) : Infinity;
      var clearY = Math.abs(uy) > 1e-6
        ? (glyph.h / 2) / Math.abs(uy) : Infinity;
      var clear = Math.min(clearX, clearY);
      var start = { x: centre.x + ux * (clear + 5),
        y: centre.y + uy * (clear + 5) };
      var vx = tip.x - start.x, vy = tip.y - start.y;
      var vdist = Math.hypot(vx, vy) || 1;
      var bow = Math.max(8, Math.min(30, vdist * 0.16));
      var px = vy / vdist, py = -vx / vdist;
      var mx = (start.x + tip.x) / 2, my = (start.y + tip.y) / 2;
      if (other) {
        var dPlus = Math.hypot(mx + px * bow - other.cx,
          my + py * bow - other.cy);
        var dMinus = Math.hypot(mx - px * bow - other.cx,
          my - py * bow - other.cy);
        if (dMinus > dPlus) { px = -px; py = -py; }
      }
      return [{ from: start, to: tip, ctrl: {
        x: mx + px * bow, y: my + py * bow } }];
    }
    /* The callout's arrows (Matt, 2027-01-01, device
     * verdict on the first drawn build): ONE smooth arc
     * per green box the moment names — two boxes, two
     * arcs; one box, one arc — each drawn by the
     * travelling dot through ArrowRender.drawArc, the
     * inverse diagram's own animator, at the inverse
     * arrows' own hand speed. The first build's short
     * straight stub to the row band pointed at no box
     * and read as a tick, not a drawing; these arcs run
     * to the boxes and stop a hair short of their
     * outlines (CALLOUT_GAP): the focal ten's box through
     * the second question, and at the settle the
     * completion boxes — in subtraction the opened ten's two parts
     * (the group that stayed, the group that was
     * cancelled) each get their arc, on every seat. A
     * moment's arcs all start together at the standing
     * moment; a re-render (the settle's syncs, a resize)
     * stands them whole, dotless, as does reduced
     * motion. */
    function drawCalloutArrows(seat, gridBox, farBoxes, animate, route) {
      if (!root.ArrowRender || !root.ArrowRender.drawArc) return;
      var numLeft = seat.left, numTop = seat.top;
      var numW = seat.numW, numH = seat.numH;
      var numCx = numLeft + numW / 2, numCy = numTop + numH / 2;
      var still = reduced() || !animate;
      function arc(segments, head) {
        var built = root.ArrowRender.quadChainD(segments, false, head);
        var sampler = root.ArrowRender.quadChainSampler(segments);
        var total = sampler.len + built.len;
        var duration = still ? 0 : Math.max(950, Math.min(1700,
          Math.round(total * 4)));
        calloutDraws.push(root.ArrowRender.drawArc(calloutSvg, {
          segments: segments, hero: false, head: head,
          pathClass: 'power-ten-callout-arrow' + (still ? ' still' : ' draw'),
          dotClass: 'power-ten-callout-dot',
          duration: duration, onDone: null,
          isDead: function () { return !calloutState; }
        }));
      }
      /* A two-box moment (the subtraction settle: the
       * group that stayed, the group that was cancelled)
       * draws Matt's direct pair from the numeral's
       * centre — see calloutDirectArc. One-box moments
       * keep the routes below untouched: addition's
       * settle arc is the final arrow he called perfect,
       * and the second question's arcs stand as built. */
      if (farBoxes.length) {
        var centre = { x: numCx, y: numCy };
        var glyph = { w: numW, h: numH };
        arc(calloutDirectArc(centre, glyph, gridBox, farBoxes[0]), 'triangle');
        farBoxes.forEach(function (box) {
          arc(calloutDirectArc(centre, glyph, box, gridBox), 'triangle');
        });
        return;
      }
      /* The intermediate lane arc (Matt, 2027-01-01)
       * leaves the numeral's LEFT side and rises to the
       * MIDDLE of the box — the short hop off the
       * numeral's top read as a cramped tick above the
       * "1". Every other arc keeps its route: the final
       * lane arc off the top is the one he called
       * perfect, and the crack seat's arcs stand. */
      var sideRoute = seat.kind === 'lane' && route === 'side';
      var gridFrom = sideRoute
        ? { x: numLeft - 3, y: numCy }
        : seat.kind === 'lane'
          ? { x: numLeft + Math.round(numW * 0.3), y: numTop - 3 }
          : { x: numLeft - 3, y: numCy };
      var gridTip = sideRoute
        ? { x: Math.max(gridBox.left + 18,
              Math.min(gridBox.right - 12, gridBox.cx)),
            y: gridBox.bottom + CALLOUT_GAP }
        : seat.kind === 'lane'
          ? { x: Math.max(gridBox.left + 18,
                Math.min(gridBox.right - 12, gridFrom.x - 24)),
              y: gridBox.bottom + CALLOUT_GAP }
          : { x: gridBox.right + CALLOUT_GAP, y: gridBox.cy };
      arc(calloutBowedArc(gridFrom, gridTip));
    }
    function stopSongDance() {
      songDanceTimers.forEach(function (t) { root.clearTimeout(t); });
      songDanceTimers = [];
      songDanceCars = null;
      songActiveSnap = null;
      songDanceActive = false;
      if (songBoxFrame !== null) { root.cancelAnimationFrame(songBoxFrame); songBoxFrame = null; }
      releaseTenEmphasis();
      clearSongTenBox();
      songCueClaims.clear();
      doc.querySelectorAll('.' + SONG_CUE_CLASSES.join(', .')).forEach(function (n) {
        n.classList.remove.apply(n.classList, SONG_CUE_CLASSES);
      });
    }
    /* The car groups are snapshotted ONCE when a piece (or
     * the full song) starts — never re-resolved at cue time.
     * anchors() reads the CURRENT board, and once the move
     * begins the groups' membership changes: re-resolving
     * "the selected cars" mid-piece caught a remainder car
     * that was never part of the lyric's moment (Matt's
     * stray dancer, 2026-12-28). Only the units the moment
     * involves may move. Each group's circled side number —
     * the .bignum seated with its objects — is snapshotted
     * with the group and shares its motion: car and the
     * number that represents it move in unison (Matt). The
     * numerals that fly across the screen
     * (.power-ten-flight-num) are a different element and
     * are never part of this unison. */
    var songDanceCars = null;
    var songDanceKind = null;
    /* The question-2 piece's snapshot, kept for the Speak
     * replay: by the time the full song plays, the board is
     * the completed state and anchors() resolves against it
     * — in subtraction the taken cars have left the left
     * grid, so a fresh snapshot's "anchor cars" are the
     * ANSWER cars, and the end-line emphasis landed on a
     * non-ten (Matt, 2026-12-29). The ten the song means is
     * the one question 2's piece snapshotted before its
     * move; those elements are what Speak must re-emphasise. */
    var songFinalSnap = null;
    /* The ten this lesson completed, captured at question
     * 1's completion beat (where the lesson itself boxes it
     * green): the settled state's ten outline is drawn from
     * it when no song snapshot exists (reduced motion, or a
     * completion the dance never ran for). */
    var completionTenAnchor = [];
    /* Question 1's piece snapshot, likewise persisted: the
     * full song replays BOTH questions, and every cue must
     * resolve against the snapshot of the question it
     * belongs to — the stabilised replay (Matt, 2026-12-29)
     * never re-resolves the completed board, whose groups
     * have all moved on. songActiveSnap is the snapshot the
     * cue currently firing resolves against. */
    var songSnap1 = null;
    var songActiveSnap = null;
    function snapshotCars() {
      var snap = { selected: [], remainder: [], base: [], final: [], anchor: [],
        selectedNum: null, remainderNum: null, baseNum: null };
      try {
        var A = anchors();
        snap.selected = (A.selectedCars && challenge)
          ? (A.selectedCars(challenge.distance, 0) || []) : [];
        snap.remainder = A.remainderCars || [];
        snap.base = A.baseCars || [];
        snap.final = A.finalCars || [];
        snap.anchor = A.anchorCars || [];
      } catch (e) { /* presentation only */ }
      function sideNum(list) {
        for (var i = 0; i < list.length; i++) {
          var side = list[i] && list[i].closest ? list[i].closest('.side') : null;
          var n = side ? side.querySelector('.bignum') : null;
          if (n) return n;
        }
        return null;
      }
      snap.selectedNum = sideNum(snap.selected);
      snap.remainderNum = sideNum(snap.remainder);
      snap.baseNum = sideNum(snap.base);
      return snap;
    }
    /* Cue targets, resolved from the piece-start snapshot
     * for the cars and live for the panel/equation (stable
     * nodes). This is the #220 choreography Matt called
     * "definitely good" and "100% in line with the music",
     * with ONE fix (2026-12-28, his biggest thing): the car
     * groups are frozen when the piece starts — the shipped
     * #220 code re-resolved them at cue time, when the move
     * had already changed group membership, and a car from
     * the remainder group (in 9+7: the sixth card, first
     * past the boundary of five) got caught in the dance —
     * and at the split the remainder group does not dance
     * at all: only the separating part moves. A superimposed
     * story-motion layer (split/fuse swings per entity) was
     * tried in #222 and REVERTED the same day on Matt's
     * verdict that it destabilized the synchronization he
     * valued; this resolver is the step back, stray fix
     * kept. */
    function songCueTargets(move, finalTen) {
      var els = [];
      var snap = songActiveSnap || songDanceCars || { selected: [], remainder: [], base: [], final: [], anchor: [] };
      function add(sel) {
        var n = panel.querySelector(sel);
        if (n) els.push(n);
      }
      function anchorEl(key) {
        try { return anchors()[key] || null; } catch (e) { return null; }
      }
      function addEq(key) {
        var n = anchorEl(key);
        if (n) els.push(n);
      }
      function push(list) {
        (list || []).forEach(function (n) { if (n) els.push(n); });
      }
      if (move === 'split') {
        add('.power-ten-operand');
        add('.power-ten-parts [data-part="0"]');
        add('.power-ten-parts [data-part="1"]');
        addEq('eqOperand');
        push(snap.selected);
        /* The remainder (the six in 9+7) stays still: it is
         * not separating, and its head card read as a stray
         * dancer beside the detaching part. */
      } else if (move === 'part') {
        add('.power-ten-bridge .power-ten-base');
        add('.power-ten-bridge [data-part="0"]');
        add('.power-ten-anchor');
        addEq('eqBase');
        addEq('eqOperand');
        push(snap.selected);
        push(snap.base);
      } else if (move === 'ten' && finalTen) {
        /* The final line ("We did it, hooray, a ten!"): by
         * then the lesson's emphasis has moved on to the rest
         * and the answer, and the ten itself — in subtraction
         * a ten the taken part has since split — no longer
         * reads as a ten while the song says it is one (Matt,
         * 2026-12-29). Re-emphasise the ACTUAL ten, both
         * representations, methods stacked: the two anchor
         * digits dance AND glow green, the ten cars dance,
         * and startSongDance boxes the ten cars green (the
         * sanctioned ten colour and the lesson's own tenbox)
         * for the length of the line. Nothing else about the
         * choreography changes; the transfer ten above keeps
         * the settled targets. */
        var pairs = [];
        ['.power-ten-anchor', '.power-ten-anchor-2'].forEach(function (sel) {
          var n = panel.querySelector(sel);
          if (!n) return;
          pairs.push([n, 'song-cue-ten-glow']);
          pairs.push([n, 'song-cue-dance']);
        });
        push(finalTenAnchor(songDanceKind, songActiveSnap));
        els.forEach(function (n) { pairs.push([n, 'song-cue-dance']); });
        return pairs;
      } else if (move === 'ten') {
        add('.power-ten-anchor');
        add('.power-ten-anchor-2');
        addEq('eqBase');
      } else if (move === 'rest') {
        add('.power-ten-anchor-2');
        add('.power-ten-remainder [data-part="1"]');
        add('.power-ten-result');
        push(snap.remainder);
        push(snap.base);
      } else if (move === 'done') {
        add('.power-ten-result');
        addEq('eqResult');
      }
      return els.map(function (el) { return [el, 'song-cue-dance']; });
    }
    /* The ten the final line means: for the Speak replay,
     * question 2's persisted snapshot (the completed board's
     * own resolution names the answer in subtraction); for a
     * piece, the piece's own snapshot. */
    function finalTenAnchor(kind, cueSnap) {
      /* In the replay, "the ten" is always the completed
       * ten (question 2's snapshot): question 1's own
       * snapshot predates its flight, so in addition its
       * anchor is the nine — one car short of the ten its
       * closing line celebrates. The pieces keep their own
       * snapshot's anchor. */
      if (kind === 'song' && songFinalSnap && songFinalSnap.anchor.length) {
        return focalTenCars(songFinalSnap.anchor);
      }
      if (cueSnap && cueSnap.anchor.length) return focalTenCars(cueSnap.anchor);
      return songDanceCars ? focalTenCars(songDanceCars.anchor) : [];
    }
    /* While the song's final emphasis holds, it is the ONLY
     * emphasis (Matt, 2026-12-29): the settled blue box
     * around the answer and the result digits' standing
     * prominence otherwise keep pointing at the answer after
     * "hooray, a ten!" — the answer has had its moments
     * ('done', the completion); the held moment belongs to
     * the ten alone, in addition and in subtraction alike,
     * where the split ten needs the stage to itself. The
     * final box is hidden (syncFinalBox honours the flag,
     * so a mid-song reframe cannot resurrect it) and the
     * result digits dim; stopSongDance releases both. */
    var finalBoxHeld = false;
    var tenHoldDimmed = null;
    function holdTenEmphasis() {
      finalBoxHeld = true;
      if (finalBox) finalBox.hidden = true;
      queueFinalBox();
      if (tenHoldDimmed) return;
      tenHoldDimmed = [];
      var targets = [];
      var res = panel.querySelector('.power-ten-result');
      if (res) targets.push(res);
      try { var eq = anchors().eqResult; if (eq) targets.push(eq); } catch (e) {}
      targets.forEach(function (el) {
        tenHoldDimmed.push([el, el.style.opacity]);
        el.style.opacity = '0.35';
      });
    }
    function releaseTenEmphasis() {
      if (finalBoxHeld) { finalBoxHeld = false; queueFinalBox(); }
      if (!tenHoldDimmed) return;
      tenHoldDimmed.forEach(function (pair) {
        try { pair[0].style.opacity = pair[1]; } catch (e) { /* rebuilt */ }
      });
      tenHoldDimmed = null;
    }
    function fireSongCue(cue, isFinalTen, kind, cueSnap, isTenMoment, cueState) {
      songActiveSnap = cueSnap || null;
      var seq = ++songCueSeq;
      if (cueState) cueState.seq = seq;
      var byEl = new Map();
      songCueTargets(cue[1], isTenMoment).forEach(function (pair) {
        if (!byEl.has(pair[0])) byEl.set(pair[0], []);
        byEl.get(pair[0]).push(pair[1]);
      });
      byEl.forEach(function (classes, el) {
        songCueClaims.set(el, seq);
        el.classList.remove.apply(el.classList, SONG_CUE_CLASSES);
        void el.offsetWidth;
        classes.forEach(function (cl) { el.classList.add(cl); });
      });
      var anchor = isTenMoment ? finalTenAnchor(kind, cueSnap) : [];
      if (isFinalTen && kind === 'song') holdTenEmphasis();
      if (isTenMoment && anchor.length) {
        if (kind === 'song') sweepStrayTenBoxes();
        drawSongTenBox(anchor);
      }
    }
    function clearSongCue(cue, isTenMoment, cueSnap, cueState) {
      songActiveSnap = cueSnap || null;
      songCueTargets(cue[1], isTenMoment).forEach(function (pair) {
        if (cueState && songCueClaims.get(pair[0]) !== cueState.seq) return;
        pair[0].classList.remove(pair[1]);
      });
      if (isTenMoment) clearSongTenBox();
    }
    function startSongDance(kind) {
      stopSongDance();
      if (reduced() || !hooks.song || !hooks.song.cues) return;
      var cues = hooks.song.cues(kind);
      if (!cues || !cues.length) return;
      songDanceKind = kind;
      songDanceCars = snapshotCars();
      if (kind === 'question1') songSnap1 = songDanceCars;
      if (kind === 'question2') songFinalSnap = songDanceCars;
      /* The song's cues belong half to question 1, half to
       * question 2 (the derived list is sorted by slice
       * time, and the slices do not overlap): each cue
       * carries its own question's snapshot into the fire
       * and the cleanup, so the replay resolves exactly as
       * the pieces did — never against the finished board. */
      var q1Count = -1;
      if (kind === 'song') {
        var q1Cues = hooks.song.cues('question1');
        if (q1Cues) q1Count = q1Cues.length;
      }
      if (kind === 'song') engageSongHold();
      songDanceActive = true;
      startSongBoxLoop();
      /* The end-line ten (question2's last cue, and the full
       * song's) gets the re-emphasis treatment; question1's
       * tens keep the settled targets. */
      var finalTenIdx = -1;
      if (kind !== 'question1') {
        cues.forEach(function (cue, i) { if (cue[1] === 'ten') finalTenIdx = i; });
      }
      cues.forEach(function (cue, idx) {
        scheduleSongCue(cue, idx, kind, finalTenIdx, q1Count);
      });
    }
    function scheduleSongCue(cue, idx, kind, finalTenIdx, q1Count) {
      var isFinalTen = idx === finalTenIdx;
      /* The song celebrates the ten TWICE (Matt, 2026-12-29):
       * each question's closing 'ten' cue is a ten moment —
       * the first highlights the ten its question made, the
       * second re-emphasises it as the persistent final.
       * In the pieces the closing cue is simply the final. */
      var isTenMoment = isFinalTen ||
        (kind === 'song' && q1Count > 0 && idx === q1Count - 1);
      var cueSnap = kind === 'song'
        ? (q1Count >= 0 && idx < q1Count ? (songSnap1 || songDanceCars) : (songFinalSnap || songDanceCars))
        : songDanceCars;
      var cueState = { seq: 0 };
      songDanceTimers.push(root.setTimeout(function () {
        fireSongCue(cue, isFinalTen, kind, cueSnap, isTenMoment, cueState);
      }, Math.round(cue[0] * 1000)));
      /* The full song's final emphasis PERSISTS (Matt,
       * 2026-12-29): the lesson is complete and still, so
       * the glow and the tenbox stay on the ten until the
       * dance is stopped (dismiss, next lesson, a replay)
       * — a 1.25s flash can be too quick for a child to
       * find. The pieces keep their transient beat: their
       * lesson is still moving. stopSongDance strips the
       * classes and the box, so nothing outlives the view. */
      if (!(isFinalTen && kind === 'song')) {
        songDanceTimers.push(root.setTimeout(function () {
          clearSongCue(cue, isTenMoment, cueSnap, cueState);
        }, Math.round(cue[0] * 1000) + 1250));
      }
    }
    /* Park the speak button: any pending restart cancelled,
     * the button hidden and back in the title row. The banner
     * is a shared container and outlives the lesson — the
     * button must never ride it into another view (the
     * pattern view above all, the inverse Speak's presence
     * gate's twin concern, answered here at the lesson's own
     * lifecycle points): a new lesson starting, a clear, and
     * the review advance that hands the page to the pattern
     * view. */
    function parkSpeak() {
      stopSongDance();
      if (!speakBtn) return;
      speakBtn.hidden = true;
      var title = panel.querySelector('.power-ten-title');
      if (title && speakBtn.parentNode !== title) {
        title.appendChild(speakBtn);
      }
    }
    /* Persistent earned markers: one slot per Power question in
     * the title's right corner. A correct piece fills its slot
     * (gold, then purple) and it STAYS for the rest of the lesson
     * — the celebration pops, the record remains. Reset on every
     * new lesson and on clear; a wrong/retry tap earns nothing
     * (advance only runs on a correct answer). */
    var microWin = doc.createElement('span');
    microWin.className = 'power-ten-micro-win';
    microWin.setAttribute('aria-hidden', 'true');
    microWin.dataset.earned = '0';
    microWin.innerHTML = [0, 1].map(function (i) {
      return '<span class="power-ten-marker" data-marker="' + i + '">' +
        iconHtml('celebrations/star') + iconHtml('controls/check') + '</span>';
    }).join('');
    panel.querySelector('.power-ten-title').appendChild(microWin);
    function resetMarkers() {
      microWin.dataset.earned = '0';
      microWin.querySelectorAll('.power-ten-marker').forEach(function (m) {
        m.classList.remove('earned', 'pop');
      });
    }
    function earnMarker(index) {
      var marker = microWin.querySelector('[data-marker="' + index + '"]');
      if (!marker || marker.classList.contains('earned')) return;
      marker.classList.add('earned');
      microWin.dataset.earned =
        String(microWin.querySelectorAll('.power-ten-marker.earned').length);
      marker.classList.remove('pop');
      void marker.offsetWidth;
      marker.classList.add('pop');
    }

    /* Little Treasures artwork: every stamp, tile and control in
     * this module renders the supplied local SVG (sprite injected
     * by little-treasures.js), never a native emoji. When the
     * sprite artwork is unavailable, the stamp renders the shared
     * self-contained fallback artwork (celebration-fallback.js,
     * the exact stamp inlined from the same sources); the compact
     * reserve below covers that module's own absence. A stamp is
     * never an emoji, a text glyph or a blank. */
    function iconHtml(name, className) {
      var LT = root.LittleTreasures;
      if (!LT || !LT.has(name)) return '';
      /* Registry membership is not proof of artwork: a subset
       * can be registered while its sprite never injected, or
       * one symbol can be missing from the sprite. Only a symbol
       * actually in the document counts as available. */
      var symbolId = 'lt-' + String(name).replace(/\//g, '-');
      if (doc && doc.getElementById && !doc.getElementById(symbolId)) {
        return '';
      }
      return LT.html(name, className);
    }
    var STAMP_ICONS = { star: 'victories/star',
      regroup: 'victories/regroup', hundred: 'victories/hundred',
      power: 'victories/power', transfer: 'victories/transfer',
      chest: 'victories/chest', shell: 'victories/shell',
      pattern: 'victories/pattern', outward: 'victories/outward',
      inverse: 'victories/inverse' };
    var FALLBACK_STAMP_SVG = '<svg class="stamp-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><linearGradient id="g-pt" x1=".18" y1="0" x2=".84" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#fff6b7"/><stop offset=".55" stop-color="#ffc647"/><stop offset="1" stop-color="#ed8d1a"/></linearGradient></defs><path d="M32 6 C34 6 35.1 7.8 36.6 11.2 L42.4 23.2 55.8 25.1 C61.3 25.9 61.9 29.9 57.8 33.7 L48 43 50.5 56.1 C51.5 61.1 47.9 63 43.4 60.5 L32 54.1 20.6 60.5 C16.1 63 12.5 61.1 13.5 56.1 L16 43 6.2 33.7 C2.1 29.9 2.7 25.9 8.2 25.1 L21.6 23.2 27.4 11.2 C28.9 7.8 30 6 32 6Z" transform="translate(0 -2) scale(1 .96)" fill="url(#g-pt)" stroke="#955015" stroke-width="2.7" stroke-linejoin="round"/><path d="M12 29 25 27 31 14" fill="none" stroke="#fffce0" stroke-width="3.4" stroke-linecap="round" opacity=".93"/><path d="M20 52 32 46 44 52" fill="none" stroke="#df8b23" stroke-width="2.3" stroke-linecap="round" opacity=".65"/><ellipse cx="24.9" cy="35" rx="4.05" ry="5.05" fill="#623421"/><ellipse cx="39.1" cy="35" rx="4.05" ry="5.05" fill="#623421"/><ellipse cx="23.6" cy="33.3" rx="1.5" ry="1.7" fill="#fff9df"/><ellipse cx="37.8" cy="33.3" rx="1.5" ry="1.7" fill="#fff9df"/><circle cx="26.5" cy="37" r=".65" fill="#ffcb86"/><circle cx="40.7" cy="37" r=".65" fill="#ffcb86"/><ellipse cx="19.3" cy="41" rx="3.5" ry="2" fill="#f58b76" opacity=".79"/><ellipse cx="44.7" cy="41" rx="3.5" ry="2" fill="#f58b76" opacity=".79"/><path d="M28.2 42 Q32 46.7 35.8 42" fill="none" stroke="#733b22" stroke-width="2.35" stroke-linecap="round"/><path d="M16 27 24 25" stroke="#fffdf0" stroke-width="1.6" stroke-linecap="round" opacity=".55"/></svg>';
    var STAMP_LABELS = { outward: 'first step', inverse: 'inverse pair', star: 'star', regroup: 'ten-crossing', hundred: 'hundred-crossing',
      power: 'power bolt', transfer: 'transfer bolt', chest: 'treasure chest',
      shell: 'shell', pattern: 'pattern rosette' };
    /* The pattern-only bonus stamp: the supplied pattern rosette,
     * never used for an arithmetic win, so its arrival
     * unmistakably means "the pattern paid one extra". */
    function fillToken(token, stamp) {
      var name = gentle ? STAMP_ICONS.shell
        : (STAMP_ICONS[stamp] || STAMP_ICONS.star);
      var icon = iconHtml(name, 'stamp-icon');
      if (icon) { token.innerHTML = icon; return; }
      /* iconHtml trusts registry membership; a registered name
       * whose symbol never injected still renders blank, so the
       * fallback path is also the blank-art path. The token keeps
       * its exact data-stamp either way. */
      var exact = gentle ? 'shell'
        : (STAMP_ICONS[stamp] ? stamp : 'star');
      var FB = root.CelebrationFallback;
      token.innerHTML = FB && FB.stampSvg
        ? FB.stampSvg(exact, 'stamp-icon') : FALLBACK_STAMP_SVG;
    }
    /* Pattern Play icon artwork, with the never-blank rule: a
     * pattern element is a position in the child's pattern, so
     * it must ALWAYS show something. Core icons live in the
     * statically loaded quest subset, but seasonal icons live
     * in a lazy subset the seasonal loader registers only when
     * the pack activates (holiday-effects.js) — a pattern that
     * renders before activation, after a failed load, or after
     * the season turns (the loader unregisters the old subset)
     * would otherwise draw an EMPTY token: a hole in the
     * pattern where her icon belongs (device report,
     * 2026-12-27). So a pattern icon whose artwork is not in
     * the document right now renders the shared fallback
     * artwork — the same smiling-star chain fillToken uses for
     * an unavailable stamp — while the element keeps the true
     * icon in dataset.icon, and the data-holiday observer
     * below re-renders the surface the moment the pack lands,
     * so the real artwork replaces the fallback. A pattern
     * element is never blank and never an emoji or text glyph. */
    function patternIconHtml(icon, className) {
      var html = iconHtml(icon, className);
      if (html) return html;
      var FB = root.CelebrationFallback;
      return FB && FB.stampSvg
        ? FB.stampSvg('star', className || 'stamp-icon')
        : FALLBACK_STAMP_SVG;
    }
    function tokenEl(stamp, extraClass, eventId) {
      var token = doc.createElement('span');
      token.className = 'victory-token stamp-' + stamp + (extraClass ? ' ' + extraClass : '');
      token.dataset.stamp = stamp;
      if (eventId) token.dataset.eventId = eventId;
      fillToken(token, stamp);
      return token;
    }
    /* A forced step (Power offered / transfer next) pauses the
     * pattern: no invitation examples, future holes, fork or
     * preview — only the earned sequence, visibly paused below
     * the banked tray — because the forced win banks separately
     * and was never chosen as a pattern stamp. The attempt
     * freezes and resumes unchanged afterwards. */
    function forcedContext() {
      return !!(session.journey.obligation || (session.journey.reservation && !session.journey.active));
    }
    function denomEl(size) {
      var el = doc.createElement('span');
      var legacy = size === 100 ? ' victory-hundred' : size === 10 ? ' victory-ten-bar'
        : size === 50 ? ' victory-fifty-bar' : size === 5 ? ' victory-five-bar' : ' victory-one';
      el.className = 'victory-denom denom-' + size + legacy;
      el.dataset.denomination = size;
      /* The supplied quantity tile carries its numeral in the
       * artwork; the clipped text keeps the value machine-readable
       * and the aria-label below names it for assistive tech. A
       * single crossing stamp (bridge/crown art, worth one) can
       * never be mistaken for this tile. */
      el.innerHTML = (size === 1 ? '' :
        iconHtml('victories/quantity-' + size, 'denom-icon')) +
        '<span class="denom-text">' + size + '</span>';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', size + ' collected victories');
      return el;
    }
    function activeTokenButton(event) {
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'victory-token pattern-token stamp-' + event.stamp +
        (eraserArmed ? ' erasable' : '');
      button.dataset.stamp = event.stamp;
      button.dataset.eventId = event.id;
      button.setAttribute('aria-label', (STAMP_LABELS[event.stamp] || event.stamp) + ' stamp' +
        (eraserArmed ? ', tap to pick it up and collect it' : ''));
      /* One tab stop for the eraser; stamps join the tab order
       * only while it is armed. */
      button.tabIndex = eraserArmed ? 0 : -1;
      fillToken(button, event.stamp);
      button.addEventListener('click', function () { onPatternToken(event.id, button); });
      return button;
    }
    function emptySlot(inactive) {
      var slot = doc.createElement('span');
      slot.className = 'pattern-empty' + (inactive ? ' inactive' : '');
      slot.dataset.empty = '1';
      slot.setAttribute('aria-hidden', 'true');
      slot.innerHTML = iconHtml('victories/empty-slot', 'empty-icon');
      return slot;
    }
    /* Pending-stamp preview: the stamp the child just chose,
     * shown translucent inside the exact next hole it will fill,
     * so continuity includes the problem being solved right now
     * (bridge-star | bridge-star, click bridge -> the bridge is
     * visibly filling the first continuation position). It is
     * presentation only: no ledger event, no victory yet. It
     * shows only while that chosen problem is in progress (no
     * planned choices on offer), never for a forced Power or
     * transfer step (no choice was made), and never during a
     * completion beat (the pending choice is already consumed).
     * The Super chest preview is contingent: peeking dissolves
     * it (see assist) and the fallback win banks as before. */
    function pendingPreviewInfo() {
      if (gentle || !PV || !patternEnabled() || completionShown || discoveryShown ||
          forcedContext() || plannedChoices) return null;
      var pending = session.pattern && session.pattern.pendingChoice;
      if (!pending || ['star', 'regroup', 'chest'].indexOf(pending.stamp) === -1) {
        return null;
      }
      return { stamp: pending.stamp,
        contingent: pending.mode === 'super' || pending.stamp === 'chest' };
    }
    function pendingPreviewEl(preview) {
      var el = tokenEl(preview.stamp, 'pattern-pending-preview' +
        (preview.contingent ? ' contingent' : ''));
      el.dataset.pendingPreview = preview.stamp;
      el.dataset.contingent = preview.contingent ? 'true' : 'false';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', (STAMP_LABELS[preview.stamp] ||
        preview.stamp) + ' stamp filling the next position' +
        (preview.contingent
          ? ' if solved without peeking, not earned yet'
          : ', not earned yet'));
      return el;
    }
    /* The future positions after the earned sequence: the pending
     * preview occupies the first one, neutral holes fill the rest.
     * Total positions never grows just because a preview exists —
     * it replaces the hole it is about to fill. */
    function futureElements(preview, total, inactive) {
      var elements = [];
      var count = Math.max(0, total || 0);
      if (preview && count > 0) {
        elements.push(pendingPreviewEl(preview));
        count--;
      }
      for (var i = 0; i < count; i++) elements.push(emptySlot(inactive));
      return elements;
    }
    /* Group a developing sequence into repeating units of the
     * core length: earned stamps, the pending preview and the
     * holes that complete the current unit share ONE unit
     * grouping, so a partial continuation reads as an incomplete
     * couple — (bridge \u25a1), (bridge preview \u25a1),
     * (earned bridge + star preview) — never a singular stamp
     * followed by a separate couple of holes. Extra trailing
     * holes beyond the current unit sit outside the grouping as
     * plain future slots, distinct from the hole that completes
     * the unit, without revealing any missing stamp. */
    function sequenceUnitEls(coreLength, earnedEvents, futureEls, anchorIndex) {
      var positions = earnedEvents.map(function (e) {
        return { el: activeTokenButton(e), stamp: e.stamp, hole: false };
      }).concat(futureEls.map(function (el) {
        return { el: el, stamp: el.dataset.stamp || null,
          hole: !!el.dataset.empty };
      }));
      var out = [];
      var size = Math.max(1, coreLength || 2);
      /* Phase-anchor grouping to the fresh-unit boundary: chunks
       * end at the anchor and continue in core-length units after
       * it, so an unrelated prefix cannot shift unit boundaries. */
      var firstLength = typeof anchorIndex === 'number'
        ? ((anchorIndex % size) || size) : size;
      for (var start = 0; start < positions.length;) {
        var chunkLength = start === 0 ? firstLength : size;
        var chunk = positions.slice(start, start + chunkLength);
        start += chunk.length;
        var onlyHoles = chunk.every(function (pos) { return pos.hole; });
        if (onlyHoles && chunk.length < size) {
          var trailing = doc.createElement('span');
          trailing.className = 'pattern-future pattern-trailing-future';
          trailing.dataset.trailingFuture = String(chunk.length);
          chunk.forEach(function (pos) { trailing.appendChild(pos.el); });
          out.push(trailing);
          continue;
        }
        var incomplete = chunk.some(function (pos) {
            return pos.hole || pos.el.dataset.pendingPreview;
          }) && chunk.some(function (pos) { return !pos.hole; });
        var unit = unitEl(chunk.map(function (pos) {
          return pos.stamp || '\u25a1';
        }), chunk.map(function (pos) { return pos.el; }),
          'continuation-unit pattern-sequence-chunk' +
          (incomplete ? ' incomplete-unit' : ''));
        if (incomplete) unit.dataset.incompleteUnit = 'true';
        out.push(unit);
      }
      return out;
    }
    /* One repeating unit. Grouping is whitespace-first: tight gaps
     * inside a genuine run of identical adjacent stamps, wider
     * gaps between positions, much wider gaps between units (CSS).
     * Only actual earned/example runs are subgrouped — an empty
     * slot never joins a subgroup, so the empty continuation unit
     * cannot encode the answer's internal structure. */
    function unitEl(core, elements, extraClass) {
      var unit = doc.createElement('span');
      unit.className = 'pattern-unit' + (extraClass ? ' ' + extraClass : '');
      var i = 0;
      while (i < core.length) {
        var j = i + 1;
        while (j < core.length && core[j] === core[i]) j++;
        var run = elements.slice(i, j);
        var groupable = j - i >= 2 && run.every(function (el) {
          return el && !el.dataset.empty;
        });
        if (groupable) {
          var subgroup = doc.createElement('span');
          subgroup.className = 'pattern-subgroup';
          run.forEach(function (el) { subgroup.appendChild(el); });
          unit.appendChild(subgroup);
        } else {
          run.forEach(function (el) { if (el) unit.appendChild(el); });
        }
        i = j;
      }
      return unit;
    }
    function bonusTargetEl() {
      var target = tokenEl('pattern', 'pattern-bonus-target');
      target.setAttribute('aria-hidden', 'true');
      return target;
    }
    /* The bonus target rides with the continuation unit's row, so
     * it is never wrapped away as an orphan. */
    function bonusWrapEl() {
      var wrap = doc.createElement('span');
      wrap.className = 'pattern-bonus-wrap';
      var arrow = doc.createElement('span');
      arrow.className = 'pattern-arrow';
      arrow.innerHTML = iconHtml('controls/arrow-right',
        'pattern-arrow-icon');
      arrow.setAttribute('aria-hidden', 'true');
      wrap.appendChild(arrow);
      wrap.appendChild(bonusTargetEl());
      return wrap;
    }
    function unitRowEl(unit, withBonus) {
      var row = doc.createElement('div');
      row.className = 'pattern-unit-row';
      row.appendChild(unit);
      if (withBonus) row.appendChild(bonusWrapEl());
      return row;
    }
    /* Discovery structure: the first two complete units enclosed
     * as one discovered object — a static grouping enclosure so
     * the accounting reads clearly (no shake, no rosette — the
     * pattern is recognized, not yet paid). The enclosure is
     * never celebrated here: the pattern dances once, on the
     * celebration stage, so dataset.celebrating stays 'false'. */
    function discoveryStructureEl(children) {
      var wrap = doc.createElement('div');
      wrap.className = 'pattern-discovery-structure';
      wrap.dataset.discovery = discoveryShown ? discoveryShown.key : '';
      wrap.dataset.celebrating = 'false';
      children.forEach(function (child) { wrap.appendChild(child); });
      return wrap;
    }
    function rawTokensEl(events, extraClass) {
      var row = doc.createElement('div');
      row.className = 'pattern-raw' + (extraClass ? ' ' + extraClass : '');
      events.forEach(function (e) { row.appendChild(activeTokenButton(e)); });
      return row;
    }
    /* Pattern pickup: the mitten gently pinches a stamp and
     * collects it — the win is kept, only its place changes.
     * (Internal names still say eraser; nothing user-facing does,
     * and nothing is ever deleted.) */
    function eraserEl() {
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'pattern-eraser pattern-pickup' +
        (eraserArmed ? ' armed' : '');
      button.setAttribute('aria-pressed', eraserArmed ? 'true' : 'false');
      button.setAttribute('aria-label', eraserArmed
        ? 'Undo ready: tap a stamp to undo it and collect it, or tap Undo again to put the mitten down'
        : 'Undo: tap a stamp to undo it and collect it');
      button.innerHTML = iconHtml('controls/pattern-pickup-mitten',
        'pickup-icon') +
        '<span class="undo-label" aria-hidden="true">Undo</span>';
      button.addEventListener('click', function () { setEraserArmed(!eraserArmed); });
      return button;
    }
    /* Render the active pattern area from the ONE derived
     * presentation state (see PV.derivePresentation). This view
     * never decides visibility on its own: fork, bonus target,
     * empty slots, examples, grouping and eraser all come from
     * that state, which was derived from the actual planned
     * choices. A unit is atomic — never split across rows; long
     * cores stack as three left-aligned rows with matching
     * columns instead of shrinking to tiny icons. */
    /* ---- Pattern Play rendering (2026-12-25 rework) ----
     * The display model is Matt's approved final wireframe
     * (2026-12-25): ONE row that reads left to right. Dashed
     * icons only ever sit BEFORE the child's solid icons —
     * the given pattern's unit twice, intact, or one copy of
     * the child's own/emerging unit (PP.preceding) — and a
     * pick never fills or overwrites a shown slot: it
     * CONTINUES the pattern, standing solid after it. An
     * empty circle waits where the next pick will land
     * (pattern screen only, while a pick is due or a redo is
     * pending). NOTHING renders after the newest pick or
     * after that circle.
     * Timing is the STASH model (decision B): at the pattern
     * step the child selects the symbol for the exercise she
     * is about to do. The selection renders exactly as a
     * pick — solid at the end of the row, enlarged, wearing
     * the green ring iff it is the phase-correct continuation
     * of the given pattern (PP.stashCorrect) — but it is
     * PENDING: during the exercise the strip shows it inside
     * the circle at the end of the row, and it lands (solid,
     * plain, at normal size — its moment has passed) only
     * when that exercise completes. There is no discovery
     * banner and no extra mini-icon row: the row itself is
     * the whole story.
     * ONE button lives under the pattern: the pickup mitten
     * labelled Undo, or — while a redo is pending — a Redo
     * button whose face is the up-arrow with the removed icon
     * overlapping it, centred under the blank circle. It sits
     * in its own row between the pattern and the palette,
     * centred under the icon (or circle) it acts on. On the
     * mid-exercise strip the same button appears under the
     * strip's pattern row.
     * Nothing here ever touches the rewards counter:
     * selections, Undo and Redo are pattern edits, and the
     * counter moves at complete() — the stashed symbol is
     * the face that flies for that +1, never an extra count. */
    function patternPlayToken(icon, extraClass) {
      var token = doc.createElement('span');
      token.className = 'pattern-play-token' + (extraClass ? ' ' + extraClass : '');
      token.innerHTML = patternIconHtml(icon);
      token.dataset.icon = icon;
      return token;
    }
    /* The empty circle: the slot the next pick lands in,
     * shown before the pick is made — and shown blank again
     * after an Undo, while the redo is pending. It is a slot,
     * not a ghost icon: a plain round outline, token-sized,
     * never tappable. */
    function patternPlaySlot() {
      var slot = doc.createElement('span');
      slot.className = 'pattern-play-token pattern-play-slot';
      slot.setAttribute('aria-hidden', 'true');
      return slot;
    }
    function patternPlayLabel(view) {
      var label = 'Pattern';
      if (view.proposal) {
        label += ': ' + (view.path === 'own' ? 'your pattern, ' : '') +
          'repeating ' + view.proposal.core.map(function (icon) {
            return PP.PALETTE_LABELS[icon] || icon;
          }).join(', ');
        if (view.reps >= 1) label += ', repeated ' + view.reps + ' times';
      } else if (view.exploring) {
        label += ': keep going, make a pattern';
      }
      return label;
    }
    function renderPatternPlayArea(presentation) {
      var play = patternPlayState();
      if (!play) return false;
      var view = PP.analyze(play);
      var visit = patternVisitActive();
      var area = doc.createElement('div');
      area.className = 'pattern-active pattern-play';
      area.dataset.context = 'pattern-play';
      area.setAttribute('role', 'group');
      area.dataset.path = view.path;
      area.dataset.exploring = view.exploring ? 'true' : 'false';
      area.dataset.reps = String(view.reps);
      area.dataset.cycles = String(view.completedCycles);
      var pickUsed = !!(patternVisitKey &&
        play.lastPickVisit === patternVisitKey);
      area.dataset.pickUsed = pickUsed ? 'true' : 'false';
      if (view.proposal) area.dataset.proposal = view.proposal.core.join(',');
      if (view.expectedNext) area.dataset.expectedNext = view.expectedNext;
      if (play.redoIcon) area.dataset.redoIcon = play.redoIcon;
      if (play.stash) area.dataset.stash = play.stash;
      if (play.stashHeld) area.dataset.stashHeld = play.stashHeld;
      area.setAttribute('aria-label', patternPlayLabel(view));
      var main = doc.createElement('div');
      main.className = 'pattern-main';
      area.appendChild(main);
      var seq = doc.createElement('div');
      seq.className = 'pattern-play-sequence';
      /* The preceding: dashed icons BEFORE the solids — the
       * pattern the picks are continuing. ONE computation
       * serves both surfaces: PP.preceding reads the
       * pattern state alone (its emerging reading covers
       * the displayed sequence — landed icons plus the
       * standing stash), so the pattern step and the
       * exercise strip always show the same preceding for
       * the same state. The surfaces differ only in their
       * presentation extras: at the step the stash stands
       * AS the newest solid (it fills the circle) with the
       * controls beneath; on the strip it sits inside its
       * pending circle, display-only. */
      var prec = PP.preceding(play);
      if (prec) {
        for (var u = 0; u < prec.repeats; u++) {
          seq.appendChild(unitEl(prec.core,
            prec.core.map(function (icon) {
              return patternPlayToken(icon, 'pattern-play-ghost');
            }), 'ghost-unit'));
        }
      }
      /* The solids: every placed icon, in order — the icons
       * before the current run flat, the run grouped into its
       * repetitions. With no current unit (exploring), the
       * prefix carries every placed icon: runLength is 0, so
       * the run starts at the first icon. (A flat re-render
       * of the same icons here used to draw the whole
       * sequence a second time — removed, regression-covered
       * in pattern-rework.test.cjs.) */
      var runStart = play.icons.length - view.runLength;
      if (runStart > 0) {
        var prefix = doc.createElement('span');
        prefix.className = 'pattern-raw pattern-prefix';
        play.icons.slice(0, runStart).forEach(function (icon) {
          prefix.appendChild(patternPlayToken(icon));
        });
        seq.appendChild(prefix);
      }
      if (view.proposal && view.runLength > 0) {
        var runIcons = play.icons.slice(runStart);
        for (var c = 0; c < runIcons.length; c += view.proposal.core.length) {
          var chunk = runIcons.slice(c, c + view.proposal.core.length);
          seq.appendChild(unitEl(chunk, chunk.map(function (icon) {
            return patternPlayToken(icon);
          }), 'play-unit'));
        }
      }
      /* The stash at the pattern step: the symbol chosen for
       * the exercise she is about to do renders exactly as a
       * fresh pick — solid in the circle's place at the end
       * of the row, enlarged (~1.4×, so the icon Undo would
       * set aside is unmistakable), ringed green iff it is
       * the phase-correct continuation of the given pattern.
       * It has NOT landed: nothing about it counts yet. */
      if (visit && play.stash) {
        var stashToken = patternPlayToken(play.stash);
        stashToken.classList.add('pattern-play-newest');
        if (PP.stashCorrect(play)) {
          stashToken.classList.add('pattern-play-correct');
        }
        seq.appendChild(stashToken);
      }
      /* The empty circle (pattern screen only): where the
       * pick will land, shown while a pick is due — and shown
       * blank again while a redo is pending (a landed redo,
       * or the cancelled stash), in the slot the undone icon
       * left. While a stash stands it fills the circle's
       * place; after the newest solid, nothing follows. */
      if (visit && !play.stash &&
          (play.stashHeld || play.redoIcon || !pickUsed)) {
        seq.appendChild(patternPlaySlot());
      }
      /* The pending stash on the strip: the stashed icon
       * sits INSIDE the circle at the end of the row — the
       * full icon, the circle's outline around it: what
       * she's working for. A cancelled stash (or an undone
       * landed icon) leaves the circle standing BLANK on the
       * strip too — the same display as the pattern screen.
       * The held icon itself is only ever offered back by
       * the Redo button at a pattern step; the strip is
       * display-only. Landed icons on the strip are never
       * enlarged or ringed — their moment was the pattern
       * step. */
      /* The strip is a direct transcription of the ONE
       * derived strip state (patternStripState, below):
       * which slot stands, which return face — if any —
       * sits beside it. The renderer asks no gate
       * questions of its own, so what it draws and what
       * the shelf's seat (shelfToStrip, reading the same
       * state) keeps can never diverge. */
      var stripState = visit ? null : patternStripState(play);
      if (!visit && stripState.slot === 'pending') {
        var pending = patternPlaySlot();
        pending.classList.add('pattern-play-pending');
        pending.innerHTML = patternIconHtml(play.stash,
          'pattern-play-pending-icon');
        seq.appendChild(pending);
        /* The fat-finger escape (Matt, 2026-12-27, approved
         * wireframe): while a stash stands, the strip row
         * carries ONE control — the SAME Undo button as the
         * pattern step (patternStripUndoButton reuses
         * patternUndoButton's face), sitting immediately to
         * the right of the stash circle on the row's own
         * centreline. It never edits in place: tapping it
         * re-opens the pattern visit for this exercise (see
         * onPatternStripUndo), where the palette and the
         * Redo arrow work exactly as they did on the first
         * visit. No palette and no control row ever render
         * on the strip. */
        if (stripState.returnFace === 'undo') {
          seq.appendChild(patternStripUndoButton(play));
        }
      } else if (!visit && stripState.slot === 'blank') {
        /* The blank circle: a held landed redo, a held
         * cancelled stash, or this exercise's unresolved
         * slot — the state derivation has already decided
         * which, and whether the Redo return stands beside
         * it. The return face exists only as a field of
         * that same state, so a circle can never render
         * with the wrong control, and a state whose slot
         * stands can never render as an empty row: on a
         * Power lesson, whose challenge closes the return
         * but not the display, the circle rides buttonless
         * (Matt's device report, 2026-12-31 — before the
         * derivation carried the display, the sequence
         * rendered empty there and the seated shelf stood
         * as a blank pale box). */
        seq.appendChild(patternPlaySlot());
        if (stripState.returnFace === 'redo') {
          seq.appendChild(patternStripRedoButton(play));
        }
      }
      /* Controls live ONLY at the pattern step (Matt,
       * 2026-12-25 15:43, device report on c61c064): the
       * pattern box on the exercise page is display-only —
       * the row and the stashed icon in its circle, no Undo,
       * no Redo, no reserved control row, so the box shrinks
       * to the row alone. Once she presses Next the stash is
       * committed: it lands on completion or stays pending
       * if the exercise is abandoned, and Undo/Redo wait for
       * the next pattern step. (This supersedes the same-day
       * amendment that put a strip Undo under the row.)
       * The 2026-12-27 amendment above narrows this by
       * exactly one control: the strip Undo that navigates
       * back to the pattern step. The 2026-12-30 amendment
       * completes the pair: the SAME seat, under the SAME
       * gates, carries a Redo return while the slot stands
       * unresolved — the two faces of one return, never two
       * controls. In-place editing on the exercise page
       * remains impossible — either button's whole action
       * is leaving for the step. */
      main.appendChild(seq);
      /* No discovery banner row (Matt, 2026-12-25): the
       * mini-icon row under the pattern read as stray
       * icons — a small shell and diamond floating under
       * the row, with the Undo button landing beneath
       * them. Discovery stays a model milestone only; the
       * row itself is the whole display. A COMPLETED
       * pattern is celebrated at its win, in the win
       * banner's celebration display (Matt, 2026-12-25
       * 17:49) — never as a row here: the pattern step
       * shows the fresh pattern alone, and the
       * exercise-page box stays display-only, row alone. */
      if (visit) main.appendChild(patternPlayControls(play, view, pickUsed));
      /* Content or nothing (Matt's pentagon report,
       * 2027-01-01, root-caused by the Shapes build): a
       * non-visit transcription with an EMPTY sequence —
       * the slot settled at a submit while the pattern
       * row still stands empty (no proposal, no icons,
       * no stash: a cycle's first exercise) — appends no
       * area at all. The shelf's CSS guard hides a shelf
       * with no pattern-active; appending a contentless
       * one defeated it, and the seated shelf stood as a
       * visible empty cream strip for the whole praise
       * and chant window until the party re-seated it. */
      if (!visit && !seq.childElementCount) return false;
      (shelf._building || shelf).appendChild(area);
      if (visit) positionPatternUndo(area, play);
      return true;
    }
    /* ONE button under the pattern, two modes (Matt,
     * 2026-12-25, final wireframe): as Undo it is the pickup
     * mitten — it removes the most recent icon, whose slot
     * returns to a blank empty circle. While that redo is
     * pending the button IS the redo: an up-arrow with the
     * removed icon overlapping it, labelled Redo, centred
     * under the blank circle; tapping it puts the icon back
     * and the button is Undo again. In Redo mode there is no
     * Undo on offer (the model refuses a second undo while a
     * redo is held), and a fresh pick discards the held icon
     * and returns the button to Undo. No confirmation exists
     * anywhere on this control — Undo itself is the safety
     * net. */
    /* The Redo face's per-icon placement (Matt, 2026-12-25,
     * art-directed): the held icon is composited LIVE over
     * the up-arrow — the two existing SVG assets layered by
     * the renderer, never a baked image — with each core
     * icon's size, centre height, horizontal offset and
     * slight rotation tuned individually for beauty. All
     * values are fractions of the arrow's height (the face
     * is square), so the composite renders identically at
     * any size, for every icon. Invariant for every entry
     * and the default: the icon's box stays below the
     * arrowhead (centre − size/2 ≥ 0.47 of the height — the
     * arrowhead occupies the top ~47%), so the arrowhead
     * and upper shaft are never covered and "up" reads
     * instantly. Icons without an entry (the seasonal
     * packs) use the default placement. */
    var PATTERN_REDO_PLACEMENTS = {
      'celebrations/star': { size: 0.500, centre: 0.745, dx: 0, rot: -6 },
      'celebrations/heart': { size: 0.493, centre: 0.750, dx: 0, rot: 0 },
      'celebrations/gem': { size: 0.500, centre: 0.745, dx: 0, rot: 0 },
      'worlds/shell': { size: 0.507, centre: 0.755, dx: 0, rot: 0 },
      'worlds/car': { size: 0.527, centre: 0.760, dx: -0.0133, rot: 0 },
      'worlds/rocket': { size: 0.487, centre: 0.735, dx: 0, rot: 0 },
      'worlds/dolphin': { size: 0.527, centre: 0.745, dx: 0.020, rot: -4 },
      'worlds/octopus': { size: 0.500, centre: 0.760, dx: 0, rot: 0 },
      'worlds/whale': { size: 0.520, centre: 0.755, dx: 0.0133, rot: 0 },
      'worlds/flame': { size: 0.487, centre: 0.765, dx: 0, rot: 0 }
    };
    var PATTERN_REDO_DEFAULT =
      { size: 0.49, centre: 0.75, dx: 0, rot: 0 };
    function patternRedoFace(redoIcon) {
      var place = PATTERN_REDO_PLACEMENTS[redoIcon] ||
        PATTERN_REDO_DEFAULT;
      var pct = function (fraction) {
        return String(Math.round(fraction * 10000) / 100) + '%';
      };
      return '<span class="pattern-play-redo-face">' +
        iconHtml('controls/arrow-up', 'pattern-play-arrow') +
        '<span class="pattern-play-redo-icon" style="' +
        'width:' + pct(place.size) + ';height:' + pct(place.size) +
        ';left:' + pct(0.5 + place.dx) +
        ';top:' + pct(place.centre) +
        ';transform:translate(-50%,-50%) rotate(' +
        place.rot + 'deg)">' +
        patternIconHtml(redoIcon, 'pattern-play-redo-glyph') + '</span>' +
        '</span>';
    }
    function patternUndoButton(play) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pattern-play-undo';
      /* Redo mode, two kinds of held icon: a cancelled stash
       * (the Redo arrow puts it back inside the circle) or an
       * undone landed placement (the arrow puts it back into
       * the row). The face is the same live composition
       * either way — the up-arrow plus the held icon itself. */
      var heldIcon = play.stashHeld || play.redoIcon;
      if (heldIcon) {
        btn.dataset.mode = 'redo';
        btn.innerHTML = patternRedoFace(heldIcon) +
          '<span class="pattern-play-undo-label">Redo</span>';
        btn.setAttribute('aria-label', 'Put back the ' +
          (PP.PALETTE_LABELS[heldIcon] || 'removed') + ' piece');
        btn.addEventListener('click', play.stashHeld
          ? onPatternStashRedo : onPatternRedo);
        return btn;
      }
      btn.dataset.mode = 'undo';
      btn.innerHTML = iconHtml('controls/pattern-pickup-mitten',
          'pattern-play-mitten') +
        '<span class="pattern-play-undo-label">Undo</span>';
      btn.disabled = !(play.stash || play.icons.length);
      btn.setAttribute('aria-label', play.stash
        ? 'Set aside the chosen pattern piece'
        : 'Undo the last pattern piece');
      btn.addEventListener('click', onPatternUndo);
      return btn;
    }
    /* The choosing palette, appended to the controls wrap:
     * the seasonal row first while a season is live, then the
     * core tray. Rendered only while she is choosing — see
     * patternPlayControls for the rule. includeSeasonal is the
     * palette gate's settled decision for this visit, never a
     * bare read of the holiday flag: an unsettled season
     * renders no tray at all (patternPaletteLoading stands in
     * its place), and a visit frozen core-only by the gate
     * keeps this row out even if the flag lands late. */
    function patternPaletteTray(wrap, includeSeasonal) {
      var tray = doc.createElement('div');
      tray.className = 'pattern-play-tray';
      tray.setAttribute('role', 'group');
      tray.setAttribute('aria-label', 'Pattern pieces');
      PP.PALETTE.forEach(function (icon) {
        tray.appendChild(patternPaletteButton(icon, false, false));
      });
      var seasonal = includeSeasonal
        ? (PP.SEASONAL[doc.body.dataset.holiday || ''] || []) : [];
      if (seasonal.length) {
        var row = doc.createElement('div');
        row.className = 'pattern-play-tray seasonal';
        row.dataset.season = doc.body.dataset.holiday;
        seasonal.forEach(function (icon) {
          row.appendChild(patternPaletteButton(icon, true, false));
        });
        wrap.appendChild(row);
      }
      wrap.appendChild(tray);
    }
    function patternPlayControls(play, view, pickUsed) {
      var wrap = doc.createElement('div');
      wrap.className = 'pattern-play-controls';
      /* The Undo row comes FIRST (Matt, 2026-12-25): between
       * the pattern and the palette, a little vertical space
       * above the palette buttons, centred under the last
       * placed icon's slot (positionPatternUndo). */
      var undoRow = doc.createElement('div');
      undoRow.className = 'pattern-play-undo-row';
      var undoBtn = patternUndoButton(play);
      /* Pattern screen only (Matt, 2026-12-25): the button
       * stays hidden until the child has made her selection
       * in THIS visit — or a redo is already pending on
       * arrival, in which case the button shows as Redo from
       * the start. Before that there is nothing this visit
       * to undo, and a live Undo over an untouched pattern
       * is noise. The button is visibility-hidden, never
       * display-none, so its row keeps exactly its height
       * and nothing shifts when it appears. (The mid-exercise
       * strip renders no controls at all — Matt, 2026-12-25
       * 15:43.) */
      var undoVisible = !!play.stash || !!play.stashHeld ||
        !!play.redoIcon;
      undoRow.dataset.undoVisible = undoVisible ? 'true' : 'false';
      if (!undoVisible) {
        undoBtn.style.visibility = 'hidden';
        undoBtn.disabled = true;
        undoBtn.tabIndex = -1;
        undoBtn.setAttribute('aria-hidden', 'true');
      }
      undoRow.appendChild(undoBtn);
      wrap.appendChild(undoRow);
      /* The palette exists only while she is choosing (Matt,
       * 2026-12-25): once her selection stands (the stash),
       * the palette stops rendering entirely — the screen is
       * the pattern row, the chosen icon, Undo and Next.
       * Undoing the selection returns to the choosing state:
       * the palette re-renders, live, alongside the Redo
       * arrow — she can choose a different symbol (which
       * discards the cancelled stash) or tap Redo to restore
       * the same one. Redoing the selection hides the palette
       * again. So whenever the tray renders, its buttons are
       * live: a rendered-but-spent palette never occurs. */
      if (!play.stash) {
        var decision = paletteGateDecision();
        if (decision === 'wait') wrap.appendChild(patternPaletteLoading());
        else patternPaletteTray(wrap, decision === 'full');
      }
      return wrap;
    }
    function patternPaletteButton(icon, seasonal, pickUsed) {
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'pattern-play-choice' + (seasonal ? ' seasonal' : '');
      button.innerHTML = patternIconHtml(icon);
      button.dataset.icon = icon;
      button.disabled = !!pickUsed;
      button.setAttribute('aria-label', PP.PALETTE_LABELS[icon] || icon);
      button.addEventListener('click', function () {
        onPatternPick(icon);
      });
      return button;
    }
    /* The selection (stash timing, decision B): the tapped
     * symbol is STASHED for the exercise she is about to do —
     * it renders in the circle's place at once, but nothing
     * counts and nothing lands until that exercise completes.
     * A selection made while a redo is held discards the held
     * icon for good (the model clears it as the new selection
     * stands): the button simply returns to Undo on the
     * re-render — the flip is the feedback. */
    function onPatternPick(icon) {
      if (!patternVisitActive()) return;
      /* A pick stops the visit's song (Matt, 2026-12-31):
       * kids need a reliable way to stop the music that
       * is not muting the whole app, and a pick is a tap
       * they know they can undo — so the pick is the
       * visit's quiet signal, here in the one pick handler
       * every Solve page's visit shares. The stop rides
       * the visit's own stop door (the transport fade
       * claims the visit's scope and spends any owed
       * attempt), so unpicking cannot restart the song
       * and no later beat of this visit revives it; the
       * next visit attempts fresh, as always. */
      stopVisitSong();
      patternPlayMutate(function (play) {
        return PP.stashPick(play, icon, patternVisitKey);
      });
      renderPatternSurface();
    }
    /* Undo is last-only by construction: the model pops exactly
     * the most recent placement. No confirmation, ever — Undo is
     * the safety net. It never touches the counter, the exercise,
     * its moves or its songs: the mutation is pattern-play state
     * only, and undo/redo never evaluate detection, so no
     * pattern milestone can fire mid-exercise (credit is
     * assessed only when a stash lands, at its exercise's
     * completion, on the sequence as it stands then). Live
     * ONLY at the pattern step (Matt, 2026-12-25 15:43):
     * the exercise page renders no pattern controls at all,
     * and this gate refuses the edit handlers anywhere else,
     * so a standing stash cannot be cancelled mid-exercise. */
    function patternEditLive() {
      return patternVisitActive();
    }
    function onPatternUndo() {
      if (!patternEditLive()) return;
      /* The newest thing is undone: a standing stash is set
       * aside (held for the Redo arrow — its circle stands
       * blank at the pattern step, and nothing will land for
       * its exercise unless it is restored); with no stash,
       * the last landed placement is removed and held the
       * same way. Neither touches the counter. */
      patternPlayMutate(function (play) {
        return play.stash ? PP.stashUndo(play) : PP.undo(play);
      });
      renderPatternSurface();
    }
    /* The Redo arrow for a cancelled stash: the symbol
     * stands again inside the circle, pending for its
     * exercise. */
    function onPatternStashRedo() {
      if (!patternEditLive()) return;
      patternPlayMutate(function (play) { return PP.stashRedo(play); });
      renderPatternSurface();
    }
    /* The Redo button is the put-back: the held icon goes back
     * into its circle, solid — enlarged, and ringed if it was
     * the correct continuation — and the button is Undo again.
     * Available at the pattern step only, like Undo. */
    function onPatternRedo() {
      if (!patternEditLive()) return;
      patternPlayMutate(function (play) { return PP.redo(play); });
      renderPatternSurface();
    }
    /* ---- The return visit (Matt, 2026-12-27, approved
     * wireframe; made symmetric 2026-12-30): the escape
     * from the exercise page back to THIS exercise's
     * pattern visit. The strip carries ONE return button
     * in one seat whenever the current slot is unresolved,
     * in two faces. While a stash stands it is the
     * fat-finger Undo above: it never edits in place — it
     * sets the standing stash aside (the model's stashUndo,
     * exactly as the pattern step's own Undo does) and
     * re-opens the visit, so the child lands on the pattern
     * page precisely as she left it on her first visit:
     * blank circle, every palette option live, and the one
     * button in Redo mode carrying the set-aside piece.
     * While NO stash stands — she continued past the visit
     * without picking, the slot's circle empty — the same
     * seat carries the Redo face (Matt, 2026-12-30,
     * superseding the 2026-12-26 ruling that the no-stash
     * case shows no button): it re-opens the visit so she
     * can MAKE the pick, the visit opening exactly as the
     * first one did, nothing held. An accidental Continue
     * costs no more than a made pick costs. Either way,
     * proceeding (Next) resumes the SAME active exercise
     * through the controllers' existing required-exercise
     * resume (startRequired): the problem is re-presented
     * verbatim, its board progress restored by the resume
     * path where it was persisted, and the round trip
     * counts no win, lands nothing and advances no
     * scheduler state — the only state it touches is the
     * pattern-play stash itself. Declared exclusions, each
     * the same shape as an existing visit gate, and shared
     * by BOTH faces through the one strip-state
     * derivation below:
     * no return visit while a Power lesson/practice
     * challenge owns the screen (its panel is not a board
     * exercise), none inside an inverse pair (the visit
     * gate likewise excludes the pair interior), and none
     * while a win presentation or review is pending (the
     * strip is not the live surface then). One more
     * exclusion, of the same kind: neither face shows
     * while a LANDED redo is held — its put-back waits
     * for the next pattern step, as it did before this
     * amendment. A cancelled stash is NOT an exclusion:
     * it is this exercise's own pick set aside, its slot
     * unresolved, and the Redo face stands for it (the
     * visit it opens carries the held piece on its own
     * put-back). An earlier draft excluded it too, and
     * the undo path into an empty slot lost its return —
     * Matt's device report, 2026-12-30; see
     * patternRedoReturnAvailable. And the window itself
     * closes at completion: once the slot's exercise has
     * completed/celebrated, neither face shows for it —
     * that exclusion lives in the derivation's gates
     * themselves (patternSlotSettled, read once in
     * patternStripGates), not in either face's
     * availability, so no page or branch can reopen it. */
    var patternReturnVisit = false;
    var returnVisitCount = 0;
    /* The current slot's settled flag: set the moment the
     * slot's exercise is SUBMITTED (settlePatternSlot,
     * called by the shared submit doors — the prediction
     * submit and the solved-exercise commit on the Solve
     * pages, the committed-answer door on the host pages —
     * Matt, 2026-12-31: the strip return still stood,
     * visible but unusable, through the whole celebration
     * that followed his Super submit, because the flag
     * waited for the win presentation), and set again when
     * a counted win settles the slot (the landing, in
     * presentWin for the journey and in settleSharedWin
     * for a host page's win), cleared the moment the next
     * exercise is presented (shelfToStrip — the seat every
     * exercise draw passes through, Solve clear() and host
     * presentExercise alike). While it stands, the slot's
     * exercise is submitted/completed/celebrated: its pick
     * — or its absence — is final, and the strip offers
     * NEITHER return face for it. The flag is
     * what closes the completed-state hole the other gates
     * could not see (Matt, 2026-12-30, build 603475c): on
     * a subject page the journey branch of the gates below
     * can pass on the shared session's arithmetic state,
     * which says nothing about the page's own exercise, so
     * the Redo stood in the celebration beside Continue —
     * and taking it resumed a completed exercise whose
     * party the round trip had dismissed: no Continue
     * anywhere, the pad greyed with its submitted answer.
     * A soft-lock. The next pattern visit is one Continue
     * away, so closing the window costs no opportunity. */
    var patternSlotSettled = false;
    /* The strip state's gates, computed ONCE (Matt,
     * 2026-12-30/31): every consumer of the pattern strip —
     * the renderer, the shelf's seat, and both return
     * handlers — reads the single derivation below, so the
     * questions "does the slot stand?", "may a return run
     * from it?" and "does it earn the strip?" can never be
     * answered in two places and drift. The gates come in
     * exactly two strengths, differing in exactly one
     * clause:
     *   displayOpen — an exercise stands under the strip
     *     (pattern play live, the slot not settled by a
     *     completed/celebrated exercise — patternSlotSettled,
     *     above — and, on the Solve pages, the journey's
     *     own active exercise outside an inverse pair, a
     *     presentation or a review; on a subject page
     *     hosting the shared session, the page's own
     *     declaration of an in-progress exercise through
     *     the host hook instead);
     *   returnOpen — displayOpen, plus the one clause
     *     that is about the SURFACE rather than the slot:
     *     no return visit while a Power challenge owns
     *     the screen (its panel is not a board exercise).
     * A Power lesson therefore closes the return but not
     * the display: its slot is as real as any exercise's
     * (a Power landing lands a stash like any other win),
     * and it rides the strip buttonless rather than
     * vanishing — Matt's device report, 2026-12-31, build
     * 445b602, where the lesson's strip rendered as a
     * blank pale box beside the same bar's empty circle
     * on every sibling page. */
    function patternStripGates() {
      var journey = session && session.journey;
      var active = journey && journey.active;
      var journeyStanding = !!(active && !active.inverse &&
        !(root.InverseQuest && root.InverseQuest.preview) &&
        !journey.presentation && !reviewPending());
      var hostStanding = !!(hooks.hostPatternReturnAvailable &&
        hooks.hostPatternReturnAvailable());
      var live = patternPlayEnabled() && !patternSlotSettled;
      return {
        displayOpen: !!(live && (journeyStanding || hostStanding)),
        returnOpen: !!(live &&
          ((journeyStanding && !challenge) || hostStanding))
      };
    }
    /* The ONE derived strip state: a closed outcome —
     * which slot stands ('pending' with the stash inside
     * it, 'blank', or none), which return face sits beside
     * it ('undo', 'redo', or none), and whether the play
     * state earns the strip its seat (hasContent). Every
     * branch is decided here and nowhere else:
     *   a standing stash fills its circle, and earns the
     *     Undo return exactly when the return gates stand
     *     and no landed redo is held;
     *   a held landed redo leaves the circle blank and
     *     earns NO face — its put-back waits for the next
     *     pattern step, as it always has;
     *   an unresolved slot (no stash, no landed redo —
     *     she continued past the visit without picking, or
     *     picked and undid it, leaving a cancelled stash
     *     behind) earns the Redo return exactly when the
     *     return gates stand: a cancelled stash is NOT an
     *     exclusion (Matt, 2026-12-30 device report — the
     *     visit the return opens receives the held piece
     *     on its own put-back, as after a strip Undo);
     *   a held cancelled stash whose gates are closed
     *     still leaves the circle standing, buttonless;
     *   and an unresolved slot whose only closed gate is
     *     the Power challenge stands the same way, through
     *     displayOpen — the state, not a renderer branch,
     *     is what keeps a seated strip from ever rendering
     *     empty in that state. */
    function patternStripState(play) {
      if (!play) {
        return { slot: 'none', returnFace: null, hasContent: false };
      }
      if (play.stash) {
        return { slot: 'pending',
          returnFace: !play.redoIcon &&
            patternStripGates().returnOpen ? 'undo' : null,
          hasContent: true };
      }
      if (play.redoIcon) {
        return { slot: 'blank', returnFace: null, hasContent: true };
      }
      var gates = patternStripGates();
      if (gates.returnOpen) {
        return { slot: 'blank', returnFace: 'redo', hasContent: true };
      }
      if (play.stashHeld || gates.displayOpen) {
        return { slot: 'blank', returnFace: null, hasContent: true };
      }
      return { slot: 'none', returnFace: null,
        hasContent: play.icons.length > 0 };
    }
    function patternReturnVisitAvailable() {
      return patternStripState(patternPlayState()).returnFace === 'undo';
    }
    /* The empty slot's return is the same derivation's
     * other face — not a second availability rule: wherever
     * the stash case earns its Undo, the empty case earns
     * its Redo, and wherever either is excluded, both are.
     * Parity is not a convention here; there is only the
     * one state to read. */
    function patternRedoReturnAvailable() {
      return patternStripState(patternPlayState()).returnFace === 'redo';
    }
    /* The strip Undo: the pattern step's own button face
     * (patternUndoButton, Undo mode — a standing stash is
     * what it acts on), re-pointed at the return visit. One
     * builder, one face: the strip never grows a second
     * implementation of the button. */
    function patternStripUndoButton(play) {
      var btn = patternUndoButton(play);
      btn.dataset.surface = 'strip';
      btn.style.marginLeft = '2px';
      btn.setAttribute('aria-label',
        'Undo the chosen pattern piece: go back and choose again');
      btn.addEventListener('click', onPatternStripUndo);
      return btn;
    }
    /* The strip Redo: the same button in the same seat —
     * same class, same strip face — wearing the Redo word
     * and the up-arrow of the step's Redo face, but with NO
     * held icon composited over the arrow: the arrow alone
     * says "go back". (A cancelled stash may stand behind
     * it; the strip face stays the plain arrow — the held
     * piece shows on the VISIT's own put-back, not here.)
     * Its name says plainly what it does: go back and MAKE
     * the pick this exercise's visit left unmade. */
    function patternStripRedoButton(play) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pattern-play-undo';
      btn.dataset.mode = 'redo';
      btn.dataset.surface = 'strip';
      btn.style.marginLeft = '2px';
      btn.innerHTML = '<span class="pattern-play-redo-face">' +
        iconHtml('controls/arrow-up', 'pattern-play-arrow') +
        '</span>' +
        '<span class="pattern-play-undo-label">Redo</span>';
      btn.setAttribute('aria-label',
        'Redo: go back and choose the pattern piece for this exercise');
      btn.addEventListener('click', onPatternStripRedo);
      return btn;
    }
    /* Open the return visit, whichever face was tapped:
     * plan it and present it through the host hook. The
     * visit key is fresh to THIS return visit — reusing the
     * original visit's key would read the re-opened choice
     * as already spent (lastPickVisit), and the palette
     * would arrive dead. A refused open (the quest is
     * mid-animation) closes the visit that never opened;
     * the caller restores whatever it set aside, so the
     * exercise page is exactly as it was before the tap.
     * Reports whether the visit opened. */
    function openPatternReturnVisit() {
      patternReturnVisit = true;
      plannedChoices = {};
      choiceButtons = {};
      patternVisitKey = 'return:' + (++returnVisitCount) + ':' +
        Math.floor(Math.random() * 1e9).toString(36);
      var opened = !!(hooks.onPatternReturnVisit &&
        hooks.onPatternReturnVisit());
      if (!opened) closePatternReturnVisit();
      return opened;
    }
    function onPatternStripUndo() {
      if (patternVisitActive() || !patternReturnVisitAvailable()) return;
      /* Set the stash aside first, while the strip is still
       * the surface: the mutation is the pattern step's own
       * stashUndo, so the visit opens already holding the
       * redo. */
      patternPlayMutate(function (play) { return PP.stashUndo(play); });
      if (!openPatternReturnVisit()) {
        /* The quest refused: put the stash straight back —
         * the exercise page is exactly as it was. */
        patternPlayMutate(function (play) { return PP.stashRedo(play); });
      }
      renderPatternSurface();
    }
    function onPatternStripRedo() {
      if (patternVisitActive() || !patternRedoReturnAvailable()) return;
      /* Nothing to set aside: the visit opens exactly as
       * this exercise's first visit did — blank circle,
       * whole palette live — except that a cancelled stash
       * left behind by an undo rides along untouched, so
       * the visit's own button wears its put-back on
       * arrival, as it does after a strip Undo. Proceeding
       * resumes the SAME exercise through the same door
       * the strip Undo's return uses. */
      openPatternReturnVisit();
      renderPatternSurface();
    }
    /* Close a return visit without settling anything: the
     * exercise it belongs to is still the journey's active
     * exercise, so there is no win to settle and no prize
     * to land — the visit simply stops being the surface.
     * Called when the resumed exercise is drawn (clear())
     * and on the refused-open rollback above. */
    function closePatternReturnVisit() {
      if (!patternReturnVisit) return;
      stopVisitSong();
      patternReturnVisit = false;
      patternVisitKey = null;
      plannedChoices = null;
      choiceButtons = {};
    }
    /* Placement (Matt, 2026-12-25): on the standalone pattern
     * screen the button sits in its own row BETWEEN the
     * pattern and the palette, centred under the thing it
     * acts on — the last placed icon in Undo mode, the blank
     * empty circle in Redo mode (the arrow points up into
     * it). The anchor is the slot, not the mode: the circle
     * stands exactly where the icon stood, so the button
     * holds the same place across Undo and put-back. The
     * button is wider than one icon, so the centred position
     * is clamped to stay fully inside its row; the anchor
     * follows the slot's real rendered position, including
     * when the pattern is left-aligned or wrapped in that
     * moment. With no slot to anchor to (empty pattern), the
     * row's own centring is the fallback. The mid-exercise
     * strip never comes through here; it has no button at
     * all. The clamp range is the row, so the row
     * must span the card: the pattern-screen controls are
     * align-self: stretch in the CSS (power-of-ten.css),
     * keeping the row full-width even in the post-pick
     * states where the palette is gone — a shrink-wrapped
     * row collapses the clamp to the button's own width and
     * pins it at the card centre (Matt, 2026-12-25 14:25). */
    function positionPatternUndo(area, play) {
      var btn = area.querySelector('.pattern-play-undo');
      if (!btn) return;
      var row = btn.parentElement;
      if (!row || !row.classList.contains('pattern-play-undo-row')) return;
      var seq = area.querySelector('.pattern-play-sequence');
      var slotEl = null;
      if (seq && (play.redoIcon || play.stashHeld)) {
        slotEl = seq.querySelector('.pattern-play-slot');
      } else if (seq) {
        var placed = seq.querySelectorAll(
          '.pattern-play-token:not(.pattern-play-ghost)' +
          ':not(.pattern-play-slot)');
        slotEl = placed[placed.length - 1] || null;
      }
      if (!slotEl) {
        row.style.justifyContent = '';
        btn.style.marginLeft = '';
        return;
      }
      var rRect = row.getBoundingClientRect();
      var sRect = slotEl.getBoundingClientRect();
      var width = btn.offsetWidth;
      if (!width || !rRect.width) return;
      var padL = 0, padR = 0;
      if (root.getComputedStyle) {
        var style = root.getComputedStyle(row);
        padL = parseFloat(style.paddingLeft) || 0;
        padR = parseFloat(style.paddingRight) || 0;
      }
      var minLeft = rRect.left + padL;
      var maxLeft = rRect.right - padR - width;
      var left = sRect.left + sRect.width / 2 - width / 2;
      if (left < minLeft) left = minLeft;
      if (left > maxLeft) left = maxLeft;
      row.style.justifyContent = 'flex-start';
      btn.style.marginLeft = (left - minLeft) + 'px';
    }
    root.addEventListener('resize', function () {
      var area = doc.querySelector('.pattern-play');
      var play = patternPlayState();
      if (area && play) positionPatternUndo(area, play);
    });
    /* The seasonal pack is loaded lazily and asynchronously
     * (holiday-effects.js): it registers its sprite subset and
     * only THEN does the pack's init set body[data-holiday] —
     * the flag the palette reads for its seasonal row. A
     * pattern surface rendered before that moment (the entry
     * pattern step is the game's first screen) has no seasonal
     * row, and any seasonal icon already in the pattern (a
     * restored session) shows the fallback artwork; a surface
     * rendered before the season turns keeps the old pack's
     * artwork until something unrelated re-renders it. The
     * flag is the pack lifecycle's own signal — registration
     * always precedes it, and clearing the pack always clears
     * it — so re-render the pattern surface whenever it
     * changes: the row appears as soon as the season lands,
     * real artwork replaces fallbacks, and a turned season's
     * row leaves with its flag. Rendering never writes the
     * flag, so this cannot loop. The loader's settle marker
     * (data-seasonal-state, added 2026-12-31) is observed
     * beside the flag for the palette gate above: it is what
     * lets an unsettled season hold the palette back and a
     * settled one — active, none or failed — release it in a
     * single render, where the flag alone could only ever
     * announce the active case. Rendering never writes the
     * marker either. */
    if (typeof MutationObserver !== 'undefined' && doc.body) {
      new MutationObserver(function () { renderPatternSurface(); })
        .observe(doc.body, { attributes: true,
          attributeFilter: ['data-holiday', 'data-seasonal-state'] });
    }
    /* Leaving the pattern screen (Next): the visit simply
     * ends. Under the stash timing there is nothing to settle
     * here — the selection made in this visit is pending for
     * the exercise that follows, and the wrong-pick settle
     * that used to run at this moment now runs at LANDING,
     * when that exercise completes (PP.landStash). The held
     * redo is NOT cleared here: a pending redo persists
     * into the next exercise — its blank circle shows on the
     * strip, display-only, with no way to act on it there
     * (Matt, 2026-12-25 15:43) — and clears only on a new
     * selection, a completion/reset, being used at a pattern
     * step, or the landing gate-clear that wipes the
     * session. */
    /* The opening song's home (Arrival Phases, 2026-12-31):
     * the song sings DURING a pattern visit and only there.
     * Presentation names the moment through the page's hook
     * (each host wires its own transport — the quests'
     * QuestAudio, the subject pages' party facade); leaving
     * settles the visit through the hook's stop, so Next
     * silences the song in the same beat it is tapped. The
     * song ending on its own settles nothing here: the
     * visit simply waits (the ceiling, never a floor). */
    function settlePatternVisit() {
      stopVisitSong();
      patternVisitKey = null;
    }

    /* A counted win from a host page outside the arithmetic
     * journey (Word Solve hosts this same session): the win
     * records in the shared victory ledger exactly once
     * through progression.recordSharedWin (a direct
     * collection — no cadence, obligation or journey state
     * is touched), and the standing pattern stash lands on
     * it through the same landing the arithmetic win
     * presentation runs: PP.landStash under the same gate,
     * the completion assessed on the as-landed sequence, and
     * the pattern bonus committed at the landing when the
     * landing completes the pattern. The shelf and counter
     * re-render to the settled truth immediately. Returns
     * the settled ledger total and the pattern completion
     * the landing produced, if any, so the host page's own
     * celebration can present it through the shared
     * celebration exactly as a Solve win does. */
    function settleSharedWin(stamp) {
      var rec = progression ? progression.recordSharedWin(stamp) : null;
      var completion = null;
      if (rec) {
        /* The win settles the slot (patternSlotSettled):
         * no return for it until the next exercise. */
        patternSlotSettled = true;
        updateSession();
        if (patternPlayEnabled()) {
          var landedPlay = null;
          patternPlayMutate(function (play) {
            /* The veto below is "nothing stood to land",
             * never the landing's report: landStash consumes
             * a standing stash even when the placement is
             * refused (a full row), and returning its null
             * report would roll the consumption back — the
             * stash would stand at every later visit, the
             * palette (which renders only while choosing)
             * would never return, and the pattern step would
             * freeze with a selection already made. A merely
             * held (cancelled) stash is not consumed here:
             * with nothing standing, the null stands and the
             * held redo persists, as it should. */
            var stood = !!play.stash;
            landedPlay = PP.landStash(play, Math.random);
            return stood ? true : landedPlay;
          });
          if (landedPlay && landedPlay.completion) {
            completion = {
              core: landedPlay.completion.core.slice(),
              reps: landedPlay.completion.reps,
              path: landedPlay.completion.path,
            };
            progression.awardPatternBonus();
            updateSession();
          }
          /* The pattern step follows the win (presentWin's
           * rule, same exclusions): plan the post-win visit
           * unless the journey's next slot is already the
           * interior of a committed pair (a reservation, an
           * inverse's mirror half, a non-Power obligation). */
          var follows = !gentle &&
            (!session.journey.obligation ||
              session.journey.obligation.kind === 'power') &&
            !session.journey.reservation &&
            !(session.journey.active &&
              session.journey.active.inverse === 2);
          planPatternVisit({ id: rec.eventId }, follows);
        }
      }
      /* The shelf comes home to the banner for the party,
       * exactly as presentWin seats it for an arithmetic
       * win: the celebration presents the pattern in the
       * banner, not in the strip the exercise left it in. */
      shelfToBanner();
      renderShelf(null);
      var totals = PV ? PV.totals(session.pattern) : null;
      return { total: totals ? totals.total : (rec ? rec.after.total : 0),
        completion: completion };
    }
    function renderActiveArea(presentation) {
      if (patternPlayEnabled() && renderPatternPlayArea(presentation)) return;
      if (gentle || !PV) return;
      var active = PV.activeEvents(session.pattern);
      var candidate = presentation.candidate;
      var invitation = presentation.invitation;
      var context = presentation.context;
      var preview = pendingPreviewInfo();
      if (!active.length && context !== 'invitation' &&
          context !== 'completion' && !presentation.showEmptySlots &&
          !presentation.showExamples && !preview) return;
      var area = doc.createElement('div');
      area.className = 'pattern-active pattern-building' +
        (eraserArmed ? ' eraser-armed' : '');
      area.dataset.context = context;
      area.setAttribute('role', 'group');
      var discoveryActive = !!(discoveryShown && candidate &&
        candidate.key && discoveryShown.key === candidate.key);
      var label = 'Pattern stamps';
      if (context === 'completion') label = 'Pattern complete: one extra victory';
      else if (invitation && presentation.showExamples) {
        label += ': pattern example ' + invitation.core.map(function (s) {
          return STAMP_LABELS[s] || s;
        }).join(', ');
      } else if (candidate && presentation.groupCandidate &&
          (context === 'recognized' || context === 'mismatch' ||
          context === 'unavailable')) {
        label += ': repeating ' + candidate.core.map(function (s) {
          return STAMP_LABELS[s] || s;
        }).join(', ');
        if (context === 'mismatch') label += ', with a different stamp to repair or explore';
      }
      if (preview) {
        label += ': ' + (STAMP_LABELS[preview.stamp] || preview.stamp) +
          ' stamp filling the next position' +
          (preview.contingent ? ' if solved without peeking' : '') +
          ', not earned yet';
        area.dataset.pendingPreview = preview.stamp;
      }
      if (discoveryActive) {
        label = 'Pattern discovered: repeating ' + candidate.core.map(
          function (s) { return STAMP_LABELS[s] || s; }).join(', ');
        area.dataset.discovery = discoveryShown.key;
      }
      area.setAttribute('aria-label', label);
      if (candidate && presentation.groupCandidate) {
        area.dataset.candidate = candidate.core.join(',');
      }
      if (invitation && presentation.showExamples) {
        area.dataset.invitation = invitation.core.join(',');
        area.dataset.guidanceSource = invitation.source || 'generated';
        area.dataset.deviationCount =
          String((invitation.deviationIds || []).length);
      }
      if (session.pattern && session.pattern.exploration) {
        area.dataset.exploration = 'true';
      }
      var main = doc.createElement('div');
      main.className = 'pattern-main';
      area.appendChild(main);

      if (presentation.paused) {
        /* Paused pattern: the earned sequence only, in a dashed
         * desaturated enclosure with a pause badge, tokens not
         * actionable. No examples and no holes — nothing here
         * claims the next problem continues the pattern, because
         * it banks in the tray above instead. With nothing
         * earned yet (a fresh invitation waiting out a forced
         * step) the building region stays empty entirely. */
        if (!active.length) return;
        area.classList.add('pattern-paused');
        area.dataset.paused = 'true';
        area.setAttribute('aria-label', reviewHistoryOnly() ? 'Earned pattern stamps' :
          (discoveryActive ? 'Pattern discovered. ' : '') +
          'Pattern paused: earned stamps waiting while this ' +
          'problem collects separately');
        var pausedRow = doc.createElement('div');
        pausedRow.className = 'pattern-paused-sequence';
        var badge = doc.createElement('span');
        badge.className = 'pattern-pause-badge';
        badge.setAttribute('aria-hidden', 'true');
        badge.innerHTML = '<span></span><span></span>';
        if (!reviewHistoryOnly()) pausedRow.appendChild(badge);
        var pausedToken = function (event) {
          return tokenEl(event.stamp, 'pattern-token paused-token',
            event.id);
        };
        if (candidate && presentation.groupCandidate) {
          var pausedPrefix = active.slice(0, candidate.startIndex);
          if (pausedPrefix.length) {
            var prefixRow = doc.createElement('span');
            prefixRow.className = 'pattern-raw pattern-prefix';
            pausedPrefix.forEach(function (e) {
              prefixRow.appendChild(pausedToken(e));
            });
            pausedRow.appendChild(prefixRow);
          }
          var pausedSpan = active.slice(candidate.startIndex);
          var pausedUnits = [];
          for (var ps = 0; ps < pausedSpan.length; ps += candidate.p) {
            var chunk = pausedSpan.slice(ps, ps + candidate.p);
            pausedUnits.push(unitEl(
              chunk.map(function (e) { return e.stamp; }),
              chunk.map(pausedToken), 'paused-unit'));
          }
          if (discoveryActive && pausedUnits.length >= 2) {
            pausedRow.appendChild(discoveryStructureEl(
              pausedUnits.slice(0, 2)));
            pausedUnits.slice(2).forEach(function (unit) {
              pausedRow.appendChild(unit);
            });
          } else {
            pausedUnits.forEach(function (unit) {
              pausedRow.appendChild(unit);
            });
          }
        } else {
          var pausedRaw = doc.createElement('span');
          pausedRaw.className = 'pattern-raw';
          active.forEach(function (e) {
            pausedRaw.appendChild(pausedToken(e));
          });
          pausedRow.appendChild(pausedRaw);
        }
        main.appendChild(pausedRow);
        (shelf._building || shelf).appendChild(area);
        return;
      }

      if (context === 'completion' && completionShown) {
        var done = doc.createElement('div');
        done.className = 'pattern-completion' +
          (completionShown.core.length >= 4 ? ' stacked' : completionShown.core.length === 3 ? ' stacked-narrow' : '') +
          (completionShown.phase === 'transfer' ? ' transfer' : '');
        done.setAttribute('role', 'status');
        done.setAttribute('aria-label', 'Pattern complete: one extra victory');
        done.dataset.kind = completionShown.kind;
        /* Never celebrated in the shelf (see discoveryStructureEl):
         * the pattern dances once, on the celebration stage. */
        done.dataset.celebrating = 'false';
        done.dataset.rosetteVisible = completionShown.rosetteVisible
          ? 'true' : 'false';
        done.dataset.attemptIds = completionShown.attemptIds.join(',');
        var core = completionShown.core;
        if (completionShown.kind === 'invitation') {
          /* The two unearned example units stay visible so the
           * success is mathematically meaningful; only the earned
           * continuation and the bonus count, and the examples
           * never animate into the collection. */
          for (var eu = 0; eu < 2; eu++) {
            done.appendChild(unitRowEl(unitEl(core, core.map(function (stamp) {
              var ghost = tokenEl(stamp, 'pattern-example');
              ghost.setAttribute('aria-hidden', 'true');
              return ghost;
            }), 'example-unit'), false));
          }
          done.appendChild(unitRowEl(unitEl(core,
            completionShown.attemptStamps.map(function (stamp) {
              return tokenEl(stamp, 'pattern-done-token');
            }), 'continuation-unit'), false));
        } else {
          for (var cu = 0; cu < 3; cu++) {
            var unitStamps = completionShown.attemptStamps
              .slice(cu * core.length, (cu + 1) * core.length);
            if (!unitStamps.length) break;
            done.appendChild(unitRowEl(unitEl(core,
              unitStamps.map(function (stamp) {
                return tokenEl(stamp, 'pattern-done-token');
              })), false));
          }
        }
        var plusWrap = doc.createElement('span');
        plusWrap.className = 'pattern-plus-wrap' +
          (completionShown.rosetteVisible ? ' revealed' : '');
        var plus = doc.createElement('span');
        plus.className = 'pattern-plus';
        plus.textContent = '+';
        plus.setAttribute('aria-hidden', 'true');
        plusWrap.appendChild(plus);
        plusWrap.appendChild(tokenEl('pattern', 'pattern-bonus-token'));
        done.lastChild.appendChild(plusWrap);
        main.appendChild(done);
        if (active.length) {
          /* Remaining earned stamps continue below the completed
           * structure as the next sequence, future holes after
           * them — never detached above what they extend. */
          var remaining = doc.createElement('div');
          remaining.className = 'pattern-exploration pattern-remaining';
          active.forEach(function (e) {
            remaining.appendChild(activeTokenButton(e));
          });
          remaining.appendChild(emptySlot(true));
          remaining.appendChild(emptySlot(true));
          main.appendChild(remaining);
        }
      } else if (invitation && presentation.showExamples) {
        /* ONE chronological sequence, in place: ghost example
         * units, then every earned stamp filling the next
         * positions in the order it was earned — matching or
         * departing — then the future holes still to fill.
         * Earned stamps never sit on a detached row above the
         * invitation while the holes below stay empty; the
         * child sees their choices inserted into the sequence,
         * continuing into the future. Paused/unavailable states
         * render the same structure with inactive holes and no
         * fork or bonus promise. */
        var invite = doc.createElement('div');
        invite.className = 'pattern-row pattern-invitation' +
          (invitation.core.length >= 4 ? ' stacked' : invitation.core.length === 3 ? ' stacked-narrow' : '');
        invite.dataset.sequence = active.map(function (e) {
          return e.stamp;
        }).join(',');
        /* Two-row grammar, same as recognized discovery: the
         * ghost examples demonstrate on the top row; the child's
         * own sequence fills the holes on the row below, earned
         * stamps in chronological order with future holes
         * immediately after the last one. */
        var examplesRow = doc.createElement('div');
        examplesRow.className = 'pattern-examples-row';
        for (var unit = 0; unit < 2; unit++) {
          examplesRow.appendChild(unitRowEl(unitEl(invitation.core,
            invitation.core.map(function (stamp) {
              var ghost = tokenEl(stamp, 'pattern-example');
              ghost.setAttribute('aria-hidden', 'true');
              return ghost;
            }), 'example-unit'), false));
        }
        invite.appendChild(examplesRow);
        var sequenceRow = doc.createElement('div');
        sequenceRow.className = 'pattern-sequence-row';
        sequenceRow.dataset.slots = String(presentation.slots || 2);
        /* Earned stamps, the pending preview and the hole that
         * completes the current unit share one grouping — an
         * incomplete couple, not a singular stamp followed by a
         * separate couple of holes. Extra trailing holes sit
         * outside the unit. */
        sequenceUnitEls(invitation.core.length, active,
          futureElements(preview, presentation.slots || 2,
            presentation.slotsInactive),
          active.length - (invitation.progressIds || []).length)
          .forEach(function (el) { sequenceRow.appendChild(el); });
        if (presentation.showBonusTarget) {
          sequenceRow.appendChild(bonusWrapEl());
        }
        invite.appendChild(sequenceRow);
        main.appendChild(invite);
      } else if (candidate && presentation.groupCandidate) {
        var row = doc.createElement('div');
        row.className = 'pattern-row pattern-earned' +
          (candidate.p >= 4 ? ' stacked' : candidate.p === 3 ? ' stacked-narrow' : '');
        if (presentation.showExamples) {
          var candidateExamples = doc.createElement('div');
          candidateExamples.className = 'pattern-examples-row';
          for (var ce = 0; ce < 2; ce++) {
            candidateExamples.appendChild(unitRowEl(unitEl(candidate.core,
              candidate.core.map(function (stamp) {
                var ghost = tokenEl(stamp, 'pattern-example');
                ghost.setAttribute('aria-hidden', 'true');
                return ghost;
              }), 'example-unit'), false));
          }
          row.appendChild(candidateExamples);
        }
        var prefix = active.slice(0, candidate.startIndex);
        if (prefix.length) row.appendChild(rawTokensEl(prefix, 'pattern-prefix'));
        var spanEvents = active.slice(candidate.startIndex);
        var discoveryRows = [];
        for (var u = 0; u < 2; u++) {
          discoveryRows.push(unitRowEl(unitEl(candidate.core,
            spanEvents.slice(u * candidate.p, (u + 1) * candidate.p)
              .map(function (e) { return activeTokenButton(e); })), false));
        }
        if (discoveryActive) {
          row.appendChild(discoveryStructureEl(discoveryRows));
        } else {
          discoveryRows.forEach(function (unitRow) {
            row.appendChild(unitRow);
          });
        }
        var fragmentCount = Math.max(0, candidate.matched - 2 * candidate.p);
        if (context !== 'mismatch') {
          /* Partial third unit: earned stamps, the pending
           * preview and the completing hole grouped as one
           * incomplete unit. */
          var fragmentEvents = spanEvents.slice(
            2 * candidate.p, 2 * candidate.p + fragmentCount);
          var contUnits = sequenceUnitEls(candidate.p, fragmentEvents,
            futureElements(preview,
              Math.max(0, candidate.p - fragmentCount),
              presentation.slotsInactive));
          contUnits.forEach(function (el, idx) {
            row.appendChild(unitRowEl(el,
              presentation.showBonusTarget && idx === contUnits.length - 1));
          });
        } else {
          /* Mismatch: the earned remainder in actual order,
           * grouped with the preview / future holes into
           * incomplete units of the core length — a valid
           * choice, not an error, and no implied answer. */
          var remainder = spanEvents.slice(
            Math.max(candidate.matched, 2 * candidate.p));
          if (presentation.showEmptySlots || preview) {
            sequenceUnitEls(candidate.p, remainder,
              futureElements(preview, presentation.slots || 2,
                presentation.slotsInactive))
              .forEach(function (el) { row.appendChild(el); });
          } else if (remainder.length) {
            row.appendChild(rawTokensEl(remainder, 'pattern-remainder'));
          }
        }
        main.appendChild(row);
      } else {
        /* Independent exploration: earned history in actual order
         * plus two replenishing future slots — a visible place
         * for the next stamp, promising nothing else. */
        var explore = doc.createElement('div');
        explore.className = 'pattern-exploration';
        active.forEach(function (e) {
          explore.appendChild(activeTokenButton(e));
        });
        if (presentation.showEmptySlots || preview) {
          /* The future holes are the fork origin: arrows run
           * from here to every stamp choice, because the picked
           * stamp fills the first of these places. */
          var future = doc.createElement('span');
          future.className =
            'pattern-future continuation-future continuation-unit';
          futureElements(preview, presentation.slots || 2,
            presentation.slotsInactive)
            .forEach(function (el) { future.appendChild(el); });
          explore.appendChild(future);
        }
        main.appendChild(explore);
      }

      if (presentation.showEraser && active.length) {
        var eraser = eraserEl();
        /* Restrained one-time cue after a deviation: the eraser
         * wiggles once. It never changes the child's sequence and
         * never labels a stamp as the one to remove. */
        if (presentation.eraserCue && !eraserCued && !eraserArmed) {
          eraser.classList.add('cue');
          eraserCued = true;
        }
        area.appendChild(eraser);
      }
      (shelf._building || shelf).appendChild(area);
    }
    /* Derive the ONE presentation state from facts: the actual
     * planned, visible, enabled, distinct stamp choices and the
     * ledger's candidate/invitation/progress. Choices are planned
     * before this runs (planChoices in presentWin) and are never
     * re-randomized by redraw, animation, resize or erasing — the
     * same planned problems stay behind the same buttons until
     * one is started. */
    function derivePresentation() {
      var choices = [];
      if (plannedChoices && !reviewHistoryOnly()) {
        Object.keys(plannedChoices).forEach(function (stamp) {
          var button = choiceButtons[stamp];
          if (button && button.isConnected && !button.hidden &&
              (!button.disabled || awaitingPresentation()) && button.dataset.patternStamp === stamp &&
              choices.indexOf(stamp) === -1) choices.push(stamp);
        });
      }
      var candidate = PV ? PV.candidateInfo(session.pattern) : null;
      var invitation = PV ? PV.invitationInfo(session.pattern) : null;
      var presentation = PV ? PV.derivePresentation({
        enabled: patternEnabled(),
        forced: forcedContext() && !plannedChoices,
        completion: !!completionShown,
        preview: !!pendingPreviewInfo(),
        candidate: candidate,
        invitation: invitation,
        exploration: !!session.pattern.exploration,
        explorationResponsive: !!session.pattern.explorationResponsive,
        activeCount: PV.activeEvents(session.pattern).length,
        choices: choices
      }) : { context: 'none', choices: [], showFork: false,
        showBonusTarget: false, showEmptySlots: false,
        showExamples: false, groupCandidate: false,
        showEraser: false, eraserCue: false, expectedNext: null };
      if (session.journey.obligation || session.journey.active || awaitingPresentation()) {
        presentation.showEraser = false;
      }
      presentation.candidate = candidate;
      presentation.invitation = invitation;
      currentPresentation = presentation;
      return presentation;
    }
    function shelfToBanner() {
      patternStrip.hidden = true;
      if (banner && bannerButton && shelf.parentNode !== banner) {
        /* The shelf returns BEFORE the banner's visit Sing
         * when one stands (Ruling B, Matt Jan 1): the plain
         * bannerButton.before(shelf) landed the shelf
         * between the Sing and Next on every return visit,
         * and the banner's :has(>.qc-sing) row rule then
         * pushed the Sing above the pattern — the seat the
         * first visit gets right by construction. The Sing
         * keeps its right-cluster seat before Next; the
         * shelf takes the row ahead of it. */
        var singSeat = banner.querySelector(':scope > .qc-sing');
        if (singSeat) singSeat.before(shelf);
        else bannerButton.before(shelf);
        shelf.after(fusionLive);
      }
    }
    function shelfToStrip() {
      /* An exercise is being presented (every draw passes
       * through this seat): its slot is live again, so the
       * settled flag the last win set clears here. */
      patternSlotSettled = false;
      if (!patternEnabled() || gentle) { shelfToBanner(); return; }
      /* Strip context is earned stamps (paused or building) or
       * a chosen stamp previewing in its hole. A bare invitation
       * with nothing earned and nothing chosen shows nothing
       * during an unplanned/forced problem: its examples and
       * holes would claim this win continues the pattern. */
      var stripPlay = patternPlayState();
      var hasContext = PV.activeEvents(session.pattern).length > 0 ||
        !!session.pattern.pendingChoice ||
        /* The play state's strip context is the derived
         * state's own hasContent (patternStripState): landed
         * icons, a standing stash in its circle (decision B —
         * including the very first cycle, before anything
         * has landed), a held redo's blank circle, and the
         * unresolved slot while it stands — including on a
         * Power lesson, whose challenge closes the return
         * but not the display (Matt, 2026-12-30/31). The
         * seat is earned by exactly what the renderer will
         * transcribe from that same state, never by a
         * second reading of the raw fields that could
         * drift from it: a strip this seat keeps is a strip
         * with something in it, by construction. */
        (stripPlay && patternStripState(stripPlay).hasContent);
      if (!hasContext) { shelfToBanner(); return; }
      patternStrip.hidden = false;
      if (shelf.parentNode !== patternStrip) patternStrip.appendChild(shelf);
    }
    /* The collected quantity: settled Arabic numeral tiles for
     * 5/10/50/100 plus loose earned stamps for ones — compact
     * abstraction, never permanently expanded into dots or
     * history. During a fusion wave the actual constituents stay
     * in their collected-row positions, grouped with plus signs
     * and an equation line (Establish), physically converge to
     * their group's centre (Converge, transforms applied by the
     * sequencer), then the resulting numeral tile is held in the
     * group's place (Fuse and recognize) before settling into
     * the canonical tile order. A loose '10'/'100' achievement
     * stamp is a small round token worth one victory,
     * geometrically distinct from a denomination tile. Flip keys
     * let tiles slide (FLIP) between presentation snapshots
     * instead of teleporting when the row reflows. */
    function renderCollectedRow(displayValue, displayStamps, override) {
      var row = doc.createElement('div');
      row.className = 'victory-collected';
      row.setAttribute('role', 'group');
      var decompose = root.Grouping && root.Grouping.decompose
        ? root.Grouping.decompose : PV.decompose;
      var tileOrdinal = {};
      function tile(size, extraClass) {
        var el = denomEl(size);
        if (extraClass) el.classList.add(extraClass);
        var ord = tileOrdinal[size] || 0;
        tileOrdinal[size] = ord + 1;
        el.dataset.flipKey = 'd' + size + '-' + ord;
        return el;
      }
      function appendDenominations(value, stamps) {
        var ones = 0;
        decompose(value).forEach(function (part) {
          if (part.size === 1) ones = part.count;
          for (var i = 0; i < part.count; i++) {
            if (part.size > 1) row.appendChild(tile(part.size));
          }
        });
        for (var o = 0; o < ones; o++) row.appendChild(tile(1));
        /* The individual one that just arrived sits beside the
         * previous quantity, ungrouped, before any regrouping:
         * the final grouped tile is never rendered first. A
         * dashed pending slot reserves its exact landing place
         * while its numerical 1 is still travelling, so arrival
         * fills the slot without reflowing its neighbours. */
        if (override && override.arrivedFrom !== undefined &&
            override.arrivedFrom !== null &&
            displayValue > override.arrivedFrom) {
          for (var a = override.arrivedFrom; a < displayValue; a++) {
            var arrived = tile(1, 'just-arrived');
            arrived.dataset.justArrived = 'true';
            row.appendChild(arrived);
          }
        }
        if (override && override.pendingOne) {
          var pending = doc.createElement('span');
          pending.className = 'reward-pending-one';
          pending.dataset.pendingOne = 'true';
          pending.setAttribute('aria-hidden', 'true');
          row.appendChild(pending);
        }
        return ones;
      }
      if (fusionShown) {
        var wave = fusionShown.waves[fusionShown.waveIndex];
        var phase = fusionShown.phase;
        var counts = phase === 'recognize'
          ? wave.countsAfter : wave.countsBefore;
        var nextWave = fusionShown.waves[fusionShown.waveIndex + 1];
        var nextNeeded = phase === 'recognize' && nextWave
          ? nextWave.per * nextWave.groups : 0;
        var nextMarked = 0;
        function maybeNext(el, size) {
          if (nextWave && size === nextWave.child &&
              nextMarked < nextNeeded) {
            el.classList.add('fusion-next');
            nextMarked++;
          }
          return el;
        }
        function equationText(complete) {
          return wave.constituents.join(' + ') +
            (complete ? ' = ' + wave.size : '');
        }
        function paintFusionEquation(equation, complete) {
          if (complete) {
            equation.textContent = equationText(true);
            return;
          }
          var arrowHtml = iconHtml('controls/arrow-right',
            'fusion-equation-arrow');
          if (!arrowHtml) {
            equation.textContent = equationText(false) + ' \u2192';
            return;
          }
          equation.textContent = equationText(false) + ' ';
          var arrow = doc.createElement('span');
          arrow.className = 'fusion-equation-arrow-wrap';
          arrow.innerHTML = arrowHtml;
          equation.appendChild(arrow);
        }
        function fusionGroup(groupIndex) {
          var group = doc.createElement('span');
          group.className = 'pattern-fusion phase-' + phase;
          group.dataset.size = wave.size;
          group.dataset.child = wave.child;
          group.dataset.constituents = wave.constituents.join(',');
          group.dataset.phase = phase;
          group.dataset.wave = fusionShown.waveIndex;
          group.dataset.group = groupIndex;
          group.setAttribute('role', 'img');
          group.setAttribute('aria-label',
            wave.constituents.join(' plus ') + ' make ' + wave.size);
          /* Hold the Establish width through Recognize so the
           * result tile appears where its constituents converged
           * and neighbours do not jump while it is being read. */
          if (phase === 'recognize' && fusionShown.groupWidths &&
              fusionShown.groupWidths[groupIndex]) {
            group.style.minWidth =
              fusionShown.groupWidths[groupIndex] + 'px';
          }
          var line = doc.createElement('span');
          line.className = 'fusion-line';
          if (phase === 'recognize') {
            line.appendChild(maybeNext(tile(wave.size, 'fusion-result'),
              wave.size));
          } else {
            wave.constituents.forEach(function (size, index) {
              if (index) {
                var plus = doc.createElement('span');
                plus.className = 'fusion-plus';
                plus.textContent = '+';
                plus.setAttribute('aria-hidden', 'true');
                line.appendChild(plus);
              }
              var part;
              if (size === 1) {
                part = tile(1, 'fusion-constituent');
              } else {
                part = tile(size, 'fusion-constituent');
              }
              line.appendChild(part);
            });
          }
          group.appendChild(line);
          var equation = doc.createElement('span');
          equation.className = 'fusion-equation' +
            (phase === 'recognize' ? ' complete' : '');
          paintFusionEquation(equation, phase === 'recognize');
          equation.setAttribute('aria-hidden', 'true');
          group.appendChild(equation);
          return group;
        }
        [100, 50, 10, 5, 1].forEach(function (size) {
          var count = counts[size] || 0;
          if (phase !== 'recognize' && size === wave.child) {
            for (var g = 0; g < wave.groups; g++) {
              row.appendChild(fusionGroup(g));
            }
            count -= wave.groups * wave.per;
            for (var r = 0; r < count; r++) {
              row.appendChild(tile(size));
            }
          } else if (phase === 'recognize' && size === wave.child) {
            for (var g2 = 0; g2 < wave.groups; g2++) {
              row.appendChild(fusionGroup(g2));
            }
            for (var r2 = 0; r2 < count; r2++) {
              row.appendChild(maybeNext(tile(size), size));
            }
          } else if (phase === 'recognize' && size === wave.size) {
            /* countsAfter includes the newly formed tiles, which
             * render inside their fusion groups at the child
             * position; only pre-existing tiles render here, so
             * the result is never shown twice. */
            for (var e = 0; e < (wave.countsBefore[size] || 0); e++) {
              row.appendChild(maybeNext(tile(size), size));
            }
          } else {
            for (var t = 0; t < count; t++) {
              row.appendChild(maybeNext(tile(size), size));
            }
          }
        });
        row.dataset.fusionPhase = phase;
        row.dataset.fusionWave = fusionShown.waveIndex;
        row.dataset.fusionSize = wave.size;
        row.setAttribute('aria-label', fusionShown.after + ' collected victories');
      } else {
        var baseValue = override && override.arrivedFrom !== undefined &&
          override.arrivedFrom !== null &&
          displayValue > override.arrivedFrom
          ? override.arrivedFrom : displayValue;
        appendDenominations(baseValue, displayStamps);
        row.dataset.displayValue = displayValue;
        row.dataset.pendingOne = override && override.pendingOne
          ? 'true' : 'false';
        row.dataset.arrivedFrom = baseValue !== displayValue
          ? String(baseValue) : '';
        row.setAttribute('aria-label', displayValue + ' collected victories');
      }
      if (!row.children.length) {
        var placeholder = doc.createElement('span');
        placeholder.className = 'victory-collected-empty';
        placeholder.setAttribute('aria-hidden', 'true');
        row.appendChild(placeholder);
      }
      return row;
    }
    /* Collected victories above (abstract 1/5/10/50/100
     * denominations), active pattern beneath, fork last so its
     * arrows land on the banner choices below the shelf. The
     * gentle profile keeps its exact previous shelf. Committed
     * totals always land in the dataset immediately; only the
     * visual collected row / chip may lag by a presentation beat
     * (collectedOverride / chipOverride) so a win is never shown
     * in two places at once. */
    function renderShelf(bundling) {
      var focusKey = null;
      var activeEl = doc.activeElement;
      if (activeEl && shelf.contains(activeEl)) {
        if (activeEl.dataset && activeEl.dataset.eventId) {
          focusKey = '[data-event-id="' + activeEl.dataset.eventId + '"]';
        } else if (activeEl.classList &&
            activeEl.classList.contains('pattern-eraser')) {
          focusKey = '.pattern-eraser';
        }
      }
      var parts = renderShelfInner(bundling);
      if (focusKey) {
        var again = shelf.querySelector(focusKey);
        if (again && again.focus) again.focus({ preventScroll: true });
      }
      return parts;
    }
    function renderShelfInner(bundling) {
      shelf.replaceChildren();
      if (gentle || !PV) {
        var legacy = denominations(session.collection.length);
        shelf.dataset.total = legacy.total;
        shelf.dataset.collected = legacy.total;
        shelf.dataset.active = 0;
        shelf.dataset.hundreds = legacy.hundreds;
        shelf.dataset.fifties = 0;
        shelf.dataset.tens = legacy.tens;
        shelf.dataset.fives = 0;
        shelf.dataset.ones = legacy.ones;
        var visibleTens = bundling === 'bundling' ? Math.max(0, legacy.tens - 1) : legacy.tens;
        if (legacy.hundreds || visibleTens) {
          var bars = doc.createElement('div');
          bars.className = 'victory-bars';
          for (var h = 0; h < legacy.hundreds; h++) {
            var hundred = doc.createElement('span');
            hundred.className = 'victory-hundred';
            hundred.innerHTML = iconHtml('victories/shell', 'lt-inline') + '\u00d7100';
            bars.appendChild(hundred);
          }
          for (var t = 0; t < visibleTens; t++) {
            var bar = doc.createElement('span');
            bar.className = 'victory-ten-bar' +
              (bundling === 'bundled' && t === legacy.tens - 1 ? ' just-bundled' : '');
            bar.innerHTML = iconHtml('victories/shell', 'lt-inline') + '\u00d710';
            bars.appendChild(bar);
          }
          shelf.appendChild(bars);
        }
        var rowEl = doc.createElement('div');
        rowEl.className = 'victory-row' + (bundling === 'bundling' ? ' bundling' : '');
        var onesStamps = session.collection.slice(session.collection.length - legacy.ones);
        if (bundling === 'bundling') onesStamps = session.collection.slice(-10);
        onesStamps.forEach(function (stamp) { rowEl.appendChild(tokenEl(stamp)); });
        var bays = bundling === 'bundling' ? 0 : 10 - legacy.ones;
        for (var bay = 0; bay < bays; bay++) {
          var empty = doc.createElement('span');
          empty.className = 'victory-bay';
          rowEl.appendChild(empty);
        }
        shelf.appendChild(rowEl);
        chip.innerHTML = iconHtml('victories/shell');
        chip.setAttribute('aria-label', legacy.total + ' victories this session');
        chip.hidden = false;
        return legacy;
      }
      var totals = PV.totals(session.pattern);
      var parts = { total: totals.total, collected: totals.collected,
        active: totals.active, hundreds: 0, fifties: 0, tens: 0, fives: 0, ones: 0 };
      totals.denominations.forEach(function (part) {
        if (part.size === 100) parts.hundreds = part.count;
        if (part.size === 50) parts.fifties = part.count;
        if (part.size === 10) parts.tens = part.count;
        if (part.size === 5) parts.fives = part.count;
        if (part.size === 1) parts.ones = part.count;
      });
      var displayValue = collectedOverride ? collectedOverride.value : totals.total;
      var displayStamps = collectedOverride ? collectedOverride.stamps
        : PV.collectedEvents(session.pattern).map(function (e) { return e.stamp; });
      /* Two visually distinct regions in one shelf: banked credit
       * (collected denominations/stamps, incl. forced Power and
       * transfer outcomes) above a divider, and the pattern being
       * built below it. Credit still counts and fuses visibly,
       * but never reads as filling pattern slots. */
      var banked = doc.createElement('div');
      /* A pending one reserves its landing slot in this tray even
       * when the displayed quantity is still zero (the very first
       * win): the empty tray is display:none, which would give
       * the slot a zero rect and silently suppress the reward
       * flyer altogether. */
      var pendingOne = !!(collectedOverride &&
        collectedOverride.pendingOne);
      banked.className = 'shelf-banked' +
        (displayValue || pendingOne ? '' : ' empty');
      banked.setAttribute('role', 'group');
      banked.setAttribute('aria-label', 'Collected victories');
      banked.appendChild(renderCollectedRow(displayValue, displayStamps,
        collectedOverride));
      rewardGroups.replaceChildren(banked);
      rewardRow.hidden = !displayValue && !totals.total && !pendingOne;
      var building = doc.createElement('div');
      building.className = 'shelf-building';
      /* Co-located with the pattern it asks about: inside the
       * building region, below the divider that separates earned
       * stamps from the pattern, directly above the pattern. */
      building.appendChild(patternPrompt);
      shelf.appendChild(building);
      shelf._building = building;
      shelf.dataset.total = parts.total;
      shelf.dataset.collected = parts.collected;
      shelf.dataset.presentationCollected = fusionShown
        ? fusionShown.after : displayValue;
      shelf.dataset.fusionPhase = fusionShown ? fusionShown.phase : '';
      shelf.dataset.fusionWave = fusionShown
        ? String(fusionShown.waveIndex) : '';
      shelf.dataset.fusionSize = fusionShown
        ? String(fusionShown.waves[fusionShown.waveIndex].size) : '';
      shelf.dataset.active = parts.active;
      shelf.dataset.hundreds = parts.hundreds;
      shelf.dataset.fifties = parts.fifties;
      shelf.dataset.tens = parts.tens;
      shelf.dataset.fives = parts.fives;
      shelf.dataset.ones = parts.ones;
      var presentation = derivePresentation();
      shelf.dataset.presentation = presentation.context;
      shelf.dataset.paused = presentation.paused ? 'true' : 'false';
      shelf.dataset.canChoose = presentation.canChoose ? 'true' : 'false';
      shelf.dataset.continuationAvailable = presentation.expectedNext
        ? String(presentation.showFork) : '';
      renderActiveArea(presentation);
      var fork = doc.createElement('div');
      fork.className = 'pattern-fork';
      fork.hidden = true;
      fork.setAttribute('aria-hidden', 'true');
      shelf.appendChild(fork);
      var chipTotal = chipOverride === null ? parts.total : chipOverride;
      chip.innerHTML = iconHtml('victories/star', 'lt-inline') + chipTotal;
      chip.setAttribute('aria-label', chipTotal + ' victories this session');
      chip.hidden = chipTotal === 0;
      return parts;
    }
    renderShelf(null);
    /* ---- Pattern Victories choice fork ----
     * The fork sits beneath the active pattern and its arrows end
     * at the actual next-problem buttons, each carrying the exact
     * stamp art its pre-drawn problem will earn. Choices get equal
     * emphasis; the correct next stamp is never highlighted. The
     * fork exists exactly when the child genuinely chooses among
     * stamp outcomes that fill the next hole — guided, recognized,
     * exploration, mismatch and unavailable-expected alike; only
     * the bonus target is withheld when no completion is
     * attainable this step. When no genuine choice exists (gentle,
     * Easy, Power pending, transfer next, unplanned/peeked), the
     * pattern pauses with no examples or holes and the next win
     * banks directly in the tray. */
    function restoreChoiceLabels() {
      [superButton, normalButton, bannerButton, regroupButton].forEach(function (button) {
        if (button && button.dataset.patternStamp) {
          delete button.dataset.patternStamp;
          delete button.dataset.operation;
          button.removeAttribute('aria-label');
        }
      });
      if (superButton) superButton.innerHTML = iconHtml('celebrations/glowing-star', 'lt-inline') + 'Super Mystery';
    }
    function hideChoiceFork() {
      if (reviewPending()) setReviewPhase('');
      plannedChoices = null;
      choiceButtons = {};
      regroupButton.hidden = true;
      regroupButton.disabled = true;
      regroupButton.classList.remove('show');
      doc.body.classList.remove('pattern-choices');
      doc.body.classList.remove('pattern-choices-2');
      restoreChoiceLabels();
      var fork = shelf.querySelector('.pattern-fork');
      if (fork) fork.hidden = true;
      delete shelf.dataset.choices;
      delete shelf.dataset.plannedChoices;
      renderPatternPrompt();
    }
    function decorateChoiceButton(button, stamp, label, op) {
      if (!button) return;
      var choiceOp = op || operation;
      button.replaceChildren();
      /* The sign badge is always on a stamp choice: in the mixed
       * Quest the child must be able to see whether this mystery
       * adds or takes away before picking its stamp. */
      button.appendChild(operationBadge(choiceOp));
      button.appendChild(tokenEl(stamp, 'choice-token'));
      var text = doc.createElement('span');
      text.className = 'choice-label';
      text.textContent = label;
      button.appendChild(text);
      button.dataset.patternStamp = stamp;
      button.dataset.operation = choiceOp;
      button.setAttribute('aria-label', label + ': ' + operationWords(choiceOp) +
        ', earns a ' + (STAMP_LABELS[stamp] || stamp) + ' stamp' +
        (stamp === 'chest' ? ' if solved without peeking' : ''));
    }
    /* The fork connects the continuation unit to the actual
     * choice buttons. Geometry is measured from real DOM
     * rectangles in the fork's own coordinate system — origin at
     * the continuation unit's lower edge, destinations just above
     * each visible button's centre — never fixed fractions or
     * assumptions about button order/width. One trunk, a
     * horizontal distribution run, rounded corners, vertical
     * terminal segments and SVG marker arrowheads, so shaft and
     * head can never clash. Recomputed on resize / orientation /
     * mode switch / meaningful rerender; scrolling cannot
     * misalign it because every endpoint lives in the same
     * document flow. The SVG is non-interactive and no arrow
     * recommends an answer: every genuine choice gets one. */
    var forkRemeasureTimer = null;
    function renderFork(retryIndex) {
      var fork = shelf.querySelector('.pattern-fork');
      if (!fork) return;
      var presentation = currentPresentation;
      if (reviewPending() || !presentation || !presentation.showFork || !plannedChoices) {
        fork.hidden = true;
        return;
      }
      var ordered = [bannerButton, regroupButton, superButton, normalButton]
        .filter(function (button) {
          return button && !button.hidden && (!button.disabled || awaitingPresentation()) &&
            button.dataset.patternStamp &&
            plannedChoices[button.dataset.patternStamp];
        })
        .sort(function (x, y) {
          return x.compareDocumentPosition(y) &
            Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
        });
      var continuation = shelf.querySelector('.continuation-unit');
      if (ordered.length < 2 || !continuation) { fork.hidden = true; return; }
      fork.hidden = false;
      var forkRect = fork.getBoundingClientRect();
      /* Origin at the future holes about to be filled — the
       * union of the active empty slots — not the whole
       * continuation unit, so the arrows visibly come from the
       * next positions in the sequence. */
      var contRect = continuation.getBoundingClientRect();
      var holes = shelf.querySelectorAll(
        '.pattern-empty:not(.inactive)');
      if (holes.length) {
        var left = Infinity, right = -Infinity;
        var top = Infinity, bottom = -Infinity;
        holes.forEach(function (hole) {
          var r = hole.getBoundingClientRect();
          if (!r.width && !r.height) return;
          left = Math.min(left, r.left); right = Math.max(right, r.right);
          top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
        });
        if (right > left) {
          contRect = { left: left, right: right, top: top,
            bottom: bottom, width: right - left,
            height: bottom - top };
        }
      }
      var measured = forkRect.width > 0 && contRect.width > 0 &&
        ordered.every(function (button) {
          return button.getBoundingClientRect().width > 0;
        });
      var width = measured ? forkRect.width : 300;
      var height = measured && forkRect.height > 0 ? forkRect.height : 36;
      var originX = measured
        ? contRect.left + contRect.width / 2 - forkRect.left : width / 2;
      var originY = measured ? contRect.bottom - forkRect.top : 0;
      var destinations = ordered.map(function (button, i) {
        if (!measured) {
          return { stamp: button.dataset.patternStamp,
            x: width * (i + 1) / (ordered.length + 1), y: height + 6 };
        }
        var rect = button.getBoundingClientRect();
        return { stamp: button.dataset.patternStamp,
          x: rect.left + rect.width / 2 - forkRect.left,
          y: rect.top - forkRect.top - 3 };
      });
      var midY = Math.max(originY + 8, height * 0.45);
      var radius = 9;
      function n(v) { return Math.round(v * 10) / 10; }
      var paths = '<path d="M' + n(originX) + ' ' + n(originY) +
        ' L' + n(originX) + ' ' + n(midY) + '"/>';
      destinations.forEach(function (dest) {
        if (Math.abs(dest.x - originX) < 1) {
          paths += '<path marker-end="url(#pattern-fork-arrow)" d="M' +
            n(originX) + ' ' + n(midY) + ' L' + n(dest.x) + ' ' +
            n(dest.y) + '"/>';
        } else {
          var dir = dest.x > originX ? 1 : -1;
          paths += '<path marker-end="url(#pattern-fork-arrow)" d="M' +
            n(originX) + ' ' + n(midY) +
            ' L' + n(dest.x - dir * radius) + ' ' + n(midY) +
            ' Q' + n(dest.x) + ' ' + n(midY) + ' ' + n(dest.x) + ' ' +
            n(midY + radius) +
            ' L' + n(dest.x) + ' ' + n(dest.y) + '"/>';
        }
      });
      fork.innerHTML = '<svg viewBox="0 0 ' + n(width) + ' ' + n(height) +
        '" width="' + n(width) + '" height="' + n(height) +
        '" aria-hidden="true"><defs>' +
        '<marker id="pattern-fork-arrow" viewBox="0 0 10 10" refX="7.5" ' +
        'refY="5" markerWidth="8" markerHeight="8" ' +
        'markerUnits="userSpaceOnUse" orient="auto-start-reverse">' +
        '<path class="fork-head" d="M1.5 1.5 L8.5 5 L1.5 8.5"/></marker>' +
        '</defs>' + paths + '</svg>';
      fork.dataset.choices = destinations.map(function (d) {
        return d.stamp;
      }).join(',');
      fork.dataset.measured = String(measured);
      fork.dataset.originX = n(originX);
      fork.dataset.originY = n(originY);
      fork.dataset.endpoints = JSON.stringify(destinations.map(function (d) {
        return { stamp: d.stamp, x: n(d.x), y: n(d.y) };
      }));
      /* Remeasure until the geometry is real and settled. The
       * fork is often first rendered while the banner is still
       * hidden (entry opportunity, presentWin), when every rect
       * is zero and the fallback fractions point nowhere near
       * the buttons; it must retry once the banner is shown,
       * not keep the stale geometry. Once measured, one final
       * remeasure after the banner entrance animation settles
       * so endpoints sit exactly on the buttons at rest. */
      if (forkRemeasureTimer) root.clearTimeout(forkRemeasureTimer);
      var attempt = retryIndex || 0;
      var delays = [50, 150, 350, 700, 1200];
      var nextDelay = null;
      var nextAttempt = attempt + 1;
      if (!measured && attempt < delays.length) {
        nextDelay = delays[attempt];
      } else if (measured && attempt < 99) {
        nextDelay = 560;
        nextAttempt = 99;
      } else if (measured && attempt === 99) {
        /* One late pass: wide layouts can still shift after the
         * entrance settle (stage, framing, artwork). */
        nextDelay = 1000;
        nextAttempt = 100;
      }
      if (nextDelay !== null) {
        var gen = shelfAnimGen;
        forkRemeasureTimer = root.setTimeout(function () {
          forkRemeasureTimer = null;
          if (gen === shelfAnimGen) renderFork(nextAttempt);
        }, nextDelay);
      }
    }
    var forkResizeTimer = null;
    function onForkLayoutChange() {
      if (forkResizeTimer) root.clearTimeout(forkResizeTimer);
      forkResizeTimer = root.setTimeout(function () {
        forkResizeTimer = null;
        /* Re-derive from the actual buttons: a hidden/disabled
         * choice must retire its branch (or restore it), never
         * leave a stale fork. Planned problems never re-roll.
         * Mid-fusion/completion, re-rendering the shelf would
         * wipe converge transforms and restart stage emphasis,
         * so only the fork geometry is refreshed; the sequencer
         * re-renders at the next stage boundary. */
        if (!fusionShown && !completionShown && !discoveryShown) renderShelf(null);
        renderFork();
      }, 120);
    }
    root.addEventListener('resize', onForkLayoutChange);
    if (root.visualViewport) root.visualViewport.addEventListener('resize', onForkLayoutChange);
    /* Toggling reduced motion mid-beat settles to committed
     * state instead of leaving timers running against the new
     * preference. */
    if (root.matchMedia) {
      var motionQuery = root.matchMedia('(prefers-reduced-motion: reduce)');
      if (motionQuery && motionQuery.addEventListener) {
        motionQuery.addEventListener('change', function () {
          if (completionShown || discoveryShown || fusionShown || collectedOverride) {
            shelfAnimGen++;
            doc.querySelectorAll('.victory-flight, .reward-one-flight').forEach(function (n) {
              n.remove();
            });
            settlePresentation();
          }
        });
      }
    }
    root.addEventListener('orientationchange', onForkLayoutChange);
    if (root.visualViewport) {
      root.visualViewport.addEventListener('resize', onForkLayoutChange);
    }
    /* Plan the truthful next choices: pre-drawn problems behind
     * stamp-decorated buttons, exactly as drawn when chosen.
     * Planning is separate from rendering so the presentation
     * state can be derived from the actual choices, and so
     * redraws (erase, resize, animation) never re-randomize. */
    /* Plan the post-win pattern visit (Pattern Rework). The
     * visit is not a set of choices: plannedChoices holds an
     * empty sentinel object purely so the review machinery —
     * which keys "a continuation is owed" off its truthiness —
     * treats the visit as the continuation, and choiceButtons
     * stays empty so no fork or banner offer can render. The
     * visit's selection is the stash for the NEXT exercise;
     * this win's own prize was already presented at its
     * completion (the stash chosen before it flew then). */
    function planPatternVisit(win, follows) {
      plannedChoices = follows ? {} : null;
      choiceButtons = {};
      patternVisitKey = follows ? 'win:' + win.id : null;
      if (follows) {
        /* A proposal is always waiting on the pattern screen —
         * never an unguided first pick into an empty pattern. */
        patternPlayMutate(function (play) {
          return PP.ensureProposal(play, Math.random);
        });
      }
    }
    /* Fresh entry (no win yet, nothing outstanding): the entry
     * pattern view is a visit with no prize attached — the
     * child selects the stash for the first exercise, and Next
     * starts the first scheduler-chosen problem. Nothing is
     * counted here: counting happens on wins only, and the
     * stash lands when that first exercise completes. The
     * visit key is unique to THIS entry visit: a constant key
     * would collide with the persisted lastPickVisit of an
     * earlier entry visit in the same session, and the new
     * visit would open with its one pick already spent and the
     * palette dead. */
    var entryVisitCount = 0;
    function planEntryVisit() {
      plannedChoices = {};
      choiceButtons = {};
      patternVisitKey = 'entry:' + (++entryVisitCount) + ':' +
        Math.floor(Math.random() * 1e9).toString(36);
      patternPlayMutate(function (play) {
        return PP.ensureProposal(play, Math.random);
      });
    }
    function planChoices(avoid, entry) {
      if ((session.journey.active && session.journey.active.inverse) ||
          (root.InverseQuest && root.InverseQuest.preview)) {
        hideChoiceFork();
        return null;
      }
      /* Reservable on any page: the reserved stamp is planned in
       * the journey's reservationOperation (the contrast operation
       * when both are enabled), which may be this page's operation
       * or the other one. Ordinary choices plan in the scheduler's
       * persisted next operation — retargeted first if a grown-up
       * just disabled it, ensured from the entry operation on a
       * fresh session — and a replan reuses that persisted choice. */
      var reservable = obligation('power') && !session.journey.active &&
        !session.journey.reservation;
      if (!guidedEnabled() || (forcedContext() && !reservable) || !bannerButton) {
        hideChoiceFork();
        if (obligation('transfer') || session.journey.reservation) {
          /* Transfer next is a forced step: no mode switch may
           * skip it or smuggle an unplanned eligible stamp in. */
          if (superButton) { superButton.hidden = true; superButton.disabled = true; }
          if (normalButton) { normalButton.hidden = true; normalButton.disabled = true; }
        }
        return null;
      }
      var nextOp;
      if (reservable) {
        if (progression.retargetReservationOperation) {
          progression.retargetReservationOperation(enabledOps());
          updateSession();
        }
        nextOp = session.journey.reservationOperation ||
          obligation('power').operation;
        if (enabledOps().indexOf(nextOp) === -1) nextOp = enabledOps()[0];
      } else {
        progression.retargetNextOperation(enabledOps());
        updateSession();
        nextOp = progression.ensureNextOperation(operation, enabledOps());
        updateSession();
      }
      if (!engineFor(nextOp) || !patternOfferable(nextOp)) { hideChoiceFork(); return null; }
      /* The fork always plans in ordinary mode: a Super exercise
       * is a single pattern-chosen exercise, never a visit mode,
       * so there is no "stay super / See them" fork variant. The
       * chest stamp — the only Super entry — always rides the
       * Super Mystery button, the star always rides Next. */
      var chestAvailable = mentalAnswerEnabled();
      var wanted = [];
      wanted.push('star');
      wanted.push('regroup');
      if (chestAvailable) wanted.push('chest');
      if (wanted.length < 2) { hideChoiceFork(); return null; }
      plannedChoices = {};
      choiceButtons = {};
      wanted.forEach(function (stamp) {
        /* Avoid repeating the just-won numbers only within the
         * same operation — the same pair in the other operation is
         * a different mystery. */
        var avoids = Object.keys(plannedChoices)
          .map(function (key) { return plannedChoices[key]; });
        if (avoid && (!avoid.operation || avoid.operation === nextOp)) {
          avoids.unshift(avoid);
        }
        var problem = planCategoryProblem(nextOp, currentRange(), stamp,
          { rand: Math.random, avoid: avoids, gentle: gentle });
        if (problem) {
          plannedChoices[stamp] = { stamp: stamp,
            mode: stamp === 'chest' ? 'super' : 'normal',
            a: problem.a, b: problem.b, operation: nextOp, range: currentRange() };
        }
      });
      var available = Object.keys(plannedChoices);
      if (!plannedChoices.star || !plannedChoices.regroup) { hideChoiceFork(); return null; }
      if (plannedChoices.star) choiceButtons.star = bannerButton;
      if (plannedChoices.chest) choiceButtons.chest = superButton;
      if (plannedChoices.regroup) choiceButtons.regroup = regroupButton;
      if (choiceButtons.star) {
        decorateChoiceButton(choiceButtons.star, 'star', 'Next', nextOp);
      }
      if (choiceButtons.regroup) {
        regroupButton.hidden = false;
        regroupButton.disabled = false;
        regroupButton.classList.add('show');
        decorateChoiceButton(regroupButton, 'regroup', 'Mystery', nextOp);
      } else {
        regroupButton.hidden = true;
        regroupButton.disabled = true;
      }
      if (choiceButtons.chest) {
        choiceButtons.chest.hidden = false;
        choiceButtons.chest.disabled = false;
        choiceButtons.chest.classList.add('show');
        decorateChoiceButton(choiceButtons.chest, 'chest',
          'Super Mystery', nextOp);
      }
      doc.body.classList.add('pattern-choices');
      doc.body.classList.toggle('pattern-choices-2', available.length === 2);
      applyCompletionGate();
      shelf.dataset.choices = available.join(',');
      shelf.dataset.plannedChoices = JSON.stringify(plannedChoices);
      return plannedChoices;
    }
    /* Restore the actionable pattern interface with genuine
     * planned stamp choices, without recording or celebrating
     * anything. Shared by fresh entry/resume. */
    function presentEntryOpportunity() {
      /* Pattern Rework (2026-12-25): the post-win opportunity IS
       * the pattern visit — presentWin already planned it
       * (plannedChoices holds the visit sentinel). No fork, no
       * stamp choices, no attainability gate: the pattern screen
       * appears after every counted win and offers the palette
       * plus the single Next. */
      if (patternPlayEnabled()) {
        if (!plannedChoices) planEntryVisit();
        shelfToBanner();
        renderShelf(null);
        renderFork();
        attemptVisitSong();
        return true;
      }
      if (!patternOfferable(nextPatternOperation()) || forcedContext()) return false;
      shelfToBanner();
      offerPattern();
      var planned = planChoices(null, true);
      if (!planned) return false;
      /* Choices must be visible before deriving presentation,
       * or the entry state reads as paused/no-choice. */
      [bannerButton, superButton, normalButton, regroupButton]
        .forEach(function (b) {
          if (b && b.dataset.patternStamp) {
            b.hidden = false; b.disabled = false;
          }
        });
      renderShelf(null);
      renderFork();
      return true;
    }
    function startChoice(stamp) {
      /* Pattern Rework (2026-12-25): stamp choices no longer
       * exist — the next exercise is scheduler-chosen only, and
       * Super Mystery is an ordinary scheduler citizen, never a
       * pattern choice. Kept on the engine surface so shared
       * callers (banner buttons, the Super button) fall through
       * to their ordinary continuation exactly as they did when
       * no choice was planned. */
      return false;
    }
    function startChoiceForButton(which) {
      return false;
    }
    regroupButton.addEventListener('click', function () {
      if (hooks.canStartChoice && !hooks.canStartChoice()) return;
      startChoice('regroup');
    });

    /* ---- eraser: child-directed, non-destructive repair ---- */
    function setEraserArmed(armed) {
      if (reviewPending()) return;
      if (eraserArmed === !!armed && !armed) return;
      eraserArmed = !!armed && patternEnabled() && !forcedContext() &&
        !completionShown && !discoveryShown;
      if (fusionShown || collectedOverride) {
        /* Interacting mid-reward settles the unfinished
         * presentation instantly to the committed quantity —
         * no mandatory waiting — then the eraser arms against
         * the settled, truthfully re-derived presentation. */
        shelfAnimGen++;
        doc.querySelectorAll('.victory-flight, .reward-one-flight')
          .forEach(function (n) { n.remove(); });
        settlePresentation();
        eraserArmed = !!armed && patternEnabled() &&
          !forcedContext() && !completionShown && !discoveryShown;
      }
      renderShelf(null);
      renderFork();
      var eraser = shelf.querySelector('.pattern-eraser');
      if (eraser && doc.activeElement === doc.body) {
        eraser.focus({ preventScroll: true });
      }
    }
    function onPatternToken(eventId, el) {
      if (!eraserArmed) {
        var eraser = shelf.querySelector('.pattern-eraser');
        if (eraser) {
          eraser.classList.remove('cue');
          void eraser.offsetWidth;
          eraser.classList.add('cue');
        }
        return;
      }
      eraseStamp(eventId, el && el.getBoundingClientRect
        ? el.getBoundingClientRect() : null);
    }
    function completionStamps(completion) {
      var byId = {};
      session.pattern.events.forEach(function (e) { byId[e.id] = e.stamp; });
      return completion.attemptIds.map(function (id) { return byId[id]; })
        .filter(Boolean);
    }
    function snapshotCollected() {
      var totals = PV.totals(session.pattern);
      return {
        total: totals.total, collected: totals.collected,
        active: totals.active,
        collectedStamps: PV.collectedEvents(session.pattern)
          .map(function (e) { return e.stamp; }),
        activeIds: PV.activeEvents(session.pattern)
          .map(function (e) { return e.id; })
      };
    }
    /* Settle every presentation beat to the committed state. Any
     * interruption — next problem, reload, mode/theme change —
     * lands here, so the chip and shelf always tell the truth
     * while solving. A fresh invitation may be offered now that
     * the completion focal point has passed. */
    function resetPresentationBeats() {
      completionShown = null;
      discoveryShown = null;
      patternBonusReward = null;
      collectedOverride = null;
      chipOverride = null;
      fusionShown = null;
      doc.body.classList.remove('fusion-focus');
      setRewardPhase('');
    }
    function settlePresentation() {
      resetPresentationBeats();
      if (PV && patternEnabled() && !forcedContext()) {
        offerPattern();
      }
      renderShelf(null);
      renderFork();
      maybeReviewReady();
    }
    /* One observable phase marker for the unified reward
     * sequence (celebrate -> transform -> travel -> arrived ->
     * regroup stages), mirrored on the reward row and shelf so
     * recordings and tests can verify order, not just outcomes. */
    function setRewardPhase(phase) {
      rewardRow.dataset.rewardPhase = phase || '';
      shelf.dataset.rewardPhase = phase || '';
    }
    /* ---- fusion choreography ----
     * Quantity grouping as three perceptual stages per wave
     * (PV.fusionWaves: independent fusions parallel in one wave,
     * dependent fusions sequential waves, no skipped boundary):
     *   Establish — the actual constituents, in their collected
     *     positions, grouped with plus signs and an equation
     *     line, held long enough to identify what will combine;
     *   Converge — those same elements physically move to their
     *     group's centre (awaited WAAPI animations, not timers
     *     overlapping the next stage);
     *   Fuse and recognize — the numeral tile appears where its
     *     constituents converged and is held, equation complete,
     *     next wave's constituents softly ringed so dependency
     *     reads as continuity.
     * Then tiles FLIP-slide into canonical settled order.
     * Accounting was committed atomically before any of this;
     * starting the next problem settles instantly (generation
     * guard after every await), so no stage is mandatory
     * waiting. Timings refined by watching recordings at normal
     * speed; later dependent waves are a little brisker because
     * their constituents were just recognized. Reduced motion
     * keeps the staged holds and equation, drops the movement. */
    var FUSION_PITCH = { 5: 392, 10: 440, 50: 523, 100: 587 };
    function fusionTiming(waveIndex) {
      if (reduced()) {
        return waveIndex === 0
          ? { establish: 700, converge: 60, recognize: 900 }
          : { establish: 550, converge: 60, recognize: 800 };
      }
      return waveIndex === 0
        ? { establish: 900, converge: 700, recognize: 900 }
        : { establish: 600, converge: 650, recognize: 850 };
    }
    function beatWait(ms) {
      return new Promise(function (resolve) {
        root.setTimeout(resolve, ms);
      });
    }
    /* FLIP: capture tile positions, re-render, slide tiles from
     * their old positions to the new layout instead of jumping. */
    function flipRender(render) {
      var before = {};
      rewardGroups.querySelectorAll('[data-flip-key]').forEach(function (el) {
        before[el.dataset.flipKey] = el.getBoundingClientRect();
      });
      render();
      if (reduced()) return;
      rewardGroups.querySelectorAll('[data-flip-key]').forEach(function (el) {
        var prev = before[el.dataset.flipKey];
        if (!prev || !el.animate) return;
        var now = el.getBoundingClientRect();
        var dx = prev.left + prev.width / 2 - (now.left + now.width / 2);
        var dy = prev.top + prev.height / 2 - (now.top + now.height / 2);
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        el.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
          { transform: 'translate(0,0)' }
        ], { duration: 480, easing: 'cubic-bezier(.3,.7,.3,1)' });
      });
    }
    function convergeFusion(gen, duration) {
      var animations = [];
      rewardGroups.querySelectorAll('.pattern-fusion').forEach(function (group) {
        group.classList.remove('phase-establish');
        group.classList.add('phase-converge');
        group.dataset.phase = 'converge';
        var line = group.querySelector('.fusion-line');
        if (!line) return;
        var lineRect = line.getBoundingClientRect();
        var cx = lineRect.left + lineRect.width / 2;
        var cy = lineRect.top + lineRect.height / 2;
        group.querySelectorAll('.fusion-plus').forEach(function (plus) {
          var plusAnim = plus.animate && !reduced()
            ? plus.animate([{ opacity: 1 }, { opacity: 0 }],
                { duration: duration * 0.6, fill: 'forwards' })
            : null;
          if (plusAnim && plusAnim.finished) {
            animations.push(plusAnim.finished);
          } else if (!plusAnim) {
            plus.style.opacity = '0';
          }
        });
        group.querySelectorAll('.fusion-constituent').forEach(function (el) {
          if (reduced() || !el.animate) return;
          var rect = el.getBoundingClientRect();
          var dx = cx - (rect.left + rect.width / 2);
          var dy = cy - (rect.top + rect.height / 2);
          var anim = el.animate([
            { transform: 'translate(0,0) scale(1.06)', opacity: 1 },
            { transform: 'translate(' + dx * 0.55 + 'px,' +
                (dy * 0.55 - 7) + 'px) scale(0.92)', opacity: 1,
              offset: 0.55 },
            { transform: 'translate(' + dx + 'px,' + dy +
                'px) scale(0.45)', opacity: 0.12 }
          ], { duration: duration,
            easing: 'cubic-bezier(.45,.05,.25,1)',
            fill: 'forwards' });
          if (anim && anim.finished) animations.push(anim.finished);
        });
      });
      var row = rewardGroups.querySelector('.victory-collected');
      if (row) row.dataset.fusionPhase = 'converge';
      shelf.dataset.fusionPhase = 'converge';
      if (!animations.length) return beatWait(duration);
      /* Converge holds its full perceptual duration even if an
       * animation reports finished early, and never strands the
       * sequencer if a timeline pauses. */
      return Promise.race([
        Promise.all(animations.map(function (finished) {
          return finished.catch(function () {});
        }).concat([beatWait(duration)])),
        beatWait(duration + 300)
      ]).then(function () { void gen; });
    }
    async function runFusion(gen, beforeCollected, afterCollected, options) {
      var settleAtEnd = !options || options.settle !== false;
      var waves = PV.fusionWaves(beforeCollected, afterCollected);
      if (!waves.length) {
        if (gen === shelfAnimGen && settleAtEnd) {
          flipRender(settlePresentation);
        }
        return;
      }
      /* The pattern structure that earned this reward stays
       * visible while its one regroups; only the caller's final
       * settle clears completion/discovery. The counter already
       * incremented on arrival and does not change again. */
      collectedOverride = { value: afterCollected, stamps: [] };
      chipOverride = afterCollected;
      fusionShown = { before: beforeCollected, after: afterCollected,
        waves: waves, waveIndex: 0, phase: 'establish',
        groupWidths: null };
      doc.body.classList.add('fusion-focus');
      for (var i = 0; i < waves.length; i++) {
        if (gen !== shelfAnimGen || !fusionShown) return;
        var wave = waves[i];
        var timing = fusionTiming(i);
        fusionShown.waveIndex = i;
        fusionShown.phase = 'establish';
        setRewardPhase('regroup-establish');
        fusionShown.groupWidths = null;
        if (i === 0) { renderShelf(null); } else { flipRender(function () { renderShelf(null); }); }
        renderFork();
        fusionShown.groupWidths = Array.from(
          rewardGroups.querySelectorAll('.pattern-fusion')).map(function (group) {
            return Math.ceil(group.getBoundingClientRect().width);
          });
        /* The transformation must be in view before it begins.
         * Frame once, at the first wave; later waves happen in
         * the same place and must not fight a child who scrolled
         * to the live choice buttons. */
        if (i === 0) await frameFocal([rewardRow, shelf]);
        if (gen !== shelfAnimGen || !fusionShown) return;
        rewardGroups.querySelectorAll('.pattern-fusion').forEach(function (group) {
          group.classList.add('fusion-live');
        });
        tone(FUSION_PITCH[wave.size], 0, 380, 'triangle', 0.045);
        tone(FUSION_PITCH[wave.size] * 1.5, 220, 420, 'triangle', 0.04);
        await beatWait(timing.establish);
        if (gen !== shelfAnimGen || !fusionShown) return;
        fusionShown.phase = 'converge';
        setRewardPhase('regroup-converge');
        if (!reduced()) {
          gliss(FUSION_PITCH[wave.size],
            FUSION_PITCH[wave.size] * 1.5, timing.converge);
        }
        await convergeFusion(gen, timing.converge);
        if (gen !== shelfAnimGen || !fusionShown) return;
        fusionShown.phase = 'recognize';
        setRewardPhase('regroup-recognize');
        renderShelf(null);
        renderFork();
        fusionLive.textContent = wave.constituents.join(' plus ') +
          ' make ' + wave.size + '. ' + fusionShown.after +
          ' collected victories.';
        tone(FUSION_PITCH[wave.size] * 1.5, 0, 650, 'triangle', 0.06);
        tone(FUSION_PITCH[wave.size] * 2, 90, 700, 'triangle', 0.05);
        await beatWait(timing.recognize);
        if (gen !== shelfAnimGen || !fusionShown) return;
      }
      fusionShown = null;
      if (settleAtEnd) {
        flipRender(settlePresentation);
      } else {
        /* Canonical grouped quantity only now, after recognize;
         * tiles FLIP from the fusion group's place into the row. */
        collectedOverride = { value: afterCollected, stamps: [] };
        chipOverride = afterCollected;
        flipRender(function () { renderShelf(null); });
        await beatWait(reduced() ? 300 : 380);
      }
      renderFork();
    }
    /* Completion choreography, presentation only — payment and
     * persistence were committed atomically in the ledger. Each
     * meaningful event gets its own perceptual moment, sequenced
     * on animation completion:
     *   1. the final earned symbol visibly arrives in the
     *      completed structure (discovery: three earned units;
     *      generated: two ghost examples + earned continuation);
     *   2. the newly earned arithmetic stamp (never the
     *      previously counted attempt stamps) transforms into a
     *      numerical 1, travels to the reward row, increments
     *      the counter on arrival and regroups if needed;
     *   3. the rosette reveals inside the structure, then
     *      follows the same sequence as the one new bonus reward;
     *   4. the completed structure fades in place (examples and
     *      attempt stamps never travel or count again), then
     *      settle to the committed quantity. */
    async function runCompletion(gen, arrival) {
      try {
        await runCompletionInner(gen, arrival);
      } catch (e) {
        if (gen === shelfAnimGen) settlePresentation();
      }
    }
    async function runCompletionInner(gen, arrival) {
      var shown = completionShown;
      if (!shown) return;
      doc.body.classList.add('fusion-focus');
      await arrival;
      if (gen !== shelfAnimGen || completionShown !== shown) return;
      await frameFocal([shelf]);
      if (gen !== shelfAnimGen || completionShown !== shown) return;
      /* No structure celebration in the shelf (Matt, 2026-12-24:
       * one pattern, one dance). The completed structure — every
       * actual unit, ghost examples still distinguished on a
       * generated completion — stays rendered as the accounting
       * surface: the arithmetic stamp transforms from its slot
       * in it, the rosette reveals inside it, and it collapses
       * in place below. It is never outlined/shaken as a
       * performance of its own; the pattern's single dance is
       * the separate celebration stage the quest presents after
       * this beat (presentWin is its ready promise). Rapid
       * continuation cancels via the generation guard;
       * accounting is already exact. */
      /* The arithmetic stamp sits in the completed structure;
       * its reward representation now transforms into a 1 and
       * travels. Previously counted attempt stamps stay exactly
       * where they are. A repair completion has no arithmetic
       * reward — only the bonus below is new. */
      if (shown.arithmeticReward) {
        var doneTokens = shelf.querySelectorAll(
          '.pattern-completion .pattern-done-token');
        var lastDone = doneTokens.length
          ? doneTokens[doneTokens.length - 1] : null;
        var arithRect = lastDone
          ? lastDone.getBoundingClientRect() : null;
        var arithOk = await presentRewardOne(gen,
          shown.arithmeticReward, arithRect,
          { settle: false, faceIcon: shown.faceIcon,
            celebrateMs: REWARD_TIMING.celebrateBrief });
        if (!arithOk || gen !== shelfAnimGen ||
            completionShown !== shown) return;
      }
      /* The rosette's space is reserved inside the structure
       * from the start (the plus-wrap occupies its slot while
       * invisible), so the bonus appears INSIDE the completed
       * pattern — never as extra space added to it. It gets no
       * in-place celebration hold of its own: the counter does
       * not increment yet, and the rosette transforms and
       * travels through the same unified reward sequence as
       * every other newly earned reward (presentRewardOne
       * below), incrementing only on its arrival. */
      if (!shown.rosetteVisible) {
        shown.rosetteVisible = true;
        fusionLive.textContent =
          'Pattern complete: one extra victory.';
        renderShelf(null);
        renderFork();
      }
      if (shown.bonusReward) {
        var bonusEl = shelf.querySelector(
          '.pattern-completion .pattern-bonus-token');
        var bonusRect = bonusEl
          ? bonusEl.getBoundingClientRect() : null;
        var bonusOk = await presentRewardOne(gen, shown.bonusReward,
          bonusRect,
          { settle: false, celebrateMs: REWARD_TIMING.celebrateBrief });
        if (!bonusOk || gen !== shelfAnimGen ||
            completionShown !== shown) return;
      }
      /* Collapse in place: the completed structure fades where
       * it stands and remaining stamps slide into the closed-up
       * sequence. Nothing travels to the collection here —
       * every stamp in the structure was already counted when
       * it was earned, and the bonus was counted on its own
       * arrival above. */
      var tokenRects = {};
      shelf.querySelectorAll('[data-event-id]').forEach(function (el) {
        tokenRects[el.dataset.eventId] = el.getBoundingClientRect();
      });
      shown.phase = 'transfer';
      renderShelf(null);
      renderFork();
      var done = shelf.querySelector('.pattern-completion');
      if (done && !reduced() && done.animate) {
        done.animate([
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(.94)' }
        ], { duration: 480, easing: 'ease-in', fill: 'forwards' });
      }
      if (!reduced()) {
        shelf.querySelectorAll('[data-event-id]').forEach(function (el) {
          var prev = tokenRects[el.dataset.eventId];
          if (!prev || !el.animate) return;
          var now = el.getBoundingClientRect();
          var dx = prev.left - now.left, dy = prev.top - now.top;
          if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
          el.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
            { transform: 'translate(0,0)' }
          ], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
        });
      }
      await beatWait(reduced() ? 300 : 520);
      if (gen !== shelfAnimGen || completionShown !== shown) return;
      flipRender(settlePresentation);
      renderFork();
    }
    /* Discovery accounting, presentation only — the two units
     * stay active and unpaid. The final stamp arrives, the shelf
     * frames, recognition is announced (live region only), then
     * the newly earned stamp transforms into a 1, travels,
     * increments on arrival and regroups if needed. The
     * discovered structure is NOT celebrated in the shelf (Matt,
     * 2026-12-24: one pattern, one dance): no glow performance,
     * no notes, no hold — the pattern's single dance is the
     * separate celebration stage that follows via the quest's
     * ready promise, exactly like completion; the gate holds
     * continuation only until that stage starts (the shared
     * receipt beat releases it at performance start).
     * Previously counted stamps (including any swept into the
     * collection by the bound) never travel or count again. */
    /* The discovery presentation's reward flights, in order:
     * the win's own reward (wearing the landed stash's face),
     * then the Pattern Play completion's emblem award when one
     * rides this win — before the settle, the same order
     * runCompletion uses for a stamp-pattern bonus. Resolves
     * false when the presentation was superseded. */
    async function presentDiscoveryRewards(gen, shown) {
      if (shown.reward) {
        var slotEl = shown.reward.eventId
          ? shelf.querySelector('[data-event-id="' +
              shown.reward.eventId + '"]') : null;
        var slotRect = slotEl ? slotEl.getBoundingClientRect() : null;
        var rewardOk = await presentRewardOne(gen, shown.reward,
          slotRect,
          { settle: false, faceIcon: shown.faceIcon,
            celebrateMs: REWARD_TIMING.celebrateBrief });
        if (!rewardOk || gen !== shelfAnimGen ||
            discoveryShown !== shown) return false;
      }
      if (patternBonusReward) {
        var bonusOk = await presentRewardOne(gen, patternBonusReward,
          null, { settle: false,
            celebrateMs: REWARD_TIMING.celebrateBrief });
        if (!bonusOk || gen !== shelfAnimGen ||
            discoveryShown !== shown) return false;
      }
      return true;
    }
    async function runDiscovery(gen, arrival, beforeCollected, afterCollected) {
      try {
        await runDiscoveryInner(gen, arrival, beforeCollected, afterCollected);
      } catch (e) {
        if (gen === shelfAnimGen) settlePresentation();
      }
    }
    async function runDiscoveryInner(gen, arrival, beforeCollected, afterCollected) {
      void beforeCollected; void afterCollected;
      var shown = discoveryShown;
      if (!shown) return;
      doc.body.classList.add('fusion-focus');
      await arrival;
      if (gen !== shelfAnimGen || discoveryShown !== shown) return;
      await frameFocal([shelf]);
      if (gen !== shelfAnimGen || discoveryShown !== shown) return;
      fusionLive.textContent = 'Pattern discovered: repeating ' +
        shown.core.map(function (stamp) {
          return STAMP_LABELS[stamp] || stamp;
        }).join(', ') + '.';
      renderShelf(null);
      renderFork();
      if (!await presentDiscoveryRewards(gen, shown)) return;
      discoveryShown = null;
      doc.body.classList.remove('fusion-focus');
      flipRender(settlePresentation);
      renderFork();
    }
    function eraseStamp(eventId, originRect) {
      if (reviewPending() || awaitingPresentation()) return null;
      if (!PV || gentle || !patternEnabled() || forcedContext() ||
          completionShown || discoveryShown) return null;
      if (!derivePresentation().showEraser && !pendingPreviewInfo()) {
        return null;
      }
      var before = snapshotCollected();
      var tokenRects = {};
      shelf.querySelectorAll('[data-event-id]').forEach(function (el) {
        tokenRects[el.dataset.eventId] = el.getBoundingClientRect();
      });
      var eraseOptions = patternOptions();
      eraseOptions.allowInvitationCompletion =
        !!currentPresentation && currentPresentation.showExamples &&
        currentPresentation.canChoose;
      var result = progression.repair(eventId, operation, eraseOptions.allowInvitationCompletion);
      if (!result) return null;
      updateSession();
      if (!result.erasedId) return result;
      var gen = ++shelfAnimGen;
      eraserArmed = false;
      fusionShown = null;
      doc.querySelectorAll('.victory-flight, .reward-one-flight').forEach(function (n) {
        n.remove();
      });
      var after = snapshotCollected();
      /* Repair never earns an arithmetic reward: the erased
       * stamp was already counted when it was earned, so it
       * must not travel to the collection or be counted again.
       * The row and counter stay at the before total; only a
       * repair-completion bonus is new, and it follows the
       * unified reward sequence after the structure beat. */
      collectedOverride = { value: before.total,
        stamps: before.collectedStamps };
      chipOverride = before.total;
      if (result.completion) {
        completionShown = {
          core: result.completion.core, kind: result.completion.kind,
          attemptIds: result.completion.attemptIds,
          attemptStamps: completionStamps(result.completion),
          bankedStamps: (result.completion.bankedIds || []).map(function (id) {
            var stamp = null;
            session.pattern.events.forEach(function (e) {
              if (e.id === id) stamp = e.stamp;
            });
            return stamp;
          }).filter(Boolean),
          beforeCollected: before.collected,
          afterCollected: after.collected,
          beforeTotal: before.total, afterTotal: after.total,
          arithmeticReward: null,
          bonusReward: { stamp: 'pattern', from: before.total,
            to: after.total },
          rosetteVisible: false, phase: 'structure'
        };
        if (reduced()) MUSIC.chord(true);
      } else if (result.discovery) {
        discoveryShown = Object.assign({}, result.discovery,
          { reward: null });
      }
      renderShelf(null);
      renderFork();
      /* Remaining stamps slide into the closed-up sequence;
       * the erased stamp simply leaves the pattern — its value
       * already sits in the reward row from when it was earned. */
      if (!reduced()) {
        shelf.querySelectorAll('[data-event-id]').forEach(function (el) {
          var prev = tokenRects[el.dataset.eventId];
          if (!prev || !el.animate) return;
          var now = el.getBoundingClientRect();
          var dx = prev.left - now.left, dy = prev.top - now.top;
          if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
          el.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
            { transform: 'translate(0,0)' }
          ], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
        });
      }
      void originRect;
      if (result.completion || result.discovery) {
        applyCompletionGate();
        var milestoneReady = result.completion
          ? runCompletion(gen, Promise.resolve())
          : runDiscovery(gen, Promise.resolve(),
              before.collected, after.collected);
        /* Collection-induced completion/discovery gets the same
         * separate celebration display: the quest presents the
         * pattern stage after the shelf beat; the gate holds
         * only until that stage starts, exactly like an
         * arithmetic milestone (shared receipt beat). */
        if (hooks.onPatternMilestone) {
          var lc = session.lastCompleted || {};
          hooks.onPatternMilestone({
            id: session.journey.presentation.id,
            ready: milestoneReady,
            achievement: session.journey.presentation.achievement,
            math: root.QuestProgression.completedMath(lc, operation)
          });
        }
      } else {
        /* Plain repair: total unchanged, nothing to count or
         * regroup — settle straight to the committed state. */
        collectedOverride = null;
        chipOverride = null;
        renderShelf(null);
        renderFork();
      }
      return result;
    }
    /* Document-coordinate flight: the clone is absolutely
     * positioned at the document origin, so scrolling carries it
     * with the page and it can never drift from its target. */
    function flyToken(stamp, originRect, targetEl, gen, done) {
      var resolveLanding;
      var landing = new Promise(function (resolve) {
        resolveLanding = resolve;
      });
      var finish = function () {
        if (done) done();
        resolveLanding();
      };
      if (reduced() || !originRect || !targetEl || !doc.body.animate) {
        finish();
        return landing;
      }
      var target = targetEl.getBoundingClientRect();
      if ((!originRect.width && !originRect.height) ||
          (!target.width && !target.height)) { finish(); return landing; }
      var flyer = tokenEl(stamp, 'victory-flight');
      flyer.style.left = (originRect.left + (root.scrollX || 0) +
        originRect.width / 2 - 15) + 'px';
      flyer.style.top = (originRect.top + (root.scrollY || 0) +
        originRect.height / 2 - 15) + 'px';
      doc.body.appendChild(flyer);
      var dx = target.left + target.width / 2 -
        (originRect.left + originRect.width / 2);
      var dy = target.top + target.height / 2 -
        (originRect.top + originRect.height / 2);
      var anim = flyer.animate([
        { transform: 'translate(0,0) scale(1.25)', opacity: 1 },
        { transform: 'translate(' + dx * 0.55 + 'px,' + (dy * 0.55 - 46) +
          'px) scale(1.1)', opacity: 1, offset: 0.6 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)', opacity: 1 }
      ], { duration: 600, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
      var landedDone = false;
      var landed = function () {
        if (landedDone) return;
        landedDone = true;
        flyer.remove();
        /* The landing promise always resolves so sequencers can
         * check their generation and stop; the callback only
         * fires for the current generation. */
        if (gen === shelfAnimGen && done) done();
        resolveLanding();
      };
      if (anim && anim.finished && anim.finished.then) anim.finished.then(landed, landed);
      /* A paused timeline must never strand the sequencer. */
      root.setTimeout(landed, 950);
      return landing;
    }

    /* ---- the one unified reward sequence ----
     * Every newly earned reward — ordinary win, pattern
     * discovery stamp, pattern completion stamp, completion
     * bonus rosette, repair-completion bonus — follows exactly:
     *   1. celebrate the earned stamp where it was earned;
     *   2. smoothly transform its representation into a
     *      numerical 1 (a flip/crossfade morph, never a swap);
     *   3. the 1 travels to the reward collection, landing in a
     *      dashed pending slot reserved beside the previous
     *      quantity;
     *   4. on arrival the counter increments and the individual
     *      one appears in that slot, ungrouped, and is held;
     *   5. only then, if a boundary was reached, the constituent
     *      badges establish -> converge -> recognize into the
     *      larger denomination (runFusion).
     * Previously counted stamps never enter this sequence: they
     * do not travel and are not counted again. Accounting was
     * committed before presentation; interruption settles. */
    var REWARD_TIMING = {
      celebrate: 650, celebrateBrief: 380, transform: 550,
      travel: 720, arrivedHold: 700,
      reducedCelebrate: 500, reducedTransform: 450,
      reducedTravel: 300,
      reducedArrivedHold: 700
    };
    function flyRewardOne(stamp, originRect, gen, celebrateMs, faceIcon) {
      rewardRow.hidden = false;
      /* The pending slot is the exact landing place; if it (or
       * the origin) measures zero — a hidden ancestor, a layout
       * that has not settled — fall back to the nearest visible
       * reward element / the equation answer rather than waiting
       * through the phases with nothing on screen. */
      function usable(rect) {
        return rect && (rect.width || rect.height) ? rect : null;
      }
      var origin = usable(originRect);
      if (!origin) {
        var eqEl = doc.querySelector('#eq-q');
        origin = eqEl && usable(eqEl.getBoundingClientRect());
      }
      var pendingEl = rewardGroups.querySelector('.reward-pending-one');
      var target = null;
      [pendingEl, rewardGroups, chip, rewardRow].forEach(function (el) {
        if (!target && el) target = usable(el.getBoundingClientRect());
      });
      if (!origin || !target) {
        /* No measurable geometry (e.g. headless DOM): keep the
         * staged order and accounting, nothing to show. */
        setRewardPhase('celebrate');
        return beatWait(reduced() ? REWARD_TIMING.reducedCelebrate
          : (celebrateMs || REWARD_TIMING.celebrate))
          .then(function () { setRewardPhase('transform'); })
          .then(function () {
            return beatWait(reduced() ? REWARD_TIMING.reducedTransform
              : REWARD_TIMING.transform);
          })
          .then(function () { setRewardPhase('travel'); })
          .then(function () {
            return beatWait(reduced() ? REWARD_TIMING.reducedTravel
              : REWARD_TIMING.travel);
          });
      }
      originRect = origin;
      if (reduced() || !doc.body.animate) {
        /* Reduced motion keeps the staged holds and order, drops
         * the movement — but the stamp and its numerical 1 are
         * still shown: celebrate at the origin, swap faces in
         * place, then appear at the pending slot for the travel
         * hold. Nothing moves, nothing is invisible. */
        var still = tokenEl(stamp, 'reward-one-flight');
        if (faceIcon) still.innerHTML = patternIconHtml(faceIcon);
        still.dataset.stamp = stamp;
        var stillStamp = doc.createElement('span');
        stillStamp.className = 'reward-one-stamp';
        while (still.firstChild) {
          stillStamp.appendChild(still.firstChild);
        }
        var stillBadge = doc.createElement('span');
        stillBadge.className = 'reward-one-badge';
        stillBadge.textContent = '1';
        still.append(stillStamp, stillBadge);
        var place = function (rect) {
          still.style.left = (rect.left + (root.scrollX || 0) +
            rect.width / 2 - 17) + 'px';
          still.style.top = (rect.top + (root.scrollY || 0) +
            rect.height / 2 - 17) + 'px';
        };
        place(originRect);
        doc.body.appendChild(still);
        still.dataset.phase = 'celebrate';
        setRewardPhase('celebrate');
        return beatWait(REWARD_TIMING.reducedCelebrate)
          .then(function () {
            if (gen !== shelfAnimGen) { still.remove(); return null; }
            still.dataset.phase = 'transform';
            setRewardPhase('transform');
            stillStamp.style.opacity = '0';
            stillBadge.style.opacity = '1';
            return beatWait(REWARD_TIMING.reducedTransform);
          })
          .then(function () {
            if (gen !== shelfAnimGen) { still.remove(); return null; }
            still.dataset.phase = 'travel';
            setRewardPhase('travel');
            place(target);
            return beatWait(REWARD_TIMING.reducedTravel);
          })
          .then(function () { still.remove(); });
      }
      var flyer = tokenEl(stamp, 'reward-one-flight');
      /* Pattern Play: the flying prize wears the child's picked
       * icon as its face; the stamp identity (dataset + landing
       * regroup) is the win's own. */
      if (faceIcon) flyer.innerHTML = patternIconHtml(faceIcon);
      flyer.dataset.stamp = stamp;
      /* Stamp face and numerical-1 face share the flyer so the
       * transform is a continuous morph of one object. */
      var stampFace = doc.createElement('span');
      stampFace.className = 'reward-one-stamp';
      while (flyer.firstChild) stampFace.appendChild(flyer.firstChild);
      var badge = doc.createElement('span');
      badge.className = 'reward-one-badge';
      badge.textContent = '1';
      flyer.append(stampFace, badge);
      flyer.style.left = (originRect.left + (root.scrollX || 0) +
        originRect.width / 2 - 17) + 'px';
      flyer.style.top = (originRect.top + (root.scrollY || 0) +
        originRect.height / 2 - 17) + 'px';
      doc.body.appendChild(flyer);
      var dx = target.left + target.width / 2 -
        (originRect.left + originRect.width / 2);
      var dy = target.top + target.height / 2 -
        (originRect.top + originRect.height / 2);
      var phase = function (anims, ms) {
        var list = (Array.isArray(anims) ? anims : [anims])
          .filter(Boolean);
        /* Each stage holds its full duration for recognition,
         * coordinated with actual animation completion and
         * capped so a paused timeline cannot strand it. */
        return Promise.race([
          Promise.all(list.map(function (anim) {
            return Promise.resolve(anim && anim.finished)
              .catch(function () {});
          }).concat([beatWait(ms)])),
          beatWait(ms + 350)
        ]);
      };
      var celebrateDur = celebrateMs || REWARD_TIMING.celebrate;
      flyer.dataset.phase = 'celebrate';
      setRewardPhase('celebrate');
      tone(784, 0, 300, 'triangle', 0.045);
      tone(988, 140, 340, 'triangle', 0.04);
      return phase(flyer.animate([
        { transform: 'scale(1) rotate(0deg)' },
        { transform: 'scale(1.55) rotate(-7deg)', offset: .45 },
        { transform: 'scale(1.35) rotate(5deg)', offset: .75 },
        { transform: 'scale(1.4) rotate(0deg)' }
      ], { duration: celebrateDur, easing: 'ease-out',
        fill: 'forwards' }), celebrateDur)
      .then(function () {
        if (gen !== shelfAnimGen) { flyer.remove(); return null; }
        flyer.dataset.phase = 'transform';
        setRewardPhase('transform');
        gliss(660, 880, REWARD_TIMING.transform);
        return phase([
          flyer.animate([
            { transform: 'scale(1.4) rotate(0deg)' },
            { transform: 'scale(1.15) rotate(0deg)', offset: .5 },
            { transform: 'scale(1.05) rotate(0deg)' }
          ], { duration: REWARD_TIMING.transform,
            easing: 'ease-in-out', fill: 'forwards' }),
          stampFace.animate([
            { transform: 'rotateY(0deg) scale(1)', opacity: 1 },
            { transform: 'rotateY(90deg) scale(.7)', opacity: .25,
              offset: .5 },
            { transform: 'rotateY(180deg) scale(.4)', opacity: 0 }
          ], { duration: REWARD_TIMING.transform,
            easing: 'ease-in-out', fill: 'forwards' }),
          badge.animate([
            { transform: 'rotateY(-180deg) scale(.4)', opacity: 0 },
            { transform: 'rotateY(-90deg) scale(.75)', opacity: .35,
              offset: .5 },
            { transform: 'rotateY(0deg) scale(1)', opacity: 1 }
          ], { duration: REWARD_TIMING.transform,
            easing: 'ease-in-out', fill: 'forwards' })
        ], REWARD_TIMING.transform);
      }).then(function () {
        if (gen !== shelfAnimGen) { flyer.remove(); return null; }
        flyer.dataset.phase = 'travel';
        setRewardPhase('travel');
        return phase(flyer.animate([
          { transform: 'translate(0,0) scale(1.05)', opacity: 1 },
          { transform: 'translate(' + dx * .55 + 'px,' +
            (dy * .55 - 42) + 'px) scale(1.12)', opacity: 1,
            offset: .55 },
          { transform: 'translate(' + dx + 'px,' + dy +
            'px) scale(.72)', opacity: 1 }
        ], { duration: REWARD_TIMING.travel,
          easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' }),
          REWARD_TIMING.travel);
      }).catch(function () {}).then(function () { flyer.remove(); });
    }
    /* Present one newly earned reward end to end. reward:
     * { stamp, from, to } with to === from + 1; originRect is
     * where the stamp was earned/celebrated. The displayed row
     * and counter lag at `from` (with the pending slot) until
     * arrival, show the ungrouped individual one at `to`, then
     * regroup. settleAtEnd false keeps the caller's pattern
     * structure and the `to` override for the next beat. */
    async function presentRewardOne(gen, reward, originRect, options) {
      if (!reward || reward.to <= reward.from) return true;
      var settleAtEnd = !options || options.settle !== false;
      collectedOverride = { value: reward.from, stamps: [],
        pendingOne: true };
      chipOverride = reward.from;
      renderShelf(null);
      renderFork();
      await flyRewardOne(reward.stamp, originRect, gen,
        options && options.celebrateMs, options && options.faceIcon);
      if (gen !== shelfAnimGen) return false;
      /* Arrival: counter increments and the individual one is
       * visibly added, ungrouped, in the pending slot. */
      setRewardPhase('arrived');
      collectedOverride = { value: reward.to, stamps: [],
        arrivedFrom: reward.from };
      chipOverride = reward.to;
      renderShelf(null);
      renderFork();
      chip.classList.remove('reward-count-pop');
      void chip.offsetWidth;
      chip.classList.add('reward-count-pop');
      tone(1047, 0, 380, 'triangle', 0.05);
      await beatWait(reduced() ? REWARD_TIMING.reducedArrivedHold
        : REWARD_TIMING.arrivedHold);
      if (gen !== shelfAnimGen) return false;
      await runFusion(gen, reward.from, reward.to,
        { settle: settleAtEnd });
      if (gen !== shelfAnimGen) return false;
      if (!PV.fusionWaves(reward.from, reward.to).length) {
        if (settleAtEnd) {
          flipRender(settlePresentation);
          renderFork();
        } else {
          collectedOverride = { value: reward.to, stamps: [] };
          chipOverride = reward.to;
          renderShelf(null);
          renderFork();
        }
      }
      return true;
    }

    /* Visual identity, three tiers. Ordinary: nothing. Power: deep
     * indigo double frame with a chevron edge around the board and
     * a filled gold bolt badge. Transfer (the problem right after
     * Power): a thin desaturated-gold echo frame and a hollow bolt,
     * fading after the first bridging move. Shape and fill differ,
     * not colour alone; frames are outlines, so layout, scrolling
     * and focal framing never move. */
    var identity = null;
    function setIdentity(kind) {
      identity = kind;
      doc.body.classList.toggle('power-identity-power', kind === 'power');
      doc.body.classList.toggle('power-identity-transfer', kind === 'transfer');
      doc.body.classList.remove('power-echo-faded');
      identityBadge.hidden = !kind;
      identityBadge.className = 'power-identity-badge' + (kind ? ' badge-' + kind : '');
      identityBadge.dataset.identity = kind || '';
    }
    function fadeEcho() {
      if (identity === 'transfer') doc.body.classList.add('power-echo-faded');
    }

    /* The banner button is the invitation now: when Power is due
     * it turns gold in the same position and size as New Mystery.
     * Power is non-optional: no ordinary alternative, no mode
     * switch, no exit — the lesson and required transfer are the
     * way forward. While a pattern completion is celebrating,
     * the offer does not appear at all (completion gate).
     * Uniformity audit (2026-12-25): the forced-continuation
     * branch below hides the fork buttons, but when a pattern
     * visit is planned for this win it must not call
     * hideChoiceFork — that call clears the planned choices and
     * the review phase, which silently cancelled the visit the
     * win had just planned (the inverse-scheduling win never
     * reached its visit while the Power-due win, with no active
     * pair, reached its own). With no visit planned, the fork
     * hide clears the legacy plan exactly as before. */
    function renderBannerOffer() {
      renderReservation();
      const paired = session.journey.active && session.journey.active.inverse;
      var pending = !!obligation('power') && !session.journey.active;
      /* Transfer next is the other forced continuation: a single
       * button carrying the transfer bolt it will bank in the
       * tray — never a pattern stamp implying a slot fill, and
       * never above active holes (the pattern is paused). */
      var transferNext = !!obligation('transfer') && !session.journey.active;
      if (paired || (pending && !plannedChoices) || transferNext ||
          (session.journey.reservation && !session.journey.active && !pending)) {
        /* A planned pattern visit owns the continuation (see
         * the renderBannerOffer header note): never clear it. */
        if (!patternVisitKey) hideChoiceFork();
        [superButton, normalButton, regroupButton].forEach(function (b) {
          if (b) { b.hidden = true; b.disabled = true; }
        });
      }
      if (bannerButton) {
        bannerButton.classList.toggle('power-next', pending);
        bannerButton.classList.toggle('transfer-next', transferNext);
        if (!plannedChoices) {
          bannerButton.innerHTML = pending
            ? iconHtml('controls/power-bolt', 'lt-inline') + 'Next'
            : transferNext
              ? iconHtml('controls/transfer-bolt', 'lt-inline') + 'Next'
              : session.journey.reservation
                ? 'Next'
                : iconHtml('celebrations/sparkles', 'lt-inline') + 'Next';
          delete bannerButton.dataset.patternStamp;
          delete bannerButton.dataset.operation;
          if (session.journey.reservation && !pending && !transferNext) {
            /* The Saved Mystery carries its sign too: it may take
             * the child to the other operation's page. */
            var savedOp = session.journey.reservation.operation;
            bannerButton.append(operationBadge(savedOp),
              tokenEl(session.journey.reservation.stamp, 'choice-token'));
            bannerButton.dataset.operation = savedOp;
            bannerButton.setAttribute('aria-label',
              'Next: ' + operationWords(savedOp) + ', earns a ' +
              (STAMP_LABELS[session.journey.reservation.stamp] ||
                session.journey.reservation.stamp) + ' stamp');
          } else if (transferNext) {
            bannerButton.setAttribute('aria-label',
              'Next: required transfer problem, earns a ' +
              'transfer bolt in the collection');
          } else if (!pending) {
            bannerButton.removeAttribute('aria-label');
          }
        }
        bannerButton.dataset.powerNext = pending ? 'true' : 'false';
        bannerButton.dataset.transferNext =
          transferNext ? 'true' : 'false';
      }
      doc.body.classList.toggle('power-pending', pending && !plannedChoices);
      doc.body.classList.toggle('transfer-next', transferNext);
      applyCompletionGate();
    }
    var status = panel.querySelector('.power-ten-status');
    var caption = panel.querySelector('.power-ten-caption');
    var result = panel.querySelector('.power-ten-result');
    var parts = [0, 1].map(function (part) { return panel.querySelectorAll('[data-part="' + part + '"]'); });
    var choices = panel.querySelector('.power-ten-choices');
    var challenge, stage, playing, observed, assisted;
    var token = 0;
    var lineSpecs = [];
    var boxSpecs = [];
    var finalBox = null;
    var finalBoxFrame = null;
    var finalBoxObserver = null;
    var finalBoxResizeObserver = null;
    var finalBoxGrid = null;
    var followTimer = null;
    var trailNodes = null;

    var COLORS = { base: '#1668d6', operand: '#b36608', gold: '#925006', purple: '#6633a1', green: '#17864e', tan: '#b36608' };
    var ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
    /* Complete tens table, matching CountingPlan.numberWord — the
     * truncated copy ('fifty' last) made words() return undefined
     * for every exact ten from sixty up and "undefined-four" style
     * strings for the rest of 60-99, and cap(words(anchor)) then
     * threw inside the lesson's result beat, killing the completion
     * handoff mid-flight for any Power lesson anchored at 60-90
     * (device freeze, 74 + 9, 2026-12-22). */
    var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    function words(n) {
      if (n < 20) return ONES[n];
      if (n < 100) {
        var t = TENS[Math.floor(n / 10)], o = n % 10;
        return o ? t + '-' + ONES[o] : t;
      }
      var hundreds = Math.floor(n / 100), tail = n % 100;
      return ONES[hundreds] + ' hundred' + (tail ? ' ' + words(tail) : '');
    }
    /* Total by construction: a caption helper must never be able
     * to throw inside the lesson choreography (the truncated words
     * table did exactly that at anchor 80). */
    function cap(s) { return typeof s === 'string' && s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
    function reduced() { return hooks.reducedMotion && hooks.reducedMotion(); }
    function wait(ms) {
      var scaled = reduced() ? Math.min(ms, 400) : ms;
      return new Promise(function (resolve) { root.setTimeout(resolve, scaled); });
    }
    function alive(t) { return t === token && !!challenge; }

    /* ---- music: complementary, mathematical, WebAudio ---- */
    var audioCtx = null;
    /* One audio context per page: the quest supplies its
     * gesture-unlocked context; the local fallback only covers
     * standalone test harnesses without a quest. */
    function sharedAudioCtx(Ctor) {
      if (hooks.audioContext) {
        try { var shared = hooks.audioContext(); if (shared) return shared; } catch (e) {}
      }
      audioCtx = audioCtx || new Ctor();
      return audioCtx;
    }
    function soundOn() {
      if (hooks.soundOn) return hooks.soundOn();
      var toggle = doc.querySelector('#sound-toggle');
      return !toggle || toggle.getAttribute('aria-pressed') !== 'false';
    }
    /* The lesson's song is dominant (Matt, 2026-12-28): while
     * a piece or the full song sounds, the lesson's own tones
     * and glissandi — the little beeps under the separation,
     * transfer and ten beats — do not start at all, so the
     * choreography moves in silence under the song. The hook
     * reports the transport's dominance; outside the song
     * every tone behaves exactly as before. */
    function songDominant() {
      return !!(hooks.song && hooks.song.sounding && hooks.song.sounding());
    }
    function tone(freq, delayMs, durMs, type, vol) {
      if (!soundOn() || songDominant()) return;
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = sharedAudioCtx(Ctor);
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var t0 = audioCtx.currentTime + (delayMs || 0) / 1000;
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq;
        var peak = (vol || 0.07) * (reduced() ? 0.6 : 1);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0); o.stop(t0 + durMs / 1000 + 0.05);
      } catch (e) {}
    }
    function gliss(from, to, durMs) {
      if (!soundOn() || songDominant()) return;
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = sharedAudioCtx(Ctor);
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var t0 = audioCtx.currentTime;
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(from, t0);
        o.frequency.exponentialRampToValueAtTime(to, t0 + durMs / 1000);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0); o.stop(t0 + durMs / 1000 + 0.05);
      } catch (e) {}
    }
    var MUSIC = {
      establish: function () { tone(392, 0, 420, 'triangle'); tone(523, 260, 520, 'triangle'); },
      question: function () { tone(523, 0, 360, 'sine', 0.05); },
      separate: function () { tone(659, 0, 300, 'triangle'); tone(523, 220, 420, 'triangle'); },
      transfer: function () { gliss(440, 880, 650); },
      wrong: function () { tone(330, 0, 220, 'sine', 0.045); tone(262, 160, 300, 'sine', 0.04); },
      chord: function (strong) {
        [523, 659, 784].forEach(function (f) { tone(f, 0, strong ? 900 : 650, 'triangle', strong ? 0.08 : 0.06); });
        if (strong) tone(1047, 120, 900, 'triangle', 0.07);
      },
      final: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 170, 700, 'triangle', 0.08); }); }
    };

    /* ---- geometry: lines and group boxes ---- */
    /* All geometry is in document coordinates: viewport rects plus
     * the current scroll offset, captured once at draw time. The
     * absolutely-positioned overlay then scrolls with the page. */
    function docRect(r) {
      var sx = root.scrollX || 0, sy = root.scrollY || 0;
      return { left: r.left + sx, top: r.top + sy, right: r.right + sx,
        bottom: r.bottom + sy, width: r.width, height: r.height };
    }
    function sizeOverlay() {
      var de = doc.documentElement;
      var w = de.clientWidth || root.innerWidth || 0;
      overlay.style.height = '0px';
      var h = Math.max(de.scrollHeight || 0, doc.body ? doc.body.scrollHeight : 0);
      overlay.style.width = w + 'px';
      overlay.style.height = h + 'px';
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      return { width: w, height: h };
    }
    function rectOf(target) {
      if (target && target.rect) return target.rect;
      var els = Array.isArray(target) ? target.filter(Boolean) : (target ? [target] : []);
      if (!els.length) return null;
      /* Cars/mermaids are scaled (and, when separated, translated)
       * inside their slot: measure the visible glyph, not the slot,
       * or group outlines sit where the cars used to be and read
       * as empty capsules. */
      var rects = els.map(function (el) {
          var visual = el.classList && el.classList.contains('obj') && el.firstElementChild
            ? el.firstElementChild : el;
          return docRect(visual.getBoundingClientRect());
        })
        .filter(function (r) { return r.width || r.height; });
      if (!rects.length) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      var left = Math.min.apply(null, rects.map(function (r) { return r.left; }));
      var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
      var right = Math.max.apply(null, rects.map(function (r) { return r.right; }));
      var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
      return { left: left, top: top, right: right, bottom: bottom, width: right - left, height: bottom - top };
    }
    /* The visible glyphs, not the block box: the anchor "10" is a
     * full-width block, and a line ending at its box edge never
     * visibly reaches the numeral. */
    function textRect(el) {
      if (!el || !el.firstChild) return rectOf(el);
      try {
        var range = doc.createRange();
        range.selectNodeContents(el);
        var r = range.getBoundingClientRect();
        if (r.width || r.height) return docRect(r);
      } catch (e) {}
      return rectOf(el);
    }
    function expand(r, by) {
      return { left: r.left - by, top: r.top - by, right: r.right + by, bottom: r.bottom + by,
        width: r.width + by * 2, height: r.height + by * 2 };
    }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    /* Routed connector lines. Endpoints sit on entity EDGES (dots
     * offset outside the glyph/tile so numerals stay readable), and
     * the long runs travel in the page-margin channels and the gaps
     * between cards — never across the panel heading or caption.
     * Kinds:
     *  eq-to-group    top equation numeral -> car group, via margin
     *  group-to-tile  car group -> panel tile, via margin + approach
     *  group-to-group facing edges (separation / transfer trail) */
    function routePoints(spec, lane) {
      var panelR = docRect(panel.getBoundingClientRect());
      var vw = doc.documentElement.clientWidth || root.innerWidth || panelR.right + 12;
      var marginL = 6 + lane * 7, marginR = vw - 6 - lane * 7;
      if (spec.kind === 'eq-to-group') {
        var eq = textRect(spec.from), grp = expand(rectOf(spec.to), 6);
        if (!eq || !grp) return null;
        var leftSide = spec.channel ? spec.channel === 'left'
          : grp.left + grp.width / 2 < vw / 2;
        var chX = leftSide ? marginL : marginR;
        /* Out the bottom of the numeral, along the clear strip
         * below the equation (above the pills), then down the
         * margin — never across the = or the answer box. */
        var eqCx = eq.left + eq.width / 2;
        var stripY = eq.bottom + 18 + lane * 6;
        var end = [leftSide ? grp.left - 2 : grp.right + 2, grp.top + grp.height / 2];
        return [[eqCx, eq.bottom + 3], [eqCx, stripY], [chX, stripY], [chX, end[1]], end];
      }
      if (spec.kind === 'group-to-tile') {
        var g = expand(rectOf(spec.from), 6);
        var tile = spec.tileText ? textRect(spec.to) : rectOf(spec.to);
        if (!g || !tile) return null;
        var gLeft = spec.approach === 'side'
          ? tile.left + tile.width / 2 < panelR.left + panelR.width / 2
          : g.left + g.width / 2 < vw / 2;
        var chanX = gLeft ? marginL : marginR;
        var gapY = panelR.top - 8 - lane * 6;
        var startX = clamp(chanX, g.left + 8, g.right - 8);
        var pts = [[startX, g.bottom + 2], [startX, gapY], [chanX, gapY]];
        var tcx = tile.left + tile.width / 2, tcy = tile.top + tile.height / 2;
        if (spec.approach === 'top') {
          var capR = docRect(caption.getBoundingClientRect());
          var appY = Math.max(capR.bottom + 4, tile.top - 16) + lane * 6;
          pts.push([chanX, appY], [tcx, appY], [tcx, tile.top - 3]);
        } else if (spec.approach === 'side') {
          var edgeX = gLeft ? tile.left - 4 : tile.right + 4;
          pts.push([chanX, tcy], [edgeX, tcy]);
        } else { /* bottom: horizontal run in the lesson's lower gap */
          var appY2 = tile.bottom + 9 + lane * 7;
          pts.push([chanX, appY2], [tcx, appY2], [tcx, tile.bottom + 3]);
        }
        return pts;
      }
      /* group-to-group */
      var a = expand(rectOf(spec.from), 6), b = expand(rectOf(spec.to), 6);
      if (!a || !b) return null;
      var acx = a.left + a.width / 2, acy = a.top + a.height / 2;
      var bcx = b.left + b.width / 2, bcy = b.top + b.height / 2;
      if (Math.abs(bcy - acy) > Math.max(a.height, b.height) + 24) {
        var midY = (a.bottom + b.top) / 2 + lane * 6;
        return [[acx, a.bottom + 2], [acx, midY], [bcx, midY], [bcx, b.top - 2]];
      }
      var aEdge = bcx >= acx ? a.right + 2 : a.left - 2;
      var bEdge = bcx >= acx ? b.left - 2 : b.right + 2;
      var y = acy + lane * 7;
      return [[aEdge, y], [(aEdge + bEdge) / 2, y], [(aEdge + bEdge) / 2, bcy], [bEdge, bcy]];
    }
    function drawLines(specs) {
      lineSpecs = specs || [];
      /* The transfer trail redraws every animation frame. Reuse its
       * path and endpoint dots and skip overlay sizing after the
       * first frame: recreating SVG nodes and forcing a document
       * layout (sizeOverlay writes height, reads scrollHeight) at
       * frame rate is pure thrash, and the geometry contract is the
       * same — only d/cx/cy move. Any non-trail draw rebuilds. */
      var trailSpec = lineSpecs.length === 1 && lineSpecs[0].trail
        ? lineSpecs[0] : null;
      if (trailSpec && trailNodes && trailNodes.path.parentNode === svg) {
        var trailPts = routePoints(trailSpec, 0);
        if (trailPts) {
          trailNodes.path.setAttribute('d', trailPts.map(function (pt, i) {
            return (i ? 'L' : 'M') + Math.round(pt[0] * 10) / 10 + ' ' +
              Math.round(pt[1] * 10) / 10;
          }).join(' '));
          trailNodes.path.setAttribute('stroke',
            trailSpec.color || COLORS.base);
          [trailPts[0], trailPts[trailPts.length - 1]].forEach(
            function (pt, i) {
              trailNodes.dots[i].setAttribute('cx', pt[0]);
              trailNodes.dots[i].setAttribute('cy', pt[1]);
              trailNodes.dots[i].setAttribute('fill',
                trailSpec.color || COLORS.base);
            });
        }
        return;
      }
      trailNodes = null;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      sizeOverlay();
      var lanes = {};
      lineSpecs.forEach(function (spec) {
        var laneKey = spec.kind || 'group-to-group';
        var lane = lanes[laneKey] = (lanes[laneKey] || 0) + 1;
        lane -= 1;
        var pts = routePoints(spec, lane);
        if (!pts) return;
        var d = pts.map(function (pt, i) {
          return (i ? 'L' : 'M') + Math.round(pt[0] * 10) / 10 + ' ' + Math.round(pt[1] * 10) / 10;
        }).join(' ');
        var path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'power-ten-line' + (spec.dashed ? ' dashed' : '') + (spec.trail ? ' trail' : ''));
        path.setAttribute('stroke', spec.color || COLORS.base);
        path.setAttribute('pathLength', '100');
        svg.appendChild(path);
        var dots = [pts[0], pts[pts.length - 1]].map(function (pt) {
          var dot = doc.createElementNS('http://www.w3.org/2000/svg', 'circle');
          dot.setAttribute('cx', pt[0]); dot.setAttribute('cy', pt[1]); dot.setAttribute('r', '3');
          dot.setAttribute('fill', spec.color || COLORS.base);
          dot.setAttribute('class', 'power-ten-line-dot' + (spec.trail ? ' trail' : ''));
          svg.appendChild(dot);
          return dot;
        });
        if (spec.trail) trailNodes = { path: path, dots: dots };
      });
    }
    function boxAround(target, color, dashed, cls, pad) {
      var r = rectOf(target);
      if (!r) return null;
      var p = pad || 5;
      var box = doc.createElement('div');
      box.className = 'power-ten-groupbox' + (dashed ? ' dashed' : '') + (cls ? ' ' + cls : '');
      box.style.left = (r.left - p) + 'px';
      box.style.top = (r.top - p) + 'px';
      box.style.width = (r.width + 2 * p) + 'px';
      box.style.height = (r.height + 2 * p) + 'px';
      box.style.borderColor = color;
      sizeOverlay();
      overlay.appendChild(box);
      boxSpecs.push({ target: target, el: box, pad: p });
      return box;
    }
    /* The settled result can outlive the original board nodes and
     * can move when the celebration or viewport changes layout.
     * Keep its own live anchor; the transient choreography keeps
     * its existing snapshots and timing. */
    function syncFinalBox() {
      finalBoxFrame = null;
      if (!finalBox || !challenge) return;
      var cars = anchors().finalCars || [];
      var grid = cars.length ? cars[0].parentNode : null;
      if (finalBoxResizeObserver && grid !== finalBoxGrid) {
        if (finalBoxGrid) finalBoxResizeObserver.unobserve(finalBoxGrid);
        if (grid) finalBoxResizeObserver.observe(grid);
        finalBoxGrid = grid;
      }
      // Never outline an empty or partially rebuilt result.
      if (!cars.length || cars.length !== challenge.answer ||
          !cars.every(function (car) { return car.isConnected; })) {
        finalBox.hidden = true;
        return;
      }
      var r = rectOf(cars);
      if (!r || !r.width || !r.height) {
        finalBox.hidden = true;
        return;
      }
      // Measure the actual overlay origin, rather than assuming
      // it coincides with the document origin.
      var origin = docRect(overlay.getBoundingClientRect());
      var next = { left: r.left - origin.left - 5,
        top: r.top - origin.top - 5,
        width: r.width + 10, height: r.height + 10 };
      Object.keys(next).forEach(function (key) {
        var value = next[key] + 'px';
        if (finalBox.style[key] !== value) finalBox.style[key] = value;
      });
      finalBox.hidden = finalBoxHeld;
      /* The settle callout follows the same layout shifts
       * the final box's live sync exists to handle. */
      syncCallout();
    }
    function queueFinalBox() {
      if (!finalBox || finalBoxFrame !== null) return;
      finalBoxFrame = root.requestAnimationFrame(syncFinalBox);
    }
    function stopFinalBox() {
      if (!finalBox) return;
      if (finalBoxFrame !== null) root.cancelAnimationFrame(finalBoxFrame);
      finalBoxFrame = null;
      if (finalBoxObserver) finalBoxObserver.disconnect();
      if (finalBoxResizeObserver) finalBoxResizeObserver.disconnect();
      finalBoxObserver = finalBoxResizeObserver = finalBoxGrid = null;
      doc.removeEventListener('load', queueFinalBox, true);
      doc.removeEventListener('transitionend', queueFinalBox, true);
      doc.removeEventListener('animationend', queueFinalBox, true);
      if (root.visualViewport) {
        root.visualViewport.removeEventListener('resize', queueFinalBox);
      }
      finalBox.remove();
      finalBox = null;
    }
    function showFinalBox() {
      stopFinalBox();
      finalBox = doc.createElement('div');
      finalBox.className = 'power-ten-groupbox power-ten-tenbox power-ten-finalbox';
      finalBox.style.borderColor = COLORS.base;
      finalBox.hidden = true;
      // No full-document SVG sizing is needed for an outline alone.
      // The overlay already has overflow: visible.
      overlay.appendChild(finalBox);
      // Changes above the board may move it without resizing it.
      // Ignore our own overlay mutations to avoid observer loops.
      if (root.MutationObserver) {
        finalBoxObserver = new root.MutationObserver(function (records) {
          if (records.some(function (record) {
            return !overlay.contains(record.target);
          })) queueFinalBox();
        });
        finalBoxObserver.observe(doc.body, { subtree: true, childList: true,
          attributes: true, characterData: true });
      }
      if (root.ResizeObservers) {
        finalBoxResizeObserver =
          root.ResizeObservers.create('power-final-box', queueFinalBox);
        if (finalBoxResizeObserver) finalBoxResizeObserver.observe(doc.body);
      }
      doc.addEventListener('load', queueFinalBox, true);
      doc.addEventListener('transitionend', queueFinalBox, true);
      doc.addEventListener('animationend', queueFinalBox, true);
      if (root.visualViewport) {
        /* iOS toolbar collapse/expansion moves the visual
         * viewport without necessarily resizing the layout one. */
        root.visualViewport.addEventListener('resize', queueFinalBox);
      }
      syncFinalBox();
    }
    function clearArt() {
      stopFinalBox();
      lineSpecs = [];
      trailNodes = null;
      boxSpecs = [];
      overlay.style.height = '0px';
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      overlay.querySelectorAll('.power-ten-groupbox, .power-ten-flight-num').forEach(function (n) { n.remove(); });
      doc.querySelectorAll('.power-ten-separated, .power-ten-related').forEach(function (n) {
        n.classList.remove('power-ten-separated', 'power-ten-related');
      });
      if (followTimer) { root.cancelAnimationFrame(followTimer); followTimer = null; }
    }
    function clearCues() {
      doc.querySelectorAll('[data-power-mark]').forEach(function (node) { delete node.dataset.powerMark; });
      doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
    }
    /* Reposition every tracked box against its targets'
     * current geometry — the one box sync, used by the
     * resize redraw and by the song dance's per-frame loop. */
    function syncBoxes() {
      boxSpecs.forEach(function (spec) {
        var r = rectOf(spec.target);
        if (!r) return;
        /* A box keeps the pad it was drawn with (the
         * completion ten's wide outer ring above all): the
         * sync repositions, it never re-pads. */
        var p = spec.pad || 5;
        spec.el.style.left = (r.left - p) + 'px';
        spec.el.style.top = (r.top - p) + 'px';
        spec.el.style.width = (r.width + 2 * p) + 'px';
        spec.el.style.height = (r.height + 2 * p) + 'px';
      });
    }
    var redrawQueued = false;
    function redraw() {
      if (redrawQueued || !challenge) return;
      redrawQueued = true;
      root.requestAnimationFrame(function () {
        redrawQueued = false;
        if (!challenge) return;
        /* Layout changed (rotation, iOS toolbar): reposition the
         * boxes as well as the lines against the new layout.
         * Scrolling needs no redraw — document coordinates move
         * with the page. */
        syncBoxes();
        if (lineSpecs.length) drawLines(lineSpecs);
        else if (!finalBox) sizeOverlay();
        queueFinalBox();
        if (calloutState) renderCallout();
      });
    }
    root.addEventListener('resize', redraw);
    if (root.visualViewport) root.visualViewport.addEventListener('resize', redraw);

    function anchors() {
      if (hooks.anchors) return hooks.anchors(challenge);
      return {};
    }

    /* Focal framing: a brief emphasis the child cannot see teaches
     * nothing. At beat transitions (never while thinking at a
     * question), scroll just enough that the relationship about to
     * be emphasised is in view — the whole union when it fits,
     * otherwise the focal entity. No scroll when already visible. */
    async function frameFocal(targets, t) {
      var rects = (targets || []).map(function (target) {
        return Array.isArray(target) ? rectOf(target) : rectOf(target);
      }).filter(function (r) { return r && (r.width || r.height); });
      if (!rects.length || !root.innerHeight) return;
      var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
      var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
      var vh = root.innerHeight, y = root.scrollY || 0, margin = 10;
      if (top >= y + margin && bottom <= y + vh - margin) return;
      var dest;
      if (bottom - top <= vh - margin * 2) dest = top - margin;
      else dest = top - margin; /* too tall: focal top wins */
      dest = Math.max(0, dest);
      if (Math.abs(dest - y) < 4) return;
      try { root.scrollTo({ top: dest, behavior: reduced() ? 'auto' : 'smooth' }); }
      catch (e) { root.scrollTo(0, dest); }
      if (!reduced()) await wait(480);
      if (t !== undefined && !alive(t)) return;
    }

    /* Narration beats are spoken/screen-reader only: the written
     * equation narration duplicated the diagram, so only question
     * prompts render in the visible caption. */
    function beat(name, text, visible) {
      panel.dataset.beat = name;
      caption.textContent = visible ? (text || '') : '';
      if (text) status.textContent = text;
    }
    function disclose(level) { panel.dataset.disclose = level; }
    function drawPart(index, state, value) {
      parts[index].forEach(function (part) {
        part.dataset.state = state;
        part.textContent = value;
      });
    }
    function partEl(index, inBond) {
      var list = Array.from(parts[index]);
      return inBond ? list[0] : (list[1] || list[0]);
    }

    /* ---- questions ---- */
    function question() {
      var A = anchors();
      panel.dataset.stage = stage;
      drawPart(stage, 'question', '?');
      var answer = stage === 0 ? challenge.distance : challenge.remainder;
      var expression = stage === 0
        ? challenge.base + ' ' + sign + ' ? = ' + challenge.anchor
        : challenge.anchor + ' ' + sign + ' ? = \u2026';
      var prompt = stage === 0
        ? (add ? 'How many to add?' : 'How many to take away?')
        : (add ? 'How many are left?' : 'How many more?');
      beat(stage === 0 ? 'question1' : 'question2', prompt, true);
      choices.setAttribute('aria-label', prompt + ' ' + expression);
      choices.replaceChildren();
      var low = Math.max(1, answer - 1);
      var offset = Math.floor(Math.random() * 3);
      [0, 1, 2].forEach(function (index) {
        var value = low + (index + offset) % 3;
        var button = doc.createElement('button');
        button.type = 'button';
        button.dataset.value = value;
        if (hooks.badge) button.innerHTML = hooks.badge(value);
        else button.textContent = value;
        button.setAttribute('aria-label', String(value));
        button.addEventListener('click', function () {
          if (playing || !button.isConnected) return;
          if (value !== answer) {
            status.textContent = 'Try again \u2014 ' + prompt;
            button.dataset.retry = '';
            panel.classList.add('power-ten-hint');
            MUSIC.wrong();
            root.setTimeout(function () {
              delete button.dataset.retry;
              panel.classList.remove('power-ten-hint');
            }, 650);
            return;
          }
          advance(button, answer);
        });
        choices.appendChild(button);
      });
      /* Simultaneous highlighting of the relationship being asked:
       * need <-> ? tile, base <-> bridge base (Q1); remainder <->
       * bond ?, bridging <-> bond part (Q2). Focus by adding
       * outlines/lines, never by dimming the rest. */
      clearArt();
      if (stage === 0) {
        boxAround(A.needEls, COLORS.tan, false);
        boxAround(A.operandCars, COLORS.operand, true);
        drawLines([
          { kind: 'group-to-tile', approach: 'top', from: A.needEls, to: partEl(0, false), color: COLORS.tan, dashed: true }
        ]);
      } else {
        boxAround(A.remainderCars, COLORS.purple, false);
        if (A.bridgingCars && A.bridgingCars.length) boxAround(A.bridgingCars, COLORS.gold, true);
        /* The bridging line gets the same guard as its box:
         * on a lesson resumed at the anchor, subtraction's
         * taken cars are not back in the corridor yet, so
         * there is nothing for the line to point at — an
         * empty endpoint list must never reach the router
         * (it threw and froze the resumed lesson,
         * 2026-12-31). */
        var questionLines = [
          { kind: 'group-to-tile', approach: 'bottom', from: A.remainderCars, to: partEl(1, true), color: COLORS.purple }
        ];
        if (A.bridgingCars && A.bridgingCars.length) {
          questionLines.push({ kind: 'group-to-tile', approach: 'bottom', from: A.bridgingCars, to: partEl(0, true), color: COLORS.tan });
        }
        drawLines(questionLines);
      }
      MUSIC.question();
      frameFocal([panel, stage === 0 ? A.needEls : A.remainderCars]);
      choices.firstElementChild.focus({ preventScroll: true });
    }

    /* Complementary musical number dancing: operands sway in
     * opposition on alternating beats (one dips, the other rises,
     * then they swap), +/= stay still, and only then does the
     * result celebrate with a bigger bounce and a chord. */
    async function dance(operandEls, resultEl, strong, t) {
      panel.dataset.dancing = strong ? 'strong' : 'bridge';
      var cycles = strong ? 3 : 2;
      for (var i = 0; i < cycles; i++) {
        if (!alive(t)) return;
        operandEls[0].classList.remove('power-ten-dip', 'power-ten-rise');
        operandEls[1].classList.remove('power-ten-dip', 'power-ten-rise');
        void operandEls[0].offsetWidth;
        operandEls[0].classList.add(i % 2 ? 'power-ten-rise' : 'power-ten-dip');
        operandEls[1].classList.add(i % 2 ? 'power-ten-dip' : 'power-ten-rise');
        tone(i % 2 ? 659 : 523, 0, 340, 'triangle', 0.07);
        tone(i % 2 ? 523 : 659, 170, 340, 'triangle', 0.07);
        await wait(700);
      }
      operandEls.forEach(function (el) { el.classList.remove('power-ten-dip', 'power-ten-rise'); });
      delete panel.dataset.dancing;
      if (!alive(t)) return;
      resultEl.classList.remove('power-ten-result-bounce', 'power-ten-result-bounce-strong');
      void resultEl.offsetWidth;
      resultEl.classList.add(strong ? 'power-ten-result-bounce-strong' : 'power-ten-result-bounce');
      MUSIC.chord(strong);
      await wait(strong ? 950 : 800);
    }

    function followFlight(color, originRect) {
      if (followTimer) root.cancelAnimationFrame(followTimer);
      /* The flying cars carry the game's own flight highlight;
       * a second outline box lagged behind them as an empty
       * capsule. Instead, redraw the dashed trail every frame
       * from the flying group itself to its destination, so both
       * ends always connect and nothing lingers after arrival. */
      /* Cancellation's move sleeps through its decomposition beat
       * before the flight exists, so "no flying element yet" is not
       * "flight finished": keep ticking until a flight has been
       * seen once. The move promise cancels this loop on completion
       * either way, so a flight that never starts cannot leak it. */
      var seenFlight = false;
      var tick = function () {
        var flying = Array.from(doc.querySelectorAll('.flying, .garage-flight'));
        if (!flying.length) {
          if (!seenFlight) {
            followTimer = root.requestAnimationFrame(tick);
            return;
          }
          while (svg.firstChild) svg.removeChild(svg.firstChild);
          lineSpecs = [];
          trailNodes = null;
          followTimer = null;
          return;
        }
        seenFlight = true;
        if (originRect) {
          var rects = [];
          flying.forEach(function (wrap) {
            var kids = wrap.querySelectorAll('.obj');
            (kids.length ? Array.from(kids) : [wrap]).forEach(function (k) {
              var visual = k.classList && k.classList.contains('obj') && k.firstElementChild
                ? k.firstElementChild : k;
              var r = docRect(visual.getBoundingClientRect());
              if (r.width || r.height) rects.push(r);
            });
          });
          if (rects.length) {
            var union = {
              left: Math.min.apply(null, rects.map(function (r) { return r.left; })),
              top: Math.min.apply(null, rects.map(function (r) { return r.top; })),
              right: Math.max.apply(null, rects.map(function (r) { return r.right; })),
              bottom: Math.max.apply(null, rects.map(function (r) { return r.bottom; }))
            };
            union.width = union.right - union.left;
            union.height = union.bottom - union.top;
            drawLines([{ kind: 'group-to-group', from: { rect: originRect }, to: { rect: union },
              color: color, dashed: true, trail: true }]);
          }
        }
        followTimer = root.requestAnimationFrame(tick);
      };
      followTimer = root.requestAnimationFrame(tick);
    }

    async function advance(button, answer) {
      playing = true;
      /* The answered question sings its piece of "Make a Ten"
       * (Matt, 2026-12-28): the tap that correctly answers a
       * question is the trigger — question1's tap sings the
       * operation's first piece, question2's its second, cut
       * from the one recording by the transport. advance only
       * ever runs on a correct answer, so a wrong tap sings
       * nothing, and neither the lesson's start nor its end is
       * a trigger: the frame songs own those moments. */
      if (hooks.song && hooks.song.playCue) {
        hooks.song.playCue(stage === 0 ? 'question1' : 'question2');
      }
      startSongDance(stage === 0 ? 'question1' : 'question2');
      /* Micro-win: each correct Power question fills its marker
       * slot in the title (pop + bright tone) and the marker stays
       * earned for the remainder of the lesson. */
      earnMarker(stage);
      tone(1047, 0, 320, 'triangle', 0.06);
      var t = token;
      var lesson = challenge;
      var answeredStage = stage;
      var A = anchors();
      try {
        choices.replaceChildren();
        if (answeredStage === 0) {
          /* C: visible separation BEFORE transfer. The selected
           * cars slide apart inside their garage with their own
           * outline and a gap; the remainder stays exactly in
           * place, purple. The bond appears now, remainder as a
           * placeholder dot — not a question yet. */
          disclose('bond');
          drawPart(0, 'filled', answer);
          drawPart(1, 'future', '\u00b7');
          var selected = A.selectedCars ? A.selectedCars(answer, 0) : [];
          var remainder = A.remainderCars || [];
          beat('separation', add
            ? 'Take ' + words(answer) + ' of the ' + words(challenge.operand) + '.'
            : 'Take ' + words(answer) + ' of the ' + words(challenge.operand) + ' first.');
          clearArt();
          /* Slot outlines (data-power-mark) would stay behind as
           * empty capsules once the glyphs slide apart; the group
           * boxes below carry the identity from here. */
          selected.concat(remainder).forEach(function (n) { delete n.dataset.powerMark; });
          selected.forEach(function (n) { n.classList.add('power-ten-separated'); });
          await frameFocal([panel, selected, remainder], t);
          if (!alive(t)) return;
          MUSIC.separate();
          await wait(520);
          if (!alive(t)) return;
          boxAround(selected, COLORS.gold, false);
          boxAround(remainder, COLORS.purple, false);
          drawLines([
            { kind: 'group-to-group', from: A.needEls, to: selected, color: COLORS.tan, dashed: true },
            { kind: 'group-to-tile', approach: 'bottom', from: selected, to: partEl(0, true), color: COLORS.gold }
          ]);
          await wait(1080);
          if (!alive(t)) return;
          /* D: transfer with continuity — same cars, outline
           * follows the flight, dashed trail behind them. */
          beat('transfer', add ? 'These ' + words(answer) + ' are coming with us.'
            : 'These ' + words(answer) + ' take us to ' + words(challenge.anchor) + '.');
          var originRect = rectOf(selected);
          doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
          clearArt();
          MUSIC.transfer();
          followFlight(COLORS.gold, originRect && originRect.width ? originRect : null);
          var moved = await hooks.move(button, answer);
          if (followTimer) { root.cancelAnimationFrame(followTimer); followTimer = null; }
          if (!alive(t) || challenge !== lesson) return;
          if (!moved) { clearArt(); clearCues(); hooks.cues(challenge, stage); question(); return; }
          stage = 1;
          if (root.QuantityAnnotations) root.QuantityAnnotations.clear(doc);
          clearCues();
          hooks.cues(challenge, stage);
          /* E: the ten completes. Green outline on the focal
           * ten (the one this split just made or found — on a
           * later-ten lesson the rest of the anchor group was
           * already tens), bridging subgroup still gold inside
           * it, line to the equation result, operands dance,
           * then the anchor celebrates. */
          A = anchors();
          panel.dataset.stage = 'bridge';
          beat('ten', add
            ? cap(words(challenge.base)) + ' and ' + words(answer) + ' make ' + words(challenge.anchor) + '.'
            : cap(words(challenge.base)) + ' take away ' + words(answer) + ' lands on ' + words(challenge.anchor) + '.');
          await frameFocal([panel, A.anchorCars], t);
          if (!alive(t)) return;
          clearArt();
          completionTenAnchor = A.anchorCars.slice();
          boxAround(focalTenCars(A.anchorCars), COLORS.green, false, 'power-ten-tenbox');
          /* The big-10 callout stands with the box from the
           * ten's moment, through the second question. */
          showTenCallout([focalTenCars(A.anchorCars)], true);
          if (A.bridgingCars && A.bridgingCars.length) boxAround(A.bridgingCars, COLORS.gold, true);
          drawLines([{ kind: 'group-to-tile', approach: 'side', tileText: true, from: focalTenCars(A.anchorCars), to: panel.querySelector('.power-ten-anchor'), color: COLORS.green }]);
          await dance([panel.querySelector('.power-ten-base'), partEl(0, false)],
            panel.querySelector('.power-ten-anchor'), false, t);
          if (!alive(t)) return;
          panel.dataset.stage = 1;
          question();
        } else {
          /* G: re-identify the same remainder before it moves.
           * Final equation disclosed with ellipsis; lines tie the
           * anchor group and the remainder cars to their numerals. */
          disclose('remainder');
          drawPart(1, 'filled', answer);
          result.textContent = '\u2026';
          beat('reidentify', add
            ? 'Add these same ' + words(answer) + ' to the ' + words(challenge.anchor) + '.'
            : 'Take these same ' + words(answer) + ' from the ' + words(challenge.anchor) + '.');
          await frameFocal([panel, A.remainderCars, A.anchorCars], t);
          if (!alive(t)) return;
          /* The second answer retires the callout: the ten
           * is opening (subtraction) or the result forming. */
          clearTenCallout();
          clearArt();
          boxAround(A.remainderCars, COLORS.purple, false);
          boxAround(focalTenCars(A.anchorCars), COLORS.green, true);
          drawLines([
            { kind: 'group-to-tile', approach: 'side', tileText: true, from: focalTenCars(A.anchorCars), to: panel.querySelector('.power-ten-anchor-2'), color: COLORS.green },
            { kind: 'group-to-tile', approach: 'bottom', from: A.remainderCars, to: partEl(1, true), color: COLORS.purple },
            { kind: 'group-to-tile', approach: 'side', from: A.remainderCars, to: partEl(1, false), color: COLORS.purple, dashed: true }
          ]);
          MUSIC.separate();
          await wait(1400);
          if (!alive(t)) return;
          /* H: remainder transfer, same cars, purple trail. */
          beat('transfer2', add ? 'Here come the last ' + words(answer) + '.'
            : 'The ten opens for these ' + words(answer) + '.');
          var remOriginRect = rectOf(A.remainderCars);
          clearArt();
          MUSIC.transfer();
          followFlight(COLORS.purple, remOriginRect && remOriginRect.width ? remOriginRect : null);
          var moved2 = await hooks.move(button, answer);
          if (followTimer) { root.cancelAnimationFrame(followTimer); followTimer = null; }
          if (!alive(t) || challenge !== lesson) return;
          if (!moved2) { clearArt(); question(); return; }
          stage = 2;
          if (root.QuantityAnnotations && !hooks.keepFinalAnnotations) root.QuantityAnnotations.clear(doc);
          clearCues();
          hooks.cues(challenge, stage);
          /* I: result, stronger dance, then the answer flies up
           * to resolve the original top equation. */
          A = anchors();
          disclose('final');
          result.textContent = challenge.answer;
          panel.dataset.stage = 2;
          beat('result', add
            ? cap(words(challenge.anchor)) + ' and ' + words(answer) + ' make ' + words(challenge.answer) + '.'
            : cap(words(challenge.anchor)) + ' take away ' + words(answer) + ' is ' + words(challenge.answer) + '.');
          await frameFocal([panel, A.finalCars], t);
          if (!alive(t)) return;
          clearArt();
          boxAround(A.finalCars, COLORS.base, false);
          drawLines([{ kind: 'group-to-tile', approach: 'bottom', tileText: true, from: A.finalCars, to: result, color: COLORS.base }]);
          await dance([panel.querySelector('.power-ten-anchor-2'), partEl(1, false)], result, true, t);
          if (!alive(t)) return;
          beat('final', cap(words(challenge.base)) + (add ? ' plus ' : ' take away ') +
            words(challenge.operand) + ' equals ' + words(challenge.answer) + '.');
          await wait(380);
          if (!alive(t)) return;
          A = anchors();
          clearArt();
          clearCues();
          showFinalBox();
          drawCompletionTenBox();
          /* The callout returns at the settle, standing with
           * the outlines: its arrows land on the completion
           * ten's own clusters. */
          showTenCallout(clusterTenGroups(focalTenCars(
            (songFinalSnap && songFinalSnap.anchor.length)
              ? songFinalSnap.anchor : completionTenAnchor)));
          panel.classList.add('power-ten-complete');
          /* The lesson is complete: its Sing seats in the
           * celebration banner's right cluster, immediately
           * before the banner's Next (the shared completion
           * seat), offering the whole song again where the
           * completing hand is already headed, with its one
           * invitation pulse at the completion moment. The
           * banner itself is presented by the ordinary
           * celebration below; the seat is in place before
           * it shows. */
          if (speakBtn) {
            QC.seatSing(doc, speakBtn,
              panel.querySelector('.power-ten-title'));
            speakBtn.hidden = false;
            speakBtn.singInvite();
          }
          MUSIC.final();
          await frameFocal([A.eqResult, result], t);
          if (!alive(t)) return;
          await flyResultToEquation(A, t);
          if (!alive(t)) return;
          if (A.eqResult) A.eqResult.classList.add('power-ten-resolved');
          /* Hold on the demonstration's conclusion — final caption
           * read, answer landed in the top equation — before the
           * ordinary banner/New Mystery/counts release, so the
           * process leading to the answer is absorbed first and
           * the generic celebration never crowds it. */
          await wait(1200);
          if (!alive(t)) return;
          /* Ordinary celebration (banner, cheer) only now, after
           * the choreography's own result beat and answer flight —
           * never talking over or pre-revealing them. */
          /* Awaited, not fired and forgotten: the ordinary
           * celebration (accounting, banner, performance) is part
           * of the coordinated lifecycle, and the settled outline
           * redraw below happens after it has been presented. */
          if (hooks.finished) await hooks.finished();
          /* Preserve the existing celebration hold; the live outline
           * already follows layout changes during this interval. */
          await wait(650);
          if (!alive(t)) return;
          clearArt();
          clearCues();
          /* Settled final state: the answer's outline and
           * the ten's own outline together, all connecting
           * lines removed (prototype final), so no line
           * strikes through the completed equation. */
          showFinalBox();
          drawCompletionTenBox();
          showTenCallout(clusterTenGroups(focalTenCars(
            (songFinalSnap && songFinalSnap.anchor.length)
              ? songFinalSnap.anchor : completionTenAnchor)));
        }
      } finally {
        playing = false;
      }
    }

    async function flyResultToEquation(A, t) {
      var from = docRect(result.getBoundingClientRect());
      var to = A.eqResult ? docRect(A.eqResult.getBoundingClientRect()) : null;
      if (!to || (!from.width && !to.width) || reduced()) { await wait(500); return; }
      var num = doc.createElement('span');
      num.className = 'power-ten-flight-num';
      num.textContent = challenge.answer;
      num.style.left = from.left + 'px';
      num.style.top = from.top + 'px';
      num.style.width = Math.max(from.width, 36) + 'px';
      num.style.height = Math.max(from.height, 36) + 'px';
      sizeOverlay();
      overlay.appendChild(num);
      var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
      var dy = (to.top + to.height / 2) - (from.top + from.height / 2);
      if (num.animate) {
        var anim = num.animate([
          { transform: 'translate(0,0) scale(1)' },
          { transform: 'translate(' + dx + 'px,' + (dy - 26) + 'px) scale(1.25)', offset: 0.65 },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)' }
        ], { duration: 950, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
        try { await anim.finished; } catch (e) {}
      } else {
        await wait(950);
      }
      if (num.isConnected) num.remove();
    }

    async function establish(t) {
      var A = anchors();
      disclose('none');
      beat('establish', cap(words(challenge.base)) + ' and ' + words(challenge.operand) + '.');
      clearArt();
      // Let the new board finish laying out before measuring it.
      await wait(320);
      if (!alive(t)) return;
      A = anchors();
      await frameFocal([A.eqBase, A.eqOperand, A.baseCars, A.operandCars], t);
      if (!alive(t)) return;
      boxAround(A.baseCars, COLORS.base, false);
      boxAround(A.operandCars, COLORS.operand, false);
      drawLines([
        { kind: 'eq-to-group', channel: 'left', from: A.eqBase, to: A.baseCars, color: COLORS.base },
        { kind: 'eq-to-group', channel: 'right', from: A.eqOperand, to: A.operandCars, color: COLORS.operand }
      ]);
      MUSIC.establish();
      await wait(1250);
      if (!alive(t)) return;
      disclose('bridge');
      drawPart(0, 'question', '?');
      drawPart(1, 'future', '\u00b7');
      hooks.cues(challenge, 0);
      question();
    }

    /* The visit-led start (Arrival Phases, 2026-12-31):
     * the pattern pick was the door, so the first question
     * arrives ALREADY OPEN — establish's composition with
     * no waits and no music sting (Ask is quiet): the
     * question stands first, and the framing art — the
     * focal scroll, the boxes, the connector lines —
     * composes around it in the same beat. */
    async function establishNow(t) {
      var A = anchors();
      disclose('none');
      beat('establish', cap(words(challenge.base)) + ' and ' + words(challenge.operand) + '.');
      clearArt();
      disclose('bridge');
      drawPart(0, 'question', '?');
      drawPart(1, 'future', '\u00b7');
      hooks.cues(challenge, 0);
      question();
      A = anchors();
      await frameFocal([A.eqBase, A.eqOperand, A.baseCars, A.operandCars], t);
      if (!alive(t)) return;
      boxAround(A.baseCars, COLORS.base, false);
      boxAround(A.operandCars, COLORS.operand, false);
      drawLines([
        { kind: 'eq-to-group', channel: 'left', from: A.eqBase, to: A.baseCars, color: COLORS.base },
        { kind: 'eq-to-group', channel: 'right', from: A.eqOperand, to: A.operandCars, color: COLORS.operand }
      ]);
    }

    function observations(kind) {
      try {
        var values = JSON.parse(root.localStorage.getItem(storageKey + ':' + kind));
        return Array.isArray(values) ? values.filter(function (value) {
          return typeof value === 'boolean';
        }).slice(-3) : [];
      } catch (e) { return []; }
    }

    function save(kind, values) {
      try {
        root.localStorage.setItem(storageKey + ':' + kind, JSON.stringify(values));
        return true;
      } catch (e) { return false; }
    }

    function record(a, b, correct) {
      if (observed || assisted || challenge) return false;
      observed = true;
      var kind = hasOnesRegrouping(operation, a, b) ? 'regrouping' : 'other';
      save(kind, observations(kind).concat(correct).slice(-3));
      return true;
    }

    /* One victory token per completed problem, exactly once:
     * idempotent per problem instance, so celebration re-entry can
     * never double-pay, and Power and its transfer are separate
     * problems with separate tokens. Every kind counts — ordinary,
     * Power, transfer, super, guessed, peeked, exit-converted —
     * and wrong attempts never remove one. */
    function commitExercise(id, outcome) {
      var win = progression.complete(id,
        Object.assign({ operation: operation }, outcome,
          outcome && outcome.operation ? { operation: outcome.operation } : {}));
      updateSession();
      if (!win) return null;
      eraserArmed = false;
      renderBannerOffer();
      return win;
    }

    function newOrdinaryAllowed(op, a, b, mode, choice) {
      /* DECLARED EXCEPTION (standing rule): an exercise already
       * active or reserved — committed under the settings in
       * force when it was planned — is honoured even if the
       * parent's range has since changed. The range contract
       * governs NEW exercises, authorized just below through the
       * ONE legality predicate in quest-range.js — the same
       * definition every draw enumerates from, never a second
       * implementation of the bounds. */
      var active = session.journey.active;
      var reservation = session.journey.reservation;
      if (active && active.operation === op && active.a === a && active.b === b) return true;
      if (reservation && reservation.operation === op &&
          reservation.a === a && reservation.b === b) return true;
      if (!guidedEnabled() || enabledOps().indexOf(op) === -1) return false;
      if (mode === 'super' && !mentalAnswerEnabled()) return false;
      if (!root.QuestRange || !root.QuestRange.isLegalOrdinary(op, a, b, currentRange())) return false;
      if (choice) {
        if (!patternOfferable(op)) return false;
        if (choice.stamp !== 'chest' &&
            stampFor(op, a, b, 'ordinary') !== choice.stamp) return false;
      }
      return true;
    }
    function authorize(a, b, opts) {
      opts = opts || {};
      var authorizeOp = (opts.choice && opts.choice.operation) || opts.operation || operation;
      var authorizeKind = opts.powerChallenge ? 'power' : opts.powerFollowUp ? 'transfer'
        : opts.reserved ? 'reserved' : 'ordinary';
      if (authorizeKind === 'ordinary' &&
          !newOrdinaryAllowed(authorizeOp, a, b, opts.mode, opts.choice)) return null;
      var exercise = progression.start({
        operation: (opts.choice && opts.choice.operation) || opts.operation || operation,
        a: a, b: b, range: opts.range || currentRange(),
        kind: opts.powerChallenge ? 'power' : opts.powerFollowUp ? 'transfer'
          : opts.reserved ? 'reserved' : 'ordinary',
        inverse: opts.inverse, mode: opts.mode, choice: opts.choice, resume: opts.resume, replace: opts.replace
      });
      updateSession();
      if (exercise && opts.cue !== false) showOperationCue(exercise.operation);
      return exercise;
    }

    /* Commit an exact planned choice as the active exercise
     * without drawing it on this page — the cross-operation path:
     * the quest commits, then forwards to the other quest page,
     * which resumes this exact problem. Idempotent: an already
     * active identical ordinary exercise is returned as-is, so a
     * double tap or reload can never duplicate it. */
    function commitChoice(choice) {
      if (!choice) return null;
      var active = session.journey.active;
      if (active && active.kind === 'ordinary' &&
          active.operation === choice.operation &&
          active.a === choice.a && active.b === choice.b) return active;
      if (!newOrdinaryAllowed(choice.operation, choice.a, choice.b, choice.mode, choice)) return null;
      var exercise = progression.start({
        operation: choice.operation, a: choice.a, b: choice.b,
        range: choice.range || currentRange(), kind: 'ordinary',
        mode: choice.mode, choice: choice
      });
      updateSession();
      return exercise;
    }

    /* Commit an exact required exercise (active resume / Power /
     * transfer obligation / reservation) without drawing it here,
     * for the foreign-operation forward. No arrival cue on the
     * page being left; the destination page cues on resume. */
    function authorizeExact(request) {
      if (!request) return null;
      if ((!request.kind || request.kind === 'ordinary') &&
          !newOrdinaryAllowed(request.operation, request.a, request.b, request.mode, request.choice)) return null;
      var exercise = progression.start(Object.assign({}, request, {
        range: request.range || currentRange()
      }));
      updateSession();
      return exercise;
    }

    /* Plan the next non-pattern ordinary problem (gentle / suspended
     * pattern / entry / Super fallback) in the scheduler's persisted next
     * operation, exactly as drawn. The quest either draws it here
     * or commits it and forwards. */
    function planOrdinary(mode) {
      /* Starting a new ordinary problem leaves the pattern
       * screen: settle any open pattern visit first. */
      settlePatternVisit();
      if (!guidedEnabled()) return null;
      progression.retargetNextOperation(enabledOps());
      updateSession();
      var nextOp = progression.ensureNextOperation(operation, enabledOps());
      updateSession();
      var engine = engineFor(nextOp);
      if (!engine) { nextOp = operation; engine = hooks.engine; }
      if (!engine) return null;
      /* Same anti-repeat the banner fork already applies: the
       * just-won problem (same operation only) is a preference to
       * avoid, never a feasibility filter — quest-range falls back
       * to the full pool when it is the only genuine problem.
       * Feasibility fallback: when the scheduler's next operation
       * cannot form a complete in-range problem in the configured
       * range (addition whose smallest sum already exceeds the
       * maximum), plan the other enabled operation instead; null
       * only when no enabled operation can form one. */
      var last = session.lastCompleted;
      var problem = null;
      var candidates = [nextOp];
      enabledOps().forEach(function (op) {
        if (op !== nextOp) candidates.push(op);
      });
      for (var ci = 0; ci < candidates.length && !problem; ci++) {
        var candidateEngine = engineFor(candidates[ci]);
        if (!candidateEngine) continue;
        var avoid = last && last.operation === candidates[ci]
          ? { a: last.a, b: last.b } : null;
        var drawn = ordinaryProblem(candidates[ci], currentRange(),
          { gentle: gentle, avoid: avoid });
        if (drawn) {
          nextOp = candidates[ci];
          engine = candidateEngine;
          problem = drawn;
        }
      }
      if (!problem) return null;
      /* Super rotation (2026-12-25 rework): a persisted superNext
       * flag makes this planned ordinary exercise the Super; the
       * flag itself is consumed by progression.start when the
       * exercise actually begins, so a plan that never starts
       * consumes nothing. */
      var plannedMode = mode === 'super' && mentalAnswerEnabled() ? 'super' : 'normal';
      if (plannedMode !== 'super' && session.superNext && mentalAnswerEnabled()) {
        plannedMode = 'super';
      }
      return { operation: nextOp, a: problem.a, b: problem.b,
        range: currentRange(), mode: plannedMode };
    }

    function finishPresentation(id, status) {
      if (!progression.settle(id, status)) return false;
      updateSession();
      if (reviewPhase === 'waiting' && plannedChoices) {
        reviewReceipt = true;
        if (!maybeReviewReady() && !reviewWatchdog) {
          /* Stall recovery only: normal regrouping/completion
           * beats settle well inside this bound and promote the
           * review themselves via settlePresentation. If a beat
           * truly stalls, settle to committed totals rather than
           * stranding the child without a Next. */
          reviewWatchdog = root.setTimeout(function () {
            reviewWatchdog = null;
            if (reviewPhase !== 'waiting' || !plannedChoices) return;
            shelfAnimGen++;
            doc.querySelectorAll('.victory-flight, .reward-one-flight')
              .forEach(function (n) { n.remove(); });
            settlePresentation();
          }, 20000);
        }
      }
      gateButtons().forEach(function (button) { button.disabled = button.hidden; });
      renderBannerOffer();
      renderShelf(null);
      renderFork();
      return true;
    }

    /* Present the win in the banner. State is already committed;
     * this is a cancel-safe presentation sequence built from the
     * before/after snapshots. Every newly earned reward follows
     * the one unified sequence (presentRewardOne): celebrate the
     * stamp, transform it into a numerical 1, travel to the
     * reward row, increment the counter and add the individual
     * one on arrival, then regroup establish -> converge ->
     * recognize if a boundary was reached. The row and counter
     * lag at the before total until each arrival, and the final
     * grouped quantity is never rendered before its regrouping.
     * Pattern discovery/completion celebrations keep their place
     * around that sequence; previously counted stamps (attempt
     * stamps, swept/banked stamps, repaired stamps) never travel
     * or count again. Choices are planned before the shelf
     * renders, so the one presentation state is derived from the
     * actual buttons. Animation never gates the next problem:
     * starting one (or reloading) settles to committed state. */
    async function presentWin(win, originEl) {
      if (!win) return Promise.resolve();
      shelfToBanner();
      var gen = ++shelfAnimGen;
      var before = win.before;
      var after = win.after;
      winPatternCelebration = null;
      patternBonusReward = null;
      completionShown = null;
      discoveryShown = null;
      fusionShown = null;
      collectedOverride = null;
      chipOverride = null;
      setRewardPhase('');
      var rewardPath = !gentle && !!PV && !!before && !!after;
      var arithmeticReward = null;
      if (rewardPath && !win.repair && after.total > before.total) {
        arithmeticReward = { stamp: win.stamp, from: before.total,
          to: before.total + 1, eventId: win.eventId || null };
      }
      /* The stash lands NOW (Matt, 2026-12-25, decision B;
       * uniformity ruling 13:36): this win is the completion
       * of the exercise the standing stash was chosen for at
       * the pattern step before it, and the landing path is
       * THE SAME for every exercise type — ordinary, Power of
       * Ten completion, discovery, follow-up practice: the
       * stashed symbol lands in the pattern (credit assessed
       * on the as-landed sequence; a completing landing is
       * credited and recognised in the pattern state exactly
       * as any other), and it is the face that flies for this
       * win's arithmetic reward wherever that flight happens
       * (plain, completion, or discovery presentation below).
       * No per-type branching in the landing itself. Repair
       * replays are the one exclusion: a repair re-earns an
       * old stamp and is not the completion of the exercise
       * the stash belongs to. A cancelled stash lands
       * nothing and dies here. The landing runs before the
       * presentation structures are built so every flight
       * below can carry the face. */
      var landedStashIcon = null;
      var landedPlay = null;
      if (patternPlayEnabled() && rewardPath && !win.repair) {
        /* The win settles the current slot (see
         * patternSlotSettled): the strip offers no return
         * for it from this beat until the next exercise is
         * drawn. (A repair win never runs this block: a
         * replay is not the completion of the exercise the
         * slot belongs to, and settles nothing.) */
        patternSlotSettled = true;
        patternPlayMutate(function (play) {
          /* Same veto rule as settleSharedWin's landing:
           * "nothing stood to land" — a standing stash's
           * consumption always commits, even when the
           * placement is refused (a full row), or the
           * consumption would roll back and the stash
           * would stand frozen at every later visit. */
          var stood = !!play.stash;
          landedPlay = PP.landStash(play, Math.random);
          return stood ? true : landedPlay;
        });
        if (landedPlay) {
          landedStashIcon = landedPlay.icon;
          /* Pattern celebration + emblem (Matt, 2026-12-25
           * 17:49–17:53, device reports on 1989ff4): a
           * landing that completes the icon pattern makes
           * THIS win's celebration the pattern celebration —
           * the completed pattern, whole, dancing in the win
           * banner's celebration display instead of the
           * vehicle scene — and awards the pattern emblem on
           * top of the win's +1. Both ride the milestone
           * landStash reports, on every landing kind, the
           * Power of Ten lesson included (the one shared
           * landing path above; the pre-rework game behaved
           * exactly this way for every pattern completion).
           * The milestone is held only for this presentation
           * (winPatternCelebration, read by the controller
           * through patternCompletion in the same synchronous
           * beat); the emblem is committed to the ledger
           * NOW, so the settled counter and the collection
           * keep it, and the flights below present it right
           * after the arithmetic +1. A win that already
           * carries a stamp-pattern completion has its bonus
           * committed at complete() and flown by
           * runCompletion — the emblem is awarded exactly
           * once per win, never twice; the icon pattern
           * still takes the celebration slot. */
          if (landedPlay.completion) {
            winPatternCelebration = {
              core: landedPlay.completion.core.slice(),
              reps: landedPlay.completion.reps,
              path: landedPlay.completion.path };
            if (!win.completion) {
              progression.awardPatternBonus();
              updateSession();
              patternBonusReward = { stamp: 'pattern',
                from: before.total + (arithmeticReward ? 1 : 0),
                to: before.total + (arithmeticReward ? 1 : 0) + 1 };
            }
          }
        }
      }
      if (rewardPath) {
        /* Lag row and counter at the before total on every
         * pathway; each arrival increments exactly once. */
        collectedOverride = { value: before.total,
          stamps: before.collectedStamps };
        chipOverride = before.total;
        if (win.completion) {
          completionShown = {
            core: win.completion.core, kind: win.completion.kind,
            attemptIds: win.completion.attemptIds,
            attemptStamps: completionStamps(win.completion),
            bankedStamps: (win.completion.bankedIds || []).map(function (id) {
              var stamp = null;
              session.pattern.events.forEach(function (e) {
                if (e.id === id) stamp = e.stamp;
              });
              return stamp;
            }).filter(Boolean),
            beforeCollected: before.collected,
            afterCollected: after.collected,
            beforeTotal: before.total, afterTotal: after.total,
            arithmeticReward: arithmeticReward,
            /* The landed stash's face, worn by the completion
             * presentation's arithmetic flight (uniformity:
             * the symbol out of the answer is her chosen one
             * for Power completions too). */
            faceIcon: landedStashIcon || undefined,
            bonusReward: { stamp: 'pattern',
              from: before.total + (arithmeticReward ? 1 : 0),
              to: after.total },
            rosetteVisible: false, phase: 'structure'
          };
        } else if (win.discovery) {
          discoveryShown = Object.assign({}, win.discovery,
            { reward: arithmeticReward,
              faceIcon: landedStashIcon || undefined });
        }
      }
      if (PV && patternEnabled() && (!forcedContext() || obligation('power')) && !completionShown && !discoveryShown) {
        offerPattern();
      }
      /* Pattern Rework: after every counted win the pattern
       * visit follows (see planPatternVisit) — one rule for
       * every exercise type. The only wins with no visit are
       * those whose next slot is already the interior of a
       * committed pair: a transfer obligation (the practice
       * half of a Power pair), inverse stage 2 (the mirror
       * half of an inverse pair) or a legacy reservation. The
       * win that SCHEDULES a pair is not an interior: it gets
       * its visit like any other win, and the pair's first
       * stage is what the visit's Next then presents. The
       * Power obligation is NOT an exclusion (Matt,
       * 2026-12-25 16:19): Power of Ten participates fully
       * in the pattern process, so the visit follows the win
       * that makes the lesson due and she selects the stash
       * for the lesson exactly as for any other exercise —
       * the lesson itself is what the visit's Next then
       * presents (the Power-pending continuation). The
       * inverse-scheduling win follows the same rule
       * (uniformity audit, 2026-12-25): stage 1 is a fresh
       * exercise arrived at through the visit's Next, and
       * the stash picked at the visit lands on its win. */
      var patternVisitFollows = patternPlayEnabled() && !gentle &&
        !win.repair && !!arithmeticReward &&
        (!session.journey.obligation ||
          session.journey.obligation.kind === 'power') &&
        !session.journey.reservation &&
        !(session.journey.active &&
          session.journey.active.inverse === 2);
      if (patternPlayEnabled()) planPatternVisit(win, patternVisitFollows);
      else planChoices({ a: win.a, b: win.b, operation: win.operation });
      if (!challenge && plannedChoices && session.journey.presentation &&
          session.journey.presentation.type === 'arithmetic') setReviewPhase('waiting');
      renderBannerOffer();
      renderShelf(null);
      renderFork();
      if (win.completion && reduced()) MUSIC.chord(true);
      /* Frame the whole reward relationship — reward row, pattern
       * shelf, and the final answer the stamp is orchestrated
       * from — BEFORE any stamp or 1 travels. Victory framing
       * parks the equation near the top of the viewport, which
       * leaves the reward row above it: the 1 used to fly up out
       * of view and land unseen, with the composition scroll
       * arriving only after the counter had incremented. Same
       * destination the celebration framing would choose, just
       * sequenced before the travel it exists to show. Origin
       * and slot rects are captured after this scroll (and after
       * the celebration stage has taken its place in the banner)
       * so the flyer starts exactly at the final answer. */
      if (gentle || arithmeticReward || completionShown ||
          discoveryShown) {
        await frameFocal([rewardRow, shelf,
          originEl || doc.querySelector('#eq-q')]);
        if (gen !== shelfAnimGen) return Promise.resolve();
      }
      var origin = originEl && originEl.getBoundingClientRect && originEl.getBoundingClientRect();
      if (!origin || (!origin.width && !origin.height)) {
        var eq = doc.querySelector('#eq-q');
        origin = eq && eq.getBoundingClientRect();
      }
      /* The earned stamp first lands in its real pattern slot
       * (or the completed structure) when it has one; a banked
       * win has no slot, so its stamp is celebrated at the
       * equation and transforms from there. It never travels to
       * the collection in stamp form. */
      var slotTarget = null;
      if (win.completion && rewardPath) {
        var doneTokens = shelf.querySelectorAll(
          '.pattern-completion .pattern-done-token');
        slotTarget = doneTokens.length
          ? doneTokens[doneTokens.length - 1] : null;
      }
      if (!slotTarget && win.eventId && win.eligible) {
        slotTarget = shelf.querySelector(
          '[data-event-id="' + win.eventId + '"]');
      }
      var arrival;
      if (gentle) {
        var gentleTarget = slotTarget ||
          shelf.querySelector('.victory-row');
        if (gentleTarget && gentleTarget.classList.contains('victory-token')) {
          gentleTarget.classList.add('arriving');
        }
        arrival = flyToken(win.stamp, origin, gentleTarget, gen,
          function () {
            if (gentleTarget) gentleTarget.classList.remove('arriving');
            if (win.bundled && !win.completion) {
              renderShelf('bundling');
              root.setTimeout(function () {
                if (gen === shelfAnimGen) renderShelf('bundled');
              }, reduced() ? 60 : 820);
            }
          });
        return arrival;
      }
      if (win.repair || !slotTarget) {
        arrival = Promise.resolve();
      } else {
        slotTarget.classList.add('arriving');
        arrival = flyToken(win.stamp, origin, slotTarget, gen,
          function () { slotTarget.classList.remove('arriving'); });
      }
      /* Returned so the celebration lifecycle can sequence the
       * decorative performance after collection / pattern /
       * fusion presentation. Never gates continuation. */
      var presentationDone = arrival;
      if (win.completion && completionShown) {
        presentationDone = runCompletion(gen, arrival);
      } else if (win.discovery && discoveryShown) {
        presentationDone = runDiscovery(gen, arrival,
          before.collected, after.collected);
      } else if (arithmeticReward) {
        presentationDone = arrival.then(function () {
          if (gen !== shelfAnimGen) return false;
          /* Re-measure where the stamp actually landed (or the
           * final answer it was celebrated at): banner/stage
           * layout settles during the flight, and the 1 must
           * start from the stamp's real place. The 1 flies
           * wearing the LANDED STASH's face when one landed
           * for this win (Matt, 2026-12-25: the symbol that
           * comes out of the answer is her chosen symbol, not
           * the exercise's — for a Power of Ten completion
           * too; the reward's own indications on the flown
           * symbol stay exactly as they are). The ledger
           * counted the win exactly once at complete(). */
          var rewardOrigin = slotTarget
            ? slotTarget.getBoundingClientRect() : origin;
          return presentRewardOne(gen, arithmeticReward, rewardOrigin,
            { settle: !patternBonusReward,
              faceIcon: landedStashIcon || undefined,
              celebrateMs: slotTarget
                ? REWARD_TIMING.celebrateBrief
                : REWARD_TIMING.celebrate })
          .then(function (rewardOk) {
            /* The pattern emblem follows the +1 it rides on
             * (same order as a stamp-pattern bonus in
             * runCompletion): it transforms and travels from
             * the same place, increments on arrival, and its
             * settle closes the presentation. */
            if (!rewardOk || gen !== shelfAnimGen ||
                !patternBonusReward) return rewardOk;
            return presentRewardOne(gen, patternBonusReward,
              rewardOrigin,
              { settle: true,
                celebrateMs: REWARD_TIMING.celebrateBrief });
          });
        });
      } else if (rewardPath) {
        /* No new reward (repair replay without a milestone):
         * settle straight to the committed quantity. */
        presentationDone = arrival.then(function () {
          if (gen === shelfAnimGen) settlePresentation();
        });
      }
      return presentationDone;
    }

    return {
      sync: function (busy) {
        if (reviewPhase === 'ready') reviewNext.disabled = !!busy || !!(hooks.canStartChoice && !hooks.canStartChoice());
        panel.hidden = !challenge;
        row.hidden = !!challenge;
        doc.body.classList.toggle('power-ten-playing', !!challenge);
        if (!challenge) clearArt();
      },
      active: function () { return !!challenge; },
      record: record,
      authorize: authorize,
      commitChoice: commitChoice,
      authorizeExact: authorizeExact,
      planOrdinary: planOrdinary,
      nextOperation: function () { return progression.nextOrdinaryOperation(); },
      /* The Solve planner's directive door, delegated to the
       * progression instance that owns the journey (its
       * requestGuided raises the obligation / pair request
       * through the journey's own machinery). */
      requestGuided: function (kind, operation) {
        var raised = progression.requestGuided(kind, operation);
        updateSession();
        return raised;
      },
      ensureNextOperation: function (entryOp, enabled) {
        var next = progression.ensureNextOperation(entryOp || operation,
          enabled || enabledOps());
        updateSession();
        return next;
      },
      retargetNextOperation: function (enabled) {
        var next = progression.retargetNextOperation(enabled || enabledOps());
        updateSession();
        return next;
      },
      enabledOperations: enabledOps,
      commitExercise: commitExercise,
      finishPresentation: finishPresentation,
      recoverOnReturn: recoverOnReturn,
      awaitingPresentation: awaitingPresentation,
      reviewPending: reviewPending,
      changeMode: function (id, mode) { progression.changeMode(id, mode); updateSession(); },
      journey: progression.journey,
      presentWin: presentWin,
      /* The pattern completion the win just presented landed,
       * if any: { core, reps, path } of the completed icon
       * pattern. Read by the quest controller in the same
       * synchronous beat as its presentWin call (the landing
       * runs before presentWin's first await) so the win's
       * celebration can be the pattern celebration. Reset at
       * every presentWin entry; only a landing in THIS
       * presentation sets it. */
      patternCompletion: function () {
        return winPatternCelebration
          ? { core: winPatternCelebration.core.slice(),
              reps: winPatternCelebration.reps,
              path: winPatternCelebration.path }
          : null;
      },
      settlePatternVisit: settlePatternVisit,
      /* Host pages outside the arithmetic journey (Word
       * Solve): settleSharedWin counts a win in the shared
       * session and lands the standing stash on it;
       * patternVisitDue reports whether that settle planned
       * the pattern step to follow it. */
      settleSharedWin: settleSharedWin,
      /* The submit door (Matt, 2026-12-31): the instant an
       * exercise's answer is submitted — a correct guess, a
       * solving move's commit, a host page's committed
       * answer — its pattern slot is settled, exactly as
       * the win landing will settle it again at the
       * presentation: the strip's return (either face)
       * leaves the screen at the submit, not seconds later
       * when the celebration presents, because a control
       * that can no longer be used must not stay visible
       * (hide, don't disable). This call counts nothing,
       * lands nothing and plans nothing — the win doors
       * above keep all of that — it only closes the return
       * window and re-renders the surface on the settled
       * truth, so no stale strip render can outlive it. */
      settlePatternSlot: function () {
        patternSlotSettled = true;
        renderPatternSurface();
      },
      patternVisitDue: function () {
        return patternPlayEnabled() && !!patternVisitKey;
      },
      /* The visit song's doors, exposed for the celebration
       * seat's second face (one post-win screen, 2027-01-02):
       * on the merged screen the seat stops and replays the
       * visit's opening song through the visit's own attempt
       * door, so the attempt is judged exactly as the visit's
       * own Sing would judge it. postWinVisit tells a merged
       * post-win visit (its key names the win) from the entry
       * and return visits, which keep their own Sing. */
      attemptVisitSong: attemptVisitSong,
      stopVisitSong: stopVisitSong,
      visitSongPlaying: function () {
        return !!(hooks.patternSongPlaying && hooks.patternSongPlaying());
      },
      postWinVisit: function () {
        return patternVisitActive() && !!patternVisitKey &&
          patternVisitKey.indexOf('win:') === 0;
      },
      refreshPatternSurface: function () { renderPatternSurface(); },
      startChoice: startChoice,
      startChoiceForButton: startChoiceForButton,
      plannedChoices: function () {
        return plannedChoices ? JSON.parse(JSON.stringify(plannedChoices)) : null;
      },
      powerPending: function () { return !!obligation('power'); },
      lastCompleted: function () {
        return session.lastCompleted
          ? JSON.parse(JSON.stringify(session.lastCompleted)) : null;
      },
      /* Entry/resume opportunity: restore the actionable pattern
       * interface (guided, exploration or recognized) with genuine
       * planned stamp choices, without recording or celebrating
       * anything. Returns false when pattern play is unavailable
       * or a forced step owns the next problem. */
      entryOpportunity: presentEntryOpportunity,
      continuationEntry: function () {
        shelfToBanner();
        renderShelf(null);
        renderBannerOffer();
      },
      /* Entry/resume with Power pending: present the Power
       * Mystery itself (shelf in banner, frozen attempt visible,
       * no alternative). Returns false when nothing is pending. */
      powerEntry: function () {
        if (!obligation('power')) return false;
        shelfToBanner();
        offerPattern();
        /* Pattern Rework — declared variant (uniformity audit,
         * 2026-12-25): entry/resume paths never plan a pattern
         * visit. The visit belongs to the win flow (presentWin);
         * a return presents the committed obligation itself, so
         * an interruption can never be used to defer the lesson
         * behind a fresh selection. A stash picked before the
         * interruption persists and lands on this exercise's
         * win, exactly as if the visit had just happened.
         * plannedChoices therefore stays null here, so
         * showJourney never routes a Power resume into the
         * pattern view. */
        if (!patternPlayEnabled()) planChoices(null, true);
        renderShelf(null);
        renderFork();
        renderBannerOffer();
        return true;
      },
      /* Entry/resume with the required transfer still owed
       * (lesson completed, transfer not yet played): present the
       * single transfer continuation itself — paused pattern,
       * banked tray, no invitation or holes — so navigation or
       * reload can never skip the transfer or replay the lesson
       * as an ordinary problem. Returns false when no transfer
       * is owed. */
      transferNext: function () {
        return !!obligation('transfer');
      },
      transferEntry: function () {
        if (!obligation('transfer')) return false;
        /* Declared variant, same rule as powerEntry above: a
         * transfer resume presents the committed practice
         * itself — no visit is planned on any entry path, and
         * the pair's interior never takes a selection. */
        hideChoiceFork();
        [superButton, normalButton, regroupButton].forEach(function (b) {
          if (b) { b.hidden = true; b.disabled = true; }
        });
        shelfToBanner();
        renderShelf(null);
        renderFork();
        renderBannerOffer();
        return true;
      },
      sessionState: function () { return JSON.parse(JSON.stringify(session)); },
      /* Subject-page hosts (Solve Pattern Host) seat the
       * shelf on the pattern strip when one of their own
       * exercises begins — the same seat clear() gives a
       * Solve exercise — so the pattern being built (and its
       * strip Undo) rides the exercise at the top, never
       * inside the banner. */
      showPatternStrip: function () {
        shelfToStrip();
        renderShelf(null);
        /* The visit's prompt line settles with the seat, as
         * it does when a Solve exercise is drawn (the fork's
         * hide settles it there): the question belongs to
         * the pattern step, never to the exercise under it. */
        renderPatternPrompt();
      },
      closePatternReturnVisit: closePatternReturnVisit,
      beginTransfer: function () { setIdentity('transfer'); },
      noteMove: function (bridging) { if (bridging) fadeEcho(); },
      assist: function (id) {
        assisted = true;
        if (progression.assist(id)) {
          updateSession();
          renderReservation();
          shelfToStrip();
          renderShelf(null);
        }
      },
      start: function (spec, opts) {
        token++;
        challenge = spec;
        // Preserve the completed lesson and board above its celebration.
        panel.after(banner);
        hideChoiceFork();
        eraserArmed = false;
        resetPresentationBeats();
        shelfAnimGen++;
        doc.querySelectorAll('.victory-flight, .reward-one-flight').forEach(function (n) { n.remove(); });
        renderShelf(null);
        setIdentity('power');
        renderBannerOffer();
        /* Resume at the anchor (opts.atAnchor): the board
         * already holds question 1's move — a return after
         * the tab was discarded mid-lesson restored it —
         * so the panel starts at question 2, part 1 filled
         * and earned, over that restored board. Starting
         * at question 1 here would re-ask a move the board
         * has already played; the quest's layout guard
         * rightly refuses the double move and the lesson
         * freezes (device report, 2026-12-31: 65 + 7
         * resumed at the anchor, "Invalid surviving
         * identity"). Panel and board must always agree
         * about which question is next. */
        var atAnchor = !!(opts && opts.atAnchor);
        stage = atAnchor ? 1 : 0;
        playing = false;
        resetMarkers();
        /* A new lesson starts with no replay on offer, and
         * warms the song's master through the first piece's
         * cue, so the first answered question can sing at
         * once. */
        parkSpeak();
        clearTenCallout();
        if (hooks.song && hooks.song.warm) hooks.song.warm();
        panel.hidden = false;
        panel.classList.remove('power-ten-complete', 'power-ten-hint');
        panel.querySelector('.power-ten-base').textContent = spec.base;
        panel.querySelector('.power-ten-operand').textContent = spec.operand;
        panel.querySelector('.power-ten-anchor').textContent = spec.anchor;
        panel.querySelector('.power-ten-anchor-2').textContent = spec.anchor;
        result.textContent = '\u2026';
        result.classList.remove('power-ten-result-bounce', 'power-ten-result-bounce-strong');
        if (atAnchor) {
          drawPart(0, 'filled', spec.distance);
          disclose('remainder');
          earnMarker(0);
        } else {
          drawPart(0, 'question', '?');
          drawPart(1, 'future', '\u00b7');
        }
        choices.replaceChildren();
        if (atAnchor) {
          question();
          /* Resumed at the anchor: the ten's moment already
           * happened, and the callout stands through the
           * second question here too. */
          showTenCallout([focalTenCars(anchors().anchorCars)], true);
        }
        /* Visit-led (opts.immediate): the pattern pick was
         * the door — Q1 arrives already open (establishNow). */
        else if (opts && opts.immediate) establishNow(token);
        else establish(token);
      },
      /* Reset presentation before drawing an authorized exercise. */
      clear: function () {
        /* Drawing the exercise closes a return visit: the
         * resumed problem is the visit's own exercise, and
         * nothing about the visit survives into it. */
        closePatternReturnVisit();
        setReviewPhase('');
        token++;
        if (banner.parentNode !== bannerHome) bannerHome.prepend(banner);
        shelfAnimGen++;
        doc.querySelectorAll('.victory-flight, .reward-one-flight').forEach(function (n) { n.remove(); });
        hideChoiceFork();
        eraserArmed = false;
        resetPresentationBeats();
        shelfToStrip();
        renderShelf(null);
        if (challenge) doc.querySelectorAll('.stars').forEach(function (burst) { burst.remove(); });
        challenge = null;
        resetMarkers();
        setIdentity(null);
        renderBannerOffer();
        observed = assisted = false;
        playing = false;
        parkSpeak();
        clearCues();
        clearTenCallout();
        clearArt();
        panel.classList.remove('power-ten-complete', 'power-ten-hint');
        doc.querySelectorAll('.power-ten-resolved').forEach(function (n) { n.classList.remove('power-ten-resolved'); });
      },
      refresh: function (reason) {
        if (!challenge) {
          if (reason === 'resize' &&
              (completionShown || discoveryShown || fusionShown || collectedOverride)) {
            /* Rotation / toolbar collapse (including resize caused
             * by the sequence's own framing scroll) must not kill
             * the choreography; only fork geometry refreshes. */
            renderFork();
          } else if (completionShown || discoveryShown || fusionShown || collectedOverride) {
            shelfAnimGen++;
            doc.querySelectorAll('.victory-flight, .reward-one-flight').forEach(function (n) {
              n.remove();
            });
            settlePresentation();
          } else {
            renderShelf(null);
            renderFork();
          }
          return;
        }
        if (playing) return;
        if (panel.dataset.beat === 'question1' || panel.dataset.beat === 'question2') {
          clearCues();
          hooks.cues(challenge, stage);
          question();
        } else {
          redraw();
        }
      },
      mark: function (nodes, kind) {
        nodes.forEach(function (node) { node.dataset.powerMark = kind; });
      },
      slots: function (grid, geometry, rowIndex, from, to) {
        for (var x = from; x < to; x++) {
          var slot = geometry.slot(x, rowIndex);
          var node = doc.createElement('span');
          node.className = 'power-ten-slot';
          node.setAttribute('aria-hidden', 'true');
          Object.assign(node.style, { left: slot.left + 'px', top: slot.top + 'px',
            width: geometry.objectWidth + 'px', height: geometry.objectHeight + 'px' });
          grid.appendChild(node);
        }
      }
    };
  }

  root.PowerOfTen = { plan: plan, create: create, freshProblem: freshProblem,
    powerPair: powerPair, crossingProblems: crossingProblems,
    ordinaryProblem: ordinaryProblem, transferProblem: transferProblem,
    stampFor: stampFor, denominations: denominations,
    planCategoryProblem: planCategoryProblem,
    patternCategories: patternCategories };
})(window);
