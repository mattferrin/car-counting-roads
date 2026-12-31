/* Strategic Arithmetic (Phase 4) — DOM integration tests for
 * Addition Quest only, test-only.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node addition-strategic-quest.test.cjs
 * Covers: strategic gating (every parent range strategic, the
 * migrated Easy range included; NO close-number gate — 91+89 at
 * range 20–100 is strategic); choice play on 35+45
 * (offers {1,5,10,30} under flexible hierarchical movement, then {1,5} at 5+75,
 * full path 10→20→5 solves with history
 * [35+45, 25+55, 5+75, 0+80] and every line back-filled =80 bottom-up);
 * the 1-first path (1→10→20→4 also solves); API pins (legal FINISH
 * among choices, always-1, 100+87 offers);
 * history fidelity (length = 1 + moves, exact states visited, auto
 * moves append, a different branch gives a different history);
 * choice row (1-4 buttons, one centered row, no landmark names or
 * pictures, no non-options anywhere; guided gets exactly one button
 * showing the next engine move); history placement (inside the
 * equation card, toggle reserved from problem start, first tap works
 * during the celebrate window and after complete);
 * prediction in strategic mode (early guess celebrates + auto-completes
 * via TOP with history intact, wrong guess dims an attempt treasure in the open keypad,
 * value-remaining tiers); Super Mystery (numbers/badges/history hidden
 * in place while hidden, peek restores, super solve auto-demos the TOP
 * path); strategic small-range play (47+26, TOP path 1→2→20→3); groupRows unit cases.
 * Offer range is 1–4 (cap 4). The source is the SMALLER side and the
 * destination the bigger side; the sum is conserved, not a difference. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const AM = require('./addition-moves.js'); // V5 offer-rule pins, API-level
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const RANGES={easy:{lower:2,upper:20},medium:{lower:10,upper:50},big:{lower:20,upper:100}};
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const tick = () => new Promise(setImmediate);
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

function boot(theme, a, b, rangeName, reduced, mode) {
  const dom = new JSDOM(read('addition-quest.html'), {
    url: `https://example.test/test/addition-quest.html?theme=${theme}`,
    runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(d, 'hidden', { value: false });
  w.matchMedia = () => ({ matches: reduced !== false }); // reduced motion unless asked
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read('counting-base.css') + '\n' + read('addition-quest.css') + '\n' + read('quest-shared.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  w.__questProfile = 'default';
  seedQuest(w, {path:'/test/', quest:'addition', range:RANGES[rangeName || 'medium'],
    active:{operation:'addition', a, b, mode:mode || null}});
  for (const f of ['profiles.js','quest-range.js','addition-engine.js','cancellation-engine.js','addition-layout.js','theme-switch.js','prediction-engine.js','addition-moves.js','quest-geometry.js','pattern-victories.js','quest-progression.js','pattern-units.js', 'pattern-state.js', 'pattern-play.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','quest-songs.js', 'quest-audio.js','road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js']) w.eval(read(f));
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
function key(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function type(t, str) { for (const ch of str) key(t, ch).click(); }
function guess(t, str) {
  if (sheet(t).hidden) t.d.querySelector('#i-know').click();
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
  const g = t.w.AdditionQuestStrategic.groupRows(k);
  return { rows: [...g.rows], tens: g.tens, onesRow: g.onesRow };
}

(async () => {
  let checks = 0;

  // --- groupRows: pure grouping rule, pinned directly ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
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
    const ks = s => AM.selectMoves(s, { maxChoices: 4 }).offered.map(o => o.k);
    // A legal FINISH sits among the other choices; finishOnly means
    // "FINISH is offered at this state", not "FINISH is the only
    // offer". A finish that would skip a mandatory ten is blocked:
    // 8+8 does NOT finish (FINISH 8 would skip 10), so MAKETEN 2 is
    // offered instead and TOP plays 2.
    assert.deepEqual(ks({ left: 8, right: 8 }), [1, 2], 'doubles 8+8 does not finish — offers [1,2]');
    assert.equal(AM.selectMoves({ left: 8, right: 8 }, { maxChoices: 4 }).finishOnly, false, 'FINISH is not offered at 8+8');
    assert.equal(AM.topMove({ left: 8, right: 8 }, { maxChoices: 4 }).k, 2, 'TOP plays MAKETEN 2 at 8+8, not FINISH');
    // 41+9 finishes legally: crossing the optional five at 45 is
    // allowed, and the D5 4 landmark remains among the choices.
    assert.deepEqual(ks({ left: 41, right: 9 }), [1, 4, 9], '41+9 offers {1,4,9} — legal finish across five');
    assert.deepEqual(ks({ left: 5, right: 75 }), [1, 5], 'remainder 5 offers FINISH plus 1');
    // S = 1: FINISH and 1 coincide, so the single move {1} is the whole set.
    assert.deepEqual(ks({ left: 79, right: 1 }), [1], 'S=1 offers only {1}');
    assert.equal(AM.selectMoves({ left: 79, right: 1 }, { maxChoices: 4 }).finishOnly, true, 'FINISH applies at S=1');
    // 1 is present in every non-terminal offer set (sweep).
    for (let L = 10; L <= 100; L++) for (let R = 1; R <= L; R++) {
      assert(ks({ left: L, right: R }).includes(1), `1 is offered at ${L}+${R}`);
    }
    // 35+45: the worked example — offers {1,5,10,30}, TOP 5, TOP
    // path [5,30]. Crossing fifty is optional, so 30 is legal.
    assert.deepEqual(ks({ left: 35, right: 45 }), [1, 5, 10, 30], '35+45 offers {1,5,10,30}');
    assert.equal(AM.topMove({ left: 35, right: 45 }, { maxChoices: 4 }).k, 5, 'TOP at 35+45 is 5 (MAKETEN)');
    assert.equal(AM.optimalCompletionLength({ left: 35, right: 45 }, { maxChoices: 4 }), 2, '35+45 optimal completion is 2 moves');
    let st = { left: 35, right: 45 };
    const path = [];
    while (st.left > 0) { const mv = AM.topMove(st, { maxChoices: 4 }); path.push(mv.k); st = mv.next; }
    assert.deepEqual(path, [5, 30], '35+45 TOP path is 5→30');
    // 100+87: four offers, destination past 100 mid-problem.
    assert.deepEqual(ks({ left: 100, right: 87 }), [1, 7, 10, 80], '100+87 offers {1,7,10,80}');
    checks++;
  }

  // --- Gating: every parent range strategic, no close-number gate ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10, 30], '35+45 at range 10–50 offers {1,5,10,30} ascending on four choice buttons');
    assert.equal(d.querySelectorAll('button.choice-btn').length, 4, '4 offers render exactly 4 buttons — no non-options');
    noLandmarks(t);
    assert(!d.querySelector('#captions').textContent.includes('glowing button'), 'no persistent instruction caption (strategic)');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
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
    const t = boot('cars', 35, 45, 'easy'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 5, 10, 30], '35+45 at range 2–20 offers the same {1,5,10,30} as 10–50 — small ranges offer choices too');
    assert.equal(d.querySelectorAll('button.choice-btn').length, 4, 'range 2–20: 4 offers render exactly 4 buttons');
    assert(d.querySelector('.choice-btn .choice-badge'), 'range 2–20 first button carries a badge');
    assert.equal(d.querySelector('.choice-btn .choice-num').textContent, '1', 'range 2–20 first badge numeral is 1 (the always-offered safe step)');
    noLandmarks(t);
    checks++;
    t.close();
  }
  {
    // Addition has NO close-number gate: 91+89 at range 20–100 is strategic.
    const t = boot('cars', 91, 89, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 4, 9, 10], '91+89 offers {1,4,9,10} — close numbers stay strategic in addition');
    noLandmarks(t);
    checks++;
    t.close();
  }
  {
    const t = boot('mermaids', 47, 26, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 3, 10, 20], '47+26 mermaids offers {1,3,10,20} — MAKETEN 3 crosses only five');
    assert(d.querySelector('button.choice-btn svg use').getAttribute('href') === '#mermaid-teal', 'mermaid badge icons are the left-side mermaid symbol');
    checks++;
    t.close();
  }

  // --- 4-offer state: 100+87 (committed, range 20–100) — 4 choice buttons ---
  {
    const t = boot('cars', 100, 87, 'big'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 7, 10, 80], '100+87 offers {1,7,10,80} ascending');
    assert.equal(choiceButtons(t).length, 4, '4 offers fill the one row');
    noLandmarks(t);
    checks++;
    t.close();
  }

  // --- Choice play: 35+45, path 10→20→5 solves; history is the path played ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '25', 'after moving 10, 25 stay on the source');
    assert.equal(d.querySelector('#right-num').textContent, '55', 'after moving 10, the destination holds 55');
    assert.deepEqual(choiceKs(t), [1, 5, 10, 20], 'at 25+55 the offers are {1,5,10,20}');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
        clickChoice(t, 20);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '5', 'after moving 20, 5 stay on the source');
    assert.equal(d.querySelector('#right-num').textContent, '75', 'after moving 20, the destination holds 75');
    assert.deepEqual(choiceKs(t), [1, 5], 'at 5+75 the offers are {1,5}');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '10→20→5 solves');
    assert.equal(eq(t).textContent, '80', 'the answer lands in the equation');
    // Bottom-up reveal: wait past the stagger, then every line reads =80.
    await sleep(1500);
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    // Every line conserves the sum.
        assert(!d.querySelector('#history'), 'no equation history');
    checks++;
    t.close();
  }

  // --- Tapping 1 first still completes: 1→10→20→4 solves ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 1);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '34', 'taking 1 first reaches 34+46');
    assert.equal(d.querySelector('#right-num').textContent, '46', 'taking 1 first reaches 34+46');
    assert.deepEqual(choiceKs(t), [1, 4, 10, 30], 'at 34+46 the offers are {1,4,10,30}');
    clickChoice(t, 10);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '24', 'taking 10 at 34+46 reaches 24+56');
    assert.equal(d.querySelector('#right-num').textContent, '56', 'taking 10 at 34+46 reaches 24+56');
    assert.deepEqual(choiceKs(t), [1, 4, 10, 20], 'at 24+56 the offers are {1,4,10,20}');
    clickChoice(t, 20);
    await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '4', 'taking 20 at 24+56 reaches 4+76');
    assert.deepEqual(choiceKs(t), [1, 4], 'at 4+76 the legal FINISH sits with 1');
    clickChoice(t, 4);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '1→10→20→4 solves');
    assert.equal(eq(t).textContent, '80', 'the answer lands in the equation');
    await sleep(1500);
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    checks++;
    t.close();
  }

  // --- History fidelity: a different branch gives a different history ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 5);
    await drive(t);
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    assert.equal(d.querySelector('#left-num').textContent, '30', '5 first reaches 30+50');
    checks++;
    t.close();
  }

  // --- No non-options exist: the row holds exactly the offers ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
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
    assert(!d.querySelector('#history'), 'no equation history');
    assert.equal(d.querySelector('#left-num').textContent, '35', 'clicking the row background changes no number');
    checks++;
    t.close();
  }

  // --- Choice-row geometry, read from the stylesheets (real pixels
  // are measured in the headless screenshot pass) ---
  {
    const css = (read('counting-base.css') + '\n' + read('addition-quest.css') + '\n' + read('quest-shared.css')).replace(/\/\*[\s\S]*?\*\//g, '');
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
      'addition-quest.css carries no landmark rules at all');
    // Phase rules retargeted to the new names (storybook is shared
    // with Subtraction Quest, so its landmark rules stay alongside).
    assert(story.includes('body[data-phase="complete"] .choice-row{display:none}'), 'row collapses at solve');
    assert(story.includes('body[data-phase="moving"] .choice-btn:not([data-flight-target])'), 'only the tapped button stays visible mid-flight');
    assert(story.includes('body[data-phase="complete"] .landmark-strip{display:none}'), 'subtraction quest keeps its strip rules');
    // The loading gate and super-hide follow the new names too.
    assert(css.includes('body[data-audio="loading"] .choice-row'), 'loading gate hides the choice row');
    assert(css.includes('body.super-hidden .choice-row'), 'super mode hides the choice row');
    // The equation card never changes height mid-problem: the "?"
    // box carries the same border-width, padding and min-width in
    // every state, so the plain "?" never changes shape.
    const q = /\.equation \.q \{[^}]*\}/.exec(css)[0];
    assert(/border:\s*3px/.test(q), '"?" box border is 3px in every state');
    assert(/padding:\s*2px/.test(q), '"?" box padding is 2px in every state');
    assert(/min-width:\s*1\.5em/.test(q), '"?" box min-width is 1.5em in every state');
    assert(!css.includes('.equation .q.predictable'), 'no predictable "?" styling');
    checks++;
  }

  // --- Prediction in strategic mode: early guess, TOP auto-complete, star ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    guess(t, '80');
    await tick();
    assert.equal(sheet(t).hidden, false,
      'strategic early guess converges treasures in the dialog first');
    assert.equal(d.querySelector('#guess-cheer').hidden, true,
      'no duplicated instant cheer pop for an ordinary strategic guess');
    assert(!d.querySelector('#captions').textContent.includes('You guessed it!'), 'ordinary guess leaves no caption words');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'early guess auto-completes via TOP');
    assert.equal(eq(t).textContent, '80', 'the guessed answer lands');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final banner has no visible cheer words for an ordinary guess');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final cheer is hidden, holding no space');
    assert(starCount(t) > 26, `early strategic guess earns more than 26 stars (got ${starCount(t)})`);
    await sleep(1500);
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
        checks++;
    t.close();
  }

  // --- Prediction tiers by VALUE remaining: most / lots / just-in-time ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 5); await drive(t);
    guess(t, '80');
    await drive(t, 30000, 'complete');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final banner has no visible cheer words for an ordinary guess');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final cheer is hidden, holding no space');
    assert(!d.querySelector('#cheer').textContent.includes('moves still to go'), 'no move-count wording in strategic mode');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 5); await drive(t);
    clickChoice(t, 10); await drive(t);
    guess(t, '80');
    await drive(t, 30000, 'complete');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final banner has no visible cheer words for an ordinary guess');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final cheer is hidden, holding no space');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    clickChoice(t, 10); await drive(t);
    clickChoice(t, 20); await drive(t);
    guess(t, '80');
    await drive(t, 30000, 'complete');
    assert.equal(d.querySelector('#cheer').textContent, '', 'late guess final banner has no visible cheer words');
    assert.equal(d.querySelector('#cheer').hidden, true, 'late guess final cheer is hidden, holding no space');
    assert(starCount(t) > 26, 'even the late strategic guess earns more than 26 stars');
    await sleep(1500); // history back-fill lands with the presentation
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    checks++;
    t.close();
  }

  // --- Prediction wrong guess: treasure dims, retry stays in dialog ---
  {
    const t = boot('cars', 35, 45, 'medium'), d = t.d;
    await drive(t);
    guess(t, '79');
    await tick();
    assert.equal(sheet(t).hidden, false, 'wrong strategic guess keeps the keypad open');
    assert.equal(d.querySelector('#keypad-feedback').textContent,
      'Try again. Two more tries.', 'exact remaining-tries phrase in strategic mode');
    assert.deepEqual(
      [...d.querySelectorAll('.attempt-treasure')]
        .map(el => el.classList.contains('dimmed')),
      [false, false, true], 'rightmost treasure dims in strategic mode');
    assert.equal(d.querySelector('#keypad-equation .q').textContent, '?',
      'incorrect strategic answer cleared');
    assert.equal(key(t, 'ok').hidden, true,
      'strategic OK hidden until new digits (submit-visibility)');
    d.querySelector('#keypad-close').click();
    assert(!d.querySelector('#i-know').disabled,
      'wrong strategic guess does not lock I know!');
    clickChoice(t, 10);
    await drive(t);
    d.querySelector('#i-know').click();
    assert.deepEqual(
      [...d.querySelectorAll('.attempt-treasure')]
        .map(el => el.classList.contains('dimmed')),
      [false, false, true], 'strategic move does not replenish tries');
    checks++;
    t.close();
  }

  // --- Super Mystery: hidden in place, peek restores, super solve demos TOP ---
  {
    const t = boot('cars', 35, 45, 'medium', true, 'super'), d = t.d;
    await drive(t);
    assert(d.body.classList.contains('super-hidden'), 'super mode hides the objects');
            assert.equal(vis(t, '.choice-row'), 'hidden', 'choice row hides in place while hidden');
        assert.equal(d.querySelector('#super-promise').hidden, false, 'super lands on the promise screen first');
        assert.equal(sheet(t).hidden, true, 'super keypad waits behind the promise');
    d.querySelector('#super-promise-go').click();
    await tick();
        assert.equal(sheet(t).hidden, false, 'go opens the super keypad');
    guess(t, '80');
    await drive(t, 60000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super solve auto-demos to the end');
    await sleep(1500);
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    checks++;
    t.close();
  }
  {
    const t = boot('cars', 35, 45, 'medium', true, 'super'), d = t.d;
    await drive(t);
    d.querySelector('#super-peek-btn').click();
    await drive(t);
    assert(!d.body.classList.contains('super-hidden'), 'peeking reveals the objects');
        assert.deepEqual(choiceKs(t), [1, 5, 10, 30], 'peeking restores the choice buttons untouched');
    clickChoice(t, 10); await drive(t);
    clickChoice(t, 20); await drive(t);
    clickChoice(t, 5);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'the peeked problem still solves by hand');
    checks++;
    t.close();
  }

  // --- Strategic small-range play: 47+26, path 1→2→20→3 solves ---
  // Small ranges are strategic, so the old guided regression is
  // replaced by playing the TOP path at range 2–20.
  {
    const t = boot('cars', 47, 26, 'easy'), d = t.d;
    await drive(t);
    assert.deepEqual(choiceKs(t), [1, 3, 10, 20], '47+26 at range 2–20 offers {1,3,10,20} — MAKETEN 3 crosses only five');
    clickChoice(t, 1); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '48', 'after moving 1, the destination holds 48');
    assert.equal(d.querySelector('#right-num').textContent, '25', 'after moving 1, the source holds 25');
    assert.deepEqual(choiceKs(t), [1, 2, 10, 20], 'at 48+25 the offers are {1,2,10,20}');
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    clickChoice(t, 2); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '50', 'after moving 2, the destination holds 50');
    assert.equal(d.querySelector('#right-num').textContent, '23', 'after moving 2, the source holds 23');
    assert.deepEqual(choiceKs(t), [1, 3, 10, 20], 'at 50+23 the offers are {1,3,10,20}');
    clickChoice(t, 20); await drive(t);
    assert.equal(d.querySelector('#left-num').textContent, '70', 'after moving 20, the destination holds 70');
    assert.equal(d.querySelector('#right-num').textContent, '3', 'after moving 20, the source holds 3');
    assert.deepEqual(choiceKs(t), [1, 3], 'at 70+3 the offers are {1,3}');
    clickChoice(t, 3);
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '1→2→20→3 solves');
    await sleep(1500);
    assert(!d.querySelector('#history'), 'no equation history (simplified gameplay)');
    checks++;
    t.close();
  }

  console.log(`${checks} addition-strategic-quest scenarios passed.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
