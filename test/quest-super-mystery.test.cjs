/* Super Mystery — DOM integration tests for both quests.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node quest-super-mystery.test.cjs
 * Covers, in both games and both themes: the celebration banner offers
 * a distinct Super Mystery button next to the unchanged New Mystery
 * button; starting one hides every countable thing (objects, panel
 * numbers, tens/ones captions, next-move chip, landmark strips) while
 * keeping the layout, opens the keypad by itself at the SAME
 * difficulty, and never leaks the answer; a correct guess without
 * peeking gets the instant SUPER cheer with treasure (not stars),
 * reveals the objects and auto-completes with the super final
 * celebration; a wrong guess stays gentle, keeps the keypad open,
 * never locks the "?", clears the typed digits, and after two wrong
 * guesses nudges Peek; peeking — keypad button or banner button —
 * reveals the objects and continues as an ordinary quest with every
 * normal prediction reward still available; theme switching while
 * hidden keeps the objects hidden; zero-move problems offer no
 * Super Mystery; and the Play games are untouched. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const tick = () => new Promise(setImmediate);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(game, theme, a, b) {
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test/${game}-quest.html?theme=${theme}&a=${a}&b=${b}`,
    runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document, pending = [];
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
  for (const f of [game + '-engine.js', game + '-layout.js', 'theme-switch.js', 'prediction-engine.js', game + '-quest.js']) w.eval(read(f));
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
function starText(t) { return [...t.d.querySelectorAll('.stars span')].map(s => s.textContent).join(''); }
function vis(t, sel) {
  const n = t.d.querySelector(sel);
  return n ? t.w.getComputedStyle(n).visibility : 'missing';
}
// Play the current problem by hand until it is solved.
async function solveByHand(t) {
  for (let i = 0; i < 30; i++) {
    await drive(t);
    if (t.d.body.dataset.phase === 'complete') return;
    t.d.querySelector('.landmark').click();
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
    assert(p.a >= 2 && p.a <= 20 && p.b >= 2 && p.b <= 20, `super uses the same easy difficulty (got ${p.a}+${p.b})`);
    assert(d.body.classList.contains('super-hidden'), 'body carries super-hidden');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden', 'cars are hidden');
    assert.equal(vis(t, '#left-num'), 'hidden', 'panel numbers are hidden');
    assert.equal(vis(t, '#left-cap'), 'hidden', 'tens/ones captions are hidden');
    assert.equal(vis(t, '.landmark-strip'), 'hidden', 'landmark strips are hidden');
    assert.equal(sheet(t).hidden, false, 'keypad opens by itself');
    assert.equal(d.querySelector('#keypad-title').textContent, 'Guess it in your head! 🌟', 'keypad says to guess in your head');
    assert(d.querySelector('#keypad-close').textContent.includes('Peek'), 'keypad close is Peek while hidden');
    assert.equal(d.querySelector('#super-peek').hidden, false, 'peek banner shows');
    assert(d.querySelector('#super-peek-line').textContent.includes('cars'), 'peek banner names the cars');
    assert.equal(eq(t).textContent, '?', 'equation still asks');
    assert(d.querySelector('.landmark').disabled, 'landmarks cannot move while hidden');
    // The correct guess: instant SUPER cheer with treasure, then reveal + auto-complete.
    guess(t, String(answer));
    await tick();
    const cheer = d.querySelector('#guess-cheer');
    assert.equal(cheer.hidden, false, 'super cheer is instant');
    assert(cheer.textContent.includes('SUPER'), 'cheer says SUPER');
    assert(cheer.textContent.includes('in your head'), 'cheer names thinking, not counting');
    assert(starCount(t) >= 52, `super instant celebration has at least 52 falling pieces (got ${starCount(t)})`);
    assert(starText(t).includes('💰'), 'super celebration is treasure, not just stars');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super auto-completes');
    assert(!d.body.classList.contains('super-hidden'), 'objects are revealed after a super guess');
    assert.equal(vis(t, '#left-grid .obj'), 'visible', 'objects are visible again');
    assert.equal(eq(t).textContent, String(answer), 'the guessed answer lands');
    assert(d.querySelector('#cheer').textContent.includes('in your head'), 'final cheer remembers it was in your head');
    assert.equal(d.querySelectorAll('#left-grid .obj').length + d.querySelectorAll('#right-grid .obj').length, answer, 'objects conserved through the super finish');
    assert(!d.querySelector('#super-mystery').hidden, 'Super Mystery is offered again after a super solve');
    assert(!d.querySelector('#new-mystery').hidden, 'New Mystery is offered again too');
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
    assert(!d.querySelector('.landmark').disabled, 'landmarks work after a peek');
    assert(!d.querySelector('#guess-invite').classList.contains('invite-hidden'), 'ordinary invite is back after a peek');
    // Guessing now is an ordinary prediction: warm words, stars but no treasure.
    guess(t, String(answer));
    await tick();
    assert(d.querySelector('#guess-cheer').textContent.includes('You guessed it!'), 'prediction cheer still works after a peek');
    assert(!d.querySelector('#guess-cheer').textContent.includes('SUPER'), 'a peeked problem earns the ordinary cheer, not the super one');
    assert(!starText(t).includes('💰'), 'a peeked problem earns stars, not treasure');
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
    assert(!d.querySelector('.landmark').disabled, 'landmarks work after a banner peek');
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem solves by hand');
    assert(!d.querySelector('#cheer').textContent.includes('in your head'), 'hand-solved peek is ordinary');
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

  // --- Zero-move problems offer no Super Mystery ---
  {
    const t = boot('addition', 'cars', 47, 0), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '47+0 solves itself');
    assert.equal(d.querySelector('#super-mystery').hidden, true, 'no Super Mystery when there was nothing to hide');
    assert(!d.querySelector('#new-mystery').hidden, 'New Mystery is still offered');
    checks++;
    t.close();
  }
  {
    const t = boot('cancellation', 'cars', 7, 0), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '7-0 solves itself');
    assert.equal(d.querySelector('#super-mystery').hidden, true, 'no Super Mystery for a zero-move subtraction');
    checks++;
    t.close();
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
    assert(css.includes('body.super-hidden .landmark-strip'), game + ': strips hide');
    assert(css.includes('.super-peek'), game + ': peek banner is styled');
    assert(css.includes('.keypad-feedback'), game + ': keypad feedback is styled');
    checks++;
  }

  console.log(`${checks} super-mystery scenarios passed.`);
})();
