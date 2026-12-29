/* Game-selection wiring (games.html).
 *
 * The parent configuration lives on the landing page; this page
 * only reads the one normalized configuration for this
 * environment + profile and shows the games it makes visible.
 *
 * Visibility is STRUCTURAL (solve-session.js): every game
 * declares the subjects it supports in the one capability
 * registry — Solve: Numbers + Words; Explore: Numbers only —
 * and a card shows iff its declared subjects intersect the
 * subjects enabled in Parental Settings. There is no per-card
 * show/hide logic here or anywhere else: the two mode switches
 * (guided challenges / free exploration) still gate the games
 * that belong to them, as before, but WHICH games exist for a
 * set of enabled subjects comes only from the registry.
 *
 * Solve is ONE game: one card, one Play, whatever subjects are
 * enabled. Play writes the unified session plan
 * (solve-session.js) and enters the first subject's page; the
 * plan mixes the enabled subjects across the session. The card
 * art follows the same derivation — the two circles carry the
 * enabled subjects' glyphs (numbers, letters, or one of each),
 * ink-centred; a subject that is off is absent from the art,
 * never greyed. The picker carries the name only — the one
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
   * when the cards unified): a state-link arrival carrying the
   * legacy #wordQuest=session fragment — the word page's Back
   * chip target, and the placement state link — is direct
   * entry, so it records the entered marker for this session
   * exactly as the gate's Play forward does. The fragment
   * switches nothing on; ordinary arrivals never set it. */
  (function () {
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return;
    var isSession = false;
    try {
      isSession = new URLSearchParams(hash.slice(1)).get('wordQuest') === 'session';
    } catch (e) {}
    if (!isSession) return;
    var env = /^\/test\//.test(root.location.pathname || '') ? '/test/' : '/';
    try { root.sessionStorage.setItem('mathachoo:entered:' + env, '1'); } catch (e) {}
  })();

  /* The enabled subjects, from the one settings store: the
   * Parental Settings category masters (Numbers / Words),
   * narrowed by what each subject actually has switched on —
   * Numbers needs an operation, Words an operation of its own.
   * Subjects are mode-agnostic here on purpose: the registry
   * derivation answers "which games exist for these subjects",
   * and the mode gates below answer "is that game's mode on"
   * (Solve is a guided game; Explore is a free game) — the two
   * questions the picker has always kept separate.
   * Defaults (no Words section ever written): Numbers on,
   * Words off. */
  var store = root.WordQuestSettings;
  var wq = (store && store.read) ? store.read() : null;
  var cats = wq ? wq.categories : { numbers: true, words: false };
  var wordOps = wq ? wq.operations : { decoding: true, encoding: true };
  var questOps = QP.enabledOperations(config);
  var enabled = {
    numbers: !!(cats.numbers && questOps.length),
    words: !!(cats.words && (wordOps.decoding || wordOps.encoding))
  };

  var SS = root.SolveSession;
  var visible = SS ? SS.visibleGames(enabled).map(function (g) { return g.id; }) : [];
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
  function addGlyph(svg, circle, ch, isLetter) {
    var fs = Math.round(Number(circle.getAttribute('r')) * 1.28);
    var t = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
    var cx = Number(circle.getAttribute('cx'));
    var cy = Number(circle.getAttribute('cy'));
    /* Letter ink sits ~2 units left of box centre on the left
     * circle and ~0.5 on the right (the retired word card's
     * measured placements, relative to its circle centres). */
    t.setAttribute('x', String(isLetter ? cx - (cx < 180 ? 2.2 : 0.5) : cx));
    t.setAttribute('y', String(isLetter ? cy + 34
      : cy + Math.round(DIGIT_LIFT * fs * 10) / 10));
    t.setAttribute('font-size', String(fs));
    t.setAttribute('font-weight', '800');
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('fill', GLYPH_FILL[circle.getAttribute('fill')] || '#b9cfe2');
    t.setAttribute('class', 'card-art-glyph');
    t.textContent = ch;
    svg.appendChild(t);
  }

  function renderSolveCard() {
    var solve = card('solve');
    if (!solve) return;
    solve.hidden = !(shows('solve') && config.modes.guided);
    if (solve.hidden) return;
    var glyphs = enabled.numbers && enabled.words
      ? [['2', false], ['c', true]]
      : enabled.words ? [['a', true], ['c', true]] : [['2', false], ['3', false]];
    var svg = solve.querySelector('svg.card-art');
    var circles = svg ? svg.querySelectorAll('circle') : [];
    glyphs.forEach(function (pair, i) {
      if (circles[i]) addGlyph(svg, circles[i], pair[0], pair[1]);
    });
    /* One Play per world, both entering the SAME unified
     * session: the link target is the first turn's page, and
     * the click first writes the plan that mixes the rest. */
    Array.prototype.slice.call(solve.querySelectorAll('.choose-world'))
      .forEach(function (link) {
        var theme = link.classList.contains('mermaids') ? 'mermaids' : 'cars';
        link.setAttribute('href', enabled.numbers
          ? mathPage + '?theme=' + theme : wordLink);
        link.addEventListener('click', function () {
          if (!SS) return;
          SS.begin({
            subjects: enabled,
            mathPage: mathPage,
            theme: theme,
            wordMode: firstWordMode
          });
        });
      });
  }

  function renderCards() {
    renderSolveCard();
    card('free-play').hidden = !(shows('explore') && config.modes.free);
  }

  /* The Grown-ups world choice themes this page and is the only
   * world offered on each card; there is no in-game switch. */
  doc.body.dataset.theme = config.theme === 'mermaids' ? 'mermaids' : 'cars';
  Array.prototype.slice.call(doc.querySelectorAll('.choose-world')).forEach(function (link) {
    var chosen = link.classList.contains(doc.body.dataset.theme);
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
