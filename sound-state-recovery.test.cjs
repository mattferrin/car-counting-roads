'use strict';
/* TRUTHFUL SOUND STATE — RECOVERY (Repros #12–#17, Matt,
 * 2026-12-30 evening). The acceptance Matt named: "as
 * many times as I mute and unmute, I cannot get it to
 * work on this particular page" must be unsayable of
 * every Solve page.
 *
 * THE WEDGE: a context that resume() will never run —
 * the iOS 'interrupted' shape (call, Siri, lock, app
 * switch) — modelled as a context class whose instances
 * stay suspended until one of them has been CLOSED:
 * only replacement runs. The old retry re-asked the
 * wedged thing (no latch reset, no resume, no
 * replacement), so recovery was incidental. The reset
 * retry (the failed tap, the un-mute, the first tap)
 * must restore DEMONSTRATED playback in-page, without a
 * reload, on Count, Word AND Shapes alike (parity,
 * Repro 17), repeatedly.
 *
 * Also pinned: Repro 13's heal on the real Word page
 * (a chant that demonstrably plays clears a landed
 * failed verdict with no tap), Repro 14's
 * inexpressibility (a tap on the off face is a reset
 * retry, never a mute — the mute is reachable only from
 * the working display the heal restores), Repro 15's
 * first-tap standard (a true mute's un-mute restores
 * demonstrated playback on the FIRST tap), and Repro
 * 16's session flow (a proven session's next page
 * presents WORKING, never OFF, even with its own song
 * locked out; and a fresh page's un-mute works first
 * tap).
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const { JSDOM, read, sleep, until, FakeAudioContext, fakeFetch, flush,
  ClockCtx, LockedClockCtx, UnlockableClockCtx, songSources, notFound,
  countHtml, countScripts, bootCount, toggle, toggleState,
  wordHtml, wordScripts, WordCtx, bootWord, LockedCtx, UnlockableWordCtx,
  shapeHtml, shapeScripts, bootShape } =
  require('./test-helpers/sound-state-harness.cjs');

/* A wedged context (the iOS 'interrupted' shape):
 * created suspended, resume() never takes — until some
 * context has been CLOSED, after which replacements are
 * created running. Only the reset's close-and-replace
 * can clear it; nothing else in the page can. */
class WedgeCtx extends ClockCtx {
  constructor() {
    super();
    this.state = WedgeCtx.replaced ? 'running' : 'suspended';
    if (!WedgeCtx.replaced) this._frozen = 0;
  }
  resume() {
    if (WedgeCtx.replaced) this.state = 'running';
    return Promise.resolve();
  }
  close() {
    WedgeCtx.replaced = true;
    this.state = 'closed';
    return Promise.resolve();
  }
}
WedgeCtx.replaced = false;
class WedgeWordCtx extends WordCtx {
  constructor() {
    super();
    this.state = WedgeWordCtx.replaced ? 'running' : 'suspended';
    if (!WedgeWordCtx.replaced) this._frozenVal = 0;
  }
  resume() {
    if (WedgeWordCtx.replaced) {
      this.state = 'running';
      this._frozenVal = undefined;
      this._t0 = Date.now();
    }
    return Promise.resolve();
  }
  close() {
    WedgeWordCtx.replaced = true;
    this.state = 'closed';
    return Promise.resolve();
  }
}
WedgeWordCtx.replaced = false;
/* Demonstrated sound on a page: a started buffer source,
 * or a started oscillator — since Matt's 2026-12-31
 * Shapes decision a find-shape choice tap answers with a
 * synthesized pop, not a spoken clip, and the recovery
 * proof below must hear it for the sound it is. */
function startedSources() {
  let n = 0;
  for (const ctx of FakeAudioContext.instances) {
    n += ctx.sources.length;
    n += (ctx.oscillators || []).filter((o) => o.started).length;
  }
  return n;
}
function wedgeAll() {
  WedgeCtx.replaced = false;
  for (const ctx of FakeAudioContext.instances) {
    if (ctx.state === 'running') ctx.suspend();
  }
}


/* Arrival Phases (2026-12-31): the wedged/locked FAILED
 * verdict on Word and Shapes now lands where the song
 * lives — on the pattern visit a plan landing stands.
 * The harness's fragment boots are direct entries (and
 * its wordScripts list predates the pattern machinery),
 * so the visit drives boot the pages' document scripts
 * with the plan seeded. */
function seedPlan(w, subject) {
  const plan = { v: 1, subjects: [subject], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: subject === 'words',
    countMode: 'encoding', countSnapshot: null, pendingCount: subject === 'counting',
    shapesSnapshot: null, pendingShapes: subject === 'shapes' };
  w.sessionStorage.setItem('solve-session:/test/', JSON.stringify(plan));
}
function evalDocumentScripts(w) {
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
}
function bootWordVisit(ctx) {
  WordCtx.sounded = [];
  WordCtx.sources = [];
  WordCtx.instances = [];
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = ctx || WordCtx;
  w.fetch = (url) => {
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  seedPlan(w, 'words');
  evalDocumentScripts(w);
  return dom;
}
function bootShapeVisit(ctx, fetchImpl, opts) {
  opts = opts || {};
  FakeAudioContext.instances = [];
  const dom = new JSDOM(shapeHtml, {
    url: 'https://mathachoo.com/test/shape-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.Math.random = () => 0;
  w.AudioContext = ctx || ClockCtx;
  w.fetch = fetchImpl || fakeFetch;
  if (opts.proof) w.sessionStorage.setItem('mathachoo:sound-proven', '1');
  seedPlan(w, 'shapes');
  evalDocumentScripts(w);
  return dom;
}
async function leaveVisit(dom, what) {
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    what + ': the entry visit stands');
  doc.getElementById('new-mystery').click();
}

/* Repros 12/17, Count: from the wedged state, the
 * un-mute/retry gesture restores DEMONSTRATED playback
 * in-page — twice, the second time after a mid-page
 * re-wedge and a full mute cycle. */
async function countWedgeRecovery() {
  WedgeCtx.replaced = false;
  const dom = bootCount(null, { scenario: 'arrival', ctx: WedgeCtx });
  const doc = dom.window.document;
  await leaveVisit(dom, 'wedge count');
  await until(() => toggleState(dom) === 'failed',
    'wedge count: the wedged entry judges failed');
  toggle(doc).click();
  eq(toggleState(dom), 'loading',
    'wedge count: LOADING from the tap');
  await until(() => toggleState(dom) === 'ready',
    'wedge count: the reset restores WORKING', 15000);
  let before = startedSources();
  doc.getElementById('chant-replay').click();
  await until(() => startedSources() > before,
    'wedge count: Hear again demonstrably sounds after recovery');
  /* wedge it again, mid-page */
  wedgeAll();
  toggle(doc).click();
  eq(toggleState(dom), 'muted',
    'wedge count: the mute from a working display still mutes');
  toggle(doc).click();
  await until(() => toggleState(dom) === 'ready',
    'wedge count: the un-mute resets and restores WORKING again', 15000);
  before = startedSources();
  doc.getElementById('chant-replay').click();
  await until(() => startedSources() > before,
    'wedge count: Hear again sounds after the second recovery');
  dom.window.close();
}

/* Repros 12/17, Word: the same recovery on the chant
 * page — its voices ride their own context, its song
 * the transport's; the one reset path clears both. */
async function wordWedgeRecovery() {
  WedgeWordCtx.replaced = false;
  const dom = bootWordVisit(WedgeWordCtx);
  const doc = dom.window.document;
  await leaveVisit(dom, 'wedge word');
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'wedge word: the wedged entry judges failed');
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'wedge word: the reset restores WORKING', 15000);
  await until(() => doc.querySelector('[data-letter]'),
    'wedge word: the keyboard is built', 15000);
  const before = WordCtx.sources.length;
  doc.querySelector('[data-letter]').click();
  await until(() => WordCtx.sources.length > before,
    'wedge word: a letter demonstrably sounds after recovery');
  dom.window.close();
}

/* Repro 17, Shapes: the page whose lever was dead on
 * device. The same wedged recovery must hold here —
 * parity, not a per-page accident. */
async function shapeWedgeRecovery() {
  WedgeCtx.replaced = false;
  const dom = bootShapeVisit(WedgeCtx);
  const doc = dom.window.document;
  await leaveVisit(dom, 'wedge shapes');
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'wedge shapes: the wedged entry judges failed');
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'wedge shapes: the reset restores WORKING', 15000);
  const before = startedSources();
  doc.querySelector('#shape-choices button').click();
  await until(() => startedSources() > before,
    'wedge shapes: a choice demonstrably sounds after recovery');
  dom.window.close();
}

/* Repros 13+14+15 on the real Word page: the chant
 * demonstrably plays under a landed failed verdict —
 * the verdict heals with no tap on the icon; the icon,
 * now truthfully showing WORKING, mutes on tap (the
 * only mute there is); one un-mute tap restores
 * demonstrated playback. */
async function wordHealThenTap() {
  UnlockableWordCtx.gesture = false;
  const dom = bootWordVisit(UnlockableWordCtx);
  const doc = dom.window.document;
  await leaveVisit(dom, 'heal');
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'heal: the locked arrival judges failed');
  UnlockableWordCtx.gesture = true;
  await until(() => doc.querySelector('[data-letter]'),
    'heal: the keyboard is built', 15000);
  doc.querySelector('[data-letter]').click();
  await until(() => WordCtx.sources.length > 0,
    'heal: the letter demonstrably sounds under the failed state');
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'heal: the verdict clears with NO tap on the icon (Repro 13)');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'heal: the note retires');
  eq(doc.getElementById('chant-replay').hidden, false,
    'heal: Hear again returns');
  doc.getElementById('sound-toggle').click();
  eq(dom.window.ReadingQuest.soundState(), 'muted',
    'tap: from the WORKING display the tap mutes (Repro 14)');
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'tap: ONE un-mute tap restores WORKING (Repro 15)');
  const beforeTap = WordCtx.sources.length;
  doc.querySelector('[data-letter]').click();
  await until(() => WordCtx.sources.length > beforeTap,
    'tap: sound demonstrably plays after the un-mute');
  UnlockableWordCtx.gesture = false;
  dom.window.close();
}

/* Repro 16: WORKING is a session fact. Page A proves
 * sound and writes the proof; page B (Shapes, its own
 * song locked out) inherits it — WORKING, never OFF,
 * its Start seat kept. */
async function sessionFlow() {
  const a = bootWord(false, {});
  await until(() => a.window.ReadingQuest.soundState() === 'ready',
    'session: page A proves sound');
  eq(a.window.sessionStorage.getItem('mathachoo:sound-proven'), '1',
    'session: page A writes the proof');
  a.window.close();
  const dom = bootShape(null, { ctx: LockedClockCtx, proof: true });
  const doc = dom.window.document;
  let sawFailed = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    const st = dom.window.ShapeQuest.soundState();
    if (st === 'failed') { sawFailed = true; break; }
    if (st === 'ready') break;
    await sleep(25);
  }
  eq(sawFailed, false, 'session: page B never presents OFF');
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'session: page B presents WORKING on the inherited proof');
  await until(() => doc.getElementById('chant-replay').hidden === false,
    'session: page B keeps its Hear again seat (no failed exit)', 15000);
  dom.window.close();
}

/* Repro 16(b): a FRESH page (no proof) judged failed —
 * one un-mute tap on the icon restores demonstrated
 * playback, first tap, on Shapes. */
async function shapesFreshUnmute() {
  UnlockableClockCtx.gesture = false;
  const dom = bootShapeVisit(UnlockableClockCtx);
  const doc = dom.window.document;
  await leaveVisit(dom, 'fresh shapes');
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'fresh shapes: the locked entry judges failed');
  UnlockableClockCtx.gesture = true;
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'fresh shapes: ONE un-mute tap restores WORKING', 15000);
  const before = startedSources();
  doc.querySelector('#shape-choices button').click();
  await until(() => startedSources() > before,
    'fresh shapes: a choice demonstrably sounds after the tap');
  UnlockableClockCtx.gesture = false;
  dom.window.close();
}

/* The pop heal (2026-12-31): on the find-shape page the
 * commonest sound is the choice tap's pop — an
 * oscillator blip that bypassed the voices transport's
 * clip-start choke point, so it never fed the judge's
 * heal and a failed verdict stood over working pops for
 * a whole session (the Fire/Silk screenshot: "Sound
 * off" painted while the page sounded). The pop now
 * reports its start like any clip: one choice tap on a
 * running context clears the verdict, no icon tap. */
async function shapesPopHeal() {
  UnlockableClockCtx.gesture = false;
  const dom = bootShapeVisit(UnlockableClockCtx);
  const doc = dom.window.document;
  await leaveVisit(dom, 'pop heal');
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'pop heal: the locked entry judges failed');
  UnlockableClockCtx.gesture = true;
  const before = startedSources();
  doc.querySelector('#shape-choices button').click();
  await until(() => startedSources() > before,
    'pop heal: the choice pop demonstrably sounds');
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'pop heal: the pop clears the verdict with NO tap on the icon');
  UnlockableClockCtx.gesture = false;
  dom.window.close();
}

/* Repro 19 (Matt, 2026-12-31 22:33): a counting
 * presentation that marched in silence must move the
 * verdict — the counting channel's silent settle is an
 * OBSERVATION the judge takes through noteSilent with
 * a reason. 'pending' (the channel's loads still in
 * flight, or its context never yet unlocked on this
 * page) caps the face at LOADING: the state may not
 * stand at WORKING over a presentation it knows ran
 * silent, and the observation stands until PLAYBACK —
 * loads landing re-derive the probes but do not clear
 * it. 'dead' keeps Repro 16's outright demotion. */
async function judgeSilentObservation() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const fakeToggle = () => {
    const t = { judged: 'ready',
      setJudged: (v) => { t.judged = v; } };
    return t;
  };
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  {
    const t = fakeToggle();
    let voicesLoad = yes;
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => false, noteProven: () => {} });
    j.judge('ex-1', [{ name: 'song', load: yes },
      { name: 'voices', load: () => voicesLoad() }]);
    await until(() => t.judged === 'ready',
      'silent-obs: a healthy set judges ready');
    j.noteSilent('ex-1', 'pending');
    eq(t.judged, 'pending',
      'silent-obs: a silent settle caps the face at LOADING');
    j.noteVoicesSettled('ex-1');
    await sleep(80);
    eq(t.judged, 'pending',
      'silent-obs: the channel\u2019s loads landing does not clear the observation');
    j.notePlayback('ex-1');
    eq(t.judged, 'ready',
      'silent-obs: demonstrated playback clears the observation');
  }
  {
    const t = fakeToggle();
    let voicesLoad = yes;
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => false, noteProven: () => {} });
    j.judge('ex-1', [{ name: 'song', load: yes },
      { name: 'voices', load: () => voicesLoad() }]);
    await until(() => t.judged === 'ready',
      'silent-obs(convict): a healthy set judges ready');
    j.noteSilent('ex-1', 'pending');
    voicesLoad = no;
    j.noteVoicesSettled('ex-1');
    await until(() => t.judged === 'failed',
      'silent-obs(convict): loads settling as a genuine failure convicts');
  }
  dom.window.close();
}

/* The observation against the standing verdicts it must
 * temper: a proven session's inheritance (Repro 16),
 * and outright demotion — 'dead', with the reason-less
 * call keeping its meaning. */
async function judgeSilentProofAndDead() {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', {
    url: 'https://mathachoo.com/test/', runScripts: 'dangerously' });
  dom.window.eval(read('solve-sound-judge.js'));
  const Judge = dom.window.SolveSoundJudge;
  const fakeToggle = () => {
    const t = { judged: 'ready',
      setJudged: (v) => { t.judged = v; } };
    return t;
  };
  const yes = () => Promise.resolve(true);
  const no = () => Promise.resolve(false);
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => true, noteProven: () => {} });
    j.judge('ex-1', [{ name: 'song', load: no },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'ready',
      'silent-obs(proof): the inheritance stands ready');
    j.noteSilent('ex-1', 'pending');
    eq(t.judged, 'pending',
      'silent-obs(proof): the observation tempers the inheritance to LOADING');
    j.notePlayback('ex-1');
    eq(t.judged, 'ready',
      'silent-obs(proof): playback restores the inherited ready');
  }
  {
    const t = fakeToggle();
    const j = Judge.create({ toggle: t, boundMs: 150,
      sessionProven: () => false, noteProven: () => {} });
    j.judge('ex-1', [{ name: 'song', load: yes },
      { name: 'voices', load: yes }]);
    await until(() => t.judged === 'ready',
      'silent-obs(dead): a healthy set judges ready');
    j.noteSilent('ex-1', 'dead');
    eq(t.judged, 'failed',
      'silent-obs(dead): a dead settle demotes outright');
    j.noteSilent('ex-2', 'pending');
    eq(t.judged, 'failed',
      'silent-obs(dead): another key\u2019s observation changes nothing');
    j.noteSilent('ex-1');
    eq(t.judged, 'failed',
      'silent-obs(dead): a reason-less call keeps the demote meaning');
  }
  dom.window.close();
}

/* Repro 20 (Matt, 2027-01-01 ~05:31, via the VCR chat): on the
 * tens link the counting never sounded on that load at all —
 * the opening presentation highlighted in silence, and neither
 * the sound toggle nor Hear again ever brought it back. The
 * loads were NOT the gate (the probes passed; the face stood
 * at LOADING under the silent-settle cap). What latched was
 * the counting transport's ONE tracked resume attempt: issued
 * gesture-lessly at boot, its promise pends forever on iOS,
 * and the attempt's only expiry ran through playBuffer —
 * which a silent march never calls — so no later gesture ever
 * issued a fresh resume() on that context. PendingResumeCtx
 * models exactly that: resume() with no gesture behind it
 * returns a promise that never settles and the state never
 * flips; a resume() issued while a gesture stands flips it.
 * The pin: a silent settle followed by the un-mute tap must
 * restore audible rendering on that very load — the toggle's
 * hurry reaches the channel, and the next Hear again VOICES. */
class PendingResumeCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() {
    if (PendingResumeCtx.gesture) {
      this.state = 'running';
      return Promise.resolve();
    }
    return new Promise(() => {}); // pends — no gesture yet
  }
}
PendingResumeCtx.gesture = false;
function chantStarted() {
  let n = 0;
  for (const ctx of FakeAudioContext.instances) {
    for (const s of ctx.sources) {
      if (s.started && s.buffer && s.buffer.__slice) n++;
    }
  }
  return n;
}
async function drainChant() {
  /* The fake contexts' sources end only when the suite ends
   * them (count-fake-audio.cjs), so draining is active: end
   * the oldest live slice, flush, repeat — each chain step
   * starts the next — until the door is quiet. (Polling for
   * quiet can never work here: a started source stays live
   * until it is finished by hand.) */
  for (let i = 0; i < 200; i++) {
    await flush();
    let live = null;
    for (const ctx of FakeAudioContext.instances) {
      for (const s of ctx.sources) {
        if (s.started && !s.ended && s.buffer && s.buffer.__slice) { live = s; break; }
      }
      if (live) break;
    }
    if (!live) return;
    live.finish();
  }
  throw new Error('drainChant: the chant never settled');
}

async function countPendingResumeRepro20() {
  PendingResumeCtx.gesture = false;
  const dom = bootCount(null, { scenario: 'tens', ctx: PendingResumeCtx });
  const doc = dom.window.document;
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'repro20: the tens arrival opens');
  eq(chantStarted(), 0,
    'repro20: the opening presentation sounded nothing');
  eq(toggleState(dom), 'loading',
    'repro20: the silent settle caps the face at LOADING (loads passed, nothing has sounded)');
  /* Let the boot's gesture-less resume attempt grow
   * unambiguously stale, as it was on the device by the
   * time Matt reached for the levers. */
  await sleep(1000);
  /* The un-mute tap: the toggle stands at LOADING, so the tap
   * is the hurry — and the hurry must reach the channel: a
   * fresh resume, issued inside this gesture, on the context
   * the boot attempt latched. */
  PendingResumeCtx.gesture = true;
  toggle(doc).click();
  await until(() => FakeAudioContext.instances.some(
    (c) => c.voicesCtx && c.state === 'running'),
    'repro20: the un-mute tap unlocks the counting context');
  /* Hear again now renders audibly on this very load. */
  doc.getElementById('entry-replay').click();
  await until(() => chantStarted() > 0,
    'repro20: the first replay after the un-mute voices');
  await drainChant();
  await until(() => toggleState(dom) === 'ready',
    'repro20: demonstrated playback lands WORKING');
  /* And it stays working (stickiness): the next
   * replay voices too, no second rescue needed. */
  const before = chantStarted();
  doc.getElementById('entry-replay').click();
  await until(() => chantStarted() > before,
    'repro20: the next replay voices too — the channel stays recovered');
  await drainChant();
  PendingResumeCtx.gesture = false;
  dom.window.close();
}

async function main() {
  await countPendingResumeRepro20();
  await judgeSilentObservation();
  await judgeSilentProofAndDead();
  await countWedgeRecovery();
  await wordWedgeRecovery();
  await shapeWedgeRecovery();
  await wordHealThenTap();
  await sessionFlow();
  await shapesFreshUnmute();
  await shapesPopHeal();
  console.log('sound-state-recovery.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
