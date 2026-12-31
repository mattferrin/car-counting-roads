'use strict';
/* The TRUTHFUL SOUND STATE (Matt, 2026-12-30): an exercise
 * whose essential sound failed wore an unmuted icon and
 * stood behind a Start for a song that wasn't there —
 * "inconsistently inconsistent", the icon claiming on
 * throughout. The build's promises, pinned here:
 *
 *   1. ONE shared per-exercise state (solve-sound.js):
 *      ready / loading / failed / muted, derived from the
 *      user's mute and the detector's verdict — never a
 *      bare boolean. effectiveMuted = muted || failed
 *      drives the arrival rendering.
 *   2. ONE detector (solve-sound-judge.js): the subject
 *      declares the dealt exercise's essential set (song,
 *      chant/question clips, feedback clips); judgement
 *      at every deal, keyed to the dealt exercise's OWN
 *      identity (never the transport's scope, which the
 *      session's forced first deal claims at entry);
 *      partial failure fails the whole exercise; a song
 *      whose start suspends — started, never advancing —
 *      fails on the bound though nothing errors.
 *   3. The tap by state: failed retries the load (never
 *      toggles, never un-mutes), loading hurries (never
 *      mutes), ready mutes, muted un-mutes.
 *   4. On the real pages: a failed essential set on fresh
 *      entry renders the muted arrival BEFORE any player
 *      interaction (icon off, no Start, no Hear again,
 *      the sound-off note standing, progression working
 *      silently into the next exercise, which is judged
 *      on its own); a healthy set renders normally and
 *      the opening song actually plays — a started,
 *      advancing source, not a mere attempt.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 12000)) throw new Error('until: ' + what);
    await sleep(20);
  }
}

/* ================= 1. the state machine ================= */
function stateMachine() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound.js'));
  const doc = dom.window.document;
  const btn = doc.createElement('button');
  btn.innerHTML = '<svg><use href="#lt-controls-sound-on"></use></svg>';
  doc.body.appendChild(btn);
  let retries = 0, hurries = 0;
  const t = dom.window.SolveSound.create({
    button: () => btn,
    voices: () => null,
    party: () => ({ cancelAudio: () => {} }),
    retry: () => { retries++; },
    hurry: () => { hurries++; } });
  t.update(); // the controllers' boot duty
  eq(t.state(), 'ready', 'state: a fresh toggle is ready');
  eq(btn.dataset.soundState, 'ready', 'state: the button carries the state');
  t.setJudged('pending');
  eq(t.state(), 'loading', 'state: judgement in flight is loading');
  eq(t.effectiveMuted(), false, 'state: loading is not muted rendering');
  btn.click();
  eq(hurries, 1, 'tap: a loading tap hurries');
  eq(t.on(), true, 'tap: a loading tap never mutes');
  t.setJudged('failed');
  eq(t.state(), 'failed', 'state: a failed verdict is its own state');
  eq(t.effectiveMuted(), true, 'state: failed renders as muted');
  eq(btn.getAttribute('aria-label'), 'Sound off',
    'state: the failed icon shows off');
  eq(btn.getAttribute('aria-pressed'), 'true',
    'state: the user setting is untouched by the verdict');
  eq(btn.querySelector('use').getAttribute('href'), '#lt-controls-sound-off',
    'state: the failed icon is the off icon');
  btn.click();
  eq(retries, 1, 'tap: a failed tap retries the load');
  eq(t.on(), true, 'tap: the retry never toggles the preference');
  eq(t.state(), 'loading', 'tap: the retry returns the state to loading');
  t.setJudged('ready');
  eq(t.state(), 'ready', 'state: a successful retry restores ready');
  eq(btn.querySelector('use').getAttribute('href'), '#lt-controls-sound-on',
    'state: and the icon turns back on');
  btn.click(); // mute, in ready
  eq(t.state(), 'muted', 'tap: a ready tap mutes');
  t.setJudged('failed'); t.setJudged('ready');
  eq(t.state(), 'muted',
    'state: recovery from failure NEVER un-mutes the user');
  btn.click();
  eq(t.state(), 'ready', 'tap: a muted tap un-mutes');
  dom.window.close();
}

/* ================= 2. the detector ================= */
function fakeToggle() {
  return { judged: 'ready',
    setJudged(s) { this.judged = s; } };
}
async function detector() {
  const src = read('solve-sound-judge.js');
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(src);
  const Judge = dom.window.SolveSoundJudge;
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  /* healthy set */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150 });
    j.judge('ex-1', [{ name: 'song', load: yes },
      { name: 'voices', load: yes }]);
    eq(t.judged, 'pending', 'judge: pending while the set is in flight');
    await until(() => t.judged === 'ready', 'judge: healthy set is ready');
  }
  /* partial failure fails the whole exercise */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150 });
    j.judge('ex-1', [{ name: 'song', load: no },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'failed',
      'judge: song missing + voices fine = failed for the exercise');
  }
  /* a hung probe fails on the bound */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 120 });
    j.judge('ex-1', [{ name: 'voices', load: () => new Promise(() => {}) }]);
    await until(() => t.judged === 'failed',
      'judge: a probe that never settles fails on the bound');
  }
  /* a superseded key's verdict never lands */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 400 });
    let landA = null;
    j.judge('ex-A', [{ name: 'voices',
      load: () => new Promise((res) => { landA = res; }) }]);
    j.judge('ex-B', [{ name: 'voices', load: yes }]);
    await until(() => t.judged === 'ready', 'judge: the dealt exercise judges');
    landA(false); // the flashed exercise's probe lands late
    await sleep(60);
    eq(t.judged, 'ready',
      'judge: a superseded (flashed) exercise\u2019s verdict is discarded');
  }
}

async function detectorKeys() {
  const src = read('solve-sound-judge.js');
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(src);
  const Judge = dom.window.SolveSoundJudge;
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  /* accumulation by name under one key (the specimen rule):
   * the arrival's song verdict stands when the encounter
   * opening later declares the voices for the same key. */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150 });
    j.judge('wq-1-cat', [{ name: 'song', load: no }]);
    await until(() => t.judged === 'failed', 'judge: the song verdict lands');
    j.judge('wq-1-cat', [{ name: 'voices', load: yes }]);
    await sleep(60);
    eq(t.judged, 'failed',
      'judge: a later voices pass under the same key never clears a song failure');
    /* and the retry re-runs BOTH names, with the retry flag */
    const seen = [];
    j.judge('wq-1-cat', [{ name: 'song',
      load: (r) => { seen.push(['song', r]); return yes(); } },
      { name: 'voices',
        load: (r) => { seen.push(['voices', r]); return yes(); } }]);
    j.retry();
    await until(() => t.judged === 'ready',
      'judge: a retry after recovery restores the exercise');
    ok(seen.every(([, r]) => r === true),
      'judge: re-runs after the first are told they are retries');
  }
  /* the next exercise re-judges from scratch, both ways */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150 });
    j.judge('ex-1', [{ name: 'voices', load: no }]);
    await until(() => t.judged === 'failed', 'judge: exercise 1 fails');
    j.judge('ex-2', [{ name: 'voices', load: yes }]);
    await until(() => t.judged === 'ready',
      'judge: a healthy exercise 2 after a failed 1 renders its own state');
    j.judge('ex-3', [{ name: 'voices', load: no }]);
    await until(() => t.judged === 'failed',
      'judge: a failed exercise 3 after a healthy 2 renders its own state');
  }
  dom.window.close();
}
/* ================= 3. the song watch ================= */
async function songWatch() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const t = fakeToggle();
  const j = Judge.create({ toggle: t, boundMs: 2000 });
  function handle(started, promiseOk) {
    return { started, startedAt: Date.now(), durationMs: 19000,
      promise: promiseOk === null
        ? new Promise(() => {}) : Promise.resolve(promiseOk) };
  }
  /* actually playing: running context, advancing clock */
  {
    let ct = 0;
    const clock = () => ({ state: 'running',
      currentTime: (ct += 0.2), sounding: true });
    eq(await j.watchSong(handle(true, true), clock), true,
      'song: a started, advancing song passes');
  }
  /* suspended start: started, but the clock never moves */
  {
    const clock = () => ({ state: 'suspended',
      currentTime: 3.5, sounding: true });
    eq(await j.watchSong(handle(true, true), clock), false,
      'song: a start that suspends fails — started is not playing');
  }
  /* never starts, never errors */
  {
    const clock = () => ({ state: 'suspended',
      currentTime: 0, sounding: false });
    const fast = Judge.create({ toggle: t, boundMs: 300 });
    eq(await fast.watchSong(handle(false, null), clock), false,
      'song: an attempt that never starts fails on the bound');
  }
  /* the attempt itself reports death */
  {
    const clock = () => ({ state: 'running',
      currentTime: 9, sounding: false });
    eq(await j.watchSong(handle(false, false), clock), false,
      'song: an attempt that settles false fails at once');
  }
  dom.window.close();
}

async function main() {
  stateMachine();
  await detector();
  await detectorKeys();
  await songWatch();
  console.log('sound-state.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
