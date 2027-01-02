'use strict';
/* The doubled arrival song (Matt, device play on the
 * Count arrival page, 2027-01-01, build 44035df; three
 * opens went doubled, clean, doubled): the song starts,
 * a second copy starts on its own offset in time, Stop
 * stops only one, and the page settles wedged — Sing
 * wearing the greyscale muted face and the corner toggle
 * showing muted while a song nobody can stop sings on.
 *
 * Root cause, proven at the transport below: there is
 * only ever ONE jingle object per song — the doubling is
 * not two players. A deferred attempt (the context
 * suspended at presentation) re-enters its starter from
 * two independent doors — the defer poll and the kicked
 * resume's settle. The first re-entry starts the source;
 * a later one finds the attempt's OWN source among the
 * sounding clips, reads it as a rival song still to wait
 * for, and holds the live song "waiting" until the defer
 * deadline — whose abort released the handle of the
 * SOUNDING source. The orphan: still sounding, owned by
 * nothing (playing()/sounding() read false, fade() has
 * nothing to stop, the sound judge's clock is blind to
 * it, so the exercise judges FAILED and both faces grey
 * — the wedge). The next fresh attempt — a Sing press's
 * unclaim-and-play — then starts a second copy over the
 * orphan, and Stop fades only the tracked one.
 *
 * The fix (quest-audio.js, the shared jingle machinery):
 * a started attempt stands down the whole defer
 * machinery, and abort() never releases a started
 * handle. These pins force each ordering deterministically
 * — held resumes, held decodes, real timers — at the
 * transport, then drive all three Solve arrival pages
 * through the tap-while-deferred ordering and pin the
 * end state: exactly one instance, Stop stops it, both
 * faces tell the truth. The sibling drives are the
 * class check: the machinery is shared, so Word and
 * Shapes stood under the same shape until the same fix. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log('  ok - ' + msg);
  else { failures++; console.error('  FAIL - ' + msg); }
}
function eq(a, b, msg) {
  if (Object.is(a, b)) console.log('  ok - ' + msg);
  else {
    failures++;
    console.error('  FAIL - ' + msg + ' (got ' + a + ', want ' + b + ')');
  }
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- the transport, with held doors ---------- */

/* A context whose resume() and decodeAudioData() settle
 * only when the test releases them — the harness hand on
 * the two timings the race turns on. Sources log every
 * start and stop. */
function freshTransport(opts) {
  opts = opts || {};
  const storage = new Map();
  global.sessionStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k) };
  global.location = { pathname: '/test/count-quest.html' };
  global.document = { hidden: false };
  const log = { starts: [], stops: [] };
  const world = { log, heldResumes: [], heldDecodes: [] };
  class Ctx {
    constructor() {
      this.state = opts.running ? 'running' : 'suspended';
      this._t0 = Date.now(); this._frozen = 0; this.destination = {};
    }
    /* A faithful clock: currentTime advances with wall
     * time while the context runs and freezes while it
     * does not — the property the transport's advancement
     * watch reads (a running context whose clock never
     * moves is the wedged shape, not a healthy fake). */
    get currentTime() {
      return this.state === 'running'
        ? (Date.now() - this._t0) / 1000 : this._frozen;
    }
    resume() {
      if (!opts.holdResume) { this.state = 'running'; return Promise.resolve(); }
      return new Promise((res) => world.heldResumes.push(() => {
        this.state = 'running'; res();
      }));
    }
    decodeAudioData() {
      const buf = { duration: 19.163, sampleRate: 48000,
        length: 919824, numberOfChannels: 2,
        getChannelData: () => new Float32Array(8) };
      if (!opts.holdDecode) return Promise.resolve(buf);
      return new Promise((res) => world.heldDecodes.push(() => res(buf)));
    }
    createBufferSource() {
      const src = { buffer: null, onended: null,
        connect() {}, disconnect() {},
        start() { log.starts.push(src); },
        stop(t) { log.stops.push({ src, at: t }); } };
      return src;
    }
    createGain() {
      return { gain: { value: 1, setValueAtTime() {},
          cancelScheduledValues() {},
          exponentialRampToValueAtTime() {} }, connect() {} };
    }
  }
  world.releaseResumes = () => {
    const held = world.heldResumes.splice(0);
    held.forEach((fn) => fn());
  };
  world.releaseDecodes = () => {
    const held = world.heldDecodes.splice(0);
    held.forEach((fn) => fn());
  };
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  global.fetch = () => Promise.resolve({ ok: true,
    arrayBuffer: async () => ({}) });
  for (const mod of ['counting-numbers', 'quest-songs', 'quest-audio']) {
    delete require.cache[require.resolve('./' + mod)];
  }
  global.CountingNumbers = require('./counting-numbers');
  global.QuestSongs = require('./quest-songs');
  const QuestAudio = require('./quest-audio');
  world.audio = QuestAudio.create({ isSoundOn: () => true,
    isSoundAllowed: () => true });
  world.audio.setJingleExercise('visit-cq-arrival-1');
  return world;
}

/* The Sing press's own move (playOpeningFresh): unclaim,
 * then play. Returns the handle play() gave it. */
function singPress(audio) {
  audio.resetFindOutWhyClaim();
  return audio.playFindOutWhy();
}

/* The settled truth after any ordering: one source ever,
 * still tracked as playing and sounding, its promise
 * true; a press refused; Stop stops the only source. */
async function assertOneTrueSong(w, label) {
  eq(w.log.starts.length, 1, label + ': exactly one source ever started');
  eq(w.audio.findOutWhyPlaying(), true,
    label + ': the song still reads playing past the defer deadline');
  eq(w.audio.findOutWhySounding(), true,
    label + ': the song still reads sounding past the defer deadline');
  eq(singPress(w.audio), null,
    label + ': a Sing press while it sings starts no second copy');
  eq(w.log.starts.length, 1, label + ': still one source after the press');
  w.audio.fadeFindOutWhy();
  await tick(60);
  eq(w.log.stops.length, 1,
    label + ': Stop stops the one source — nothing sings on');
  eq(w.audio.findOutWhyPlaying(), false,
    label + ': nothing reads playing after Stop');
}

async function orderingTapFirst() {
  /* (i) The tap lands before the auto-start: context
   * already running, the press arrives while the song
   * is still loading. The attempt stands; the load
   * starts it; no second copy ever. (The ordering that
   * already held — pinned so it stays held.) */
  const w = freshTransport({ running: true, holdDecode: true });
  const h = w.audio.playFindOutWhy();
  ok(h, 'tap-first: the auto-start attempt stands');
  eq(singPress(w.audio), null,
    'tap-first: the press during the load starts no rival attempt');
  await tick(40); /* the fetch->decode chain has pended */
  w.releaseDecodes();
  await tick(60);
  eq(await h.promise, true, 'tap-first: the attempt lands true');
  await tick(2700);
  await assertOneTrueSong(w, 'tap-first');
}

async function orderingAutoStartFirst() {
  /* (ii) The auto-start lands before any tap: the press
   * is a stop's business, never a second start; a press
   * after the stop is a deliberate replay — sequential,
   * never overlapping. */
  const w = freshTransport({ running: true });
  const h = w.audio.playFindOutWhy();
  await tick(60);
  eq(await h.promise, true, 'auto-first: the attempt lands true');
  eq(singPress(w.audio), null,
    'auto-first: a press over the singing song starts no second copy');
  w.audio.fadeFindOutWhy();
  await tick(60);
  eq(w.log.stops.length, 1, 'auto-first: Stop stops the song');
  const replay = singPress(w.audio);
  ok(replay, 'auto-first: a press after the stop is a fresh replay');
  await tick(60);
  eq(w.log.starts.length, 2, 'auto-first: the replay starts');
  ok(w.log.stops[0].at !== undefined,
    'auto-first: the first source stopped before the replay started');
  eq(w.audio.findOutWhyPlaying(), true, 'auto-first: the replay plays');
  w.audio.fadeFindOutWhy();
  await tick(60);
}

async function orderingTapWhileFiring() {
  /* (iii) THE defect ordering: the attempt defers on a
   * suspended context; the tap's unlock is the very
   * gesture that lets its kicked resume land — the poll
   * and the resume settle race to re-enter the starter,
   * and the song starts under both. */
  const w = freshTransport({ holdResume: true });
  const h = w.audio.playFindOutWhy();
  await tick(60); /* loaded; deferred: kicked + polling */
  eq(singPress(w.audio), null,
    'tap-while-firing: the press during the defer starts no rival');
  w.audio.unlockAudio(); /* the tap's pointerdown door */
  w.releaseResumes();    /* the gesture's unlock lands */
  await tick(80);
  eq(w.log.starts.length, 1, 'tap-while-firing: the song starts once');
  eq(await h.promise, true, 'tap-while-firing: the attempt lands true');
  await tick(2800); /* past the defer deadline */
  await assertOneTrueSong(w, 'tap-while-firing');
}

async function orderingSlowLoad() {
  /* (iv) The load-latency ordering (Matt's third open):
   * the tap and its unlock land while the song is still
   * loading; the load then completes into a suspended
   * context, the attempt defers, and the held resume
   * lands under it — a silence beat, then the song. */
  const w = freshTransport({ holdResume: true, holdDecode: true });
  const h = w.audio.playFindOutWhy();
  await tick(30); /* the load is still out */
  w.audio.unlockAudio();
  eq(singPress(w.audio), null,
    'slow-load: the press during the load starts no rival attempt');
  w.releaseDecodes();
  await tick(40); /* loaded into suspension: kicked + polling */
  w.releaseResumes();
  await tick(80);
  eq(w.log.starts.length, 1, 'slow-load: the song starts once');
  eq(await h.promise, true, 'slow-load: the attempt lands true');
  await tick(2800);
  await assertOneTrueSong(w, 'slow-load');
}

/* ---------- the three arrival pages ---------- */

const { JSDOM } = require('jsdom');
const harness = require('./test-helpers/sound-state-harness.cjs');
const { bootCount, toggleState, UnlockableClockCtx,
  wordHtml, fakeFetch } = harness;
/* The Word harness's statics (sounded / sources /
 * instances) live on the BASE WordCtx even when the
 * unlockable subclass is the page's context class. */
const WordStatics = harness.WordCtx;
const UnlockableWordCtx = harness.UnlockableWordCtx;

async function until(fn, label, capMs) {
  const start = Date.now();
  while (Date.now() - start < (capMs || 15000)) {
    if (fn()) return;
    await tick(25);
  }
  throw new Error('timed out: ' + label);
}
const sleep = tick;

/* The page harness's unlockable contexts resume
 * INSTANTLY — a promise already resolved — and an
 * instant resume cannot express the straddle: the
 * kicked resume always settles before any start, and
 * the start consumes the last poll, so no re-entry is
 * left to orphan the song. A real browser's resume()
 * takes real time (on the device, tens to hundreds of
 * milliseconds inside the gesture), which is exactly
 * the window the defect lives in. These subclasses hold
 * the flip for 180ms — two poll cycles — so the page
 * drives force the same ordering the transport pins
 * force with the held resume. */
class SlowUnlockClockCtx extends UnlockableClockCtx {
  resume() {
    if (!UnlockableClockCtx.gesture) return Promise.resolve();
    return new Promise((res) => setTimeout(() => {
      super.resume(); res();
    }, 180));
  }
}
class SlowUnlockWordCtx extends UnlockableWordCtx {
  resume() {
    if (!UnlockableWordCtx.gesture) return Promise.resolve();
    return new Promise((res) => setTimeout(() => {
      super.resume(); res();
    }, 180));
  }
}

/* One page drive, the parent's shape: the page stands
 * silent (locked context), a tap unlocks it while the
 * page's own attempt is still deferred; the song must
 * sing exactly once, past the defer deadline and the
 * judge's bound both faces must tell the truth, and
 * Stop must stop everything. */
async function driveArrival(label, boot, singOf, stateOf, songLive) {
  const dom = await boot();
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    label + ': the entry visit stands');
  const sing = singOf(doc);
  ok(!!sing, label + ': the visit Sing stands');
  UnlockableClockCtx.gesture = true;
  if (label === 'word') UnlockableWordCtx.gesture = true;
  sing.dispatchEvent(new dom.window.MouseEvent('pointerdown',
    { bubbles: true }));
  try {
    await until(() => songLive(dom).sounding,
      label + ': the unlock starts the song', 1500);
  } catch (e) {
    sing.click(); /* nothing sang: the start press */
    await until(() => songLive(dom).sounding,
      label + ': the song sounds after the tap');
  }
  await sleep(5200); /* past the defer deadline AND the judge bound */
  const live = songLive(dom);
  eq(live.started, 1, label + ': exactly one song source ever started');
  eq(live.sounding, true,
    label + ': the one song is still sounding — none orphaned');
  eq(sing.dataset.singFace, 'singing',
    label + ': Sing wears the singing face while it sings');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    label + ': Sing is labelled Stop while it sings');
  eq(stateOf(dom), 'ready',
    label + ': the corner toggle tells the truth (ready, not failed/muted)');
  sing.click(); /* Stop */
  await sleep(1300);
  const after = songLive(dom);
  eq(after.sounding, false, label + ': Stop stops ALL singing');
  eq(after.started, 1, label + ': no second copy ever appeared');
  eq(sing.dataset.singFace, 'quiet',
    label + ': Sing settles quiet after Stop');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
    label + ': Sing is labelled Sing after Stop');
  eq(stateOf(dom), 'ready',
    label + ': the toggle stays truthful after Stop');
  dom.window.close();
}

function countSongLive() {
  const started = harness.songSources();
  return { started: started.length,
    sounding: started.some((entry) => entry.s.live) };
}

async function countArrival() {
  UnlockableClockCtx.gesture = false;
  await driveArrival('count',
    () => bootCount(null, { scenario: 'arrival', ctx: SlowUnlockClockCtx }),
    (doc) => doc.querySelector('.visit-sing'),
    (dom) => toggleState(dom),
    () => countSongLive());
}

function bootWordVisitUnlockable() {
  WordStatics.sounded = []; WordStatics.sources = [];
  WordStatics.instances = [];
  UnlockableWordCtx.gesture = false;
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = SlowUnlockWordCtx;
  w.fetch = (url) => {
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  w.sessionStorage.setItem('solve-session:/test/', JSON.stringify({
    v: 1, subjects: ['words'], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: true,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: false }));
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return dom;
}

function wordSongLive() {
  /* The Word fake's sources enter the log at start()
   * itself and carry no started flag: presence is the
   * start, `stopped` the end. */
  const songs = WordStatics.sources.filter((s) =>
    s.buffer && String(s.buffer.__url || '').includes('lets-find-out-why'));
  return { started: songs.length,
    sounding: songs.some((s) => !s.stopped) };
}

async function wordArrival() {
  await driveArrival('word',
    () => bootWordVisitUnlockable(),
    (doc) => doc.querySelector('.visit-sing'),
    (dom) => dom.window.ReadingQuest.soundState(),
    () => wordSongLive());
}

function bootShapeVisitUnlockable() {
  harness.FakeAudioContext.instances = [];
  const dom = new JSDOM(harness.shapeHtml, {
    url: 'https://mathachoo.com/test/shape-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.Math.random = () => 0;
  w.AudioContext = SlowUnlockClockCtx;
  w.fetch = fakeFetch;
  w.sessionStorage.setItem('solve-session:/test/', JSON.stringify({
    v: 1, subjects: ['shapes'], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: true }));
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return dom;
}

async function shapeArrival() {
  UnlockableClockCtx.gesture = false;
  await driveArrival('shapes',
    () => bootShapeVisitUnlockable(),
    (doc) => doc.querySelector('.visit-sing'),
    (dom) => dom.window.ShapeQuest.soundState(),
    () => countSongLive());
}

(async () => {
  await orderingTapFirst();
  await orderingAutoStartFirst();
  await orderingTapWhileFiring();
  await orderingSlowLoad();
  await countArrival();
  await wordArrival();
  await shapeArrival();
  console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILURES');
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
