/* Word Solve — the chant channel's warming half, split from
 * reading-voices.js at the size cap (2026-12-29): fetch +
 * decode the rotation's active words' clips ahead of play —
 * never the whole bank: each word's whole-word clip, plus the
 * letter clips of its units' sounds (the chant's repeated
 * middle), in both voices — a single-voice sound in its one
 * voice. The loader and the manifest registry stay the
 * channel's own; the letter gate's sound authority is handed
 * in (soundVouched), so warming fetches nothing the gate
 * left silent, and its voice resolver (soundClipVoice) is
 * handed in the same way, so a boy-only sound warms only
 * the boy's clip — never a girl file that does not exist. */
(function () {
  'use strict';

  function createWarm(loadClip, registry, soundVouched, soundClipVoice) {
    return function warm(ids) {
      var reg = registry();
      if (!reg || !reg.clips) return;
      var words = window.ReadingWords;
      (ids || []).forEach(function (id) {
        if (!reg.clips[id]) return;
        ['girl', 'boy'].forEach(function (voice) {
          loadClip(voice, id, 'whole');
        });
        var w = words && words.wordById ? words.wordById(id) : null;
        if (!w) return;
        var seen = {};
        (w.units || []).forEach(function (u) {
          if (seen[u.sound] || !soundVouched(u.sound)) return;
          seen[u.sound] = true;
          var warmed = {};
          ['girl', 'boy'].forEach(function (voice) {
            var v = soundClipVoice
              ? soundClipVoice(u.sound, voice) : voice;
            if (warmed[v]) return;
            warmed[v] = true;
            loadClip(v, 'letter-sound-' + u.sound, 'phrase');
          });
        });
      });
    };
  }

  window.ReadingVoiceWarm = { create: createWarm };
})();
