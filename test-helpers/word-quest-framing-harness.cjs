'use strict';
/* Word Solve framing harness — the word page's real script
 * stack, in page order, booted on an AudioContext stub whose
 * resume lands only inside a user gesture: the iOS condition
 * the framing defects lived in. Extracted from
 * word-quest-framing.test.cjs when the replay-lock drive
 * outgrew that suite's size cap; the drives and their
 * contracts live there, the boot and the clip-shape readers
 * live here. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'word-quest.html'), 'utf8');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-guide.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'answer-band.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'word-quest-celebration.js',
  'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map(read);

const SONG_OPEN = 'audio/lets-find-out-why-a-major.mp3';
const SONG_CLOSE = 'audio/look-again.mp3';
const CAT_CHANT = ['audio/girl/word-cat.mp3', 'audio/boy/letter-sound-kuh.mp3',
  'audio/girl/letter-sound-kuh.mp3', 'audio/boy/word-cat.mp3'];

/* One AudioContext class for every context on the page (the
 * transport's and the chant channel's alike): buffers carry
 * their URL, clips (short) end as soon as they start, songs
 * (long) sound until stopped, and resume() lands only when
 * the kit is unlocked — a gesture has happened. The clock
 * is faithful: currentTime advances with wall time while
 * the context runs and freezes while it does not — the
 * property the transport's advancement watch reads (a
 * running context whose clock never moves is the wedged
 * shape, not a healthy fake). One opt manufactures a
 * broken channel instead: failVoices 404s the reading
 * voices' clip bank, so a page's sound verdict can land
 * failed on the voices channel while a song sounds on a
 * clock that proves fine. The kit is a factory so other
 * suites (arrival-phases) stand up the same audio world
 * without copying it. */
function makeAudioKit(startState, opts) {
  const sounded = [];
  const sources = [];
  const kit = { unlocked: false };
  const fetchImpl = (fetchUrl) => {
    if (opts && opts.failVoices &&
        /audio\/(girl|boy)\//.test(String(fetchUrl))) {
      return Promise.resolve({ ok: false, status: 404,
        arrayBuffer: () => Promise.reject(new Error('404')) });
    }
    const ab = new ArrayBuffer(16);
    ab.__url = String(fetchUrl);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  const AudioContext = class {
    constructor() {
      this.state = startState;
      this._t0 = Date.now();
      this._frozen = 0;
      this.destination = {};
      this._listeners = {};
    }
    get currentTime() {
      return this.state === 'running'
        ? (Date.now() - this._t0) / 1000 : this._frozen;
    }
    addEventListener(type, fn) {
      (this._listeners[type] = this._listeners[type] || []).push(fn);
    }
    removeEventListener() {}
    resume() {
      if (kit.unlocked && this.state !== 'running') {
        this.state = 'running';
        const ls = (this._listeners.statechange || []).slice();
        setTimeout(() => ls.forEach((f) => f()), 0);
      }
      return Promise.resolve();
    }
    decodeAudioData(ab) {
      const u = (ab && ab.__url) || '';
      const song = /lets-find-out-why|look-again/.test(u);
      const buf = { duration: song ? 19 : 0.4, __url: u };
      /* Drive C's device condition: a cold celebration-song
       * decode that outlasts the child's tap on Next. */
      if (opts && opts.slowCloseMs && /look-again/.test(u)) {
        return new Promise((res) => setTimeout(() => res(buf),
          opts.slowCloseMs));
      }
      /* Drive H (iOS): a locked context's decode waits. */
      if (opts && opts.gateDecode) {
        return new Promise((res) => {
          const poll = () => {
            if (kit.unlocked) res(buf); else setTimeout(poll, 25);
          };
          poll();
        });
      }
      return Promise.resolve(buf);
    }
    createBufferSource() {
      const src = { buffer: null, onended: null, stopped: false,
        connect() {}, disconnect() {},
        start() {
          sounded.push(this.buffer.__url);
          sources.push(this);
          if (this.buffer.duration < 1) {
            /* A clip sounds for its duration before it ends —
             * the chain steps on ends, so a replay occupies
             * real time and a drive can catch it mid-flight. */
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
  };
  return { AudioContext, sounded, sources, kit, fetchImpl };
}

function bootFraming(url, startState, opts) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const audio = makeAudioKit(startState, opts);
  w.fetch = audio.fetchImpl;
  w.AudioContext = audio.AudioContext;
  for (const src of scripts) w.eval(src);
  return { dom, w, doc: w.document, sounded: audio.sounded,
    sources: audio.sources, kit: audio.kit };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 8000)) throw new Error('until: ' + what);
    await sleep(25);
  }
}
const clipsOf = (sounded) => sounded.filter((u) => /audio\/(girl|boy)\//.test(u));
/* A whole chant for SOME word, in the settled form (whole /
 * sound / sound / whole, voices alternating): the rotation's
 * next word is the session's business, not this suite's —
 * what the framing owes is that the chant that plays is a
 * complete one for the new encounter, never a leftover. */
const chantShape = (clips) => {
  if (clips.length !== 4) return false;
  const word = clips[0].match(/audio\/(girl|boy)\/word-(\w+)\.mp3/);
  if (!word) return false;
  const lead = word[1], other = lead === 'girl' ? 'boy' : 'girl';
  if (clips[3] !== `audio/${other}/word-${word[2]}.mp3`) return false;
  const snd = clips[1].match(new RegExp(`audio/${other}/letter-sound-(\\w+)\\.mp3`));
  return !!snd && clips[2] === `audio/${lead}/letter-sound-${snd[1]}.mp3`;
};
/* One window of clips forming a single word's whole chant,
 * in any settled form: whole → whole (a silent target
 * sound), whole → sound ×2 → whole, or whole → sound ×3 →
 * whole (the medial stage), the two voices alternating
 * throughout, the lead flipping per encounter. */
const chantWindow = (w) => {
  const m = w[0].match(/audio\/(girl|boy)\/word-(\w+)\.mp3/);
  if (!m) return false;
  const lead = m[1], other = lead === 'girl' ? 'boy' : 'girl', id = m[2];
  const lastVoice = w.length === 5 ? lead : other;
  if (w[w.length - 1] !== `audio/${lastVoice}/word-${id}.mp3`) return false;
  let snd = null;
  for (let i = 1; i < w.length - 1; i++) {
    const s = w[i].match(/audio\/(girl|boy)\/letter-sound-(\w+)\.mp3/);
    if (!s || s[1] !== (i % 2 === 1 ? other : lead)) return false;
    if (snd === null) snd = s[2];
    else if (s[2] !== snd) return false;
  }
  return true;
};
/* A new encounter's whole chant heard somewhere in these
 * clips — and never the completed word's (CAT's) chant. */
const newChantHeard = (clips) => {
  for (let i = 0; i < clips.length; i++) {
    for (const len of [2, 4, 5]) {
      const w = clips.slice(i, i + len);
      if (w.length === len && chantWindow(w) &&
          !w[0].includes('word-cat')) return true;
    }
  }
  return false;
};
const songSrc = (sources, url) =>
  sources.find((s) => s.buffer && s.buffer.__url === url);

module.exports = { bootFraming, makeAudioKit, sleep, until, clipsOf,
  chantShape, chantWindow, newChantHeard, songSrc, read,
  CAT_CHANT, SONG_OPEN, SONG_CLOSE };
