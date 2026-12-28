/* Product feature flags — the single source of truth for
 * not-yet-launched features. Every flag defaults to false, and a
 * flag turns on in the product only as an explicit, reviewed
 * change to this file. Nothing at runtime writes these values,
 * and no storage key or URL overrides them in the product.
 *
 * wordQuest: Word Solve (word-quest.html), a first-class Solve
 * page behind this flag. While false, the game is unreachable
 * from any product UI: games.html shows no Word Solve card
 * (word-quest-card.js consults this flag) and the page itself
 * boots only through a /test/ state link — a session-scoped
 * override held in memory on that page, never stored, dead
 * when the page closes. On /test/, games.html additionally
 * honours the same kind of session override
 * (#wordQuest=session) so the incorporated placement can be
 * previewed; the override is ignored on every other path,
 * where this flag is the only gate.
 */
(function (root) {
  'use strict';
  root.ProductFlags = {
    wordQuest: false
  };
})(typeof window === 'undefined' ? globalThis : window);
