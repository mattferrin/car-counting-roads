/* Word Solve — the chant channel's letter-clip half, split
 * from reading-voices.js at the size cap (2026-12-29): the
 * per-key speech and the stage-4 blend, as plans over the
 * channel's plan machinery, handed in at create() — the
 * loader, the manifests and the voice resolution stay the
 * channel's own, so a plan built here resolves exactly
 * like a chant's. Loaded before reading-voices.js, like
 * reading-voice-warm.js.
 *
 * The unification rules this half lives by (2026-12-29):
 * the vouched gates are the plan builders' own
 * (reading-plans.js — soundVouched / nameVouched), never a
 * second read of the letter manifest; the blend is built
 * through the one alternating plan builder (buildPlan), so
 * its voices alternate by plan position like every other
 * plan's; and the lead comes from the channel's ONE
 * alternation state (shared.takeLead) — this half keeps no
 * flip-flop of its own. */
(function () {
  'use strict';

  /* The plan builders are the gates' and the builder's one
   * source; bound lazily, at call time, like the letter
   * manifest's own readers — this module loads before
   * reading-plans.js, and nothing speaks until the page
   * has booted. */
  function plans() { return window.ReadingPlans || null; }

  /* The per-key speech, on the clip channel's plan machinery:
   * a letter SOUND (decoding's key taps) or NAME (encoding's
   * minor-key taps, wrong-pick feedback) as a one-clip plan.
   * The letter manifest is the only authority, read through
   * the plan builders' gates: an unvouched key is silent,
   * device speech never substituted. Voices alternate across
   * taps unless the caller pins one. */
  function createLetterChannel(shared) {
    function canPlay() {
      return typeof fetch === 'function' &&
        !!(window.AudioContext || window.webkitAudioContext);
    }
    function speakLetter(token, kind, key, voice, onend, onstart) {
      var P = plans();
      var vouched = P && (kind === 'sound'
        ? P.soundVouched(key) : P.nameVouched(key));
      if (!vouched || !canPlay()) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      var v = voice || (shared.takeLead() ? 'girl' : 'boy');
      shared.startClipChant(token,
        [[v, 'letter-' + kind + '-' + key, 'phrase']], onend, onstart);
    }
    /* A whole word, as a one-clip plan (decoding's picture
     * taps: tapping a choice picture HEARS its word — the
     * preview's sound, never an answer). The word manifest
     * is the only authority, read through the plan builders'
     * own entry resolver — a bank word's entry, or the
     * rivals section for a non-bank rival (KITE, CITY: a
     * rival picture's tap must hear its word too) — and a
     * word without a verified entry is silent, device
     * speech never substituted. */
    function speakWord(token, wordId, onend, onstart) {
      var P = plans();
      var entry = P ? P.rivalEntry(shared.registry(), wordId) : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      var v = shared.takeLead() ? 'girl' : 'boy';
      shared.startClipChant(token, [[v, wordId, 'whole']],
        onend, onstart);
    }
    /* The stage-4 blend, as clips: each unit's sound clip in
     * turn (an unvouched sound earns no part — pushSoundMiddle
     * applies the gate), then the whole word, all through the
     * one plan builder, so the whole word takes the NEXT
     * alternating voice after the last sound, on even-unit
     * words too (the hand-rolled blend once pushed it in a
     * fixed voice and repeated the previous part's). */
    function speakBlend(token, wordObj, onend, onstart) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      var P = plans();
      if (!entry || !P || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      var plan = P.buildPlan(shared.takeLead(), function (push) {
        (wordObj.units || []).forEach(function (u) {
          P.pushSoundMiddle(push, u.sound, 1);
        });
        push(wordObj.id, 'whole');
      });
      shared.startClipChant(token, plan, onend, onstart);
    }
    return { speakLetter: speakLetter, speakBlend: speakBlend,
      speakWord: speakWord };
  }

  window.ReadingLetterChannel = { create: createLetterChannel };
})();
