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
    /* The shared audio layer's verdict on the CURRENT
     * exercise's sound: true when that sound failed or is
     * unavailable. The judgement itself (which sounds are
     * essential to an exercise, judged at deal time and
     * re-judged at every transition) belongs to the audio
     * layer; this slot is the ONE place it lands, so every
     * consumer reads the same derived state and no page
     * grows a second detector. Until the audio layer wires
     * its signal here, the slot simply stays false and the
     * derivation below is the user's mute alone. */
    var soundFailed = false;
    var subscribers = [];
    function notify() {
      subscribers.forEach(function (fn) {
        try { fn(); } catch (e) { /* a consumer's render never breaks the toggle */ }
      });
    }
    function update() {
      var btn = deps.button();
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(soundOn));
      /* The icon paints the EFFECTIVE state (the arrival
       * controls' muted rendering, one derivation): when the
       * current exercise's sound has failed, the corner
       * shows muted too, though the user's own setting —
       * aria-pressed — is untouched. */
      var effective = soundOn && !soundFailed;
      btn.setAttribute('aria-label', effective ? 'Sound on' : 'Sound off');
      var use = btn.querySelector('use');
      if (use) use.setAttribute('href',
        effective ? '#lt-controls-sound-on' : '#lt-controls-sound-off');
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
      notify();
    });
    return {
      on: function () { return soundOn; }, update: update,
      /* effectiveMuted — the ONE shared derived state the
       * arrival controls (solve-framing.js) key their muted
       * rendering on: the user muted, OR the current
       * exercise's sound failed/unavailable. Never the raw
       * mute flag alone. */
      effectiveMuted: function () { return !soundOn || soundFailed; },
      setSoundFailed: function (on) {
        var next = !!on;
        if (next === soundFailed) return;
        soundFailed = next;
        update();
        notify();
      },
      soundFailed: function () { return soundFailed; },
      subscribe: function (fn) { subscribers.push(fn); }
    };
  }

  root.SolveSound = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
