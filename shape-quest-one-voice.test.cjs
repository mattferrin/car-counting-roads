'use strict';
/* Shape Solve — ONE VOICE AT A TIME (Matt, 2027-01-01,
 * from his play on the pentagon page, build ff160a3):
 * after a correct submit the narration says the name,
 * counts zero to five, says the name again — and taps on
 * the choices at the bottom spoke OVER it, a tap landing
 * as the narration said the name colliding into
 * confusion. His ruling, built here: while a post-submit
 * narration sequence is speaking, taps on the choices
 * still land (the card's visual answer is the card's,
 * pinned in shape-quest-hearing.test.cjs) but they do
 * not speak; the instant the narration ends, taps speak
 * again exactly as they did. No queueing (a burst during
 * the window never replays as a backlog afterwards) and
 * no interrupting (the narration is the exercise's
 * payoff; tap speech yields, never the reverse).
 *
 * The mechanism is CHANNEL OWNERSHIP AT THE DOOR
 * (shapes-voices.js): the post-submit narration entries
 * — speakCorrectResponse (praise + chant) and
 * speakSubmitName (the wrong submit's one name, itself
 * narration) — HOLD the voice from their first clip
 * until their chain settles, and the tap entry
 * (speakShapeName) yields at the door while a hold
 * stands: dropped, never deferred. The hold releases
 * the moment the chain settles; it is also BOUNDED
 * (ShapesVoices.NARRATION_HOLD_BOUND_MS, the commit
 * contract's own order of bound — solve-party.js's
 * COMMIT_BOUND_MS is 20s) so a chain that never settles
 * (the dead-audio hang the commit watchdog covers) can
 * never keep the voice past the presentation that
 * fallback guarantees, and the door's stop()/resetCtx()
 * release every hold with the transport.
 *
 * Method: the shared counting transport is replaced at
 * its factory with a stub whose playBuffer promises the
 * suite resolves by hand — the narration window is then
 * exactly as long as the suite holds it, and every load
 * and play is recorded in order. Speech is counted at
 * the transport (loads and plays), never at door calls:
 * a yielded tap still REACHES the door (the controller
 * calls it) — what the rule governs is whether it
 * sounds. The page drives at the foot run the same rule
 * on the real page (the defect's own pentagon page
 * included), the narration held in flight by a gated
 * playBuffer over the real transport. Run with
 * NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { scripts, SHAPES_VOICES_IDX, COUNTING_VOICES_IDX, bootDom } =
  require('./shape-quest-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 5));

/* A window carrying the real bank + the real Shapes
 * door over a stubbed shared transport. `pending` holds
 * the resolvers of the plays currently sounding, in
 * order; releasing one ends that clip. */
function bootDoor() {
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://mathachoo.com/test/shape-quest.html',
    runScripts: 'outside-only'
  });
  const w = dom.window;
  for (const f of ['counting-numbers.js', 'counting-bank.js',
    'shapes-bank.js', 'narration-hold.js', 'counting-transport.js',
    'counting-voices.js', 'shapes-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  const log = { loads: [], plays: [], stops: 0 };
  const pending = [];
  w.CountingVoices.transport = function () {
    return {
      loadPhrase(voice, kind) {
        log.loads.push(kind);
        return Promise.resolve({ kind });
      },
      playBuffer(token, buf, onStart) {
        log.plays.push(buf && buf.kind ? buf.kind : 'step-' + (buf && buf.step));
        if (onStart) onStart();
        return new Promise((resolve) => pending.push(resolve));
      },
      slice(voice, value) { return { step: value }; },
      later(fn, ms) { return setTimeout(fn, ms); },
      manifestMs() { return 5; },
      loadSprites() { return Promise.resolve(true); },
      ensureCtx() { return null; },
      whenRunning() { return Promise.resolve(true); },
      capable() { return true; },
      spritesReady() { return true; },
      info() { return {}; },
      audioClock() { return null; },
      resetCtx() {},
      stop() { log.stops++; },
      warm() {}
    };
  };
  const door = w.ShapesVoices.create({
    soundOn: () => true, chantToken: () => 1 });
  const releaseOne = async () => {
    const resolve = pending.shift();
    ok(!!resolve, 'a play is sounding to release');
    resolve();
    await tick();
  };
  return { w, door, log, pending, releaseOne };
}

/* The correct response holds the voice end to end:
 * taps yield at the window's start and at its middle,
 * a burst queues nothing, the narration's own sequence
 * sounds complete and in order — uncut by the taps —
 * and the moment it settles, taps speak again. */
async function correctResponseHolds() {
  const { door, log, pending, releaseOne } = bootDoor();
  /* Baseline: with no narration standing, a tap speaks. */
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.plays.join(','), 'shape-circle',
    'baseline: a tap speaks when no narration stands');
  await releaseOne();
  log.loads.length = 0; log.plays.length = 0;

  let responseDone = false;
  door.speakCorrectResponse(1, 'pentagon', 'boy', 'girl', {
    done: () => { responseDone = true; } });
  await tick();
  eq(log.plays.join(','), 'praise-good',
    'the response opens with its first praise clip sounding');

  /* A tap at the window's start: it settles at once
   * (nothing hangs on it) and sounds nothing. */
  let tapDone = false;
  door.speakShapeName(1, 'circle', 'boy', () => { tapDone = true; });
  await tick();
  eq(tapDone, true, 'window start: the yielded tap settles at once');
  eq(log.loads.filter((k) => k === 'shape-circle').length, 0,
    'window start: the yielded tap loads no clip');
  eq(log.plays.filter((p) => p === 'shape-circle').length, 0,
    'window start: the yielded tap sounds nothing');

  /* A burst mid-window (the praise pair under way):
   * every tap dropped, none deferred. */
  await releaseOne(); // praise-good ends; praise-right sounds
  eq(log.plays[log.plays.length - 1], 'praise-right',
    'the narration advances under its own power');
  for (let i = 0; i < 5; i++) door.speakShapeName(1, 'square', 'boy', null);
  await tick();
  eq(log.loads.filter((k) => k === 'shape-square').length, 0,
    'mid-window burst: no tap loads a clip');

  /* The narration runs out whole, in order, uncut. */
  while (!responseDone) await releaseOne();
  eq(log.plays.join(','),
    'praise-good,praise-right,shape-pentagon,' +
    'step-0,step-1,step-2,step-3,step-4,step-5,shape-pentagon',
    'the narration sounds complete and in order — no tap cut it, no tap joined it');
  eq(pending.length, 0, 'nothing of the window is left sounding');
  eq(log.loads.filter((k) => k === 'shape-square').length, 0,
    'after the window: the burst never replays as a backlog');

  /* The instant it ends, taps speak again. */
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.plays[log.plays.length - 1], 'shape-circle',
    'after the narration: the same tap speaks again');
  await releaseOne();
}

/* The wrong submit's name is narration too: it holds
 * the voice while it sounds, and taps speak again the
 * moment it ends. */
async function submitNameHolds() {
  const { door, log, releaseOne } = bootDoor();
  eq(typeof door.speakSubmitName, 'function',
    'the door carries the wrong submit’s narration entry');
  let nameDone = false;
  door.speakSubmitName(1, 'square', 'boy', () => { nameDone = true; });
  await tick();
  eq(log.plays.join(','), 'shape-square',
    'the wrong submit’s name sounds');
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.loads.filter((k) => k === 'shape-circle').length, 0,
    'during the wrong-name narration: a tap does not speak over it');
  await releaseOne();
  eq(nameDone, true, 'the wrong-name narration settles its done');
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.plays[log.plays.length - 1], 'shape-circle',
    'after the wrong-name narration: taps speak again');
  await releaseOne();
}

/* The hold is bounded like the narration contract
 * itself: a chain that never settles (its clip never
 * ends — the dead-audio hang) keeps the voice only for
 * the bound, never for the page's life. The bound is
 * shortened here the way suites shorten SolveParty's. */
async function holdIsBounded() {
  const { w, door, log } = bootDoor();
  w.ShapesVoices.NARRATION_HOLD_BOUND_MS = 250;
  let responseDone = false;
  door.speakCorrectResponse(1, 'square', 'boy', 'girl', {
    done: () => { responseDone = true; } });
  await tick();
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.loads.filter((k) => k === 'shape-circle').length, 0,
    'bounded hold: a tap yields while the hung narration is young');
  await tick(450);
  eq(responseDone, false,
    'bounded hold: the hung chain itself never settled');
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  ok(log.plays.includes('shape-circle'),
    'bounded hold: past the bound the voice is free again, chain or no chain');
  door.stop();
}

/* The door's stop — the page's own stopSpeech at every
 * deal — releases the voice with the transport: a new
 * exercise's taps are never yielded by a narration the
 * page has already cut. */
async function stopReleases() {
  const { door, log, releaseOne } = bootDoor();
  door.speakCorrectResponse(1, 'square', 'boy', 'girl', { done: () => {} });
  await tick();
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.loads.filter((k) => k === 'shape-circle').length, 0,
    'stop: a tap yields while the narration stands');
  door.stop();
  door.speakShapeName(1, 'circle', 'boy', null);
  await tick();
  eq(log.plays[log.plays.length - 1], 'shape-circle',
    'stop: after the door stops, taps speak — the hold left with the narration');
  await releaseOne();
}

/* ---------- the page drives: the rule where Matt hit it ----------
 * The real page, booted through the shared harness with
 * the shared transport factory wrapped (the chant-voices
 * suite's method): every phrase load resolves a
 * kind-tagged buffer at once, every play is recorded,
 * the counted steps' pacing is stubbed short (manifestMs
 * — pacing is the stub's to control, as in the chant
 * suite), and while the gate is armed every playBuffer
 * returns a promise the drive releases by hand, so the
 * narration is deterministically IN FLIGHT while taps
 * land. Speech is counted at the transport (loads): a
 * yielded tap still calls the door — what the rule
 * governs is whether it sounds. */
function gatedTransport() {
  const loads = [];
  const plays = [];
  const gate = { armed: false, held: [] };
  function wrap(win) {
    const realFactory = win.CountingVoices.transport;
    win.CountingVoices.transport = function (deps) {
      const t = realFactory(deps);
      t.loadPhrase = function (voice, kind) {
        loads.push(kind);
        return Promise.resolve({ stubBuffer: true, kind });
      };
      t.manifestMs = function () { return 5; };
      const realPlay = t.playBuffer;
      t.playBuffer = function (token, buf, onStart) {
        plays.push(buf && buf.kind ? buf.kind : 'step');
        const inner = realPlay(token, buf, onStart);
        if (!gate.armed) return inner;
        return new Promise((resolve) => gate.held.push(resolve));
      };
      return t;
    };
  }
  function release() {
    gate.armed = false;
    gate.held.splice(0).forEach((resolve) => resolve());
  }
  return { loads, plays, gate, wrap, release };
}
function bootPage(url, wrapTransport) {
  const dom = bootDom(url);
  const sentences = [];
  scripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === COUNTING_VOICES_IDX) wrapTransport(dom.window);
    if (i === SHAPES_VOICES_IDX) {
      const create = dom.window.ShapesVoices.create;
      dom.window.ShapesVoices.create = function (deps) {
        const v = create(deps);
        const speakSentence = v.speakPromptSentence;
        v.speakPromptSentence = function (token, kind, voice, done) {
          sentences.push(kind);
          return speakSentence(token, kind, voice, done);
        };
        return v;
      };
    }
  });
  return { dom, sentences };
}
const settle = (ms) => new Promise((r) => setTimeout(r, ms || 30));
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}

/* Direction A, Pentagon — the defect's own page: while
 * the correct response's narration is in flight (its
 * first clip held by the gate), settled taps pulse and
 * sound nothing, a burst queues nothing, and once the
 * narration settles and the celebration presents, the
 * same taps speak again. */
async function pageFindShape() {
  const g = gatedTransport();
  const { dom, sentences } = bootPage(
    'https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=pentagon&dir=find-shape', g.wrap);
  const doc = dom.window.document;
  await until(() => sentences.includes('tap-shape-pentagon'),
    'page find-shape: the arrival sentence');
  const seatEl = doc.getElementById('chant-replay');
  await until(() => !seatEl.hidden && !seatEl.disabled,
    'page find-shape: the seat opens');
  const list = [...doc.querySelectorAll('.sq-choice')];
  const target = list.find((b) => b.dataset.shapeId === 'pentagon');
  const rival = list.find((b) => b.dataset.shapeId !== 'pentagon');
  target.click();
  await settle();
  g.gate.armed = true;
  doc.getElementById('sq-submit').click();
  await settle();
  eq(g.plays[g.plays.length - 1], 'praise-good',
    'page find-shape: the narration opens and is held in flight');
  eq(g.gate.held.length, 1,
    'page find-shape: exactly the sounding clip is held');
  const loadsAtWindow = g.loads.length;
  rival.click();
  ok(rival.classList.contains('sq-tap-pulse'),
    'page find-shape: the settled tap pulses during the narration');
  await settle();
  eq(g.loads.length, loadsAtWindow,
    'page find-shape: the settled tap speaks nothing during the narration');
  for (const b of list) { b.click(); }
  await settle();
  eq(g.loads.length, loadsAtWindow,
    'page find-shape: a burst during the narration queues no backlog');
  g.release();
  await until(() => !doc.getElementById('celebrate-banner').hidden,
    'page find-shape: the celebration presents when the narration settles');
  const loadsAfter = g.loads.length;
  rival.click();
  await settle();
  ok(g.loads.slice(loadsAfter).includes('shape-' + rival.dataset.shapeId),
    'page find-shape: after the narration the settled tap speaks again');
  dom.window.close();
}

/* Direction B: the wrong submit's name is narration
 * too. While it sounds (held by the gate), another
 * chip's tap still lands — its preview stands — but
 * speaks nothing over it, and the spent chip's re-tap
 * pulses and speaks nothing; when the name ends, chip
 * taps speak again. */
async function pageFindName() {
  const g = gatedTransport();
  const { dom, sentences } = bootPage(
    'https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=triangle&dir=find-name', g.wrap);
  const doc = dom.window.document;
  await until(() => sentences.includes('tap-the-name'),
    'page find-name: the arrival sentence');
  const seatEl = doc.getElementById('chant-replay');
  await until(() => !seatEl.hidden && !seatEl.disabled,
    'page find-name: the seat opens');
  const list = [...doc.querySelectorAll('.sq-chip')];
  const wrongs = list.filter((b) => b.dataset.shapeId !== 'triangle');
  const w1 = wrongs[0], w2 = wrongs[1];
  w1.click();
  await settle();
  ok(g.loads.includes('shape-' + w1.dataset.shapeId),
    'page find-name: the chip tap speaks before the submit');
  g.gate.armed = true;
  doc.getElementById('sq-submit').click();
  await settle();
  eq(g.plays[g.plays.length - 1], 'shape-' + w1.dataset.shapeId,
    'page find-name: the wrong submit’s name sounds and is held');
  const loadsAtWindow = g.loads.length;
  w2.click();
  await settle();
  ok(w2.classList.contains('sq-preview'),
    'page find-name: the chip tap still lands — its preview stands');
  eq(g.loads.length, loadsAtWindow,
    'page find-name: the chip tap speaks nothing over the wrong-name narration');
  w1.click();
  ok(w1.classList.contains('sq-tap-pulse'),
    'page find-name: the spent chip’s re-tap pulses during the narration');
  await settle();
  eq(g.loads.length, loadsAtWindow,
    'page find-name: the spent re-tap speaks nothing during the narration');
  g.release();
  await settle(); await settle();
  w2.click();
  await until(() => g.loads.slice(loadsAtWindow)
      .includes('shape-' + w2.dataset.shapeId),
    'page find-name: after the narration the chip tap speaks again');
  dom.window.close();
}

(async () => {
  await correctResponseHolds();
  await submitNameHolds();
  await holdIsBounded();
  await stopReleases();
  await pageFindShape();
  await pageFindName();
  console.log(`shape-quest-one-voice.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
