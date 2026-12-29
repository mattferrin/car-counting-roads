/* Word Solve — the chant channel's letter-clip half, split
 * from reading-voices.js at the size cap (2026-12-29): the
 * per-key speech and the stage-4 blend, as plans over the
 * channel's plan machinery, handed in at create() — the
 * loader, the manifests and the voice resolution stay the
 * channel's own, so a plan built here resolves exactly
 * like a chant's. Loaded before reading-voices.js, like
 * reading-voice-warm.js. */
(function () {
  'use strict';

  /* The per-key speech, on the clip channel's plan machinery:
   * a letter SOUND (decoding's key taps) or NAME (encoding's
   * minor-key taps, wrong-pick feedback) as a one-clip plan.
   * The letter manifest is the only authority: an unvouched
   * key is silent, device speech never substituted. Voices
   * alternate across taps unless the caller pins one. */
  function createLetterChannel(shared) {
    function letterRegistry() {
      return window.ReadingLetterClips || null;
    }
    var letterLeadGirl = true;
    function speakLetter(token, kind, key, voice, onend, onstart) {
      var reg = letterRegistry();
      var table = reg && (kind === 'sound' ? reg.sounds : reg.names);
      if (!table || !table[key]) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        shared.visualChant(onend, onstart);
        return;
      }
      var v = voice;
      if (!v) {
        v = letterLeadGirl ? 'girl' : 'boy';
        letterLeadGirl = !letterLeadGirl;
      }
      shared.startClipChant(token,
        [[v, 'letter-' + kind + '-' + key, 'phrase']], onend, onstart);
    }
    /* The stage-4 blend, as clips: each unit's sound clip in
     * turn (unvouched sounds skipped in silence), then the
     * whole word in the opposite voice from the lead. */
    function speakBlend(token, wordObj, onend, onstart) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry) { shared.visualChant(onend, onstart); return; }
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        shared.visualChant(onend, onstart);
        return;
      }
      var lreg = letterRegistry();
      var lead = letterLeadGirl ? 'girl' : 'boy';
      letterLeadGirl = !letterLeadGirl;
      var other = lead === 'girl' ? 'boy' : 'girl';
      var plan = [];
      (wordObj.units || []).forEach(function (u, i) {
        if (lreg && lreg.sounds && lreg.sounds[u.sound]) {
          plan.push([i % 2 === 0 ? lead : other,
            'letter-sound-' + u.sound, 'phrase']);
        }
      });
      plan.push([other, wordObj.id, 'whole']);
      shared.startClipChant(token, plan, onend, onstart);
    }
    return { speakLetter: speakLetter, speakBlend: speakBlend };
  }

  window.ReadingLetterChannel = { create: createLetterChannel };
})();
