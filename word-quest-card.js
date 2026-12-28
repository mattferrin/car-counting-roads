/* Word Quest card for the game list (games.html).
 *
 * Word Quest is part of Solve: Solve is the subject-neutral
 * find-the-missing-piece mode, and words are one subject of it
 * alongside maths. This script adds the game's Solve card to the
 * Solve group on the game list — but only when the `wordQuest`
 * product flag (product-flags.js) is on. The flag is off, so in
 * the product this script does nothing at all and the rendered
 * game list is exactly the page as it ships today: no card, no
 * link to the prototype.
 *
 * Session override (preview only): on /test/ paths, a fragment of
 * #wordQuest=session turns the card on for this page view only.
 * The override is a local variable's worth of state — nothing is
 * written to any storage, it dies with the page, and it is
 * ignored on every non-/test/ path, where the product flag is
 * the only gate. This is how the placement state link on the
 * prototype page shows the real game list with the card in
 * place.
 */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;

  function sessionOverride() {
    var pathname = root.location.pathname || '';
    if (!/^\/test\//.test(pathname)) return false;
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return false;
    try {
      return new URLSearchParams(hash.slice(1)).get('wordQuest') === 'session';
    } catch (e) { return false; }
  }

  function environment() {
    return /^\/test\//.test(root.location.pathname || '') ? '/test/' : '/';
  }

  /* Direct entry: a validated /test/ session override is a
   * state link, and state links are direct entry — the picker
   * is a post-Play page, and adult-nav bounces a fresh arrival
   * that never passed Play. So an override arrival records
   * entry for this session exactly as the gate's Play forward
   * does (the registered mathachoo:entered:<env> marker, in
   * session storage only; it dies with the tab). The marker is
   * never set when the product flag is what turned the card
   * on: real entry is then Play's own business, as today. */
  function markSessionEntered() {
    try {
      root.sessionStorage.setItem('mathachoo:entered:' + environment(), '1');
    } catch (e) {}
  }

  var viaOverride = sessionOverride();
  var productFlag = root.ProductFlags;
  if (!viaOverride && !(productFlag && productFlag.wordQuest)) return;
  if (viaOverride) markSessionEntered();

  /* The card is a Solve card, so it follows the Solve cards'
   * visibility rule: guided challenges off means no Solve cards. */
  var QP = root.QuestProfiles;
  if (QP) {
    var config = QP.loadConfig(root.location.pathname).config;
    if (config.needsResolution || !config.modes.guided) return;
  }

  var games = doc.querySelector('.choose-games');
  if (!games || games.querySelector('[data-card="word-quest"]')) return;

  /* Category reflection: the Parental Settings category
   * switches (word-quest-settings.js) keep their state in the
   * session settings record; an off category is ABSENT from
   * the game list, never greyed. Numbers off hides the maths
   * Solve cards (a class the stylesheet keys on, so the cards
   * stay hidden whatever games.js does with their hidden
   * attribute); Words off means this card is never added. Both
   * off leaves Explore alone. No record — the common case
   * outside a settings visit — means both on. */
  function settingsKey() { return 'word-quest:settings'; }
  function categoryState() {
    try {
      var raw = root.sessionStorage.getItem(settingsKey());
      if (!raw) return { numbers: true, words: false };
      var cats = JSON.parse(raw).categories || {};
      return { numbers: cats.numbers !== false, words: cats.words === true };
    } catch (e) { return { numbers: true, words: false }; }
  }
  var cats = categoryState();
  /* Words defaults OFF in flag-on sessions (Matt, 2026-12-28): a
   * parent turns it on deliberately in Parental Settings. The
   * session override is a state link, and state links seed the
   * state they need — with no settings record yet, an override
   * arrival previews the card exactly as before; an existing
   * record is the parent's deliberate state and always wins. */
  if (viaOverride && !root.sessionStorage.getItem(settingsKey())) {
    cats.words = true;
  }
  if (!cats.numbers) games.classList.add('wq-numbers-off');

  var LINK = 'word-quest.html' +
    '#v=1&kind=reading&scenario=fresh';
  var card = null;
  if (cats.words) {
  card = doc.createElement('article');
  card.className = 'choose-game';
  card.setAttribute('data-card', 'word-quest');
  /* The letters' x/y centre them on their rendered INK, not on
   * the text box: getBBox() overstates a lowercase letter's box
   * (for this font it reaches ~10 units above the visible ink),
   * so the box-centred placement the digits use left the letters
   * sitting ~10 units low in their circles — the digits' ink
   * fills their box, the letters' does not. The values below
   * come from canvas-rasterised ink bounding boxes of the actual
   * glyphs (ink centre on circle centre, both axes, within
   * ~0.1 units); if the font or the letters change, re-measure
   * the ink, do not re-derive from getBBox. */
  card.innerHTML =
    '<svg class="card-art" viewBox="0 0 360 220" ' +
    'preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    '<circle cx="100" cy="110" r="100" fill="#eff3f9" stroke="#ffffff" stroke-width="5"/>' +
    '<circle cx="260" cy="110" r="100" fill="#faf0e9" stroke="#ffffff" stroke-width="5"/>' +
    '<text x="97.8" y="144" font-size="128" font-weight="800" ' +
    'text-anchor="middle" fill="#b9cfe2">a</text>' +
    '<text x="259.5" y="144" font-size="128" font-weight="800" ' +
    'text-anchor="middle" fill="#e2c9b4">c</text></svg>' +
    '<h2>Solve <span class="wq-exp-tag">Experimental</span></h2>' +
    '<p>Listen to the chant, then find the letter.</p>' +
    '<div class="choose-worlds">' +
    '<a class="choose-world cars" href="' + LINK + '">' +
    '<svg viewBox="0 0 44 26" width="46" height="28" aria-hidden="true">' +
    '<use href="#car-gold"/></svg><span>Play</span>' +
    '<span class="choose-play" aria-hidden="true"></span></a>' +
    '<a class="choose-world mermaids" href="' + LINK + '">' +
    '<img src="art/classic-e-mermaid.png?v=1" width="46" height="28" ' +
    'style="width:46px;height:28px;object-fit:contain" alt="">' +
    '<span>Play</span><span class="choose-play" aria-hidden="true"></span></a>' +
    '</div>';

  /* Inside the Solve group: immediately after the last Solve
   * card (cancellation-quest), before the free-play Explore
   * card. */
  var cancellation = games.querySelector('[data-card="cancellation-quest"]');
  var freePlay = games.querySelector('[data-card="free-play"]');
  if (cancellation && cancellation.nextSibling) {
    games.insertBefore(card, cancellation.nextSibling);
  } else if (freePlay) {
    games.insertBefore(card, freePlay);
  } else {
    games.appendChild(card);
  }
  }

  /* Circle glyphs: ONE treatment for every Solve card (Matt's
   * ruling). This card shows letters in its circles, so the
   * maths Solve cards show NUMBERS in the equivalent circles —
   * same circles, same glyph colour per circle fill, optically
   * centred. The digit lift below (baseline below circle
   * centre, as a fraction of font size) is tuned from rendered
   * measurements, not eyeballed, and the browser verification
   * re-measures it; the letters use their own ink-centred
   * placement (see the note at the card markup — a digit's ink
   * fills its measured box, a lowercase letter's does not).
   * This runs only when this script runs — flag on or the
   * /test/ session override — so the flag-off game list keeps
   * exactly the card art it ships today, and the maths cards'
   * own markup is never edited. */
  var GLYPH_FILL = { '#eff3f9': '#b9cfe2', '#faf0e9': '#e2c9b4' };
  var DIGIT_LIFT = 0.344; // of font size, below the circle centre
  function addNumberGlyphs(cardEl, numbers) {
    var svg = cardEl.querySelector('svg.card-art');
    if (!svg || svg.querySelector('.card-art-glyph')) return;
    var circles = svg.querySelectorAll('circle');
    numbers.forEach(function (ch, i) {
      var c = circles[i];
      if (!c) return;
      var fs = Math.round(Number(c.getAttribute('r')) * 1.28);
      var t = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', c.getAttribute('cx'));
      t.setAttribute('y', String(Number(c.getAttribute('cy')) +
        Math.round(DIGIT_LIFT * fs * 10) / 10));
      t.setAttribute('font-size', String(fs));
      t.setAttribute('font-weight', '800');
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('fill', GLYPH_FILL[c.getAttribute('fill')] || '#b9cfe2');
      t.setAttribute('class', 'card-art-glyph');
      t.textContent = ch;
      svg.appendChild(t);
    });
  }
  if (cats.numbers) {
    addNumberGlyphs(games.querySelector('[data-card="addition-quest"]'),
      ['2', '3']);
    addNumberGlyphs(games.querySelector('[data-card="cancellation-quest"]'),
      ['5', '2']);
  }

  /* The Grown-ups world choice themes the card exactly as
   * games.js themes the cards it ships: only the chosen world
   * is offered, and it carries the default ring. */
  if (card) {
    var theme = doc.body.dataset.theme === 'mermaids' ? 'mermaids' : 'cars';
    Array.prototype.slice.call(card.querySelectorAll('.choose-world'))
      .forEach(function (link) {
        var chosen = link.classList.contains(theme);
        link.hidden = !chosen;
        link.classList.toggle('is-default', chosen);
        link.setAttribute('aria-label', 'Play Solve — words');
      });
  }
})(typeof window === 'undefined' ? globalThis : window);
