/* Strategic Arithmetic (Phase 2) — DOM integration tests for
 * Subtraction Quest only, test-only.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node strategic-quest.test.cjs
 * Covers: strategic gating (Medium/Big strategic, Easy guided,
 * close-number 91-89 Big guided); choice play on 32-27 (offers {2,7},
 * then {5,10,20} at 30-25, full path 2→20→5 solves with history
 * [32-27, 30-25, 10-5, 5-0] and every line back-filled =5 bottom-up);
 * history fidelity (length = 1 + moves, exact states visited, auto
 * moves append, a different branch gives a different history);
 * landmarks (4 choice buttons + 4 scenery spans on a 4-offer state,
 * 2 + 6 on a 2-offer state, 8 buttons guided, scenery not clickable);
 * prediction in strategic mode (early guess celebrates + auto-completes
 * via TOP with history intact, wrong guess locks ? until one move,
 * value-remaining tiers); Super Mystery (numbers/badges/history hidden
 * in place while hidden, peek restores, super solve auto-demos the TOP
 * path); guided Easy regression (old unit path); groupRows unit cases.
 * Offer range is 1–4 (cap 4, no 3-cap, per Matt's correction). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const tick = () => new Promise(setImmediate);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(theme, a, b, level, reduced) {
  const dom = new JSDOM(read('cancellation-quest.html'), {
    url: `https://example.test/cancellation-quest.html?theme=${theme}&a=${a}&b=${b}&level=${level || 'medium'}`,
    runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: reduced !== false }); // reduced motion unless asked
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read('cancellation-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  for (const f of ['cancellation-engine.js', 'cancellation-layout.js', 'theme-switch.js', 'prediction-engine.js', 'strategic-moves.js', 'cancellation-quest.js']) w.eval(read(f));
  return { w, d, pending, close: () => w.close() };
}

async function drive(t, maxMs, want) {
  const start = Date.now(), limit = maxMs || 30000;
  while (Date.now() - start < limit) {
    await sleep(30);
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
function choiceButtons(t) { return [...t.d.querySelectorAll('button.landmark.choice')]; }
function choiceKs(t) { return choiceButtons(t).map(b => Number(b.dataset.choiceK)); }
function scenery(t) { return [...t.d.querySelectorAll('span.landmark.scenery')]; }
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

  // --- Gating: Medium/Big strategic, Easy guided, close-number guided ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [2, 7], '32-27 Medium offers {2,7} ascending on two choice slots');
    assert.equal(scenery(t).length, 6, '2 offers leave 6 scenery landmarks');
    assert.equal(d.querySelectorAll('button.landmark').length, 2, 'only the offered slots are buttons');
    assert(d.querySelector('#next-chip').textContent.includes('glowing place'), 'next-move chip names the choice, not one move');
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?'], 'history starts with the start line only');
    assert.deepEqual(historyTags(t), ['Start'], 'start line is tagged Start');
    // Badge: big numeral + grouped icons, left-side symbol, no emoji.
    const badge = d.querySelector('button.landmark.choice .choice-badge');
    assert(badge, 'choice button carries a badge');
    assert.equal(badge.querySelector('.choice-num').textContent, '2', 'first badge numeral is 2');
    assert.equal(badge.querySelectorAll('.badge-row').length, 2, 'badge for 2 has two rows');
    assert(badge.querySelector('svg use').getAttribute('href') === '#car-blue', 'badge icons are the left-side car symbol');
    assert(!/[🏰🌳☀️🏁🌋🫧⛽🌉]/.test(badge.textContent), 'badge uses no emoji');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 32, 27, 'easy'), d = t.d;
    await drive(t);
    assert.equal(d.querySelectorAll('button.landmark').length, 8, 'Easy: all 8 landmarks stay buttons');
    assert.equal(choiceButtons(t).length, 0, 'Easy: no choice buttons');
    assert.equal(scenery(t).length, 0, 'Easy: no scenery spans');
    assert.equal(d.querySelectorAll('.choice-badge').length, 0, 'Easy: no badges');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 91, 89, 'big'), d = t.d;
    await drive(t);
    assert.equal(d.querySelectorAll('button.landmark').length, 8, '91-89 Big (close-number) stays guided: 8 buttons');
    assert.equal(choiceButtons(t).length, 0, 'close-number: no choice buttons');
    checks++;
    t.close();
  }
  {
    const t = boot('mermaids', 47, 26, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [6, 7], '47-26 Big mermaids offers {6,7}');
    assert(d.querySelector('button.landmark.choice svg use').getAttribute('href') === '#mermaid-teal', 'mermaid badge icons are the left-side mermaid symbol');
    checks++;
    t.close();
  }

  // --- 4-offer state: 838-360 (typed, Big) — 4 choice buttons + 4 scenery ---
  {
    const t = boot('cars', 838, 360, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [8, 10, 180, 300], '838-360 offers {8,10,180,300} ascending');
    assert.equal(choiceButtons(t).length, 4, '4 offers fill all four choice slots');
    assert.equal(scenery(t).length, 4, '4 offers leave exactly 4 scenery landmarks');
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
    assert.deepEqual(choiceKs(t), [5, 10, 20], 'at 30-25 the offers are {5,10,20}');
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?', '30 − 25 = ?'], 'history is the exact states visited');
    assert.deepEqual(historyTags(t), ['Start', 'Now'], 'newest line is tagged Now');
    assert(d.querySelectorAll('#history-list .history-line')[1].textContent.includes('−2 both sides'), 'move line is annotated −2 both sides');
    clickChoice(t, 20);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '10', 'taking 20 at 30-25 reaches 10-5');
    assert.equal(d.querySelector('#right-num').textContent, '5', 'taking 20 at 30-25 reaches 10-5');
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?', '30 − 25 = ?', '10 − 5 = ?'], 'history appends the 20 move');
    assert.deepEqual(choiceKs(t), [5], 'at 10-5 the only offer is the finish');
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

  // --- Bottom-up reveal order: terminal line fills first, start line last ---
  {
    const t = boot('cars', 32, 27, 'medium', false), d = t.d; // full motion: the 300ms stagger runs
    await drive(t);
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    clickChoice(t, 5);
    const start = Date.now();
    const seen = [null, null, null, null];
    while (Date.now() - start < 8000) {
      await sleep(40);
      const u = t.pending.shift();
      if (u) u.onend();
      await tick();
      historyLines(t).forEach((li, i) => {
        if (seen[i] === null && li.querySelector('.h-ans').textContent === '5') seen[i] = Date.now() - start;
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
    clickChoice(t, 7);
    await drive(t);
    assert.deepEqual(historyEqs(t), ['32 − 27 = ?', '25 − 20 = ?'], 'taking 7 first gives a different history');
    assert.equal(d.querySelector('#left-num').textContent, '25', '7 first reaches 25-20');
    checks++;
    t.close();
  }

  // --- Scenery is not clickable ---
  {
    const t = boot('cars', 32, 27, 'medium'), d = t.d;
    await drive(t);
    const span = scenery(t)[0];
    assert(span, 'a scenery span exists');
    span.click();
    await sleep(100);
    assert.equal(t.d.body.dataset.phase, 'ready', 'clicking scenery moves nothing');
    assert.equal(historyLines(t).length, 1, 'clicking scenery appends no history');
    assert.equal(d.querySelector('#left-num').textContent, '32', 'clicking scenery changes no number');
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
    assert.equal(toggle.hidden, false, 'toggle shows once there is more than one line');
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
    assert.deepEqual(historyEqs(t), ['32 − 27 = 5', '30 − 25 = 5', '10 − 5 = 5', '5 − 0 = 5'], 'auto-completion history is the TOP path 2→20→5');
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
    assert.equal(vis(t, 'button.landmark.choice .choice-badge'), 'hidden', 'choice badges hide in place while hidden');
    assert.equal(sheet(t).hidden, false, 'super keypad opens by itself');
    guess(t, '5');
    await drive(t, 60000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super solve auto-demos to the end');
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['32 − 27 = 5', '30 − 25 = 5', '10 − 5 = 5', '5 − 0 = 5'], 'super demo history is the TOP path from the start');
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
    assert.deepEqual(choiceKs(t), [2, 7], 'peeking restores the choice buttons untouched');
    clickChoice(t, 2); await drive(t);
    clickChoice(t, 20); await drive(t);
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'the peeked problem still solves by hand');
    checks++;
    t.close();
  }

  // --- Regression: guided Easy plays exactly the old unit path ---
  {
    const t = boot('cars', 17, 12, 'easy'), d = t.d;
    await drive(t);
    assert.equal(d.querySelectorAll('button.landmark').length, 8, 'Easy keeps 8 buttons');
    d.querySelector('.landmark').click(); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '7', 'first guided move takes one ten: 17-12 → 7-2');
    assert.equal(d.querySelector('#right-num').textContent, '2', 'first guided move takes one ten: 17-12 → 7-2');
    assert.deepEqual(historyEqs(t), ['17 − 12 = ?', '7 − 2 = ?'], 'guided history records the unit move');
    d.querySelector('.landmark').click(); await drive(t);
    d.querySelector('.landmark').click();
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'guided Easy solves by unit moves');
    await sleep(1500);
    assert.deepEqual(historyEqs(t), ['17 − 12 = 5', '7 − 2 = 5', '6 − 1 = 5', '5 − 0 = 5'], 'guided history is the old unit path');
    checks++;
    t.close();
  }

  console.log(`${checks} strategic-quest scenarios passed.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
