/* Quest Sounds — the shared little sounds (WebAudio, no files)
 * of the two Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 2).
 *
 * What lives here, single-source: blip (the one oscillator
 * primitive) and the six one-liners built on it — popSound,
 * boomSound, whooshSound, cheerSound, bigCheerSound,
 * treasureSound. These were byte-identical in both controllers.
 *
 * The quest-audio transport arrives via ONE deps accessor:
 * deps.audio() returns the quest's stable transport bundle
 * { questAudio, ensureAudioCtx, isSoundOn }, captured once per
 * controller next to its QuestAudio.create. Nothing else about
 * the controller is visible to this module. Calling
 * audio.ensureAudioCtx() is the pre-extraction
 * ensureAudioCtx() call: that function is the QuestAudio
 * factory's own closure (it ignores `this`), and the alias the
 * controllers held was the same function object.
 *
 * Sound keys: these seven functions contain no aq-/cq- storage
 * or claim key at all — they are oscillator sounds over the
 * shared audio context, so there is no per-quest key behaviour
 * to parameterise and none is invented here. The documented
 * aq/cq song-key cross-wiring lives in the keyed song/jingle
 * functions, which stay exactly where they were (controllers /
 * quest-audio.js) and are not touched by this extraction:
 * parameterise a real difference, never 'correct' one.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * frequencies, durations, volumes and timers. One gate has
 * been added since (Matt, 2026-12-28): while the Power
 * lesson's song is dominant (the transport's powerSounding),
 * blip and whooshSound do not start — the lesson's song
 * outranks the little sounds, and outside the song nothing
 * changes. A change here
 * lands in both quests at once; the twin-parity registry
 * declares these functions shared (hash-pinned in
 * quest-sounds.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestSounds(deps) {
    /* ---------- little sounds (WebAudio, no files) ---------- */
    function blip(freq, dur, type, vol) {
      var audio = deps.audio();
      if (!audio.isSoundOn()) return;
      /* The Power lesson's song is dominant (Matt, 2026-12-28):
       * while a piece or the full song sounds, the little
       * sounds do not start at all — the gate reads the
       * transport's one dominance predicate, so every blip-
       * built sound (pop, boom, cheer, treasure) is spared
       * the song the same way, and outside the song nothing
       * changes. */
      if (audio.questAudio.powerSounding && audio.questAudio.powerSounding()) return;
      try {
        audio.questAudio.state.audioCtx = audio.ensureAudioCtx(); if (!audio.questAudio.state.audioCtx) return;
        if (audio.questAudio.state.audioCtx.state === 'suspended') audio.questAudio.state.audioCtx.resume();
        var o = audio.questAudio.state.audioCtx.createOscillator(), g = audio.questAudio.state.audioCtx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.08, audio.questAudio.state.audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.questAudio.state.audioCtx.currentTime + dur);
        o.connect(g).connect(audio.questAudio.state.audioCtx.destination);
        o.start(); o.stop(audio.questAudio.state.audioCtx.currentTime + dur);
      } catch (e) {}
    }
    function popSound() { blip(520, 0.12, 'triangle', 0.09); setTimeout(function () { blip(760, 0.14, 'triangle', 0.07); }, 90); }
    function boomSound() { blip(170, 0.3, 'sine', 0.12); setTimeout(function () { blip(95, 0.35, 'sine', 0.12); }, 110); popSound(); }
    /* A rising whoosh as the objects leave — the sound of the flight. */
    function whooshSound() {
      var audio = deps.audio();
      if (!audio.isSoundOn()) return;
      /* Dominant-song gate, as in blip above: the flight's
       * whoosh is a move sound, and the song outranks it. */
      if (audio.questAudio.powerSounding && audio.questAudio.powerSounding()) return;
      try {
        var ctx = audio.ensureAudioCtx(); if (!ctx) return;
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(280, ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.45);
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        o.connect(g).connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.55);
      } catch (e) {}
    }
    function cheerSound() { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { blip(f, 0.25, 'sine', 0.1); }, i * 130); }); }
    /* v2: the instant fanfare for a correct guess — the cheer twice
     * (three times for the earliest guesses), so the moment the ✓ is
     * tapped the room hears the win before anything has moved. */
    function bigCheerSound(proportion) {
      cheerSound();
      setTimeout(cheerSound, 260);
      if (proportion >= 0.75) setTimeout(cheerSound, 520);
    }

    /* The super win sounds like nothing else in the game: a low unlock
     * click, then a rising run that climbs PAST the ordinary cheer
     * (which tops out at 1047) to a sparkle at the top. The ordinary
     * cheer arpeggio is deliberately not repeated here — one distinct
     * tune for one distinct win, instead of the same tune four times. */
    function treasureSound() {
      blip(220, 0.12, 'triangle', 0.12);
      [330, 392, 523, 659, 784, 1047, 1319].forEach(function (f, i) {
        setTimeout(function () { blip(f, 0.22, 'sine', 0.1); }, 120 + i * 90);
      });
      setTimeout(function () { blip(1568, 0.3, 'sine', 0.06); }, 120 + 7 * 90);
      // Second phrase, after the lid is open: a bright chord together,
      // then one last high sparkle — the sound builds instead of stopping.
      setTimeout(function () { blip(523, 0.3, 'sine', 0.1); blip(659, 0.3, 'sine', 0.1); blip(784, 0.3, 'sine', 0.1); blip(1047, 0.35, 'sine', 0.08); }, 900);
      setTimeout(function () { blip(1760, 0.35, 'sine', 0.06); }, 1250);
    }

    return {
      blip: blip,
      popSound: popSound,
      boomSound: boomSound,
      whooshSound: whooshSound,
      cheerSound: cheerSound,
      bigCheerSound: bigCheerSound,
      treasureSound: treasureSound
    };
  }

  var api = { create: createQuestSounds };
  root.QuestSounds = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
