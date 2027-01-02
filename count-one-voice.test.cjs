'use strict';
/* Count Solve — ONE VOICE AT A TIME at Count's door
 * (Matt, 2027-01-01; the rule is Shape Solve's,
 * adopted here from the single source): while the
 * correct response's narration (praise + the number's
 * chant) is speaking, the door's tap speech — a pad
 * key's name (speakName), a decoding chip's count-
 * aloud (speakStepsFor) — yields at the door: dropped,
 * never queued, the narration never cut; the instant
 * the narration settles, taps speak again exactly as
 * they did.
 *
 * The hold itself is single-sourced in
 * narration-hold.js (ONE home for all three Solve
 * doors; its own pins live in narration-hold.test.cjs).
 * What this suite pins is THIS door's adoption:
 *   - speakCorrectResponse is the door's narration
 *     entry: it takes the hold and releases it exactly
 *     once at its done, on the completion path and on
 *     the cut path alike;
 *   - speakName / speakStepsFor yield while the hold
 *     stands (settling their callbacks at once, loading
 *     and sounding nothing), and a burst queues no
 *     backlog behind the window;
 *   - the door's begins supersede: a question begin
 *     (speakPrompt — the decoding prompt, and Hear
 *     again's replay of it) landing during the window
 *     releases the hold at its begin (its transport
 *     stop cuts the narration, whose done then fires
 *     exactly once), never leaving the hold standing
 *     behind the bound;
 *   - the door's stop releases the hold with the
 *     transport — the page stopSpeech a Sing start's
 *     preemption runs through IS the one release;
 *   - the hold is bounded by the shared namespace
 *     bound, shortened here the way suites shorten
 *     SolveParty's.
 *
 * Count has no separate wrong-pick narration entry
 * (counting-voices.js's header: a wrong encoding pick
 * has NO response — the picked digit speaks its own
 * name once, through speakName), so speakName is tap
 * speech here even when it carries a wrong pick's
 * feedback; there is nothing else for it to hold.
 *
 * Method (the Shape door suite's, at this door): the
 * shared counting transport is replaced at its factory
 * with a stub whose playBuffer promises the suite
 * resolves by hand — the narration window is exactly
 * as long as the suite holds it, and speech is counted
 * at the transport (loads and plays), never at door
 * calls. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 5));

/* A window carrying the real bank and the real Count
 * door over a stubbed shared transport. `sounding`
 * holds the resolvers of the plays currently sounding,
 * in order; ending one ends that clip. The stub's stop
 * ends every sounding play, as the real transport's
 * stop ends its sources. */
function bootDoor() {
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'outside-only'
  });
  const w = dom.window;
  for (const f of ['counting-numbers.js', 'counting-bank.js',
    'narration-hold.js', 'counting-transport.js',
    'counting-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  const heard = { loads: [], plays: [], stops: 0 };
  const sounding = [];
  w.CountingTransport.create = function () {
    return {
      capable: () => true,
      ensureCtx: () => null,
      warm: () => {},
      slice: (voice, value) => ({ step: value }),
      playBuffer(token, buf, onStart) {
        heard.plays.push(buf && buf.kind ? buf.kind : 'step-' + buf.step);
        if (onStart) onStart();
        return new Promise((resolve) => sounding.push(resolve));
      },
      later: (fn, ms) => setTimeout(fn, ms),
      chantReady: () => true,
      notePlan: () => {},
      loadSprites: () => Promise.resolve(true),
      loadPhrase(voice, kind) {
        heard.loads.push(kind);
        return Promise.resolve({ kind });
      },
      spritesReady: () => true,
      spriteReady: () => true,
      spriteMissing: () => false,
      everSounded: () => true,
      manifestMs: () => 5,
      stop() {
        heard.stops++;
        sounding.splice(0).forEach((resolve) => resolve());
      },
      resetCtx: () => {},
      tapGuard: null,
      audioClock: () => null,
      info: () => ({})
    };
  };
  const door = w.CountingVoices.create({
    soundOn: () => true, chantToken: () => 1,
    onSilentSettle: () => {} });
  const endOne = async () => {
    const resolve = sounding.shift();
    ok(!!resolve, 'a play is sounding to end');
    resolve();
    await tick();
  };
  return { w, door, heard, sounding, endOne };
}

/* The correct response holds the voice end to end:
 * both tap entries yield at the window's start and
 * middle, a burst queues nothing, the narration runs
 * out whole and uncut, and the moment it settles,
 * taps speak again. */
async function correctResponseHolds() {
  const { door, heard, endOne } = bootDoor();
  door.speakName(1, 4, 'boy', null);
  await tick();
  eq(heard.plays.join(','), 'step-4',
    'baseline: a pad key’s name speaks when no narration stands');
  await endOne();
  heard.plays.length = 0; heard.loads.length = 0;

  let responseDone = 0;
  door.speakCorrectResponse(1, 5, 'boy', 'girl', {
    done: () => { responseDone++; } });
  await tick();
  eq(heard.plays.join(','), 'praise-good',
    'the response opens with its first praise clip sounding');

  let nameDone = false, stepsDone = false;
  door.speakName(1, 3, 'boy', () => { nameDone = true; });
  door.speakStepsFor(1, 3, 'boy', 'girl', { done: () => { stepsDone = true; } });
  await tick();
  eq(nameDone, true, 'window start: the yielded name settles at once');
  eq(stepsDone, true, 'window start: the yielded count-aloud settles at once');
  eq(heard.plays.length, 1, 'window start: the yielded taps sound nothing');
  eq(heard.loads.filter((k) => k === 'tap').length, 0,
    'window start: the yielded taps start no utterance');

  await endOne(); // praise-good ends; praise-right sounds
  eq(heard.plays[heard.plays.length - 1], 'praise-right',
    'the narration advances under its own power');
  /* The burst uses 7 — a value the response's own
   * count-up chant (1..5) never speaks, so a burst tap
   * sounding is distinguishable from the chant itself. */
  for (let i = 0; i < 5; i++) door.speakName(1, 7, 'boy', null);
  await tick();
  eq(heard.plays.filter((p) => p === 'step-7').length, 0,
    'mid-window burst: no tap sounds a name');

  while (!responseDone) await endOne();
  eq(responseDone, 1, 'the response settles its done exactly once');
  ok(heard.plays.indexOf('step-5') > 0,
    'the narration’s chant sounded inside the window, uncut');
  eq(heard.plays.filter((p) => p === 'step-7').length, 0,
    'after the window: the burst never replays as a backlog');

  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays[heard.plays.length - 1], 'step-3',
    'after the narration: the same tap speaks again');
  await endOne();
}

/* A question begin supersedes: the decoding prompt
 * (Hear again's own replay path) landing during the
 * window cuts the narration — its done fires exactly
 * once, through the cut — and the hold leaves with
 * the begin, not at the bound. */
async function beginSupersedes() {
  const { door, heard, endOne } = bootDoor();
  let responseDone = 0;
  door.speakCorrectResponse(1, 5, 'boy', 'girl', {
    done: () => { responseDone++; } });
  await tick();
  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays.filter((p) => p === 'step-3').length, 0,
    'supersede: a tap yields while the narration stands');
  door.speakPrompt(1, 5, 'boy', { done: () => {} });
  await tick(); await tick();
  eq(responseDone, 1,
    'supersede: the cut narration settles its done exactly once, at the begin');
  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays[heard.plays.length - 1], 'step-3',
    'supersede: after the begin, taps speak — the hold did not linger');
  await endOne();
}

/* The door's stop releases the hold with the
 * transport: a preemption stop (a Sing start, through
 * the page's stopSpeech) IS the one release, and the
 * stopped chain's settle behind it releases nothing
 * twice. */
async function stopReleases() {
  const { door, heard, endOne } = bootDoor();
  let responseDone = 0;
  door.speakCorrectResponse(1, 5, 'boy', 'girl', {
    done: () => { responseDone++; } });
  await tick();
  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays.filter((p) => p === 'step-3').length, 0,
    'stop: a tap yields while the narration stands');
  door.stop();
  await tick(); await tick();
  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays[heard.plays.length - 1], 'step-3',
    'stop: after the door stops, taps speak — the hold left with the narration, not with the chain’s settle');
  /* The stopped chain still marches to its own settle
   * behind the stop (the page’s stopSpeech moves the
   * token; the door’s stop alone leaves the chain to
   * its boundaries): when its done lands, it fires
   * exactly once and releases nothing a second time. */
  while (!responseDone) await endOne();
  eq(responseDone, 1, 'stop: the stopped chain’s done fires exactly once');
  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays[heard.plays.length - 1], 'step-3',
    'stop: taps still speak after the chain’s late settle');
  await endOne();
}

/* The hold is bounded by the shared namespace bound:
 * a chain that never settles (its clip never ends —
 * the dead-audio hang) keeps the voice only for the
 * bound, never for the page's life. */
async function holdIsBounded() {
  const { w, door, heard } = bootDoor();
  w.NarrationHold.BOUND_MS = 250;
  /* The door above was created before the shortening;
   * the bound is read at take time, so a fresh door is
   * not needed — the NEXT hold reads it. */
  let responseDone = false;
  door.speakCorrectResponse(1, 5, 'boy', 'girl', {
    done: () => { responseDone = true; } });
  await tick();
  door.speakName(1, 3, 'boy', null);
  await tick();
  eq(heard.plays.filter((p) => p === 'step-3').length, 0,
    'bounded hold: a tap yields while the hung narration is young');
  await tick(450);
  eq(responseDone, false,
    'bounded hold: the hung chain itself never settled');
  door.speakName(1, 3, 'boy', null);
  await tick();
  ok(heard.plays.includes('step-3'),
    'bounded hold: past the bound the voice is free again, chain or no chain');
  door.stop();
}

(async () => {
  await correctResponseHolds();
  await beginSupersedes();
  await stopReleases();
  await holdIsBounded();
  console.log(`count-one-voice.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
