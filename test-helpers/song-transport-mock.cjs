'use strict';
/* The mocked QuestAudio realm the sliced song families'
 * transport suites share (inverse-cues.test.cjs,
 * power-song.test.cjs): fresh in-memory session storage, a
 * stub context whose sources log their starts, stops and
 * gain ramps, and a fetch stub whose decode reports the ONE
 * recording's shape at a mocked 1000Hz sample rate, its
 * channel data the sample index itself, so a slice cut from
 * it identifies itself by its first sample. createBuffer
 * mirrors the harness shape: copyToChannel records where the
 * copied samples began.
 *
 * The family under test supplies only its recording's shape
 * (masterLength / masterDuration); everything else — the
 * realm, the stub context, the create() wiring — is this one
 * mechanism, so a transport discipline change is rehearsed
 * against every family at once. */
function freshSongAudio(opts) {
  opts = opts || {};
  const map = new Map();
  const storage = { map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); } };
  global.sessionStorage = storage;
  global.location = { pathname: '/test/addition-quest.html' };
  global.document = { hidden: !!opts.hidden };
  global.CountingNumbers = require('../counting-numbers');
  global.QuestSongs = require('../quest-songs');
  const log = { starts: [], stops: [], ramps: [], fetches: [] };
  let fetchImpl = opts.fetch || ((url) => Promise.resolve(
    { ok: true, arrayBuffer: async () => ({ url }) }));
  global.fetch = (url, init) => { log.fetches.push(url); return fetchImpl(url, init); };
  const masterData = new Float32Array(opts.masterLength);
  for (let i = 0; i < masterData.length; i++) masterData[i] = i;
  const master = { duration: opts.masterDuration, sampleRate: 1000,
    length: opts.masterLength, numberOfChannels: 1,
    getChannelData: () => masterData };
  function Ctx() {
    this.state = opts.ctxState || 'running';
    this._t0 = Date.now();
    this._frozen = 0;
    this.destination = {};
  }
  /* A faithful clock: currentTime advances with wall
   * time while the context runs and freezes while it
   * does not — the property the transport's advancement
   * watch reads (a running context whose clock never
   * moves is the wedged shape, not a healthy fake). */
  Object.defineProperty(Ctx.prototype, 'currentTime', {
    get() {
      return this.state === 'running'
        ? (Date.now() - this._t0) / 1000 : this._frozen;
    } });
  Ctx.prototype.resume = function () {
    this.state = 'running';
    return Promise.resolve();
  };
  Ctx.prototype.decodeAudioData = () => Promise.resolve(master);
  Ctx.prototype.createBuffer = (channels, length, rate) => {
    const data = [];
    for (let c = 0; c < channels; c++) data.push(new Float32Array(length));
    return { duration: length / rate, sampleRate: rate, length,
      numberOfChannels: channels, _startSample: undefined,
      copyToChannel(samples, ch) {
        this._startSample = Math.round(samples[0]);
        data[ch].set(samples);
      },
      getChannelData(ch) { return data[ch]; } };
  };
  Ctx.prototype.createBufferSource = () => {
    const src = { buffer: null, onended: null, connect() {}, disconnect() {} };
    src.start = () => { log.starts.push(src); };
    src.stop = (t) => { log.stops.push({ src, at: t }); };
    return src;
  };
  Ctx.prototype.createGain = () => ({ connect() {},
    gain: { value: 1, setValueAtTime() {}, cancelScheduledValues() {},
      exponentialRampToValueAtTime(v, t) { log.ramps.push({ v, t }); } } });
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  delete require.cache[require.resolve('../quest-audio')];
  const QuestAudio = require('../quest-audio');
  let soundOn = opts.soundOn !== false;
  let allowed = opts.allowed !== false;
  const audio = QuestAudio.create({
    isSoundOn: () => soundOn,
    isSoundAllowed: () => allowed
  });
  return { audio, log, QuestAudio, storage, master,
    setFetch(fn) { fetchImpl = fn; },
    setSound(v) { soundOn = v; },
    setAllowed(v) { allowed = v; } };
}

module.exports = { freshSongAudio };
