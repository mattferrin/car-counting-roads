/* Count Solve — the DECODING PROMPT's voice, composed
 * over counting-voices' session machinery (passed in as
 * env, the makeResponses pattern): "Tap" + the number's
 * name, spoken as it is written (Matt, 2026-12-31) —
 * two beats, and cbs.onPart names each beat AS IT
 * SOUNDS ('tap', then 'name'), so the controller can
 * glow each written part while its word is spoken;
 * done fires when the prompt has sounded, at once when
 * it cannot, and at once when a newer utterance cuts
 * it (speakName's contract).
 * The word "Tap" is a phrase clip ('tap'), the praise
 * pair's own kind of asset. NO such clip exists yet in
 * either voice: until a vouched tap.mp3 lands in
 * audio/{boy,girl}/, the load latches its genuine miss
 * and the first beat COLLAPSES — the prompt speaks the
 * name alone, glows the numeral alone, and pretends to
 * no word it has no recording for (canonical-or-silent,
 * exactly). The day the clip lands, the beat sounds
 * with no code change; adding 'tap' to loadEssential's
 * probe belongs to that asset change, not this one, so
 * a missing prompt word can never fail an encounter's
 * sound verdict in the meantime. The phrase is warmed
 * with the sprites (warmTap) so a landed clip is in
 * hand before the first prompt needs it.
 * Split from counting-voices.js at the size cap
 * (2027-01-01), its speakPrompt verbatim. */
(function (root) {
  'use strict';

  function create(env) {
    var transport = env.transport;

    function speakPrompt(token, value, voice, cbs) {
      var s = env.beginUtterance();
      cbs = cbs || {};
      var finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        if (cbs.done) cbs.done();
      }
      if (!env.capable() || !transport.spriteReady(voice)) { finish(); return; }
      env.ensureCtx();
      transport.loadPhrase(voice, 'tap').then(function (tapBuf) {
        if (!env.alive(s, token)) { finish(); return; }
        var name = function () {
          if (!env.alive(s, token)) { finish(); return; }
          if (!transport.spriteReady(voice)) { finish(); return; }
          env.playBuffer(token, env.slice(voice, value), function () {
            if (cbs.onPart) cbs.onPart('name');
          }).then(finish);
        };
        if (tapBuf) {
          env.playBuffer(token, tapBuf, function () {
            if (cbs.onPart) cbs.onPart('tap');
          }).then(name);
        } else name();
      });
    }

    /* The prompt's word, warmed alongside the sprites:
     * fire-and-forget — a miss latches quietly in the
     * phrase cache and the first beat stays collapsed. */
    function warmTap() {
      transport.loadPhrase('boy', 'tap');
      transport.loadPhrase('girl', 'tap');
    }

    return { speakPrompt: speakPrompt, warmTap: warmTap };
  }

  root.CountingPromptVoice = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CountingPromptVoice;
})(typeof window === 'undefined' ? globalThis : window);
