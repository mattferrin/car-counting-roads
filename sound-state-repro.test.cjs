'use strict';
/* The TRUTHFUL SOUND STATE — the reopened gate (Repros
 * #9/#10, Matt, 2026-12-30 evening), split from
 * sound-state-pages.test.cjs at the file cap. The drives:
 *
 * REPRO 9 — the EXACT scenario links (Count arrival and
 * fresh, Word arrival and rival, Shapes arrival) under a
 * genuinely locked context (suspended, clock frozen,
 * programmatic resume never takes — the iOS link-open
 * shape), repeated, with and without a stale opening-song
 * claim left in sessionStorage by a previous document in
 * the tab. Before the fix, a claimed entry's refused
 * attempt handed the judge a null handle and it judged
 * the CELEBRATION song's load instead: ready in ~100 ms,
 * icon on, no song ever attempted — while the first,
 * unclaimed open judged failed. Every repetition of
 * every link must now land the SAME outcome: failed, the
 * failed exit taken, the sound-off note standing.
 *
 * REPRO 10 — the FALSE FAILED on the natural path: a
 * locked entry judged muted, yet the first tap's clips
 * sounded. The verdict is not latched at the deal: the
 * first tap (the unlock gesture) re-judges the exercise,
 * the retry's song evidence requires a RUNNING clock,
 * and the state must clear to ready — icon on, note
 * retired, Hear again back — with the tap's own clip
 * sounding. A state that sits muted over working sound
 * is the same lie as icon-on silence.
 * Run with NODE_PATH=<jsdom>. */
/* The TRUTHFUL SOUND STATE on the real pages (Matt,
 * 2026-12-30) — the page drives of sound-state.test.cjs's
 * promises, split out at the file cap: a failed essential
 * set on fresh entry renders the muted arrival BEFORE any
 * player interaction (icon off, no Start, no Hear again,
 * the sound-off note standing, progression working
 * silently into the next exercise, which is judged on its
 * own); a healthy set renders normally and the opening
 * song actually plays — a started, advancing source, not
 * a mere attempt; a song that starts inside the locked
 * window and never sounds (Repro #8) judges FAILED on the
 * detector's bound instead of settling as if played.
 * The reopened gate (Repros #9/#10, 2026-12-30 evening)
 * adds: the EXACT scenario links under a locked context,
 * repeated, with and without a stale opening-song claim
 * from a previous document in the tab — one deterministic
 * judged outcome (failed) on Count, Word and Shapes; and
 * the first-tap re-judgement — a locked natural entry
 * that judged failed must clear to ready on the tap that
 * unlocks the context, its own clip sounding, so the
 * state never sits muted over working sound.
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

/* ================= 4. the real pages ================= */
const { FakeAudioContext, fakeFetch, flush } =
  require('./test-helpers/count-fake-audio.cjs');

/* The fake contexts, with a clock: currentTime advances
 * while the context runs and freezes while it does not —
 * the property the song watch reads. suspend() is the
 * suite's own hand on the context (the transport only
 * ever resumes). */
class ClockCtx extends FakeAudioContext {
  constructor() {
    super();
    this._t0 = Date.now();
    this._frozen = 0;
    const self = this;
    Object.defineProperty(this, 'currentTime', {
      get() {
        return self.state === 'running'
          ? (Date.now() - self._t0) / 1000 : self._frozen;
      } });
  }
  suspend() {
    this._frozen = (Date.now() - this._t0) / 1000;
    this.state = 'suspended';
    return Promise.resolve();
  }
}
/* A genuinely locked context (Repros 9/10): created
 * suspended, its clock frozen, and resume() — called
 * programmatically, with no gesture — never takes. This
 * is the iOS link-open shape. (The Word section's first
 * locked class redefined currentTime on a context whose
 * constructor had already defined it, so constructing
 * one THREW and its drive was unknowingly testing a
 * no-context page; the frozen value now rides a field
 * the getter consults, on both sections' classes.) */
class LockedClockCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() { return Promise.resolve(); }
}
function songSources() {
  const out = [];
  for (const ctx of ClockCtx.instances) {
    for (const s of ctx.sources) {
      if (s.buffer && String(s.buffer.__file)
          .includes('lets-find-out-why')) out.push({ ctx, s });
    }
  }
  return out;
}
const notFound = { ok: false, status: 404,
  arrayBuffer: () => Promise.reject(new Error('404')) };

const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-sound-judge.js',
  'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js',
  'count-arrival.js', 'count-seed.js', 'solve-stage.js', 'count-next.js', 'solve-session.js', 'count-quest.js']
  .map(read);
function bootCount(fetchImpl, opts) {
  opts = opts || {};
  FakeAudioContext.instances = [];
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' +
      (opts.scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = opts.ctx || ClockCtx;
  dom.window.fetch = fetchImpl || fakeFetch;
  if (opts.claim) {
    /* The opening song's once-per-exercise claim, as a
     * previous document in this tab left it in
     * sessionStorage (the arrival exercise ids are
     * deterministic — see playOpeningFresh). */
    dom.window.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#cq-arrival-1', '1');
  }
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
const toggle = (doc) => doc.getElementById('sound-toggle');
const toggleState = (dom) => dom.window.CountingQuest.soundState();

/* Healthy fresh entry: the song actually plays (a live
 * source on an advancing clock) and the state is ready. */

/* A locked context whose resume DOES take once the
 * suite says a gesture has happened (the class flag):
 * the first-tap shape — locked at entry, unlocked by
 * the child's own tap. */
class UnlockableClockCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() {
    if (UnlockableClockCtx.gesture) this.state = 'running';
    return Promise.resolve();
  }
}
UnlockableClockCtx.gesture = false;

/* ---------- Word: the same state on the chant page ---------- */
const wordHtml = read('word-quest.html');
const wordScripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js',
  'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'word-quest-celebration.js',
  'solve-sound.js', 'solve-sound-judge.js', 'solve-party.js', 'reading-submit.js',
  'solve-session.js', 'solve-stage.js', 'word-stage.js', 'word-quest.js']
  .map(read);
/* A word-page context: running, its clock advancing with
 * real time; clips end after their duration, songs sound
 * until stopped (the framing harness's shapes). The clock
 * getter consults _frozenVal first, so a locked subclass
 * freezes the clock by setting a field — the previous
 * locked class REDEFINED currentTime after this
 * constructor had defined it non-configurably, its
 * constructor threw, and the locked-window drive below
 * was testing a page whose AudioContext constructor
 * always failed (a no-context page), not a suspended
 * start. */
class WordCtx {
  constructor() {
    this.state = 'running';
    this.destination = {};
    this._t0 = Date.now();
    this._listeners = {};
    const self = this;
    Object.defineProperty(this, 'currentTime', {
      get() { return self._frozenVal !== undefined
        ? self._frozenVal : (Date.now() - self._t0) / 1000; } });
    WordCtx.instances.push(this);
  }
  addEventListener(type, fn) {
    (this._listeners[type] = this._listeners[type] || []).push(fn);
  }
  removeEventListener() {}
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(ab) {
    const u = (ab && ab.__url) || '';
    const song = /lets-find-out-why|look-again/.test(u);
    return Promise.resolve({ duration: song ? 19 : 0.4, __url: u,
      sampleRate: 100, length: 4000, numberOfChannels: 1,
      getChannelData: () => new Float32Array(4000) });
  }
  createBuffer(ch, len, rate) {
    return { duration: len / rate, numberOfChannels: ch,
      sampleRate: rate, length: len,
      getChannelData: () => new Float32Array(len), copyToChannel() {} };
  }
  createBufferSource() {
    const src = { buffer: null, onended: null, stopped: false,
      connect() {}, disconnect() {},
      start() {
        WordCtx.sounded.push(this.buffer.__url);
        WordCtx.sources.push(this);
        if (this.buffer.duration < 1) {
          setTimeout(() => { if (this.onended) this.onended(); },
            this.buffer.duration * 1000);
        }
      },
      stop() {
        this.stopped = true;
        const s = this;
        setTimeout(() => { if (s.onended) s.onended(); }, 0);
      } };
    return src;
  }
  createGain() {
    return { gain: { value: 1, setValueAtTime() {},
        cancelScheduledValues() {}, exponentialRampToValueAtTime() {} },
      connect() {}, disconnect() {} };
  }
}
WordCtx.instances = [];
WordCtx.sounded = [];
WordCtx.sources = [];
function bootWord(failSong, opts) {
  opts = opts || {};
  WordCtx.sounded = [];
  WordCtx.sources = [];
  WordCtx.instances = [];
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=' +
      (opts.scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = opts.ctx || WordCtx;
  w.fetch = (url) => {
    if (failSong && String(url).includes('lets-find-out-why')) {
      return Promise.resolve(notFound);
    }
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  if (opts.claim) {
    /* The opening song's claim under the arrival's
     * deterministic first-encounter id, as a previous
     * document in this tab left it. */
    w.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#wq-1-cat', '1');
  }
  for (const src of wordScripts) w.eval(src);
  return dom;
}


/* The first-tap shape for the word page: locked until
 * the suite's gesture flag, then resume takes. */
class LockedCtx extends WordCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozenVal = 0;
  }
  resume() { return Promise.resolve(); } // never takes: no gesture yet
}
class UnlockableWordCtx extends WordCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozenVal = 0;
  }
  resume() {
    if (UnlockableWordCtx.gesture) {
      this.state = 'running';
      this._frozenVal = undefined;
      this._t0 = Date.now();
    }
    return Promise.resolve();
  }
}
UnlockableWordCtx.gesture = false;

/* ---------- Shapes: the same wiring, third page ---------- */
const shapeHtml = read('shape-quest.html');
const shapeScripts = ['profiles.js', 'word-quest-settings.js', 'counting-numbers.js', 'counting-bank.js',
  'reading-rotation.js', 'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-sound-judge.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'counting-voices.js', 'reading-submit.js', 'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
  .map(read);
function bootShape(fetchImpl, opts) {
  opts = opts || {};
  FakeAudioContext.instances = [];
  const dom = new JSDOM(shapeHtml, {
    url: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-shape',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = opts.ctx || ClockCtx;
  dom.window.fetch = fetchImpl || fakeFetch;
  if (opts.claim) {
    dom.window.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#sq-arrival-circle', '1');
  }
  for (const src of shapeScripts) dom.window.eval(src);
  return dom;
}


/* Repro 9 (Matt, 2026-12-30 18:13): the EXACT arrival
 * link, opened repeatedly in one tab — the first open
 * judged failed (icon off), later opens of the same link
 * stood icon-on with no song ever attempted. Proven
 * mechanism: the opening song's claim, taken by a
 * previous document in the tab (a started song, or a
 * pending attempt a tap faded shut) under this arrival's
 * deterministic exercise id, refused play() at the next
 * entry; the judge, handed the null handle, judged the
 * CELEBRATION song's load in its place and landed ready.
 * The fix is two-sided — the arrival resets its own
 * claim and attempts fresh (playOpeningFresh), and a
 * null handle at an arrival judges failed, never a
 * substitute — so claimed and unclaimed opens of the
 * exact link, repeated, land the SAME outcome under a
 * locked context: failed, the failed exit taken, the
 * note standing. */
async function countArrivalLockedRepeats() {
  for (const claim of [false, true, false, true]) {
    const dom = bootCount(null,
      { scenario: 'arrival', ctx: LockedClockCtx, claim });
    const doc = dom.window.document;
    await until(() => toggleState(dom) === 'failed',
      'arrival repeats: claimed=' + claim + ' judges failed');
    eq(dom.window.CountingQuest.arrivalState(), 'open',
      'arrival repeats: claimed=' + claim + ' took the failed exit');
    eq(doc.getElementById('chant-replay').hidden, true,
      'arrival repeats: claimed=' + claim + ' — no Start over silence');
    eq(doc.getElementById('entry-muted-note').hidden, false,
      'arrival repeats: claimed=' + claim + ' — the note stands');
    const ghost = doc.getElementById('entry-muted-note')
      .querySelector('.ss-ghost');
    ok(ghost && ghost.tagName === 'SPAN',
      'arrival repeats: claimed=' + claim +
        ' — the dashed ghost stands in the muted seat (never a button)');
    eq(songSources().length, 0,
      'arrival repeats: claimed=' + claim +
        ' — no song source ever sounded on a locked context');
    dom.window.close();
  }
  /* And the plain fresh link under a stale claim: the
   * same refusal, the same lie, the same fix. */
  const dom = bootCount(null, { scenario: 'fresh', ctx: LockedClockCtx, claim: true });
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'fresh claimed: judges failed, not load-ready');
  eq(doc.getElementById('entry-muted-note').hidden, false,
    'fresh claimed: the note stands');
  dom.window.close();
}

/* Repro 10 (Matt, 2026-12-30 18:16): the FALSE FAILED —
 * natural entry judged muted, yet the numbers answered
 * audibly when tapped. The deal-time verdict was made on
 * a context no gesture on the page had unlocked; the
 * first tap is that gesture, and the state must re-judge
 * on it: once playback demonstrably can happen, "muted"
 * over working sound is the same lie as icon-on silence.
 * Here the context stays locked until the suite's tap,
 * the tap unlocks it, and the verdict must clear to
 * ready — icon on, note retired, Hear again back — with
 * the tap's own clip sounding. */
async function countTapRejudge() {
  UnlockableClockCtx.gesture = false;
  const dom = bootCount(null, { ctx: UnlockableClockCtx });
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'tap-rejudge: locked natural entry judges failed');
  eq(doc.getElementById('entry-muted-note').hidden, false,
    'tap-rejudge: the note stands before the tap');
  /* The child's first tap: a pointerdown (the unlock
   * gesture) on a pad key, then the key's own press. */
  UnlockableClockCtx.gesture = true;
  const key = doc.querySelector('#digit-pad [data-digit="1"]');
  ok(key, 'tap-rejudge: a pad key stands to tap');
  key.dispatchEvent(new dom.window.MouseEvent('pointerdown',
    { bubbles: true }));
  await until(() => toggleState(dom) === 'ready',
    'tap-rejudge: the first tap re-judges and the verdict clears');
  eq(toggle(doc).querySelector('use').getAttribute('href'),
    '#lt-controls-sound-on', 'tap-rejudge: the icon is back on');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'tap-rejudge: the note retires');
  eq(doc.getElementById('entry-replay').hidden, false,
    'tap-rejudge: Hear again returns');
  const startedBefore = FakeAudioContext.instances.reduce(
    (n, c) => n + c.sources.filter((s) => s.started).length, 0);
  key.click();
  await flush();
  const startedAfter = FakeAudioContext.instances.reduce(
    (n, c) => n + c.sources.filter((s) => s.started).length, 0);
  ok(startedAfter > startedBefore,
    'tap-rejudge: the tapped key\u2019s own clip sounds — playback proven');
  UnlockableClockCtx.gesture = false;
  dom.window.close();
}

/* Repro 9 on the word page: the EXACT arrival and rival
 * links under a stale claim, repeated — before the fix
 * both judged ready within ~100 ms on the celebration
 * song's load, no opening song ever attempted, icon on
 * over silence. Now the arrival resets its claim and
 * attempts fresh, the locked attempt fails on its
 * bound, and every repetition lands the same verdict. */
async function wordClaimedLockedRepeats() {
  for (const scenario of ['arrival', 'rival', 'arrival']) {
    const dom = bootWord(false,
      { scenario, ctx: LockedCtx, claim: true });
    const doc = dom.window.document;
    await until(() => dom.window.ReadingQuest.soundState() === 'failed',
      'word claimed ' + scenario + ': judges failed, not load-ready');
    eq(doc.getElementById('chant-replay').hidden, true,
      'word claimed ' + scenario + ': no Start, no Hear again');
    eq(doc.getElementById('wq-muted-note').hidden, false,
      'word claimed ' + scenario + ': the sound-off note stands');
    ok(doc.getElementById('wq-muted-note').querySelector('.ss-ghost'),
      'word claimed ' + scenario + ': the dashed ghost stands in the seat');
    eq(doc.getElementById('word-equation').hidden, false,
      'word claimed ' + scenario + ': the encounter is dealt, silently');
    eq(WordCtx.sounded.some((u) => String(u).includes('lets-find-out-why')),
      false, 'word claimed ' + scenario + ': no song sounded');
    dom.window.close();
  }
}

/* Repro 10 on the word page: locked natural entry judges
 * failed; the first tap — the unlock gesture — re-judges
 * and the verdict clears, the note retires and the seat
 * returns. The state must not sit muted over the sound
 * the tap just made possible. */

/* Repro 10 on the word page: locked natural entry judges
 * failed; the first tap — the unlock gesture — re-judges
 * and the verdict clears, the note retires and the seat
 * returns. The state must not sit muted over the sound
 * the tap just made possible. */
async function wordTapRejudge() {
  UnlockableWordCtx.gesture = false;
  const dom = bootWord(false, { ctx: UnlockableWordCtx });
  const doc = dom.window.document;
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'word tap-rejudge: locked entry judges failed');
  eq(doc.getElementById('wq-muted-note').hidden, false,
    'word tap-rejudge: the note stands before the tap');
  UnlockableWordCtx.gesture = true;
  doc.body.dispatchEvent(new dom.window.MouseEvent('pointerdown',
    { bubbles: true }));
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word tap-rejudge: the first tap re-judges and clears');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word tap-rejudge: the note retires');
  eq(doc.getElementById('chant-replay').hidden, false,
    'word tap-rejudge: the seat returns (Hear again)');
  UnlockableWordCtx.gesture = false;
  dom.window.close();
}

/* Repro 9, third page: Shapes' arrival under a stale
 * claim and a locked context — the same deterministic
 * outcome as its sibling pages. */
async function shapeClaimedLocked() {
  const dom = bootShape(null, { ctx: LockedClockCtx, claim: true });
  const doc = dom.window.document;
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'shapes claimed: judges failed, not load-ready');
  eq(doc.getElementById('chant-replay').hidden, true,
    'shapes claimed: no Start, no Hear again');
  eq(doc.getElementById('sq-muted-note').hidden, false,
    'shapes claimed: the sound-off note stands');
  ok(doc.getElementById('sq-muted-note').querySelector('.ss-ghost'),
    'shapes claimed: the dashed ghost stands in the seat');
  eq(doc.getElementById('shape-choices').style.visibility, '',
    'shapes claimed: the choices are open, silently');
  dom.window.close();
}

/* Repro 11 (Matt, 2026-12-30 18:44): the visible
 * LOADING state. An un-mute tap on a healthy page must
 * show LOADING from the tap — never flip straight to
 * on — and land WORKING only when the re-judgement
 * demonstrates playback; a retry tap on a still-locked
 * page shows LOADING and falls back to OFF. */
async function countUnmuteLoading() {
  const dom = bootCount(null, {});
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'ready',
    'un-mute: the healthy entry judges ready');
  toggle(doc).click();
  eq(toggleState(dom), 'muted', 'un-mute: the mute tap mutes');
  toggle(doc).click();
  eq(toggleState(dom), 'loading',
    'un-mute: LOADING from the tap — never a premature on');
  eq(toggle(doc).getAttribute('aria-label'), 'Getting sound ready',
    'un-mute: the loading face is labelled as getting ready');
  await until(() => toggleState(dom) === 'ready',
    'un-mute: demonstrated playback lands WORKING');
  dom.window.close();
}

async function countRetryLoadingFallback() {
  const dom = bootCount(null, { ctx: LockedClockCtx });
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'retry-loading: the locked entry judges failed');
  toggle(doc).click();
  eq(toggleState(dom), 'loading',
    'retry-loading: LOADING from the tap');
  await until(() => toggleState(dom) === 'failed',
    'retry-loading: nothing demonstrably plays — falls back to OFF');
  dom.window.close();
}

async function main() {
  await countArrivalLockedRepeats();
  await countUnmuteLoading();
  await countRetryLoadingFallback();
  await countTapRejudge();
  await wordClaimedLockedRepeats();
  await wordTapRejudge();
  await shapeClaimedLocked();
  console.log('sound-state-repro.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
