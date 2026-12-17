/* NODE_PATH=/tmp/cq-test-deps/node_modules node test/cancellation-highlight.test.cjs
 * Per-word counting highlights: each count word glows its side's
 * denomination digit and the beat's actual objects. No answer
 * narration follows the final zero. Mermaid objects are the shared mermaid SVG symbols
 * (viewBox 460x266), not emoji: the theme buttons show the same Classic E
 * icons (the shared mermaid asset on Aliya's, car symbol on Ayan's), not emoji.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const { seedQuest } = require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

function boot(a, b, theme, reduced) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'cancellation-quest.html'), 'utf8'),
    { url: `https://example.org/test/cancellation-quest.html?theme=${theme || 'cars'}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: !!reduced });
  w.HTMLElement.prototype.animate = function () {
    const rec = { el: this };
    rec.finished = new Promise(function (res) { rec.resolve = res; });
    anims.push(rec);
    return rec;
  };
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (f, ms) => ms === 8000 ? (watchdogs.push(f), 0) : timer(f, ms);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; }, speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // guided harness: omit strategic + optional annotation/treasure layers
  }
  for (const mode of Object.values(w.CountingPresentation.TIMING)) { for (const k of Object.keys(mode)) mode[k] = 0; }
  return { w, pending, watchdogs, anims, close: () => dom.window.close() };
}
function resolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) { t.anims[i].resolve(); t.anims.splice(i, 1); }
  }
}
async function settle(t) {
  for (let i = 0; i < 200 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    resolveAnims(t);
    await new Promise(r => setTimeout(r, 10));
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
// Advance a move until its narration starts speaking: resolve the
// flight, the paired hold and the settle in turn (each is a recorded
// animation the test resolves), then the first spoken fragment is
// pending. Returns it.
async function advanceUntilSpeech(t) {
  for (let i = 0; i < 30; i++) {
    await flush();
    if (t.pending[0]) return t.pending[0];
    resolveAnims(t);
  }
  return t.pending[0];
}
// Fire the next spoken fragment and return its words.
function fireNext(t) {
  const u = t.pending.shift();
  assert(u, 'expected a spoken fragment to be playing');
  if (u.onend) u.onend();
  return u.text;
}
const speakingObjs = (t, side) => t.w.document.querySelectorAll('#' + side + '-grid .obj.speaking').length;

// Play one full move (tap through to ready/complete), without asserting
// the fragments in between.
async function playMove(t) {
  t.w.document.querySelector('.choice-btn').click();
  for (let i = 0; i < 200 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    resolveAnims(t);
    await new Promise(r => setTimeout(r, 10));
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}

(async () => {
  let checks = 0;
  // 1. Ten-move on 78-35 counts whole quantities by tens:
  //    seventy-eight, thirty-five -> sixty-eight, twenty-five.
  //    Each word glows its side's whole quantity and the beat's ten.
  let t = boot(78, 35);
  await settle(t);
  let d = t.w.document;
  d.querySelector('.choice-btn').click();
  await advanceUntilSpeech(t);
  assert.equal(t.pending[0] && t.pending[0].text, 'seventy-eight');
  assert(d.querySelector('#left-num.speaking'), 'left whole quantity glows');
  assert.equal(d.querySelectorAll('.obj.speaking').length, 10, 'the beat ten glows');
  assert.equal(fireNext(t), 'seventy-eight'); await flush();
  await advanceUntilSpeech(t);
  assert.equal(t.pending[0] && t.pending[0].text, 'thirty-five');
  assert(d.querySelector('#right-num.speaking'), 'right whole quantity glows');
  assert.equal(fireNext(t), 'thirty-five'); await flush();
  await advanceUntilSpeech(t);
  assert.equal(t.pending[0] && t.pending[0].text, 'sixty-eight');
  assert.equal(fireNext(t), 'sixty-eight'); await flush();
  await advanceUntilSpeech(t);
  assert.equal(t.pending[0] && t.pending[0].text, 'twenty-five');
  assert.equal(fireNext(t), 'twenty-five');
  await settle(t);
  assert.equal(d.querySelector('#left-num').textContent, '68');
  assert.equal(d.querySelector('#right-num').textContent, '25');
  assert.equal(d.querySelectorAll('.counting-chip').length, 0, 'no object chips');
  assert(d.querySelector('#right-lane .count-zero') === null, 'no zero yet');
  checks++;
  t.close();

  // 2. Final move counts to zero and stops: no answer narration.
  t = boot(9, 5);
  await settle(t);
  d = t.w.document;
  for (let i = 0; i < 4; i++) await playMove(t);
  d.querySelector('.choice-btn').click(); // fifth one-move solves it
  const heard = [];
  for (let i = 0; i < 200 && d.body.dataset.phase !== 'complete'; i++) {
    await flush();
    const u = t.pending.shift();
    if (u) { heard.push(u.text); if (u.onend) u.onend(); }
    resolveAnims(t);
    await new Promise(r => setTimeout(r, 10));
  }
  await settle(t);
  assert.deepEqual(heard, ['four', 'zero'],
    'continuing sequence counts straight to zero, no answer speech');
  assert.equal(d.querySelector('#eq-q').textContent, '4');
  assert.equal(d.body.dataset.phase, 'complete');
  assert(d.querySelector('#right-lane .count-cell.count-zero'), 'zero prominent in the trail at completion');
  checks++;
  t.close();

  // 2b. Place-digit roll (pure function): a ten-move steps the tens
  // digit once with ones frozen; a hundred-move steps hundreds once;
  // a tens boundary holds for the decomposition beat, then both
  // digits change together; both sides roll together, same unit,
  // same beat.
  t = boot(78, 35);
  await settle(t);
  const hook = t.w.CancellationQuestAnimation;
  assert(hook, 'animation test hook is exposed');
  const roll = (from, to, p) => {
    const r = hook.rollDigits(from, to, p);
    return [r.hundreds, r.tens, r.ones]; // plain Node array, not a jsdom-realm object
  };
  assert.deepEqual(roll(78, 68, 0.25), [0, 7, 8], 'ten-move: tens not yet stepped');
  assert.deepEqual(roll(78, 68, 0.5), [0, 6, 8], 'ten-move: tens steps once, ones frozen');
  assert.deepEqual(roll(78, 68, 0.9), [0, 6, 8]);
  assert.deepEqual(roll(100, 0, 0.25), [1, 0, 0], 'hundred-move: hundreds not yet stepped');
  assert.deepEqual(roll(100, 0, 0.5), [0, 0, 0], 'hundred-move: hundreds steps once');
  assert.deepEqual(roll(70, 69, 0.5), [0, 7, 0], '70->69: roll stops for the decomposition beat');
  assert.deepEqual(roll(70, 69, 0.99), [0, 7, 0]);
  assert.deepEqual(roll(70, 69, 1), [0, 6, 9], '70->69: tens and ones change together at the snap');
  assert.equal(hook.isBoundaryMove(70, 69, 1), true, '70->69 is a boundary move');
  assert.equal(hook.isBoundaryMove(78, 68, 10), false, 'a pure ten-move is not a boundary');
  assert.deepEqual(roll(100, 99, 0.5), [1, 0, 0], '100->99: boundary holds at 100');
  assert.deepEqual(roll(100, 99, 1), [0, 9, 9]);
  // §8: an intact group steps once at its own scale in reverse — a
  // fifty leaving is one 50-step (not five tens), a hundred leaving
  // is one 100-step. Smaller/mixed moves keep the place roll.
  assert.deepEqual(roll(150, 100, 0.25), [1, 5, 0], 'fifty-cancel: still 150 before the step');
  assert.deepEqual(roll(150, 100, 0.5), [1, 0, 0], 'fifty-cancel: one 50-step, not five tens');
  assert.deepEqual(roll(200, 100, 0.5), [1, 0, 0], 'hundred-cancel from 200: first 100-step at 0.5');
  assert.deepEqual(roll(52, 47, 0.2), [0, 5, 1], 'ones roll down before the wrap');
  assert.deepEqual(roll(52, 47, 0.5), [0, 4, 9], 'ones wrap through 0, tens ticks at the wrap');
  assert.deepEqual(roll(52, 47, 0.9), [0, 4, 7]);
  assert.deepEqual(roll(84, 57, 0.15), [0, 7, 4], 'multi-unit: tens step first');
  assert.deepEqual(roll(84, 57, 0.5), [0, 6, 1], 'multi-unit: then ones step');
  assert.deepEqual(roll(78, 68, 0.5), [0, 6, 8], 'both sides: left steps at 0.5');
  assert.deepEqual(roll(35, 25, 0.5), [0, 2, 5], 'both sides: right steps at the same progress');
  assert.deepEqual(roll(78, 68, 0.25), [0, 7, 8], 'both sides: neither steps at 0.25');
  assert.deepEqual(roll(35, 25, 0.25), [0, 3, 5]);
  checks++;
  t.close();

  // 2c. The boundary roll holds at `from` through the flight's last
  //     tick: on a boundary move (70 -> 69) the rAF loop must NOT
  //     write the final digits when the flight ends — they change
  //     together only at the snap after the decomposition beat
  //     (settle FLIP). Drive startRoll with synthetic timestamps.
  t = boot(70, 1);
  await settle(t);
  d = t.w.document;
  const hookB = t.w.CancellationQuestAnimation;
  assert(hookB.startRoll, 'startRoll exposed for tests');
  const cbs = [];
  t.w.requestAnimationFrame = fn => { cbs.push(fn); return cbs.length; };
  t.w.cancelAnimationFrame = () => {};
  const nums = () => [d.querySelector('#left-num').textContent, d.querySelector('#right-num').textContent];
  const step = ts => { const fn = cbs.shift(); assert(fn, 'roll schedules a frame'); fn(ts); };
  hookB.startRoll(70, 69, 1, 0, 260, 620, true);
  step(1000); // first tick sets t0: progress 0
  assert.deepEqual(nums(), ['70', '1'], 'boundary roll starts at from');
  step(1000 + 260 + 310); // progress 0.5, mid-flight: the LEFT side holds
  // (70 -> 69 is the boundary); the right side's plain 1 -> 0 ones
  // step rolls as usual, so only the left value discriminates here.
  assert.deepEqual(nums(), ['70', '0'], 'boundary roll holds the left side at from mid-flight');
  step(1000 + 260 + 620); // progress 1: flight end — must NOT write 69
  assert.deepEqual(nums(), ['70', '0'], 'boundary roll still holds the left side at from at flight end');
  assert.equal(cbs.length, 0, 'boundary roll loop stops at flight end without writing final');
  // Non-boundary control: the same last tick DOES land the final digits.
  hookB.startRoll(78, 68, 35, 25, 260, 620, false);
  step(2000);
  assert.deepEqual(nums(), ['78', '35'], 'ordinary roll starts at from');
  step(2000 + 260 + 620);
  assert.deepEqual(nums(), ['68', '25'], 'ordinary roll lands the final digits at flight end');
  checks++;
  t.close();

  // 3. Mermaids use the shared Classic E symbols, cars are still SVG cars; the
  //    theme buttons show the new mermaid icons, not emoji.
  t = boot(84, 27, 'mermaids');
  await settle(t);
  d = t.w.document;
  const aliyaBtn = d.querySelector('.theme-pill[data-theme="mermaids"]');
  const aliyaImage = aliyaBtn.querySelector('img');
  assert(aliyaImage && aliyaImage.getAttribute('src') === 'art/classic-e-mermaid.png?v=1', 'Aliya theme button shows Classic E, the production mermaid');
  assert(!/🧜/.test(aliyaBtn.textContent), 'no mermaid emoji on the theme button');
  const ayanBtn = d.querySelector('.theme-pill[data-theme="cars"]');
  const ayanUse = ayanBtn.querySelector('svg use');
  assert(ayanUse && ayanUse.getAttribute('href') === '#car-gold', 'Ayan theme button shows the gold camper van (single-vehicle default)');
  assert(!/🚗/.test(ayanBtn.textContent), 'no car emoji on the theme button');
  const mermaids = [...d.querySelectorAll('#left-grid .obj, #right-grid .obj')];
  assert(mermaids.length > 0);
  assert(mermaids.every(n => !n.classList.contains('emoji') && n.textContent === ''), 'no emoji mermaid objects');
  assert(mermaids.every(n => {
    const svg = n.querySelector('svg');
    const use = svg && svg.querySelector('use');
    return svg && svg.getAttribute('viewBox') === '0 0 460 266' &&
      use && (use.getAttribute('href') === '#mermaid-teal' || use.getAttribute('href') === '#mermaid-pink');
  }), 'every mermaid is the shared Classic E symbol (460x266, teal/pink)');
  t.close();
  t = boot(84, 27);
  await settle(t);
  d = t.w.document;
  const cars = [...d.querySelectorAll('#left-grid .obj, #right-grid .obj')];
  assert(cars.length > 0);
  assert(cars.every(n => n.querySelector('svg') && n.textContent === ''), 'cars are still SVG cars');
  t.close();

  console.log(`Highlight: ${checks} fragment cases + mermaid asset checks passed; spoken places glow their objects, answer glows whole then tens then ones.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
