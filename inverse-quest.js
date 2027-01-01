// A fixed-slot rendering of the two Solve controllers' CountingPlan beats.
// Every legal partition of the pair's ones part visits the same slots
// in the same order, whatever ones part the pair drew.
(function () {
  'use strict';
  const op = location.pathname.match(/^\/test\/(addition|cancellation)-quest(?:\.html)?$/);
  const key = op && new URLSearchParams(location.search).get('inverse');
  const firstKey = op && (op[1] === 'addition' ? 'add' : 'sub');
  /* State-link arrival (kind=inverse, 2026-12-29): the query
   * form's gate exemption asks allowed() of the device's saved
   * config, so a cold ?inverse= arrival bounces whenever that
   * config fails a clause. The fragment form is the VCR link:
   * quest-preview-early.js — loaded ahead of this module on
   * both Solve pages — has already validated the fragment, and
   * quest-preview.js seeds its isolated overlay with a config
   * that always satisfies allowed(), so a validated inverse
   * spec naming this page's operation IS a first-stage arrival,
   * indistinguishable from here on from the query arrival it
   * replaces: same scope, same direct mount, and the exported
   * query below names the first key so syncUrl converges the
   * URL to the query form. Production never carries the early
   * module (and this module's own path gate is /test/-only),
   * so no spec can exist there. */
  const linkSpec = op && typeof window !== 'undefined' &&
    window.QuestPreviewEarly ? window.QuestPreviewEarly.spec : null;
  const fromLink = !!linkSpec && linkSpec.kind === 'inverse' &&
    linkSpec.operation === (op[1] === 'addition' ? 'addition' : 'cancellation');
  const first = !!op && (key === firstKey || fromLink);
  const preview = first || (key === 'continue' && hasContinuation());
  function hasContinuation() {
    try {
      const scope = QuestProfiles.storageKeyFor(location.pathname) + ':default:inverse';
      /* The session record is the live source; its durable mirror
       * (power-of-ten.js) is the fallback when the tab session was
       * discarded while this continuation page was the one left
       * open — this check runs before PowerOfTen can rehydrate
       * the session, so it must look at the mirror itself. */
      const saved = JSON.parse(sessionStorage.getItem('counting-worlds:' + scope)) ||
        JSON.parse(localStorage.getItem('mathachoo:durable:counting-worlds:' + scope));
      return saved && saved.journey.active && saved.journey.active.inverse === 2 &&
        saved.journey.active.operation === op[1];
    } catch (_) { return false; }
  }
  /* The pair's numbers come from the shared selection module
   * (quest-range.js): the fit pool is the ones parts 2–9 whose
   * ten, ones part and total (10 + ones) all lie in the configured
   * range. inRange is pool feasibility — an empty pool defers the
   * pair at schedule time, exactly like a Power lesson the range
   * cannot form; there is no fixed pair to fall back to. */
  const pool = range => window.QuestRange
    ? window.QuestRange.inversePool(range) : [];
  const inRange = range => pool(range).length > 0;
  const choosePair = (range, previousOnes, rand) => window.QuestRange
    ? window.QuestRange.inversePair(range, previousOnes, rand) : null;
  /* The board shape for one pair, derived from its ones part:
   * total = 10 + ones, and a completion-shift step scaled so the
   * widest pair's total shift stays inside the clearance the
   * original three-step shift was sized for (ones = 3 keeps the
   * original 0.9cqw step exactly). A committed exercise whose ones
   * part is outside 2–9 (legacy or corrupt state) renders with
   * the original 3 shape, as it did before pairs were drawn. */
  function pairShape(ones) {
    const n = Number.isInteger(ones) && ones >= 2 && ones <= 9 ? ones : 3;
    return { ones: n, total: 10 + n,
      step: Math.min(0.9, 2.7 / Math.max(3, n)) };
  }

  function element(parent, cls, text) {
    const node = document.createElement('span');
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  /* The approved Round 5 badge artwork lives in the Little
   * Treasures pipeline as victories/outward and victories/inverse;
   * render it through the shared sprite when it is in the document
   * (its gradient ids are symbol-scoped by the sprite build). The
   * inline fallback carries the exact approved artwork with
   * per-stamp namespaced gradient ids, so the two badges can never
   * recolour each other if the sprite is unavailable. */
  const BADGE_FALLBACK = {
    outward: "<svg class=\"stamp-icon\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><defs>\n    <linearGradient id=\"iv-outward-rim\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#e0fbff\"/><stop offset=\".42\" stop-color=\"#68c6e5\"/><stop offset=\"1\" stop-color=\"#2771aa\"/></linearGradient>\n    <linearGradient id=\"iv-outward-enamel\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#fffef4\"/><stop offset=\".55\" stop-color=\"#e0f5fc\"/><stop offset=\"1\" stop-color=\"#a7d2e8\"/></linearGradient>\n    <linearGradient id=\"iv-outward-blue\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#85c9ee\"/><stop offset=\".48\" stop-color=\"#388dc4\"/><stop offset=\"1\" stop-color=\"#245a96\"/></linearGradient>\n  </defs>\n  <path d=\"M23 4Q32 1.6 41 4L53 11Q56 13 57 17L61 29Q62 32 61 36L57 48Q56 52 52 54L41 60Q32 62.4 23 60L11 53Q8 51 7 47L3 35Q2 32 3 28L7 16Q8 12 12 10Z\" fill=\"url(#iv-outward-rim)\" stroke=\"#225d89\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/>\n  <path d=\"M24 9Q32 6.8 40 9L49 14Q52 16 53 19L56 29Q57 32 56 35L53 45Q52 48 49 50L40 55Q32 57.2 24 55L15 50Q12 48 11 45L8 35Q7 32 8 29L11 19Q12 16 15 14Z\" fill=\"url(#iv-outward-enamel)\" stroke=\"#3986ae\" stroke-width=\"1.1\" stroke-linejoin=\"round\"/>\n  <path d=\"M9 24Q11 15 23 8\" fill=\"none\" stroke=\"#f4feff\" stroke-width=\"2.8\" stroke-linecap=\"round\"/>\n  <path d=\"M13 28Q13 25 16 25H34V19Q34 16 37 18L51 30Q53 32 51 34L37 46Q34 48 34 45V39H16Q13 39 13 36Z\" fill=\"url(#iv-outward-blue)\" stroke=\"#245783\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/>\n  <path d=\"M18 28.5H30\" fill=\"none\" stroke=\"#e5f9ff\" stroke-width=\"2.1\" stroke-linecap=\"round\"/></svg>",
    inverse: "<svg class=\"stamp-icon\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><defs>\n    <linearGradient id=\"iv-inverse-rim\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#fff6be\"/><stop offset=\".48\" stop-color=\"#ffc85c\"/><stop offset=\"1\" stop-color=\"#d98426\"/></linearGradient>\n    <linearGradient id=\"iv-inverse-enamel\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#fffef4\"/><stop offset=\".55\" stop-color=\"#fff1cf\"/><stop offset=\"1\" stop-color=\"#ebc991\"/></linearGradient>\n    <linearGradient id=\"iv-inverse-blue\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#a4e4ff\"/><stop offset=\".48\" stop-color=\"#459dd0\"/><stop offset=\"1\" stop-color=\"#276da4\"/></linearGradient>\n    <linearGradient id=\"iv-inverse-amber\" x1=\".15\" y1=\"0\" x2=\".85\" y2=\"1\"><stop stop-color=\"#ffe69a\"/><stop offset=\".5\" stop-color=\"#f9bc48\"/><stop offset=\"1\" stop-color=\"#d98426\"/></linearGradient>\n  </defs>\n  <path d=\"M23 4Q32 1.6 41 4L53 11Q56 13 57 17L61 29Q62 32 61 36L57 48Q56 52 52 54L41 60Q32 62.4 23 60L11 53Q8 51 7 47L3 35Q2 32 3 28L7 16Q8 12 12 10Z\" fill=\"url(#iv-inverse-rim)\" stroke=\"#97511c\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/>\n  <path d=\"M24 9Q32 6.8 40 9L49 14Q52 16 53 19L56 29Q57 32 56 35L53 45Q52 48 49 50L40 55Q32 57.2 24 55L15 50Q12 48 11 45L8 35Q7 32 8 29L11 19Q12 16 15 14Z\" fill=\"url(#iv-inverse-enamel)\" stroke=\"#be7e2e\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>\n  <path d=\"M9 24Q11 15 23 8\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"2.8\" stroke-linecap=\"round\"/>\n  <path d=\"M14 17Q14 15 16 15H37V12Q37 10 39 11.5L51 22Q52 23 51 24L39 34Q37 35.5 37 33V30H16Q14 30 14 28Z\" fill=\"url(#iv-inverse-blue)\" stroke=\"#245783\" stroke-width=\"2\" stroke-linejoin=\"round\"/>\n  <path d=\"M50 36Q50 34 48 34H27V31Q27 29 25 30.5L13 41Q12 42 13 43L25 53Q27 54.5 27 52V49H48Q50 49 50 47Z\" fill=\"url(#iv-inverse-amber)\" stroke=\"#995d1c\" stroke-width=\"2\" stroke-linejoin=\"round\"/>\n  <path d=\"M18 18H29M35 37H46\" fill=\"none\" stroke=\"#fff9e1\" stroke-width=\"1.5\" stroke-linecap=\"round\" opacity=\".8\"/>\n  <path d=\"M23 23H33M28 18V28\" stroke=\"#22527d\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n  <path d=\"M23 23H33M28 18V28\" stroke=\"#fffdf2\" stroke-width=\"2.8\" stroke-linecap=\"round\"/>\n  <path d=\"M31 42H41\" stroke=\"#754723\" stroke-width=\"5.2\" stroke-linecap=\"round\"/>\n  <path d=\"M31 42H41\" stroke=\"#fffdf2\" stroke-width=\"3.1\" stroke-linecap=\"round\"/></svg>"
  };
  function badge(stamp) {
    const LT = window.LittleTreasures;
    if (LT && LT.available && LT.available('victories/' + stamp)) {
      return LT.html('victories/' + stamp, 'stamp-icon');
    }
    return BADGE_FALLBACK[stamp] || BADGE_FALLBACK.outward;
  }

  function solve(problem) {
    const engine = problem.operation === 'addition' ? AdditionEngine : CancellationEngine;
    return Object.assign({sourceSide:'right', destSide:'left', small:problem.b},
      engine.solve(problem.a, problem.b));
  }

  function row(parent, add, state, result, pair) {
    const line = element(parent, 'iv-row');
    const terms = add ? [result, '=', state.right, '+', state.left]
      : [state.left, '−', state.right, '=', result];
    const roles = add ? ['fixed', '', 'right', '', 'left'] : ['left', '', 'right', '', 'fixed'];
    terms.forEach((value, i) => {
      // The arithmetic operator is painted by the ONE shared
      // derivation (CountingPresentation.paintOperationSign): the
      // glyph and the operation its colour is keyed to both come
      // from this row's own operation, exactly as on the header
      // equation; '=' stays neutral.
      const opCls = value === '=' ? 'iv-op-eq' : 'op-sign';
      const term = element(line, roles[i] ? 'iv-' + roles[i] : opCls, value);
      // Numeric terms wear their digits place-coloured, split by
      // the ONE shared helper the header equation uses
      // (CountingPresentation.digitSpans) — never a whole-number
      // role colour: hue means place value only (Matt, 2026-12-27).
      if (typeof value === 'number')
        term.innerHTML = CountingPresentation.digitSpans(value);
      if (!roles[i] && value !== '=')
        CountingPresentation.paintOperationSign(term, add ? 'addition' : 'subtraction');
      // The completion shift is a function of the term's own value:
      // every numeric term carries its value so that, only after both
      // solves, the compare reveal can shift identical values by
      // identical amounts. During counting no offset is applied —
      // every term sits on its fixed place (see inverse-quest.css).
      if (roles[i] && typeof value === 'number') term.style.setProperty('--val', value);
    });
    const index = pair.ones - state.right;
    line.querySelector('.iv-left').style.setProperty('--step',
      parent.dataset.stage === '1' ? index + 1 : pair.ones + 1 - index);
    line.querySelector('.iv-right').style.setProperty('--step', 5 + index);
    if (typeof result === 'number')
      line.querySelector('.iv-fixed').style.setProperty('--step',
        pair.total + 1 - result);
    if (!index) line.classList.add('iv-origin');
    centreSigns(line, pair);
    return line;
  }

  // Completion-shift offset (cqw) of a numeric term, by role and
  // value — must mirror the .iv-compare rules in inverse-quest.css:
  // blue/fixed anchor at 10, gold anchors at the pair's ones part
  // and steps the other way, both at the pair's step size.
  function valueOffset(role, value, pair) {
    return role === 'right' ? (pair.ones - value) * pair.step
      : (value - 10) * pair.step;
  }

  // Give each operator/equals sign the average of its two neighbours'
  // completion-shift offsets, so when the numbers shift at completion
  // the sign shifts with them and stays centred in the gap between
  // the two shifted boxes it stands between. A sign next to an
  // unsolved '?' term is skipped here; complete() re-runs this once
  // the fixed term is filled. During counting nothing here applies:
  // the offset is only consumed by the .iv-compare shift animation.
  function centreSigns(line, pair) {
    const els = [...line.children];
    for (const i of [1, 3]) {
      const a = els[i - 1], b = els[i + 1];
      if (!a || !b) continue;
      const ra = (a.className.match(/iv-(left|right|fixed)/) || [])[1];
      const rb = (b.className.match(/iv-(left|right|fixed)/) || [])[1];
      const va = +a.textContent, vb = +b.textContent;
      if (!ra || !rb || Number.isNaN(va) || Number.isNaN(vb)) continue;
      els[i].style.setProperty('--off',
        (valueOffset(ra, va, pair) + valueOffset(rb, vb, pair)) / 2 + 'cqw');
      const sa = parseFloat(a.style.getPropertyValue('--step'));
      const sb = parseFloat(b.style.getPropertyValue('--step'));
      if (!Number.isNaN(sa) && !Number.isNaN(sb))
        els[i].style.setProperty('--step', String((sa + sb) / 2));
    }
  }

  function history(add, pair) {
    const plan = CountingPlan.plan({operation: add ? 'addition' : 'subtraction',
      left: add ? 10 : pair.total, right: pair.ones, amount: pair.ones,
      destSide: 'left'});
    return [plan.beats[0].before, ...plan.beats.map(b => b.after)];
  }

  function mount(exercise, art, reduced, choices, hooks) {
    let add = exercise.operation === 'addition';
    let second = exercise.inverse === 2;
    const pair = pairShape(exercise.b);
    const board = document.querySelector('.quantities');
    board.classList.add('iv-board');
    const sign = () => CountingPresentation.operationGlyph(add ? 'addition' : 'subtraction');
    const header = document.querySelector('.eqbar .equation');
    const symbol = header.querySelector('.op-sign');
    const original = [symbol.textContent, header.getAttribute('aria-label'), choices.getAttribute('aria-label')];
    const originalOp = symbol.dataset.operation;
    const seam = board.querySelector('.quest-seam');
    const progress = element(board, 'iv-progress');
    // One strip medallion only: the inverse (+/−) stamp the pair is
    // working toward. The first operation's outward stamp is still
    // awarded by the controller's own celebration; it no longer
    // sits in this strip.
    const mark = element(progress, 'iv-medal');
    mark.innerHTML = badge('inverse');
    const grids = ['left','right'].map(side => document.getElementById(side + '-grid'));
    const gridLabels = grids.map(grid => grid.getAttribute('aria-label'));
    const lanes = grids.map((grid, i) => {
      const lane = element(grid.closest('.side'), 'iv-lane');
      lane.dataset.stage = String(i + 1);
      /* Each lane carries the operation it lists, so the sheet
       * can key the lane's listing direction to that operation
       * (Matt, 2026-12-27: direction follows the operation, not
       * the stage — addition lists bottom-to-top as it sings
       * "now we go up", subtraction lists top-to-bottom as it
       * sings "now we go down", and in both lanes the larger
       * values sit higher). Lane 1 lists the first stage's
       * operation (on a second-stage mount, the stage that
       * already played); lane 2 lists the other one — on an
       * in-place advance() the second stage's operation is
       * exactly that other one, so the stamps never change. */
      const laneAdd = i ? (second ? add : !add) : (second ? !add : add);
      lane.dataset.op = laneAdd ? 'addition' : 'cancellation';
      lane.setAttribute('aria-live','polite');
      if (i) grid.closest('.side').prepend(lane);
      return lane;
    });
    const slots = [], routes = [], arrivals = new Map();
    /* The hosting controller's full-song surfaces for the
     * completed pair's speak button (play / playing, keyed by
     * the lead operation): the button sings the inverse song
     * through the shared transport; without them it replays
     * the compare animation only, as it always did. */
    const songHooks = hooks && hooks.song ? hooks.song : null;
    /* The hosting controller's beat for the in-place
     * advance: fired when the second stage actually starts,
     * after its restore lands (see advance). The controller
     * holds its 'restoring' phase — input inert — from the
     * Next tap until this fires. The mount's own start
     * never fires it. */
    const stageStartHook = hooks && hooks.onStageStart ? hooks.onStageStart : null;
    let done = false, restoring = false, current, replay;
    /* ===== The LIVE arrows: the replay's hop and direct
     * arrows, drawn DURING the exercise (Matt, 2026-12-31,
     * from his Drop 4 play of this pair) =====
     * The stage already sings its teaching during play —
     * the direction phrase ("Now we go up / down") sounds
     * before every counted beat and the label ("Addition
     * goes up") at the stage's end — but until now the
     * arrows those phrases name were drawn only by the
     * completed board's Speak replay, so the moment they
     * illustrate passed unpointed. The live arrows close
     * that: beat() draws the beat's hop in the live lane as
     * its car travels and its counting word sounds, and
     * move() draws the stage's direct arrow as its label
     * is about to sing. They are the replay's own arrows —
     * the one draw path (drawArrow), the one geometry
     * (arrowPoint / arrowPeakLimits / ARROW_DIR), the one
     * ink (arrow-render.js's INK, carried as --arrow-ink
     * in inverse-quest.css) — never a per-moment fork.
     * They follow the VISIBLE action, never the audio:
     * a muted or silent move draws them on the same beats
     * (the phrase moment releases at once when it cannot
     * sound, and the beat — and its arrow — proceed), and
     * under reduced motion they appear whole, like the
     * replay's reduced form. A resumed stage redraws its
     * played beats whole (beatRest), and a board restored
     * at its second stage redraws the first stage's whole
     * picture (ensureFirstLanePicture), so a return never
     * loses the chain. The Speak replay keeps its own
     * discipline over them: its start clears every overlay
     * and redraws from scratch in sync with the song, so
     * a live arrow is never left over stale into a replay.
     * livePos is the dot's standing value per operation,
     * seeded by start() at each stage's start corner. */
    let liveArrows = { timers: [], handles: [], dead: false };
    const livePos = { addition: null, cancellation: null };
    function liveLane(op) {
      return board.querySelector('.iv-lane[data-op="' + op + '"]');
    }
    function drawLiveHop(op, fromValue, toValue, instant) {
      const laneEl = liveLane(op);
      if (!laneEl) return;
      const from = arrowPoint(laneEl, fromValue);
      const to = arrowPoint(laneEl, toValue);
      if (!from || !to) return;
      const limits = arrowPeakLimits(laneEl);
      drawArrow(liveArrows, laneEl, from, to, {
        hero: false, bow: 7, dir: ARROW_DIR[op],
        peakMax: limits.peakMax, peakMin: limits.peakMin,
        duration: instant ? 0 : ARROW_HOP_MS
      });
    }
    function drawLiveDirect(op, instant) {
      const laneEl = liveLane(op);
      if (!laneEl) return;
      laneEl.querySelectorAll('.iv-arrow-hop').forEach(
        p => p.classList.add('iv-arrow-soft'));
      const from = arrowPoint(laneEl, arrowStartOf(op));
      const to = arrowPoint(laneEl, arrowEndOf(op));
      if (!from || !to) return;
      const limits = arrowPeakLimits(laneEl);
      drawArrow(liveArrows, laneEl, from, to, {
        hero: true, bow: 34, dir: ARROW_DIR[op],
        peakMax: limits.peakMax, peakMin: limits.peakMin,
        duration: instant ? 0 : 1500
      });
    }
    /* One stage's whole live picture, drawn whole: its
     * hop chain in landing order, softened behind its
     * direct arrow — the replay's end picture for that
     * lane, in the live ink. */
    function drawLivePicture(op) {
      let pos = arrowStartOf(op);
      for (const value of songLandings(op)) {
        if (value !== pos) drawLiveHop(op, pos, value, true);
        pos = value;
      }
      drawLiveDirect(op, true);
    }
    /* A board that arrives already at its second stage
     * (a reload mid-pair) rebuilds the first stage's rows
     * in mount, but its arrows were never drawn in this
     * page: redraw that stage's picture whole at the
     * first live moment that notices it missing. A board
     * that played its first stage here already wears the
     * overlay, so this is a no-op there. */
    function ensureFirstLanePicture() {
      if (!second) return;
      const firstOp = add ? 'cancellation' : 'addition';
      const laneEl = liveLane(firstOp);
      if (!laneEl || laneEl.querySelector('svg.iv-arrows')) return;
      if (!laneEl.querySelector('.iv-row')) return;
      drawLivePicture(firstOp);
    }
    /* Teardown of the live arrows' own state: in-flight
     * draws stop (their frames read this state's dead
     * flag, the same guard the replay's state carries)
     * and the reveal's pending settle redraw is cancelled.
     * The overlays themselves are lane children and go
     * with the lanes in remove(). */
    function dropLiveArrows() {
      liveArrows.dead = true;
      liveArrows.timers.forEach(clearTimeout);
      liveArrows = { timers: [], handles: [], dead: false };
    }
    let layoutFrame = 0;
    let revealed = false, flown = false;
    let flights = [];
    function paint(node, side) {
      node.dataset.paint = side;
      CountingPresentation.paintObject(node, art[side + 'Sym'], art.emoji);
    }
    // Keep the controller's actual garage objects. Reserve the
    // pair's ones places even when empty so the second half
    // retraces them.
    grids.forEach((grid, sideIndex) => {
      const side = sideIndex ? 'right' : 'left';
      const objects = Array.from(grid.querySelectorAll('.obj'));
      for (let i = 0; i < (sideIndex ? pair.ones : pair.total); i++) {
        const node = objects[i] || element(grid, 'obj');
        node.classList.add('iv-car');
        node.dataset.slot = side + i;
        if (!objects[i]) paint(node, side);
        node.dataset.paint = side;
        slots.push(node);
      }
    });
    function car(parent, side, i, y) {
      const node = element(routes[i].path, 'iv-car iv-travel');
      node.style.top = y + '%';
      paint(node, side);
      return node;
    }
    function layout() {
      grids.forEach((grid, index) => {
        const geometry = QuestGeometry.create(grid.clientWidth, document.body.dataset.theme);
        const bands = index ? ['one'] : ['ten','one'];
        const height = geometry.rows(0, bands.length).height + 'px';
        if (grid.style.height !== height) grid.style.height = height;
        if (grid.parentElement.style.height !== height)
          grid.parentElement.style.height = height;
        CountingPresentation.paintGarageDecorations(grid, document.body.dataset.theme,
          bands.map((kind, i) => ({kind, box:geometry.rows(i, 1)})), []);
        slots.slice(index ? pair.total : 0,
          index ? pair.total + pair.ones : pair.total).forEach((node, i) => {
          const r = geometry.slot(i % 10, Math.floor(i / 10));
          node.style.width = r.width + 'px';
          node.style.height = r.height + 'px';
          node.style.transform = 'translate(' + r.left + 'px,' + r.top + 'px)';
        });
      });
      refreshArrowOverlays();
      const base = board.getBoundingClientRect();
      progress.style.top = seam.getBoundingClientRect().top - base.top + seam.offsetHeight / 2 + 'px';
      for (const {path, blue, gold} of routes) {
        const a = blue.getBoundingClientRect(), b = gold.getBoundingClientRect();
        path.style.left = a.left - base.left + a.width / 2 + 'px';
        path.style.top = a.top - base.top + a.height / 2 + 'px';
        path.style.height = b.top - a.top + 'px';
        path.style.setProperty('--unit', a.width + 'px');
      }
      if (window.RoadTransit) RoadTransit.sceneFor(board).sync();
    }
    for (let i = 0; i < pair.ones; i++) {
      const path = element(board, 'iv-path');
      const upper = element(path, 'iv-upper');
      const lower = element(path, 'iv-lower');
      const cross = element(path, 'iv-cross');
      paint(element(cross, 'iv-shadow'), 'left');
      paint(element(cross, 'iv-shadow'), 'right');
      const mark = element(cross, 'iv-mark');
      const LT = window.LittleTreasures;
      if (LT && LT.available && LT.available('controls/cross')) {
        mark.innerHTML = LT.html('controls/cross', 'iv-cross-icon');
      } else {
        mark.textContent = '×';
      }
      const blue = slots[10 + i], gold = slots[pair.total + i];
      routes.push({path, blue, gold, upper, lower, cross});
      if (add) blue.classList.add('iv-empty');
      if (second) {
        upper.classList.add('iv-old');
        if (add) cross.classList.add('iv-half');
      }
    }
    // Reconstruction is only for a persisted second stage after a reload.
    if (second) {
      const previous = history(!add, pair);
      previous.forEach(state => row(lanes[0], !add, state,
        previous[pair.ones].left, pair));
    }
    function append(state) {
      if (current) current.classList.remove('iv-live');
      current = row(lanes[Number(second)], add, state, '?', pair);
      current.classList.add('iv-live');
      const next = add ? pair.ones - state.right : state.right - 1;
      routes.forEach(({upper, lower}, i) => {
        for (const part of [upper, lower]) {
          part.classList.toggle('iv-next', i === next);
          part.classList.toggle('iv-up', add || part === lower);
        }
      });
    }
    function start() {
      /* The live arrows' dot stands at this stage's start
       * corner (the exercise's own starting value). */
      livePos[add ? 'addition' : 'cancellation'] = exercise.a;
      document.body.classList.add('iv-playing');
      document.body.classList.toggle('iv-locked', !second || preview);
      board.dataset.inverseStage = second ? '2' : '1';
      board.dataset.inverseOp = exercise.operation;
      /* The pair's shape for the stylesheet: one lane row per
       * state (ones + 1), the gold completion-shift anchor at the
       * ones part, and the pair's shift step (see pairShape). */
      board.style.setProperty('--iv-rows', String(pair.ones + 1));
      board.style.setProperty('--iv-gold-anchor', String(pair.ones));
      board.style.setProperty('--iv-step', String(pair.step));
      header.setAttribute('aria-label', add ? 'Addition problem' : 'Subtraction problem');
      /* The header sign is painted by the ONE shared derivation,
       * from THIS stage's operation — on an in-place second stage
       * the hosting page is the first stage's, so a page-derived
       * colour would be the wrong operation's (Matt, 2026-12-26). */
      CountingPresentation.paintOperationSign(symbol, add ? 'addition' : 'subtraction');
      grids[0].setAttribute('aria-label', add ? 'First addend' : 'Minuend');
      grids[1].setAttribute('aria-label', add ? 'Second addend' : 'Subtrahend');
      choices.setAttribute('aria-label', add ? 'Choose how much to move' : 'Choose how much to cancel');
      append({left:exercise.a, right:exercise.b});
      layout();
    }
    start();
    /* Resize-driven layout is coalesced to one animation frame —
     * the pattern every other ResizeObserver in the game already
     * follows (quantity-annotations, quest-celebration,
     * power-of-ten, brand-footer). The watcher itself writes
     * nothing: layout() rewrites the garages' heights inside the
     * board the watcher observes, so answering a notification
     * synchronously resizes the observed board in the same frame,
     * which is exactly what browsers report as "ResizeObserver
     * loop completed with undelivered notifications" (device,
     * 2026-12-31, at the pair's stage change). On the next frame
     * layout runs once, its writes settle, and the follow-up
     * notification finds nothing changed. Direct layout() calls
     * (start, theme change, Speak seating) stay synchronous:
     * they are presentation updates, not resize answers. */
    function scheduleLayout() {
      if (layoutFrame) return;
      if (window.requestAnimationFrame) {
        layoutFrame = window.requestAnimationFrame(() => {
          layoutFrame = 0;
          layout();
        });
      } else {
        layout();
      }
    }
    const observer = window.ResizeObservers &&
      window.ResizeObservers.create('inverse-layout', scheduleLayout);
    if (observer) observer.observe(board);
    function tap(event) {
      if (!event.target.closest('[data-slot]:not(.iv-empty)') || done) return;
      const one = choices.querySelector('[data-choice-k="1"]');
      if (one) one.click();
    }
    board.addEventListener('click', tap);
    function travel(node, from, to, duration, change) {
      if (reduced() || !node.animate) {
        if (change) change();
        return Promise.resolve();
      }
      const animation = node.animate([{top: from + '%'}, {top: to + '%'}], {duration});
      if (change) {
        const swap = () => {
          if (!node.isConnected || animation.playState === 'idle') return;
          if (animation.currentTime >= duration / 2 || animation.playState === 'finished') change();
          else requestAnimationFrame(swap);
        };
        requestAnimationFrame(swap);
      }
      return animation.finished.catch(() => {});
    }
    /* Pairing cue (Matt, 2026-12-29): while a pair's cross shows,
     * its two cars wear the iv-paired halo (inverse-quest.css) so
     * which car cancels which reads at a glance. Toggled at exactly
     * the sites that show/hide the cross itself. */
    function pairRing(route, on) {
      route.blue.classList.toggle('iv-paired', on);
      route.gold.classList.toggle('iv-paired', on);
    }
    function retrace(part, duration, delay = 0) {
      part.classList.remove('iv-old');
      if (!reduced() && part.animate) {
        part.animate([{transform:'scaleY(1)', background:'currentColor', opacity:.4},
          {transform:'scaleY(0)', background:'currentColor', opacity:.4}],
          {duration, delay, fill:'backwards'});
      }
    }
    function beat(beat) {
      const i = add ? beat.after.left - 11 : beat.after.left - 10;
      const {blue, gold, upper, lower, cross} = routes[i];
      append(beat.after);
      /* The beat's hop arrow draws NOW, in the live lane,
       * as the car below travels and the counting word
       * sounds — the phrase that cued this beat ("Now we
       * go up / down") names exactly this hop. Reduced
       * motion draws it whole. */
      ensureFirstLanePicture();
      const liveOp = add ? 'addition' : 'cancellation';
      if (livePos[liveOp] != null && livePos[liveOp] !== beat.after.left)
        drawLiveHop(liveOp, livePos[liveOp], beat.after.left, reduced());
      livePos[liveOp] = beat.after.left;
      const moving = car(board, 'right', i, 100);
      gold.classList.add('iv-empty');
      lower.classList.add('iv-old');
      if (second) {
        upper.style.transformOrigin = add ? 'top' : 'bottom';
        retrace(upper, 145, add ? 145 : 0);
      }
      if (add) {
        arrivals.set(blue, moving);
        return travel(moving, 100, 0, 290, () => {
          paint(moving, 'left');
          cross.classList.remove('iv-half');
          pairRing({ blue, gold }, true);
        }).then(() => {
          arrivals.delete(blue);
          blue.classList.remove('iv-empty');
          // Mute, navigation or clip end may have cleared the emphasis.
          blue.classList.toggle('speaking', moving.classList.contains('speaking'));
          moving.remove();
          if (!second) upper.classList.add('iv-old');
        });
      } else {
        const partner = car(board, 'left', i, 0);
        blue.classList.add('iv-empty');
        return Promise.all([travel(moving, 100, 53, 180), travel(partner, 0, 47, 180)])
          .then(() => {
            partner.remove();
            moving.remove();
            cross.classList.add('iv-pair');
            pairRing({ blue, gold }, true);
            upper.classList.add('iv-old');
          });
      }
    }
    // Rebuild the lanes for moves already played when a stage is
    // resumed after a return (the controller replayed the moves
    // over its solution and the grids already show the restored
    // quantities). Each played beat is applied at the resting end
    // state the live beat leaves behind — row appended, gold slot
    // spent, route marked — with no travel, speech or flight, so
    // the pair returns exactly as it was left.
    function beatRest(beat) {
      const i = add ? beat.after.left - 11 : beat.after.left - 10;
      const {blue, gold, upper, lower, cross} = routes[i];
      append(beat.after);
      /* A restored beat's hop stands whole, exactly as
       * the live beat left it — the chain a return finds
       * is the chain that was drawn. */
      ensureFirstLanePicture();
      const liveOp = add ? 'addition' : 'cancellation';
      if (livePos[liveOp] != null && livePos[liveOp] !== beat.after.left)
        drawLiveHop(liveOp, livePos[liveOp], beat.after.left, true);
      livePos[liveOp] = beat.after.left;
      gold.classList.add('iv-empty');
      lower.classList.add('iv-old');
      if (add) {
        blue.classList.remove('iv-empty');
        cross.classList.remove('iv-half');
        pairRing({ blue, gold }, true);
        if (!second) upper.classList.add('iv-old');
        else upper.classList.remove('iv-old');
      } else {
        blue.classList.add('iv-empty');
        cross.classList.add('iv-pair');
        pairRing({ blue, gold }, true);
        upper.classList.add('iv-old');
      }
    }
    function restoreProgress(moves) {
      let state = {left: exercise.a, right: exercise.b};
      for (const amount of moves) {
        const plan = CountingPlan.plan({operation: add ? 'addition' : 'subtraction',
          left: state.left, right: state.right, amount, destSide: 'left'});
        if (!plan.beats.length) return;
        for (const b of plan.beats) beatRest(b);
        state = plan.beats[plan.beats.length - 1].after;
      }
    }
    /* Retrace the stage that PLAYED: the cars return in
     * that stage's own order, so the direction arrives as
     * a parameter captured by advance() before the swap —
     * never the module flag, which advance has already
     * flipped to the second stage's operation by the time
     * this runs. */
    async function restore(fromAdd) {
      if (restoring) return;
      restoring = true;
      board.classList.add('iv-setup');
      const order = Array.from({ length: pair.ones },
        (_, i) => fromAdd ? pair.ones - 1 - i : i);
      for (const i of order) {
        const {gold, lower, cross} = routes[i];
        cross.classList.replace('iv-pair', 'iv-half');
        pairRing(routes[i], false);
        const returning = car(board, 'right', i, 100);
        returning.classList.add('iv-return');
        retrace(lower, 300);
        await travel(returning, 50, 100, 300);
        returning.remove();
        gold.classList.replace('iv-empty', 'iv-return');
      }
    }
    function advance(next) {
      /* The second stage's spec is already committed: the
       * hosting controller dealt it at the Next tap, through
       * the Stage (Matt's transition ruling, 2026-12-30 — the
       * incoming exercise is the Stage's current from the tap
       * onward). The restore is therefore this committed
       * exercise's opening presentation, not a wait before
       * the deal: capture the FIRST stage's direction before
       * the swap (restore retraces the stage that played, in
       * its own order), swap the pair's exercise, and start
       * the second stage only when the restore lands — the
       * board keeps its iv-setup treatment for the
       * animation's duration, and the controller's
       * 'restoring' phase (released through the mount's
       * onStageStart hook below) keeps input inert
       * meanwhile. */
      const stage1Add = add;
      exercise = next;
      add = next.operation === 'addition';
      second = true;
      done = false;
      revealed = false;
      flown = false;
      const startStage = () => {
        for (const {gold} of routes) gold.classList.remove('iv-return');
        board.classList.remove('iv-setup');
        start();
        if (stageStartHook) stageStartHook();
      };
      restore(stage1Add).then(startStage, startStage);
    }
    /* The completion reveal: the fixed terms fill in, the signs
     * take their centred offsets and, at pair completion, the
     * board enters .iv-compare — the mirror equations' colouring
     * and shifting sequence — and the dance watch arms. It runs
     * at the EARLIEST opportunity: move() calls it the moment
     * the pair's last beat lands, not after the win sequence.
     * It used to run only from complete() below, which the
     * controllers reach through setPhase('complete') AFTER
     * celebrate() resolves — so the equations sat plain through
     * the answer flight and the whole victory narration, and
     * the dance watch armed later still (Matt, 2026-12-25:
     * kids are in a hurry to move on — colour and shift as
     * quickly as possible, and dance on the jingle's first
     * beat). The celebration itself is untouched and runs
     * concurrently; the numbers simply never wait for it.
     * complete() remains the phase entry for the paths that
     * never pass through a live final move (display replays,
     * resumes): it re-runs this reveal — a no-op when the move
     * already revealed — and adds the one piece that must wait
     * for the celebration, the medallion fly-off, whose target
     * is the celebration's own stamp/banner. */
    function reveal() {
      if (revealed) return;
      revealed = true;
      done = true;
      const lane = lanes[Number(second)];
      const answer = current.querySelector('.iv-left').textContent;
      lane.querySelectorAll('.iv-fixed').forEach(term => {
        term.innerHTML = CountingPresentation.digitSpans(+answer);
        term.style.setProperty('--val', answer);
        term.style.setProperty('--step', pair.total + 1 - +answer);
      });
      // The fixed terms are known now, so the equals signs beside
      // them can take their centred completion-shift offsets too.
      lane.querySelectorAll('.iv-row').forEach(line => centreSigns(line, pair));
      if (!second) return;
      mark.classList.add('earned');
      current.classList.remove('iv-live');
      board.classList.add('iv-compare');
      /* Colour first (Matt, 2026-12-27): the colouring above
       * lands staggered over the next few seconds (see
       * colouringMs), and no dance may start until it has
       * fully landed — the dance starts below and the speak
       * replay's dance both gate on this stamp. The colouring
       * itself is never removed while this board is on screen:
       * stopDance clears motion only, and the replay dances on
       * the board exactly as coloured here. */
      colourSettledAt = Date.now() + colouringMs();
      startDance();
      /* The live arrows were drawn at the rows' counting
       * places; the compare shift above moves every pill
       * by its value offset as the colouring lands, so the
       * live picture's points go stale under it. Clear it
       * as the shift begins — the colouring is the show
       * for its own seconds, as it has always been — and
       * when the colouring has fully landed
       * (colourSettledAt, the same stamp both dances gate
       * on) redraw the whole live picture whole at the
       * shifted places: both lanes, each hop chain
       * softened behind its direct, the replay's end
       * picture standing exact on the coloured board for
       * the rest of the celebration. A replay dance that
       * has already taken the arrows over (arrowDance
       * live) owns them instead: it cleared these overlays
       * at its start and redraws on the song's own
       * schedule, so this redraw stands down. */
      board.querySelectorAll('svg.iv-arrows').forEach(svg => svg.remove());
      liveArrows.timers.push(setTimeout(() => {
        if (arrowDance) return;
        board.querySelectorAll('svg.iv-arrows').forEach(svg => svg.remove());
        drawLivePicture('addition');
        drawLivePicture('cancellation');
      }, Math.max(0, colourSettledAt - Date.now())));
    }
    function complete() {
      reveal();
      if (!second || flown) return;
      flown = true;
      flyOff();
    }

    // Completion group dance: when the pair completes and the
    // groups form, the matched number groups bob gently together
    // on the celebration song's beat grid (Look Again: ~103 BPM,
    // one beat every 0.585s; the dance period is two beats). Each
    // (lane, role) column is one group and moves as a rigid unit —
    // every span in the group carries the same phase class, and
    // the motion is the independent `translate` property only, so
    // it composes with the completion shift and can never disturb
    // the fixed places. Matching groups move together; inverse
    // counterparts move in opposite phase: the blue groups cross
    // (total->10 against 10->total) and the gold groups mirror
    // (ones->0 at both ends), so lane 2 takes the opposite phase for both,
    // while the two result groups — each is the other operation's
    // starting number — move together.
    //
    // Anchoring: the celebration controller marks its stage with
    // .qc-look-again while — and only while — the song is
    // actually sounding, starting at the moment playback begins.
    // When that hook is in the page, the dance starts when the
    // mark appears and stops the moment it goes (song end, mute,
    // superseding presentation): sound off or blocked means the
    // mark never appears and there is no dance. Finishes with no
    // celebration stage at all fall back to starting at the
    // completion reveal on the same grid, still gated on the
    // sound setting. Reduced motion never dances; any button tap
    // stops the dance at once.
    //
    // The one deviation from the ordinary celebration (Matt,
    // 2026-12-25): while the numbers dance, the view travels to
    // them. The celebration itself is untouched — it stages,
    // frames and finishes exactly as for any other win — but at
    // the dance's start the page scrolls the two equation lanes
    // (the mirror-image fact family the completion shift has
    // just formed) into the centre of the viewport, so the
    // dancing numbers are the visual star of the song; when the
    // dance ends the page scrolls back to the position the
    // celebration's own framing chose, captured live at the
    // dance's start. A deliberate scroll during the dance is
    // never fought: it cancels the trip back. Teardown
    // (remove()) never scrolls — the next screen frames itself.
    // The mirror emphasis itself is the existing presentation —
    // the completion shift (identical values shift identically,
    // gold mirrors, blue crosses) plus this dance's opposite
    // phases — framed centre-view, not a second presentation.
    let danceTimer = 0, danceStopper = null, danceWatch = 0, dancePoll = 0;
    let danceHome = null, danceBeganAt = 0, danceObserver = null;
    /* Colour-gate and arrow-dance state (Matt, 2026-12-27):
     * colourSettledAt is stamped by reveal() from the board's
     * own step data; danceStartTimer holds a replay dance whose
     * song has started but whose colour has not settled yet;
     * arrowDance (declared with the arrow engine below) holds
     * the replay's sequencer state. */
    let colourSettledAt = 0, danceStartTimer = 0;
    /* Speak restart + presence-gate state (Matt, 2026-12-27):
     * replayRestartTimer holds the one pending graceful
     * restart while a re-press fades the sounding replay out
     * (a press during the fade is absorbed by it — exactly one
     * restart); replayGate watches the page's view state so
     * the speak button leaves with the completed board it
     * belongs to (see syncReplayGate). */
    let replayRestartTimer = 0, replayGate = null;
    /* The compare colouring's duration, derived from the
     * board's own step data — inverse-quest.css staggers every
     * term's colouring animations (iv-match / iv-shift) by
     * --step * .34s and the longest of them runs .5s, so the
     * last term is fully coloured at max(--step) * 340 + 500
     * ms after .iv-compare lands. Both dance starts gate on
     * this one derivation: no dance is ever trusted to have
     * outlasted the colouring by timing luck. */
    const COLOUR_STEP_MS = 340, COLOUR_RUN_MS = 500;
    function colouringMs() {
      let max = 0;
      board.querySelectorAll('.iv-row > span').forEach(term => {
        const step = parseFloat(term.style.getPropertyValue('--step'));
        if (!Number.isNaN(step) && step > max) max = step;
      });
      return max * COLOUR_STEP_MS + COLOUR_RUN_MS;
    }
    function colourReady() {
      return board.classList.contains('iv-compare') &&
        Date.now() >= colourSettledAt;
    }
    /* The celebration dance is parameterized by its song's
     * own measured beat (Matt, 2026-12-26: the grid numbers
     * dance on the beat of the song that is playing). Look
     * Again: beat measured from its recording at 0.585s (the
     * shipped grid; the measured cluster spans 0.55–0.59s),
     * danced at two beats per bob for six cycles, ~ the clip's
     * 7.55s. The period and cycle count ride the board as CSS
     * variables. (The speak replay's dance is the arrow
     * sequencer further down, timed by the inverse song's own
     * line table, not by this beat.) */
    const LOOK_AGAIN_DANCE_PERIOD_MS = 1170, LOOK_AGAIN_DANCE_CYCLES = 6;
    function scrollWindowTo(dest) {
      try {
        window.scrollTo({ top: dest,
          behavior: reduced() ? 'auto' : 'smooth' });
      } catch (_) { window.scrollTo(0, dest); }
    }
    function scrollToNumbers() {
      const rects = lanes.map(lane => lane.getBoundingClientRect())
        .filter(r => r.height);
      const vh = window.innerHeight || 0;
      if (!rects.length || !vh) return;
      const top = Math.min(...rects.map(r => r.top));
      const bottom = Math.max(...rects.map(r => r.bottom));
      const height = bottom - top;
      const dest = height >= vh
        ? top + (window.scrollY || 0) - 8
        : top + (window.scrollY || 0) - (vh - height) / 2;
      scrollWindowTo(Math.max(0, Math.round(dest)));
    }
    /* The speak press's framing (Matt, 2026-12-27): scroll
     * just enough to frame the whole board — both boxes — so
     * the full arrow dance is visible while the song plays,
     * and not at all when the board is already fully framed.
     * Minimal by design, where the celebration dance's trip
     * above centres on the numbers: reveal whichever edge is
     * cut (the top, on a board taller than the view), no
     * further. scrollWindowTo picks the motion — smooth, or
     * instant under reduced motion. */
    function frameBoard() {
      const rect = board.getBoundingClientRect();
      const vh = window.innerHeight || 0;
      if (!rect.height || !vh) return;
      if (rect.top >= 0 && rect.bottom <= vh) return;
      const y = window.scrollY || 0;
      const dest = rect.height >= vh || rect.top < 0
        ? y + rect.top - 8
        : y + rect.bottom - vh + 8;
      scrollWindowTo(Math.max(0, Math.round(dest)));
    }
    function startDance() {
      if (reduced()) return;
      let waited = 0, stageSeen = false;
      /* Colour first (Matt, 2026-12-27): while the compare
       * colouring is still landing, the watch keeps waiting —
       * on the same overall bound — instead of starting a
       * dance on uncoloured numbers. True when the caller must
       * not start the dance on this tick. */
      const colourWait = () => {
        if (colourReady()) return false;
        if (waited <= 20000) danceWatch = setTimeout(tick, 150);
        return true;
      };
      const tick = () => {
        danceWatch = 0;
        if (!board.isConnected) return;
        /* Pattern-completion precedence (Matt, 2026-12-25
         * 17:49): if this win's landing completed the icon
         * pattern, the pattern celebration owns the
         * celebration slot — the completed pattern dances in
         * the display instead of the vehicle scene — and this
         * deviation stands down entirely: no number dance, no
         * scroll trip. The pattern stage carries .qc-stage
         * and gains .qc-look-again when its song plays, so
         * this check precedes both probes below. The
         * deviation applies to inverse's normal celebration
         * only, when no pattern completes. */
        if (document.querySelector('.qc-stage[data-pattern-play]')) return;
        if (document.querySelector('.qc-look-again')) {
          if (colourWait()) { waited += 150; return; }
          beginDance(true); return;
        }
        if (document.querySelector('.qc-stage')) stageSeen = true;
        waited += 150;
        if (stageSeen) {
          // The celebration exists but the song never started
          // (off, blocked, or the reveal was dismissed first).
          if (waited > 20000) return;
        } else if (waited >= 3000) {
          // This page's own sound toggle key (the quest pages
          // store it per operation page, not under cp-sound).
          let soundOff = false;
          try {
            soundOff = localStorage.getItem(
              op[1] === 'addition' ? 'cq-sound' : 'aq-sound') === 'off';
          } catch (_) {}
          if (!soundOff) {
            if (colourWait()) return;
            beginDance(false);
          }
          return;
        }
        if (waited > 20000) return;
        danceWatch = setTimeout(tick, 150);
      };
      danceWatch = setTimeout(tick, 150);
      /* Beat alignment: the poll alone can notice the song mark
       * up to 150ms after playback begins — a quarter of the
       * 0.585s beat — so the dance's first bob would land off
       * the jingle's grid. A MutationObserver notices the mark
       * in the frame it appears and runs the watch tick at
       * once, so the numbers dance on beat from the song's
       * first moment. The tick still makes every decision
       * (song hook, fallbacks, stand-downs); the observer only
       * removes the polling latency, and it disconnects when
       * the dance begins or the watch is torn down. */
      if (window.MutationObserver && !danceObserver) {
        danceObserver = new MutationObserver(() => {
          if (!danceWatch) return;
          if (!document.querySelector('.qc-look-again')) return;
          clearTimeout(danceWatch);
          tick();
        });
        danceObserver.observe(document.documentElement,
          {childList: true, subtree: true, attributes: true,
            attributeFilter: ['class']});
      }
    }
    /* The celebration dance's body: the phase assignment
     * (matching groups together, inverse counterparts
     * opposite) and the tap-to-stop discipline. Only the beat
     * (the board's CSS variables) and the lifetime are set per
     * begin* below. The speak replay's dance is the separate
     * lyric-timed choreography further down — it shares this
     * stopper, the scroll trip and the stop path, not the
     * phases. */
    function applyDancePhases() {
      const phases = laneEl => ({
        left: laneEl.dataset.stage === '1' ? 'a' : 'b',
        right: laneEl.dataset.stage === '1' ? 'b' : 'a',
        fixed: 'a'
      });
      board.querySelectorAll('.iv-lane').forEach(laneEl => {
        const phase = phases(laneEl);
        ['left', 'right', 'fixed'].forEach(role =>
          laneEl.querySelectorAll('.iv-' + role).forEach(term =>
            term.classList.add('iv-dance-' + phase[role])));
      });
    }
    function armDanceStopper() {
      danceStopper = event => {
        /* The sound toggle is exempt: its hurry/retry tap is how
         * a parent REVIVES the audio this dance rides on, so it
         * must never kill the dance it is trying to save. The
         * speak button is exempt for the mirror reason: its
         * press handler owns the dance's fate (a re-press is a
         * graceful fade-and-restart, sequenced by pressReplay
         * itself) — a freeze here first would fight the
         * restart and scroll the view home under it. Every
         * other button tap still stops the dance at once. */
        if (event.target.closest && event.target.closest('#sound-toggle')) return;
        if (event.target.closest && event.target.closest('.iv-replay')) return;
        if (event.target.closest && event.target.closest('button')) stopDance(true);
      };
      document.addEventListener('click', danceStopper, true);
    }
    function beginDance(hooked) {
      if (danceObserver) { danceObserver.disconnect(); danceObserver = null; }
      /* Capture where the celebration's framing left the view
       * before travelling to the numbers, so the dance's end can
       * return to exactly that place. */
      danceHome = window.scrollY || 0;
      danceBeganAt = Date.now();
      scrollToNumbers();
      board.style.setProperty('--iv-dance-period', LOOK_AGAIN_DANCE_PERIOD_MS + 'ms');
      board.style.setProperty('--iv-dance-cycles', String(LOOK_AGAIN_DANCE_CYCLES));
      applyDancePhases();
      board.classList.add('iv-dancing');
      armDanceStopper();
      danceTimer = setTimeout(() => stopDance(true), 7550 + 1000);
      if (hooked) {
        const poll = () => {
          dancePoll = 0;
          if (!document.querySelector('.qc-look-again')) { stopDance(true); return; }
          dancePoll = setTimeout(poll, 150);
        };
        dancePoll = setTimeout(poll, 150);
      }
    }
    /* ===== The end replay dance: the travelling dot and its
     * arrows (Matt, 2026-12-27 rethink) =====
     * PR #167's movement choreography failed Matt's device
     * verdict: the numbers' tiny jumps were imperceptible and
     * felt unstable, and its animation shorthand stripped the
     * colouring (root cause proven; the colouring's resting
     * state is plain declarations now, so no dance can strip
     * it). The rethink changes the medium: THE BOARD NEVER
     * MOVES and nothing dims. A glowing dot travels in a
     * per-lane overlay and DRAWS arrows as the song sings:
     *
     * PHRASE HOPS. Each "Now we go up" singing draws one little
     * hop-arrow beside the sequence column, from the value the
     * dot stands on to the next landing (10+3: 10->11, 11->12,
     * 12->13); each "Now we go down" mirrors it in the
     * subtraction lane (13->12, 12->11, 11->10). The hops chain
     * into one greater stepped arrow. The glow unit is the
     * landed value's REGION (Matt, 2026-12-27): the whole
     * colour group the landed term belongs to — for a landing,
     * the sequence column — lights together across BOTH
     * boxes, never just the single number. Phrases beyond the
     * landings (ones part 1 or 2) hold on the answer and draw
     * nothing new — the last phrase always lands the answer.
     * On the answer landing the region's light holds through
     * the label.
     *
     * LABELS. At "Addition goes up" / "Subtraction goes down"
     * a second arrow draws corner to corner in ONE sweep over
     * the label's whole span — two arrows from the same
     * corner, stepped by ones and direct by the whole jump —
     * while the stepped arrows soften behind it. At the song's
     * end both lanes' arrow pairs stand together briefly, then
     * the overlays fade together; the board rests fully
     * coloured, aligned and unmoved. A tap stops the dot where
     * it stands: the arrows drawn so far STAY, the glows
     * release. Under reduced motion the arrows appear fully
     * drawn and the dot never travels.
     *
     * PLACEMENT AND HEADS (v2, Matt's approved challenger,
     * 2026-12-27): the arrows sit OUTSIDE the sequence numbers
     * on both lanes — right of the addition lane's column,
     * left of the subtraction lane's (PR #171 put the top
     * lane's inside, between the signs and the numbers) — and
     * the direct arrow swoops wider, in its own band outside
     * the hops, so it never covers them. Every head is
     * hand-drawn: one continuous stroked path runs to the tip,
     * curves back a little for one side of the point, dips
     * across, and curves forward to the tip again — no filled
     * marker anywhere. The overlay's coordinates are the
     * lane's own LAYOUT box (offset geometry, refreshed on
     * resize), so scrolling can never misalign an arrow from
     * its numbers.
     *
     * ONE MECHANISM. A single sequencer walks the one line
     * table; a single draw path draws every arrow. The two
     * segments differ only in declared data — their lane, the
     * line table's operation column, and their start/end
     * corners (arrowStartOf / arrowEndOf) — never in copied
     * code. The overlay never touches a term: glow is a
     * box-shadow halo, arrows and dot are SVG in the lane, so
     * colour first / colour forever holds here by construction
     * too, and the dance still starts only once the colouring
     * has fully landed (colourReady, stamped by reveal). The
     * choreography is anchored to the song's actual start (the
     * enteredAt stamp from showReplay): lines already past
     * when a colour-gated start begins are counted, never
     * drawn late — skipped, not shifted.
     *
     * The line times (ms from the song's start) are measured
     * from the one recording, like the dance periods above.
     * Addition-led is the recording itself: its lines are the
     * INVERSE_SLICES starts in quest-audio.js — segment starts
     * 585 / 9375, second phrases 2800 / 11500 (so the phrase
     * spacing is 2215 / 2125 and the third phrases land at
     * 5015 / 13625), labels at 6810 / 15980. Subtraction-led
     * is the flipped render: each INVERSE_FLIPPED_SEGMENTS
     * slice lands at the cumulative duration minus the
     * INVERSE_FLIPPED_JOINS before it — the subtraction
     * segment's slice starts at 505 with its lines 475 / 2600
     * / 4725 / 7080 into it, and the addition segment's slice
     * starts at 10275 with its lines at its own offsets. A
     * suite re-derives both tables from quest-audio.js's
     * declared tables and pins them against drift. */
    const INVERSE_SONG_LINES = {
      addition: [
        ['addition', 'phrase', 585], ['addition', 'phrase', 2800],
        ['addition', 'phrase', 5015], ['addition', 'label', 6810],
        ['cancellation', 'phrase', 9375], ['cancellation', 'phrase', 11500],
        ['cancellation', 'phrase', 13625], ['cancellation', 'label', 15980]
      ],
      cancellation: [
        ['cancellation', 'phrase', 980], ['cancellation', 'phrase', 3105],
        ['cancellation', 'phrase', 5230], ['cancellation', 'label', 7585],
        ['addition', 'phrase', 10275], ['addition', 'phrase', 12490],
        ['addition', 'phrase', 14705], ['addition', 'label', 16500]
      ]
    };
    /* The values one segment's steps land on, in singing
     * order: up from the pair's start (always 10) to its
     * total, down from just under the total back home. */
    function songLandings(op) {
      const values = [];
      if (op === 'addition') {
        for (let v = 11; v <= pair.total; v++) values.push(v);
      } else {
        for (let v = pair.total - 1; v >= 10; v--) values.push(v);
      }
      return values;
    }
    /* Which landing a phrase carries: the phrases walk the
     * landings in order, stretched or held so the LAST phrase
     * always lands on the answer — with more phrases than
     * landings the extra phrases hold the answer landing (the
     * sequencer draws nothing for a hold); with more landings
     * than phrases the walk still ends on the answer. */
    function phraseLanding(landings, idx, count) {
      if (landings.length >= count) {
        return landings[Math.floor((idx + 1) * landings.length / count) - 1];
      }
      return idx < landings.length
        ? landings[idx] : landings[landings.length - 1];
    }
    /* The segments' declared corners: addition climbs from
     * the pair's start (always 10) to its total, subtraction
     * descends from the total back home. The dot's standing
     * value per segment starts at the start corner. */
    function arrowStartOf(op) { return op === 'addition' ? 10 : pair.total; }
    function arrowEndOf(op) { return op === 'addition' ? pair.total : 10; }
    /* The segments' declared bow directions: every arrow
     * bows OUTWARD, away from the digits — the addition
     * lane's sequence column is its rows' last place, so its
     * outside is +x; the subtraction lane's is its first
     * place, so its outside is -x. Declared per operation
     * like the corners; the draw path only reads it. */
    const ARROW_DIR = { addition: 1, cancellation: -1 };
    /* One replay's arrow state: the sequencer's timers and
     * in-flight draws, the phrase count per segment, the dot's
     * standing value per segment, and the held answer glow.
     * Null whenever no arrow dance is live or frozen. */
    let arrowDance = null;
    const ARROW_HOP_MS = 950;
    /* The lane's overlay: one SVG per lane, built on first
     * use, its viewBox the lane's own LAYOUT box
     * (offsetWidth/offsetHeight) — the same space the points
     * below are computed in, so the overlay's coordinate
     * system IS the lane's layout and scrolling, which never
     * changes an offset, can never misalign an arrow from its
     * numbers. layout() refreshes the viewBox on resize. */
    function arrowOverlay(laneEl) {
      let svg = laneEl.querySelector(':scope > svg.iv-arrows');
      if (svg) return svg;
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('iv-arrows');
      svg.setAttribute('viewBox', '0 0 ' + Math.max(1, laneEl.offsetWidth) +
        ' ' + Math.max(1, laneEl.offsetHeight));
      svg.setAttribute('aria-hidden', 'true');
      laneEl.appendChild(svg);
      return svg;
    }
    /* Resize: an existing overlay's viewBox follows its
     * lane's new layout box (called from layout(), the
     * board's one resize path). Points are computed per draw
     * from live offsets, so the next arrow is exact; a draw
     * in flight across a resize is a frame's cosmetic skew,
     * never a stuck state. */
    function refreshArrowOverlays() {
      board.querySelectorAll('svg.iv-arrows').forEach(svg => {
        const lane = svg.parentElement;
        svg.setAttribute('viewBox', '0 0 ' + Math.max(1, lane.offsetWidth) +
          ' ' + Math.max(1, lane.offsetHeight));
      });
    }
    /* The point an arrow touches for one value: the OUTER
     * EDGE centre of its sequence-column term (the lane's
     * .iv-left column, whose values run the segment's journey:
     * 10..total up, total..10 down) — the RIGHT edge in the
     * addition lane (its sequence column is the rows' last
     * place), the LEFT edge in the subtraction lane (its
     * first place) — in lane-local LAYOUT coordinates:
     * offsetLeft/offsetTop are measured against the lane (the
     * terms' offsetParent) and never change with scroll. The
     * completion shift is added from the term's computed
     * transform, so the point touches the pill where it is
     * seen. A 3px breathing gap off the pill's edge: the
     * arrow stops just short of the pill, so it can never
     * touch a digit, and the chain's hops share the same
     * offset track at every pill, so they still read as one
     * stepped arrow. */
    function arrowPoint(laneEl, value) {
      const term = [...laneEl.querySelectorAll('.iv-left')]
        .find(el => +el.style.getPropertyValue('--val') === value);
      if (!term) return null;
      let tx = 0, ty = 0;
      const tr = typeof getComputedStyle === 'function'
        ? getComputedStyle(term).transform : null;
      if (tr && tr !== 'none' && typeof DOMMatrixReadOnly === 'function') {
        const m = new DOMMatrixReadOnly(tr);
        tx = m.e; ty = m.f;
      }
      const right = laneEl.dataset.op === 'addition';
      const GAP = 3;
      return {
        x: term.offsetLeft + tx + (right ? term.offsetWidth + GAP : -GAP),
        y: term.offsetTop + ty + term.offsetHeight / 2,
        laneW: laneEl.offsetWidth, laneH: laneEl.offsetHeight
      };
    }
    /* The bow's outer bound for one lane, in lane-local
     * coordinates: the BOARD's edges, not the lane's — the
     * overlay paints visibly (overflow visible), and the
     * swoop may use the side card's open area, but never
     * crosses the board's edge. Rect differences are
     * scroll-independent, so the bounds are exact in the
     * overlay's layout space. */
    function arrowPeakLimits(laneEl) {
      const lr = laneEl.getBoundingClientRect();
      const br = board.getBoundingClientRect();
      return { peakMax: br.right - lr.left - 4,
        peakMin: br.left - lr.left + 4 };
    }
    /* THE one arrow-drawing path. Draws a quadratic arc from
     * `from` to `to` in the lane's overlay, bowed OUTWARD by
     * `bow` px in the segment's declared direction
     * (ARROW_DIR) — the bow is clamped by the arc's true peak
     * deviation (bow/2 from its chord) inside the lane's peak
     * limits (arrowPeakLimits), so the swoop stays on the
     * board at any width. The head is HAND-DRAWN, part of the
     * shaft's own stroke: the line runs TO the tip point,
     * curves back a little for one side of the point, dips
     * across, then curves forward to the tip again — the
     * barbs are quadratic curves pulled gently inward, so
     * the head reads as a hand-drawn dart, and the dash
     * draw-on traces shaft, side, across, tip in that order.
     * No filled marker anywhere. The glowing dot rides the
     * growing line. Duration 0 draws the arrow whole,
     * dotless — the reduced-motion form. */
    /* The hand-drawn head of every arrow is ArrowRender's
     * (arrow-render.js): the one shared construction, which
     * is THIS head, extracted unchanged — the inverse
     * diagram is its reference and its first consumer, and
     * the geometry suites pin its output byte for byte.
     * Kept under its name so the draw path below reads as
     * it always has; the fallback (a headless shaft) exists
     * only so a missing renderer can never break a lesson —
     * the pages load arrow-render.js ahead of this module. */
    function arrowHeadD(to, ctrl, hero) {
      return window.ArrowRender ? window.ArrowRender.headFragment(to, ctrl, hero)
        : { d: '', len: 0 };
    }
    function drawArrow(state, laneEl, from, to, opts) {
      const svg = arrowOverlay(laneEl);
      const NS = svg.namespaceURI;
      const dir = opts.dir || -1;
      const midX = (from.x + to.x) / 2;
      const hi = opts.peakMax != null ? opts.peakMax : (from.laneW || 0) - 4;
      const lo = opts.peakMin != null ? opts.peakMin : 6;
      const bowRoom = dir < 0 ? 2 * (midX - lo) : 2 * (hi - midX);
      const bow = Math.max(0, Math.min(opts.bow, bowRoom));
      const ctrl = { x: midX + dir * bow, y: (from.y + to.y) / 2 };
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', 'M ' + from.x + ' ' + from.y +
        ' Q ' + ctrl.x + ' ' + ctrl.y + ' ' + to.x + ' ' + to.y);
      path.classList.add(opts.hero ? 'iv-arrow-direct' : 'iv-arrow-hop');
      svg.appendChild(path);
      const head = arrowHeadD(to, ctrl, opts.hero);
      path.setAttribute('d', path.getAttribute('d') + head.d);
      const headLen = head.len;
      const handle = { dot: null, raf: 0 };
      state.handles.push(handle);
      const land = () => {
        if (opts.onDone) opts.onDone();
      };
      if (!opts.duration) { land(); return; }
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', '5');
      dot.classList.add('iv-dot');
      svg.appendChild(dot);
      handle.dot = dot;
      /* The dot rides the line's growing end: sample the arc
       * once into an arc-length table and walk it — no SVG
       * geometry APIs, so the draw path behaves identically in
       * every environment that can run the page. */
      const samples = [];
      let len = 0, prev = from;
      for (let i = 1; i <= 24; i++) {
        const t = i / 24, u = 1 - t;
        const p = { x: u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x,
          y: u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y };
        len += Math.hypot(p.x - prev.x, p.y - prev.y);
        samples.push({ p, at: len });
        prev = p;
      }
      const pointAt = dist => {
        for (const s of samples) {
          if (s.at >= dist) return s.p;
        }
        return to;
      };
      path.style.strokeDasharray = String(len + headLen);
      path.style.strokeDashoffset = String(len + headLen);
      const raf = typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame : cb => setTimeout(() => cb(performance.now()), 16);
      const t0 = performance.now();
      const frame = now => {
        /* The state's own dead flag, not the replay's
         * identity: the live arrows (above) drive this
         * same draw path with their own state, and each
         * state's draws stop when ITS owner stops it. */
        if (state.dead) return;
        const t = Math.min(1, (now - t0) / opts.duration);
        path.style.strokeDashoffset = String((len + headLen) * (1 - t));
        const p = pointAt((len + headLen) * t);
        dot.setAttribute('cx', String(p.x));
        dot.setAttribute('cy', String(p.y));
        if (t < 1) { handle.raf = raf(frame); return; }
        dot.remove();
        handle.dot = null;
        land();
      };
      handle.raf = raf(frame);
    }
    /* A landing's glow: the glow unit is the landed value's
     * REGION (Matt, 2026-12-27) — every term sharing the
     * landed term's colour group (its role class: the
     * sequence .iv-left, the ones .iv-right, the totals
     * .iv-fixed) lights together across BOTH boxes, the
     * regions dancing together as the colouring groups them;
     * never just the single number the dot touched. A
     * landing always touches the sequence column, so its
     * region is the sequence group in both lanes. The
     * answer's glow holds through the label; pass-through
     * glows release themselves. Reduced motion never glows. */
    function glowLanding(state, op, value, answer) {
      if (state.reduced) return;
      const laneEl = board.querySelector('.iv-lane[data-op="' + op + '"]');
      const landed = laneEl && [...laneEl.querySelectorAll('.iv-left')]
        .find(el => +el.style.getPropertyValue('--val') === value);
      if (!landed) return;
      const role = ['iv-left', 'iv-right', 'iv-fixed']
        .find(c => landed.classList.contains(c));
      if (!role) return;
      const terms = [...board.querySelectorAll('.iv-lane .' + role)];
      terms.forEach(term => term.classList.add('iv-glow'));
      if (answer) { state.heldGlow = terms; return; }
      state.timers.push(setTimeout(() =>
        terms.forEach(term => term.classList.remove('iv-glow')), 1150));
    }
    function releaseGlow() {
      board.querySelectorAll('.iv-glow').forEach(
        term => term.classList.remove('iv-glow'));
    }
    /* THE one sequencer: walk the line table from the song's
     * actual start; each line either draws its hop, holds on
     * the answer, or draws its segment's direct arrow. */
    function fireArrowLine(state, op, kind, lines, lineIdx, durationMs) {
      if (state !== arrowDance) return;
      const laneEl = board.querySelector('.iv-lane[data-op="' + op + '"]');
      if (!laneEl) return;
      const limits = arrowPeakLimits(laneEl);
      if (kind === 'label') {
        const next = lines[lineIdx + 1];
        const span = (next ? next[2] : (durationMs || 19765)) - lines[lineIdx][2];
        laneEl.querySelectorAll('.iv-arrow-hop').forEach(
          p => p.classList.add('iv-arrow-soft'));
        const from = arrowPoint(laneEl, arrowStartOf(op));
        const to = arrowPoint(laneEl, arrowEndOf(op));
        if (from && to) drawArrow(state, laneEl, from, to, {
          hero: true, bow: 34, dir: ARROW_DIR[op],
          peakMax: limits.peakMax, peakMin: limits.peakMin,
          duration: state.reduced ? 0 : Math.max(1100, Math.min(2500, span)),
          onDone: () => glowLanding(state, op, arrowEndOf(op), true)
        });
        return;
      }
      const idx = state.counts[op] || 0;
      state.counts[op] = idx + 1;
      if (idx === 0 && state.heldGlow) {
        releaseGlow();
        state.heldGlow = null;
      }
      const value = phraseLanding(songLandings(op), idx, 3);
      const answer = value === arrowEndOf(op);
      if (value === state.pos[op]) {
        /* Phrases beyond the landings hold on the answer: the
         * dot is already home — re-light it, draw nothing. */
        if (answer) glowLanding(state, op, value, true);
        return;
      }
      const from = arrowPoint(laneEl, state.pos[op]);
      const to = arrowPoint(laneEl, value);
      state.pos[op] = value;
      if (!from || !to) return;
      drawArrow(state, laneEl, from, to, {
        hero: false, bow: 7, dir: ARROW_DIR[op],
        peakMax: limits.peakMax, peakMin: limits.peakMin,
        duration: state.reduced ? 0 : ARROW_HOP_MS,
        onDone: () => glowLanding(state, op, value, answer)
      });
    }
    function startArrowDance(lead, startedAt, durationMs, reducedMotion) {
      const lines = INVERSE_SONG_LINES[lead] || INVERSE_SONG_LINES.addition;
      const state = arrowDance = {
        timers: [], handles: [], counts: {},
        pos: { addition: arrowStartOf('addition'),
          cancellation: arrowStartOf('cancellation') },
        heldGlow: null, done: false, dead: false, reduced: reducedMotion
      };
      if (reducedMotion) {
        /* Fully drawn, dotless, at once; the arrows then rest
         * on the board until it is dismissed or replayed. */
        lines.forEach(([op, kind], i) =>
          fireArrowLine(state, op, kind, lines, i, durationMs));
        state.done = true;
        return;
      }
      const elapsed = Date.now() - startedAt;
      lines.forEach(([op, kind, at], i) => {
        const delay = at - elapsed;
        if (delay < -100) {
          /* A line already past when the dance could start
           * (the colour gate held it): count it so the walk
           * stays in step, but never draw it late. */
          if (kind === 'phrase') state.counts[op] = (state.counts[op] || 0) + 1;
          return;
        }
        state.timers.push(setTimeout(() =>
          fireArrowLine(state, op, kind, lines, i, durationMs),
          Math.max(0, delay)));
      });
      /* The end picture and fade are timed from the song's own
       * end, so a gated start never shifts them. */
      state.timers.push(setTimeout(() => finishArrowDance(state),
        Math.max(0, (durationMs || 19765) + 350 - elapsed)));
    }
    /* The song's end: both lanes' arrow pairs stand together
     * for a beat, then the overlays fade together and go. The
     * board beneath never moved and stays fully coloured. */
    function finishArrowDance(state) {
      if (state !== arrowDance) return;
      state.done = true;
      releaseGlow();
      state.heldGlow = null;
      board.querySelectorAll('.iv-arrows').forEach(svg =>
        svg.classList.add('iv-arrows-done'));
      state.timers.push(setTimeout(() => {
        if (state !== arrowDance) return;
        board.querySelectorAll('.iv-arrows').forEach(svg => svg.remove());
        arrowDance = null;
      }, 900));
    }
    function fadeArrowOverlays() {
      board.querySelectorAll('.iv-arrows').forEach(svg =>
        svg.classList.add('iv-arrows-done'));
      setTimeout(() =>
        board.querySelectorAll('.iv-arrows').forEach(svg => svg.remove()), 900);
    }
    /* Stop the arrow dance. 'freeze' (a tap, or the song's own
     * end arriving first): the dot stops and the glows
     * release, and the arrows drawn so far STAY — unless the
     * dance had already finished drawing, whose end picture
     * fades as composed. 'clear' (teardown, a fresh replay):
     * the overlays go at once. 'fade' (a speak re-press's
     * graceful restart): the dot freezes where it rides and
     * the whole picture — arrows and dot together — fades out
     * on the end picture's own .iv-arrows-done transition,
     * the captured overlays removing themselves after it; a
     * dance that starts inside the fade clears what is left,
     * as any fresh start does. Overlay and glow only: the
     * colouring (.iv-compare and every term's --val/--step) is
     * never touched here. */
    function clearArrowDance(mode) {
      if (danceStartTimer) { clearTimeout(danceStartTimer); danceStartTimer = 0; }
      const state = arrowDance;
      if (!state) {
        if (mode === 'clear')
          board.querySelectorAll('.iv-arrows').forEach(svg => svg.remove());
        return;
      }
      state.dead = true;
      arrowDance = null;
      state.timers.forEach(clearTimeout);
      state.handles.forEach(handle => {
        if (handle.raf) (typeof cancelAnimationFrame === 'function'
          ? cancelAnimationFrame : clearTimeout)(handle.raf);
        if (handle.dot && mode !== 'fade') handle.dot.remove();
      });
      releaseGlow();
      if (mode === 'clear') {
        board.querySelectorAll('.iv-arrows').forEach(svg => svg.remove());
      } else if (mode === 'fade') {
        const fading = [...board.querySelectorAll('.iv-arrows')];
        fading.forEach(svg => svg.classList.add('iv-arrows-done'));
        setTimeout(() => fading.forEach(svg => svg.remove()), 900);
      } else if (state.done) {
        fadeArrowOverlays();
      }
    }

    /* The speak button's dance: the arrow sequencer above, on
     * the inverse song — it begins when the song actually
     * starts sounding (the transport handle's start resolution
     * in showReplay, whose timestamp anchors the lines) and
     * stops when the song stops, checked on the same 150ms
     * poll, with the song's length plus a grace as the hard
     * cap. Colour gate: a replay tapped the moment the button
     * appears can precede the colouring's settle — the song
     * is already sounding and is not held, but the dance
     * waits for the colour, then begins on the coloured
     * board, its late lines skipped rather than shifted (its
     * poll re-checks the song at once). Under reduced motion
     * the arrows simply appear, fully drawn. Either way the
     * start first frames the board (frameBoard): the press
     * travels just enough to see the whole dance. */
    function beginSongDance(lead, durationMs, enteredAt) {
      if (!colourReady()) {
        if (danceStartTimer) clearTimeout(danceStartTimer);
        danceStartTimer = setTimeout(() => {
          danceStartTimer = 0;
          beginSongDance(lead, durationMs, enteredAt);
        }, Math.max(20, colourSettledAt - Date.now() + 20));
        return;
      }
      clearArrowDance('clear');
      /* enteredAt is a timestamp, not a flag: 0 is a real
       * value on a young clock, so test for absence, not
       * truthiness — the anchor must stay the song's start. */
      const startedAt = enteredAt == null ? Date.now() : enteredAt;
      if (reduced()) {
        /* Reduced motion still frames the board for the
         * dance — instantly (scrollWindowTo's auto branch),
         * where the old path simply never travelled. */
        frameBoard();
        startArrowDance(lead, startedAt, durationMs, true);
        return;
      }
      danceHome = window.scrollY || 0;
      danceBeganAt = Date.now();
      frameBoard();
      startArrowDance(lead, startedAt, durationMs, false);
      board.classList.add('iv-dancing');
      armDanceStopper();
      danceTimer = setTimeout(() => stopDance(true), (durationMs || 19765) + 1500);
      const poll = () => {
        dancePoll = 0;
        if (!songHooks || !songHooks.playing(lead)) { stopDance(true); return; }
        dancePoll = setTimeout(poll, 150);
      };
      dancePoll = setTimeout(poll, 150);
    }
    function stopDance(restoreView, mode) {
      /* A tap (restoreView) freezes the arrow dance where it
       * stands; teardown and a fresh replay clear it; a speak
       * re-press's restart passes 'fade' so the picture fades
       * out instead of vanishing (see clearArrowDance). */
      clearArrowDance(mode || (restoreView ? 'freeze' : 'clear'));
      if (danceTimer) { clearTimeout(danceTimer); danceTimer = 0; }
      if (danceWatch) { clearTimeout(danceWatch); danceWatch = 0; }
      if (dancePoll) { clearTimeout(dancePoll); dancePoll = 0; }
      if (danceObserver) { danceObserver.disconnect(); danceObserver = null; }
      if (danceStopper) {
        document.removeEventListener('click', danceStopper, true);
        danceStopper = null;
      }
      board.classList.remove('iv-dancing');
      board.style.removeProperty('--iv-dance-period');
      board.style.removeProperty('--iv-dance-cycles');
      board.querySelectorAll('.iv-dance-a,.iv-dance-b').forEach(term =>
        term.classList.remove('iv-dance-a', 'iv-dance-b'));
      /* Travel back to the celebration's own framed position —
       * unless this stop is the board's teardown, or the child
       * scrolled deliberately while the numbers danced (the
       * controllers stamp every wheel/touch scroll on
       * window.__lastUserScrollAt). */
      if (danceHome !== null) {
        const home = danceHome;
        danceHome = null;
        const userScrolled = (window.__lastUserScrollAt || 0) > danceBeganAt;
        if (restoreView && !userScrolled) scrollWindowTo(home);
      }
    }

    /* A re-press's restart beat: long enough for the faded
     * song's tail (the transport's own 0.15s fade plus its
     * stop tail) to land and the arrow picture to be well
     * into its .85s fade, short enough that the restart
     * still reads as one gesture. */
    const REPLAY_RESTART_MS = 550;
    /* Start the replay's song; the dance begins when the
     * song actually starts sounding (the handle's start
     * resolution anchors the choreography to that moment).
     * The one start path: a first press and a re-press's
     * restart both arrive here. */
    function startReplay(lead) {
      const handle = songHooks.play(lead);
      if (handle && handle.promise) {
        handle.promise.then(started => {
          if (started) beginSongDance(lead, handle.durationMs, Date.now());
        });
      }
    }
    /* The Speak press: settle the invitation, then sing the
     * full inverse song and dance to it (see showReplay). A
     * press while the replay is still sounding is a graceful
     * RESTART (Matt, 2026-12-27): the song fades out on the
     * transport's own fade, the arrow picture fades with it,
     * and the song starts again from the top — a press during
     * that fade is absorbed, so the restart happens exactly
     * once. (Before this, the press simply died: the
     * transport refuses a second play() while one is in
     * flight, so the song played on and nothing restarted.) */
    function pressReplay() {
      /* The invitation's settle is the shared component's:
       * buildSpeak's press wrapper stamps .qc-speak-seen
       * before this handler runs. */
      /* Colour forever (Matt, 2026-12-27): the replay dances
       * on the board exactly as the completion coloured it.
       * This handler used to remove and re-add .iv-compare
       * to re-run the colouring — the colouring is never
       * removed or re-applied now, so it can neither flash
       * nor clear, and the dance that follows starts on
       * fully coloured numbers (beginSongDance's gate). */
      if (!songHooks) { stopDance(false); return; }
      /* The exercise's order: the stage that led the pair
       * leads the song — an addition-led pair hears the
       * recording as recorded, a subtraction-led pair hears
       * the reversed arrangement. */
      const lead = second
        ? (add ? 'cancellation' : 'addition')
        : (add ? 'addition' : 'cancellation');
      if (replayRestartTimer) return;
      if (songHooks.playing(lead)) {
        if (songHooks.fade) songHooks.fade(lead);
        stopDance(false, 'fade');
        replayRestartTimer = setTimeout(() => {
          replayRestartTimer = 0;
          startReplay(lead);
        }, REPLAY_RESTART_MS);
        return;
      }
      stopDance(false);
      startReplay(lead);
    }
    /* The speak button's presence gate (Matt, 2026-12-27):
     * the button belongs to the inverse completed board ONLY.
     * It is seated in the shared celebration banner, and the
     * banner outlives the board — the pattern view that
     * follows a win reuses the same banner for its own
     * choices, and the button used to ride along into it,
     * sitting beside the pattern view's Next on a page it
     * does not belong to. The gate is the mechanism, not a
     * per-view cleanup: while the button lives, a watcher on
     * the page's view state removes it the moment the
     * pattern view takes the page (body.pattern-entry — the
     * class its owners, advanceReview and enterPatternView,
     * always land), and a pending restart is cancelled with
     * it, so nothing of the replay survives into the view
     * that replaced the board. The phase review is NOT a
     * takeover: the completed board stays on screen through
     * it by design, so the button stays — it leaves with
     * the board, not before it. Pair teardown (remove())
     * disconnects the watcher. */
    function syncReplayGate() {
      if (!replay) return;
      if (!document.body.classList.contains('pattern-entry')) return;
      if (replayRestartTimer) {
        clearTimeout(replayRestartTimer);
        replayRestartTimer = 0;
      }
      replay.remove();
      replay = null;
    }
    function watchReplayGate() {
      if (replayGate || !window.MutationObserver) return;
      replayGate = new MutationObserver(syncReplayGate);
      replayGate.observe(document.body,
        { attributes: true, attributeFilter: ['class'] });
    }
    function showReplay() {
      if (replay) return;
      /* The button and its seat are the shared completion
       * Speak component (QuestCelebration.buildSpeak /
       * seatSpeak): the labelled pill, seated in the
       * celebration banner directly beside its Next — the
       * Power of Ten lesson's Speak consumes the same
       * component as its declared variant, and the face, the
       * invitation pulse and the banner's pair layout live
       * with the component, in quest-celebration.css. What
       * the press does stays the pair's own (pressReplay:
       * the compare animation and the dance replayed to the
       * FULL inverse song, both segments in the exercise's
       * order). One button only: the strip keeps the
       * medallion during play and remains the fallback seat
       * if a page ever lacks the banner. */
      const QC = window.QuestCelebration;
      if (!QC || !QC.buildSpeak || !QC.seatSpeak) return;
      replay = QC.buildSpeak(document, {
        className: 'iv-replay',
        ariaLabel: 'Play the inverse song',
        onPress: pressReplay
      });
      QC.seatSpeak(document, replay, progress);
      /* Seated: arm the presence gate and run it once — the
       * button exists only while the completed board does. */
      watchReplayGate();
      syncReplayGate();
      layout();
    }

    // At pair completion the strip medallion flies off to become
    // the reward: a clone travels from the strip to the earned
    // stamp's celebration home (falling back to the equation bar),
    // the strip medallion is gone, and Speak appears beside the
    // banner's Next wearing its continuous invitation (see
    // inverse-quest.css). Under
    // reduced motion — or with no animation support — the swap is
    // immediate: no flight, medallion gone, Replay present.
    function flyOff() {
      const target = document.querySelector('.qc-achievement-stamp') ||
        document.querySelector('#celebrate-banner') ||
        document.querySelector('.eqbar');
      if (reduced() || !mark.animate || !target || !mark.isConnected) {
        mark.remove();
        showReplay();
        return;
      }
      const from = mark.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      if (!from.width || !to.width) { mark.remove(); showReplay(); return; }
      const clone = mark.cloneNode(true);
      clone.classList.add('iv-medal-fly');
      Object.assign(clone.style, {left: from.left + 'px', top: from.top + 'px',
        width: from.width + 'px', height: from.height + 'px'});
      document.body.append(clone);
      mark.style.visibility = 'hidden';
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const flight = clone.animate([
        {transform: 'translate(0,0) scale(1)', opacity: 1},
        {transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.7)', opacity: .9}
      ], {duration: 650, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards'});
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clone.remove();
        mark.remove();
        showReplay();
      };
      if (flight && flight.finished) flight.finished.then(finish, finish);
      else finish();
      setTimeout(finish, 1200);
    }

    async function move(state, amount, hooks) {
      const {audio, view, auto, voiced} = hooks;
      const plan = CountingPlan.plan({operation:add ? 'addition' : 'subtraction',
        left:state.left, right:state.right, amount, destSide:'left'});
      const mode = auto ? 'auto' : !voiced ? 'muted' : reduced() ? 'reduced' : 'voice';
      const nums = ['left','right'].map(side => document.getElementById(side + '-num'));
      view.beginMove(plan);
      view.setDirections(plan, ...nums);
      if (voiced && !auto) audio.beginMove();
      flights = [];
      const ok = await CountingPresentation.runMove({
        plan, mode, isCancelled:hooks.cancelled,
        onBeforeBeat:hooks.beforeBeat,
        speechEvents:CountingPlan.speech(plan, auto ? null : hooks.previous),
        cancelSpeech:() => audio.stopSpeech(),
        onSpeechFailure:() => audio.markSequenceSpeechFailed(),
        speak:(side, value, unit, opts, b) => hooks.speak(side, value, unit, [], b.celebrateZero[side], opts),
        onInitial:segment => view.revealInitial(segment, plan),
        onBeat:b => {
          flights.push(beat(b));
          hooks.render(b.after);
          view.revealBeat(b);
        }
      });
      await Promise.all(flights);
      view.finish();
      view.clearDirections(...nums);
      const settled = plan.beats[plan.beats.length - 1].after;
      /* The FIRST stage is complete the moment its last
       * beat lands: draw its direct arrow NOW, while the
       * controller sings the stage's label (its very next
       * step after this move returns) — the label names
       * the whole jump the direct arrow draws, and no
       * shift ever moves this stage's pills, so the arrow
       * lands exact and stands through the second stage.
       * The pair's second stage draws no direct here: its
       * completion is the reveal below, whose shift would
       * glide the pills out from under a just-drawn arrow
       * — a mis-pointing arrow is worse than a later one,
       * so the second stage's direct arrives with the
       * settled redraw in reveal(), on the coloured board
       * it points at. */
      if (!second && !settled.right)
        drawLiveDirect(add ? 'addition' : 'cancellation', reduced());
      /* The pair is complete the moment its last beat lands:
       * reveal NOW, at the earliest opportunity, instead of
       * when the win sequence (celebrate() -> setPhase) gets
       * around to complete() — see reveal(). Stage 1 keeps its
       * old timing: its reveal is the fixed-term fill only,
       * and complete() still delivers it. */
      if (second && !settled.right) reveal();
      return {state:settled,
        continuation:auto || !ok || document.hidden ||
          (voiced && (audio.state.audioDegraded || audio.state.sequenceSpeechFailed))
          ? null : plan.continuation};
    }
    return {
      beat, restore, restoreProgress, advance, layout, move, complete, sign,
      label:k => add ? 'Move ' + k + ' from the smaller side to the bigger side' : 'Cancel ' + k + ' from both sides',
      theme(next) {
        art = next;
        board.querySelectorAll('[data-paint]').forEach(node => paint(node, node.dataset.paint));
        layout();
      },
      term(side) { return current.querySelector('.iv-' + side); },
      highlight(side) {
        for (const slot of slots) {
          if (slot.dataset.paint !== side) continue;
          const car = arrivals.get(slot) || slot;
          if (!car.classList.contains('iv-empty')) car.classList.add('speaking');
        }
      },
      remove() {
        stopDance(false);
        dropLiveArrows();
        if (replayRestartTimer) {
          clearTimeout(replayRestartTimer);
          replayRestartTimer = 0;
        }
        if (replayGate) { replayGate.disconnect(); replayGate = null; }
        if (layoutFrame) {
          if (window.cancelAnimationFrame) window.cancelAnimationFrame(layoutFrame);
          layoutFrame = 0;
        }
        if (observer) observer.disconnect();
        board.removeEventListener('click', tap);
        board.classList.remove('iv-board','iv-compare','iv-setup','iv-dancing');
        delete board.dataset.inverseStage;
        delete board.dataset.inverseOp;
        board.style.removeProperty('--iv-rows');
        board.style.removeProperty('--iv-gold-anchor');
        board.style.removeProperty('--iv-step');
        routes.forEach(r => r.path.remove());
        lanes.forEach(lane => lane.remove());
        grids.forEach((grid, i) => {
          grid.parentElement.style.height = '';
          if (gridLabels[i] === null) grid.removeAttribute('aria-label');
          else grid.setAttribute('aria-label', gridLabels[i]);
        });
        progress.remove();
        document.querySelectorAll('.iv-medal-fly').forEach(n => n.remove());
        if (replay) replay.remove();
        symbol.textContent = original[0];
        if (originalOp === undefined) delete symbol.dataset.operation;
        else symbol.dataset.operation = originalOp;
        header.setAttribute('aria-label', original[1]);
        choices.setAttribute('aria-label', original[2]);
        document.body.classList.remove('iv-playing', 'iv-locked');
      }
    };
  }
  window.InverseQuest = {mount, solve, badge, first, preview, inRange, pool, choosePair,
    query: preview ? '&inverse=' + (fromLink ? firstKey : key) : '',
    allowed: config => !!config && !config.needsResolution && config.modes.guided &&
      QuestProfiles.enabledOperations(config).length === 2 && inRange(config.range)};
})();
