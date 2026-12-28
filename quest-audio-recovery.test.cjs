'use strict';
/* Quest audio recovery — first-load race + speaking indicator.
 * Run: NODE_PATH=/tmp/jsdom-deps/node_modules node quest-audio-recovery.test.cjs
 * Specific problems are seeded as already-committed active exercises
 * under a v2 parent configuration (guided + free, independent answers
 * on, single-operation pinning, range covering the problem); URLs
 * carry no problem. The strategic-moves modules are omitted, so play
 * is guided one engine move at a time, as this suite drives it.
 * jsdom harness in the style of cancellation-ui.test.cjs, with a mock
 * AudioContext (suspended until resume() resolves), a controllable
 * fetch, and speech that either speaks, starts-but-never-ends, or
 * never starts at all — the three shapes a fresh in-app browser takes.
 *
 * Covers: (a) the core race — a first-tap clip plays when resume()
 * resolves asynchronously after the tap; (b) preload + playback share
 * one in-flight fetch per clip; (c) a transient fetch failure retries
 * on the next tap instead of caching false, and the failed sequence
 * counts visually in silence (canonical-or-silent: device speech is
 * never substituted for a recording); (d) a fragment whose audio
 * never starts finishes promptly and releases the game; (e) watchdog
 * completion is terminal — a late end or a late fetch starts nothing;
 * (f) the speaking indicator — side-coloured glow + waveform under the
 * speaking whole quantity, exactly synced with real audio start/end,
 * other side still; (g) the speaking scale is gone from the CSS and
 * reduced motion keeps the indicator static; (h) no boot gate — the
 * two number sprites lazy-load and play is open from first paint;
 * (i) completion counts to zero and stops —
 * no answer narration or answer waveform; (j) speech attribution —
 * counting words (including counting to zero) keep the localized
 * indicator, general victory narration has none, and the spoken
 * answer is attributed to the equation answer, not a zero panel.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const {seedQuest, installVirtualTime} = require('./quest-test-harness.cjs');
const MANIFEST = require('./counting-numbers');
const BOY_SPRITE = 'audio/boy/' + MANIFEST.files.boy + '.mp3';
const GIRL_SPRITE = 'audio/girl/' + MANIFEST.files.girl + '.mp3';
const flush = async () => { for (let i = 0; i < 14; i++) await new Promise(setImmediate); };
const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };

function boot(game, a, b, opts) {
  opts = opts || {};
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, game + '-quest.html'), 'utf8'),
    { url: `https://example.org/test/${game}-quest.html?theme=cars`, runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  const starts = [], requests = [], spoken = [], spokenAll = [], cancels = [];
  const startTimers = [], watchdogs = [], fetchDeferreds = new Map(), contexts = [];
  let failFetch = !!opts.failFetch;
  let speechMode = opts.speech;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(d, 'hidden', { value: false });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  // Virtual time at production durations: the 250ms start budget
  // and the duration-derived watchdog (1000 + 13 chars * 100 +
  // 750 margin = 3050 for "seventy-eight") are recorded for arming
  // assertions, then fired by advancing to their exact boundaries.
  const vt = installVirtualTime(w);
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (f, ms) => {
    if (ms === 3050) watchdogs.push(f);
    else if (ms === 250) startTimers.push(f);
    return timer(f, ms);
  };
  if (opts.audio !== false) {
    // Suspended until resume() resolves. resume() is idempotent per
    // context (a real context resolves every pending resume together),
    // so the unlock and a blip racing it share one promise.
    class Context {
      constructor() { contexts.push(this); this.state = 'suspended'; this.destination = {}; this._resume = null; this.resumeCalls = 0; }
      resume() {
        this.resumeCalls++;
        if (this.state === 'running') return Promise.resolve();
        if (!this._resume) {
          this._resume = new Promise((res) => {
            this._resumeResolve = () => { this.state = 'running'; this._resume = null; res(); };
          });
        }
        return this._resume;
      }
      decodeAudioData(bytes) {
        // A decoded number sprite: long enough for every manifest
        // slice (0..200 ends before 220 s), one channel.
        const data = new Float32Array(22050 * 220);
        return Promise.resolve({
          sampleRate: 22050, length: data.length, numberOfChannels: 1,
          duration: 220, getChannelData: () => data, bytes
        });
      }
      createBuffer(channels, length, rate) {
        const data = new Float32Array(length);
        return {
          sampleRate: rate, length, numberOfChannels: channels,
          duration: length / rate, getChannelData: () => data,
          copyToChannel(src) { data.set(src.subarray(0, length)); }
        };
      }
      createBufferSource() {
        const src = { connect() {}, disconnect() {}, start() { starts.push(src); }, stop() { src.stopped = true; } };
        return src;
      }
    }
    w.AudioContext = Context;
  }
  w.fetch = (p) => {
    requests.push(p);
    if (failFetch) return Promise.reject(new Error('offline'));
    if (opts.missingFetch) return Promise.resolve({ ok: false, status: 404 });
    if (opts.holdFetch) { const def = deferred(); fetchDeferreds.set(p, def); return def.promise; }
    return Promise.resolve({ ok: true, arrayBuffer: async () => ({ path: p }) });
  };
  if (!opts.noSpeech) {
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [],
    cancel() { cancels.push(1); },
    speak(u) { spoken.push(u); spokenAll.push(u); if (speechMode !== 'stuck') u.onstart && u.onstart(); },
  };
  }
  if (opts.soundOff) w.localStorage.setItem(game === 'cancellation' ? 'cq-sound' : 'aq-sound', 'off');
  w.__questProfile = 'default';
  seedQuest(w, {path: '/test/', quest: game, range: {lower: 0, upper: 100},
    active: {operation: game, a, b, mode: null}});
  for (const name of ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', game + '-layout.js', ...(game === 'cancellation' ? ['cancellation-board.js'] : []), 'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js', 'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js']) w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  // Counting-presentation beats are zeroed to isolate the audio
  // lifecycle under test (start/watchdog/load waits above run at
  // production durations on the virtual clock); presentation timing
  // itself is covered at production durations in the quest suites.
  for (const mode of Object.values(w.CountingPresentation.TIMING)) { for (const k of Object.keys(mode)) mode[k] = 0; }
  return {
    w, d, vt, starts, requests, spoken, spokenAll, cancels, startTimers, watchdogs, fetchDeferreds, contexts,
    resolveResume() { const ctx = contexts[contexts.length - 1]; if (ctx && ctx._resumeResolve) ctx._resumeResolve(); },
    setFailFetch(v) { failFetch = v; },
    setSpeech(v) { speechMode = v; },
    close: () => dom.window.close(),
  };
}

async function settle(t) {
  for (let i = 0; i < 4000; i++) { // bounded virtual-time condition check
    await flush();
    const src = t.starts.find((s) => s.onended && !s.ended);
    if (src) { src.ended = true; src.onended(); continue; }
    const u = t.spoken.shift();
    if (u) { u.onend(); continue; }
    if (['ready', 'complete'].includes(t.d.body.dataset.phase)) return;
    await t.vt.advance(50);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.d.body.dataset.phase), 'settle: phase=' + t.d.body.dataset.phase);
}

const VOLUME_HINT = 'Counting out loud — if you can\'t hear it, check the device volume.';
const READY = 'Getting sound ready — tap to hurry';
const RETRY = 'Sound unavailable — tap to retry';
const MUTED = 'Sound off — tap to turn on';

/* Reduced-motion static hold (addition): exactly the moved objects
 * plus the destination number keep .speaking — no waveform, no ring,
 * no signal pulse — and every held object sits in the destination
 * grid beside the held number. Returns the held object ids so the
 * caller can prove the next tap replaces the hold instead of adding
 * to it. */
function assertAqRmHold(t, game) {
  const d = t.d;
  const speaking = [...d.querySelectorAll('.speaking')];
  const heldObjs = speaking.filter(n => n.classList.contains('obj'));
  const heldNums = speaking.filter(n => !n.classList.contains('obj'));
  assert.equal(d.querySelectorAll('.voice-wave').length, 0, game + ': no waveform in the reduced-motion hold');
  assert.equal(d.querySelectorAll('.dest-ring').length, 0, game + ': no destination ring in the reduced-motion hold');
  assert.equal(d.querySelectorAll('.signal').length, 0, game + ': no signal pulse in reduced motion');
  assert.equal(heldNums.length, 1, game + ': exactly the destination number holds besides the moved objects');
  assert(heldNums[0].id === 'left-num' || heldNums[0].id === 'right-num', game + ': the held number is a side number');
  const gridId = heldNums[0].id === 'left-num' ? '#left-grid' : '#right-grid';
  assert(heldObjs.length > 0, game + ': the hold includes the moved objects');
  assert(heldObjs.every(n => n.closest(gridId)), game + ': every held object sits in the destination grid');
  assert.equal(speaking.length, heldObjs.length + 1, game + ': the hold is exactly the moved set plus the destination number');
  return heldObjs.map(n => n.dataset.id);
}

/* (a) The core race, both Quests: resume() resolves asynchronously
 * after the tap, and the first-tap clip still plays — no speech
 * fallback, no stuck move. The toggle and the status follow the
 * audio proving itself; the waveform rides the speaking digit. */
async function firstTapRace(game, a, b, landmark) {
  const t = boot(game, a, b, { audio: true, speech: 'speaking' });
  const d = t.d;
  // Lazy sprites never gate play: choices are open from first paint
  // while the two number sprites load in the background.
  assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), READY, game + ': toggle shows loading at boot');
  assert(!d.querySelector(landmark).disabled, game + ': destinations open while sprites load');
  assert.equal(d.body.dataset.audio, 'ready', game + ': page ready at boot');
  await flush(); // the background sprite preload settles before any tap
  d.querySelector(landmark).click();
  await flush();
  assert.equal(d.body.dataset.phase, 'moving', game + ': counting while the resume is pending');
  assert.equal(d.querySelector('#progress-status').textContent, 'Count with them…', game + ': counting status');
  assert.equal(t.starts.length, 0, game + ': no clip before the resume resolves');
  assert.equal(t.spoken.length, 0, game + ': no speech fallback before the resume resolves');
  t.resolveResume();
  await flush();
  assert.equal(t.starts.length, 1, game + ': first-tap clip plays once resume resolves');
  assert.equal(t.spoken.length, 0, game + ': clip wins, no speech fallback');
  assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), 'Sound on — tap to turn off', game + ': audio proven by the first clip');
  assert(!d.querySelector('#sound-toggle').classList.contains('ready'), game + ': ready state clears once proven');
  assert.equal(d.querySelector('#progress-status').textContent, 'Count with them…', game + ': counting status once proven');
  const leftDigit = d.querySelector('#left-num.speaking');
  assert(leftDigit, game + ': speaking whole quantity glows');
  assert(leftDigit.classList.contains('speak-left'), game + ': glow in the left side colour');
  const wave = leftDigit.querySelector('.voice-wave');
  assert(wave, game + ': waveform under the speaking quantity');
  assert.equal(wave.querySelectorAll('i').length, 7, game + ': seven waveform bars');
  assert(wave.classList.contains('speak-left'), game + ': waveform carries the left side colour');
  assert(!d.querySelector('#right-num .speaking'), game + ': other side stays still');
  assert(!d.querySelector('#right-num .voice-wave'), game + ': no waveform on the other side');
  t.starts[0].onended();
  await flush();
  assert.equal(t.starts.length, 2, game + ': second fragment plays its clip');
  assert(!d.querySelector('#left-num .voice-wave'), game + ': wave leaves the left quantity');
  const rightDigit = d.querySelector('#right-num.speaking');
  assert(rightDigit && rightDigit.classList.contains('speak-right'), game + ': glow moves to the right quantity');
  assert(rightDigit.querySelector('.voice-wave'), game + ': waveform under the right quantity');
  assert(rightDigit.querySelector('.voice-wave').classList.contains('speak-right'), game + ': right waveform carries the right side colour');
  t.starts[1].onended();
  await settle(t);
  assert.equal(d.querySelectorAll('.voice-wave').length, 0, game + ': no waveform left after the move');
  // Reduced motion holds the result statically until the next tap
  // (DECISION.md) — no flight, no animated ring, no waveform. The
  // hold is per game: cancellation holds the picked groups at the
  // meeting arrangement with one bond per row and one static
  // dest-ring, so the pairing reads without any motion; addition
  // keeps the moved objects plus the destination number glowing.
  let firstHeld = null;
  if (game === 'cancellation') {
    assert.equal(d.querySelectorAll('.speaking').length, 0, game + ': no glow left after the move');
    assert.equal(d.querySelectorAll('.dest-ring, .signal, .flying').length, 0);
    const preserved = [...d.querySelectorAll('#corridor-pairs .obj')];
    assert(preserved.length > 0, 'reduced motion preserves the actual paired objects');
    assert.equal(d.querySelectorAll('#corridor-pairs .pair-bond').length,
      preserved.length / 2, 'one bond per preserved pair');
    firstHeld = preserved;
  } else {
    firstHeld = assertAqRmHold(t, game);
  }
  assert.equal(d.body.dataset.phase, 'ready', game + ': move completes');
  // The next tap ends the hold: a second move leaves exactly one
  // static marker (cancellation) or a fresh hold of the new moved
  // set — never the old hold plus the new one.
  d.querySelector('.choice-btn').click();
  await settle(t);
  assert.equal(d.querySelectorAll('.voice-wave').length, 0, game + ': no waveform left after the second move');
  if (game === 'cancellation') {
    assert.equal(d.querySelectorAll('.speaking').length, 0, game + ': no glow left after the second move');
    assert.equal(d.querySelectorAll('.dest-ring, .signal, .flying').length, 0);
    const preserved = [...d.querySelectorAll('#corridor-pairs .obj')];
    assert(preserved.length > firstHeld.length, 'the second move adds to the preserved pairs');
    assert.equal(d.querySelectorAll('#corridor-pairs .pair-bond').length, preserved.length / 2);
    assert.equal(d.querySelectorAll('#corridor-pairs .pair-cross:not([hidden])').length,
      preserved.length / 2, 'every preserved pair is crossed exactly once');
    assert(firstHeld.every(node => preserved.includes(node)), 'the previous objects remain in place');
  } else {
    const secondHeld = assertAqRmHold(t, game);
    assert(!secondHeld.some(id => firstHeld.includes(id)), game + ': the second hold keeps the new moved objects, not the first move\'s');
  }
  assert.equal(d.body.dataset.phase, 'ready', game + ': second move completes');
  t.close();
}

(async () => {
  let checks = 0;
  await firstTapRace('cancellation', 78, 35, '.choice-btn');
  checks++;
  await firstTapRace('addition', 47, 26, '.choice-btn');
  checks++;

  // (b) Lazy preload: exactly two sprites fetch in the background,
  // choices stay open while the load is held, and playback shares
  // the in-flight fetch with no second request.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking', holdFetch: true });
    const d = t.d;
    assert.deepEqual([...t.requests].sort(),
      [BOY_SPRITE, 'audio/boy/look-again.mp3',
       'audio/boy/try-again-one.mp3', 'audio/boy/try-again-two.mp3',
       'audio/boy/victory-answer-is.mp3',
       'audio/boy/victory-got-it.mp3', GIRL_SPRITE,
       'audio/girl/look-again.mp3',
       'audio/girl/try-again-one.mp3', 'audio/girl/try-again-two.mp3',
       'audio/girl/victory-answer-is.mp3',
       'audio/girl/victory-got-it.mp3',
       /* The celebration song itself also warms at the exercise's
        * start (newProblem), not only at celebrate() — warming
        * fetches its bytes without claiming its slot. */
       'audio/look-again.mp3',
       /* The opening song's start-of-exercise attempt also loads
        * its buffer here: a suspended context no longer returns
        * before the fetch — the shared transport loads while its
        * one bounded resume runs, then aborts unclaimed if the
        * context never comes back. */
       'audio/lets-find-out-why-a-major.mp3'].sort(),
      'sprites + victory + attempt-feedback phrases preload eagerly, and the celebration song warms at exercise start');
    assert(!d.querySelector('.choice-btn').disabled,
      'choice buttons stay open while sprites load');
    for (const def of t.fetchDeferreds.values()) def.resolve({ ok: true, arrayBuffer: async () => ({}) });
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    const first = BOY_SPRITE, second = GIRL_SPRITE;
    assert.equal(t.requests.filter((p) => p === first).length, 1, 'preload + playback share one in-flight fetch');
    assert.equal(t.starts.length, 1, 'clip plays from the preloaded buffer once resumed');
    t.starts[0].onended();
    await flush();
    assert.equal(t.requests.filter((p) => p === second).length, 1, 'second fragment also deduped');
    t.starts[1].onended();
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready');
    t.close(); checks++;
  }

  // (c) A transient fetch failure retries on the next tap instead of
  // caching false — and the retried clip plays. The boot preload
  // fetches once and opens degraded; each tap's honest attempt fetches
  // again.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking', failFetch: true });
    const d = t.d;
    await flush();
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), READY,
      'failed background preload keeps loading state, not mute/degraded');
    d.querySelector('#sound-toggle').click(); await flush();
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), READY,
      'click during load retries, never mutes');
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await settle(t);
    assert(t.requests.filter((p) => p === BOY_SPRITE).length >= 2, 'boot preload + retries fetch the failed sprite');
    assert.equal(t.spokenAll.length, 0, 'first move counts silently, no substitute voice');
    assert.equal(t.starts.length, 0, 'no clip while every fetch fails');
    t.setFailFetch(false);
    d.querySelector('.choice-btn').click();
    await flush();
    // Continuing sequence retries the sprite fetch on this tap.
    assert(t.requests.filter((p) => p === BOY_SPRITE).length >= 3, 'transient failure retries on the next tap');
    assert.equal(t.starts.length, 1, 'retried clip plays');
    t.starts[0].onended();
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready');
    t.close(); checks++;
  }

  // (d) No audio capability at all: counting is silent (never a
  // substitute voice), the move finishes promptly, and the toggle
  // honestly offers retry instead of claiming sound is on.
  {
    const t = boot('cancellation', 78, 35, { audio: false, speech: 'stuck' });
    const d = t.d;
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY,
      'no AudioContext is unavailable, not sound-on');
    d.querySelector('.choice-btn').click();
    await flush();
    await t.vt.advance(400); // past the 250ms start budget
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready', 'move completes without waiting 8s');
    assert(!d.querySelector('.choice-btn').disabled, 'choice buttons unlock');
    assert.equal(t.spokenAll.length, 0, 'no substitute voice is ever queued');
    assert.equal(t.starts.length, 0, 'no clip can start');
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY);
    d.querySelector('#sound-toggle').click(); await flush();
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY,
      'retry tap never mutes and stays honest while incapable');
    t.close(); checks++;
  }

  // (e1) Watchdog completion is terminal: a recording that started
  // but never ended is cut by the duration-derived watchdog, the
  // rest of the sequence stays silent, and a late onended starts
  // nothing.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking' });
    const d = t.d;
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    assert.equal(d.body.dataset.phase, 'moving');
    assert.equal(t.starts.length, 1, 'first recording started');
    assert.equal(t.spokenAll.length, 0, 'no substitute voice');
    // Boy 78 clip is 1.334s; watchdog = duration + 750ms margin.
    await t.vt.advance(2083);
    assert.equal(d.body.dataset.phase, 'moving',
      'duration-derived watchdog has not fired before its bound');
    await t.vt.advance(50); // past 1334 + 750ms
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready', 'watchdog releases the move');
    assert.equal(t.starts.length, 1, 'rest of the sequence stayed silent');
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY);
    t.starts[0].onended();
    await flush();
    assert.equal(d.body.dataset.phase, 'ready', 'late onended changes nothing');
    assert.equal(t.starts.length, 1, 'late end starts no clip');
    assert.equal(t.spokenAll.length, 0, 'late end queues no substitute voice');
    t.close(); checks++;
  }

  // (e2) A hung sprite load never stalls the game: after the
  // small start grace the move proceeds visually in silence and
  // completes while the fetch is still held; the late sprite
  // voices the NEXT move, never stale numbers and never the rest
  // of this sequence.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking', holdFetch: true });
    const d = t.d;
    assert(!d.querySelector('.choice-btn').disabled,
      'choice buttons open while the sprite load hangs');
    assert.equal(d.querySelector('#sound-toggle').dataset.soundState, 'loading');
    d.querySelector('#sound-toggle').click(); await flush();
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), READY,
      'click during load hurries, never mutes');
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-pressed'), 'true');
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    assert.equal(t.starts.length, 0, 'no clip while its fetch is held');
    await t.vt.advance(400); // past the 250ms start budget
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready',
      'move completes without waiting for the hung sprite');
    assert.equal(t.starts.length, 0, 'late sprite spoke no stale numbers');
    assert.equal(t.spokenAll.length, 0, 'silent visual counting, no substitute voice');
    for (const def of t.fetchDeferreds.values()) def.resolve({ ok: true, arrayBuffer: async () => ({}) });
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    assert(t.starts.length >= 1, 'landed sprite voices the next move');
    await settle(t);
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), 'Sound on — tap to turn off');
    t.close(); checks++;
  }

  // (f) Counting to zero on the right (25-15 by ten): the whole
  // zero quantity glows with the waveform under it.
  {
    const t = boot('cancellation', 25, 15, { audio: true, speech: 'speaking' });
    const d = t.d;
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    // Words: twenty-five, fifteen (initial), fifteen, five (beat).
    for (let i = 0; i < 3; i++) { t.starts[i].onended(); await flush(); }
    assert.equal(t.starts.length, 4, 'zero word plays its clip');
    assert(d.querySelector('#right-num.speaking'), 'whole quantity glows');
    assert(d.querySelector('#right-num > .voice-wave'), 'wave under the whole number');
    assert.equal(d.querySelectorAll('.counting-chip').length, 0, 'no object chips');
    t.starts[3].onended();
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready');
    t.close(); checks++;
  }

  // (h) No boot gate: sprites lazy-load in the background and play
  // is open from first paint, muted or not.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking' });
    const d = t.d;
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), READY, 'toggle shows loading at boot');
    assert(!d.querySelector('.choice-btn').disabled, 'choice buttons open at boot');
    assert.equal(d.body.dataset.audio, 'ready', 'page marks itself ready');
    assert(d.querySelector('#next-chip').textContent.includes('tap the button'), 'next move invites a tap at boot');
    assert(!d.querySelector('#captions').textContent.includes('Tap the button'), 'no persistent instruction caption at boot');
    await flush();
    t.close(); checks++;
    // Muted opens at once: there is no audio to wait for.
    const m = boot('cancellation', 78, 35, { audio: true, speech: 'speaking', soundOff: true });
    const md = m.d;
    assert.equal(md.querySelector('#sound-toggle').getAttribute('aria-label'), MUTED, 'muted toggle at boot');
    assert(!md.querySelector('.choice-btn').disabled, 'muted choice buttons open at boot');
    assert.equal(md.body.dataset.audio, 'ready', 'muted page marks itself ready');
    m.close(); checks++;
  }

  // (i) Completion counts to zero and stops: no answer narration,
  // no answer waveform; zero stays prominent in the trail.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking' });
    const d = t.d;
    await flush();
    for (let i = 0; i < 4000 && d.body.dataset.phase !== 'complete'; i++) {
      await flush();
      const s = t.starts.find((x) => x.onended && !x.ended);
      if (s) { s.ended = true; s.onended(); continue; }
      if (d.body.dataset.phase === 'ready') {
        d.querySelector('.choice-btn').click();
        t.resolveResume();
        continue;
      }
      await t.vt.advance(50);
    }
    await settle(t);
    assert.equal(d.body.dataset.phase, 'complete');
    assert(!d.querySelector('#eq-q > .voice-wave'), 'no answer waveform');
    assert(!d.querySelector('#eq-q.speaking'), 'answer pill does not glow for narration');
    assert(d.querySelector('#right-lane .count-cell.count-zero'), 'zero prominent in trail at completion');
    assert.equal(t.spokenAll.length, 0, 'clips only, no speech answer');
    t.close(); checks++;
  }

  // (j) Speech attribution: counting words keep their localized
  // indicator on the quantity being counted (including a side
  // counted down to zero), but general victory narration —
  // "You got it!" / "The answer is…" — carries no localized
  // indicator at all, and the spoken answer number is attributed
  // to the equation answer, never to a depleted zero panel.
  // Covers addition regrouping (4 + 21), subtraction regrouping
  // (25 − 9), and a zero answer (21 − 21).
  for (const [game, a, b, answer] of [
    ['addition', 4, 21, 25],
    ['cancellation', 25, 9, 16],
    ['cancellation', 21, 21, 0],
  ]) {
    const t = boot(game, a, b, { audio: true, speech: 'speaking' });
    const d = t.d;
    const label = game + ' ' + a + (game === 'addition' ? '+' : '−') + b;
    const snapshots = [];
    const seen = new Set();
    const snapshot = (src) => {
      if (seen.has(src)) return;
      seen.add(src);
      const speaking = [...d.querySelectorAll('.speaking')]
        .map((n) => n.id || n.className);
      snapshots.push({
        clip: (src.buffer && src.buffer.bytes && src.buffer.bytes.path) || 'number',
        speaking,
        waves: [...d.querySelectorAll('.voice-wave')]
          .map((n) => (n.parentElement && n.parentElement.id) || '?'),
        left: d.querySelector('#left-num').textContent.trim(),
        right: d.querySelector('#right-num').textContent.trim(),
      });
    };
    await flush();
    for (let i = 0; i < 4000 && d.body.dataset.phase !== 'complete'; i++) {
      await flush();
      t.starts.forEach(snapshot);
      const s = t.starts.find((x) => x.onended && !x.ended);
      if (s) { s.ended = true; s.onended(); continue; }
      if (d.body.dataset.phase === 'ready') {
        d.querySelector('.choice-btn').click();
        t.resolveResume();
        continue;
      }
      await t.vt.advance(50);
    }
    await settle(t);
    t.starts.forEach(snapshot);
    assert.equal(d.body.dataset.phase, 'complete', label + ': completes');
    const gotIt = snapshots.findIndex((s) => s.clip.includes('victory-got-it'));
    const answerIs = snapshots.findIndex((s) => s.clip.includes('victory-answer-is'));
    assert(gotIt > 0 && answerIs === gotIt + 1,
      label + ': victory narration clips play in order');
    // Counting speech before the victory keeps its panel indicator.
    const counting = snapshots.slice(0, gotIt);
    assert(counting.some((s) => s.waves.includes('left-num') ||
      s.waves.includes('right-num')),
      label + ': counting words keep the localized indicator');
    assert(counting.some((s) =>
      (s.waves.includes('right-num') && s.right === '0') ||
      (s.waves.includes('left-num') && s.left === '0')),
      label + ': a quantity counted to zero keeps its indicator');
    // General narration: no localized indicator anywhere.
    for (const s of [snapshots[gotIt], snapshots[answerIs]]) {
      assert.deepEqual(s.speaking, [],
        label + ': ' + s.clip + ' has no speaking glow');
      assert.deepEqual(s.waves, [],
        label + ': ' + s.clip + ' has no waveform');
    }
    // The spoken answer number belongs to the equation answer.
    const spoken = snapshots[answerIs + 1];
    assert(spoken, label + ': answer number is spoken');
    assert(spoken.speaking.includes('eq-q'),
      label + ': answer indicator on the equation answer');
    assert.deepEqual(spoken.waves, ['eq-q'],
      label + ': answer waveform only under the equation answer');
    assert(!spoken.speaking.includes('left-num') &&
      !spoken.speaking.includes('right-num'),
      label + ': no panel (zero or otherwise) claims the answer');
    assert.equal(d.querySelector('#eq-q').textContent.trim(), String(answer),
      label + ': equation shows the answer');
    t.close(); checks++;
  }

  // (g) CSS: the speaking scale is gone, the indicator rules exist,
  // and reduced motion keeps the indicator static.
  for (const game of ['cancellation', 'addition']) {
    const css = fs.readFileSync(path.join(__dirname, 'counting-board.css'), 'utf8') + fs.readFileSync(path.join(__dirname, game + '-quest.css'), 'utf8') + fs.readFileSync(path.join(__dirname, 'quest-shared.css'), 'utf8');
    assert(!css.includes('scale(1.16)'), game + ': speaking scale removed');
    assert(!/\.bignum \.speaking, \.equation \.speaking \{[^}]*transform/.test(css), game + ': no transform on speaking numbers');
    assert(css.includes('.voice-wave'), game + ': waveform rule present');
    assert(css.includes('speak-pulse'), game + ': outline pulse present');
    assert(css.includes('--speak-color'), game + ': side-coloured speaking state');
    assert(css.includes('body[data-audio="loading"] .choice-row { display: none; }'), game + ': loading gate hides the destinations');
    assert(css.includes('.voice-wave i:nth-child(7)'), game + ': seven-bar waveform');
    assert(css.includes('align-items: center'), game + ': waveform bars centre-anchored');
    assert(css.includes('.equation .q.speaking > .voice-wave'), game + ': answer wave spans the digits inside the pill');
    assert(!css.includes('width: 76px'), game + ': fixed zero-wave width removed');
    assert(/\.side \.bignum \{[^}]*display: inline-block/.test(css), game + ': number box hugs its digits');
    const rm = css.split('@media (prefers-reduced-motion: reduce)').slice(1).join('\n');
    assert(rm && rm.includes('.voice-wave i') && rm.includes('animation: none'), game + ': reduced-motion waveform static');
    assert(rm && rm.includes('speak-left') && rm.includes('animation: none'), game + ': reduced-motion outline steady');
    const html = fs.readFileSync(path.join(__dirname, game + '-quest.html'), 'utf8');
    // Review-fix bump: Cancellation v33, Addition v31
    // (JS pin follows the single-version rule).
    const v = game === 'cancellation' ? 33 : 31;
    assert(html.includes(game + '-quest.css?v=' + v), game + ': stylesheet cache-busted');
    assert(html.includes(game + '-quest.js?v=' + v), game + ': script cache-busted');
    checks++;
  }

  // (j) Sprite 404: nothing can sound and there is no substitute
  // voice, so the toggle must say so (degraded/retry), never claim
  // sound is on silently; play still completes visually.
  for (const game of ['cancellation', 'addition']) {
    const t = boot(game, 78, 35, { audio: true, missingFetch: true, noSpeech: true });
    const d = t.d;
    await flush();
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY,
      game + ': missing sprites mark degraded at boot');
    d.querySelector('.choice-btn').click();
    await settle(t);
    assert.equal(d.body.dataset.phase, 'ready', game + ': move completes visually');
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY,
      game + ': still honestly degraded after the move');
    t.close(); checks++;
  }

  // (k) Degraded is per-move, not permanent: a first move whose
  // sprites fail counts silently and degrades that move only; the
  // next tap retries honestly and the voices play.
  // (Matt playtest: voices ran once, then stopped for good.)
  for (const game of ['cancellation', 'addition']) {
    const t = boot(game, 78, 35, { audio: true, speech: 'stuck', failFetch: true });
    const d = t.d;
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    assert.equal(t.spokenAll.length, 0, game + ': first move is silent, no substitute voice');
    await t.vt.advance(250); // start budget expires
    await settle(t);
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY,
      game + ': never-started move degrades honestly');
    assert.equal(t.starts.length, 0, game + ': no clips while sprites fail');
    t.setFailFetch(false);
    d.querySelector('.choice-btn').click();
    await flush();
    assert(t.starts.length >= 1,
      game + ': next move retries and the voice plays (not latched silent)');
    await settle(t);
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), 'Sound on — tap to turn off',
      game + ': proven audio clears degraded');
    t.close(); checks++;
  }

  // (l) Context interrupted/suspended after a successful move
  // (iOS route change, lock, call): the next tap re-resumes instead
  // of trusting the cached unlock and falling back to speech.
  for (const game of ['cancellation', 'addition']) {
    const t = boot(game, 78, 35, { audio: true, speech: 'speaking' });
    const d = t.d;
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await settle(t);
    const played = t.starts.length;
    assert(played > 0, game + ': first move voices play');
    const ctx = t.contexts[t.contexts.length - 1];
    ctx.state = 'suspended'; ctx._resume = null; ctx._resumeResolve = null;
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    assert(t.starts.length > played,
      game + ': interrupted context re-resumes and voices play again');
    assert.equal(t.spokenAll.length, 0, game + ': no speech fallback after interruption');
    await settle(t);
    t.close(); checks++;
  }

  // (m) Operation switch (unified Quest forwards across pages):
  // the destination page re-fetches/re-decodes both sprites; a
  // quick first tap must not stall on them — silent visual
  // completion with an honest loading state. Once the
  // sprites land, the next move must voice again, both directions.
  // (Matt: addition voices, subtraction silent after switching.)
  for (const [from, to] of [['addition', 'cancellation'],
                            ['cancellation', 'addition']]) {
    const a = boot(from, 47, 26, { audio: true, speech: 'speaking' });
    await flush();
    a.d.querySelector('.choice-btn').click();
    await flush();
    a.resolveResume();
    await settle(a);
    assert(a.starts.length > 0, from + ': voices play before the switch');
    a.close();
    const b = boot(to, 78, 35,
      { audio: true, speech: 'stuck', holdFetch: true });
    b.d.querySelector('.choice-btn').click(); // tap before sprites land
    await flush();
    b.resolveResume();
    await b.vt.advance(400); // past the start budget: no stall
    await settle(b);
    assert.equal(b.d.body.dataset.phase, 'ready',
      to + ': first move after switch completes without the sprites');
    assert.equal(b.spokenAll.length, 0,
      to + ': no substitute voice after the switch');
    assert.equal(b.d.querySelector('#sound-toggle').getAttribute('aria-label'), READY,
      to + ': still-loading state offers hurry, preference untouched');
    for (const def of b.fetchDeferreds.values()) {
      def.resolve({ ok: true, arrayBuffer: async () => ({}) });
    }
    await flush();
    b.d.querySelector('.choice-btn').click();
    await flush();
    assert(b.starts.length >= 1,
      to + ': next move voices once sprites land after switch');
    await settle(b);
    assert.equal(b.d.querySelector('#sound-toggle').getAttribute('aria-label'), 'Sound on — tap to turn off',
      to + ': proven audio after switch');
    b.close(); checks++;
  }

  // (n) Refused unlock latches per move: resume never lands, the
  // sequence is silent, and fragments share the refusal instead of
  // each re-racing resume (800 ms stall per word).
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking', failFetch: true });
    const d = t.d;
    await flush();
    d.querySelector('.choice-btn').click();
    // RESUME_WAIT_MS (800) expires with context still suspended.
    await t.vt.advance(1000);
    await settle(t);
    assert.equal(t.spokenAll.length, 0, 'silent move, no substitute voice');
    const ctx = t.contexts[t.contexts.length - 1];
    assert(ctx.resumeCalls <= 2,
      'refused resume is not re-raced per fragment (calls=' + ctx.resumeCalls + ')');
    t.close(); checks++;
  }

  // (o) Recovery while sprites still fail: degraded clears per
  // move, so the recordings get a fresh attempt next move and
  // voice it once they land — never a substitute in between.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'stuck', failFetch: true });
    const d = t.d;
    await flush();
    d.querySelector('.choice-btn').click();
    await flush();
    t.resolveResume();
    await flush();
    await t.vt.advance(250); // start budget expires
    await settle(t);
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), RETRY);
    t.setFailFetch(false);
    d.querySelector('.choice-btn').click();
    await flush();
    assert(t.starts.length >= 1,
      'next move retries the recordings instead of staying latched silent');
    assert.equal(t.spokenAll.length, 0, 'no substitute voice in between');
    await settle(t);
    t.close(); checks++;
  }

  // (p) Failed fetch retries on its own (backoff) and recovers
  // without any toggle click; victory alternation persists.
  {
    const t = boot('cancellation', 78, 35, { audio: true, speech: 'speaking', failFetch: true });
    const d = t.d;
    await flush();
    const before = t.requests.filter((x) => x === BOY_SPRITE).length;
    await t.vt.advance(1300); // first backoff retry (virtual ms)
    assert(t.requests.filter((x) => x === BOY_SPRITE).length > before,
      'sprite fetch retries automatically with backoff');
    t.setFailFetch(false);
    await t.vt.advance(2300); // next backoff lands (virtual ms)
    await flush();
    // The recordings have recovered, but this context never
    // resumed (no gesture in this case). UPDATED 2026-12-24:
    // PR #30 asserted this state as loading ("ready requires
    // decoded voices AND a running context") — that is exactly
    // the endless arrival spinner Matt rejected, since iOS can
    // never run a context before a gesture. Under the current
    // model the toggle is calm ready: dataset 'ready', label
    // plain 'Sound on' (not "tap to turn off" — a tap here
    // hurries the resume instead of muting; see soundTap).
    assert.equal(d.querySelector('#sound-toggle').getAttribute('aria-label'), 'Sound on',
      'recovered voices with a still-suspended context read ready, not loading (2026-12-24)');
    assert.equal(d.querySelector('#sound-toggle').dataset.soundState, 'ready');
    t.close(); checks++;
  }
  {
    /* The victory narration moved to the shared win-sequence.js
     * (2026-12-24 extraction); the quest's wiring is the
     * controller plus its shared module. */
    const src = fs.readFileSync(path.join(__dirname, 'cancellation-quest.js'), 'utf8') +
      fs.readFileSync(path.join(__dirname, 'win-sequence.js'), 'utf8');
    assert(src.includes('victory-got-it') && src.includes('victory-answer-is'),
      'victory phrases wired');
    assert(src.includes('noSpeechFallback: true'),
      'victory never falls back to device TTS');
    assert(src.includes('victory-voice-flip'),
      'victory gender alternation persisted');
    for (const kind of ['boy', 'girl']) {
      for (const frag of ['victory-got-it', 'victory-answer-is',
          'try-again-two', 'try-again-one', 'look-again']) {
        assert(fs.existsSync(path.join(__dirname, 'audio', kind, frag + '.mp3')),
          kind + ' ' + frag + ' clip exists');
      }
    }
    for (const game of ['addition', 'cancellation']) {
      const questSrc = fs.readFileSync(
        path.join(__dirname, game + '-quest.js'), 'utf8');
      assert(!questSrc.includes('speechSynthesis'),
        game + ' Solve uses no device speech');
      assert(questSrc.includes('speakAttemptFeedback'),
        game + ' attempt feedback is recorded canonical speech');
    }
    checks++;
  }

  console.log(`Quest audio recovery passed: ${checks} cases — first-tap race, in-flight dedup, transient retry, prompt never-starts finish, terminal watchdog/late fetch, speaking glow + waveform sync, whole-quantity glow, no speaking scale, static reduced motion, lazy sprites, no answer narration.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
