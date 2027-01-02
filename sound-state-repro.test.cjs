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

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const { JSDOM, read, sleep, until, FakeAudioContext, fakeFetch, flush,
  ClockCtx, LockedClockCtx, UnlockableClockCtx, songSources, notFound,
  countHtml, countScripts, bootCount, toggle, toggleState,
  wordHtml, wordScripts, WordCtx, bootWord, LockedCtx, UnlockableWordCtx,
  shapeHtml, shapeScripts, bootShape } =
  require('./test-helpers/sound-state-harness.cjs');

async function countArrivalLockedRepeats() {
  for (const claim of [false, true, false, true]) {
    const dom = bootCount(null,
      { scenario: 'arrival', ctx: LockedClockCtx, claim });
    const doc = dom.window.document;
    /* Arrival Phases (2026-12-31): the arrival link parks
     * the pattern visit; the locked attempt is the visit's,
     * and the judgement lands at the deal (the visit exit). */
    await until(() => doc.body.classList.contains('pattern-entry'),
      'arrival repeats: claimed=' + claim + ' — the visit stands');
    doc.getElementById('new-mystery').click();
    await until(() => toggleState(dom) === 'failed',
      'arrival repeats: claimed=' + claim + ' judges failed');
    eq(dom.window.CountingQuest.arrivalState(), 'open',
      'arrival repeats: claimed=' + claim + ' took the failed exit');
    eq(doc.getElementById('chant-replay').hidden, true,
      'arrival repeats: claimed=' + claim + ' — no Start over silence (Start is retired)');
    /* The two silences (Matt, 2027-01-01): the passive
     * sound-off note is the parent's HARD silence's alone.
     * A failed verdict is a silence nobody chose: the note
     * stays hidden, no ghost stands, and the Hear again
     * seat stands in its muted face instead — its tap is
     * the recovery door. */
    eq(doc.getElementById('entry-muted-note').hidden, true,
      'arrival repeats: claimed=' + claim +
        ' — no passive note under a failed verdict (the note is hard silence\u2019s alone)');
    eq(doc.getElementById('entry-muted-note').querySelector('.ss-ghost'),
      null,
      'arrival repeats: claimed=' + claim +
        ' — no ghost under a failed verdict');
    const seat = doc.getElementById('entry-replay');
    ok(seat.hidden === false && seat.classList.contains('ss-seat-muted'),
      'arrival repeats: claimed=' + claim +
        ' — Hear again stands in its muted face, its tap the recovery door');
    eq(songSources().length, 0,
      'arrival repeats: claimed=' + claim +
        ' — no song source ever sounded on a locked context');
    dom.window.close();
  }
  /* And the plain fresh link under a stale claim —
   * Arrival Phases (2026-12-31): a direct entry attempts
   * no song at all, so no claim is consulted and the song
   * is not in the exercise's essential set; the exercise
   * judges on its own set (its voices, which load fine
   * even under a locked context) and its question paces
   * visually. The locked-context failure verdict now
   * lives where the song lives: on the visit, above. */
  const dom = bootCount(null, { scenario: 'fresh', ctx: LockedClockCtx, claim: true });
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'ready',
    'fresh claimed: a direct entry judges on its own set — ready');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'fresh claimed: no note — nothing essential failed');
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'fresh claimed: the arrival opens, its question paced visually');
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
  const dom = bootCount(null, { scenario: 'arrival', ctx: UnlockableClockCtx });
  const doc = dom.window.document;
  /* A natural entry stands the pattern visit; its locked
   * attempt is judged at the deal. */
  await until(() => doc.body.classList.contains('pattern-entry'),
    'tap-rejudge: the entry visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => toggleState(dom) === 'failed',
    'tap-rejudge: locked natural entry judges failed');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'tap-rejudge: no passive note before the tap — under a failed verdict the note stays hidden (it is hard silence\u2019s alone)');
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
    'tap-rejudge: the note stays hidden once healed (it never stood under the failed verdict)');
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

/* The Word visit stands on a plan landing, and the
 * harness's wordScripts list predates the pattern
 * machinery — so the visit drives boot the page's own
 * document scripts with the plan seeded, as in
 * sound-state-pages. */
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
  w.sessionStorage.setItem(
    'mathachoo:find-out-why-played:/test/#wq-arrival-1', '1');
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

async function wordClaimedLockedRepeats() {
  for (const round of [1, 2]) {
    const dom = bootWordVisit(LockedCtx);
    const doc = dom.window.document;
    await until(() => doc.body.classList.contains('pattern-entry'),
      'word claimed arrival ' + round + ': the visit stands');
    doc.getElementById('new-mystery').click();
    await until(() => dom.window.ReadingQuest.soundState() === 'failed',
      'word claimed arrival ' + round + ': judges failed, not load-ready');
    /* The two silences (Matt, 2027-01-01): no Start
     * (retired), and under a failed verdict the Hear again
     * seat STANDS in its muted face — its tap is the
     * recovery door. The passive sound-off note is the
     * parent's hard silence's alone: hidden here, no
     * ghost. */
    const wseat = doc.getElementById('chant-replay');
    ok(wseat.hidden === false && wseat.classList.contains('ss-seat-muted'),
      'word claimed arrival ' + round +
        ': Hear again stands in its muted face (no Start — retired)');
    eq(doc.getElementById('wq-muted-note').hidden, true,
      'word claimed arrival ' + round +
        ': no passive note under a failed verdict (the note is hard silence\u2019s alone)');
    eq(doc.getElementById('wq-muted-note').querySelector('.ss-ghost'), null,
      'word claimed arrival ' + round + ': no ghost under a failed verdict');
    eq(doc.getElementById('word-equation').hidden, false,
      'word claimed arrival ' + round + ': the encounter is dealt, silently');
    eq(WordCtx.sounded.some((u) => String(u).includes('lets-find-out-why')),
      false, 'word claimed arrival ' + round + ': no song sounded');
    dom.window.close();
  }
  /* The rival link is a DIRECT entry (Arrival Phases,
   * 2026-12-31): no visit stands in front of it and no
   * song is attempted, so a locked context cannot fail
   * it through the song — it judges on its own set. */
  const dom = bootWord(false,
    { scenario: 'rival', ctx: LockedCtx, claim: true });
  const doc = dom.window.document;
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word claimed rival: a direct entry judges on its own set — ready');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word claimed rival: no note — nothing essential failed');
  dom.window.close();
}

/* Repro 10 on the word page: locked natural entry judges
 * failed; the first tap — the unlock gesture — re-judges
 * and the verdict clears and the seat
 * returns. The state must not sit muted over the sound
 * the tap just made possible. */

/* Repro 10 on the word page: locked natural entry judges
 * failed; the first tap — the unlock gesture — re-judges
 * and the verdict clears and the seat
 * returns. The state must not sit muted over the sound
 * the tap just made possible. */
async function wordTapRejudge() {
  UnlockableWordCtx.gesture = false;
  const dom = bootWordVisit(UnlockableWordCtx);
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'word tap-rejudge: the entry visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'word tap-rejudge: locked entry judges failed');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word tap-rejudge: no passive note before the tap — under a failed verdict the note stays hidden (it is hard silence\u2019s alone)');
  UnlockableWordCtx.gesture = true;
  doc.body.dispatchEvent(new dom.window.MouseEvent('pointerdown',
    { bubbles: true }));
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word tap-rejudge: the first tap re-judges and clears');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word tap-rejudge: the note stays hidden once healed (it never stood under the failed verdict)');
  eq(doc.getElementById('chant-replay').hidden, false,
    'word tap-rejudge: the seat returns (Hear again)');
  UnlockableWordCtx.gesture = false;
  dom.window.close();
}

/* Repro 9, third page: Shapes' arrival under a stale
 * claim and a locked context — the same deterministic
 * outcome as its sibling pages. */
async function shapeClaimedLocked() {
  /* A plan landing stands the Shapes visit (the harness's
   * bootShape is a state link — a direct entry, which
   * attempts no song): boot the page's document scripts
   * with the plan seeded, the stale claim in place. */
  const dom = new JSDOM(shapeHtml, {
    url: 'https://mathachoo.com/test/shape-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.Math.random = () => 0;
  w.AudioContext = LockedClockCtx;
  w.fetch = fakeFetch;
  w.sessionStorage.setItem(
    'mathachoo:find-out-why-played:/test/#sq-arrival-circle', '1');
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
  const doc = w.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'shapes claimed: the entry visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'shapes claimed: judges failed, not load-ready');
  /* The two silences (Matt, 2027-01-01): no Start
   * (retired), and under a failed verdict the Hear again
   * seat STANDS in its muted face — its tap is the
   * recovery door. The passive sound-off note is the
   * parent's hard silence's alone: hidden here, no
   * ghost. */
  const sseat = doc.getElementById('chant-replay');
  ok(sseat.hidden === false && sseat.classList.contains('ss-seat-muted'),
    'shapes claimed: Hear again stands in its muted face (no Start — retired)');
  eq(doc.getElementById('sq-muted-note').hidden, true,
    'shapes claimed: no passive note under a failed verdict (the note is hard silence\u2019s alone)');
  eq(doc.getElementById('sq-muted-note').querySelector('.ss-ghost'), null,
    'shapes claimed: no ghost under a failed verdict');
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
  const dom = bootCount(null, { scenario: 'arrival', ctx: LockedClockCtx });
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'retry-loading: the entry visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => toggleState(dom) === 'failed',
    'retry-loading: the locked entry judges failed');
  toggle(doc).click();
  eq(toggleState(dom), 'loading',
    'retry-loading: LOADING from the tap');
  await until(() => toggleState(dom) === 'failed',
    'retry-loading: nothing demonstrably plays — falls back to OFF');
  dom.window.close();
}

/* Repro 19 (Matt, 2026-12-31 22:33): on the Count page
 * the counting presentation ran THREE times before
 * sound was heard — the first on its own, then two Hear
 * again taps — twice in a row, identically. The loads
 * were not the gate (the exercise judged ready); what
 * raced was the context itself: a resume lands
 * ASYNCHRONOUSLY, a beat after the call, and the chant
 * channel sampled the context's state synchronously at
 * the sequence start and locked the whole presentation
 * silent on that one sample — then reported NOTHING, so
 * the state stood at WORKING over two silent
 * presentations. AsyncResumeCtx models the race:
 * created suspended, resume() flips the state only
 * after a beat, and only when the suite says a gesture
 * stands behind it. Decodes are prompt (stock). */
class AsyncResumeCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() {
    if (AsyncResumeCtx.gesture) {
      const self = this;
      setTimeout(() => {
        if (self.state === 'suspended') self.state = 'running';
      }, AsyncResumeCtx.flipMs);
    }
    return Promise.resolve();
  }
}
AsyncResumeCtx.gesture = false;
AsyncResumeCtx.flipMs = 150;

/* Chant sources that actually started, across every
 * context on the page (a slice buffer is a chant part;
 * song buffers carry their file instead). */
function chantStarted() {
  return FakeAudioContext.instances.reduce(
    (n, c) => n + c.sources.filter((s) =>
      s.started && s.buffer && s.buffer.__slice).length, 0);
}
async function drainChant() {
  for (let i = 0; i < 80; i++) {
    await flush();
    const live = [];
    for (const c of FakeAudioContext.instances) {
      for (const s of c.sources) {
        if (s.live && s.buffer && s.buffer.__slice) live.push(s);
      }
    }
    if (!live.length) return;
    live[0].finish();
  }
  throw new Error('drainChant: the chant never settled');
}

async function countResumeRaceRepro19() {
  for (const round of [1, 2]) {
    AsyncResumeCtx.gesture = false;
    const dom = bootCount(null, { ctx: AsyncResumeCtx });
    const doc = dom.window.document;
    /* Presentation 1: the arrival question, no gesture
     * on this page yet — the context cannot run and the
     * chant marches in silence. The state must not stand
     * at WORKING over it: the channel has never sounded
     * here, so the honest face is LOADING. */
    await until(() => dom.window.CountingQuest.arrivalState() === 'open',
      'repro19 race ' + round + ': the first presentation settles');
    eq(chantStarted(), 0,
      'repro19 race ' + round + ': presentation 1 sounded nothing');
    eq(toggleState(dom), 'loading',
      'repro19 race ' + round +
        ': no WORKING face over a silent presentation');
    /* Hear again — the gesture. Its resume lands a beat
     * after the tap; the presentation's bounded start
     * budget absorbs the beat, so THIS presentation
     * voices: the hurry works, one presentation earlier
     * than the device managed. */
    AsyncResumeCtx.gesture = true;
    doc.getElementById('entry-replay').click();
    await until(() => chantStarted() > 0,
      'repro19 race ' + round + ': the gesture presentation voices');
    await drainChant();
    await until(() => toggleState(dom) === 'ready',
      'repro19 race ' + round + ': demonstrated playback lands WORKING');
    AsyncResumeCtx.gesture = false;
    dom.window.close();
  }
}

/* Repro 19's other half — the slow decode (Evidence
 * #18's shape): the sprite decode, issued on the locked
 * context at page entry, completes only seconds after
 * the unlock — here it is LATCHED, completing only when
 * the suite releases it, so the three-presentation
 * shape is deterministic however long the page's own
 * boot and arrival sequencing take. A proven session
 * (the proof stands at boot) inherits WORKING; the
 * first two presentations march silent while the decode
 * is in flight — the state must fall to LOADING on the
 * first silent settle and stay there until a
 * presentation actually sounds, with Hear again
 * standing the whole time (the state never convicts
 * the session to OFF). */
class SlowDecodeCtx extends UnlockableClockCtx {
  decodeAudioData(bytes) {
    const file = (bytes && bytes.file) || '';
    const buf = { __file: file, sampleRate: 100, length: 40000,
      numberOfChannels: 1, duration: 400,
      getChannelData: () => new Float32Array(40000) };
    if (!file.includes('numbers-')) {
      return Promise.resolve(buf);
    }
    if (SlowDecodeCtx.released) return Promise.resolve(buf);
    return new Promise((resolve) => {
      SlowDecodeCtx.waiting.push(() => resolve(buf));
    });
  }
  static releaseSprites() {
    SlowDecodeCtx.released = true;
    for (const go of SlowDecodeCtx.waiting.splice(0)) go();
  }
}
SlowDecodeCtx.released = false;
SlowDecodeCtx.waiting = [];

async function countSlowDecodeRepro19() {
  UnlockableClockCtx.gesture = true;
  SlowDecodeCtx.released = false;
  SlowDecodeCtx.waiting = [];
  const dom = bootCount(null, { ctx: SlowDecodeCtx, proof: true });
  const doc = dom.window.document;
  /* The inheritance stands first (Repro 16): the cold
   * voices probe fails under the standing proof and the
   * page presents WORKING. */
  await until(() => toggleState(dom) === 'ready',
    'repro19 slow: the proven session inherits WORKING');
  /* Presentation 1 marches silent (the decode is still
   * in flight past the arrival's own wait) — and the
   * observation corrects the face to LOADING. */
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'repro19 slow: the first presentation settles');
  eq(chantStarted(), 0,
    'repro19 slow: presentation 1 sounded nothing');
  eq(toggleState(dom), 'loading',
    'repro19 slow: the silent settle drops WORKING to LOADING');
  eq(doc.getElementById('entry-replay').hidden, false,
    'repro19 slow: Hear again stands — the state never convicts to OFF');
  /* Hear again while the decode is still in flight:
   * the hurry re-kicks the channel (the decode is
   * shared, still latched), the presentation still
   * cannot sound, and the state says LOADING — not a
   * silent finish under a ready face. */
  doc.getElementById('entry-replay').click();
  await until(() => doc.getElementById('entry-replay').disabled === true,
    'repro19 slow: the second presentation is marching (the replay lock stands)');
  await until(() => doc.getElementById('entry-replay').disabled === false,
    'repro19 slow: the second presentation settles');
  eq(chantStarted(), 0,
    'repro19 slow: presentation 2 sounded nothing either');
  eq(toggleState(dom), 'loading',
    'repro19 slow: still LOADING — never WORKING over silence');
  /* The decode lands now — and loads landing alone
   * does not restore WORKING; only playback does. */
  SlowDecodeCtx.releaseSprites();
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'repro19 slow: the sprite decode lands');
  eq(toggleState(dom), 'loading',
    'repro19 slow: loads landing alone does not restore WORKING');
  doc.getElementById('entry-replay').click();
  await until(() => chantStarted() > 0,
    'repro19 slow: the first presentation after the decode sounds');
  await drainChant();
  await until(() => toggleState(dom) === 'ready',
    'repro19 slow: demonstrated playback lands WORKING');
  UnlockableClockCtx.gesture = false;
  dom.window.close();
}

async function main() {
  await countResumeRaceRepro19();
  await countSlowDecodeRepro19();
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
