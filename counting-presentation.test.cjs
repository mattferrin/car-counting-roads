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

(async () => {
  assert.deepEqual(
    [CPres.TIMING.voice.initialMs, CPres.TIMING.voice.pairingMs,
     CPres.TIMING.voice.beatFloorMs, CPres.TIMING.voice.settleMs],
    [900, 1400, 850, 1200]);
  assert.ok(CPres.TIMING.voice.shortGapMs >= 100 &&
    CPres.TIMING.voice.shortGapMs <= 150);
  assert.ok(CPres.TIMING.voice.longGapMs >= 500 &&
    CPres.TIMING.voice.longGapMs <= 700);
  assert.deepEqual(CPres.TIMING.muted, CPres.TIMING.voice,
    'muted retains the cadence');
  assert.ok(CPres.TIMING.auto.beatFloorMs <= 120,
    'independent auto verification stays fast and silent');

  // Selection -> pairing -> beats -> settle, whole numbers, short
  // gap inside a pair, long gap between pairs, post-clip measured.
  {
    const plan = CP.plan({ operation: 'addition', left: 18, right: 12, amount: 2, destSide: 'left' });
    const events = [];
    let speaking = false;
    let lastEnd = 0;
    const gaps = [];
    const ok = await CPres.run({
      plan, mode: 'voice', speechEvents: CP.speech(plan),
      onInitial: seg => events.push('initial:' + seg.denomination),
      onPairing: () => events.push('pairing'),
      onBeat: beat => events.push('beat:' + beat.index),
      onSettle: () => events.push('settle'),
      speak: async (side, value) => {
        assert.equal(speaking, false, 'clips never overlap');
        if (lastEnd) gaps.push(Date.now() - lastEnd);
        speaking = true;
        events.push(side + ':' + value);
        await new Promise(r => setTimeout(r, 5));
        speaking = false;
        lastEnd = Date.now();
      },
    });
    assert.equal(ok, true);
    assert.deepEqual(events, [
      'initial:1', 'left:18', 'right:12', 'pairing',
      'beat:0', 'left:19', 'right:11',
      'beat:1', 'left:20', 'right:10', 'settle',
    ]);
    assert.ok(gaps[0] >= 110 && gaps[0] < 300,
      'short intra-pair gap ~125ms, got ' + gaps[0]);
    assert.ok(gaps[2] >= 110 && gaps[2] < 300,
      'short gap inside the beat pair, got ' + gaps[2]);
    assert.ok(gaps[3] >= 500 && gaps[3] < 900,
      'long inter-pair gap ~600ms, got ' + gaps[3]);
    assert.ok(gaps[4] >= 110 && gaps[4] < 300,
      'short gap repeats inside the next pair, got ' + gaps[4]);
  }

  for (const mode of ['muted', 'auto']) {
    const plan = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 5 });
    let beats = 0, initials = 0, pairings = 0, settles = 0;
    const saved = { ...CPres.TIMING[mode] };
    if (mode === 'muted') {
      for (const k of Object.keys(CPres.TIMING.muted)) CPres.TIMING.muted[k] = 0;
    }
    const started = Date.now();
    const ok = await CPres.run({
      plan, mode, speechEvents: CP.speech(plan),
      onInitial: () => initials++,
      onPairing: () => pairings++,
      onBeat: () => beats++,
      onSettle: () => settles++,
      speak: async () => { throw new Error(mode + ' must not speak'); },
    });
    Object.assign(CPres.TIMING[mode], saved);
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
      initialMs: 400, pairingMs: 0, beatFloorMs: 400, settleMs: 0,
      shortGapMs: 10, longGapMs: 50,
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
      assert.ok(Math.max(...gaps) < 650,
        'no silent segment floor stacked on the long gap: ' + gaps);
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
    assert.ok(d.querySelector('#ll .count-arrow-up'));
    assert.ok(d.querySelector('#rl .count-arrow-down'));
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
    assert.ok(d.querySelectorAll('.count-continuity').length >= 2,
      'wrapped rows repeat endpoints as continuity in both lanes');
    view.finish();
    assert.equal(d.querySelector('.quantities').dataset.countComplete, 'true');
    view.sync(30, 0);
    assert.equal(view.snapshot().endpoints.length, 13,
      'sync to the same endpoint keeps the trail');
    view.sync(12, 12);
    assert.deepEqual(view.snapshot().endpoints, [{ left: 12, right: 12 }]);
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
      assert.ok(stat.size > 100000 && stat.size < 1500000,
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
    assert.ok(script.includes('en_US-ryan-high') &&
      script.includes('en_US-lessac-high'), 'voice provenance documented');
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
  }

  console.log('counting-presentation: phases, cadence, lanes, brackets, zero, sprites passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
