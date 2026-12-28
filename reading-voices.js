/* Word Solve — the chant's voices.
 *
 * The chant's spoken repetitions alternate voices — girl, guy,
 * girl — the way Solve alternates its two recorded voices on
 * the answer (Matt, 2026-12-28: promoted from the alpha
 * experiment into the game itself). Every chant in the game
 * runs through here: the encounter chant, its stage-4
 * re-chants, the Hear again replay, and the naked word's
 * scaffold chant — they all share the controller's one chant
 * path, so they all alternate.
 *
 * Device speech has no canonical pair, so the two slots are
 * filled from speechSynthesis.getVoices() by name where the
 * device offers a recognisable female and a male voice; where
 * it does not, the slots fall back to the one voice at two
 * pitches. Which mode a chant actually used is reported
 * through deps.report (window.ReadingQuest.chantVoices), so a
 * hearing test never has to guess which one it heard — the
 * fallback is named, never faked silently.
 *
 * The respelled sound spellings (kuh / ah / tuh) are NOT
 * touched: the respelling is the precision technique, because
 * browser synthesis has no IPA support.
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its live state to
 * create() once, at session setup. */
(function () {
  'use strict';

  var FEMALE_VOICE = /female|samantha|zira|aria|jenny|joanna|salli|kimberly|kendra|ivy|allison|ava|susan|serena|fiona|moira|tessa|veena|lekha|karen|catherine/i;
  var MALE_VOICE = /\bmale\b|david|daniel|alex|fred|tom|mark|guy|christopher|eric|brian|arthur|albert|bruce|james/i;

  function create(deps) {

    function chantVoices() {
      var synth = deps.synth();
      var pick = { mode: 'pitch', girl: null, guy: null };
      if (!synth) { pick.mode = 'none'; return pick; }
      if (typeof synth.getVoices !== 'function') return pick; // pitch slots
      var voices = synth.getVoices() || [];
      var en = voices.filter(function (v) { return /^en([-_]|$)/i.test(v.lang || ''); });
      var pool = en.length ? en : voices;
      pool.forEach(function (v) {
        var name = v.name || '';
        if (!pick.girl && FEMALE_VOICE.test(name) && !MALE_VOICE.test(name)) pick.girl = v;
        else if (!pick.guy && MALE_VOICE.test(name) && !/female/i.test(name)) pick.guy = v;
      });
      if (pick.girl && pick.guy) pick.mode = 'named';
      return pick;
    }

    /* Speak the chant's parts one after another, alternating
     * the two voice slots; onend fires once, after the last
     * part. The chain honours the page's one speech stopper the
     * same way the plain chant does: a stale token stays silent. */
    function speakChant(token, parts, onend, onstart) {
      var synth = deps.synth();
      var pick = chantVoices();
      deps.report({ mode: pick.mode,
        girl: pick.girl ? pick.girl.name : null,
        guy: pick.guy ? pick.guy.name : null });
      if (!synth || !deps.soundOn() || pick.mode === 'none') {
        if (onstart) onstart();
        if (onend) onend();
        return;
      }
      var i = 0, begun = false;
      function next() {
        if (token !== deps.chantToken()) return; // stopped: stay silent
        if (i >= parts.length) { if (onend) onend(); return; }
        var partIndex = i;
        i++;
        var slot = partIndex % 2; // girl, guy, girl
        var u = new SpeechSynthesisUtterance(parts[partIndex]);
        u.rate = 0.95;
        if (pick.mode === 'named') u.voice = slot ? pick.guy : pick.girl;
        else u.pitch = slot ? 0.85 : 1.15;
        u.onstart = function () {
          if (!begun) { begun = true; if (onstart) onstart(); }
        };
        var advanced = false;
        function advance() {
          if (advanced) return;
          advanced = true;
          /* The first part ending before it ever started is the
           * browser's hold being cancelled by the watchdog: the
           * chain dies here and the pending-chant path owns the
           * replay, exactly as in the plain flow. */
          if (!begun && partIndex === 0) return;
          next();
        }
        u.onend = advance;
        u.onerror = advance;
        synth.speak(u);
      }
      next();
    }

    return { speakChant: speakChant };
  }

  window.ReadingVoices = { create: create };
})();
