'use strict';
/* boundedFinished must never resurrect a cancelled animation
 * (Matt device, 2026-12-22, /test/ 647a6fd, Power subtraction
 * 12 - 4, stage "How many more?").
 *
 * Proven root cause, reproduced headlessly with animation/cancel
 * instrumentation: the stage-1 move's group flight (RoadTransit
 * .animateUnits, fill 'both') lands; preserve() cancels every
 * flight animation and layoutCorridor writes the canonical slot
 * transforms. But each unit's boundedFinished grace timer is
 * budgeted per unit (delay + duration + 350ms), so the
 * later-staggered units' timers fire AFTER the adapter's cancel.
 * The timer's unconditional anim.finish() re-attached the idle
 * (cancelled) animation in the finished state, re-applying its
 * fill-forwards final keyframe — a translate a flight's height
 * (~245px) below the corridor slot, inside the Power panel.
 * power-of-ten's boxAround(bridgingCars) then unioned the real
 * corridor car with the pinned one, producing the tall dashed
 * box running from the corridor into the panel, and the
 * group-to-tile leaders routed from the stretched union.
 *
 * Fix: the bound only finish()es an animation the flight still
 * owns (playState not 'idle'); a cancelled animation stays
 * cancelled, and the promise still settles. The anti-stall
 * purpose is preserved: a paused/running animation whose
 * finished promise never settles is still finish()ed at the
 * bound (power-flight-freeze scenario). */
const assert = require('node:assert/strict');
const RoadTransit = require('./road-transit.js');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

function fakeAnim(playState) {
  let resolveFinished, rejectFinished;
  const finished = new Promise((res, rej) => {
    resolveFinished = res; rejectFinished = rej;
  });
  return {
    playState,
    finished,
    finishCalls: 0,
    finish() {
      this.finishCalls++;
      this.playState = 'finished';
      resolveFinished();
    },
    /* WAAPI cancel(): playState goes idle and finished rejects. */
    cancel() {
      this.playState = 'idle';
      rejectFinished(new Error('AbortError'));
    },
    resolveFinished
  };
}

(async () => {
  /* Cancelled before the bound: finish() must NOT be called, and
   * the bounded promise still resolves (via the rejection). */
  {
    const anim = fakeAnim('running');
    let settled = false;
    const p = RoadTransit.boundedFinished(anim, 40)
      .then(() => { settled = true; });
    anim.cancel();
    await wait(90);
    await p;
    eq(anim.finishCalls, 0,
       'a cancelled (idle) animation is never finish()ed at the bound');
    ok(settled, 'boundedFinished still settles after a cancel');
  }

  /* Paused timeline (the original anti-stall case): finish() IS
   * called at the bound and the promise resolves. */
  {
    const anim = fakeAnim('paused');
    let settled = false;
    const p = RoadTransit.boundedFinished(anim, 40)
      .then(() => { settled = true; });
    await wait(90);
    await p;
    eq(anim.finishCalls, 1,
       'a paused animation is still finish()ed at the bound');
    ok(settled, 'boundedFinished settles a stalled flight at its bound');
  }

  /* Running animation that finishes on its own before the bound:
   * the promise resolves from finished, not the timer. */
  {
    const anim = fakeAnim('running');
    let settled = false;
    const p = RoadTransit.boundedFinished(anim, 5000)
      .then(() => { settled = true; });
    anim.playState = 'finished';
    anim.resolveFinished();
    await wait(20);
    await p;
    ok(settled, 'a normally finished animation settles immediately');
  }

  console.log(`RoadTransit boundedFinished passed: ${checks} checks (cancelled animations stay cancelled, stalled animations still finish at the bound).`);
})().catch(e => { console.error(e); process.exitCode = 1; });
