/* Strategic Arithmetic (Phase 2) — DOM integration tests for
 * Subtraction Quest only, test-only.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node strategic-quest.test.cjs
 * Covers: strategic gating (every parent range strategic, the legacy
 * Easy range 2-20 and formerly excluded close numbers included;
 * independent answers off changes nothing; the guided-only profile
 * stays guided); choice play on 32-27 (offers
 * {1,2,10,20} under flexible hierarchical movement, then {1,5,10,20} at 30-25,
 * full path 2→20→5 solves with history
 * [32-27, 30-25, 10-5, 5-0] and every line back-filled =5 bottom-up);
 * the 1-first path (1→20→1→5 also solves); API pins (legal FINISH
 * among choices, always-1, 91-89 TOP path [1,8,80]);
 * history fidelity (length = 1 + moves, exact states visited, auto
 * moves append, a different branch gives a different history);
 * choice row (1-4 buttons, one centered row, no landmark names or
 * pictures, no non-options anywhere; guided gets exactly one button
 * showing the next engine move); history placement (inside the
 * equation card, toggle reserved from problem start, first tap works
 * during the celebrate window and after complete);
 * prediction in strategic mode (early guess celebrates + auto-completes
 * via TOP with history intact, wrong guess locks ? until one move,
 * value-remaining tiers); Super Mystery (numbers/badges/history hidden
 * in place while hidden, peek restores, super solve auto-demos the TOP
 * path); formerly excluded close-number playthroughs (38-36, 29-27,
 * 91-89, 25-23 — choices appear, recompute after every move, and
 * stay actionable to completion); groupRows unit cases.
 * Offer range is 1–4 (cap 4, no 3-cap, per Matt's correction). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const SM = require('./strategic-moves.js'); // V5 offer-rule pins, API-level
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const tick = () => new Promise(setImmediate);
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

function boot(theme, a, b, legacyRange, reduced, opts) {
  opts = opts || {};
  const envPath = opts.path || '/test/';
  const dom = new JSDOM(read('cancellation-quest.html'), {
    url: `https://example.test${envPath}cancellation-quest.html?theme=${theme}`,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(d, 'hidden', { value: false });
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
  const ranges = { easy: { lower: 2, upper: 20 }, medium: { lower: 10, upper: 50 }, big: { lower: 20, upper: 100 } };
  // First paint resolves the profile from the serving path before any
  // game script runs (inline scripts do not run under outside-only).
  w.__questProfile = envPath.includes('/aliya/') ? 'aliya' : envPath.includes('/ayan/') ? 'ayan' : 'default';
  // World choice is parent-only now: seed it in the parent config,
  // not just the entry URL.
  seedQuest(w, { path: envPath, quest: 'cancellation', theme: theme, range: ranges[legacyRange] || ranges.medium,
    independentAnswers: opts.independentAnswers !== false, active: { operation: 'cancellation', a, b, mode: null } });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename)) w.eval(read(filename)); // optional annotation/treasure layers omitted, as before
  }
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
function eq(t) { return t.d.querySelector('#eq-q'); }
function sheet(t) { return t.d.querySelector('#keypad-sheet'); }
function display(t) { return t.d.querySelector('#keypad-display'); }
function key(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function type(t, str) { for (const ch of str) key(t, ch).click(); }
function guess(t, str) {
  if (sheet(t).hidden) eq(t).click();
  type(t, str); key(t, 'ok').click();
}
function starCount(t) { return t.d.querySelectorAll('.stars span').length; }
function vis(t, sel) {
  const n = t.d.querySelector(sel);
  return n ? t.w.getComputedStyle(n).visibility : 'missing';
}
function disp(t, sel) {
  const n = t.d.querySelector(sel);
  return n ? t.w.getComputedStyle(n).display : 'missing';
}
function historyLines(t) { return [...t.d.querySelectorAll('#history-list .history-line')]; }
function historyEqs(t) {
  return historyLines(t).map(li => li.querySelector('.history-eq').textContent.replace(/\s+/g, ' ').trim());
}
function historyTags(t) {
  return historyLines(t).map(li => li.querySelector('.history-tag').textContent);
}
function historyStates(t) {
  return historyLines(t).map(li => {
    const nums = [...li.querySelectorAll('.history-eq .h-num')].map(n => Number(n.textContent));
    return { left: nums[0], right: nums[1] };
  });
}
function choiceButtons(t) { return [...t.d.querySelectorAll('button.choice-btn')]; }
function choiceKs(t) { return choiceButtons(t).map(b => Number(b.dataset.choiceK)); }
function noLandmarks(t) {
  // No landmark identity anywhere on the quest page: no landmark
  // elements or strips, no landmark pictures, no landmark names.
  const d = t.d;
  assert.equal(d.querySelectorAll('.landmark, .landmark-strip, .scenery').length, 0, 'no landmark elements or strips');
  assert.equal(d.querySelectorAll('img[src*="art/landmarks"]').length, 0, 'no landmark pictures');
  assert.equal(d.querySelectorAll('.choice-btn .name, .choice-btn .art').length, 0, 'choice buttons carry no names or art');
}
function clickChoice(t, k) {
  const b = choiceButtons(t).find(x => Number(x.dataset.choiceK) === k);
  assert(b, `choice button for ${k} exists (offered: ${choiceKs(t)})`);
  b.click();
}
function groupRows(t, k) {
  // Copy out of the jsdom realm: deepStrictEqual rejects cross-realm arrays.
  const g = t.w.CancellationQuestStrategic.groupRows(k);
  return { rows: [...g.rows], tens: g.tens, onesRow: g.onesRow };
}

(async () => {
  let checks = 0;

  // --- groupRows: pure grouping rule, pinned directly ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(groupRows(t, 5).rows, [3, 2], 'groupRows(5) = [3,2]');
    assert.deepEqual(groupRows(t, 10).rows, [5, 5], 'groupRows(10) = [5,5]');
    assert.deepEqual(groupRows(t, 7).rows, [4, 3], 'groupRows(7) = [4,3]');
    assert.deepEqual(groupRows(t, 20).rows, [7, 7, 6], 'groupRows(20) = [7,7,6]');
    assert.deepEqual(groupRows(t, 30).rows, [10, 10, 10], 'groupRows(30) = [10,10,10]');
    assert.deepEqual(groupRows(t, 13).rows, [7, 6], 'groupRows(13) = [7,6]');
    assert.deepEqual(groupRows(t, 15).rows, [8, 7], 'groupRows(15) = [8,7]');
    assert.deepEqual(groupRows(t, 40), { rows: [2, 2], tens: true, onesRow: 0 }, 'groupRows(40) = 2+2 ten-blocks');
    assert.deepEqual(groupRows(t, 90), { rows: [3, 3, 3], tens: true, onesRow: 0 }, 'groupRows(90) = 3+3+3 ten-blocks');
    assert.deepEqual(groupRows(t, 50), { rows: [2, 2, 1], tens: true, onesRow: 0 }, 'groupRows(50) = 2+2+1 ten-blocks');
    assert.equal(groupRows(t, 5).tens, false, 'small k is per-unit icons');
    assert.equal(groupRows(t, 90).tens, true, 'k>30 is ten-blocks');
    checks++;
    t.close();
  }

  // --- Flexible hierarchical offer-rule pins, API-level ---
  {
    const ks = s => SM.selectMoves(s, { maxChoices: 4 }).offered.map(o => o.k);
    // A legal FINISH sits among the other choices; finishOnly means
    // "FINISH is offered at this state", not "FINISH is the only
    // offer". A finish that would skip a mandatory ten is blocked:
    // 14-7 does NOT finish (FINISH 7 would skip 10), but L10 4 is
    // legal — crossing the right five is optional — and TOP plays 4.
    assert.deepEqual(ks({ left: 14, right: 7 }), [1, 2, 4], 'doubles 14-7 does not finish — offers [1,2,4]');
    assert.equal(SM.selectMoves({ left: 14, right: 7 }, { maxChoices: 4 }).finishOnly, false, 'FINISH is not offered at 14-7');
    assert.equal(SM.topMove({ left: 14, right: 7 }, { maxChoices: 4 }).k, 4, 'TOP plays L10 4 at 14-7, not FINISH');
    assert.deepEqual(ks({ left: 20, right: 10 }), [1, 5, 10], 'doubles 20-10 offers the legal FINISH among choices');
    assert.deepEqual(ks({ left: 10, right: 5 }), [1, 5], 'remainder 5 offers FINISH plus 1');
    // R = 1: FINISH and 1 coincide, so the single move {1} is the whole set.
    assert.deepEqual(ks({ left: 6, right: 1 }), [1], 'R=1 offers only {1}');
    assert.equal(SM.selectMoves({ left: 6, right: 1 }, { maxChoices: 4 }).finishOnly, true, 'FINISH applies at R=1');
    // 1 is present in every non-terminal offer set (L 10..100 sweep).
    for (let L = 10; L <= 100; L++) for (let R = 1; R <= L; R++) {
      assert(ks({ left: L, right: R }).includes(1), `1 is offered at ${L}-${R}`);
    }
    // 91-89 (close-number, strategic in the UI): R10 9 would skip the
    // ten at 90, but crossing fifty is optional, so the intact ten,
    // the optional fifty landmark 30, and the hundred-boundary 80
    // are all offered; the TOP path is [1,8,80] in 3 moves.
    assert.deepEqual(ks({ left: 91, right: 89 }), [1, 10, 30, 80], '91-89 offers {1,10,30,80}');
    assert.equal(SM.optimalCompletionLength({ left: 91, right: 89 }, { maxChoices: 4 }), 3, '91-89 optimal completion is 3 moves');
    let st = { left: 91, right: 89 };
    const path = [];
    while (st.right > 0) { const t = SM.topMove(st, { maxChoices: 4 }); path.push(t.k); st = t.next; }
    assert.deepEqual(path, [1, 8, 80], '91-89 TOP path is 1→8→80');
    checks++;
  }

  // --- Gating: every parent range strategic, close numbers included ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 2, 10, 20], '32-27 in the legacy Medium range 10-50 offers {1,2,10,20} ascending on four choice buttons — R10 7 would skip 30');
    assert.equal(d.querySelectorAll('button.choice-btn').length, 4, '4 offers render exactly 4 buttons — no non-options');
    noLandmarks(t);
    assert(d.querySelector('#next-chip').textContent.includes('glowing button'), 'next-move chip names the choice, not one move');
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?'], 'history starts with the start line only');
    assert.deepEqual(historyTags(t), ['Start'], 'start line is tagged Start');
    // Badge: big numeral + grouped icons, left-side symbol, no emoji.
    const badge = d.querySelector('button.choice-btn .choice-badge');
    assert(badge, 'choice button carries a badge');
    assert.equal(badge.querySelector('.choice-num').textContent, '1', 'first badge numeral is 1 (the always-offered safe step)');
    assert.equal(badge.querySelectorAll('.badge-row').length, 1, 'badge for 1 has one row');
    assert(badge.querySelector('svg use').getAttribute('href') === '#car-blue', 'badge icons are the left-side car symbol');
    assert(!/[🏰🌳☀️🏁🌋🫧⛽🌉]/.test(badge.textContent), 'badge uses no emoji');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 32, 27, 'easy'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 2, 10, 20], '32-27 committed under the legacy Easy range 2-20 offers the same {1,2,10,20} — narrow ranges offer choices too');
    assert.equal(d.querySelectorAll('button.choice-btn').length, 4, 'narrow range: 4 offers render exactly 4 buttons');
    assert(d.querySelector('.choice-btn .choice-badge'), 'narrow-range first button carries a badge');
    assert.equal(d.querySelector('.choice-btn .choice-num').textContent, '1', 'narrow-range first badge numeral is 1 (the always-offered safe step)');
    noLandmarks(t);
    checks++;
    t.close();
  }
  {
    // Formerly excluded close number: choices appear and stay
    // actionable along the optimal automatic path 1, 8, 80.
    const t = boot('cars', 91, 89, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 10, 30, 80], '91-89 is strategic: offers {1,10,30,80}');
    assert.equal(d.querySelectorAll('button.choice-btn').length, 4, '91-89 renders exactly the 4 offers');
    noLandmarks(t);
    clickChoice(t, 1); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '90', '91-89 taking 1 reaches 90-88');
    assert.deepEqual(choiceKs(t), [1, 8, 10, 80], 'at 90-88 the offers recompute to {1,8,10,80}');
    clickChoice(t, 8); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '82', '90-88 taking 8 reaches 82-80');
    assert.deepEqual(choiceKs(t), [1, 2, 10, 80], 'at 82-80 the offers recompute to {1,2,10,80}');
    clickChoice(t, 80);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '91-89 solves by 1, 8, 80');
    assert.equal(eq(t).textContent, '2', '91-89 answer is 2');
    for (const s of historyStates(t)) assert.equal(s.left - s.right, 2, 'every 91-89 move conserves the difference');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 38, 36, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 6, 10, 30], '38-36 offers {1,6,10,30}');
    clickChoice(t, 30); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '8', '38-36 cancelling 30 reaches 8-6');
    assert.equal(d.querySelector('#right-num').textContent, '6', '38-36 cancelling 30 reaches 8-6');
    assert.deepEqual(choiceKs(t), [1, 3, 6], 'at 8-6 the offers recompute to {1,3,6}');
    clickChoice(t, 6);
    await drive(t, 30000, 'complete');
    assert.equal(eq(t).textContent, '2', '38-36 answer is 2');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 29, 27, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 7, 10, 20], '29-27 offers {1,7,10,20}');
    clickChoice(t, 20); await drive(t);
    assert.deepEqual(choiceKs(t), [1, 2, 4, 7], 'at 9-7 the offers recompute to {1,2,4,7}');
    clickChoice(t, 7);
    await drive(t, 30000, 'complete');
    assert.equal(eq(t).textContent, '2', '29-27 answer is 2');
    checks++;
    t.close();
  }
  {
    // Offering only one initially remains correct for 11-6 under the
    // existing candidate and boundary rules; choices recompute after
    // that movement.
    const t = boot('cars', 11, 6, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1], '11-6 offers only {1} initially');
    clickChoice(t, 1); await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5], 'at 10-5 the offers recompute to {1,5}');
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(eq(t).textContent, '5', '11-6 answer is 5');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 40, 40, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10, 40], '40-40 offers {1,5,10,40}');
    checks++;
    t.close();
  }
  {
    // Independent-answer configuration does not affect ordinary
    // strategic movement eligibility.
    const t = boot('cars', 38, 36, 'medium', undefined, { independentAnswers: false }), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 6, 10, 30], '38-36 with independent answers off still offers {1,6,10,30}');
    clickChoice(t, 30); await drive(t);
    assert.deepEqual(choiceKs(t), [1, 3, 6], 'independent answers off: offers still recompute to {1,3,6} at 8-6');
    checks++;
    t.close();
  }
  {
    // The personalized guided-only profile is preserved: Aliya stays
    // on the single engine-move button even for a close number.
    const t = boot('mermaids', 38, 36, 'easy', undefined, { path: '/aliya/' }), d = t.d;
    await drive(t);
    assert.equal(d.querySelectorAll('button.choice-btn').length, 1, 'guided-only profile keeps exactly one button');
    assert.deepEqual(choiceKs(t), [10], 'guided-only button shows the first engine move (10)');
    checks++;
    t.close();
  }
  {
    const t = boot('mermaids', 47, 26, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 6, 10, 20], '47-26 mermaids offers {1,6,10,20} — R10 6 crosses only five');
    assert(d.querySelector('button.choice-btn svg use').getAttribute('href') === '#mermaid-teal', 'mermaid badge icons are the left-side mermaid symbol');
    checks++;
    t.close();
  }

  // --- 4-offer state: committed 838-360 — 4 choice buttons ---
  {
    const t = boot('cars', 838, 360, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 8, 10, 300], '838-360 offers {1,8,10,300} ascending');
    assert.equal(choiceButtons(t).length, 4, '4 offers fill the one row');
    noLandmarks(t);
    checks++;
    t.close();
  }

  // --- Choice play: 32-27, path 2→20→5 solves; history is the path played ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 2);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '30', 'after taking 2, 30 cars stay');
    assert.equal(d.querySelector('#right-num').textContent, '25', 'after taking 2, 25 stay on the right');
    assert.deepEqual(choiceKs(t), [1, 5, 10, 20], 'at 30-25 the offers are {1,5,10,20}');
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?', '30 − 25 = ?'], 'history is the exact states visited');
    assert.deepEqual(historyTags(t), ['Start', 'Now'], 'newest line is tagged Now');
    assert(d.querySelectorAll('#history-list .history-line')[1].textContent.includes('−2 both sides'), 'move line is annotated −2 both sides');
    clickChoice(t, 20);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '10', 'taking 20 at 30-25 reaches 10-5');
    assert.equal(d.querySelector('#right-num').textContent, '5', 'taking 20 at 30-25 reaches 10-5');
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?', '30 − 25 = ?', '10 − 5 = ?'], 'history appends the 20 move');
    assert.deepEqual(choiceKs(t), [1, 5], 'at 10-5 the legal FINISH sits with 1');
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '2→20→5 solves');
    assert.equal(eq(t).textContent, '5', 'the answer lands in the equation');
    // Bottom-up reveal: wait past the stagger, then every line reads =5.
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['32 − 27 = 5', '30 − 25 = 5', '10 − 5 = 5', '5 − 0 = 5'], 'every history line back-fills with the answer');
    assert.deepEqual(historyTags(t), ['Start', 'Move 1', 'Move 2', 'Now'], 'solved history tags are Start / Move 1 / Move 2 / Now');
    // Every line conserves the difference.
    for (const s of historyStates(t)) assert.equal(s.left - s.right, 5, 'every played move conserves L-R');
    assert.equal(historyLines(t).length, 4, 'history length is 1 + moves played');
    checks++;
    t.close();
  }

  // --- Tapping 1 first still completes: 1→20→1→5 solves ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 1);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '31', 'taking 1 first reaches 31-26');
    assert.equal(d.querySelector('#right-num').textContent, '26', 'taking 1 first reaches 31-26');
    assert.deepEqual(choiceKs(t), [1, 10, 20], 'at 31-26 the offers are {1,10,20} — R10 6 would skip the ten at 30');
    clickChoice(t, 20);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '11', 'taking 20 at 31-26 reaches 11-6');
    assert.deepEqual(choiceKs(t), [1], 'at 11-6 the only offer is 1 itself');
    clickChoice(t, 1);
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5], 'at 10-5 the legal FINISH sits with 1');
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '1→20→1→5 solves');
    assert.equal(eq(t).textContent, '5', 'the answer lands in the equation');
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['32 − 27 = 5', '31 − 26 = 5', '11 − 6 = 5', '10 − 5 = 5', '5 − 0 = 5'], 'the 1-first history is the path actually played');
    checks++;
    t.close();
  }

  // --- Bottom-up reveal order: terminal line fills first, start line last ---
  {
    const t = boot('cars', 32, 27, 'medium', false), d = t.d; // full motion: the 300ms stagger runs
    await drive(t);
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    clickChoice(t, 5);
    let elapsed = 0; // virtual ms since the completing move
    const seen = [null, null, null, null];
    while (elapsed < 30000) {
      await sleep(40); elapsed += 40;
      const u = t.pending.shift();
      if (u) u.onend();
      await tick();
      historyLines(t).forEach((li, i) => {
        if (seen[i] === null && li.querySelector('.h-ans').textContent === '5') seen[i] = elapsed;
      });
      if (seen.every(v => v !== null)) break;
    }
    assert(seen.every(v => v !== null), `all four lines fill in (saw ${seen})`);
    assert(seen[3] < seen[2] && seen[2] < seen[1] && seen[1] < seen[0],
      `bottom-up: terminal fills first, start last (times ${seen})`);
    await drive(t, 30000, 'complete');
    checks++;
    t.close();
  }

  // --- History fidelity: a different branch gives a different history ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 20);
    await drive(t);
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?', '12 − 7 = ?'], 'taking 20 first gives a different history');
    assert.equal(d.querySelector('#left-num').textContent, '12', '20 first reaches 12-7');
    checks++;
    t.close();
  }

  // --- No non-options exist: the row holds exactly the offers ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    const row = d.querySelector('#choice-row');
    assert(row, 'one choice row exists');
    assert.equal(row.children.length, 4, 'the row holds exactly the 4 offers');
    assert([...row.children].every(c => c.tagName === 'BUTTON' && c.classList.contains('choice-btn')), 'every row child is a choice button');
    noLandmarks(t);
    // Clicking the row itself (not a button) moves nothing.
    row.click();
    await sleep(100);
    assert.equal(t.d.body.dataset.phase, 'ready', 'clicking the row background moves nothing');
    assert.equal(historyLines(t).length, 1, 'clicking the row background appends no history');
    assert.equal(d.querySelector('#left-num').textContent, '32', 'clicking the row background changes no number');
    checks++;
    t.close();
  }

  // --- History toggle: collapsed to newest, expands to a scroll box ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    const toggle = d.querySelector('#history-toggle');
    assert.equal(t.w.getComputedStyle(toggle).visibility, 'visible', 'toggle shows once there is more than one line');
    assert.equal(toggle.textContent, 'See all 3 steps', 'toggle names the step count');
    assert.equal(disp(t, '#history-list .history-line:first-child'), 'none', 'collapsed: older lines are hidden');
    toggle.click();
    assert.equal(toggle.textContent, 'Show just the newest step', 'expanded toggle offers to collapse');
    assert(d.querySelector('#history').classList.contains('expanded'), 'history expands');
    assert.notEqual(disp(t, '#history-list .history-line:first-child'), 'none', 'expanded: older lines show');
    toggle.click();
    assert(!d.querySelector('#history').classList.contains('expanded'), 'history collapses again');
    checks++;
    t.close();
  }

  // --- History placement: inside the equation card, toggle reserved ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    // One place to look: the history is inside the equation card,
    // directly below the equation — not at the bottom of the page.
    assert(d.querySelector('.eqbar #history'), 'history lives inside the equation card');
    assert(!d.querySelector('main #history'), 'history is not at the bottom of the page');
    const order = [...d.querySelectorAll('.eqbar > *')].map(n => n.id || n.className.split(' ')[0]);
    assert(order.indexOf('history') > order.indexOf('toggles'), 'history sits below the toggles in the card');
    // The toggle row is always rendered: invisible at one line, never
    // removed — the card never grows when the second line arrives.
    const toggle = d.querySelector('#history-toggle');
    assert(toggle, 'toggle exists from problem start');
    assert.equal(t.w.getComputedStyle(toggle).visibility, 'hidden', 'toggle is reserved-but-invisible at one line');
    clickChoice(t, 2); await drive(t);
    assert.equal(t.w.getComputedStyle(toggle).visibility, 'visible', 'toggle appears without moving anything when the second line arrives');
    checks++;
    t.close();
  }

  // --- Toggle first-tap: during the celebrate window and after complete ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    clickChoice(t, 5);
    // Pump the counting words until the final move lands and the
    // celebration starts; toggle inside that window.
    for (let i = 0; i < 4000 && !['celebrating','complete'].includes(t.d.body.dataset.phase); i++) {
      const u = t.pending.shift(); if (u) u.onend();
      await sleep(20);
    }
    assert(['celebrating','complete'].includes(t.d.body.dataset.phase),
      'final move reaches celebrating (no answer narration stalls it)');
    const toggle = d.querySelector('#history-toggle');
    toggle.click();
    assert(d.querySelector('#history').classList.contains('expanded'), 'toggle expands on the FIRST tap during the celebrate window');
    toggle.click();
    assert(!d.querySelector('#history').classList.contains('expanded'), 'toggle collapses again');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'problem completes');
    toggle.click();
    assert(d.querySelector('#history').classList.contains('expanded'), 'toggle expands on the FIRST tap after complete');
    checks++;
    t.close();
  }

  // --- Choice-row geometry, read from the stylesheets (real pixels
  // are measured in the headless screenshot pass) ---
  {
    const css = (read('counting-base.css') + '\n' + read('cancellation-quest.css')).replace(/\/\*[\s\S]*?\*\//g, '');
    const story = read('storybook.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const row = /\.choice-row\s*\{[^}]*\}/.exec(css)[0];
    assert(/display:\s*flex/.test(row), 'choice row is a flex row');
    assert(/justify-content:\s*center/.test(row), 'choice row is centered');
    assert(/gap:\s*8px/.test(row), 'choice row gaps are 8px');
    assert(/height:\s*96px/.test(row), 'choice row reserves a fixed 96px');
    const btn = /\.choice-btn\s*\{[^}]*\}/.exec(css)[0];
    assert(/flex:\s*0 1 84px/.test(btn), 'choice button is 84px, shrinkable to 78px at 360px');
    assert(/height:\s*96px/.test(btn), 'choice button is 96px tall');
    assert(/border-radius:\s*16px/.test(btn), 'choice button is a rounded rectangle, not a circle');
    assert(!css.includes('choice-pulse'), 'the infinite scale pulse is gone');
    assert(css.includes('choice-glow'), 'the glow-only pulse replaces it');
    const num = /\.choice-num\s*\{[^}]*\}/.exec(css)[0];
    assert(/font-size:\s*22px/.test(num), 'badge numeral is 22px');
    assert(!css.includes('.landmark-strip') && !css.includes('.landmark'),
      'cancellation-quest.css carries no landmark rules at all');
    // Phase rules retargeted to the new names (storybook is shared
    // with Addition Quest, so its landmark rules stay alongside).
    assert(story.includes('body[data-phase="complete"] .choice-row{display:none}'), 'row collapses at solve');
    assert(story.includes('body[data-phase="moving"] .choice-btn:not([data-flight-target])'), 'only the tapped button stays visible mid-flight');
    assert(story.includes('body[data-phase="complete"] .landmark-strip{display:none}'), 'addition quest keeps its strip rules');
    // The loading gate and super-hide follow the new names too.
    assert(css.includes('body[data-audio="loading"] .choice-row'), 'loading gate hides the choice row');
    assert(css.includes('body.super-hidden .choice-row'), 'super mode hides the choice row');
    // The equation card never changes height mid-problem: the "?"
    // box carries the same border-width, padding and min-width in
    // every state, so gaining/losing .predictable (every move, while
    // animating) changes only colours. Before this, the box was 43px
    // predictable and 37px plain, and the eqbar oscillated 254↔248px,
    // shifting the row and the history toggle 6px on every move.
    const q = /\.equation \.q \{[^}]*\}/.exec(css)[0];
    assert(/border:\s*3px/.test(q), '"?" box border is 3px in every state');
    assert(/padding:\s*2px/.test(q), '"?" box padding is 2px in every state');
    assert(/min-width:\s*1\.5em/.test(q), '"?" box min-width is 1.5em in every state');
    const qp = /\.equation \.q\.predictable\s*\{[^}]*\}/.exec(css)[0];
    assert(!/min-width:/.test(qp), 'predictable sets no min-width');
    assert(!/padding:/.test(qp), 'predictable sets no padding');
    assert(!/(^|[;\s])border:/.test(qp), 'predictable sets no border shorthand (style/colour only)');
    checks++;
  }

  // --- Prediction in strategic mode: early guess, TOP auto-complete, star ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    guess(t, '5');
    await tick();
    assert.equal(d.querySelector('#guess-cheer').hidden, false, 'strategic early guess celebrates instantly');
    assert(d.querySelector('#guess-cheer').textContent.includes('Before moving anything'), 'step-0 guess keeps the earliest cheer');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'early guess auto-completes via TOP');
    assert.equal(eq(t).textContent, '5', 'the guessed answer lands');
    assert(d.querySelector('#cheer').textContent.includes('before moving anything'), 'final cheer keeps the value-remaining wording');
    assert(starCount(t) > 26, `early strategic guess earns more than 26 stars (got ${starCount(t)})`);
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['32 − 27 = 5', '30 − 25 = 5', '25 − 20 = 5', '5 − 0 = 5'], 'auto-completion history is the TOP path 2→5→20');
    assert(historyLines(t)[0].querySelector('.history-star'), 'the guess is starred on the line where it happened');
    checks++;
    t.close();
  }

  // --- Prediction tiers by VALUE remaining: mid and late guesses ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 2); await drive(t);
    guess(t, '5');
    await drive(t, 30000, 'complete');
    assert(d.querySelector('#cheer').textContent.includes('most of it still to move'), 'after taking 2 (25/27 left) the cheer names most of it still to move');
    assert(!d.querySelector('#cheer').textContent.includes('moves still to go'), 'no move-count wording in strategic mode');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    guess(t, '5');
    await drive(t, 30000, 'complete');
    assert(d.querySelector('#cheer').textContent.includes('just in time'), 'late guess at 10-5 (5/27 left) gets the just-in-time cheer');
    assert(starCount(t) > 26, 'even the late strategic guess earns more than 26 stars');
    assert.deepEqual(historyEqs(t).slice(0, 3), ['32 − 27 = 5', '30 − 25 = 5', '10 − 5 = 5'], 'late-guess history keeps the child-played moves');
    checks++;
    t.close();
  }

  // --- Prediction wrong guess: locks ? until one move, then reopens ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    guess(t, '4');
    assert(eq(t).classList.contains('locked'), 'wrong strategic guess locks the "?"');
    assert.equal(sheet(t).hidden, true, 'wrong guess closes the keypad');
    clickChoice(t, 2);
    await drive(t);
    assert(!eq(t).classList.contains('locked'), 'one ordinary move reopens guessing');
    assert(eq(t).classList.contains('predictable'), '"?" is tappable again');
    checks++;
    t.close();
  }

  // --- Super Mystery: hidden in place, peek restores, super solve demos TOP ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    d.querySelector('#mode-super').click();
    await drive(t);
    assert(d.body.classList.contains('super-hidden'), 'super mode hides the objects');
    assert.equal(vis(t, '#history-list .history-line .h-num'), 'hidden', 'history numbers hide in place while hidden');
    assert.equal(vis(t, '#history-list .history-line .history-tag'), 'visible', 'history tags stay visible so the line count shows');
    assert.equal(vis(t, '.choice-row'), 'hidden', 'choice row hides in place while hidden');
    assert(read('cancellation-quest.css').includes('body.super-hidden .history .history-star'), 'history star hides in super mode too');
    assert.equal(sheet(t).hidden, false, 'super keypad opens by itself');
    guess(t, '5');
    await drive(t, 60000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super solve auto-demos to the end');
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['32 − 27 = 5', '30 − 25 = 5', '25 − 20 = 5', '5 − 0 = 5'], 'super demo history is the TOP path from the start');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    d.querySelector('#mode-super').click();
    await drive(t);
    d.querySelector('#super-peek-btn').click();
    await drive(t);
    assert(!d.body.classList.contains('super-hidden'), 'peeking reveals the objects');
    assert.equal(vis(t, '#history-list .history-line .h-num'), 'visible', 'peeking restores the history numbers');
    assert.deepEqual(choiceKs(t), [1, 2, 10, 20], 'peeking restores the choice buttons untouched');
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'the peeked problem still solves by hand');
    checks++;
    t.close();
  }

  // --- Regression: formerly guided close-number 25-23 is strategic ---
  // 25-23 (diff 2, subtrahend 23) used to stay guided through the
  // retired close-number gate, playing the engine path [10,10,1,1,1]
  // on one button. It now offers choices that recompute after every
  // completed movement and remain actionable to completion; taking
  // the tens first still solves in the same states until 5-3, where
  // the legal finish replaces the three unit moves.
  {
    const t = boot('cars', 25, 23, 'easy'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 3, 10, 20], '25-23 offers {1,3,10,20} — no longer guided-only');
    clickChoice(t, 10); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '15', 'taking 10: 25-23 → 15-13');
    assert.equal(d.querySelector('#right-num').textContent, '13', 'taking 10: 25-23 → 15-13');
    assert.deepEqual(historyEqs(t), ['25 − 23 = ?', '15 − 13 = ?'], 'history records the move');
    assert.deepEqual(choiceKs(t), [1, 3, 10], 'at 15-13 the offers recompute to {1,3,10}');
    clickChoice(t, 10); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '5', 'taking the last ten: 15-13 → 5-3');
    assert.equal(d.querySelector('#right-num').textContent, '3', 'taking the last ten: 15-13 → 5-3');
    assert.deepEqual(choiceKs(t), [1, 3], 'at 5-3 the legal finish sits with 1');
    clickChoice(t, 3);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '25-23 solves strategically');
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['25 − 23 = 2', '15 − 13 = 2', '5 − 3 = 2', '2 − 0 = 2'], 'history is the path actually played');
    checks++;
    t.close();
  }

  console.log(`${checks} strategic-quest scenarios passed.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
