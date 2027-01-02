'use strict';
/* The Count suites' ONE span boot (extracted when the
 * calculator-box suite's copy of the staged-entry suite's
 * boot tripped the duplication ratchet — copies removed,
 * never baselined): boot count-quest.html in jsdom with a
 * parent-set counting span, the settings the Parental
 * Settings UI can write (dual-range 0–100), and hand back
 * the page plus the suites' shared selectors. Suites that
 * need fake audio boot their own way (count-fake-audio). */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'count-quest.html'), 'utf8');
const files = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js'];
const scripts = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));

function bootSpan(span, scenario) {
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' +
      (scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  files.forEach((f, i) => {
    dom.window.eval(scripts[i]);
    if (f === 'word-quest-settings.js') {
      const d = { minSounds: 3, maxSounds: 3,
        decoding: { minSounds: 3, maxSounds: 3 },
        categories: { arithmetic: true, words: false, counting: true },
        operations: { decoding: true, encoding: true },
        sync: { arithmetic: false, words: false, counting: false },
        numbersRanges: null,
        counting: { encoding: span, decoding: span },
        countOperations: { encoding: true, decoding: false } };
      dom.window.WordQuestSettings.read = () => d;
    }
  });
  return dom;
}
function key(doc, d) { return doc.querySelector(`#digit-pad [data-digit="${d}"]`); }
function act(doc, a) { return doc.querySelector(`#digit-pad [data-action="${a}"]`); }

module.exports = { bootSpan, key, act, html, files, scripts };
