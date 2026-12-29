/* Solve sound toggle — one source for the Solve subject
 * pages (word-quest.js, count-quest.js): the app's
 * sound-button contract (aria-pressed, the lt sound icons),
 * session-only state (nothing is stored), and the mute
 * duties a click performs — stop the page's voices and
 * cancel the celebration's audio, so the jingles stop with
 * everything else. The hosting controller passes its button
 * and its live voices/party through accessors, the
 * QuestAudio.create deps pattern the quest factories use,
 * because both are created after this block runs. */
(function (root) {
  'use strict';

  function create(deps) {
    var soundOn = true;
    function update() {
      var btn = deps.button();
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(soundOn));
      btn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
      var use = btn.querySelector('use');
      if (use) use.setAttribute('href',
        soundOn ? '#lt-controls-sound-on' : '#lt-controls-sound-off');
    }
    var btn = deps.button();
    if (btn) btn.addEventListener('click', function () {
      soundOn = !soundOn;
      if (!soundOn) {
        var voices = deps.voices();
        if (voices && voices.stop) voices.stop();
        deps.party().cancelAudio(); // the jingles stop with everything else
      }
      update();
    });
    return { on: function () { return soundOn; }, update: update };
  }

  root.SolveSound = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
