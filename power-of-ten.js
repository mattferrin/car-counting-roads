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

  // The test URL controls only the reward draw. A qualifying win is still required.
  var testParams = /\/test\//.test(root.location.pathname)
    ? new URLSearchParams(root.location.search) : null;
  var testReward = testParams && testParams.get('powerReward');
  var testVictories = testParams && testParams.get('victories');

  function hasRegrouping(operation, a, b) {
    while (a || b) {
      if (operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10) return true;
      a = Math.floor(a / 10);
      b = Math.floor(b / 10);
    }
    return false;
  }

  /* Ordinary play: Easy stays gentle (no regrouping anywhere), but
   * Medium and Big mix regrouping into everyday problems — about
   * two in five — so crossing a ten is practised in normal play and
   * not only inside the earned Power of Ten adventure. The regrouping
   * draws target the ones place (addition: mostly past ten, sometimes
   * exactly ten with no leftover; subtraction: borrowing), at any
   * tens digit, so 36 + 7 and 43 − 7 occur, not just 7 + 5. The
   * other draws keep the old no-regrouping constraint at every
   * place, so the mix is deliberate rather than whatever the level
   * ranges happen to produce. */
  var REGROUPING_SHARE = 0.4;
  function ordinaryProblem(operation, engine, level, rand) {
    var r = rand || Math.random;
    if ((level === 'medium' || level === 'big') && r() < REGROUPING_SHARE) {
      var objective = operation === 'addition'
        ? (r() < 0.25 ? 'make-ten' : 'regroup')
        : 'cross-ten';
      for (var draw = 0; draw < 10; draw++) {
        var targeted = engine.randomProblem(level, r, objective);
        if (hasOnesRegrouping(operation, targeted.a, targeted.b)) return targeted;
      }
      // A targeted draw that never lands falls through to the
      // no-regrouping draw below rather than looping forever.
    }
    for (var attempt = 0; attempt < 40; attempt++) {
      var problem = engine.randomProblem(level, r);
      if (!hasRegrouping(operation, problem.a, problem.b)) return problem;
    }
    // Keep the constraint even on a run of rejected draws.
    var minimum = (engine.LEVELS[level] || engine.LEVELS.easy).minA;
    return { a: minimum, b: minimum };
  }

  /* Power numbers run slightly easier than ordinary regrouping:
   * about 60% cross the first ten, 40% a later ten, and within a
   * tier smaller operands are weighted up, so the adventure feels
   * like a win with a new idea inside it, not a harder problem.
   * Callers pass allowNextTen=false for the youngest profile,
   * which stays on the first ten. */
  function freshProblem(operation, previous, allowNextTen, rand) {
    var r = rand || Math.random;
    var add = operation === 'addition';
    var prevBase = add ? Math.max(previous.a, previous.b) : previous.a;
    var prevOperand = add ? Math.min(previous.a, previous.b) : previous.b;
    var tiers = [[], []];
    for (var base = 2; base <= 49; base++) {
      for (var operand = 2; operand <= 9; operand++) {
        if (base === prevBase && operand === prevOperand) continue;
        if (!plan(operation, base, operand)) continue;
        tiers[base < (add ? 10 : 20) ? 0 : 1].push({ a: base, b: operand });
      }
    }
    var candidates = allowNextTen === false || !tiers[1].length || r() < 0.6
      ? tiers[0] : tiers[1];
    var totalWeight = 0;
    candidates.forEach(function (c) { totalWeight += 10 - c.b; });
    var draw = r() * totalWeight, problem = candidates[candidates.length - 1];
    for (var i = 0; i < candidates.length; i++) {
      draw -= 10 - candidates[i].b;
      if (draw <= 0) { problem = candidates[i]; break; }
    }
    return add && r() < 0.5 ? { a: problem.b, b: problem.a } : problem;
  }

  /* The transfer problem: the SAME need (distance to the ten) as
   * the Power problem just finished, but a different remainder and,
   * where possible, a different decade — 27 + 8 (need 3, left 5)
   * is followed by e.g. 37 + 6 (need 3, left 3) — so the child
   * reuses the move, not the memorised answer. Relaxation order:
   * different decade first, then any different remainder, then any
   * same-need problem. First-ten-only profiles keep anchor 10/20. */
  function transferProblem(operation, spec, allowNextTen, rand) {
    var r = rand || Math.random;
    var add = operation === 'addition';
    var best = [], anyRemainder = [], any = [];
    for (var base = 2; base <= 49; base++) {
      for (var operand = 2; operand <= 9; operand++) {
        var candidate = plan(operation, base, operand);
        if (!candidate || candidate.distance !== spec.distance) continue;
        if (candidate.base === spec.base && candidate.operand === spec.operand) continue;
        if (allowNextTen === false && base >= (add ? 10 : 20)) continue;
        any.push(candidate);
        if (candidate.remainder === spec.remainder) continue;
        anyRemainder.push(candidate);
        if (candidate.anchor !== spec.anchor) best.push(candidate);
      }
    }
    var pool = best.length ? best : anyRemainder.length ? anyRemainder : any;
    if (!pool.length) {
      /* No same-need alternative exists (gentle first-ten, need 8:
       * only 2 + 9). Nearest need, different remainder preferred,
       * beats repeating the identical problem. */
      var nearest = [];
      for (var nb = 2; nb <= 49; nb++) {
        for (var no = 2; no <= 9; no++) {
          var near = plan(operation, nb, no);
          if (!near) continue;
          if (allowNextTen === false && nb >= (add ? 10 : 20)) continue;
          if (near.base === spec.base && near.operand === spec.operand) continue;
          nearest.push(near);
        }
      }
      nearest.sort(function (x, y) {
        return Math.abs(x.distance - spec.distance) - Math.abs(y.distance - spec.distance) ||
          (x.remainder === spec.remainder) - (y.remainder === spec.remainder);
      });
      pool = nearest.slice(0, 4);
    }
    var picked = pool[Math.floor(r() * pool.length)];
    return add && r() < 0.5 ? { a: picked.operand, b: picked.base } : { a: picked.base, b: picked.operand };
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

  /* Pattern Victories choice planning. Normal vs Super alone is
   * not a truthful stamp choice: an ordinary draw is randomly
   * star/regroup, and a peeked Super falls back to an ordinary
   * stamp. So the banner offers explicitly planned normal problem
   * categories instead — a plain problem that earns the star stamp
   * and a crossing-a-ten problem that earns the regroup (10)
   * stamp — each pre-drawn here, previewed by its stamp on the
   * button, and used exactly as drawn when chosen (no redraw
   * after promising a stamp). Draws come from ordinaryProblem
   * itself, so level ranges, the no-regrouping constraint on plain
   * problems, and the targeted regrouping mix are exactly the
   * existing pedagogy, conditioned on the category the child
   * picked. A deterministic scan of the level band guarantees a
   * truthful problem even on a pathological run of draws.
   * The chest category plans an ordinary-distribution problem to
   * be played hidden (Super): solving without peeking earns the
   * chest; peeking earns whatever ordinary stamp the numbers
   * carry, which the ledger banks without breaking the pattern.
   * Easy offers no regroup category (gentle play never regroups),
   * so pattern choices exist only at Medium/Big. */
  var PATTERN_ALPHABET = ['star', 'regroup'];
  function patternChoicesForLevel(level, gentle) {
    if (gentle || (level !== 'medium' && level !== 'big')) return [];
    return PATTERN_ALPHABET.slice();
  }
  function planCategoryProblem(operation, engine, level, stamp, rand, avoid) {
    var r = rand || Math.random;
    if (!engine || !engine.LEVELS || !engine.LEVELS[level]) return null;
    if (stamp !== 'star' && stamp !== 'regroup' && stamp !== 'chest') return null;
    if (stamp === 'regroup' && level === 'easy') return null;
    function acceptable(p) {
      if (!p || !Number.isInteger(p.a) || !Number.isInteger(p.b)) return false;
      var avoids = Array.isArray(avoid) ? avoid : avoid ? [avoid] : [];
      if (avoids.some(function (other) {
        return other && p.a === other.a && p.b === other.b;
      })) return false;
      if (operation === 'addition' ? (p.a < 1 || p.b < 1) : (p.b < 1 || p.b > p.a)) return false;
      if (stamp === 'chest') return true;
      return stampFor(operation, p.a, p.b, 'ordinary') === stamp;
    }
    for (var draw = 0; draw < 80; draw++) {
      var drawn = ordinaryProblem(operation, engine, level, r);
      if (acceptable(drawn)) return { a: drawn.a, b: drawn.b };
    }
    var band = engine.LEVELS[level];
    var span = band.maxA - band.minA + 1;
    var offset = Math.floor(r() * span);
    for (var i = 0; i < span; i++) {
      var a = band.minA + (offset + i) % span;
      var bMax = operation === 'addition' ? band.maxA : a;
      var bMin = operation === 'addition' ? band.minA : 1;
      for (var b = bMin; b <= bMax; b++) {
        var candidate = { a: a, b: b };
        /* A planned star keeps the full no-regrouping constraint
         * ordinary plain problems carry, at every place. */
        if (stamp === 'star' && hasRegrouping(operation, a, b)) continue;
        if (acceptable(candidate)) return candidate;
      }
    }
    return null;
  }

  /* Collection denominations: rows of ten bundle into a ten-bar,
   * ten bars into a hundred bundle. The parts always sum to the
   * total — that is the counting integrity the shelf teaches. */
  function denominations(total) {
    total = Math.max(0, Math.floor(total) || 0);
    return { hundreds: Math.floor(total / 100),
      tens: Math.floor((total % 100) / 10), ones: total % 10, total: total };
  }

  /* Power cadence, as a pure state machine over session state.
   * First Power is offered on the banner after >= 2 ordinary wins
   * (4 for the gentle profile); after a Power, the next is offered
   * 6±1 wins later (10±2 gentle) — the transfer win counts in that
   * span, and the guard below also enforces >= 2 ordinary wins
   * after the transfer and never back-to-back. At most 2 Powers
   * start per session. Declining (ordinary instead) or exiting
   * mid-Power doubles the interval. */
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
  function cadenceDecline(state) {
    state.pending = false;
    state.interval = Math.min(24, state.interval * 2);
    state.dueIn = state.interval;
    return state;
  }
  function cadenceStart(state) {
    state.pending = false;
    state.powerCount++;
    return state;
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
    panel.innerHTML = '<div class="power-ten-title"><h2>\u26a1 Power of Ten</h2><button type="button" data-power-exit aria-label="Exit Power of Ten">\u00d7</button></div>' +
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
     * per-quest observations. */
    var gentle = !!hooks.gentle;
    var sessionKey = hooks.sessionKey || (storageKey + ':session');
    var session = freshSession(gentle);
    try {
      var storedSession = JSON.parse(root.sessionStorage.getItem(sessionKey));
      if (storedSession && Array.isArray(storedSession.collection) &&
          Number.isInteger(storedSession.wins)) {
        session = Object.assign(freshSession(gentle), storedSession);
      }
    } catch (e) {}
    /* Pattern Victories ledger (pattern-victories.js): stable
     * earned-event ids with active|collected status. session.wins
     * keeps its cadence meaning (completed arithmetic problems;
     * bonuses never invoke cadenceWin). session.collection stays
     * as the collected stamps, derived from the ledger, so older
     * readers and rollback keep working. Legacy saved stamp
     * arrays migrate to collected wins with no retroactive bonus. */
    var PV = root.PatternVictories || null;
    if (PV) {
      session.pattern = PV.normalizeState(session.pattern, session.collection);
      /* A child's established pattern outranks any stored
       * invitation; never show both. */
      if (session.pattern.candidate && session.pattern.invitation) {
        session.pattern.invitation = null;
      }
    }
    if (testVictories !== null && testVictories !== undefined && testVictories !== '') {
      var seed = Math.max(0, Math.min(999, Math.floor(Number(testVictories)) || 0));
      session.collection = [];
      for (var seedIndex = 0; seedIndex < seed; seedIndex++) {
        session.collection.push(gentle ? 'shell' : 'star');
      }
      if (PV) session.pattern = PV.migrateLegacy(session.collection);
      session.wins = Math.max(session.wins, seed);
    }
    function syncCollection() {
      if (PV && session.pattern) {
        session.collection = PV.collectedEvents(session.pattern)
          .map(function (e) { return e.stamp; });
      }
    }
    function saveSession() {
      syncCollection();
      try { root.sessionStorage.setItem(sessionKey, JSON.stringify(session)); } catch (e) {}
    }
    function currentLevel() {
      return hooks.level ? hooks.level() : 'medium';
    }
    /* Pattern play needs two genuinely attainable stamp choices:
     * Medium/Big normal categories. The gentle profile (uniform
     * shells) and Easy (no regrouping) get no pattern UI, no
     * invitation, and no meaningless bonus; their wins bank
     * directly and any active attempt freezes unchanged. */
    function patternEnabled() {
      return !!PV && patternChoicesForLevel(currentLevel(), gentle).length >= 2 &&
        !!hooks.engine;
    }
    function patternOptions() {
      return { alphabet: patternEnabled() ? PATTERN_ALPHABET : null, rand: Math.random };
    }
    if (PV && patternEnabled()) PV.reconcile(session.pattern, patternOptions());
    saveSession();

    /* ---- banner furniture: victory shelf, ordinary-instead,
     * header count chip, identity badge. All injected here so both
     * quests share one implementation; the shelf lives inside the
     * celebration banner (hidden while solving), the chip is the
     * only trace during a problem. ---- */
    var banner = doc.querySelector('#celebrate-banner');
    var bannerButton = doc.querySelector('#new-mystery');
    var shelf = doc.createElement('div');
    shelf.className = 'victory-shelf';
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Victory collection');
    var ordinaryInstead = doc.createElement('button');
    ordinaryInstead.type = 'button';
    ordinaryInstead.className = 'power-ordinary-instead';
    ordinaryInstead.textContent = 'ordinary mystery instead';
    ordinaryInstead.hidden = true;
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
      bannerButton.after(regroupButton);
      regroupButton.after(ordinaryInstead);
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
    var lastWinKind = typeof session.lastWinKind === 'string'
      ? session.lastWinKind : null;
    var eraserArmed = false;
    var eraserCued = false;
    var shelfAnimGen = 0;
    var completionShown = null;
    var chip = doc.createElement('span');
    chip.className = 'victory-chip';
    var eqbar = doc.querySelector('.eqbar');
    if (eqbar) eqbar.appendChild(chip);
    var identityBadge = doc.createElement('span');
    identityBadge.className = 'power-identity-badge';
    identityBadge.setAttribute('aria-hidden', 'true');
    identityBadge.textContent = '\u26a1';
    identityBadge.hidden = true;
    doc.body.appendChild(identityBadge);
    var microWin = doc.createElement('span');
    microWin.className = 'power-ten-micro-win';
    microWin.setAttribute('aria-hidden', 'true');
    microWin.textContent = '\u2605\u2713';
    microWin.hidden = true;
    panel.querySelector('.power-ten-title').appendChild(microWin);

    var STAMP_GLYPHS = { star: '\u2605', regroup: '10', hundred: '100',
      power: '\u26a1', transfer: '\u26a1', chest: '\ud83e\uddf0', shell: '\ud83d\udc1a',
      pattern: '\u273f' };
    var STAMP_LABELS = { star: 'star', regroup: 'ten-crossing', hundred: 'hundred-crossing',
      power: 'power bolt', transfer: 'transfer bolt', chest: 'treasure chest',
      shell: 'shell', pattern: 'pattern rosette' };
    /* The pattern-only bonus stamp: a purpose-drawn rosette, never
     * used for an arithmetic win, so its arrival unmistakably means
     * "the pattern paid one extra". */
    function rosetteSvg() {
      var petals = '';
      for (var i = 0; i < 8; i++) {
        var angle = i * Math.PI / 4;
        petals += '<circle cx="' + (12 + 6.4 * Math.cos(angle)).toFixed(1) +
          '" cy="' + (12 + 6.4 * Math.sin(angle)).toFixed(1) + '" r="4.1"/>';
      }
      return '<svg class="pattern-rosette" viewBox="0 0 24 24" aria-hidden="true">' +
        petals + '<circle class="rosette-centre" cx="12" cy="12" r="3.4"/></svg>';
    }
    function fillToken(token, stamp) {
      if (stamp === 'pattern' && !gentle) token.innerHTML = rosetteSvg();
      else token.textContent = gentle ? STAMP_GLYPHS.shell : (STAMP_GLYPHS[stamp] || STAMP_GLYPHS.star);
    }
    function tokenEl(stamp, extraClass, eventId) {
      var token = doc.createElement('span');
      token.className = 'victory-token stamp-' + stamp + (extraClass ? ' ' + extraClass : '');
      token.dataset.stamp = stamp;
      if (eventId) token.dataset.eventId = eventId;
      fillToken(token, stamp);
      return token;
    }
    /* A forced step (Power offered / transfer next) hides the
     * invitation and choice arrows; the active attempt freezes
     * and resumes unchanged afterwards. */
    function forcedContext() {
      return !!session.pending || lastWinKind === 'power';
    }
    function denomEl(size) {
      var el = doc.createElement('span');
      var legacy = size === 100 ? ' victory-hundred' : size === 10 ? ' victory-ten-bar'
        : size === 50 ? ' victory-fifty-bar' : ' victory-five-bar';
      el.className = 'victory-denom denom-' + size + legacy;
      el.dataset.denomination = size;
      el.textContent = size;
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
        (eraserArmed ? ', tap to collect it with the eraser' : ''));
      /* One tab stop for the eraser; stamps join the tab order
       * only while it is armed. */
      button.tabIndex = eraserArmed ? 0 : -1;
      fillToken(button, event.stamp);
      button.addEventListener('click', function () { onPatternToken(event.id, button); });
      return button;
    }
    function emptySlot() {
      var slot = doc.createElement('span');
      slot.className = 'pattern-empty';
      slot.setAttribute('aria-hidden', 'true');
      return slot;
    }
    /* One repeating unit, with meaningful subgroups (identical
     * adjacent runs, e.g. AA|BB) softly outlined inside it. */
    function unitEl(core, elements, extraClass) {
      var unit = doc.createElement('span');
      unit.className = 'pattern-unit' + (extraClass ? ' ' + extraClass : '');
      var i = 0;
      while (i < core.length) {
        var j = i + 1;
        while (j < core.length && core[j] === core[i]) j++;
        if (j - i >= 2) {
          var subgroup = doc.createElement('span');
          subgroup.className = 'pattern-subgroup';
          for (var k = i; k < j; k++) if (elements[k]) subgroup.appendChild(elements[k]);
          unit.appendChild(subgroup);
        } else if (elements[i]) {
          unit.appendChild(elements[i]);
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
    function eraserEl() {
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'pattern-eraser' + (eraserArmed ? ' armed' : '');
      button.setAttribute('aria-pressed', eraserArmed ? 'true' : 'false');
      button.setAttribute('aria-label', eraserArmed
        ? 'Eraser armed: tap a stamp to collect it, or tap the eraser again to cancel'
        : 'Eraser: tap, then tap a stamp to collect it without losing the win');
      button.innerHTML = '<svg viewBox="0 0 32 24" aria-hidden="true">' +
        '<g transform="rotate(-28 16 11)">' +
        '<rect class="eraser-body" x="5" y="6" width="22" height="10" rx="2.5"/>' +
        '<rect class="eraser-sleeve" x="5" y="6" width="8" height="10"/>' +
        '</g><path class="eraser-line" d="M5 21.5h22"/></svg>';
      button.addEventListener('click', function () { setEraserArmed(!eraserArmed); });
      return button;
    }
    function renderActiveArea() {
      if (gentle || !PV) return;
      var active = PV.activeEvents(session.pattern);
      var candidate = PV.candidateInfo(session.pattern);
      var invitation = patternEnabled() && !forcedContext()
        ? PV.invitationInfo(session.pattern) : null;
      if (!active.length && !invitation && !completionShown) return;
      var area = doc.createElement('div');
      area.className = 'pattern-active' + (eraserArmed ? ' eraser-armed' : '');
      area.setAttribute('role', 'group');
      area.setAttribute('aria-label', 'Pattern stamps' +
        (candidate ? ': repeating ' + candidate.core.map(function (s) {
          return STAMP_LABELS[s] || s;
        }).join(', ') : invitation ? ': pattern example ' +
          invitation.core.map(function (s) {
            return STAMP_LABELS[s] || s;
          }).join(', ') : ''));
      if (candidate) area.dataset.candidate = candidate.core.join(',');
      if (invitation) area.dataset.invitation = invitation.core.join(',');
      if (completionShown) {
        var done = doc.createElement('div');
        done.className = 'pattern-completion';
        done.setAttribute('role', 'status');
        done.setAttribute('aria-label', 'Pattern complete: one extra victory');
        for (var cu = 0; cu < 3; cu++) {
          var unitStamps = completionShown.attemptStamps
            .slice(cu * completionShown.core.length,
              (cu + 1) * completionShown.core.length);
          if (!unitStamps.length) break;
          done.appendChild(unitEl(completionShown.core,
            unitStamps.map(function (stamp) {
              return tokenEl(stamp, 'pattern-done-token');
            })));
        }
        var plus = doc.createElement('span');
        plus.className = 'pattern-plus';
        plus.textContent = '+';
        plus.setAttribute('aria-hidden', 'true');
        done.appendChild(plus);
        done.appendChild(tokenEl('pattern', 'pattern-bonus-token'));
        area.appendChild(done);
      }
      var progressIds = invitation ? invitation.progressIds : [];
      if (invitation) {
        var inviteRow = doc.createElement('div');
        inviteRow.className = 'pattern-row pattern-invitation';
        for (var unit = 0; unit < 2; unit++) {
          inviteRow.appendChild(unitEl(invitation.core,
            invitation.core.map(function (stamp) {
              var ghost = tokenEl(stamp, 'pattern-example');
              ghost.setAttribute('aria-hidden', 'true');
              return ghost;
            }), 'example-unit'));
        }
        var byId = {};
        active.forEach(function (e) { byId[e.id] = e; });
        inviteRow.appendChild(unitEl(invitation.core,
          invitation.core.map(function (stamp, index) {
            var progressId = progressIds[index];
            return progressId && byId[progressId]
              ? activeTokenButton(byId[progressId]) : emptySlot();
          }), 'continuation-unit'));
        var inviteArrow = doc.createElement('span');
        inviteArrow.className = 'pattern-arrow';
        inviteArrow.textContent = '\u2192';
        inviteArrow.setAttribute('aria-hidden', 'true');
        inviteRow.appendChild(inviteArrow);
        inviteRow.appendChild(bonusTargetEl());
        area.appendChild(inviteRow);
      }
      var row = doc.createElement('div');
      row.className = 'pattern-row pattern-earned';
      if (candidate) {
        active.slice(0, candidate.startIndex).forEach(function (e) {
          row.appendChild(activeTokenButton(e));
        });
        var spanEvents = active.slice(candidate.startIndex,
          candidate.startIndex + 3 * candidate.p);
        for (var u = 0; u < 3; u++) {
          var elements = [];
          for (var pos = 0; pos < candidate.p; pos++) {
            var event = spanEvents[u * candidate.p + pos];
            elements.push(event ? activeTokenButton(event) : emptySlot());
          }
          row.appendChild(unitEl(candidate.core, elements,
            u === 2 ? 'continuation-unit' : ''));
        }
        active.slice(candidate.startIndex + 3 * candidate.p).forEach(function (e) {
          row.appendChild(activeTokenButton(e));
        });
        var arrow = doc.createElement('span');
        arrow.className = 'pattern-arrow';
        arrow.textContent = '\u2192';
        arrow.setAttribute('aria-hidden', 'true');
        row.appendChild(arrow);
        row.appendChild(bonusTargetEl());
      } else {
        active.forEach(function (e) {
          if (progressIds.indexOf(e.id) === -1) row.appendChild(activeTokenButton(e));
        });
      }
      if (row.children.length) area.appendChild(row);
      if (active.length && patternEnabled() && !forcedContext()) {
        var eraser = eraserEl();
        /* Restrained one-time cue after a deviation: the eraser
         * wiggles once. It never changes the child's sequence and
         * never labels a stamp as the one to remove. */
        if (candidate && candidate.span > candidate.matched && !eraserCued && !eraserArmed) {
          eraser.classList.add('cue');
          eraserCued = true;
        }
        area.appendChild(eraser);
      }
      shelf.appendChild(area);
    }
    /* Collected victories above (abstract 1/5/10/50/100
     * denominations), active pattern beneath, fork last so its
     * arrows land on the banner choices below the shelf. The
     * gentle profile keeps its exact previous shelf. */
    function renderShelf(bundling) {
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
            hundred.textContent = '\ud83d\udc1a\u00d7100';
            bars.appendChild(hundred);
          }
          for (var t = 0; t < visibleTens; t++) {
            var bar = doc.createElement('span');
            bar.className = 'victory-ten-bar' +
              (bundling === 'bundled' && t === legacy.tens - 1 ? ' just-bundled' : '');
            bar.textContent = '\ud83d\udc1a\u00d710';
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
        chip.textContent = '\ud83d\udc1a';
        chip.setAttribute('aria-label', legacy.total + ' victories this session');
        chip.hidden = false;
        return legacy;
      }
      var totals = PV.totals(session.pattern);
      var parts = { total: totals.total, collected: totals.collected,
        active: totals.active, hundreds: 0, fifties: 0, tens: 0, fives: 0, ones: 0 };
      var decompose = root.Grouping && root.Grouping.decompose
        ? root.Grouping.decompose : PV.decompose;
      var collectedRow = doc.createElement('div');
      collectedRow.className = 'victory-collected';
      collectedRow.setAttribute('role', 'group');
      collectedRow.setAttribute('aria-label',
        totals.collected + ' collected victories');
      decompose(totals.collected).forEach(function (part) {
        if (part.size === 100) parts.hundreds = part.count;
        if (part.size === 50) parts.fifties = part.count;
        if (part.size === 10) parts.tens = part.count;
        if (part.size === 5) parts.fives = part.count;
        if (part.size === 1) parts.ones = part.count;
        for (var i = 0; i < part.count; i++) {
          if (part.size > 1) collectedRow.appendChild(denomEl(part.size));
        }
      });
      var collected = PV.collectedEvents(session.pattern);
      collected.slice(collected.length - parts.ones).forEach(function (e) {
        collectedRow.appendChild(tokenEl(e.stamp, 'collected-one', e.id));
      });
      if (!collectedRow.children.length) {
        var placeholder = doc.createElement('span');
        placeholder.className = 'victory-collected-empty';
        placeholder.setAttribute('aria-hidden', 'true');
        collectedRow.appendChild(placeholder);
      }
      shelf.appendChild(collectedRow);
      shelf.dataset.total = parts.total;
      shelf.dataset.collected = parts.collected;
      shelf.dataset.active = parts.active;
      shelf.dataset.hundreds = parts.hundreds;
      shelf.dataset.fifties = parts.fifties;
      shelf.dataset.tens = parts.tens;
      shelf.dataset.fives = parts.fives;
      shelf.dataset.ones = parts.ones;
      renderActiveArea();
      var fork = doc.createElement('div');
      fork.className = 'pattern-fork';
      fork.hidden = true;
      fork.setAttribute('aria-hidden', 'true');
      shelf.appendChild(fork);
      chip.textContent = '\u2605 ' + parts.total;
      chip.setAttribute('aria-label', parts.total + ' victories this session');
      chip.hidden = parts.total === 0;
      return parts;
    }
    renderShelf(null);

    /* ---- Pattern Victories choice fork ----
     * The fork sits beneath the active pattern and its arrows end
     * at the actual next-problem buttons, each carrying the exact
     * stamp art its pre-drawn problem will earn. Choices get equal
     * emphasis; the correct next stamp is never highlighted. When
     * fewer than two distinct genuine outcomes exist (gentle,
     * Easy, Power pending, transfer next) the fork and invitation
     * hide and the next win banks directly. When the expected
     * continuation stamp is unavailable but other genuine choices
     * exist, only the real choices show and no continuation is
     * advertised; a chosen stamp still enters the active history. */
    function restoreChoiceLabels() {
      [superButton, normalButton, bannerButton, regroupButton].forEach(function (button) {
        if (button && button.dataset.patternStamp) {
          delete button.dataset.patternStamp;
          button.removeAttribute('aria-label');
        }
      });
      if (superButton) superButton.textContent = '\ud83c\udf1f Super Mystery';
    }
    function hideChoiceFork() {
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
    }
    function decorateChoiceButton(button, stamp, label) {
      if (!button) return;
      button.replaceChildren();
      button.appendChild(tokenEl(stamp, 'choice-token'));
      var text = doc.createElement('span');
      text.className = 'choice-label';
      text.textContent = label;
      button.appendChild(text);
      button.dataset.patternStamp = stamp;
      button.setAttribute('aria-label', label + ': earns a ' +
        (STAMP_LABELS[stamp] || stamp) + ' stamp' +
        (stamp === 'chest' ? ' if solved without peeking' : ''));
    }
    function renderFork() {
      var fork = shelf.querySelector('.pattern-fork');
      if (!fork) return;
      if (!plannedChoices) { fork.hidden = true; return; }
      var stamps = ['star', 'regroup', 'chest'].filter(function (stamp) {
        return plannedChoices[stamp] && choiceButtons[stamp] &&
          !choiceButtons[stamp].hidden;
      });
      /* Arrows in visible button order: New, regroup, switch. */
      var ordered = [bannerButton, regroupButton, superButton, normalButton]
        .filter(function (button) {
          return button && !button.hidden && button.dataset.patternStamp &&
            plannedChoices[button.dataset.patternStamp];
        });
      if (ordered.length < 2) { fork.hidden = true; return; }
      var xs = ordered.length === 2 ? [75, 225] : [50, 150, 250];
      var paths = ordered.map(function (button, i) {
        return '<path d="M150 2 C150 14 ' + xs[i] + ' 8 ' + xs[i] + ' 20"/>' +
          '<path class="fork-head" d="M' + (xs[i] - 5) + ' 15 L' + xs[i] +
          ' 23 L' + (xs[i] + 5) + ' 15"/>';
      }).join('');
      fork.innerHTML = '<svg viewBox="0 0 300 26" preserveAspectRatio="none" ' +
        'aria-hidden="true">' + paths + '</svg>';
      fork.dataset.choices = stamps.join(',');
      fork.hidden = false;
    }
    function planAndRenderChoices(avoid) {
      if (!patternEnabled() || forcedContext() || !bannerButton) {
        hideChoiceFork();
        if (lastWinKind === 'power') {
          /* Transfer next is a forced step: no mode switch may
           * skip it or smuggle an unplanned eligible stamp in. */
          if (superButton) { superButton.hidden = true; superButton.disabled = true; }
          if (normalButton) { normalButton.hidden = true; normalButton.disabled = true; }
        }
        return null;
      }
      var mode = hooks.chosenMode ? hooks.chosenMode() : 'normal';
      var chestAvailable = hooks.mentalAnswer !== false &&
        (mode === 'super' || (superButton && !superButton.hidden));
      var starAvailable = mode !== 'super' || (normalButton && !normalButton.hidden);
      var wanted = [];
      if (starAvailable) wanted.push('star');
      wanted.push('regroup');
      if (chestAvailable) wanted.push('chest');
      if (wanted.length < 2) { hideChoiceFork(); return null; }
      plannedChoices = {};
      choiceButtons = {};
      wanted.forEach(function (stamp) {
        var avoids = [avoid].concat(Object.keys(plannedChoices)
          .map(function (key) { return plannedChoices[key]; }));
        var problem = planCategoryProblem(operation, hooks.engine,
          currentLevel(), stamp, Math.random, avoids);
        if (problem) {
          plannedChoices[stamp] = { stamp: stamp,
            mode: stamp === 'chest' ? 'super' : 'normal',
            a: problem.a, b: problem.b, operation: operation };
        }
      });
      var available = Object.keys(plannedChoices);
      if (available.length < 2) { hideChoiceFork(); return null; }
      if (mode === 'super') {
        if (plannedChoices.chest) choiceButtons.chest = bannerButton;
        if (plannedChoices.star) choiceButtons.star = normalButton;
      } else {
        if (plannedChoices.star) choiceButtons.star = bannerButton;
        if (plannedChoices.chest) choiceButtons.chest = superButton;
      }
      if (plannedChoices.regroup) choiceButtons.regroup = regroupButton;
      if (choiceButtons.star) {
        decorateChoiceButton(choiceButtons.star, 'star',
          mode === 'super' ? 'See them' : 'New Mystery');
      }
      if (choiceButtons.regroup) {
        regroupButton.hidden = false;
        regroupButton.disabled = false;
        regroupButton.classList.add('show');
        decorateChoiceButton(regroupButton, 'regroup',
          mode === 'super' ? 'See them' : 'Mystery');
      } else {
        regroupButton.hidden = true;
        regroupButton.disabled = true;
      }
      if (choiceButtons.chest) {
        decorateChoiceButton(choiceButtons.chest, 'chest',
          mode === 'super' ? 'New Mystery' : 'Super Mystery');
      }
      doc.body.classList.add('pattern-choices');
      doc.body.classList.toggle('pattern-choices-2', available.length === 2);
      shelf.dataset.choices = available.join(',');
      var candidate = PV.candidateInfo(session.pattern);
      var invitation = PV.invitationInfo(session.pattern);
      var expected = candidate && candidate.expectedNext
        ? candidate.expectedNext
        : invitation && !candidate ? invitation.expectedNext : null;
      shelf.dataset.continuationAvailable = expected
        ? String(!!plannedChoices[expected]) : '';
      renderFork();
      return plannedChoices;
    }
    /* Start the exact pre-drawn problem behind a stamp choice.
     * The pending choice is recorded only after the quest has
     * actually started that problem, so recordWin can verify the
     * operands and stamp that were advertised. */
    function startChoice(stamp) {
      if (!plannedChoices || !plannedChoices[stamp] || !hooks.startChoice) return false;
      var choice = plannedChoices[stamp];
      hideChoiceFork();
      setEraserArmed(false);
      completionShown = null;
      var started = hooks.startChoice(choice);
      if (!started) return false;
      PV.setPendingChoice(session.pattern, choice);
      saveSession();
      return true;
    }
    function startChoiceForButton(which) {
      if (!plannedChoices) return false;
      var button = which === 'new' ? bannerButton
        : which === 'super' ? superButton
        : which === 'normal' ? normalButton : regroupButton;
      var stamp = button && button.dataset.patternStamp;
      return stamp ? startChoice(stamp) : false;
    }
    regroupButton.addEventListener('click', function () {
      if (hooks.canStartChoice && !hooks.canStartChoice()) return;
      startChoice('regroup');
    });

    /* ---- eraser: child-directed, non-destructive repair ---- */
    function setEraserArmed(armed) {
      if (eraserArmed === !!armed && !armed) return;
      eraserArmed = !!armed && patternEnabled() && !forcedContext();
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
    function eraseStamp(eventId, originRect) {
      if (!PV || gentle || !patternEnabled() || forcedContext()) return null;
      var result = PV.erase(session.pattern, eventId, patternOptions());
      if (!result.erasedId) return result;
      var gen = ++shelfAnimGen;
      eraserArmed = false;
      saveSession();
      if (result.completion) {
        completionShown = { core: result.completion.core,
          attemptStamps: completionStamps(result.completion), kind: result.completion.kind };
        MUSIC.chord(true);
      }
      renderShelf(null);
      renderFork();
      var collectedRow = shelf.querySelector('.victory-collected');
      if (originRect && collectedRow) {
        var erased = null;
        session.pattern.events.forEach(function (e) {
          if (e.id === eventId) erased = e;
        });
        if (erased) flyToken(erased.stamp, originRect, collectedRow, gen, null);
      }
      if (result.completion || completionShown) scheduleCompletionCollect(gen);
      return result;
    }
    function completionStamps(completion) {
      var byId = {};
      session.pattern.events.forEach(function (e) { byId[e.id] = e.stamp; });
      return completion.attemptIds.map(function (id) { return byId[id]; })
        .filter(Boolean);
    }
    function scheduleCompletionCollect(gen) {
      if (!reduced()) {
        root.setTimeout(function () {
          if (gen !== shelfAnimGen) return;
          var done = shelf.querySelector('.pattern-completion');
          if (done) done.classList.add('collecting');
        }, 900);
      }
      root.setTimeout(function () {
        if (gen !== shelfAnimGen) return;
        completionShown = null;
        renderShelf(null);
        renderFork();
      }, reduced() ? 1600 : 1650);
    }
    /* Document-coordinate flight: the clone is absolutely
     * positioned at the document origin, so scrolling carries it
     * with the page and it can never drift from its target. */
    function flyToken(stamp, originRect, targetEl, gen, done) {
      var finish = function () { if (done) done(); };
      if (reduced() || !originRect || !targetEl || !doc.body.animate) {
        finish();
        return;
      }
      var target = targetEl.getBoundingClientRect();
      if ((!originRect.width && !originRect.height) ||
          (!target.width && !target.height)) { finish(); return; }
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
      ], { duration: 750, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
      var landed = function () {
        flyer.remove();
        if (gen === shelfAnimGen) finish();
      };
      if (anim && anim.finished && anim.finished.then) anim.finished.then(landed, landed);
      else root.setTimeout(landed, 750);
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
     * it turns gold in the same position and size as New Mystery,
     * with a small low-salience ordinary alternative under it. No
     * modal, no chest bait, no extra tap between wins. */
    function renderBannerOffer() {
      var pending = !!session.pending;
      if (pending) hideChoiceFork();
      if (bannerButton) {
        bannerButton.classList.toggle('power-next', pending);
        if (!plannedChoices) {
          bannerButton.textContent = pending ? '\u26a1 Power Mystery' : '\u2728 New Mystery';
          delete bannerButton.dataset.patternStamp;
        }
        bannerButton.dataset.powerNext = pending ? 'true' : 'false';
      }
      ordinaryInstead.hidden = !pending;
      doc.body.classList.toggle('power-pending', pending);
    }
    ordinaryInstead.addEventListener('click', function () {
      if (!session.pending) return;
      cadenceDecline(session);
      saveSession();
      renderBannerOffer();
      if (hooks.ordinaryInstead) hooks.ordinaryInstead();
    });
    panel.querySelector('[data-power-exit]').addEventListener('click', function () {
      if (hooks.exit) hooks.exit();
    });
    var status = panel.querySelector('.power-ten-status');
    var caption = panel.querySelector('.power-ten-caption');
    var result = panel.querySelector('.power-ten-result');
    var parts = [0, 1].map(function (part) { return panel.querySelectorAll('[data-part="' + part + '"]'); });
    var choices = panel.querySelector('.power-ten-choices');
    var challenge, stage, playing, observed, assisted;
    var countedProblem, lastSpec, lastWin;
    var exitButton = panel.querySelector('[data-power-exit]');
    var token = 0;
    var lineSpecs = [];
    var boxSpecs = [];
    var followTimer = null;

    var COLORS = { base: '#1668d6', operand: '#b36608', gold: '#925006', purple: '#6633a1', green: '#17864e', tan: '#b36608' };
    var ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
    var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
    function words(n) {
      if (n < 20) return ONES[n];
      var t = TENS[Math.floor(n / 10)], o = n % 10;
      return o ? t + '-' + ONES[o] : t;
    }
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
    function reduced() { return hooks.reducedMotion && hooks.reducedMotion(); }
    function wait(ms) {
      var scaled = reduced() ? Math.min(ms, 400) : ms;
      return new Promise(function (resolve) { root.setTimeout(resolve, scaled); });
    }
    function alive(t) { return t === token && !!challenge; }

    /* ---- music: complementary, mathematical, WebAudio ---- */
    var audioCtx = null;
    function soundOn() {
      if (hooks.soundOn) return hooks.soundOn();
      var toggle = doc.querySelector('#sound-toggle');
      return !toggle || toggle.getAttribute('aria-pressed') !== 'false';
    }
    function tone(freq, delayMs, durMs, type, vol) {
      if (!soundOn()) return;
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = audioCtx || new Ctor();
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
      if (!soundOn()) return;
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = audioCtx || new Ctor();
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
        [pts[0], pts[pts.length - 1]].forEach(function (pt) {
          var dot = doc.createElementNS('http://www.w3.org/2000/svg', 'circle');
          dot.setAttribute('cx', pt[0]); dot.setAttribute('cy', pt[1]); dot.setAttribute('r', '3');
          dot.setAttribute('fill', spec.color || COLORS.base);
          dot.setAttribute('class', 'power-ten-line-dot' + (spec.trail ? ' trail' : ''));
          svg.appendChild(dot);
        });
      });
    }
    function boxAround(target, color, dashed, cls) {
      var r = rectOf(target);
      if (!r) return null;
      var box = doc.createElement('div');
      box.className = 'power-ten-groupbox' + (dashed ? ' dashed' : '') + (cls ? ' ' + cls : '');
      box.style.left = (r.left - 5) + 'px';
      box.style.top = (r.top - 5) + 'px';
      box.style.width = (r.width + 10) + 'px';
      box.style.height = (r.height + 10) + 'px';
      box.style.borderColor = color;
      sizeOverlay();
      overlay.appendChild(box);
      boxSpecs.push({ target: target, el: box });
      return box;
    }
    function clearArt() {
      lineSpecs = [];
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
        boxSpecs.forEach(function (spec) {
          var r = rectOf(spec.target);
          if (!r) return;
          spec.el.style.left = (r.left - 5) + 'px';
          spec.el.style.top = (r.top - 5) + 'px';
          spec.el.style.width = (r.width + 10) + 'px';
          spec.el.style.height = (r.height + 10) + 'px';
        });
        if (lineSpecs.length) drawLines(lineSpecs);
        else sizeOverlay();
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

    function beat(name, text) {
      panel.dataset.beat = name;
      caption.textContent = text || '';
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
      var themeInfo = hooks.things ? hooks.things() : null;
      var leftPrompt = themeInfo
        ? 'How many ' + themeInfo.color.toLowerCase() + ' ' + themeInfo.things + ' are left?'
        : 'How many are left?';
      var prompt = stage === 0
        ? (add ? 'How many spaces need filling?' : 'How many loose ones reach the round ten?')
        : (add ? leftPrompt : 'How many are still to take away?');
      if (!add && stage === 0) prompt = 'How many loose ones reach the round ten?';
      beat(stage === 0 ? 'question1' : 'question2', prompt);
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
        drawLines([
          { kind: 'group-to-tile', approach: 'bottom', from: A.remainderCars, to: partEl(1, true), color: COLORS.purple },
          { kind: 'group-to-tile', approach: 'bottom', from: A.bridgingCars, to: partEl(0, true), color: COLORS.tan }
        ]);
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
      var tick = function () {
        var flying = Array.from(doc.querySelectorAll('.flying, .garage-flight'));
        if (!flying.length) {
          while (svg.firstChild) svg.removeChild(svg.firstChild);
          lineSpecs = [];
          followTimer = null;
          return;
        }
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
      /* Micro-win: each correct Power question earns its own small
       * star/check and bright tone, so progress inside the problem
       * is celebrated, not only the final answer. */
      microWin.hidden = false;
      microWin.classList.remove('pop');
      void microWin.offsetWidth;
      microWin.classList.add('pop');
      tone(1047, 0, 320, 'triangle', 0.06);
      root.setTimeout(function () { microWin.hidden = true; }, reduced() ? 400 : 950);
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
          /* E: the ten completes. Green outline on the whole
           * anchor group, bridging subgroup still gold inside it,
           * line to the equation result, operands dance, then
           * the anchor celebrates. */
          A = anchors();
          panel.dataset.stage = 'bridge';
          beat('ten', add
            ? cap(words(challenge.base)) + ' and ' + words(answer) + ' make ' + words(challenge.anchor) + '.'
            : cap(words(challenge.base)) + ' take away ' + words(answer) + ' lands on ' + words(challenge.anchor) + '.');
          await frameFocal([panel, A.anchorCars], t);
          if (!alive(t)) return;
          clearArt();
          boxAround(A.anchorCars, COLORS.green, false, 'power-ten-tenbox');
          if (A.bridgingCars && A.bridgingCars.length) boxAround(A.bridgingCars, COLORS.gold, true);
          drawLines([{ kind: 'group-to-tile', approach: 'side', tileText: true, from: A.anchorCars, to: panel.querySelector('.power-ten-anchor'), color: COLORS.green }]);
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
          clearArt();
          boxAround(A.remainderCars, COLORS.purple, false);
          boxAround(A.anchorCars, COLORS.green, true);
          drawLines([
            { kind: 'group-to-tile', approach: 'side', tileText: true, from: A.anchorCars, to: panel.querySelector('.power-ten-anchor-2'), color: COLORS.green },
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
          boxAround(A.finalCars, COLORS.green, false, 'power-ten-tenbox');
          drawLines([{ kind: 'group-to-tile', approach: 'bottom', tileText: true, from: A.finalCars, to: result, color: COLORS.green }]);
          await dance([panel.querySelector('.power-ten-anchor-2'), partEl(1, false)], result, true, t);
          if (!alive(t)) return;
          beat('final', cap(words(challenge.base)) + (add ? ' plus ' : ' take away ') +
            words(challenge.operand) + ' equals ' + words(challenge.answer) + '.');
          await wait(380);
          if (!alive(t)) return;
          A = anchors();
          clearArt();
          clearCues();
          boxAround(A.finalCars, COLORS.green, false, 'power-ten-tenbox power-ten-finalbox');
          panel.classList.add('power-ten-complete');
          panel.querySelector('h2').textContent = '\u26a1 Power of Ten \u2713';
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
          if (hooks.finished) hooks.finished();
          /* The released banner pushes the board down; redraw the
           * final outline/lines against the settled layout. */
          await wait(650);
          if (!alive(t)) return;
          A = anchors();
          clearArt();
          clearCues();
          /* Settled final state: outline only, all connecting
           * lines removed (prototype final), so no line strikes
           * through the completed equation. */
          boxAround(A.finalCars, COLORS.green, false, 'power-ten-tenbox power-ten-finalbox');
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
    function recordWin(problem, kind) {
      if (problem && problem === countedProblem && lastWin) return lastWin;
      countedProblem = problem;
      var stamp = gentle ? 'shell' : stampFor(operation, problem.a, problem.b, kind);
      /* Eligibility is the meaningful-choice gate. A stamp enters
       * the active pattern only when the child genuinely chose
       * that outcome in advance: a planned star/regroup category
       * whose exact pre-drawn problem was played and earned the
       * advertised stamp, or a Super Mystery solved without
       * peeking (the chest was the chosen opportunity). Power,
       * transfer, exit-converted, peeked/fallback, declined-
       * ordinary and unplanned wins collect directly and freeze
       * any active attempt unchanged. */
      var eligible = false;
      if (!gentle && PV && patternEnabled() &&
          (kind === 'super' || kind === 'ordinary')) {
        /* Super included: only the exact pre-drawn chest problem
         * behind the banner choice is a genuinely chosen stamp.
         * Mode-picker, reload, declined-Power and other unplanned
         * Super wins bank directly like any non-chosen outcome. */
        eligible = PV.pendingMatches(session.pattern, operation,
          problem.a, problem.b, stamp);
      }
      var result = PV
        ? PV.recordWin(session.pattern, { stamp: stamp, eligible: eligible },
            patternOptions())
        : null;
      if (!PV) session.collection.push(stamp);
      var force = testReward === '1' ? true : testReward === '0' ? false : null;
      /* Cadence counts completed arithmetic problems only. A
       * pattern bonus (inside PV.recordWin) never invokes it. */
      cadenceWin(session, kind, gentle, Math.random, force);
      lastWinKind = kind;
      session.lastWinKind = kind;
      eraserArmed = false;
      saveSession();
      renderBannerOffer();
      var totals = PV ? PV.totals(session.pattern)
        : { total: session.collection.length, collected: session.collection.length, active: 0 };
      lastWin = { stamp: stamp, kind: kind, total: totals.total,
        collected: totals.collected, active: totals.active,
        eligible: eligible,
        eventId: result && result.event ? result.event.id : null,
        completion: result ? result.completion : null,
        bankedIds: result ? result.bankedIds : [],
        a: problem.a, b: problem.b,
        pending: !!session.pending,
        bundled: totals.collected > 0 && totals.collected % 10 === 0 };
      return lastWin;
    }

    /* Present the win in the banner: state is already committed
     * and the counter already includes any bonus; animation is
     * presentation only and never gates the next problem. The
     * stamp flies to its active slot (or the collected groups for
     * a banked win). On a pattern completion the repeated
     * structure and the rosette bonus are shown together first,
     * then the attempt collects upward into the denominations. */
    function presentWin(win, originEl) {
      if (!win) return;
      var gen = ++shelfAnimGen;
      completionShown = win.completion ? {
        core: win.completion.core,
        attemptStamps: completionStamps(win.completion),
        kind: win.completion.kind
      } : null;
      if (PV && patternEnabled() && !forcedContext()) {
        PV.ensureInvitation(session.pattern, patternOptions());
        saveSession();
      }
      renderShelf(null);
      /* Plan the truthful next choices now that the quest has set
       * mode-switch visibility for this banner. */
      planAndRenderChoices({ a: win.a, b: win.b });
      if (win.completion) {
        MUSIC.chord(true);
        tone(1319, 180, 700, 'triangle', 0.07);
        frameFocal([shelf]);
      }
      var origin = originEl && originEl.getBoundingClientRect && originEl.getBoundingClientRect();
      if (!origin || (!origin.width && !origin.height)) {
        var eq = doc.querySelector('#eq-q');
        origin = eq && eq.getBoundingClientRect();
      }
      var target = null;
      if (win.completion) {
        target = shelf.querySelector('.pattern-completion');
      }
      if (!target && win.eventId) {
        target = shelf.querySelector('[data-event-id="' + win.eventId + '"]');
      }
      if (!target) target = shelf.querySelector('.victory-collected, .victory-row');
      if (target && target.classList.contains('victory-token')) {
        target.classList.add('arriving');
      }
      if (win.completion) scheduleCompletionCollect(gen);
      flyToken(win.stamp, origin, target, gen, function () {
        if (target) target.classList.remove('arriving');
        if (win.bundled && gentle && !win.completion) {
          renderShelf('bundling');
          root.setTimeout(function () {
            if (gen === shelfAnimGen) renderShelf('bundled');
          }, reduced() ? 60 : 820);
        }
      });
    }

    /* Exit mid-Power converts the SAME numbers into an ordinary
     * mystery: panel and questions dissolve, ordinary choices and
     * need cues return (the quest repaints them), the problem can
     * still be finished and won — stamped regrouping, not Power.
     * Autonomy without escaping the maths. The interval doubles,
     * exactly as for declining at the banner. */
    function convertExit() {
      if (!challenge) return false;
      token++;
      challenge = null;
      playing = false;
      cadenceDecline(session);
      saveSession();
      clearArt();
      clearCues();
      panel.hidden = true;
      panel.classList.remove('power-ten-complete', 'power-ten-hint');
      row.hidden = false;
      doc.body.classList.remove('power-ten-playing');
      setIdentity(null);
      renderBannerOffer();
      return true;
    }

    return {
      sync: function (busy) {
        panel.hidden = !challenge;
        exitButton.disabled = !!busy;
        row.hidden = !!challenge;
        doc.body.classList.toggle('power-ten-playing', !!challenge);
        if (!challenge) clearArt();
      },
      active: function () { return !!challenge; },
      record: record,
      recordWin: recordWin,
      presentWin: presentWin,
      convertExit: convertExit,
      startChoice: startChoice,
      startChoiceForButton: startChoiceForButton,
      plannedChoices: function () {
        return plannedChoices ? JSON.parse(JSON.stringify(plannedChoices)) : null;
      },
      patternState: function () {
        return session.pattern ? JSON.parse(JSON.stringify(session.pattern)) : null;
      },
      eraseStamp: function (eventId) { return eraseStamp(eventId, null); },
      powerPending: function () { return !!session.pending; },
      lastPowerSpec: function () { return lastSpec; },
      sessionState: function () { return JSON.parse(JSON.stringify(session)); },
      beginTransfer: function () { setIdentity('transfer'); },
      noteMove: function (bridging) { if (bridging) fadeEcho(); },
      assist: function () { assisted = true; },
      start: function (spec) {
        token++;
        challenge = spec;
        lastSpec = spec;
        hideChoiceFork();
        eraserArmed = false;
        completionShown = null;
        cadenceStart(session);
        saveSession();
        setIdentity('power');
        renderBannerOffer();
        stage = 0;
        playing = false;
        panel.hidden = false;
        panel.classList.remove('power-ten-complete', 'power-ten-hint');
        panel.querySelector('h2').textContent = '\u26a1 Power of Ten';
        panel.querySelector('.power-ten-base').textContent = spec.base;
        panel.querySelector('.power-ten-operand').textContent = spec.operand;
        panel.querySelector('.power-ten-anchor').textContent = spec.anchor;
        panel.querySelector('.power-ten-anchor-2').textContent = spec.anchor;
        result.textContent = '\u2026';
        result.classList.remove('power-ten-result-bounce', 'power-ten-result-bounce-strong');
        drawPart(0, 'question', '?');
        drawPart(1, 'future', '\u00b7');
        choices.replaceChildren();
        establish(token);
      },
      /* clear(a, b): a new problem starts. Pattern presentation
       * resets (fork, eraser, completion, in-flight clones) and
       * the pending planned choice is dropped — unless the new
       * problem is exactly the planned one (reload of the same
       * problem, or the planned start itself), in which case the
       * advertised choice survives to be verified at recordWin. */
      clear: function (a, b) {
        token++;
        shelfAnimGen++;
        doc.querySelectorAll('.victory-flight').forEach(function (n) { n.remove(); });
        hideChoiceFork();
        eraserArmed = false;
        completionShown = null;
        if (PV && session.pattern && session.pattern.pendingChoice) {
          var pending = session.pattern.pendingChoice;
          if (!(pending.operation === operation && pending.a === a && pending.b === b)) {
            PV.setPendingChoice(session.pattern, null);
            saveSession();
          }
        }
        if (challenge) doc.querySelectorAll('.stars').forEach(function (burst) { burst.remove(); });
        challenge = null;
        setIdentity(null);
        renderBannerOffer();
        observed = assisted = false;
        playing = false;
        clearCues();
        clearArt();
        panel.classList.remove('power-ten-complete', 'power-ten-hint');
        doc.querySelectorAll('.power-ten-resolved').forEach(function (n) { n.classList.remove('power-ten-resolved'); });
      },
      refresh: function () {
        if (!challenge || playing) return;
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
    ordinaryProblem: ordinaryProblem, transferProblem: transferProblem,
    stampFor: stampFor, denominations: denominations,
    planCategoryProblem: planCategoryProblem,
    patternChoicesForLevel: patternChoicesForLevel,
    freshSession: freshSession, cadenceWin: cadenceWin,
    cadenceDecline: cadenceDecline, cadenceStart: cadenceStart };
})(window);
