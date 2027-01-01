/* Unified vertical counting presentation — scheduler, lanes, sprites.
 * Run: NODE_PATH=<jsdom install>/node_modules node counting-presentation.test.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const CP = require('./counting-plan');
const CPres = require('./counting-presentation');
const { installVirtualTime } = require('./quest-test-harness.cjs');
/* Virtual time in the Node realm (this suite require()s the module):
 * production TIMING constants run on a fake clock, so cadence gaps
 * are measured exactly in virtual milliseconds. run() is wrapped to
 * advance the clock until the presentation settles. */
const vt = installVirtualTime(globalThis);
const realRun = CPres.run;
CPres.run = async (opts) => {
  let done = false, value, error;
  realRun(opts).then(v => { done = true; value = v; },
    e => { done = true; error = e; });
  for (let elapsed = 0; elapsed < 300000 && !done; elapsed += 25) {
    await vt.advance(25);
  }
  if (!done) throw new Error('presentation did not settle in virtual time');
  if (error) throw error;
  return value;
};

(async () => {
  assert.deepEqual(
    [CPres.TIMING.voice.initialMs,
     CPres.TIMING.voice.beatFloorMs, CPres.TIMING.voice.settleMs],
    [2000, 2000, 1200]);
  for (const mode of ['voice', 'muted', 'reduced', 'auto']) {
    assert.equal(CPres.TIMING[mode].pairingMs, undefined,
      mode + ' has no fixed pairing hold');
  }
  assert.equal(CPres.TIMING.voice.pairPeriodMs, 2000,
    'approved Q1 fixed beat: 2.0s pair period');
  assert.equal(CPres.TIMING.voice.offbeatMs, 850,
    'approved Q1 offbeat +0.85s');
  assert.equal(CPres.TIMING.voice.contourCentsPerStep, 70);
  assert.equal(CPres.TIMING.voice.contourCapCents, 210);
  assert.deepEqual(CPres.TIMING.muted, CPres.TIMING.voice,
    'muted retains the cadence');
  assert.ok(CPres.TIMING.auto.beatFloorMs <= 120,
    'independent auto verification stays fast and silent');

  // Selection -> pairing -> beats -> settle on the fixed grid:
  // left voice on the beat, right at the offbeat, next pair one
  // period later, contour ascending/descending, pan left/right.
  // Timing scaled x0.1 (period 200, offbeat 85) for test speed.
  {
    const savedGrid = { ...CPres.TIMING.voice };
    Object.assign(CPres.TIMING.voice, {
      initialMs: 200, beatFloorMs: 200, settleMs: 0,
      pairPeriodMs: 200, offbeatMs: 85,
    });
    const plan = CP.plan({ operation: 'addition', left: 18, right: 12, amount: 2, destSide: 'left' });
    const events = [];
    let speaking = false;
    const onsets = [];
    const voiceOpts = [];
    const t0 = Date.now();
    const ok = await CPres.run({
      plan, mode: 'voice', speechEvents: CP.speech(plan),
      onInitial: seg => events.push('initial:' + seg.denomination),
      onPairing: () => events.push('pairing'),
      onBeat: beat => events.push('beat:' + beat.index),
      onSettle: () => events.push('settle'),
      speak: async (side, value, denomination, opts) => {
        assert.equal(speaking, false, 'clips never overlap');
        onsets.push(Date.now() - t0);
        voiceOpts.push(opts);
        speaking = true;
        events.push(side + ':' + value);
        await new Promise(r => setTimeout(r, 5));
        speaking = false;
      },
    });
    assert.equal(ok, true);
    assert.deepEqual(events, [
      'initial:1', 'left:18', 'right:12', 'pairing',
      'beat:0', 'left:19', 'right:11',
      'beat:1', 'left:20', 'right:10', 'settle',
    ]);
    // Onsets: initial pair 0/85, first beat pair one period later
    // at ~200/285 (no pairing hold), then ~400/485.
    const rel = onsets.map(x => x - onsets[0]);
    assert.ok(rel[1] >= 70 && rel[1] < 160, 'offbeat +85, got ' + rel[1]);
    assert.ok(rel[2] >= 170 && rel[2] < 300, 'next beat ~200, got ' + rel[2]);
    assert.ok(rel[3] - rel[2] >= 70 && rel[3] - rel[2] < 160,
      'offbeat repeats, got ' + (rel[3] - rel[2]));
    assert.ok(rel[4] - rel[2] >= 170 && rel[4] - rel[2] < 300,
      'pair period 200, got ' + (rel[4] - rel[2]));
    // Contour: left ascends, right descends, 70c/step centred.
    const leftCents = [voiceOpts[0], voiceOpts[2], voiceOpts[4]]
      .map(o => o.detuneCents);
    const rightCents = [voiceOpts[1], voiceOpts[3], voiceOpts[5]]
      .map(o => o.detuneCents);
    assert.deepEqual(leftCents, [-70, 0, 70], 'increasing voice ascends');
    assert.deepEqual(rightCents, [70, 0, -70], 'decreasing voice descends');
    assert.deepEqual(voiceOpts.map(o => o.pan),
      [-0.4, 0.4, -0.4, 0.4, -0.4, 0.4], 'boy left, girl right');
    Object.assign(CPres.TIMING.voice, savedGrid);
  }

  for (const mode of ['muted', 'auto']) {
    const plan = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 5 });
    let beats = 0, initials = 0, pairings = 0, settles = 0;
    const started = Date.now();
    const ok = await CPres.run({
      plan, mode, speechEvents: CP.speech(plan),
      onInitial: () => initials++,
      onPairing: () => pairings++,
      onBeat: () => beats++,
      onSettle: () => settles++,
      speak: async () => { throw new Error(mode + ' must not speak'); },
    });
    assert.equal(ok, true);
    assert.equal(beats, plan.beats.length);
    assert.equal(initials, plan.segments.length);
    assert.equal(pairings, 1);
    assert.equal(settles, 1);
    if (mode === 'auto') assert(Date.now() - started < 2000);
  }

  {
    const plan = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 3, destSide: 'left' });
    let cancelled = false, beats = 0, words = 0, pairings = 0;
    const ok = await CPres.run({
      plan, mode: 'voice', speechEvents: CP.speech(plan),
      isCancelled: () => cancelled,
      onPairing: () => { pairings++; cancelled = true; },
      onBeat: () => { beats++; },
      speak: async () => { words++; },
    });
    assert.equal(ok, false);
    assert.equal(pairings, 1);
    assert.equal(beats, 0, 'no beat after cancellation in pairing');
    assert.equal(words, 2, 'only the initial pair was spoken');
  }

  // Segment change / continuation: a silent initial adds no floor
  // on top of the previous pair's long post-clip pause.
  {
    const saved = { ...CPres.TIMING.voice };
    Object.assign(CPres.TIMING.voice, {
      initialMs: 200, beatFloorMs: 200, settleMs: 0,
      pairPeriodMs: 200, offbeatMs: 85,
    });
    try {
      const plan = CP.plan({ operation: 'addition', left: 44, right: 37, amount: 35, destSide: 'left' });
      assert.ok(plan.segments.length > 1, 'mixed plan has segments');
      const beatStarts = [];
      await CPres.run({
        plan, mode: 'voice', speechEvents: CP.speech(plan),
        onBeat: () => beatStarts.push(Date.now()),
        speak: async () => {},
      });
      const gaps = beatStarts.slice(1).map((t, i) => t - beatStarts[i]);
      assert.ok(Math.max(...gaps) < 450,
        'no silent segment pulse stacked on the grid: ' + gaps);
      // Continuation: starting pair already spoken, selection must
      // not sit silent for initialMs before pairing.
      const plan2 = CP.plan({ operation: 'addition', left: 79, right: 2, amount: 1, destSide: 'left' });
      const t0 = Date.now();
      let pairingAt = null;
      await CPres.run({
        plan: plan2, mode: 'voice',
        speechEvents: CP.speech(plan2, plan.continuation),
        onPairing: () => { pairingAt = Date.now() - t0; },
        speak: async () => {},
      });
      assert.ok(pairingAt < 200,
        'continuation selection adds no silent floor, pairing at ' + pairingAt);
    } finally {
      Object.assign(CPres.TIMING.voice, saved);
    }
  }

  // Responsiveness: no fixed pairing hold in any mode. Fresh
  // moves beat one pair period after the initial pair;
  // consecutive moves (initial pair already spoken) beat as soon
  // as pairing preparation reports readiness — immediately with
  // no hook, muted exactly like voiced. Timing scaled x0.1.
  {
    const saved = {};
    for (const mode of ['voice', 'muted']) {
      saved[mode] = { ...CPres.TIMING[mode] };
      Object.assign(CPres.TIMING[mode], {
        initialMs: 200, beatFloorMs: 200, settleMs: 0,
        pairPeriodMs: 200, offbeatMs: 85,
      });
    }
    try {
      const prev = CP.plan({ operation: 'addition', left: 17, right: 13, amount: 1, destSide: 'left' });
      async function firstBeatAt(mode, continuation, onPairing) {
        const plan = CP.plan({ operation: 'addition', left: 18, right: 12, amount: 2, destSide: 'left' });
        const t0 = Date.now();
        let beatAt = null, speechAt = null;
        const ok = await CPres.run({
          plan, mode,
          speechEvents: continuation
            ? CP.speech(plan, continuation) : CP.speech(plan),
          onPairing,
          onBeat: () => { if (beatAt === null) beatAt = Date.now() - t0; },
          speak: async () => {
            if (speechAt === null) speechAt = Date.now() - t0;
          },
        });
        assert.equal(ok, true);
        return { beatAt, speechAt };
      }
      let r = await firstBeatAt('voice', null);
      assert.ok(r.speechAt < 50, 'fresh first speech immediate: ' + r.speechAt);
      assert.ok(r.beatAt >= 175 && r.beatAt < 300,
        'fresh first beat one period after initial pair: ' + r.beatAt);
      r = await firstBeatAt('voice', prev.continuation);
      assert.ok(r.beatAt < 50,
        'consecutive voiced beat immediate, no hold: ' + r.beatAt);
      assert.ok(r.speechAt < 50,
        'consecutive first speech is the beat pair: ' + r.speechAt);
      r = await firstBeatAt('muted', null);
      assert.ok(r.beatAt >= 175 && r.beatAt < 300,
        'muted fresh keeps the visual initial pulse: ' + r.beatAt);
      r = await firstBeatAt('muted', prev.continuation);
      assert.ok(r.beatAt < 50,
        'muted consecutive spends no omitted-initial pulse: ' + r.beatAt);
      // Pairing readiness (subtraction corridor): the beat waits
      // for the reported readiness and no longer.
      r = await firstBeatAt('voice', prev.continuation,
        () => new Promise(res => setTimeout(res, 120)));
      assert.ok(r.beatAt >= 110 && r.beatAt < 220,
        'beat waits only for pairing readiness: ' + r.beatAt);
      // A readiness promise that never resolves is capped.
      r = await firstBeatAt('voice', prev.continuation,
        () => new Promise(() => {}));
      assert.ok(r.beatAt >= CPres.PAIRING_READY_CAP_MS - 25 &&
        r.beatAt < CPres.PAIRING_READY_CAP_MS + 150,
        'never-ready pairing capped: ' + r.beatAt);
      // A rejected readiness promise counts as ready.
      r = await firstBeatAt('voice', prev.continuation,
        () => Promise.reject(new Error('prep failed')));
      assert.ok(r.beatAt < 50, 'rejected readiness is ready: ' + r.beatAt);
      // Auto verification never waits for readiness.
      r = await firstBeatAt('auto', prev.continuation,
        () => new Promise(() => {}));
      assert.ok(r.beatAt < 50, 'auto readiness adds no wait: ' + r.beatAt);
      // An empty speech plan is no plan: legacy floors apply,
      // beats do not collapse to zero.
      {
        const plan = CP.plan({ operation: 'addition', left: 18, right: 12, amount: 2, destSide: 'left' });
        const t0 = Date.now();
        let beatAt = null;
        await CPres.run({
          plan, mode: 'muted', speechEvents: [],
          onBeat: () => { if (beatAt === null) beatAt = Date.now() - t0; },
        });
        assert.ok(beatAt >= 175 && beatAt < 300,
          'empty plan keeps legacy initial floor: ' + beatAt);
      }
      // Cancellation during readiness: no beat, run reports
      // cancelled so runMove recovery finishes the move.
      const plan = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 5 });
      const prevSub = CP.plan({ operation: 'subtraction', left: 44, right: 29, amount: 1 });
      let cancelled = false, beats = 0;
      setTimeout(() => { cancelled = true; }, 100);
      const ok = await CPres.run({
        plan, mode: 'voice', speechEvents: CP.speech(plan, prevSub.continuation),
        isCancelled: () => cancelled,
        onPairing: () => new Promise(() => {}),
        onBeat: () => { beats++; },
        speak: async () => {},
      });
      assert.equal(ok, false, 'cancelled during pairing readiness');
      assert.equal(beats, 0, 'no beat after cancellation in readiness');
    } finally {
      for (const mode of ['voice', 'muted']) {
        Object.assign(CPres.TIMING[mode], saved[mode]);
      }
    }
  }

  // Warm-context pair skipping: a retryNextPair result ends only
  // that pair — no speech failure, no cancelSpeech, and the beat
  // grid is exactly where it would have been with healthy speech
  // (fresh first beat one period after the initial pair;
  // consecutive first beat immediate, second on the next pulse).
  // If every pair skips and nothing ever voices, failure is
  // reported exactly once, at the end of the sequence.
  //
  // The standing pair is the one exception (Matt, 2027-01-01,
  // device play on 12 + 7: "every time I click one it says seven
  // but it doesn't say 12"): the initial pair names BOTH sides'
  // standing counts, and nothing later ever re-names them — the
  // beats name only changed counts. A first pass that does not
  // voice BOTH standing counts (either word skipped) is therefore
  // re-presented once, whole, in equation order, at the next
  // pair boundary, before the first beat: wherever a side's
  // standing count is spoken, the other side's is spoken too.
  // Beat pairs keep the plain skip rule above — a skipped beat
  // pair loses both its words together, never one side alone.
  {
    const saved = { ...CPres.TIMING.voice };
    Object.assign(CPres.TIMING.voice, {
      initialMs: 200, beatFloorMs: 200, settleMs: 0,
      pairPeriodMs: 200, offbeatMs: 85,
    });
    try {
      const retry = { started: false, failed: true, retryNextPair: true };
      const healthy = { started: true, failed: false };
      async function runSkipped({ continuation, skipCalls }) {
        const plan = CP.plan({ operation: 'addition', left: 18, right: 12, amount: 2, destSide: 'left' });
        const t0 = Date.now();
        const calls = [], beats = [];
        let failures = 0, cancels = 0, callNo = 0;
        const ok = await CPres.run({
          plan, mode: 'voice',
          speechEvents: continuation
            ? CP.speech(plan, continuation) : CP.speech(plan),
          onBeat: () => beats.push(Date.now() - t0),
          onSpeechFailure: () => { failures++; },
          cancelSpeech: () => { cancels++; },
          speak: async (side, value) => {
            callNo++;
            calls.push([side, value]);
            return skipCalls.includes(callNo) ? retry : healthy;
          },
        });
        assert.equal(ok, true);
        return { calls, beats, failures, cancels };
      }
      // Fresh: initial left skips (its right partner is not
      // attempted) — the standing pair is re-presented whole
      // before the beats, so both standing counts are named;
      // the first beat lands one extra period out, the price
      // of establishing the pair, and only in this case.
      let r = await runSkipped({ skipCalls: [1] });
      assert.deepEqual(r.calls,
        [['left', 18], ['left', 18], ['right', 12], ['left', 19], ['right', 11], ['left', 20], ['right', 10]],
        'fresh: skipped initial pair is re-presented, both standing counts named before the beats');
      assert.equal(r.failures, 0, 'recovered sequence is not a failure');
      assert.equal(r.cancels, 0, 'a skip never cancels speech');
      assert.ok(r.beats[0] >= 375 && r.beats[0] < 500,
        'fresh first beat one period after the re-presentation: ' + r.beats[0]);
      assert.ok(r.beats[1] - r.beats[0] >= 175 && r.beats[1] - r.beats[0] < 300,
        'fresh second beat still one period later: ' + (r.beats[1] - r.beats[0]));
      // Half-voiced: initial left voices, its right partner
      // skips — the pair is not established, so it is
      // re-presented whole: the standing counts are a pair,
      // and the pair is the unit that must land.
      r = await runSkipped({ skipCalls: [2] });
      assert.deepEqual(r.calls,
        [['left', 18], ['right', 12], ['left', 18], ['right', 12], ['left', 19], ['right', 11], ['left', 20], ['right', 10]],
        'half-voiced initial pair is re-presented whole, in equation order');
      assert.equal(r.failures, 0, 'half-voiced then re-presented is not a failure');
      assert.equal(r.cancels, 0, 'a skip never cancels speech');
      // Consecutive: first beat pair skips, second beat pair voices.
      const prev = CP.plan({ operation: 'addition', left: 17, right: 13, amount: 1, destSide: 'left' });
      r = await runSkipped({ continuation: prev.continuation, skipCalls: [1] });
      assert.deepEqual(r.calls,
        [['left', 19], ['left', 20], ['right', 10]],
        'consecutive: skipped first beat pair, second pair voices');
      assert.equal(r.failures, 0);
      assert.equal(r.cancels, 0);
      assert.ok(r.beats[0] < 50,
        'consecutive first beat still immediate: ' + r.beats[0]);
      assert.ok(r.beats[1] - r.beats[0] >= 175 && r.beats[1] - r.beats[0] < 300,
        'consecutive second beat still one period later: ' + (r.beats[1] - r.beats[0]));
      // Mid-sequence: initial voices, first beat's second word
      // skips, the next beat pair voices in full.
      r = await runSkipped({ skipCalls: [4] });
      assert.deepEqual(r.calls,
        [['left', 18], ['right', 12], ['left', 19], ['right', 11], ['left', 20], ['right', 10]],
        'mid-sequence skip keeps the following pair');
      assert.equal(r.failures, 0, 'a voiced sequence with one skip is not failed');
      // Never voices: one attempt per pair — the standing pair
      // gets its one re-presentation attempt too — failure
      // once at end.
      r = await runSkipped({ skipCalls: [1, 2, 3, 4] });
      assert.deepEqual(r.calls, [['left', 18], ['left', 18], ['left', 19], ['left', 20]],
        'all-skipped sequence tries one word per pair, standing pair twice');
      assert.equal(r.failures, 1,
        'never-voiced sequence fails exactly once, at its end');
      assert.equal(r.cancels, 0, 'skips never cancel pending audio');
      assert.equal(r.beats.length, 2, 'visual beats still all walk');
    } finally {
      Object.assign(CPres.TIMING.voice, saved);
    }
  }

  // Trail layout: five steps span six endpoints; wrap repeats the
  // endpoint; growth capped at three rows.
  {
    const endpoints = Array.from({ length: 6 }, (_, i) => ({ left: 18 + i, right: 12 - i }));
    const layout = CPres.trailLayout(endpoints,
      [{ fromStep: 0, toStep: 5, label: 5, denomination: 1 }]);
    assert.equal(layout.rows.length, 1);
    assert.deepEqual([layout.rows[0].startStep, layout.rows[0].endStep], [0, 5]);
    const many = Array.from({ length: 40 }, (_, i) => ({ left: i, right: 40 - i }));
    const brackets = [];
    for (let from = 0; from < 39; from += 5) {
      brackets.push({ fromStep: from, toStep: Math.min(39, from + 5), label: 5, denomination: 1 });
    }
    const wrapped = CPres.trailLayout(many, brackets);
    assert.equal(wrapped.rows.length, 3, 'trail growth capped at 3 rows');
    assert.ok(wrapped.omittedSteps > 0);
    for (const row of wrapped.rows) {
      assert.ok(row.endStep - row.startStep <= 10);
    }
    assert.equal(wrapped.rows[2].endStep, 39);
  }

  // Lane view: aligned trails, aligned brackets, current bignums
  // seated, zero prominent, continuity, no chips.
  {
    const dom = new JSDOM('<!doctype html><body><section class="quantities">' +
      '<div class="count-lane" id="ll" data-side="left" data-position="top">' +
      '<div class="bignum" id="l">18</div></div>' +
      '<div class="count-lane" id="rl" data-side="right" data-position="bottom">' +
      '<div class="bignum" id="r">12</div></div></section></body>');
    const d = dom.window.document;
    const view = CPres.createView({
      board: d.querySelector('.quantities'),
      lanes: { left: d.querySelector('#ll'), right: d.querySelector('#rl') },
      numbers: { left: d.querySelector('#l'), right: d.querySelector('#r') },
    });
    view.reset(18, 12);
    const plan = CP.plan({ operation: 'addition', left: 18, right: 12, amount: 5, destSide: 'left' });
    view.setDirections(plan, d.querySelector('#l'), d.querySelector('#r'));
    assert.equal(d.querySelector('#l').dataset.countDirection, 'up');
    assert.equal(d.querySelector('#r').dataset.countDirection, 'down');
    view.revealInitial(plan.segments[0], plan);
    for (const beat of plan.beats) {
      d.querySelector('#l').textContent = beat.after.left;
      d.querySelector('#r').textContent = beat.after.right;
      view.revealBeat(beat);
    }
    assert.equal(d.querySelectorAll('.counting-chip').length, 0, 'no object chips');
    const leftCells = [...d.querySelectorAll('#ll .count-cell')];
    const rightCells = [...d.querySelectorAll('#rl .count-cell')];
    assert.deepEqual(leftCells.map(c => c.style.gridColumn),
      rightCells.map(c => c.style.gridColumn), 'steps align horizontally');
    assert.equal(leftCells.length, 6, 'initial + five endpoints');
    // Crossing ten splits the interval into segment brackets whose
    // shared boundary aligns: 18->20 (2) then 20->23 (3), together
    // spanning endpoint centres 0..5 (five steps, six endpoints).
    const brackets = [...d.querySelectorAll('#ll .count-bracket')];
    assert.deepEqual(brackets.map(b => [b.style.gridColumn, b.textContent]),
      [['2 / 6', '2'], ['6 / 12', '3']]);
    assert.deepEqual(
      [...d.querySelectorAll('#rl .count-bracket')].map(b => b.style.gridColumn),
      ['2 / 6', '6 / 12'], 'corresponding boundaries aligned');
    assert.ok(d.querySelector('#ll .count-current-cell #l'));
    assert.ok(d.querySelector('#rl .count-current-cell #r'));
    assert.ok(d.querySelector('#ll .count-current-cell .count-arrow-up'), 'up arrow rides beside the live number');
    assert.ok(d.querySelector('#rl .count-current-cell .count-arrow-down'), 'down arrow rides beside the live number');
    assert.deepEqual(view.snapshot().endpoints.at(-1), { left: 23, right: 7 });

    const plan2 = CP.plan({ operation: 'addition', left: 23, right: 7, amount: 7, destSide: 'left' });
    view.revealInitial(plan2.segments[0], plan2);
    for (const beat of plan2.beats) {
      d.querySelector('#l').textContent = beat.after.left;
      d.querySelector('#r').textContent = beat.after.right;
      view.revealBeat(beat);
    }
    assert.ok(d.querySelector('#rl .count-cell.count-zero'),
      'zero current cell is prominent');
    // One trail per move: the second move retired the first move's
    // endpoints/brackets even without an explicit beginMove call.
    assert.equal(view.snapshot().endpoints.length, 8,
      'second move trail holds only its own endpoints');
    assert.deepEqual(view.snapshot().endpoints[0], { left: 23, right: 7 },
      'second move trail starts at the pre-move quantities');
    view.finish();
    assert.equal(d.querySelector('.quantities').dataset.countComplete, 'true');
    view.sync(30, 0);
    assert.equal(view.snapshot().endpoints.length, 8,
      'sync to the same endpoint keeps the trail');
    view.sync(12, 12);
    assert.deepEqual(view.snapshot().endpoints, [{ left: 12, right: 12 }]);
    // A single long move still wraps: rows repeat endpoints as
    // continuity in both lanes.
    view.reset(18, 39);
    const plan3 = CP.plan({ operation: 'addition', left: 18, right: 39, amount: 39, destSide: 'left' });
    view.beginMove(plan3);
    view.setDirections(plan3, d.querySelector('#l'), d.querySelector('#r'));
    view.revealInitial(plan3.segments[0], plan3);
    for (const beat of plan3.beats) {
      d.querySelector('#l').textContent = beat.after.left;
      d.querySelector('#r').textContent = beat.after.right;
      view.revealBeat(beat);
    }
    assert.equal(view.snapshot().endpoints.length, 13,
      'one 39-move: initial + twelve beat endpoints, segments together');
    assert.ok(d.querySelectorAll('.count-continuity').length >= 2,
      'wrapped rows repeat endpoints as continuity in both lanes');
    dom.window.close();
  }

  // Whole-number sprites: two bounded files, manifest 0..200.
  {
    const manifest = require('./counting-numbers');
    assert.equal(manifest.max, 200);
    const crypto = require('node:crypto');
    for (const voice of ['boy', 'girl']) {
      const frag = manifest.files[voice];
      assert.match(frag, /^numbers-[0-9a-f]{8}$/,
        voice + ' sprite filename is content-hashed');
      const file = path.join(__dirname, 'audio', voice, frag + '.mp3');
      const digest = crypto.createHash('md5')
        .update(fs.readFileSync(file)).digest('hex').slice(0, 8);
      assert.equal(frag, 'numbers-' + digest,
        voice + ' filename hash matches sprite bytes');
      const stat = fs.statSync(file);
      assert.ok(stat.size > 100000 && stat.size < 2500000,
        voice + ' sprite is one bounded file (' + stat.size + ' bytes)');
      const entries = manifest[voice];
      assert.equal(entries.length, 201, voice + ' covers 0..200');
      let prevEnd = 0;
      for (const [offset, duration] of entries) {
        if (prevEnd) assert.ok(offset - prevEnd >= 0.07,
          'guard gap between slices ~80ms, got ' + (offset - prevEnd));
        assert.ok(duration > 0.15 && duration < 2.5,
          'word duration sane: ' + duration);
        prevEnd = offset + duration;
      }
    }
    const script = fs.readFileSync(
      path.join(__dirname, 'scripts', 'generate-counting-numbers.py'), 'utf8');
    assert.ok(script.includes('avocado_v2:qvd_02430') &&
      script.includes('avocado_v2:qvd_01406'),
      'approved Q1 voice provenance documented');
    const preload = fs.readFileSync(
      path.join(__dirname, 'quest-clip-preload.js'), 'utf8');
    for (const voice of ['boy', 'girl']) {
      assert.ok(preload.includes("'" + manifest.files[voice] + "'"),
        'early fetch uses the hashed ' + voice + ' sprite');
    }
    // Super secrecy: corridor/lanes display:none so height cannot
    // leak the cancelled-row count.
    const css = fs.readFileSync(
      path.join(__dirname, 'counting-presentation.css'), 'utf8');
    assert.match(css,
      /body\.super-hidden \.corridor-pairs,[^{]*\{ display: none; \}/,
      'super-hidden corridor takes no height');
    // Cross centring + pairing cue (2026-12-29): corridor objs are
    // slot-positioned with no margin — the .cancelled caption rule's
    // 2px top margin must not leak onto them, or the pair-cross
    // rests 2px above the pair's centre.
    assert.match(css,
      /\.corridor-pairs \.obj \{[^}]*margin: 0;/,
      'corridor objs carry no margin (caption .cancelled leak guard)');
    assert.match(css,
      /\.pair-bond\.cancelled \{ opacity: 1; width: 3px; margin-left: -1.5px; background: #526473; \}/,
      'a cancelled pair bond reads at full strength in the cross colour, finer than the #256 bar');
    assert.match(css,
      /\.pair-bond \{[^}]*margin-top: 0;/,
      'the bond carries no top margin (caption .cancelled leak guard, same as the objs)');
    assert.match(css,
      /\.corridor-pairs \.obj\.cancelled \{[^}]*box-shadow: 0 0 0 2px rgba\(82, 100, 115, \.9\);/,
      'cancelled pair objs wear the shared slate halo');
  }

  console.log('counting-presentation: phases, cadence, lanes, brackets, zero, sprites passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
