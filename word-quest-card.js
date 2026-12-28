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

  var LINK = 'reading-quest/reading-quest.html' +
    '#v=1&kind=reading&scenario=fresh';
  var card = doc.createElement('article');
  card.className = 'choose-game';
  card.setAttribute('data-card', 'word-quest');
  card.innerHTML =
    '<svg class="card-art" viewBox="0 0 360 220" ' +
    'preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    '<circle cx="100" cy="110" r="100" fill="#eff3f9" stroke="#ffffff" stroke-width="5"/>' +
    '<circle cx="260" cy="110" r="100" fill="#faf0e9" stroke="#ffffff" stroke-width="5"/>' +
    '<text x="100" y="152" font-size="128" font-weight="800" ' +
    'text-anchor="middle" fill="#b9cfe2">a</text>' +
    '<text x="260" y="152" font-size="128" font-weight="800" ' +
    'text-anchor="middle" fill="#e2c9b4">c</text></svg>' +
    '<h2>Solve</h2>' +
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

  /* The Grown-ups world choice themes the card exactly as
   * games.js themes the cards it ships: only the chosen world
   * is offered, and it carries the default ring. */
  var theme = doc.body.dataset.theme === 'mermaids' ? 'mermaids' : 'cars';
  Array.prototype.slice.call(card.querySelectorAll('.choose-world'))
    .forEach(function (link) {
      var chosen = link.classList.contains(theme);
      link.hidden = !chosen;
      link.classList.toggle('is-default', chosen);
      link.setAttribute('aria-label', 'Play Solve — words');
    });
})(typeof window === 'undefined' ? globalThis : window);
