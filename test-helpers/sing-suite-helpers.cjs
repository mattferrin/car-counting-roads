'use strict';
/* Shared drivers and probes for the Sing suites
 * (sing-control.test.cjs, sing-control-count.test.cjs,
 * sing-replay-identity.test.cjs): the Solve plan seed,
 * the until poll, the Sing face probes, the Word page
 * boot and the Count fake-audio source probes — one
 * source, so the face vocabulary (dataset state, icon
 * href, absence class) is stated once and a change to
 * it lands in every Sing suite at the same time. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { makeAudioKit } =
  require('./word-quest-framing-harness.cjs');
const { FakeAudioContext, fakeFetch, makeEndAllSpeech } =
  require('./count-fake-audio.cjs');
const readFile = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 9000)) throw new Error('until: ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
function planSeed(subject) {
  const plan = { v: 1, subjects: [subject], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: subject === 'words',
    countMode: 'encoding', countSnapshot: null, pendingCount: subject === 'counting',
    shapesSnapshot: null, pendingShapes: subject === 'shapes' };
  return JSON.stringify(plan);
}
const singOf = (doc) => doc.querySelector('.qc-sing.visit-sing');
const celebSingOf = (doc) => doc.querySelector('.qc-sing.qc-sing-celebration');
const absent = (btn) => !btn || btn.classList.contains('qc-sing-absent');
const faceOf = (btn) => btn && btn.dataset.singFace;
const iconOf = (btn) => {
  const use = btn && btn.querySelector('use');
  return use ? use.getAttribute('href') : null;
};

/* The Word page on the framing harness's audio kit, the
 * boot both Sing suites drive (the visit song sounded,
 * the kit unlocked, the page's own scripts evaluated). */
const wordHtml = readFile('word-quest.html');
function bootWord(plan, opts) {
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
  const w = dom.window;
  const audio = makeAudioKit('running', opts && opts.kit);
  audio.kit.unlocked = true;
  w.fetch = audio.fetchImpl;
  w.AudioContext = audio.AudioContext;
  if (opts && opts.soundAllowed === false) {
    /* The parent's hard silence, stored the way the
     * landing page stores it, before any script reads it. */
    w.localStorage.setItem('quest-config:/test/:default', JSON.stringify({
      version: 2, soundAllowed: false,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: true },
      independentAnswers: true, range: { lower: 0, upper: 20 },
      theme: 'cars' }));
  }
  if (plan) w.sessionStorage.setItem('solve-session:/test/', plan);
  const doc = w.document;
  for (const script of doc.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(readFile(filename));
  }
  return { dom, doc, sounded: audio.sounded };
}

/* The Count fake-audio source probes (the count-fake-
 * audio harness): which sources started, which are the
 * speech and which the songs, which are still live —
 * and the banner probes the visit pins read. */
function startedSources(from, voicesWanted) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(from || 0)) {
    if (!!ctx.voicesCtx !== voicesWanted) continue;
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const speechSources = (from) => startedSources(from, true);
const songSources = (from, file) => startedSources(from, false)
  .filter((s) => s.buffer && String(s.buffer.__file).includes(file));
const openingOf = (from) => songSources(from, 'lets-find-out-why');
const closingOf = (from) => songSources(from, 'look-again');
const liveOf = (list) => list.filter((s) => s.live);
const endAllSpeech = makeEndAllSpeech(
  (from) => speechSources(from).filter((s) => s.live));
const banner = (doc) => doc.getElementById('celebrate-banner');
const visitStands = (doc) => !banner(doc).hidden &&
  !!doc.querySelector('#celebrate-banner .victory-shelf');

module.exports = { flush, sleep, until, planSeed,
  singOf, celebSingOf, absent, faceOf, iconOf, bootWord,
  FakeAudioContext, fakeFetch, startedSources, speechSources,
  songSources, openingOf, closingOf, liveOf, endAllSpeech,
  banner, visitStands };
