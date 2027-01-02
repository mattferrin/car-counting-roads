'use strict';
/* SING REPLAY IDENTITY — the party Sing's replay on the
 * Solve subject pages (restored by Matt's 2027-01-01 15:05
 * ruling, "Keep it — stop or replay the party song"; the
 * suite was deleted with the seat by the One-Sing build
 * and returns scoped to the subject party replay — the
 * arithmetic completions carry no such door and no such
 * seat).
 *
 * The defect this suite exists against (Matt's device,
 * 2027-01-01): a Sing replay of a celebration brought a
 * DIFFERENT animation and background than the win that
 * stood. A replay must be the same assigned celebration —
 * same composition, same background, same song, from the
 * top. The mechanism: the celebration controller's
 * present() records a replay snapshot of what it drew
 * (the ordinary branch's composition; the pattern
 * branches' motif), and a replay present (opts.replay,
 * reached only through the owner's party replay door)
 * re-stages the snapshot instead of drawing fresh. A
 * FRESH present always draws new — identity is a replay
 * property, not a selector freeze.
 *
 * Controller level here (the owner's door faked the way
 * the Word binding shapes it: reset the claim, re-present
 * the standing arguments flagged replay, re-trigger the
 * song); the end-to-end replay on a real subject page —
 * seat, stop, replay, same composition, song restarts —
 * is pinned in sing-control-count.test.cjs.
 * Run: NODE_PATH=/tmp/jsdom-deps/node_modules node sing-replay-identity.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const { installVirtualTime } = require('./quest-test-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
let activeVt = null;
const sleep = async (ms) => { await activeVt.advance(ms); };
const tick = () => new Promise(setImmediate);

function fakeCtx() {
  return {
    state: 'running', currentTime: 10, destination: {},
    createOscillator() {
      const o = { type: '', frequency: { setValueAtTime() {} },
        connect() {}, start() {}, stop() {} };
      return o;
    },
    createGain() {
      return { gain: { value: 0.5, setValueAtTime() {},
        exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {} };
    },
    resume() { this.state = 'running'; return Promise.resolve(); }
  };
}

/* Boot a celebration controller over a banner, with a
 * fake party song and (optionally) the subject owner's
 * party replay door, shaped exactly as the Word binding
 * shapes its own: the door re-presents the standing
 * arguments flagged as a replay and restarts the song. */
function bootParty(ownerOpts) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner">' +
    '<button id="new-mystery" type="button">Next</button></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/count-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  activeVt = installVirtualTime(w);
  w.eval(read('little-treasures.js'));
  w.eval(read('theme-bundle-cars.js'));
  w.eval(read('theme-bundle-mermaids.js'));
  w.eval(read('theme-bundle-shared.js'));
  w.eval(read('theme-runtime.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  const song = { live: false, plays: 0, stops: 0 };
  const state = { muted: false, hard: false, unmutes: 0 };
  let controller = null;
  let lastOpts = null;
  const hooks = {
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => true,
    seed: 11,
    celebrationSong: {
      play: function () { song.plays++; song.live = true; return null; },
      isPlaying: function () { return song.live; },
      stop: function () { song.stops++; song.live = false; }
    },
    singMuted: function () { return state.muted; },
    singHardMuted: function () { return state.hard; },
    singUnmute: function () { state.unmutes++; state.muted = false; }
  };
  if (ownerOpts && ownerOpts.door) {
    hooks.celebrationReplay = function () {
      /* The binding's door: the claim resets (the fake
       * song simply re-arms), the standing presentation
       * re-presents flagged as a replay, and its song
       * re-triggers from the top. */
      controller.present(Object.assign({}, lastOpts, { replay: true }));
      song.plays++; song.live = true;
    };
  }
  controller = QC.createController(hooks);
  const present = (opts) => {
    lastOpts = opts;
    return controller.present(opts);
  };
  const sing = () => d.querySelector('.qc-sing-celebration');
  return { dom, w, d, QC, controller, present, sing, song, state };
}

(async () => {
  /* ---- the ownership gate: no door, no seat ---- */
  {
    const b = bootParty({ door: false });
    b.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    await tick();
    eq(b.sing(), null,
      'gate: an owner with no party replay door (the arithmetic shape) seats NO celebration Sing');
    b.dom.window.close();
  }

  /* ---- ordinary branch: replay identity ---- */
  {
    const b = bootParty({ door: true });
    const first = b.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    await tick();
    const sing = b.sing();
    ok(!!sing, 'seat: the party Sing stands on a subject celebration');
    sing.singRefresh();
    ok(!sing.classList.contains('qc-sing-absent'),
      'seat: the party Sing is present while the presentation stands');
    const stage1 = b.controller.stage();
    ok(!!stage1, 'identity: the first present stages its celebration');
    const combo1 = stage1.dataset.composition;
    ok(!!combo1, 'identity: the stage names its composition');

    /* The song sounds: the face is the Stop face. */
    b.song.live = true;
    sing.singRefresh();
    eq(sing.dataset.singFace, 'singing',
      'face: Stop face while the party song sounds');
    eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
      'face: the label reads Stop while the party song sounds');

    /* A tap while sounding stops the SONG only: no
     * re-presentation, the party stands. */
    sing.click();
    eq(b.song.stops, 1, 'stop: the tap runs the song\u2019s stop door');
    eq(b.controller.stage(), stage1,
      'stop: the party stands — the stage is not re-presented');
    sing.singRefresh();
    eq(sing.dataset.singFace, 'quiet',
      'face: quiet once the song has stopped');

    /* A tap while stopped replays through the door: the
     * SAME composition re-stages, the song restarts. */
    sing.click();
    await tick();
    const stage2 = b.controller.stage();
    ok(stage2 && stage2 !== stage1, 'replay: the party re-stages');
    eq(stage2.dataset.composition, combo1,
      'replay identity: the re-staged composition is the one that stood');
    eq(b.controller.current(), first,
      'replay identity: the current composition is the standing one, not a fresh draw');
    eq(b.song.plays, 1, 'replay: the party song restarts from the top');
    sing.singRefresh();
    eq(sing.dataset.singFace, 'singing',
      'face: singing again with the replayed song');

    /* A FRESH present draws new — identity is a replay
     * property, not a selector freeze. */
    const second = b.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    await tick();
    ok(second !== first, 'fresh: a fresh present draws a new composition');
    ok(b.controller.stage().dataset.composition !== combo1,
      'fresh: the fresh draw stages a different composition');
    b.dom.window.close();
  }

  /* ---- pattern branch: the motif is inside identity ---- */
  {
    const b = bootParty({ door: true });
    const opts = { kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve(),
      patternPlay: { core: ['car', 'car', 'star'], reps: 2 } };
    b.present(opts);
    await tick();
    const motif1 = b.controller.stage().dataset.motif;
    ok(!!motif1, 'pattern: the pattern-play stage names its motif');
    const sing = b.sing();
    ok(!!sing, 'pattern: the party Sing stands at a pattern celebration');
    sing.singRefresh();
    ok(!sing.classList.contains('qc-sing-absent'),
      'pattern: the party Sing is present while the pattern party stands');
    b.song.live = false;
    sing.click(); /* stopped -> replay through the door */
    await tick();
    eq(b.controller.stage().dataset.motif, motif1,
      'pattern replay identity: the re-staged motif is the one that stood');
    eq(b.controller.stage().dataset.patternPlayCore, 'car,car,star',
      'pattern replay identity: the pattern itself is the standing one');
    b.dom.window.close();
  }

  /* ---- the two silences at the restored seat ---- */
  {
    const b = bootParty({ door: true });
    b.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    await tick();
    const sing = b.sing();
    /* Soft mute: muted face; the tap runs the unmute door. */
    b.state.muted = true;
    sing.singRefresh();
    eq(sing.dataset.singFace, 'muted',
      'two silences: the soft-muted party Sing stands in its muted face');
    ok(!sing.classList.contains('qc-sing-absent'),
      'two silences: the soft-muted party Sing is present');
    sing.click();
    eq(b.state.unmutes, 1,
      'two silences: a muted tap runs the owner\u2019s unmute/recovery door');
    /* Hard silence: absent. */
    b.state.hard = true;
    sing.singRefresh();
    ok(sing.classList.contains('qc-sing-absent'),
      'two silences: under the parent\u2019s hard silence the party Sing is absent');
    b.dom.window.close();
  }

  console.log('sing-replay-identity: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
