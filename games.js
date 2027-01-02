/* Game-selection wiring (games.html).
 *
 * The parent configuration lives on the landing page; this page
 * only reads the one normalized configuration for this
 * environment + profile and shows the games it makes visible.
 *
 * Visibility is STRUCTURAL (solve-session.js): every game
 * declares the subjects it supports in the one capability
 * registry — Solve: Numbers, Words and Shapes; Explore:
 * Numbers only — and a card shows iff its declared subjects
 * intersect the subjects enabled in Parental Settings AND
 * the parent's per-game toggle for it is on. The toggles are
 * the config's modes (guided = Solve, free = Explore), the
 * parents' own stored choice, read through the registry's
 * togglesFromModes — exactly two inputs, no per-card
 * show/hide logic here or anywhere else: a record whose
 * toggles say "on" while its subjects are off shows nothing,
 * and a game the parent turned off stays hidden while its
 * subjects are on.
 *
 * Solve is ONE game: one card, one Play, whatever subjects
 * are enabled. Play writes the unified session plan
 * (solve-session.js) and enters the first subject's page;
 * the plan mixes the enabled subjects across the session.
 * The card art follows the same derivation — the two circles
 * carry the enabled subjects' marks (digits, letters, drawn
 * shapes, or a mix), ink-centred; a subject that is off is
 * absent from the art, never greyed. The card's subtitle
 * follows it too: SolveSession.solveSubtitle composes it
 * from the same enabled subjects (the one derivation the
 * Parental Settings Solve description also reads), in the
 * same seat Explore's line occupies on its card. The fuller
 * canonical Solve description lives in Parental Settings.
 */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;
  var QP = root.QuestProfiles;
  if (!QP) return;
  var loaded = QP.loadConfig(root.location.pathname);
  var config = loaded.config;
  if (config.needsResolution) {
    try { root.__gamesForward = 'index.html'; } catch (e) {}
    try { root.location.replace('index.html'); } catch (e) {}
    return;
  }

  /* Direct entry (moved here from the retired word-card script
   * when the cards unified; the count fragment joined it when
   * the count card retired the same way): a state-link arrival
   * carrying the legacy #wordQuest=session fragment — the word
   * page's Back chip target, and the placement state link — or
   * its counting twin #countQuest=session — the count page's
   * Back chip target, and its placement state link — is direct
   * entry, so it records the entered marker for this session
   * exactly as the gate's Play forward does. The fragments
   * switch nothing on; ordinary arrivals never set it. */
  (function () {
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return;
    var isSession = false;
    try {
      var params = new URLSearchParams(hash.slice(1));
      isSession = params.get('wordQuest') === 'session' ||
        params.get('countQuest') === 'session';
    } catch (e) {}
    if (!isSession) return;
    var env = /^\/test\//.test(root.location.pathname || '') ? '/test/' : '/';
    try { root.sessionStorage.setItem('mathachoo:entered:' + env, '1'); } catch (e) {}
  })();

  /* The enabled subjects, from the one settings store: the
   * Parental Settings category masters, narrowed by what each
   * subject actually has switched on — Arithmetic needs an
   * operation, Counting a counting operation, Words an
   * operation of its own, Shapes a shapes direction.
   * Defaults (no Words section ever written): Arithmetic on,
   * Words off, Shapes off. The second input is the parents'
   * per-game toggles, the config's modes by the registry's
   * own mapping; nothing else feeds visibility. */
  var store = root.WordQuestSettings;
  var wq = (store && store.read) ? store.read() : null;
  var cats = wq ? wq.categories : { arithmetic: true, words: false };
  var wordOps = wq ? wq.operations : { decoding: true, encoding: true };
  var countOps = wq ? wq.countOperations : { decoding: false, encoding: false };
  var shapeOps = wq ? wq.shapesOperations : { 'find-shape': true, 'find-name': true };
  var questOps = QP.enabledOperations(config);
  var enabled = {
    arithmetic: !!(cats.arithmetic && questOps.length),
    counting: !!(cats.counting && (countOps.decoding || countOps.encoding)),
    words: !!(cats.words && (wordOps.decoding || wordOps.encoding)),
    shapes: !!(cats.shapes && (shapeOps['find-shape'] || shapeOps['find-name']))
  };

  var SS = root.SolveSession;
  var toggles = SS ? SS.togglesFromModes(config.modes) : {};
  var visible = SS ? SS.visibleGames(enabled, toggles)
    .map(function (g) { return g.id; }) : [];
  function shows(id) { return visible.indexOf(id) !== -1; }
  function card(name) { return doc.querySelector('[data-card="' + name + '"]'); }

  /* The math entry page: the first enabled operation's quest
   * page, as the picker has always chosen it. */
  var mathPage = questOps.indexOf('addition') !== -1
    ? 'addition-quest.html' : 'cancellation-quest.html';
  /* The word entry: encoding's fresh session, or decoding's
   * when encoding is off (decoding is listed first in settings;
   * the word page alternates operations across a mixed
   * session's word turns from whichever starts). */
  var firstWordMode = wordOps.encoding ? 'encoding' : 'decoding';
  var wordLink = 'word-quest.html#v=1&kind=reading&scenario=' +
    (firstWordMode === 'decoding' ? 'decode' : 'fresh');
  /* The counting entry, the word entry's twin in the plan's
   * own terms: the first counting turn's operation (encoding
   * unless encoding is off and decoding on — the count page
   * alternates operations across a mixed session's counting
   * turns from whichever starts), and a link with NO fragment:
   * the plan door (solve-session.js countArrival) marks the
   * arrival, where the word entry's fragment is a state
   * link's. */
  var firstCountMode = countOps.encoding ? 'encoding' : 'decoding';
  /* The shapes entry direction, the same first-enabled rule
   * in the shapes record's own vocabulary. */
  var firstShapesDir = shapeOps['find-shape'] ? 'find-shape' : 'find-name';

  /* The unified planner's configuration, derived from the
   * same records the visibility derivation reads — the
   * enabled subjects' operation lists (a subject whose
   * category is off contributes none, so what the picker
   * shows and what the planner can deal are one derivation),
   * guided eligibility from QuestRange's own predicates via
   * the planner's one derivation, and the entry deal naming
   * the page the Play link targets (the href priority below:
   * Arithmetic, Counting, Words, Shapes). The planner deals
   * the session from here; nothing else in the picker
   * schedules. */
  function opsList(record, names) {
    return names.filter(function (n) { return !!record[n]; });
  }
  var SP = root.SolvePlanner;
  var plannerCfg = null;
  var entryDeal = null;
  if (SP && SS) {
    var elig = SP.guidedEligibility(root.QuestRange, config.range, questOps);
    plannerCfg = {
      mathOperations: enabled.arithmetic ? questOps.slice() : [],
      countOperations: enabled.counting
        ? opsList(countOps, ['encoding', 'decoding']) : [],
      wordOperations: enabled.words
        ? opsList(wordOps, ['encoding', 'decoding']) : [],
      shapesOperations: enabled.shapes
        ? opsList(shapeOps, ['find-shape', 'find-name']) : [],
      guided: config.modes && config.modes.guided !== false,
      powerEligible: elig.power,
      pairEligible: elig.pair,
      superEnabled: !!(config.modes && config.modes.guided !== false &&
        config.independentAnswers)
    };
    entryDeal = enabled.arithmetic
      ? { subject: 'numbers',
          direction: mathPage === 'addition-quest.html'
            ? 'addition' : 'cancellation' }
      : enabled.counting
        ? { subject: 'counting', direction: firstCountMode }
        : enabled.words
          ? { subject: 'words', direction: firstWordMode }
          : enabled.shapes
            ? { subject: 'shapes', direction: firstShapesDir }
            : null;
  }

  /* Circle glyphs: ONE treatment for the Solve card — the
   * enabled subjects' glyphs in the two circles, same circles,
   * same glyph colour per circle fill, centred on the glyph's
   * INK (a digit's ink fills its measured box; a lowercase
   * letter's does not, so the letters carry their own measured
   * placement — see the values below, rasterised from the
   * actual glyphs; re-measure the ink if the font or glyphs
   * change, never re-derive from the text box). */
  var GLYPH_FILL = { '#eff3f9': '#b9cfe2', '#faf0e9': '#e2c9b4' };
  var DIGIT_LIFT = 0.344; // of font size, below the circle centre
  function addGlyph(svg, circle, ch, isLetter, dx, scale) {
    var fs = Math.round(Number(circle.getAttribute('r')) * 1.28 * scale);
    var t = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
    var cx = Number(circle.getAttribute('cx'));
    var cy = Number(circle.getAttribute('cy'));
    /* Letter ink sits ~2 units left of box centre on the left
     * circle and ~0.5 on the right (the retired word card's
     * measured placements, relative to its circle centres). */
    t.setAttribute('x', String(cx + dx -
      (isLetter ? (cx < 180 ? 2.2 : 0.5) * scale : 0)));
    t.setAttribute('y', String(isLetter ? cy + 34 * scale
      : cy + Math.round(DIGIT_LIFT * fs * 10) / 10));
    t.setAttribute('font-size', String(fs));
    t.setAttribute('font-weight', '800');
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('fill', GLYPH_FILL[circle.getAttribute('fill')] || '#b9cfe2');
    t.setAttribute('class', 'card-art-glyph');
    t.textContent = ch;
    svg.appendChild(t);
  }

  /* A Shapes mark: a drawn shape in the same circle, filled
   * like the glyphs and centred on its own ink — the square on
   * its box centre, the (equilateral) triangle on its
   * centroid, which sits a third of its height below centre. */
  function addShape(svg, circle, shape, dx, scale) {
    var size = Number(circle.getAttribute('r')) * 1.28 * scale * 0.78;
    var cx = Number(circle.getAttribute('cx')) + dx;
    var cy = Number(circle.getAttribute('cy'));
    var fill = GLYPH_FILL[circle.getAttribute('fill')] || '#b9cfe2';
    var node;
    if (shape === 'square') {
      node = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
      node.setAttribute('x', String(cx - size / 2));
      node.setAttribute('y', String(cy - size / 2));
      node.setAttribute('width', String(size));
      node.setAttribute('height', String(size));
      node.setAttribute('rx', String(size * 0.14));
    } else {
      node = doc.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      var hh = size / 2, hw = size * 0.577;
      var pts = [[0, -hh - hh / 3], [-hw, hh - hh / 3], [hw, hh - hh / 3]]
        .map(function (p) { return (cx + p[0]) + ',' + (cy + p[1]); })
        .join(' ');
      node.setAttribute('points', pts);
    }
    node.setAttribute('fill', fill);
    node.setAttribute('class', 'card-art-shape');
    node.setAttribute('data-shape', shape);
    svg.appendChild(node);
  }

  /* Each subject's pair of marks, in the card's language:
   * digits, letters, drawn shapes. A lone enabled subject
   * shows its pair, one mark per circle — the card as it has
   * always looked. With more subjects on, the first circle
   * carries the first subject's first mark and the second
   * circle carries every other subject's second mark (the
   * far glyph of its medallion — the mixed card's "2 c"),
   * two smaller marks side by side when all three are on, so
   * each enabled subject is present and an off one is absent. */
  var MARKS = {
    arithmetic: [{ ch: '2', letter: false }, { ch: '3', letter: false }],
    /* Counting's marks are quantities, not digits: one dot,
     * two dots — what the strand itself practises, in the
     * same circles. A bullet's ink centre sits where a
     * digit's does, so the digit placement carries it. */
    counting: [{ ch: '•', letter: false }, { ch: '••', letter: false }],
    words: [{ ch: 'a', letter: true }, { ch: 'c', letter: true }],
    shapes: [{ shape: 'triangle' }, { shape: 'square' }]
  };
  /* The subtitle, in Explore's seat on the card (the <p>
   * under the title): composed by the registry from the
   * enabled subjects alone, so it rewrites itself whenever
   * a subject is toggled — no copy lives here to go stale. */
  function renderSolveSubtitle(solve) {
    var subtitle = solve.querySelector('[data-solve-subtitle]');
    if (!subtitle || !SS || !SS.solveSubtitle) return;
    var line = SS.solveSubtitle(enabled);
    subtitle.textContent = line;
    subtitle.hidden = !line;
  }

  function renderSolveCard() {
    var solve = card('solve');
    if (!solve) return;
    solve.hidden = !shows('solve');
    if (solve.hidden) return;
    renderSolveSubtitle(solve);
    var onSubjects = ['arithmetic', 'counting', 'words', 'shapes']
      .filter(function (s) { return enabled[s]; });
    var perCircle = onSubjects.length === 1
      ? [[MARKS[onSubjects[0]][0]], [MARKS[onSubjects[0]][1]]]
      : [[MARKS[onSubjects[0]][0]],
         onSubjects.slice(1).map(function (s) { return MARKS[s][1]; })];
    var svg = solve.querySelector('svg.card-art');
    var circles = svg ? svg.querySelectorAll('circle') : [];
    perCircle.forEach(function (marks, i) {
      if (!circles[i]) return;
      var scale = marks.length > 1 ? 0.62 : 1;
      marks.forEach(function (mark, j) {
        var dx = marks.length > 1 ? (j - (marks.length - 1) / 2) * 80 : 0;
        if (mark.shape) addShape(svg, circles[i], mark.shape, dx, scale);
        else addGlyph(svg, circles[i], mark.ch, mark.letter, dx, scale);
      });
    });
    /* One Play per world, both entering the SAME unified
     * session: the link target is the first turn's page — the
     * plan's subject order (Arithmetic, Counting, Words,
     * Shapes) read as entry pages — and the click first
     * writes the plan that mixes the rest. */
    Array.prototype.slice.call(solve.querySelectorAll('.choose-world'))
      .forEach(function (link) {
        /* Links carry NO theme (theme-consistency redesign,
         * 2027-01-01): the world is the parent configuration's,
         * resolved on the destination page by the theme
         * resolver. Both worlds' Play links stay on the card
         * (the picker's both-worlds surface) and land in the
         * configured world; the session's world is the
         * resolver's verdict, never the tapped link's class. */
        link.setAttribute('href', enabled.arithmetic
          ? mathPage
          : enabled.counting
            ? 'count-quest.html'
            : enabled.words
              ? wordLink
              : enabled.shapes
                ? 'shape-quest.html'
                : 'games.html');
        link.addEventListener('click', function () {
          if (!SS) return;
          SS.begin({
            subjects: enabled,
            mathPage: mathPage,
            theme: window.__theme,
            wordMode: firstWordMode,
            countMode: firstCountMode,
            plannerCfg: plannerCfg,
            firstDeal: entryDeal
          });
        });
      });
  }

  function renderCards() {
    renderSolveCard();
    card('free-play').hidden = !shows('explore');
    /* The empty state is this same derivation, nothing else:
     * the parent-facing line shows iff the two inputs —
     * registry ∩ enabled subjects, ∩ game toggles — left
     * nothing visible: no separate both-off check. The
     * settings guards now make an empty picker unreachable
     * from the panel, but a persisted record can still arrive
     * empty, and a bare "Pick a game" heading over an empty
     * list left a parent unable to tell intended from broken
     * (Matt, 2026-12-29). */
    var empty = doc.querySelector('[data-empty-state]');
    if (empty) empty.hidden = visible.length !== 0;
  }

  /* The Grown-ups world choice themes this page and is the only
   * world offered on each card; there is no in-game switch. The
   * theme resolver already painted the configured world on
   * <body data-theme> at first paint; the config read here is
   * only the stand-in for harnesses that boot this script
   * without the resolver inline. */
  var resolvedTheme = typeof window.__theme === 'string' && window.__theme
    ? window.__theme : config.theme;
  if (resolvedTheme === 'cars' || resolvedTheme === 'mermaids') {
    doc.body.dataset.theme = resolvedTheme;
  }
  Array.prototype.slice.call(doc.querySelectorAll('.choose-world')).forEach(function (link) {
    var chosen = link.classList.contains(resolvedTheme);
    link.hidden = !chosen;
    link.classList.toggle('is-default', chosen);
  });
  renderCards();
  /* Entry buttons are artwork + play triangle, no visible text;
   * the accessible name says what playing starts. */
  Array.prototype.slice.call(doc.querySelectorAll('.choose-world')).forEach(function (link) {
    var cardEl = link.closest('.choose-game');
    var title = cardEl && cardEl.querySelector('h2');
    if (title) link.setAttribute('aria-label', 'Play ' + title.textContent);
  });
})(typeof window === 'undefined' ? globalThis : window);
