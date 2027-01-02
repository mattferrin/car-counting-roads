'use strict';
/* Word Solve decoding harness — the word page's real
 * script stack, in the decode suite's own order, with its
 * recording speech synthesiser. Extracted from
 * reading-decode.test.cjs (2027-01-02, at the size cap,
 * the keyboard/framing harness pattern); the drives and
 * their contracts live in the suite, the boot lives here. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

/* ---- the page and its state links ---- */
const html = fs.readFileSync(path.join(__dirname, '..', 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-guide.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'answer-band.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));

function boot(url, rngValue, spoken) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  if (spoken) {
    // A recording speech synthesiser: every spoken line lands
    // in `spoken`, so a test can prove a tap said NOTHING.
    // Utterances end as soon as they are spoken, so chained
    // speech (the reward chant) runs to completion.
    dom.window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    dom.window.speechSynthesis = {
      speak: function (u) {
        spoken.push(u.text);
        if (u.onstart) u.onstart();
        if (u.onend) u.onend();
      },
      cancel: function () {},
      getVoices: function () { return []; },
      addEventListener: function () {},
    };
  }
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) {
  // No start gate: booting the page IS starting the game.
  return dom.window.document;
}

module.exports = { boot, start };
