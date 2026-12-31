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
  const retryResets = [];
  const t = dom.window.SolveSound.create({ button: () => btn, voices: () => null,
    party: () => ({ cancelAudio: () => {} }),
    retry: (reset) => { retries++; retryResets.push(!!reset); },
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
  eq(btn.getAttribute('aria-label'), 'Sound off', 'state: the failed icon shows off');
  eq(btn.getAttribute('aria-pressed'), 'true', 'state: the user setting is untouched by the verdict');
  eq(btn.querySelector('use').getAttribute('href'), '#lt-controls-sound-off', 'state: the failed icon is the off icon');
  btn.click();
  eq(retries, 1, 'tap: a failed tap retries the load');
  eq(retryResets[0], true, 'tap: the failed tap is a RESET retry (Repros 12/14)');
  eq(t.on(), true, 'tap: the retry never toggles the preference');
  eq(t.state(), 'loading', 'tap: the retry returns the state to loading');
  t.setJudged('ready');
  eq(t.state(), 'ready', 'state: a successful retry restores ready');
  eq(btn.querySelector('use').getAttribute('href'), '#lt-controls-sound-on', 'state: and the icon turns back on');
  btn.click(); // mute, in ready
  eq(t.state(), 'muted', 'tap: a ready tap mutes');
  t.setJudged('failed'); t.setJudged('ready');
  eq(t.state(), 'muted',
    'state: recovery from failure NEVER un-mutes the user');
  btn.click();
  eq(t.state(), 'loading',
    'tap: a muted tap un-mutes into LOADING, never straight to on (Repro 11)');
  eq(t.on(), true, 'tap: the un-mute restores the preference at once');
  eq(retries, 2, 'tap: the un-mute re-judges the exercise');
  eq(retryResets[1], true, 'tap: the un-mute is a RESET retry (Repros 12/16/17)');
  t.setJudged('ready');
  eq(t.state(), 'ready', 'tap: the un-mute verdict lands WORKING');
  /* Repro 10: the first tap ANYWHERE on a failed
   * exercise re-judges it — the unlock gesture. */
  t.setJudged('failed');
  doc.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
  eq(retries, 3, 'tap: a pointerdown on a failed exercise re-judges it');
  eq(retryResets[2], true, 'tap: the first-tap re-judgement is a RESET retry too');
  eq(t.state(), 'loading', 'tap: the re-judgement returns the state to loading');
  eq(t.on(), true, 'tap: the re-judgement never touches the preference');
  dom.window.close();
}

/* Repro 11: un-mute NEVER flips straight to on. The tap
 * shows LOADING and re-judges; the verdict lands
 * WORKING, or falls back to OFF — never an unverified
 * on, and the fallback never rewrites the preference. */
function unmuteFaces() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound.js'));
  const doc = dom.window.document;
  const btn = doc.createElement('button');
  btn.innerHTML = '<svg><use href="#lt-controls-sound-on"></use></svg>';
  doc.body.appendChild(btn);
  let retries = 0;
  const t = dom.window.SolveSound.create({
    button: () => btn,
    voices: () => null,
    party: () => ({ cancelAudio: () => {} }),
    retry: () => { retries++; },
    hurry: () => {} });
  t.update();
  btn.click();
  eq(t.state(), 'muted', 'un-mute: the mute tap still mutes at once');
  btn.click();
  eq(retries, 1, 'un-mute: the tap re-judges the exercise');
  eq(t.state(), 'loading',
    'un-mute: the face is LOADING from the tap, not on');
  eq(btn.getAttribute('aria-label'), 'Getting sound ready',
    'un-mute: the loading face is labelled as getting ready');
  eq(btn.dataset.soundState, 'loading',
    'un-mute: the dataset carries the loading face');
  t.setJudged('failed');
  eq(t.state(), 'failed',
    'un-mute: nothing demonstrated within the bound falls back to OFF');
  eq(t.on(), true,
    'un-mute: the fallback never rewrites the user\u2019s preference');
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
    const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 150 });
    j.judge('ex-1', [{ name: 'song', load: yes },
      { name: 'voices', load: yes }]);
    eq(t.judged, 'pending', 'judge: pending while the set is in flight');
    await until(() => t.judged === 'ready', 'judge: healthy set is ready');
  }
  /* partial failure fails the whole exercise */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 150 });
    j.judge('ex-1', [{ name: 'song', load: no },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'failed',
      'judge: song missing + voices fine = failed for the exercise');
  }
  /* a hung probe fails on the bound */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 120 });
    j.judge('ex-1', [{ name: 'voices', load: () => new Promise(() => {}) }]);
    await until(() => t.judged === 'failed',
      'judge: a probe that never settles fails on the bound');
  }
  /* a superseded key's verdict never lands */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 400 });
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
    const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 150 });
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
    const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 150 });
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
  const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 2000 });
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
    const fast = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 300 });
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

/* ================= 4. the probes' shapes =================
 * Repros 9/10: the null-handle rule (an arrival with no
 * attempt is a failed song, never a substitute load) and
 * the retry's evidence (load AND a running clock; a later
 * exercise's ordinary judgement stays load-only). */
async function probes() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const t = fakeToggle();
  const j = Judge.create({ toggle: t, sessionProven: () => false, noteProven: () => {}, boundMs: 300 });
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  function partyWith(clockState) {
    return { songLoaded: yes, celebrationSongLoaded: yes, openingClock: () => ({ state: clockState, currentTime: 0, sounding: false }) };
  }
  function songProbe(deps) { return j.exerciseProbes(deps).find((p) => p.name === 'song'); }
  /* arrival + null handle: failed, whatever loads say */
  {
    const p = songProbe({ party: partyWith('running'), opening: null, arrival: true, loadVoices: yes });
    eq(await p.load(false), false,
      'probes: an arrival with no attempt is a failed song — no substitute load');
  }
  /* later exercise + null handle: the load judgement stands */
  {
    const p = songProbe({ party: partyWith('suspended'), opening: null, arrival: false, loadVoices: yes });
    eq(await p.load(false), true,
      'probes: a later exercise\u2019s song is judged on its load, as before');
  }
  /* retry on a still-locked context: load is not evidence */
  {
    const p = songProbe({ party: partyWith('suspended'), opening: null, arrival: false, loadVoices: yes });
    eq(await p.load(true), false,
      'probes: a retry\u2019s load on a locked context does not clear the verdict');
  }
  /* retry once the context runs: load + running clears */
  {
    const p = songProbe({ party: partyWith('running'), opening: null, arrival: false, loadVoices: yes });
    eq(await p.load(true), true,
      'probes: a retry with the load in hand and the clock running passes');
  }
  /* the arrival retry rides the same evidence (load + clock) */
  {
    const handle = { started: false, startedAt: 0, durationMs: 19000,
      promise: new Promise(() => {}) };
    const p = songProbe({ party: partyWith('running'),
      opening: handle, arrival: true, loadVoices: yes });
    eq(await p.load(true), true,
      'probes: the arrival retry passes on load + running clock');
    const p2 = songProbe({ party: partyWith('suspended'),
      opening: handle, arrival: true, loadVoices: yes });
    eq(await p2.load(true), false,
      'probes: the arrival retry on a locked context stays failed');
  }
  /* hasProbe: the standing-probe guard for re-declarations */
  {
    const t2 = fakeToggle();
    const j2 = Judge.create({ toggle: t2, sessionProven: () => false, noteProven: () => {}, boundMs: 150 });
    j2.judge('ex-1', [{ name: 'song', load: yes }]);
    eq(j2.hasProbe('ex-1', 'song'), true,
      'probes: a declared probe is reported under its key');
    eq(j2.hasProbe('ex-1', 'voices'), false,
      'probes: an undeclared name is not');
    eq(j2.hasProbe('ex-2', 'song'), false,
      'probes: another key\u2019s probes are not this key\u2019s');
  }
  dom.window.close();
}

/* The toggle tap is ATOMIC (2026-12-31, the Fire/Silk
 * "looks muted while sound works" defect): a real tap is
 * pointerdown THEN click. The first-tap re-judgement
 * listens on pointerdown; the toggle's click decides on
 * the state at click time. With the retry settling
 * inside the tap gap (warm loads, a running clock — a
 * mid-session latched verdict), the click read the
 * healed 'ready' and muted: a tap on the off face became
 * a mute, invisibly to click-only drives. Pinned here
 * with the real event pair: the pointerdown that lands
 * ON the toggle starts no re-judgement of its own; the
 * click runs the failed-tap retry, once, and the
 * preference is never touched. A pointerdown anywhere
 * else still re-judges (Repro 10 stands). */
function toggleTapAtomic() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound.js'));
  const doc = dom.window.document;
  const btn = doc.createElement('button');
  btn.innerHTML = '<svg><use href="#lt-controls-sound-on"></use></svg>';
  doc.body.appendChild(btn);
  const elsewhere = doc.createElement('div');
  doc.body.appendChild(elsewhere);
  let retries = 0;
  let t;
  t = dom.window.SolveSound.create({ button: () => btn, voices: () => null,
    party: () => ({ cancelAudio: () => {} }),
    /* The settling retry: the re-judgement lands READY
     * synchronously — the tap-gap race's exact shape. */
    retry: () => { retries++; t.setJudged('ready'); },
    hurry: () => {} });
  t.update();
  t.setJudged('failed');
  eq(t.state(), 'failed', 'atomic: the verdict stands failed');
  btn.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
  eq(retries, 0,
    'atomic: a pointerdown ON the toggle starts no re-judgement');
  eq(t.state(), 'failed',
    'atomic: the displayed state is untouched at pointerdown');
  btn.click();
  eq(retries, 1, 'atomic: the click runs the failed-tap retry, once');
  eq(t.on(), true, 'atomic: the tap never touches the preference');
  eq(t.state(), 'ready',
    'atomic: the settled retry restores WORKING — the tap did not mute');
  /* Repro 10 stands for every other surface. */
  t.setJudged('failed');
  elsewhere.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
  eq(retries, 2, 'atomic: a pointerdown elsewhere still re-judges');
  dom.window.close();
}

/* The judge's clock heal (2026-12-31): demonstrated
 * playback observed on a CLOCK — not only a clip start
 * through the voices choke point — overturns a landed
 * failed verdict after a gesture. A frozen clock heals
 * nothing. Driven at the judge level with a stub clock
 * whose probes keep failing, so only the watch can
 * heal. */
async function judgeClockWatch() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const doc = dom.window.document;
  const fakeToggle = () => {
    const t = { judged: 'ready',
      setJudged: (v) => { t.judged = v; } };
    return t;
  };
  const clock = { mode: 'suspended', t0: Date.now() };
  const voicesClock = () => clock.mode === 'running'
    ? { state: 'running', currentTime: (Date.now() - clock.t0) / 1000 }
    : { state: 'suspended', currentTime: 0 };
  const t = fakeToggle();
  let proved = false;
  const j = Judge.create({ toggle: t, boundMs: 150,
    sessionProven: () => false, noteProven: () => { proved = true; },
    voicesClock: voicesClock });
  j.judge('ex-1', [{ name: 'song', load: () => Promise.resolve(false) },
    { name: 'voices', load: () => Promise.resolve(true) }]);
  await until(() => t.judged === 'failed', 'clock heal: failed stands first');
  doc.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
  await sleep(800);
  eq(t.judged, 'failed',
    'clock heal: a gesture over a FROZEN clock heals nothing');
  clock.mode = 'running'; clock.t0 = Date.now();
  doc.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
  await until(() => t.judged === 'ready',
    'clock heal: a running, advancing clock after a gesture heals the verdict', 4000);
  eq(proved, true, 'clock heal: the heal writes the session proof');
  dom.window.close();
}

async function main() {
  stateMachine();
  unmuteFaces();
  toggleTapAtomic();
  await judgeClockWatch();
  await detector();
  await judgeEvidence();
  await judgeReset();
  await detectorKeys();
  await songWatch();
  await probes();
  console.log('sound-state.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });

async function judgeEvidence() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  /* session inheritance (Repro 16): a cold failure under a
   * standing proof publishes ready — the fresh page's song
   * window may not convict a proven session */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => true, noteProven: () => {} });
    j.judge('ex-1', [{ name: 'song', load: no },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'ready',
      'inheritance: a cold song failure under proof stands ready');
  }
  /* a landed ready writes the proof */
  {
    const t = fakeToggle();
    let wrote = false;
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => false,
      noteProven: () => { wrote = true; } });
    j.judge('ex-1', [{ name: 'song', load: yes },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'ready', 'proof: healthy set ready');
    eq(wrote, true, 'proof: a demonstrated ready writes the session proof');
  }
  /* the playback heal (Repro 13): demonstrated playback
   * overturns a failed verdict mid-exercise, keyed */
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => false, noteProven: () => {} });
    j.judge('ex-1', [{ name: 'song', load: no },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'failed', 'heal: failed stands first');
    j.notePlayback('ex-2');
    eq(t.judged, 'failed',
      'heal: another key\u2019s playback does not heal this exercise');
    j.notePlayback('ex-1');
    eq(t.judged, 'ready',
      'heal: demonstrated playback clears the verdict at once');
    /* and demotion by observation (Repro 16): a real play
     * settling silent convicts even a healed verdict */
    j.noteSilent('ex-1');
    eq(t.judged, 'failed',
      'demote: a silent settle on this page convicts the verdict');
  }
  dom.window.close();
}

async function judgeReset() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  /* the reset retry: onReset fires synchronously, before
   * any probe re-runs, and probes hear the reset flag */
  {
    const t = fakeToggle();
    const order = [];
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => false, noteProven: () => {},
      onReset: () => { order.push('reset'); } });
    j.judge('ex-1', [{ name: 'voices', load: (isRetry, isReset) => {
      order.push('load:' + isRetry + ':' + isReset);
      return Promise.resolve(true);
    } }]);
    await until(() => t.judged === 'ready', 'reset: healthy first judgement');
    order.length = 0;
    j.retry(true);
    eq(order[0], 'reset',
      'reset: the reset fires before the probes re-run');
    await until(() => order.includes('load:true:true'),
      'reset: the probes hear the reset flag');
    order.length = 0;
    j.retry();
    await until(() => order.includes('load:true:false'),
      'reset: a plain retry is not a reset run');
    eq(order.includes('reset'), false,
      'reset: a plain retry does not fire the reset');
  }
  dom.window.close();
}
