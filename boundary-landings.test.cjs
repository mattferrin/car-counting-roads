/* Hierarchical Boundary Bridging — P2 landing visuals, test-only.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node boundary-landings.test.cjs
 *
 * Each boundary landing must be perceptible in the quest itself, in
 * the same playback every mode uses (strategic here; guided and auto
 * share playMove, reduced motion shares the captions and the static
 * hold):
 *   five    — a ones move landing a pile on a multiple of 5 completes
 *             a half-ten: Addition rings exactly the moved ones in
 *             the solid half style and captions it; Subtraction
 *             captions the pile.
 *   fifty   — a tens move landing a pile's tens component on a
 *             multiple of 5 completes five tens: Addition rings the
 *             moved tens double and captions it; Subtraction captions
 *             the pile.
 *   hundred — a tens move landing the tens component on a multiple
 *             of 10 completes ten tens into a hundred (Addition:
 *             regroup-style ring, composition beat, captioned), or a
 *             move taking a pile from exactly a multiple of 100 to
 *             below it breaks that hundred into tens (Subtraction:
 *             decomposition beat, hundred-scale burst, captioned).
 * Notes are captioned, never spoken — the same channel as the
 * regroup note. At most one note fires per pile per move (the
 * scales are mutually exclusive), and a move that lands on no
 * boundary captions no note at all. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

function bootAdd(a, b, reduced) {
  const dom = new JSDOM(read('addition-quest.html'), {
    url: 'https://example.test/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: reduced !== false }); // reduced motion unless asked
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read('counting-base.css') + '\n' + read('addition-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  w.__questProfile = 'default';
  seedQuest(w, {path:'/test/', quest:'addition', range:{lower:10,upper:50},
    active:{operation:'addition', a, b, mode:null}});
  for (const f of ['profiles.js','quest-range.js','addition-engine.js','cancellation-engine.js','addition-layout.js','theme-switch.js','prediction-engine.js','addition-moves.js','quest-geometry.js','pattern-victories.js','quest-progression.js','pattern-units.js', 'pattern-state.js', 'pattern-play.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','quest-songs.js', 'quest-audio.js','road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js']) w.eval(read(f));
  return { w, d, pending, vt, close: () => w.close() };
}

function bootSub(a, b, reduced) {
  const dom = new JSDOM(read('cancellation-quest.html'), {
    url: 'https://example.test/test/cancellation-quest.html?theme=cars',
    runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: reduced !== false }); // reduced motion unless asked
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read('counting-base.css') + '\n' + read('cancellation-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  w.__questProfile = 'default';
  seedQuest(w, {path:'/test/', quest:'cancellation', range:{lower:10,upper:50},
    active:{operation:'cancellation', a, b, mode:null}});
  for (const f of ['profiles.js','quest-range.js','cancellation-engine.js','addition-engine.js','cancellation-layout.js','theme-switch.js','prediction-engine.js','strategic-moves.js','quest-geometry.js','cancellation-board.js','pattern-victories.js','quest-progression.js','pattern-units.js', 'pattern-state.js', 'pattern-play.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','quest-songs.js', 'quest-audio.js','road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','cancellation-quest.js']) w.eval(read(f));
  return { w, d, pending, vt, close: () => w.close() };
}

async function drive(t, maxMs, want) {
  activeVt = t.vt;
  const limit = maxMs || 120000; // virtual ms bound, not wall time
  for (let elapsed = 0; elapsed < limit; elapsed += 100) {
    await sleep(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    const phase = t.d.body.dataset.phase;
    if (want) { if (phase === want && !t.pending.length) return phase; }
    else if ((phase === 'ready' || phase === 'complete') && !t.pending.length) return phase;
  }
  throw Error('Quest failed to settle: ' + t.d.body.dataset.phase);
}
function choiceKs(t) { return [...t.d.querySelectorAll('button.choice-btn')].map(b => Number(b.dataset.choiceK)); }
function clickChoice(t, k) {
  const b = [...t.d.querySelectorAll('button.choice-btn')].find(x => Number(x.dataset.choiceK) === k);
  assert(b, `choice button for ${k} exists (offered: ${choiceKs(t)})`);
  b.click();
}
function captions(t) { return t.d.querySelector('#captions').textContent; }
function leftNum(t) { return t.d.querySelector('#left-num').textContent; }
function rightNum(t) { return t.d.querySelector('#right-num').textContent; }

(async () => {
  let checks = 0;

  // --- Addition, five: 41+9, move 4 lands the destination on 45 ---
  {
    const t = bootAdd(41, 9, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 4, 9], '41+9 offers {1,4,9} — legal finish across the optional five');
    clickChoice(t, 4);
    // The ring is transient (removed after the landing FLIP), so it
    // is read mid-flight, synchronously after the tap.
    const ring = d.querySelector('.dest-ring');
    assert(ring, 'a destination ring shows at t = 0');
    assert(ring.classList.contains('half-ring'), 'the five landing rings in the solid half style');
    assert(!ring.classList.contains('regroup-ring'), 'the five landing does not take the regroup style');
    await drive(t);
    assert.equal(leftNum(t), '45', 'destination lands on 45');
    assert.equal(rightNum(t), '5', 'source lands on 5');
    assert(!captions(t).includes('Half a ten — 5 ones.'), 'five landing is captioned: ' + captions(t));
    assert(!captions(t).includes('10 ones became'), 'five landing is not a regroup');
    checks++;
    t.close();
  }

  // --- Addition, fifty: 40+30, move 10 lands the destination on 50 ---
  {
    const t = bootAdd(40, 30, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10, 30], '40+30 offers {1,5,10,30} — legal finish across the optional fifty');
    clickChoice(t, 10);
    const ring = d.querySelector('.dest-ring');
    assert(ring, 'a destination ring shows at t = 0');
    assert(ring.classList.contains('fifty-ring'), 'the fifty landing rings in the double fifty style');
    assert(!ring.classList.contains('regroup-ring'), 'the fifty landing does not take the regroup style');
    await drive(t);
    assert.equal(leftNum(t), '50', 'destination lands on 50');
    assert.equal(rightNum(t), '20', 'source lands on 20');
    assert(!captions(t).includes('5 tens — half a hundred.'), 'fifty landing is captioned: ' + captions(t));
    checks++;
    t.close();
  }

  // --- Addition, hundred: 90+40, move 10 lands the destination on 100 ---
  {
    const t = bootAdd(90, 40, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10], '90+40 offers {1,5,10}');
    clickChoice(t, 10);
    const ring = d.querySelector('.dest-ring');
    assert(ring, 'a destination ring shows at t = 0');
    assert(ring.classList.contains('regroup-ring'), 'the hundred landing takes the regroup composition style');
    await drive(t);
    assert.equal(leftNum(t), '100', 'destination lands on 100');
    assert.equal(rightNum(t), '30', 'source lands on 30');
    assert(!captions(t).includes('10 tens became 1 hundred — 1 hundred.'), 'hundred landing is captioned: ' + captions(t));
    assert(d.querySelector('#left-grid .hundred-band.group-boundary'), 'the formed hundred carries the group-boundary mark');
    checks++;
    t.close();
  }

  // --- Addition, hundred with ones left over: 84+36, move 20 lands on 104 ---
  {
    const t = bootAdd(84, 36, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 6, 10, 20], '84+36 offers {1,6,10,20} (MAKETEN 6, intact ten, hundred landing 20)');
    clickChoice(t, 20);
    const ring = d.querySelector('.dest-ring');
    assert(ring && ring.classList.contains('regroup-ring'), 'landing the tens component on 10 is a hundred composition, even with ones left over');
    await drive(t);
    assert.equal(leftNum(t), '104', 'destination lands on 104');
    assert(!captions(t).includes('10 tens became 1 hundred — 1 hundred · 4 ones.'), 'hundred landing names the leftover ones: ' + captions(t));
    assert(!captions(t).includes('half a hundred'), '104 is not a fifty landing');
    checks++;
    t.close();
  }

  // --- Addition, no boundary: 47+26, move 1 captions no landing note ---
  {
    const t = bootAdd(47, 26, false), d = t.d;
    await drive(t);
    clickChoice(t, 1);
    await drive(t);
    assert.equal(leftNum(t), '48', 'destination moves to 48');
    assert(!captions(t).includes('Half a ten'), 'no five note without a five landing');
    assert(!captions(t).includes('half a hundred'), 'no fifty note without a fifty landing');
    assert(!captions(t).includes('became 1 hundred'), 'no hundred note without a hundred landing');
    assert(!captions(t).includes('10 ones became'), 'no regroup note without a regroup');
    checks++;
    t.close();
  }

  // --- Addition, regroup unchanged: 36+7, the second 2 names the regroup ---
  {
    const t = bootAdd(36, 7, false), d = t.d;
    await drive(t);
    clickChoice(t, 2);
    await drive(t);
    assert.equal(leftNum(t), '38', 'first 2 lands on 38');
    assert(!captions(t).includes('10 ones became'), '38 is not a regroup');
    clickChoice(t, 2);
    await drive(t);
    assert.equal(leftNum(t), '40', 'second 2 lands on 40');
    assert(!captions(t).includes('10 ones became 1 ten — 40 is 4 tens, 0 ones.'), 'regroup landing is still captioned: ' + captions(t));
    assert(d.querySelector('#left-grid .rowband.ten.group-boundary'), 'the formed ten carries the group-boundary mark');
    checks++;
    t.close();
  }

  // --- Addition, reduced motion: 90+40, move 10 reaches the same state ---
  {
    const t = bootAdd(90, 40), d = t.d; // reduced motion (default)
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '100', 'reduced motion lands the destination on 100');
    assert.equal(rightNum(t), '30', 'reduced motion lands the source on 30');
    assert(!captions(t).includes('10 tens became 1 hundred — 1 hundred.'), 'reduced motion captions the hundred landing too');
    assert(!d.querySelector('.dest-ring'), 'reduced motion creates no destination ring');
    checks++;
    t.close();
  }

  // --- Subtraction, five: 47-42, move 2 lands the left pile on 45 ---
  {
    const t = bootSub(47, 42, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 2, 10, 40], '47-42 offers {1,2,10,40} (intact ten plus the hundred-boundary 40)');
    clickChoice(t, 2);
    await drive(t);
    assert.equal(leftNum(t), '45', 'left pile lands on 45');
    assert.equal(rightNum(t), '40', 'right pile lands on 40');
    assert(!captions(t).includes('Left: 4 tens · 5 ones — half a ten.'), 'five landing is captioned per pile: ' + captions(t));
    checks++;
    t.close();
  }

  // --- Subtraction, fifty: 60-20, move 10 lands the left pile on 50 ---
  {
    const t = bootSub(60, 20, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10, 20], '60-20 offers {1,5,10,20} — legal finish among the choices');
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '50', 'left pile lands on 50');
    assert.equal(rightNum(t), '10', 'right pile lands on 10');
    assert(!captions(t).includes('Left: 5 tens — half a hundred.'), 'fifty landing is captioned per pile: ' + captions(t));
    checks++;
    t.close();
  }

  // --- Subtraction, hundred break: 100-40, move 10 takes the left pile 100 -> 90 ---
  {
    const t = bootSub(100, 40, false), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10, 40], '100-40 offers {1,5,10,40} — legal finish, no half move');
    clickChoice(t, 10);
    // §8 decomposition beat: the hundred-band opens before anything
    // departs — synchronously after the tap, the ring is not there yet.
    assert(d.querySelector('#left-grid .hundred-band.group-boundary--opening'),
      'hundred-break beat opens the hundred-band before the lift');
    assert(!d.querySelector('.dest-ring'), 'destination ring waits for the decomposition beat');
    await drive(t);
    assert.equal(leftNum(t), '90', 'left pile breaks from 100 to 90');
    assert.equal(rightNum(t), '30', 'right pile lands on 30');
    assert(!captions(t).includes('Left: 1 hundred became 10 tens.'), 'hundred break is captioned per pile: ' + captions(t));
    checks++;
    t.close();
  }

  // --- Subtraction, hundred break by ones: 100-45, move 5 takes 100 -> 95 ---
  {
    const t = bootSub(100, 45, false), d = t.d;
    await drive(t);
    clickChoice(t, 5);
    await drive(t);
    assert.equal(leftNum(t), '95', 'left pile breaks from 100 to 95');
    assert(!captions(t).includes('Left: 1 hundred became 10 tens.'), 'ones-move hundred break is captioned: ' + captions(t));
    assert(!captions(t).includes('Left: 9 tens · 5 ones — half a ten.'), 'the same move also lands on a five: ' + captions(t));
    checks++;
    t.close();
  }

  // --- Subtraction, no boundary: 47-42, move 1 captions no landing note ---
  {
    const t = bootSub(47, 42, false), d = t.d;
    await drive(t);
    clickChoice(t, 1);
    await drive(t);
    assert.equal(leftNum(t), '46', 'left pile moves to 46');
    assert.equal(rightNum(t), '41', 'right pile moves to 41');
    assert(!captions(t).includes('half a ten'), 'no five note without a five landing');
    assert(!captions(t).includes('half a hundred'), 'no fifty note without a fifty landing');
    assert(!captions(t).includes('became 10 tens'), 'no hundred-break note without a break');
    checks++;
    t.close();
  }

  // --- Subtraction, reduced motion: 100-40, move 10 reaches the same state ---
  {
    const t = bootSub(100, 40), d = t.d; // reduced motion (default)
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '90', 'reduced motion breaks the hundred to 90');
    assert.equal(rightNum(t), '30', 'reduced motion lands the right pile on 30');
    assert(!captions(t).includes('Left: 1 hundred became 10 tens.'), 'reduced motion captions the hundred break too');
    checks++;
    t.close();
  }

  console.log(`${checks} boundary-landing scenarios passed.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
