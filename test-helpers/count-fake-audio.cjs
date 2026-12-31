'use strict';
/* The Count suites' ONE fake-audio harness (the speech
 * suite's invention, shared by count-arrival.test.cjs):
 * a running context whose sources end only when the suite
 * ends them, so ordering is asserted on the sources
 * themselves, never on timings. decodeAudioData hands back
 * a 400-second fake at 100 samples/second (the real sprite
 * manifest's offsets run to ~305s), tagged with its file so
 * a suite can tell the voices context (the one that decoded
 * a numbers- sprite) from the celebration transport's.
 * stop() ends a source — WebAudio's ended-on-stop, which is
 * what resolves the transport's play promises. */
const CHANNEL = new Float32Array(40000);
class FakeSource {
  constructor() {
    this.buffer = null; this.onended = null;
    this.started = false; this.stopped = false;
    this.ended = false; this.live = false;
  }
  connect() {}
  disconnect() {}
  start() { this.started = true; this.live = true; }
  stop() { this.stopped = true; this.finish(); }
  finish() {
    if (this.ended) return;
    this.ended = true; this.live = false;
    if (this.onended) this.onended();
  }
}
class FakeAudioContext {
  constructor() {
    this.state = 'running'; this.destination = {};
    this.sources = []; this.voicesCtx = false;
    this.oscillators = [];
    FakeAudioContext.instances.push(this);
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(bytes) {
    const file = (bytes && bytes.file) || '';
    if (file.includes('numbers-')) this.voicesCtx = true;
    return Promise.resolve({ __file: file, sampleRate: 100,
      length: 40000, numberOfChannels: 1, duration: 400,
      getChannelData: () => CHANNEL });
  }
  createBuffer(ch, len, rate) {
    return { __slice: true, numberOfChannels: ch, sampleRate: rate,
      length: len, duration: len / rate, copyToChannel() {},
      getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  /* Oscillators live apart from sources: the speech
   * bookkeeping above reads buffer sources only, while a
   * suite proving DEMONSTRATED sound (the sound-state
   * recovery drives) counts started oscillators too — the
   * Shapes tap pop is synthesized, not a buffer (Matt,
   * 2026-12-31). */
  createOscillator() {
    const o = { type: '', started: false,
      frequency: { value: 0, setValueAtTime() {} },
      connect() {}, disconnect() {},
      start() { this.started = true; }, stop() {} };
    this.oscillators.push(o);
    return o;
  }
  createGain() {
    return { gain: { value: 1, cancelScheduledValues() {},
        setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {}, disconnect() {} };
  }
}
FakeAudioContext.instances = [];

function fakeFetch(url) {
  return Promise.resolve({ ok: true,
    arrayBuffer: () => Promise.resolve({ file: String(url) }) });
}

/* The suites' shared pacing: drain the microtask queue,
 * poll a condition on a short real timer, and end live
 * speech sources one at a time — each chain step starts
 * the next — until the door is quiet. endAllSpeech takes
 * the suite's own live-speech query (each suite defines
 * which sources are speech). */
const flush = async () => {
  for (let i = 0; i < 12; i++) await new Promise(setImmediate);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what) {
  for (let i = 0; i < 300; i++) {
    if (fn()) return;
    await sleep(10);
  }
  throw new Error('timed out waiting for: ' + what);
}
function makeEndAllSpeech(liveSpeech) {
  return async function endAllSpeech(from) {
    for (let i = 0; i < 40; i++) {
      await flush();
      const live = liveSpeech(from);
      if (!live.length) return;
      live[0].finish();
    }
    throw new Error('speech never settled');
  };
}

module.exports = { FakeAudioContext, FakeSource, fakeFetch,
  flush, sleep, until, makeEndAllSpeech };
