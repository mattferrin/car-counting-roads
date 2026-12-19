'use strict';
/* Audio must never stall a child's game: the shared scheduler
 * gives a word a small start grace, then silences the rest of
 * the sequence, cancels the pending audio for real, and walks
 * every visual beat exactly once at the normal silent pace.
 * Adapted from Matt's 2026-12-19 audio-reliability handoff.
 * Run: node --test counting-audio-stall.test.cjs */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const root = path.resolve(process.env.MATHACHOO_REPO || process.cwd());
const P = require(path.join(root, 'counting-plan.js'));
const V = require(path.join(root, 'counting-presentation.js'));
const M = require(path.join(root, 'free-play-state.js'));

function within(promise, ms = 1000) {
  let id;
  const timeout = new Promise((_, reject) => {
    id = setTimeout(() => reject(new Error('Audio held the visual move past its test deadline')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(id));
}
async function run({ mode = 'voice', speak, expectSilentAfterFailure = false } = {}) {
  // Accelerate the ordinary beat grid only for this isolated test. Real
  // integration tests should use the production clock or a virtual clock.
  const saved = { ...V.TIMING[mode] };
  Object.assign(V.TIMING[mode], { initialMs: 20, pairingMs: 10,
    beatFloorMs: 20, settleMs: 10, pairPeriodMs: 20, offbeatMs: 8 });
  let state = M.create(10, 0, 20, 'addition');
  const identities = [...state.left, ...state.right].sort((a,b)=>a-b);
  const plan = M.plan(state, 'down', 3, P);
  const seen = [], calls = [];
  let initial = 0, recovery = 0, cancels = 0, failures = 0;
  try {
    const ok = await within(V.runMove({ plan, mode,
      speechEvents: P.speech(plan, null), isCancelled: () => false,
      onInitial: () => { initial++; },
      onBeat: (beat, recovering) => {
        if (recovering) recovery++;
        seen.push(beat.index);
        state = M.applyBeat(state, beat);
      },
      cancelSpeech: () => { cancels++; },
      onSpeechFailure: () => { failures++; },
      speak: (side, value, denomination, opts, beat) => {
        calls.push([side, value]);
        return speak ? speak(side, value, denomination, opts, beat) : Promise.resolve();
      }
    }));
    assert.equal(ok, true, 'audio failure is not mathematical/lifecycle cancellation');
    assert.equal(initial, 1);
    assert.equal(recovery, 0, 'normal visual beats should continue; no snap-to-end recovery');
    assert.deepEqual(seen, plan.beats.map(b => b.index));
    assert.deepEqual([state.left.length, state.right.length], [7, 3]);
    assert.deepEqual([...state.left, ...state.right].sort((a,b)=>a-b), identities);
    if (expectSilentAfterFailure) assert.equal(calls.length, 1, 'do not wait again for every word in a failed sequence');
    return { calls, plan, cancels, failures };
  } finally {
    Object.assign(V.TIMING[mode], saved);
  }
}

test('healthy narration preserves the real plan and paired voice order', async () => {
  const { calls, plan } = await run();
  assert.deepEqual(calls, P.speech(plan, null).map(e => [e.side, e.count]));
});
test('intentional mute preserves movement and does not call audio', async () => {
  const { calls } = await run({ mode: 'muted' });
  assert.equal(calls.length, 0);
});
test('a never-settling audio adapter cannot hold the visual move', async () => {
  await run({ speak: () => new Promise(() => {}), expectSilentAfterFailure: true });
});
test('a rejected audio adapter does not abort or duplicate the mathematical move', async () => {
  await run({ speak: () => Promise.reject(new Error('simulated audio rejection')), expectSilentAfterFailure: true });
});

test('a started long clip is never cut by the start grace', async () => {
  const startedAt = Date.now();
  let first = true;
  const { calls, cancels, failures } = await run({
    speak: (side, value, denomination, opts) => {
      opts.onStart();
      if (!first) return Promise.resolve({ started: true, failed: false });
      first = false;
      return new Promise((res) => setTimeout(() => res({ started: true, failed: false }), 600));
    }
  });
  assert.ok(Date.now() - startedAt >= 600, 'healthy long words finish naturally');
  assert.equal(cancels, 0);
  assert.equal(failures, 0);
  assert.ok(calls.length > 1, 'sequence continues after a long healthy word');
});
test('never-starting audio is cancelled once and invalidates the sequence', async () => {
  const { cancels, failures } = await run({
    speak: () => new Promise(() => {}), expectSilentAfterFailure: true
  });
  assert.equal(cancels, 1, 'pending audio cancelled for real, not promise-raced');
  assert.equal(failures, 1, 'continuation invalidation signalled exactly once');
});
test('a started-but-failed word silences the rest of the sequence', async () => {
  const { calls, failures } = await run({
    speak: (side, value, denomination, opts) => {
      opts.onStart();
      return Promise.resolve({ started: true, failed: true });
    },
    expectSilentAfterFailure: true
  });
  assert.equal(calls.length, 1);
  assert.equal(failures, 1);
});
