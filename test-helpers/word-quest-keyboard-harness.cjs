'use strict';
/* Word Solve keyboard suites — the shared boot (extracted
 * from word-quest-keyboard.test.cjs, 2027-01-02, when the
 * digraph drives split into their own suite at the size
 * cap): the page's script list read from the repo root,
 * a plain boot, and the clip-recording boot whose clips
 * play the instant they start, in order. One home for the
 * boot so the suites never carry copies. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(ROOT, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];
const kbSrc = fs.readFileSync(path.join(ROOT, 'reading-keyboard.js'), 'utf8');
const submitSrc = fs.readFileSync(path.join(ROOT, 'reading-submit.js'), 'utf8');
const wqCss = fs.readFileSync(path.join(ROOT, 'word-quest.css'), 'utf8');

function boot(url, plain) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: !plain });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}

/* Boot with a WebAudio + fetch stub whose clips play the
 * instant they start, recording every clip that sounds, in
 * order — the chant suite's harness, carried here for the
 * uniform key-tap pins below. */
function bootClips(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const played = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { played.push('device:' + u.text); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return [{ name: 'Samantha', lang: 'en-US' },
      { name: 'Daniel', lang: 'en-GB' }]; }
  };
  w.fetch = (fetchUrl) => {
    const ab = new ArrayBuffer(16);
    ab.__url = fetchUrl;
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = function () { return Promise.resolve(); };
  w.AudioContext.prototype.decodeAudioData = function (ab) {
    return Promise.resolve({ duration: 0.4, __url: ab.__url });
  };
  w.AudioContext.prototype.createBufferSource = function () {
    return { buffer: null,
      connect() {}, disconnect() {},
      start() { played.push(this.buffer.__url); if (this.onended) this.onended(); },
      stop() {} };
  };
  for (const src of scripts) w.eval(src);
  return { dom, played };
}
async function until(fn, what) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > 5000) throw new Error('until: timed out — ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
function start(dom) { return dom.window.document; }
function liveLetters(doc) {
  return [...doc.querySelectorAll('.wq-key-live')]
    .map((b) => b.dataset.letter).sort().join('');
}
function keyByLetter(doc, letter) {
  return doc.querySelector(`#keyboard [data-letter="${letter}"]`);
}

module.exports = { html, scripts, controllerSrc, kbSrc,
  submitSrc, wqCss, boot, bootClips, until, start,
  liveLetters, keyByLetter };
