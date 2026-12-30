/* Count Solve card for the game list (games.html).
 *
 * Count Solve is part of Solve: Solve is the subject-neutral
 * find-the-missing-piece mode, and counting is one subject of
 * it alongside arithmetic and words. This script adds the game's
 * Solve card to the Solve group on the game list when the
 * parent has turned a counting operation on in Parental
 * Settings. Counting is a category of its own and
 * its operations default OFF — a parent turns one on
 * deliberately — so with the persisted settings at their
 * defaults this script changes nothing at all and the
 * rendered game list is exactly the page as it ships without
 * counting: no card, no link.
 *
 * The fragment #countQuest=session (the Count Solve
 * placement state link) gates nothing; its one effect is the
 * direct-entry marker below, exactly as the Words fragment
 * behaves for word-quest-card.js.
 */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;

  function sessionLinkArrival() {
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return false;
    try {
      return new URLSearchParams(hash.slice(1)).get('countQuest') === 'session';
    } catch (e) { return false; }
  }

  function environment() {
    return /^\/test\//.test(root.location.pathname || '') ? '/test/' : '/';
  }

  /* Direct entry: a state-link arrival is direct entry — the
   * picker is a post-Play page, and adult-nav bounces a fresh
   * arrival that never passed Play. So an arrival carrying the
   * state-link fragment records entry for this session exactly
   * as the gate's Play forward does (the registered
   * mathachoo:entered:<env> marker, in session storage only; it
   * dies with the tab). Ordinary arrivals never set it: real
   * entry is Play's own business, as today. */
  function markSessionEntered() {
    try {
      root.sessionStorage.setItem('mathachoo:entered:' + environment(), '1');
    } catch (e) {}
  }

  if (sessionLinkArrival()) markSessionEntered();

  /* The card is a Solve card, so it follows the Solve cards'
   * visibility rule: guided challenges off means no Solve
   * cards. */
  var QP = root.QuestProfiles;
  if (QP) {
    var config = QP.loadConfig(root.location.pathname).config;
    if (config.needsResolution || !config.modes.guided) return;
  }

  var games = doc.querySelector('.choose-games');
  if (!games || games.querySelector('[data-card="count-quest"]')) return;

  /* Category reflection (word-quest-card.js's rule, shared):
   * the Parental Settings switches keep their state in the
   * parent configuration's wordQuest section, read here
   * through the one store (word-quest-settings.js); an off
   * operation is ABSENT from the game list, never greyed.
   * Counting is a category of its own: Counting off,
   * or both counting operations off, means this card is never
   * added. No section — the common case before a parent ever
   * opens settings — means the defaults: Counting on, both
   * counting operations off. */
  var store = root.WordQuestSettings;
  var state = { counting: true, encoding: false, decoding: false };
  if (store && store.read) {
    var r = store.read();
    state.counting = r.categories.counting !== false;
    state.encoding = !!(r.countOperations && r.countOperations.encoding);
    state.decoding = !!(r.countOperations && r.countOperations.decoding);
  }
  if (!state.counting || (!state.encoding && !state.decoding)) return;

  /* The world the Grown-ups choice left on this page (games.js
   * themes the list from the parent configuration before this
   * script runs): the card's copy names that world, and its
   * link carries it as the entry choice, exactly as games.js
   * carries the theme into the Solve Play links — a Mermaids
   * family must never tap Play and land among cars. */
  var theme = doc.body.dataset.theme === 'mermaids' ? 'mermaids' : 'cars';

  /* The card opens the operation the parent left on:
   * encoding's fresh link, or decoding's when encoding is
   * off. */
  var LINK = 'count-quest.html?theme=' + theme +
    '#v=1&kind=counting&scenario=' +
    (state.encoding ? 'fresh' : 'decode');
  var card = doc.createElement('article');
  card.className = 'choose-game';
  card.setAttribute('data-card', 'count-quest');
  /* The card art is the Solve cards' own treatment — two
   * circles, glyphs centred on their ink — with digits for
   * this subject, placed with the digit lift the picker
   * circles are measured with (word-quest-card.js: a digit's
   * ink fills its box; baseline 0.344 of font size below the
   * circle centre). */
  card.innerHTML =
    '<svg class="card-art" viewBox="0 0 360 220" ' +
    'preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    '<circle cx="100" cy="110" r="100" fill="#eff3f9" stroke="#ffffff" stroke-width="5"/>' +
    '<circle cx="260" cy="110" r="100" fill="#faf0e9" stroke="#ffffff" stroke-width="5"/>' +
    '<text x="100" y="154" font-size="128" font-weight="800" ' +
    'text-anchor="middle" fill="#b9cfe2">3</text>' +
    '<text x="260" y="154" font-size="128" font-weight="800" ' +
    'text-anchor="middle" fill="#e2c9b4">5</text></svg>' +
    '<h2>Solve <span class="wq-exp-tag">Experimental</span></h2>' +
    '<p>Count the ' + (theme === 'mermaids' ? 'mermaids' : 'cars') +
    ', then find the number.</p>' +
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

  /* Inside the Solve group: after the Word Solve card when it
   * stands, else after the last Solve card, before Explore. */
  var wordCard = games.querySelector('[data-card="word-quest"]');
  var cancellation = games.querySelector('[data-card="cancellation-quest"]');
  var freePlay = games.querySelector('[data-card="free-play"]');
  var anchor = wordCard || cancellation;
  if (anchor && anchor.nextSibling) {
    games.insertBefore(card, anchor.nextSibling);
  } else if (freePlay) {
    games.insertBefore(card, freePlay);
  } else {
    games.appendChild(card);
  }

  /* The Grown-ups world choice themes this card exactly as
   * games.js themes the cards it ships. */
  Array.prototype.slice.call(card.querySelectorAll('.choose-world'))
    .forEach(function (link) {
      var chosen = link.classList.contains(theme);
      link.hidden = !chosen;
      link.classList.toggle('is-default', chosen);
      link.setAttribute('aria-label', 'Play Solve — counting');
    });
})(typeof window === 'undefined' ? globalThis : window);
