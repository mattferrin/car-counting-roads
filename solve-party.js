/* Solve party + exit duties — one source for the Solve
 * subject pages (word-quest.js, count-quest.js): the shared
 * QuestCelebration binding (word-quest-celebration.js) over
 * the pages' common chrome, and the exit stop-duties at the
 * pagehide / visibilitychange choke point — stop the speech,
 * cancel the celebration's audio — so nothing sounds from a
 * page the player has left. The hosting controller passes
 * its three celebration elements, its sound state and its
 * own stopSpeech (the token discipline stays the page's);
 * the theme and reduced-motion readers are the same on
 * every Solve page and live here. */
(function (root) {
  'use strict';

  function currentTheme() {
    return root.document.body.dataset.theme === 'mermaids'
      ? 'mermaids' : 'cars';
  }
  function reducedMotion() {
    return !!(root.matchMedia &&
      root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function create(deps) {
    var party = root.WordQuestCelebration.create({
      banner: deps.banner, cheer: deps.cheer, next: deps.next,
      soundOn: deps.soundOn,
      theme: currentTheme, reducedMotion: reducedMotion
    });
    root.addEventListener('pagehide', function () {
      deps.stopSpeech();
      party.cancelAudio();
    });
    root.document.addEventListener('visibilitychange', function () {
      if (root.document.hidden) { deps.stopSpeech(); party.cancelAudio(); }
    });
    return { party: party, currentTheme: currentTheme,
      reducedMotion: reducedMotion,
      hideCelebration: function () { party.cancel(); } };
  }

  root.SolveParty = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
