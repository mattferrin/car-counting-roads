'use strict';
/* Sound-button spinner model (Matt, 2026-12-24 — supersedes the
 * PR #30 "truthful" model). The PR #30 model returned 'loading'
 * whenever the AudioContext was missing or not 'running', but
 * iOS cannot run a context before the first user gesture, so the
 * top-bar speaker spun continuously on every fresh arrival (and
 * after every idle/background suspension) until any button was
 * tapped — although the voices were already decoded and nothing
 * was loading. The button must be calm when the voices are in
 * hand: 'loading' is only for real, transient loading (sprites
 * fetching/decoding, or a resume attempt in flight for a sound
 * trying to play now), and the TAP still decides hurry-vs-mute
 * from the real context state, never from the painted state.
 * Mocked transport only; the iOS device verdict is Matt's. */
const assert = require('node:assert/strict');
global.CountingNumbers = require('./counting-numbers');
global.QuestSongs = require('./quest-songs');
global.CountingPlan = require('./counting-plan');
const QuestAudio = require('./quest-audio');
const MANIFEST = global.CountingNumbers;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function world(opts) {
  opts = opts || {};
  let soundOn = true;
  class Ctx {
    constructor() {
      this.state = opts.ctxState || 'suspended';
      this.destination = {};
    }
    resume() {
      if (this.state === 'running') return Promise.resolve();
      if (opts.resumeNever) return new Promise(() => {});
      return sleep(opts.resumeDelay || 0).then(() => { this.state = 'running'; });
    }
    decodeAudioData(buf) {
      return Promise.resolve({ sampleRate: 1000, length: 310000,
        numberOfChannels: 1, duration: 310,
        getChannelData: () => new Float32Array(310000), path: buf && buf.path });
    }
  }
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  global.fetch = opts.fetch || ((url) => sleep(opts.fetchDelay || 0).then(() => ({
    ok: true, arrayBuffer: async () => ({ path: url })
  })));
  delete global.QuestClipPreload;
  const audio = QuestAudio.create({ isSoundOn: () => soundOn });
  return { audio, setSound(v) { soundOn = v; }, isSoundOn: () => soundOn };
}

(async () => {
  let checks = 0;

  // THE reported bug: fresh arrival, no gesture yet, voices
  // already decoded, context suspended (iOS gesture lock). The
  // painted state must be ready — no endless spinner.
  {
    const w = world({});
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.spritesDecoded(), true, 'voices decoded');
    assert.notEqual(w.audio.state.audioCtx.state, 'running',
      'context still gesture-locked');
    assert.equal(w.audio.soundState(), 'ready',
      'decoded voices + suspended context paint ready, not loading');
    checks++;
  }

  // Same, with no context created at all yet.
  {
    const w = world({});
    w.audio.state.clipBuffers['boy:' + MANIFEST.files.boy] = {};
    w.audio.state.clipBuffers['girl:' + MANIFEST.files.girl] = {};
    assert.equal(w.audio.state.audioCtx, null, 'no context yet');
    assert.equal(w.audio.spritesDecoded(), true);
    assert.equal(w.audio.soundState(), 'ready',
      'decoded voices + no context paint ready, not loading');
    checks++;
  }

  // Idle/background suspension after audio has played: still
  // calm ready, not a spinner, while nothing is trying to play.
  {
    const w = world({ ctxState: 'running' });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.soundState(), 'ready');
    w.audio.state.audioCtx.state = 'interrupted'; // iOS suspends it
    assert.equal(w.audio.soundState(), 'ready',
      'idle interrupted context paints ready, not loading');
    checks++;
  }

  // Real loading still spins: sprites in flight are 'loading'.
  {
    const w = world({ fetchDelay: 500 });
    w.audio.preloadClips();
    assert.equal(w.audio.spritesDecoded(), false);
    assert.equal(w.audio.soundState(), 'loading',
      'sprites actually fetching/decoding read loading');
    await sleep(700);
    assert.equal(w.audio.spritesDecoded(), true);
    assert.equal(w.audio.soundState(), 'ready',
      'landed sprites settle to ready even while still suspended');
    checks++;
  }

  // A resume attempt in flight for a sound trying to play now
  // (beginMove with a slow resume) is transient loading; once
  // the attempt settles the button is calm again — never an
  // open-ended spin, even if the resume never landed.
  {
    const w = world({ resumeDelay: 600 });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.soundState(), 'ready', 'calm before the move');
    w.audio.beginMove(); // a sound is now trying to play
    assert.equal(w.audio.soundState(), 'loading',
      'resume attempt in flight reads loading');
    await sleep(1000); // resume lands, unlock settles
    assert.equal(w.audio.soundState(), 'ready',
      'settled resume returns to ready');
    checks++;
  }
  {
    const w = world({ resumeNever: true });
    w.audio.preloadClips();
    await sleep(60);
    w.audio.beginMove();
    await sleep(1000); // bounded attempt gives up (800ms race)
    assert.equal(w.audio.soundState(), 'ready',
      'a refused resume does not spin forever once its attempt settles');
    checks++;
  }

  // Tap semantics are decided by the REAL context, not the
  // painted state: a tap while the context is not running
  // hurries/unlocks and never mutes (Matt, 2026-12-19), even
  // though the button paints ready; only a tap with the context
  // actually running mutes.
  {
    const w = world({ resumeDelay: 30 });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.soundState(), 'ready', 'painted ready');
    assert.equal(w.audio.soundTap(), 'hurry',
      'tap with a suspended context hurries, never mutes');
    assert.equal(w.isSoundOn(), true, 'hurry changes no preference');
    await sleep(120); // the hurried resume lands
    assert.equal(w.audio.state.audioCtx.state, 'running');
    assert.equal(w.audio.soundTap(), 'mute',
      'only a tap with a running context mutes');
    checks++;
  }

  // Genuine failure stays distinct: missing sprites are
  // 'unavailable' (tap to retry), never ready, never loading.
  {
    const w = world({ fetch: () => Promise.resolve({ ok: false, status: 404 }) });
    w.audio.preloadClips();
    await sleep(60);
    assert.equal(w.audio.state.spriteMissing, true);
    assert.equal(w.audio.soundState(), 'unavailable',
      'missing sprites read unavailable');
    assert.equal(w.audio.soundTap(), 'retry',
      'unavailable tap retries');
    checks++;
  }

  // Sound off still wins over every operational state.
  {
    const w = world({});
    w.audio.preloadClips();
    await sleep(60);
    w.setSound(false);
    assert.equal(w.audio.soundState(), 'off');
    assert.equal(w.audio.soundTap(), 'unmute');
    checks++;
  }

  console.log('Sound spinner passed: ' + checks + ' cases — calm ready ' +
    'on arrival/idle suspension, loading only for in-flight loads and ' +
    'resume attempts, tap hurries unless the context is running, ' +
    'unavailable for genuine failures.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
