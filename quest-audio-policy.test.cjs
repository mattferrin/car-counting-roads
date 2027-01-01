'use strict';
/* Canonical-or-silent counting policy (cold-start voice defect).
 *
 * A counting sequence voices only with both recorded voices
 * decoded and the context running inside the bounded start
 * budget; otherwise it counts visually in silence and the next
 * sequence voices. Device speech is never substituted, one ready
 * voice never alternates with a substitute, and recordings that
 * land mid-sequence never switch the backend part-way through.
 * Warm-context exception: both sprites already decoded but the
 * context still resuming skips only the current pair
 * (retryNextPair) and canonical voices join at the next pair.
 * The sound button (model of 2026-12-24, superseding PR #30's
 * "ready only while running" rule, which spun endlessly on
 * arrival because iOS cannot run a context before the first
 * gesture): decoded voices paint calm ready even while the
 * context is suspended/interrupted; loading is only a load in
 * flight or a resume attempt in flight; the tap still hurries
 * whenever the context is not running. See sound-spinner.test.cjs.
 * Mocked transport only: this establishes control flow, not iOS
 * audio fidelity (device playtest is the verdict for that). */
const assert = require('node:assert/strict');
global.CountingNumbers = require('./counting-numbers');
global.QuestSongs = require('./quest-songs');
global.CountingPlan = require('./counting-plan');
const QuestAudio = require('./quest-audio');
const MANIFEST = global.CountingNumbers;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function world(opts) {
  opts = opts || {};
  const log = { starts: [], fetches: [], utterances: [], contexts: 0, decodes: 0 };
  let soundOn = opts.soundOn !== false;
  class Ctx {
    constructor() {
      log.contexts++;
      this.state = opts.ctxState || 'suspended';
      this.destination = {};
      this.resumeDelay = opts.resumeDelay || 0;
    }
    resume() {
      if (this.state === 'running') return Promise.resolve();
      if (opts.resumeNever) return new Promise(() => {});
      return sleep(this.resumeDelay).then(() => { this.state = 'running'; });
    }
    decodeAudioData(buf) {
      log.decodes++;
      return sleep(opts.decodeDelay || 0).then(() => {
        const data = new Float32Array(1000 * 310);
        return { sampleRate: 1000, length: data.length, numberOfChannels: 1,
          duration: 310, getChannelData: () => data, path: buf && buf.path };
      });
    }
    createBuffer(ch, len, rate) {
      const data = new Float32Array(len);
      return { sampleRate: rate, length: len, numberOfChannels: ch,
        duration: len / rate, getChannelData: () => data,
        copyToChannel(src) { data.set(src.subarray(0, len)); } };
    }
    createBufferSource() {
      const src = { detune: { value: 0 }, pan: null, gain: null,
        connect(node) { if (node && node.isPanner) src.pan = node.pan.value;
          if (node && node.isGain) src.gain = node.gain.value; },
        disconnect() {},
        start() { log.starts.push(src); setTimeout(() => src.onended && src.onended(), 1); },
        stop() { src.stopped = true; } };
      return src;
    }
    createStereoPanner() {
      return { isPanner: true, pan: { value: 0 }, connect() {} };
    }
    createGain() { return { isGain: true, gain: { value: 1 }, connect() {} }; }
  }
  global.AudioContext = opts.noAudio ? undefined : Ctx;
  delete global.webkitAudioContext;
  global.SpeechSynthesisUtterance = function (text) { this.text = text; };
  global.speechSynthesis = {
    getVoices: () => [{ name: 'Samantha', lang: 'en-US' }],
    cancel() {},
    speak(u) { log.utterances.push(u); if (u.onstart) u.onstart(); if (u.onend) u.onend(); }
  };
  let fetchImpl = opts.fetch || ((url) => sleep(opts.fetchDelay || 0).then(() => ({
    ok: true, arrayBuffer: async () => ({ path: url })
  })));
  global.fetch = (url, init) => {
    log.fetches.push({ url, init });
    return fetchImpl(url, init);
  };
  delete global.QuestClipPreload;
  if (opts.preload) global.QuestClipPreload = opts.preload;
  const audio = QuestAudio.create({ isSoundOn: () => soundOn });
  return { audio, log,
    setSound(v) { soundOn = v; },
    setFetch(fn) { fetchImpl = fn; },
    frag(kind, value, extra) {
      return audio.playFragment(Object.assign({
        kind, countSide: kind === 'boy' ? 'left' : 'right',
        value, detuneCents: -70, pan: kind === 'boy' ? -0.4 : 0.4
      }, extra || {}), 'num-' + value, audio.state.speechToken);
    } };
}

(async () => {
  let checks = 0;

  // Cold start, delayed fetch: silent sequence, no substitute,
  // recordings landing mid-sequence do not switch it on; the
  // next sequence voices canonically with warm parameters.
  {
    const w = world({ fetchDelay: 500 });
    w.audio.preloadClips();
    w.audio.beginMove();
    const t0 = Date.now();
    assert.deepEqual(await w.frag('boy', 5), { started: false, failed: true, retryNextPair: false });
    assert(Date.now() - t0 < 450, 'silent decision inside the start budget');
    await sleep(700); // sprites land mid-sequence
    assert.equal(w.audio.spritesDecoded(), true);
    assert.deepEqual(await w.frag('girl', 3), { started: false, failed: true, retryNextPair: false },
      'mid-sequence arrival does not switch the backend on');
    assert.equal(w.log.starts.length, 0);
    assert.equal(w.log.utterances.length, 0, 'device speech never substituted');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 6)).started, true, 'next sequence voices');
    assert.equal((await w.frag('girl', 2)).started, true);
    assert.deepEqual(w.log.starts.map((s) => [s.detune.value, s.pan]),
      [[-70, -0.4], [-70, 0.4]], 'warm detune/pan unchanged');
    assert.equal(w.log.utterances.length, 0);
    checks++;
  }

  // Only one voice ready: neither side sounds (no alternating
  // recorded/substitute pair); both ready next sequence voices.
  {
    const w = world({ fetch: (url) => url.includes('/girl/')
      ? sleep(500).then(() => ({ ok: true, arrayBuffer: async () => ({ path: url }) }))
      : Promise.resolve({ ok: true, arrayBuffer: async () => ({ path: url }) }) });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.spritesDecoded(), false, 'girl sprite still in flight');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, false,
      'ready boy voice does not sound alone');
    assert.equal(w.log.starts.length, 0);
    assert.equal(w.log.utterances.length, 0);
    await sleep(600);
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true);
    assert.equal((await w.frag('girl', 3)).started, true);
    checks++;
  }

  // Unlock completing inside the budget voices; unlock landing
  // after it silences that sequence only.
  {
    const w = world({ resumeDelay: 80 });
    w.audio.preloadClips();
    await sleep(60); // decoded, context still suspended
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true,
      'unlock inside the budget voices the first sequence');
    checks++;
  }
  {
    // Warm sprites, slow resume (~600ms): only the current pair
    // is skipped; the next pair of the SAME sequence voices once
    // the context lands — no whole-sequence silence, no new move
    // needed. (Button model updated 2026-12-24: decoded voices
    // paint ready while merely suspended — the PR #30 assertion
    // here read 'loading', which is exactly the endless arrival
    // spinner Matt rejected; loading now appears only once a
    // resume attempt is actually in flight, next assertion.)
    const w = world({ resumeDelay: 600 });
    w.audio.preloadClips();
    await sleep(60); // decoded, context still suspended
    assert.equal(w.audio.spritesDecoded(), true);
    assert.equal(w.audio.soundState(), 'ready',
      'decoded but suspended context paints ready (2026-12-24 model)');
    w.audio.beginMove();
    assert.deepEqual(await w.frag('boy', 5),
      { started: false, failed: true, retryNextPair: true },
      'slow warm resume skips only the current pair');
    assert.equal(w.audio.state.sequenceSpeechFailed, false,
      'a skipped pair is not yet a sequence failure');
    assert.equal(w.audio.soundState(), 'loading',
      'button stays loading during skipped-pair recovery');
    assert.equal(w.log.utterances.length, 0);
    await sleep(700); // resume lands during the skipped pair
    assert.equal((await w.frag('girl', 3)).started, true,
      'next pair voices canonically in the same sequence');
    assert.equal(w.audio.state.sequenceVoiced, true);
    assert.equal(w.audio.soundState(), 'ready',
      'running context + decoded voices is ready');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true,
      'next sequence voices once unlocked');
    checks++;
  }
  {
    // Tap hurries while the context is not running: it starts
    // the resume and never mutes. (Updated 2026-12-24: the
    // painted state here is now 'ready' — decoded voices, merely
    // suspended — but the tap is decided by the real context,
    // not the paint, so it still hurries; PR #30 painted this
    // 'loading', the endless-spinner model Matt superseded.)
    const w = world({ resumeDelay: 30 });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.soundState(), 'ready',
      'decoded + suspended paints ready under the 2026-12-24 model');
    assert.equal(w.audio.soundTap(), 'hurry',
      'tap with a non-running context hurries instead of muting');
    await sleep(80);
    assert.equal(w.audio.soundState(), 'ready',
      'hurried resume reaches ready once running');
    assert.equal(w.audio.soundTap(), 'mute',
      'only the ready tap is a mute');
    checks++;
  }
  {
    // A resume that never lands: every pair may be skipped, and
    // only the sequence-end marker turns that into a failure.
    const w = world({ resumeNever: true });
    w.audio.preloadClips();
    await sleep(60);
    w.audio.beginMove();
    assert.deepEqual(await w.frag('boy', 5),
      { started: false, failed: true, retryNextPair: true });
    assert.equal(w.audio.state.sequenceSpeechFailed, false);
    w.audio.markSequenceSpeechFailed();
    assert.equal(w.audio.state.sequenceSpeechFailed, true,
      'never-voiced sequence is failed at its end');
    assert.equal(w.audio.soundState(), 'loading',
      'a resume attempt still in flight is loading, not unavailable ' +
      '(2026-12-24: merely being suspended would paint ready)');
    checks++;
  }

  // Delayed decode behaves like delayed fetch: silent, then warm.
  {
    const w = world({ decodeDelay: 500 });
    w.audio.preloadClips();
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, false);
    await sleep(700);
    assert.deepEqual(await w.frag('girl', 3), { started: false, failed: true, retryNextPair: false },
      'decode landing mid-sequence does not switch it on');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true);
    checks++;
  }

  // Warm reload cache policy: hashed sprites force-cache (bytes
  // are version-matched by name); a cached 404 is retried once
  // with reload and only then reported missing.
  {
    const w = world({});
    w.audio.preloadClips();
    await sleep(30);
    const spriteFetches = w.log.fetches.filter((f) => f.url.includes('numbers-'));
    assert(spriteFetches.length >= 2);
    assert(spriteFetches.every((f) => f.init && f.init.cache === 'force-cache'),
      'hashed sprites reuse version-matched cached bytes');
    const victory = w.log.fetches.filter((f) => f.url.includes('victory'));
    assert(victory.every((f) => !f.init || !f.init.cache),
      'unhashed clips keep the default cache policy');
    checks++;
  }
  {
    let calls = 0;
    const w = world({ fetch: (url, init) => {
      if (url.includes('numbers-') && init && init.cache === 'force-cache') {
        calls++;
        return Promise.resolve({ ok: false, status: 404 });
      }
      return Promise.resolve({ ok: true, arrayBuffer: async () => ({ path: url }) });
    } });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.spritesDecoded(), true,
      'cached error bypassed with reload, sprites recover');
    assert.equal(w.audio.state.spriteMissing, false);
    assert(calls >= 2);
    checks++;
  }
  {
    // Genuinely missing sprites: silent, honestly degraded, and
    // retries are backoff-paced rather than a storm.
    const w = world({ fetch: () => Promise.resolve({ ok: false, status: 404 }) });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.state.spriteMissing, true);
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, false);
    assert.equal(w.audio.soundState(), 'unavailable');
    assert.equal(w.log.utterances.length, 0);
    const before = w.log.fetches.length;
    await sleep(300);
    assert(w.log.fetches.length - before <= 2,
      'missing sprites are not refetched in a storm');
    w.audio.stopSpeech();
    checks++;
  }

  // Transient failure, then recovery at the next boundary.
  {
    const w = world({ fetch: () => Promise.reject(new Error('offline')) });
    w.audio.preloadClips();
    await sleep(30);
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, false);
    assert.equal(w.log.utterances.length, 0);
    w.setFetch((url) => Promise.resolve(
      { ok: true, arrayBuffer: async () => ({ path: url }) }));
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true,
      'recovered recordings voice the next sequence');
    checks++;
  }

  // Context interrupted mid-sequence: the pair in progress is
  // skipped, and canonical voices rejoin at the next pair once
  // the context recovers (sprites were already decoded).
  {
    const w = world({});
    w.audio.preloadClips();
    await sleep(30);
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true);
    const ctx = w.audio.state.audioCtx;
    ctx.state = 'interrupted';
    ctx.resumeDelay = 600;
    assert.deepEqual(await w.frag('girl', 3),
      { started: false, failed: true, retryNextPair: true },
      'interrupted context skips only the current pair');
    assert.equal(w.audio.state.sequenceSpeechFailed, false,
      'an already-voiced sequence is not failed by a skipped pair');
    assert.equal(w.audio.soundState(), 'loading',
      'interrupted context reads loading while it recovers');
    await sleep(700); // the bounded resume lands
    assert.equal((await w.frag('boy', 6)).started, true,
      'next pair voices after mid-sequence recovery');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 6)).started, true);
    assert.equal(w.log.utterances.length, 0);
    checks++;
  }

  // Mute/unmute and stale tokens: nothing sounds, nothing stale
  // starts late, unmute recovers canonically.
  {
    const w = world({ soundOn: false });
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).cancelled, true);
    assert.equal(w.log.starts.length, 0);
    w.setSound(true);
    w.audio.preloadClips();
    await sleep(30);
    const stale = w.audio.state.speechToken;
    w.audio.stopSpeech();
    const late = await w.audio.playFragment(
      { kind: 'boy', countSide: 'left', value: 5, detuneCents: 0 },
      'num-5', stale);
    assert.equal(late.cancelled, true, 'stale token never sounds');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true, 'unmute voices');
    checks++;
  }

  // No audio capability: silent and honestly unavailable.
  {
    const w = world({ noAudio: true });
    assert.equal(w.audio.soundState(), 'unavailable');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, false);
    assert.equal(w.log.utterances.length, 0);
    checks++;
  }

  // Early-preload handoff: decoded sprites are adopted with
  // their context — no second context, no refetch, no re-decode.
  {
    const decoded = {};
    let preloadCtx = null;
    const w = world({ preload: {
      context() {
        if (!preloadCtx) {
          preloadCtx = new global.AudioContext();
          preloadCtx.state = 'running';
        }
        return preloadCtx;
      },
      take(kind, frag) {
        if (!frag.startsWith('numbers-')) return null;
        const data = new Float32Array(1000 * 310);
        decoded[kind] = { sampleRate: 1000, length: data.length,
          numberOfChannels: 1, duration: 310, getChannelData: () => data };
        return Promise.resolve({ decoded: decoded[kind] });
      }
    } });
    w.audio.preloadClips();
    await sleep(30);
    assert.equal(w.audio.spritesDecoded(), true);
    assert.equal(w.log.contexts, 1, 'early context adopted, none recreated');
    assert.equal(w.log.fetches.filter((f) => f.url.includes('numbers-')).length, 0,
      'early sprites are not refetched');
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, true);
    checks++;
  }

  // Victory preflight is all-or-none and is its own boundary: a
  // silent counting sequence does not silence a ready victory,
  // and an unready victory plays no partial sentence.
  {
    const w = world({ fetchDelay: 900 });
    w.audio.preloadClips();
    w.audio.beginMove();
    assert.equal((await w.frag('boy', 5)).started, false, 'cold sequence silent');
    const prepared = await w.audio.prepareFragments(
      [['girl', 'victory-got-it'], ['boy', 'victory-answer-is'], ['girl', 'num-8']]);
    assert.equal(prepared, false, 'unready victory is not prepared');
    await sleep(900);
    assert.equal(await w.audio.prepareFragments(
      [['girl', 'victory-got-it'], ['boy', 'victory-answer-is'], ['girl', 'num-8']]),
      true, 'ready victory prepares after a silent sequence');
    const clip = await w.audio.playFragment(
      { kind: 'girl', countSide: 'right', value: 8, detuneCents: 0,
        pan: 0.4, noSpeechFallback: true },
      'victory-got-it', w.audio.state.speechToken);
    assert.equal(clip.started, true, 'victory voices canonically');
    assert.equal(w.log.utterances.length, 0);
    checks++;
  }

  // Sliced-number buffers are bounded; evicted numbers re-slice
  // from the retained sprite with identical parameters.
  {
    const w = world({});
    w.audio.preloadClips();
    await sleep(30);
    w.audio.beginMove();
    for (let v = 0; v < 80; v++) {
      assert.equal((await w.frag(v % 2 ? 'girl' : 'boy', v)).started, true);
    }
    const slices = Object.keys(w.audio.state.clipBuffers)
      .filter((k) => k.includes(':num-'));
    assert(slices.length <= 48, 'slice cache bounded, got ' + slices.length);
    assert.equal(w.audio.spritesDecoded(), true, 'sprites themselves retained');
    assert.equal((await w.frag('boy', 0)).started, true,
      'evicted number re-slices and plays');
    checks++;
  }

  // A load slower than the soft timeout is reported, not
  // discarded: it still lands, without a duplicate fetch.
  {
    const w = world({ fetchDelay: 400 });
    const load = w.audio.preloadClips();
    await sleep(30);
    const spriteFetches = () =>
      w.log.fetches.filter((f) => f.url.includes('numbers-')).length;
    const before = spriteFetches();
    w.audio.preloadClips(); // retry while in flight shares the load
    assert.equal(spriteFetches(), before, 'in-flight load is shared');
    await Promise.all(load);
    assert.equal(w.audio.spritesDecoded(), true);
    checks++;
  }

  // The visit truth (Matt's device report, 2026-12-31
  // 21:42 — open the app, tap Play, tap Solve, the
  // pattern page comes up): a visit whose song attempt
  // died against a locked context still painted 'ready',
  // WORKING over total silence, because the painted
  // state derived from the decoded voices alone and the
  // visit's song never entered it. While a visit-scoped
  // attempt stands unproven (never started, never played
  // out) the state caps at 'loading'; the unlock that
  // starts the owed song lifts the cap on demonstrated
  // playback, and a scope that is no longer a visit is
  // never capped.
  {
    const w = world({});
    const load = w.audio.preloadClips();
    const ctx = w.audio.ensureAudioCtx();
    let gesture = false;
    const realResume = ctx.resume.bind(ctx);
    /* The iOS refusal shape: resume() resolves and the
     * state never changes, until a real gesture lands. */
    ctx.resume = function () {
      return gesture ? realResume() : Promise.resolve();
    };
    await Promise.all(load);
    assert.equal(w.audio.spritesDecoded(), true);
    w.audio.setJingleExercise('visit-face');
    w.audio.resetFindOutWhyClaim();
    const attempt = w.audio.playFindOutWhy();
    await sleep(3200); // the defer window runs out: the attempt dies owed
    assert.equal(attempt.started, false,
      'visit cap: the attempt never started on the locked context');
    assert.equal(w.audio.soundState(), 'loading',
      'visit cap: the unproven visit caps the face at loading — never WORKING over silence');
    gesture = true;
    w.audio.resetUnlock(); // the tap's own door, as soundTap's hurry runs it
    await w.audio.unlockAudio();
    await sleep(300);
    /* The owed retry is a NEW attempt handle (the dead
     * one stays unstarted forever): the source start in
     * the log is the song sounding. */
    assert.equal(w.log.starts.length >= 1, true,
      'visit cap: the first real unlock starts the owed song');
    assert.equal(w.audio.soundState(), 'ready',
      'visit cap: demonstrated playback lifts the cap');
    w.audio.setJingleExercise('cq-1-2');
    assert.equal(w.audio.soundState(), 'ready',
      'visit cap: an exercise scope is never capped');
    checks++;
  }

  console.log('Quest audio policy passed: ' + checks + ' cases — cold/one-voice/' +
    'unlock/decode silence, mid-sequence lock, cache policy, missing/' +
    'transient recovery, interruption, mute/stale, early handoff, ' +
    'victory boundary, bounded slices, shared in-flight loads. ' +
    'Sprites: ' + MANIFEST.files.boy + '/' + MANIFEST.files.girl);
})().catch((e) => { console.error(e); process.exitCode = 1; });
