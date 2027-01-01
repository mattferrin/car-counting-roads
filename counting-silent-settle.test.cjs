'use strict';
/* Repro 19 (Matt, 2026-12-31 22:33) at the channel: the
 * counting chant's settle report. A chant (or count-
 * aloud) that marches to completion in silence must
 * REPORT that settle to its owner — voiced or silent,
 * and if silent, why:
 *   'pending' — the channel could not sound YET: its
 *     sprite loads are still in flight, or its context
 *     has never run on this page (the locked window
 *     every fresh page starts in). The honest face for
 *     it is LOADING.
 *   'dead' — the channel demonstrably cannot sound: a
 *     sprite is genuinely missing, or the context still
 *     will not run after the start budget on a page
 *     where sound has already been demonstrated (a
 *     wedge), or the plan's slices are not in the
 *     manifest. The honest face is OFF, and the reset
 *     door owns recovery.
 * A muted march reports nothing (muted silence is the
 * user's own setting, not an observation), and a
 * superseded chant reports nothing (its settle is a
 * boundary, not a verdict).
 *
 * The start budget (the twins' START_BUDGET_MS = 250 in
 * quest-audio.js, ported here): a presentation does not
 * lock silent on one synchronous sample of readiness —
 * it kicks the resume and the loads and gives them the
 * budget to land, so a gesture-initiated presentation
 * whose resume lands a beat after the tap still voices.
 * Readiness is still locked ONCE, at the boundary: a
 * recording landing mid-march never switches the march
 * (the Dec 22 rule).
 *
 * The fake context models iOS honestly: created
 * suspended; resume() flips to running only after a
 * beat, and only when the suite says a gesture stands
 * behind it; decodeAudioData issued while the context
 * is not running stays pending, and once running takes
 * spriteMs for a numbers sprite (the ~3.5 MB decode),
 * a beat for anything else.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { FakeAudioContext } =
  require('./test-helpers/count-fake-audio.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 15000)) throw new Error('until: ' + what);
    await sleep(20);
  }
}

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const deq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

class ChantCtx extends FakeAudioContext {
  constructor() {
    super();
    this.state = 'suspended';
  }
  resume() {
    if (ChantCtx.gesture) {
      const self = this;
      setTimeout(() => {
        if (self.state === 'suspended') self.state = 'running';
      }, ChantCtx.flipMs);
    }
    return Promise.resolve();
  }
  decodeAudioData(bytes) {
    const file = (bytes && bytes.file) || '';
    const delay = file.includes('numbers-') ? ChantCtx.spriteMs : 30;
    const self = this;
    return new Promise((resolve) => {
      (function whenRunning() {
        if (self.state === 'running') {
          setTimeout(() => resolve({ __file: file,
            sampleRate: 100, length: 40000, numberOfChannels: 1,
            duration: 400,
            getChannelData: () => new Float32Array(40000) }), delay);
        } else setTimeout(whenRunning, 25);
      })();
    });
  }
}
ChantCtx.gesture = false;
ChantCtx.flipMs = 120;
ChantCtx.spriteMs = 0;

/* One page's worth of channel: a fresh window, the real
 * modules, a voices instance whose reports the suite
 * collects. fetchImpl may override the stock fetch
 * (the missing-sprite drive). */
function bootChannel(fetchImpl) {
  FakeAudioContext.instances = [];
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = ChantCtx;
  w.fetch = fetchImpl || ((url) => Promise.resolve({ ok: true,
    arrayBuffer: () => Promise.resolve({ file: String(url) }) }));
  for (const f of ['counting-numbers.js', 'counting-bank.js',
    'tap-speech-dedupe.js', 'counting-chant.js', 'counting-prompt.js',
    'counting-voices.js']) w.eval(read(f));
  const reports = [];
  let sounded = 0;
  let on = true;
  const voices = w.CountingVoices.create({
    soundOn: () => on,
    chantToken: () => 1,
    report: () => {},
    onSound: () => { sounded++; },
    onSilentSettle: (info) => { reports.push(info); }
  });
  return { dom, voices, reports,
    sounded: () => sounded,
    setOn: (v) => { on = v; },
    started: () => FakeAudioContext.instances.reduce(
      (n, c) => n + c.sources.filter((s) => s.started).length, 0) };
}
/* Run the live sources of a voiced chant to their ends
 * so its march can complete. */
async function drain(ctx) {
  for (let i = 0; i < 80; i++) {
    await sleep(15);
    const live = [];
    for (const c of FakeAudioContext.instances) {
      for (const s of c.sources) if (s.live) live.push(s);
    }
    if (!live.length) return;
    live[0].finish();
  }
  throw new Error('drain: the chant never settled');
}
function chant(voices, n) {
  let done = false;
  voices.speakChantFor(1, n, 'boy', 'girl',
    { done: () => { done = true; } });
  return () => done;
}

/* The resume race (the device's presentations 1–2):
 * with no gesture yet the first chant marches silent
 * and reports 'pending'; the gesture's own chant —
 * resume landing a beat after the tap — voices inside
 * the start budget and reports nothing. */
async function resumeRace() {
  ChantCtx.gesture = false;
  ChantCtx.spriteMs = 0;
  const ch = bootChannel();
  const doneA = chant(ch.voices, 1);
  await until(doneA, 'race: the locked chant settles');
  eq(ch.started(), 0, 'race: the locked chant sounded nothing');
  eq(ch.reports.length, 1, 'race: the silent settle is reported');
  eq(ch.reports[0].reason, 'pending',
    'race: never unlocked on this page — the settle reads pending');
  ChantCtx.gesture = true;
  const doneB = chant(ch.voices, 1);
  await until(() => ch.started() > 0,
    'race: the gesture chant voices inside the start budget');
  await drain();
  await until(doneB, 'race: the gesture chant settles');
  eq(ch.reports.length, 1,
    'race: a voiced chant reports no silent settle');
  ok(ch.sounded() > 0, 'race: demonstrated playback fired');
  ch.dom.window.close();
}

/* The slow decode (Evidence #18's shape): the decode
 * is still in flight across two presentations — both
 * settle silent with 'pending' (the second is the
 * hurry: it re-kicks the channel, the decode is shared,
 * and the march still cannot sound) — and the first
 * presentation after the decode lands voices. Run
 * twice: the pattern is deterministic. */
async function slowDecode() {
  for (const round of [1, 2]) {
    ChantCtx.gesture = true;
    ChantCtx.spriteMs = 3500;
    const ch = bootChannel();
    const doneA = chant(ch.voices, 1);
    await until(doneA, 'slow ' + round + ': the first chant settles');
    deq(ch.reports.map((r) => r.reason), ['pending'],
      'slow ' + round + ': presentation 1 settles silent — pending');
    const doneB = chant(ch.voices, 1);
    await until(doneB, 'slow ' + round + ': the second chant settles');
    deq(ch.reports.map((r) => r.reason), ['pending', 'pending'],
      'slow ' + round + ': the hurry presentation settles silent — pending');
    eq(ch.started(), 0,
      'slow ' + round + ': nothing sounded before the decode landed');
    await until(() => ch.voices.spritesReady(),
      'slow ' + round + ': the decode lands');
    const doneC = chant(ch.voices, 1);
    await until(() => ch.started() > 0,
      'slow ' + round + ': the first chant after the decode voices');
    await drain();
    await until(doneC, 'slow ' + round + ': the voiced chant settles');
    eq(ch.reports.length, 2,
      'slow ' + round + ': the voiced chant adds no silent report');
    ch.dom.window.close();
  }
}

/* A genuinely missing sprite is 'dead', through the
 * count-aloud door as through the chant (one runPlan
 * choke point). And a muted march — the user's own
 * setting — reports nothing at all. */
async function missingAndMuted() {
  ChantCtx.gesture = true;
  ChantCtx.spriteMs = 0;
  const missing = bootChannel((url) => String(url).includes('numbers-e6bdbe46')
    ? Promise.resolve({ ok: false, status: 404,
        arrayBuffer: () => Promise.reject(new Error('404')) })
    : Promise.resolve({ ok: true,
        arrayBuffer: () => Promise.resolve({ file: String(url) }) }));
  let stepsDone = false;
  missing.voices.speakStepsFor(1, 2, 'boy', 'girl',
    { done: () => { stepsDone = true; } });
  await until(() => stepsDone, 'missing: the count-aloud settles');
  deq(missing.reports.map((r) => r.reason), ['dead'],
    'missing: a genuinely missing sprite settles dead');
  missing.dom.window.close();

  const muted = bootChannel();
  muted.setOn(false);
  const doneM = chant(muted.voices, 1);
  await until(doneM, 'muted: the muted chant settles');
  eq(muted.reports.length, 0,
    'muted: a muted march is the user\u2019s setting, not an observation');
  muted.dom.window.close();
}

async function main() {
  await resumeRace();
  await slowDecode();
  await missingAndMuted();
  console.log('counting-silent-settle.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
