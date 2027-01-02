'use strict';
/* The first tap must speak (Matt, 2026-12-31, Drop 6 play on
 * live /test/): on a freshly link-entered Shapes page the
 * first Hear again tap was silent and only the second tap
 * spoke. The page arrives behind a locked audio context —
 * that part is browser behaviour, not a defect: nothing may
 * sound before the first tap. The defect is that the first
 * tap IS the unlocking tap and its sound did not ride it.
 *
 * Root cause, at the ONE shared speech transport
 * (counting-transport.js — the machinery under Count Solve's
 * door and, through CountingVoices.transport, Shape Solve's
 * door): ensureCtx() fired ctx.resume() without awaiting
 * it, and playBuffer() silently resolved (dropped the
 * utterance) whenever ctx.state was not yet 'running' at
 * the moment of the call. A cached clip reaches playBuffer
 * in a microtask — before the tap's own resume() has landed
 * — so the first tap's speech was swallowed whole; the
 * second tap found the context running and spoke. Count's
 * chant carried the same race in preflight form (runPlan's
 * chantReady() read ctx.state synchronously, so a chant
 * begun on the unlocking tap marched its whole length in
 * paced silence); the chant's half is now covered by
 * runPlan's bounded start budget (Repro 19), which polls
 * the preflight while a gesture's resume lands, and this
 * suite pins that too — the playBuffer wait below covers
 * every non-chant utterance (prompts, names, responses).
 *
 * This suite pins the door-level fix with a context whose
 * resume() stays pending until the suite releases it (the
 * real first-tap race, which a synchronously-flipping fake
 * cannot reproduce):
 *  - a play requested while the context is resuming WAITS
 *    (bounded) for that resume and then sounds — Shapes
 *    prompt (Hear again), Shapes name, Count chant, Count
 *    name;
 *  - identical plays pending on the same resume supersede
 *    instead of stacking, and a stop() during the wait
 *    silences the pending play for good;
 *  - a context that never unlocks settles the chain in
 *    paced silence after ONE bounded wait, not one per
 *    clip;
 *  - the find-shape tap pop defers through the same wait —
 *    a burst of taps on a resuming context pops once;
 *  - a running context gains no wait at all.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function within(promise, ms, what) {
  let id;
  const timeout = new Promise((_, reject) => {
    id = setTimeout(() => reject(new Error('never settled: ' + what)), ms);
  });
  try { return await Promise.race([promise, timeout]); }
  finally { clearTimeout(id); }
}

const CHANNEL = new Float32Array(40000);
class FakeSource {
  constructor(ctx) { this.buffer = null; this.onended = null; this.ctx = ctx; }
  connect() {} disconnect() {}
  start() {
    this.ctx.started++;
    const s = this;
    setTimeout(() => { if (s.onended) s.onended(); }, 5);
  }
  stop() { if (this.onended) this.onended(); }
}
/* An audio context that starts suspended; resume() returns
 * a promise that stays pending until releaseResume() flips
 * the state and resolves every pending attempt — the shape
 * of a real browser's unlocking tap. */
class GatedCtx {
  constructor(startRunning) {
    this.state = startRunning ? 'running' : 'suspended';
    this.currentTime = 0;
    this.destination = {};
    this.started = 0;
    this.oscillators = 0;
    this.resumeCalls = 0;
    this.pendingResumes = [];
    GatedCtx.instances.push(this);
  }
  resume() {
    this.resumeCalls++;
    if (this.state === 'running') return Promise.resolve();
    const self = this;
    return new Promise((resolve) => { self.pendingResumes.push(resolve); });
  }
  releaseResume() {
    this.state = 'running';
    const pending = this.pendingResumes;
    this.pendingResumes = [];
    pending.forEach((resolve) => resolve());
  }
  close() { this.state = 'closed'; return Promise.resolve(); }
  decodeAudioData(bytes) {
    const file = (bytes && bytes.file) || '';
    return Promise.resolve({ __file: file, sampleRate: 100, length: 40000,
      numberOfChannels: 1, duration: 400, getChannelData: () => CHANNEL });
  }
  createBuffer(ch, len, rate) {
    return { numberOfChannels: ch, sampleRate: rate, length: len,
      duration: len / rate, copyToChannel() {}, getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() { return new FakeSource(this); }
  createOscillator() {
    this.oscillators++;
    return { type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {} };
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {} };
  }
}
GatedCtx.instances = [];

function boot(startRunning) {
  GatedCtx.instances = [];
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://example.test/test/shape-quest.html',
    runScripts: 'outside-only'
  });
  const w = dom.window;
  w.AudioContext = class extends GatedCtx {
    constructor() { super(startRunning); }
  };
  w.fetch = (url) => Promise.resolve({ ok: true, status: 200,
    arrayBuffer: () => Promise.resolve({ file: String(url) }) });
  for (const f of ['counting-numbers.js', 'counting-bank.js',
    'shapes-bank.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'shapes-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  return w;
}
function theCtx() {
  return GatedCtx.instances[GatedCtx.instances.length - 1];
}

(async () => {
  /* ---- Shapes Hear again on the unlocking tap: the
   * prompt sentence rides the tap that resumes the
   * context (Matt's exact repro). ---- */
  {
    const w = boot(false);
    let heard = 0;
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1, onSound: () => { heard++; } });
    await within(door.loadEssential('circle', 'boy'), 5000, 'shapes warm');
    const ctx = theCtx();
    eq(ctx.state, 'suspended', 'page arrives locked: context suspended');
    eq(ctx.started, 0, 'nothing sounded before any tap');
    let done = false;
    door.speakPromptSentence(1, 'tap-shape-circle', 'boy',
      () => { done = true; });
    await sleep(30);
    eq(ctx.started, 0, 'the prompt has not sounded while the resume is pending');
    eq(done, false, 'the prompt chain waits for the resume, not dropped');
    ctx.releaseResume();
    await within((async () => { while (!done) await sleep(5); })(),
      3000, 'shapes prompt after the resume lands');
    eq(ctx.started, 1, 'ONE Hear again tap on a locked page speaks the prompt');
    ok(heard >= 1, 'the prompt start was demonstrated playback (onSound)');
  }

  /* ---- A burst of identical pending plays supersedes:
   * three name requests on one resume sound ONCE. ---- */
  {
    const w = boot(false);
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1 });
    await within(door.loadEssential('circle', 'boy'), 5000, 'shapes warm');
    const ctx = theCtx();
    let dones = 0;
    for (let i = 0; i < 3; i++) {
      door.speakShapeName(1, 'circle', 'boy', () => { dones++; });
    }
    await sleep(30);
    ctx.releaseResume();
    await within((async () => { while (dones < 3) await sleep(5); })(),
      3000, 'burst names settle');
    eq(ctx.started, 1, 'a burst pending on one resume sounds at most one play');
  }

  /* ---- The page's own burst shape: Hear again pressed
   * repeatedly, each press stopping the last — only the
   * final press's prompt may sound, once. ---- */
  {
    const w = boot(false);
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1 });
    await within(door.loadEssential('circle', 'boy'), 5000, 'shapes warm');
    const ctx = theCtx();
    let done = false;
    door.speakPromptSentence(1, 'tap-shape-circle', 'boy', () => {});
    door.stop();
    door.speakPromptSentence(1, 'tap-shape-circle', 'boy', () => {});
    door.stop();
    door.speakPromptSentence(1, 'tap-shape-circle', 'boy',
      () => { done = true; });
    await sleep(30);
    ctx.releaseResume();
    await within((async () => { while (!done) await sleep(5); })(),
      3000, 'final press prompt settles');
    await sleep(30);
    eq(ctx.started, 1, 'stopped pending plays never sound: one prompt total');
  }

  /* ---- A stop() during the wait silences the pending
   * play, and the chain still settles. ---- */
  {
    const w = boot(false);
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1 });
    await within(door.loadEssential('circle', 'boy'), 5000, 'shapes warm');
    const ctx = theCtx();
    let done = false;
    door.speakPromptSentence(1, 'tap-shape-circle', 'boy',
      () => { done = true; });
    await sleep(30);
    door.stop();
    ctx.releaseResume();
    await within((async () => { while (!done) await sleep(5); })(),
      3000, 'stopped prompt chain settles');
    await sleep(30);
    eq(ctx.started, 0, 'a play stopped during the resume wait never sounds');
  }

  /* ---- Count's chant on the unlocking tap: the voiced /
   * silent decision waits for the resume — the chant is
   * VOICED, not marched in paced silence. ---- */
  {
    const w = boot(false);
    const voices = w.CountingVoices.create({ soundOn: () => true,
      chantToken: () => 5 });
    await within(voices.loadEssential('boy'), 5000, 'count warm');
    const ctx = theCtx();
    let began = false, done = false;
    const steps = [];
    voices.speakChantFor(5, 3, 'boy', 'girl', {
      begin: () => { began = true; },
      onStep: (v) => { steps.push(v); },
      done: () => { done = true; }
    });
    await sleep(30);
    eq(began, false, 'the chant does not begin before the resume lands');
    eq(ctx.started, 0, 'no chant part sounded while resuming');
    ctx.releaseResume();
    await within((async () => { while (!done) await sleep(5); })(),
      5000, 'count chant completes');
    eq(ctx.started, 5, 'the first-tap chant is voiced whole (whole, 3 steps, whole)');
    eq(steps.join(','), '1,2,3', 'the counted steps lit in order');
    ok(began, 'the chant began when its first part sounded');
  }

  /* ---- Count's name on the unlocking tap (a decoding
   * prompt, a key tap's name): sounds after the resume. ---- */
  {
    const w = boot(false);
    const voices = w.CountingVoices.create({ soundOn: () => true,
      chantToken: () => 5 });
    await within(voices.loadEssential('boy'), 5000, 'count warm');
    const ctx = theCtx();
    let done = false;
    voices.speakName(5, 7, 'girl', () => { done = true; });
    await sleep(30);
    eq(ctx.started, 0, 'the name waits out the resume');
    ctx.releaseResume();
    await within((async () => { while (!done) await sleep(5); })(),
      3000, 'count name settles');
    eq(ctx.started, 1, 'the first-tap name sounds once the resume lands');
  }

  /* ---- A context that NEVER unlocks: the chain settles
   * in silence after ONE bounded wait — the praise chain
   * must not pay the bound per clip. ---- */
  {
    const w = boot(false);
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1 });
    await within(door.loadEssential('square', 'boy'), 5000, 'shapes warm');
    const ctx = theCtx();
    const start = Date.now();
    const elapsed = await within(new Promise((resolve) => {
      door.speakCorrectResponse(1, 'square', 'boy', 'girl', {
        done: () => resolve(Date.now() - start)
      });
    }), 6000, 'correct response on a locked context');
    eq(ctx.started, 0, 'a locked context sounds nothing');
    ok(elapsed >= 600,
      'the response waited for the resume that never came: ' + elapsed + 'ms');
    ok(elapsed < 3000,
      'one bounded wait settled the whole chain, not one per clip: ' + elapsed + 'ms');
  }

  /* ---- The find-shape tap pop rides the unlocking tap
   * too: a burst on a resuming context pops ONCE, after
   * the resume; on a running context it pops at once. ---- */
  {
    const w = boot(false);
    let heard = 0;
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1, onSound: () => { heard++; } });
    door.tapPop(); door.tapPop(); door.tapPop();
    const ctx = theCtx();
    eq(ctx.oscillators, 0, 'no pop is scheduled onto a suspended context');
    ctx.releaseResume();
    await sleep(40);
    eq(ctx.oscillators, 2, 'a burst of first taps pops once (two blips)');
    eq(heard, 1, 'the deferred pop reports demonstrated playback once');
  }
  {
    const w = boot(true);
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1 });
    door.tapPop();
    eq(theCtx().oscillators, 2, 'on a running context the pop is immediate');
  }

  /* ---- A running context gains NO wait: the prompt
   * sounds at once, the chant is voiced end to end. ---- */
  {
    const w = boot(true);
    const door = w.ShapesVoices.create({ soundOn: () => true,
      chantToken: () => 1 });
    await within(door.loadEssential('circle', 'boy'), 5000, 'shapes warm');
    const ctx = theCtx();
    const start = Date.now();
    let done = false;
    door.speakPromptSentence(1, 'tap-shape-circle', 'boy',
      () => { done = true; });
    await within((async () => { while (!done) await sleep(5); })(),
      2000, 'running prompt settles');
    eq(ctx.started, 1, 'running context: the prompt sounds');
    ok(Date.now() - start < 1000, 'running context: no resume wait was added');
  }

  console.log('first-tap-speech: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
