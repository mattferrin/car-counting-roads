/* Synchronized counting presentation — scheduler + label view.
 * Run: NODE_PATH=~/workspace/cancellation-quest/node_modules node counting-presentation.test.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const CP = require('./counting-plan');
const CPres = require('./counting-presentation');

(async () => {
  // Voice mode: exact speech order, beats interleaved, no overlap.
  {
    const plan = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 3, destSide: 'left' });
    const events = [];
    let speaking = false;
    const ok = await CPres.run({
      plan, mode: 'voice', speechEvents: CP.speech(plan),
      onInitial: seg => events.push('initial:' + seg.denomination),
      onBeat: beat => events.push('beat:' + beat.index),
      speak: async (side, count) => {
        assert.equal(speaking, false, 'words never overlap');
        speaking = true;
        events.push(side + ':' + count);
        await new Promise(r => setTimeout(r, 1));
        speaking = false;
      },
    });
    assert.equal(ok, true);
    assert.deepEqual(events, [
      'initial:1', 'left:5', 'right:3',
      'beat:0', 'left:6', 'right:2',
      'beat:1', 'left:7', 'right:1',
      'beat:2', 'left:8', 'right:0',
    ]);
  }

  // Muted/auto never speak; auto is compressed.
  for (const mode of ['muted', 'auto']) {
    const plan = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 15 });
    let beats = 0, initials = 0;
    const started = Date.now();
    const ok = await CPres.run({
      plan, mode, speechEvents: CP.speech(plan),
      onInitial: () => initials++,
      onBeat: () => beats++,
      speak: async () => { throw new Error(mode + ' must not speak'); },
    });
    assert.equal(ok, true);
    assert.equal(beats, plan.beats.length);
    assert.equal(initials, plan.segments.length, 'each denomination segment establishes');
    if (mode === 'auto') assert(Date.now() - started < 2000, 'auto beats are compressed');
  }

  // Cancellation: stale lifecycle stops before the next beat/word.
  {
    const plan = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 3, destSide: 'left' });
    let cancelled = false, beats = 0, words = 0;
    const ok = await CPres.run({
      plan, mode: 'voice', speechEvents: CP.speech(plan),
      isCancelled: () => cancelled,
      onBeat: () => { beats++; cancelled = true; },
      speak: async () => { words++; },
    });
    assert.equal(ok, false, 'cancelled run reports false');
    assert.equal(beats, 1, 'no beat after cancellation');
    assert.equal(words, 2, 'only the initial pair was spoken');
  }

  // Label view: side-coloured pairs, denomination tag, zero chip,
  // retention, direction markers, removal.
  {
    const dom = new JSDOM('<!doctype html><body><div class="quantities"></div>' +
      '<div id="l" class="bignum"></div><div id="r" class="bignum"></div></body>');
    const d = dom.window.document;
    const board = d.querySelector('.quantities');
    Object.defineProperty(board, 'clientWidth', { value: 360 });
    const view = CPres.createView({ board });
    const plan = CP.plan({ operation: 'subtraction', left: 8, right: 4, amount: 4 });
    view.setDirections(plan, d.querySelector('#l'), d.querySelector('#r'));
    assert.equal(d.querySelector('#l').dataset.countDirection, 'down');
    assert.equal(d.querySelector('#r').dataset.countDirection, 'down');
    view.revealInitial(plan.segments[0], null);
    for (const beat of plan.beats) view.revealBeat(beat, null);
    const chips = [...d.querySelectorAll('.counting-chip')];
    assert.equal(chips.length, 10, 'initial pair + four beat pairs retained');
    assert.deepEqual(chips.map(c => c.dataset.count),
      ['8', '4', '7', '3', '6', '2', '5', '1', '4', '0']);
    assert.equal(chips[0].querySelector('.counting-chip-tag').textContent, 'ones');
    assert(chips[0].classList.contains('count-left'));
    assert(chips[1].classList.contains('count-right'));
    assert(chips[9].classList.contains('count-zero'), 'zero gets the celebration chip');
    assert(chips[8].classList.contains('count-current') &&
      chips[9].classList.contains('count-current'), 'current pair emphasized');
    view.finish();
    assert.equal(view.layer.dataset.complete, 'true');
    assert.equal(d.querySelectorAll('.count-current').length, 0);
    assert.equal(d.querySelectorAll('.counting-chip').length, 10, 'retained after finish');
    view.clearDirections(d.querySelector('#l'), d.querySelector('#r'));
    assert.equal(d.querySelector('#l').dataset.countDirection, undefined);
    view.remove();
    assert.equal(d.querySelector('.counting-labels'), null);
    dom.window.close();
  }

  // Derived clips: both voices, zero..ten, small and present; the
  // extraction script documents every cut and originals remain.
  for (const voice of ['boy', 'girl']) {
    for (let n = 0; n <= 10; n++) {
      const file = path.join(__dirname, 'audio', voice, 'count-' + n + '.mp3');
      const stat = fs.statSync(file);
      assert(stat.size > 1000 && stat.size < 12000,
        voice + ' count-' + n + ' is a short standalone word (' + stat.size + ' bytes)');
    }
    assert(fs.existsSync(path.join(__dirname, 'audio', voice, 'tens-5.mp3')),
      voice + ' originals preserved');
  }
  const script = fs.readFileSync(
    path.join(__dirname, 'scripts', 'extract-counting-clips.py'), 'utf8');
  assert(script.includes('CUTS'), 'extraction parameters documented in script');

  console.log('counting-presentation: scheduler, labels, zero, cancellation and clips passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
