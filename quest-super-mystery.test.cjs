/* Super Mystery — DOM integration tests for both quests.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node quest-super-mystery.test.cjs
 * Parent configuration is seeded as a v2 config (guided + free,
 * independent answers on, single-operation pinning, a range covering
 * the problem — the migrated Easy/Medium/Big band where one covers
 * it); each specific problem is an already-committed active exercise
 * with mode null, so the first-visit mode picker shows exactly as it
 * does on a real first visit, and URLs carry only the theme. The
 * strategic-moves modules are omitted, so play is guided one engine
 * move at a time, as this suite drives it. Power cadence is seeded
 * far away (dueIn) so no Power obligation interrupts a scenario.
 * Covers, in both games and both themes: the celebration banner offers
 * a distinct Super Mystery button next to the unchanged New Mystery
 * button; starting one hides every countable thing (objects, panel
 * numbers, tens/ones captions, next-move chip, landmark strips /
 * choice row) while
 * keeping the layout, opens the keypad by itself in the SAME
 * configured range, and never leaks the answer; a locked treasure chest
 * waits in the peek banner while the child thinks; a correct guess
 * without peeking opens the big chest on screen — lid swings, gold
 * light, treasure bursts OUT of the chest — with its own sound, and
 * the chest fades before the auto-demo checks the guess; a wrong
 * guess stays gentle, keeps the keypad open, never locks the "?",
 * clears the typed digits, and after two wrong guesses nudges Peek;
 * peeking — keypad button or banner button — reveals the objects and
 * continues as an ordinary quest with every normal prediction reward
 * still available and no chest at all; an ordinary (non-super)
 * correct guess never opens the chest; theme switching while
 * hidden keeps the objects hidden; a zero-move problem offers no
 * picker (it solved itself), though the settled banner still offers
 * Super Mystery for the NEXT problem; and the Play games are
 * untouched. v27 adds the
 * first-visit mode picker (See them / Treasure Chest, before the
 * problem is playable), a picked mode that sticks across New Mystery
 * with the banner offering the OTHER mode as the switch, and a staged
 * super win — gold wash, bigger chest, second burst, spilled pile —
 * with the extra beats skipped in reduced motion, where the win stays
 * exactly the old 30-piece burst + 26-piece wave. v28 makes the picker
 * the first paint: it is visible in the static HTML (no `hidden`) so
 * the game shell underneath never flashes first while the quest scripts
 * are still loading, and a tiny inline script applies the visit's theme
 * to it before first paint; the main script hides it on a pick, or when
 * a zero-move problem solved itself. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { seedQuest, seedParentConfig, installVirtualTime } = require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

// The migrated level bands; a problem no band covers (a zero operand)
// gets a plain range that covers it.
function rangeFor(a, b) {
  for (const range of [{ lower: 2, upper: 20 }, { lower: 10, upper: 50 }, { lower: 20, upper: 100 }]) {
    if (a >= range.lower && a <= range.upper && b >= range.lower && b <= range.upper) return range;
  }
  return { lower: 0, upper: Math.max(a, b) };
}

function boot(game, theme, a, b, range) {
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test/test/${game}-quest.html?theme=${theme}`,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion in tests
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read(game + '-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  w.__questProfile = 'default'; // the first-paint inline script's job
  seedQuest(w, {
    path: '/test/', quest: game, range: range || rangeFor(a, b),
    independentAnswers: true,
    active: { operation: game, a, b, mode: null }
  });
  for (const f of ['little-treasures.js', 'profiles.js', 'quest-range.js',
    'addition-engine.js', 'cancellation-engine.js', game + '-layout.js',
    ...(game === 'cancellation' ? ['cancellation-board.js'] : []),
    'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js',
    'pattern-victories.js', 'quest-progression.js', 'power-of-ten.js',
    'quest-celebration.js', game + '-quest.js']) w.eval(read(f));
  return { w, d, pending, vt, close: () => w.close() };
}

// Pump speech and real time until the game rests at ready/complete.
// A complete phase is only resting once the win presentation has
// been acknowledged and the banner buttons re-enable — until then
// New/Super Mystery are disabled and a click would do nothing.
async function drive(t, maxMs, want) {
  activeVt = t.vt;
  const limit = maxMs || 120000; // virtual ms bound, not wall time
  for (let elapsed = 0; elapsed < limit; elapsed += 100) {
    await sleep(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    const phase = t.d.body.dataset.phase;
    const resting = phase === 'ready' ||
      (phase === 'complete' && !t.d.querySelector('#new-mystery').disabled);
    if (want) { if (phase === want && resting && !t.pending.length) return phase; }
    else if (resting && !t.pending.length) return phase;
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
function chestCount(t) { return t.d.querySelectorAll('.chest-burst span').length; }
function chestEl(t) { return t.d.querySelector('#super-chest'); }
function starText(t) { return [...t.d.querySelectorAll('.stars span use')].map(u => u.getAttribute('href')).join(' '); }
function vis(t, sel) {
  const n = t.d.querySelector(sel);
  return n ? t.w.getComputedStyle(n).visibility : 'missing';
}
// Play the current problem by hand until it is solved.
async function solveByHand(t) {
  for (let i = 0; i < 30; i++) {
    await drive(t);
    if (t.d.body.dataset.phase === 'complete') return;
    t.d.querySelector('.landmark, .choice-btn').click();
  }
  throw Error('hand play did not finish: ' + t.d.body.dataset.phase);
}
// Read the current problem off the equation and solve it.
function problem(t) {
  const a = Number(t.d.querySelector('#eq-a').textContent);
  const b = Number(t.d.querySelector('#eq-b').textContent);
  return { a, b };
}
function answerFor(game, p) { return game === 'addition' ? p.a + p.b : p.a - p.b; }
// Solve by hand, tap Super Mystery, wait for the hidden problem.
async function startSuper(t, game) {
  await solveByHand(t);
  assert.equal(t.d.body.dataset.phase, 'complete', 'problem solves by hand first');
  const btn = t.d.querySelector('#super-mystery');
  assert(btn && !btn.hidden && !btn.disabled, 'Super Mystery is offered after a solve');
  btn.click();
  await drive(t);
  assert.equal(t.d.body.dataset.phase, 'ready', 'super problem is ready');
  const p = problem(t);
  return { p, answer: answerFor(game, p) };
}

(async () => {
  let checks = 0;

  // --- The banner: Super Mystery next to New Mystery, distinct ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await solveByHand(t);
    const nm = d.querySelector('#new-mystery');
    const sm = d.querySelector('#super-mystery');
    assert(!nm.hidden && !nm.disabled, 'New Mystery is still there');
    assert(!sm.hidden && !sm.disabled, 'Super Mystery is offered too');
    assert(d.querySelector('#normal-mystery').hidden, 'the Normal switch hides after a normal solve — there is nothing to switch back from');
    assert(sm.textContent.includes('Super Mystery'), 'super button names itself');
    assert.notEqual(sm.className, nm.className, 'super button is a different control');
    assert(read('addition-quest.css').includes('.super-mystery'), 'super button is styled');
    assert(read('addition-quest.css').includes('#7b2fbe'), 'super button is purple, not the pink New Mystery');
    assert(read('addition-quest.css').includes('super-pulse'), 'super button has its own pulse');
    // New Mystery still starts an ordinary problem.
    nm.click();
    await drive(t);
    assert(!d.body.classList.contains('super-hidden'), 'New Mystery is an ordinary problem');
    assert.equal(sheet(t).hidden, true, 'no keypad pops up on an ordinary problem');
    assert(!d.querySelector('#guess-invite').classList.contains('invite-hidden'), 'ordinary invite shows');
    checks++;
    t.close();
  }

  // --- Addition, cars: hidden, keypad open by itself, correct super guess ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    const { p, answer } = await startSuper(t, 'addition');
    assert(p.a >= 10 && p.a <= 50 && p.b >= 10 && p.b <= 50, `super draws from the same configured range (10–50, got ${p.a}+${p.b})`);
    assert(d.body.classList.contains('super-hidden'), 'body carries super-hidden');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden', 'cars are hidden');
    assert.equal(vis(t, '#left-num'), 'hidden', 'panel numbers are hidden');
    assert.equal(vis(t, '#left-cap'), 'hidden', 'tens/ones captions are hidden');
    assert.equal(vis(t, '.landmark-strip, .choice-row'), 'hidden', 'landmark strips / choice row are hidden');
    assert.equal(sheet(t).hidden, false, 'keypad opens by itself');
    assert.equal(d.querySelector('#keypad-title').textContent.trim(), 'Guess it in your head!', 'keypad says to guess in your head');
    assert(d.querySelector('#keypad-title use[href="#lt-celebrations-glowing-star"]'), 'glowing-star asset rides the title');
    assert(d.querySelector('#keypad-close').textContent.includes('Peek'), 'keypad close is Peek while hidden');
    assert.equal(d.querySelector('#super-peek').hidden, false, 'peek banner shows');
    assert(d.querySelector('#super-peek-line').textContent.includes('cars'), 'peek banner names the cars');
    // The locked chest is the promise while the child thinks.
    assert(d.querySelector('#super-peek-sub').textContent.includes('open the treasure'), 'peek banner promises the treasure');
    assert(d.querySelector('#super-chest-mini svg'), 'a locked chest waits in the peek banner');
    assert.equal(chestEl(t).hidden, true, 'the big chest stays shut until the guess');
    assert.equal(eq(t).textContent, '?', 'equation still asks');
    assert(d.querySelector('.landmark, .choice-btn').disabled, 'destinations cannot move while hidden');
    // The correct guess: instant SUPER cheer, and the chest opens —
    // lid, gold light, treasure bursting OUT of the chest, plus one
    // falling wave. The chest gets its own beat before the checking.
    guess(t, String(answer));
    await tick();
    const cheer = d.querySelector('#guess-cheer');
    assert.equal(cheer.hidden, false, 'super cheer is instant');
    assert(cheer.textContent.includes('SUPER'), 'cheer says SUPER');
    assert(cheer.classList.contains('super'), 'super cheer is the big one');
    assert.equal(cheer.querySelector('.guess-cheer-big').textContent.trim(), 'SUPER!', 'super headline is short and big');
    assert.equal(cheer.querySelectorAll('.guess-cheer-big use[href="#lt-celebrations-glowing-star"]').length, 2, 'glowing-star assets flank SUPER');
    assert(cheer.textContent.includes('in your head'), 'cheer names thinking, not counting');
    assert(cheer.textContent.includes('treasure chest is open'), 'cheer names the chest opening');
    assert.equal(chestEl(t).hidden, false, 'the big chest opens on a super guess');
    assert(chestEl(t).classList.contains('open'), 'the chest lid opens');
    assert(chestEl(t).querySelector('svg .chest-lid'), 'the chest has a lid to open');
    assert.equal(chestCount(t), 30, 'treasure bursts out of the chest (30 pieces)');
    // The staged beats are skipped in reduced motion (this suite runs
    // reduced): no second burst, no spill, no gold wash — the win is
    // exactly the old 30 + 26. The pile still rides inside the overlay.
    assert.equal(d.querySelectorAll('.chest-burst span').length, 30, 'no second burst in reduced motion');
    assert(!chestEl(t).classList.contains('spill'), 'no spill in reduced motion');
    assert.equal(d.querySelector('#super-flash').hidden, true, 'no gold wash in reduced motion');
    assert(chestEl(t).querySelector('.chest-pile'), 'the spilled pile rides inside the chest overlay');
    assert([...d.querySelectorAll('.chest-burst span')].every(s => s.style.getPropertyValue('--dx') && s.style.getPropertyValue('--dy')), 'every burst piece flies its own way from the chest');
    assert(starCount(t) >= 26, `the falling treasure wave is still there (got ${starCount(t)})`);
    assert(starCount(t) + chestCount(t) >= 52, 'the super win is still at least 52 pieces in total');
    assert(starText(t).includes('#lt-celebrations-money-bag'), 'super celebration is treasure, not just stars');
    assert.notEqual(t.d.body.dataset.phase, 'complete', 'the chest moment comes before the checking finishes');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super auto-completes');
    assert.equal(chestEl(t).hidden, true, 'the chest fades before the finish');
    assert(!d.body.classList.contains('super-hidden'), 'objects are revealed after a super guess');
    // Every surviving object is visible again — whichever side the
    // answer landed on (the other side is empty, so asking the left
    // grid alone is a coin flip on the random problem).
    assert([...d.querySelectorAll('#left-grid .obj, #right-grid .obj')].every(o => t.w.getComputedStyle(o).visibility === 'visible'), 'objects are visible again');
    assert.equal(eq(t).textContent, String(answer), 'the guessed answer lands');
    assert(d.querySelector('#cheer').textContent.includes('opened the treasure chest'), 'final cheer remembers the chest');
    assert.equal(d.querySelectorAll('#left-grid .obj').length + d.querySelectorAll('#right-grid .obj').length, answer, 'objects conserved through the super finish');
    // New Mystery IS the super-again button now (the mode sticks), so
    // the Super button hides and the Normal switch takes its place.
    assert(d.querySelector('#super-mystery').hidden, 'Super Mystery hides after a super solve — New Mystery is the super-again button');
    assert(!d.querySelector('#new-mystery').hidden, 'New Mystery is offered again too');
    const nm2 = d.querySelector('#normal-mystery');
    assert(!nm2.hidden && !nm2.disabled, 'the Normal switch is offered after a super solve');
    assert(nm2.textContent.includes('See them'), 'the Normal switch names what you will see');
    checks++;
    t.close();
  }

  // --- Subtraction, mermaids: wrong guesses, peek nudge, retry, super win ---
  {
    const t = boot('cancellation', 'mermaids', 84, 27), d = t.d;
    const { p, answer } = await startSuper(t, 'cancellation');
    assert(d.querySelector('#super-peek-line').textContent.includes('mermaids'), 'peek banner names the mermaids');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden', 'mermaids are hidden');
    assert.equal(vis(t, '.nextmove'), 'hidden', 'next-move chip is hidden while super');
    const wrong = String(answer === 0 ? 1 : answer - 1);
    guess(t, wrong);
    await tick();
    assert.equal(sheet(t).hidden, false, 'keypad stays open after a wrong super guess');
    assert(d.querySelector('#keypad-feedback').textContent.includes('Not quite'), 'wrong super guess is gentle, in words');
    assert(!d.querySelector('#keypad-feedback').textContent.includes(String(answer)), 'wrong guess never names the answer');
    assert(!eq(t).classList.contains('locked'), '"?" never locks in a super problem');
    assert.equal(display(t).textContent, '?', 'typed digits clear for a fresh try');
    assert.equal(chestEl(t).hidden, true, 'a wrong guess does not open the chest');
    assert.equal(chestCount(t), 0, 'no treasure bursts on a wrong guess');
    assert(!d.querySelector('#keypad-close').classList.contains('peek-nudge'), 'no nudge after one wrong guess');
    guess(t, wrong);
    await tick();
    assert(d.querySelector('#keypad-feedback').textContent.includes('Peek'), 'second wrong guess points at Peek');
    assert(d.querySelector('#keypad-close').classList.contains('peek-nudge'), 'Peek nudges after two wrong guesses');
    assert.equal(sheet(t).hidden, false, 'still not trapped after two wrong guesses');
    guess(t, String(answer));
    await tick();
    assert(d.querySelector('#guess-cheer').textContent.includes('SUPER'), 'retry can still win the super prize');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super retry completes');
    assert.equal(eq(t).textContent, String(answer), 'right answer lands after the retry');
    assert(d.querySelector('#cheer').textContent.includes('in your head'), 'final cheer is the super one');
    checks++;
    t.close();
  }

  // --- Peek from the keypad: ordinary quest again, prediction rewards kept ---
  {
    const t = boot('addition', 'mermaids', 47, 26), d = t.d;
    const { p, answer } = await startSuper(t, 'addition');
    assert(d.querySelector('#keypad-close').textContent.includes('Peek'), 'keypad close is Peek');
    d.querySelector('#keypad-close').click();
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'peeking reveals the objects');
    assert.equal(sheet(t).hidden, true, 'keypad closes on a peek');
    assert.equal(d.querySelector('#super-peek').hidden, true, 'peek banner goes away');
    assert.equal(vis(t, '#left-grid .obj'), 'visible', 'objects are visible after a peek');
    assert(!d.querySelector('.landmark, .choice-btn').disabled, 'destinations work after a peek');
    assert(!d.querySelector('#guess-invite').classList.contains('invite-hidden'), 'ordinary invite is back after a peek');
    // Guessing now is an ordinary prediction: warm words, stars but no treasure.
    guess(t, String(answer));
    await tick();
    assert(d.querySelector('#guess-cheer').textContent.includes('You guessed it!'), 'prediction cheer still works after a peek');
    assert(!d.querySelector('#guess-cheer').textContent.includes('SUPER'), 'a peeked problem earns the ordinary cheer, not the super one');
    assert(!starText(t).includes('#lt-celebrations-money-bag'), 'a peeked problem earns stars, not treasure');
    assert.equal(chestEl(t).hidden, true, 'peeking never opens the chest');
    assert.equal(chestCount(t), 0, 'no chest burst after a peek');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem completes');
    assert(!d.querySelector('#cheer').textContent.includes('in your head'), 'peeked finish is an ordinary finish');
    checks++;
    t.close();
  }

  // --- Peek from the banner after closing the keypad; play by hand ---
  {
    const t = boot('cancellation', 'cars', 30, 12), d = t.d;
    const { answer } = await startSuper(t, 'cancellation');
    t.d.dispatchEvent(new t.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    assert.equal(sheet(t).hidden, true, 'Escape closes the keypad without peeking');
    assert(d.body.classList.contains('super-hidden'), 'objects stay hidden after Escape');
    assert.equal(d.querySelector('#super-peek').hidden, false, 'peek banner is the way back after Escape');
    d.querySelector('#super-peek-btn').click();
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'banner Peek reveals the objects');
    assert(!d.querySelector('.landmark, .choice-btn').disabled, 'destinations work after a banner peek');
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem solves by hand');
    assert(!d.querySelector('#cheer').textContent.includes('in your head'), 'hand-solved peek is ordinary');
    checks++;
    t.close();
  }

  // --- An ordinary correct guess never opens the chest ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    const answer = answerFor('addition', problem(t));
    guess(t, String(answer));
    await tick();
    assert(d.querySelector('#guess-cheer').textContent.includes('You guessed it!'), 'ordinary guess cheers');
    assert.equal(chestEl(t).hidden, true, 'an ordinary guess leaves the chest shut');
    assert.equal(chestCount(t), 0, 'no chest burst for an ordinary guess');
    assert(!starText(t).includes('#lt-celebrations-money-bag'), 'an ordinary guess earns stars, not treasure');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'ordinary guessed problem completes');
    assert(!d.querySelector('#cheer').textContent.includes('treasure chest'), 'ordinary finish never mentions the chest');
    checks++;
    t.close();
  }

  // --- Theme switch while hidden keeps the objects hidden ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await startSuper(t, 'addition');
    d.querySelector('.theme-pill:not([aria-pressed="true"])').click();
    await tick();
    assert(d.body.classList.contains('super-hidden'), 'objects stay hidden across a theme switch');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden', 'objects still hidden in the new theme');
    assert(d.querySelector('#super-peek-line').textContent.includes('mermaids'), 'peek banner follows the new theme');
    d.querySelector('#super-peek-btn').click();
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'peek still works after a theme switch');
    checks++;
    t.close();
  }

  // --- Zero-move problems: no picker, Super offered for the next one ---
  // The picker starts VISIBLE in the static HTML (v28 first paint), so
  // the hidden assertion below proves init hides it when the problem
  // solved itself — it used to pass trivially, when it started hidden.
  // The banner buttons are for the NEXT problem, so once the win
  // presentation settles the pattern choices replan and Super Mystery
  // (the chest choice) is offered again — there was nothing to hide
  // in the solved problem, but the next one can still be super. The
  // ranges keep both pattern categories attainable so the fork plans.
  {
    const t = boot('addition', 'cars', 47, 0, { lower: 0, upper: 50 }), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '47+0 solves itself');
    assert.equal(d.querySelector('#mode-picker').hidden, true, 'no mode picker when the problem solved itself');
    assert(!d.querySelector('#new-mystery').hidden, 'New Mystery is still offered');
    assert(!d.querySelector('#super-mystery').hidden && !d.querySelector('#super-mystery').disabled,
      'Super Mystery is offered for the next problem after a zero-move solve');
    checks++;
    t.close();
  }
  {
    const t = boot('cancellation', 'cars', 7, 0, { lower: 0, upper: 20 }), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '7-0 solves itself');
    assert.equal(d.querySelector('#mode-picker').hidden, true, 'no mode picker when the subtraction solved itself');
    assert(!d.querySelector('#super-mystery').hidden && !d.querySelector('#super-mystery').disabled,
      'Super Mystery is offered for the next problem after a zero-move subtraction');
    checks++;
    t.close();
  }

  // --- The mode picker: first screen of the visit, both choices ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    const picker = d.querySelector('#mode-picker');
    assert.equal(picker.hidden, false, 'the picker is the first screen');
    assert(d.querySelector('#mode-picker-title').textContent.includes('How do you want to play'), 'picker asks how to play');
    assert(d.querySelector('#mode-normal-name').textContent.includes('See the cars'), 'normal choice names the cars');
    assert(d.querySelector('#mode-super').textContent.includes('Treasure Chest'), 'super choice names the chest');
    assert(d.querySelector('#mode-chest-mini svg'), 'the chest is the draw on the picker');
    // Normal: an ordinary problem, no keypad popping up.
    d.querySelector('#mode-normal').click();
    await tick();
    assert.equal(picker.hidden, true, 'picking closes the picker');
    assert(!d.body.classList.contains('super-hidden'), 'normal choice is an ordinary problem');
    assert.equal(sheet(t).hidden, true, 'no keypad pops up on a normal choice');
    assert(!d.querySelector('#guess-invite').classList.contains('invite-hidden'), 'ordinary invite shows');
    checks++;
    t.close();
  }
  {
    const t = boot('addition', 'mermaids', 47, 26), d = t.d;
    await drive(t);
    // The picker follows the theme: mermaids, not cars.
    assert(d.querySelector('#mode-normal-name').textContent.includes('See the mermaids'), 'picker follows the theme');
    d.querySelector('#mode-super').click();
    await tick();
    assert.equal(d.querySelector('#mode-picker').hidden, true, 'picking super closes the picker');
    assert(d.body.classList.contains('super-hidden'), 'super choice hides the objects from the start');
    assert.equal(sheet(t).hidden, false, 'super choice opens the keypad by itself');
    assert(d.querySelector('#super-peek-sub').textContent.includes('open the treasure'), 'super choice promises the treasure');
    assert(d.querySelector('#super-chest-mini svg'), 'locked chest waits while thinking');
    // A wrong guess from the picker path is gentle and never opens it.
    const p = problem(t), answer = answerFor('addition', p);
    guess(t, String(answer === 0 ? 1 : answer - 1));
    await tick();
    assert.equal(sheet(t).hidden, false, 'keypad stays open after a wrong picker-super guess');
    assert.equal(chestEl(t).hidden, true, 'a wrong guess does not open the chest');
    guess(t, String(answer));
    await tick();
    assert.equal(chestEl(t).hidden, false, 'the right guess opens the chest');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'picker-super problem completes');
    checks++;
    t.close();
  }

  // --- The picked mode sticks across New Mystery; the banner switches it ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    d.querySelector('#mode-super').click();
    await tick();
    let p = problem(t);
    guess(t, String(answerFor('addition', p)));
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'picker-super solve completes');
    // New Mystery keeps the mode: the next problem is super again.
    d.querySelector('#new-mystery').click();
    await drive(t);
    assert(d.body.classList.contains('super-hidden'), 'New Mystery keeps super mode');
    assert.equal(sheet(t).hidden, false, 'keypad opens by itself on the kept mode');
    p = problem(t);
    guess(t, String(answerFor('addition', p)));
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'kept-mode super solve completes');
    // The Normal switch is the way back: one tap, ordinary problem.
    assert(!d.querySelector('#normal-mystery').hidden, 'Normal switch is offered after a kept-mode super solve');
    d.querySelector('#normal-mystery').click();
    await drive(t);
    assert(!d.body.classList.contains('super-hidden'), 'Normal switch gives an ordinary problem');
    assert.equal(sheet(t).hidden, true, 'no keypad pops up after switching back');
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', 'switched-back problem solves by hand');
    assert(d.querySelector('#super-mystery') && !d.querySelector('#super-mystery').hidden, 'Super Mystery is offered again after switching back');
    checks++;
    t.close();
  }

  // --- A peeked super solve offers the Normal switch, not Super again ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    const { answer } = await startSuper(t, 'addition');
    d.querySelector('#keypad-close').click(); // peek
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'peeking reveals the objects');
    guess(t, String(answer));
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem completes');
    assert(!d.querySelector('#cheer').textContent.includes('in your head'), 'peeked finish is ordinary');
    // The visit mode is still super (peeking is per-problem help), so
    // the banner offers the way back, not another Super button.
    assert(d.querySelector('#super-mystery').hidden, 'no Super button after a peeked super solve');
    assert(!d.querySelector('#normal-mystery').hidden, 'Normal switch is offered after a peeked super solve');
    checks++;
    t.close();
  }

  // --- First paint: the picker is up before any quest script runs ---
  // Only the inline first-paint script runs here (jsdom never loads
  // the external scripts without resources:'usable'), so this is the
  // page exactly as it first paints: picker visible, theme applied,
  // and no countable objects in the DOM yet. The parent config is
  // seeded in beforeParse, as a real visit would already have it in
  // localStorage: with independent answers on the picker paints;
  // with them off (the new general default) it must never flash.
  for (const game of ['addition', 'cancellation']) {
    const key = game === 'addition' ? 'aq-theme' : 'cq-theme';
    const firstPaint = (url, storedTheme, independentAnswers = true) => new JSDOM(read(game + '-quest.html'), {
      url,
      runScripts: 'dangerously',
      beforeParse(window) {
        if (storedTheme) window.localStorage.setItem(key, storedTheme);
        seedParentConfig(window, {
          path: '/test/', quest: game, range: { lower: 10, upper: 50 },
          independentAnswers
        });
      },
    });
    {
      const dom = firstPaint(`https://example.test/test/${game}-quest.html?theme=mermaids`);
      const d = dom.window.document;
      assert.equal(d.querySelector('#mode-picker').hidden, false, game + ': picker visible before quest scripts load');
      assert.equal(d.body.dataset.theme, 'mermaids', game + ': first-paint theme follows ?theme=');
      assert(d.querySelector('#mode-normal-name').textContent.includes('See the mermaids'), game + ': first-paint picker names the mermaids');
      assert.equal(d.querySelector('#left-grid').children.length, 0, game + ': no objects exist before the quest script runs');
      dom.window.close();
      checks++;
    }
    {
      const dom = firstPaint(`https://example.test/test/${game}-quest.html`, 'mermaids');
      const d = dom.window.document;
      assert.equal(d.body.dataset.theme, 'mermaids', game + ': first-paint theme follows the stored theme');
      assert(d.querySelector('#mode-normal-name').textContent.includes('See the mermaids'), game + ': stored-theme picker names the mermaids');
      dom.window.close();
      checks++;
    }
    {
      const dom = firstPaint(`https://example.test/test/${game}-quest.html?theme=bogus`, 'bogus');
      const d = dom.window.document;
      assert.equal(d.body.dataset.theme, 'cars', game + ': unknown theme falls back to cars on first paint');
      assert(d.querySelector('#mode-normal-name').textContent.includes('See the cars'), game + ': fallback picker names the cars');
      dom.window.close();
      checks++;
    }
    {
      const dom = firstPaint(`https://example.test/test/${game}-quest.html?theme=mermaids`, null, false);
      const d = dom.window.document;
      assert.equal(d.querySelector('#mode-picker').hidden, true, game + ': independent answers off hides the picker before first paint');
      assert.equal(d.querySelector('#guess-invite').hidden, true, game + ': independent answers off hides the guess invite before first paint');
      dom.window.close();
      checks++;
    }
  }

  // --- Play games are untouched by Super Mystery ---
  for (const f of ['game.js', 'cancellation-garage.js']) {
    assert(!read(f).includes('super-hidden'), f + ' has no super-hidden');
    assert(!read(f).includes('Super Mystery'), f + ' has no Super Mystery');
    checks++;
  }
  // --- Both quest stylesheets carry the hiding rules ---
  for (const game of ['addition', 'cancellation']) {
    const css = read(game + '-quest.css');
    assert(css.includes('body.super-hidden .grid .obj'), game + ': objects hide');
    assert(css.includes('body.super-hidden .bignum'), game + ': panel numbers hide');
    assert(css.includes('body.super-hidden .choice-row'), game + ': strips / row hide');
    assert(css.includes('.super-peek'), game + ': peek banner is styled');
    assert(css.includes('.keypad-feedback'), game + ': keypad feedback is styled');
    assert(css.includes('.super-chest-overlay'), game + ': big chest overlay is styled');
    assert(css.includes('.chest-lid'), game + ': chest lid opens');
    assert(css.includes('.super-chest-mini'), game + ': locked mini chest is styled');
    assert(css.includes('.chest-burst'), game + ': chest burst is styled');
    const html = read(game + '-quest.html');
    assert(html.includes('id="super-chest"'), game + ': chest overlay exists');
    assert(html.includes('id="super-chest-mini"'), game + ': mini chest exists');
    assert(html.includes('open the treasure'), game + ': peek banner promises the treasure');
    // First paint (v28): the picker carries no `hidden` in the static
    // HTML, and the inline script applies the visit's stored theme.
    assert(html.includes('<div class="mode-picker" id="mode-picker">'), game + ': picker is visible in the static HTML');
    assert(!html.includes('id="mode-picker" hidden'), game + ': picker is not hidden in the static HTML');
    assert(html.includes('First-paint theme'), game + ': first-paint theme script present');
    assert(html.includes(game === 'addition' ? 'aq-theme' : 'cq-theme'), game + ': first-paint script reads the stored theme');
    const js = read(game + '-quest.js');
    assert(js.includes('CHEST_SVG'), game + ': chest art is defined');
    assert(js.includes('treasureSound'), game + ': super win has its own sound');
    checks++;
  }

  console.log(`${checks} super-mystery scenarios passed.`);
})();
