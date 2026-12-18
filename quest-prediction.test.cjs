/* Answer prediction — DOM integration tests for both quests.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node quest-prediction.test.cjs
 * Parent configuration is seeded as a v2 config (guided + free,
 * independent answers on, single-operation pinning, a range covering
 * the problem — the migrated Easy/Medium/Big band where one covers
 * it); each specific problem is an already-committed active exercise
 * whose mode is already picked ('normal', so no mode picker), and
 * URLs carry only the theme. The strategic-moves modules are
 * omitted, so play is guided one engine move at a time, as this
 * suite drives it. Power cadence is seeded far away (dueIn) so no
 * Power obligation interrupts a prediction scenario.
 * Covers, in both games and both themes: the "?" opens a keypad, the
 * keypad builds a number (digits, backspace, three-digit cap, empty
 * confirm does nothing, dismiss closes it), a correct guess flies into
 * the equation and auto-completes with a SCALED celebration (more stars
 * and warmer words than a normal finish, most of all for an early
 * guess), a wrong guess is gentle, names no answer and reopens only
 * after one ordinary move, zero-move problems offer no guess, zero is
 * a guessable answer, three-digit sums work, landmarks still work
 * after a prediction, and nothing on the page leaks the answer before
 * it is established (badge, captions, next-move chip).
 * v2 (Matt's play-test): the "?" is unmissable (visible invite pill at
 * the start of a problem, gone after the first move or guess, back on a
 * new problem), a correct guess celebrates INSTANTLY on screen before
 * the moves start, and the auto-completion that follows is voice-free
 * and fast while ordinary landmark play still counts out loud.
 * v3 (Matt's polish): the "?" bounce is calmer (2s, peak 1.07, no
 * tilt) and the finger sits inside the box, low on its right side —
 * right of the dot, under the hook, pointing at the button centre.
 * v4 (Matt's polish): the invite is plain instruction text, not a
 * button-like pill — the "?" is the only tappable guess control —
 * and the finger is nudged a few px further right (right: 0, 16px)
 * so its thumb sits clear of the "?" with a small gap.
 * v5 (Matt's polish): the whole guess control is tappable — the
 * invite line itself (underline only, no pill) and a margin around
 * the "?" box both open the keypad; the invite's off-axis point-up
 * icon is gone (the in-box finger does the job). */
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

// The migrated level bands; a problem no band covers (a zero operand)
// gets a plain range that covers it.
function rangeFor(a, b) {
  for (const range of [{ lower: 2, upper: 20 }, { lower: 10, upper: 50 }, { lower: 20, upper: 100 }]) {
    if (a >= range.lower && a <= range.upper && b >= range.lower && b <= range.upper) return range;
  }
  return { lower: 0, upper: Math.max(a, b) };
}

function boot(game, theme, a, b) {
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
    path: '/test/', quest: game, range: rangeFor(a, b),
    independentAnswers: true,
    active: { operation: game, a, b, mode: 'normal' }
  });
  for (const f of ['little-treasures.js', 'profiles.js', 'quest-range.js',
    'addition-engine.js', 'cancellation-engine.js', game + '-layout.js',
    ...(game === 'cancellation' ? ['cancellation-board.js'] : []),
    'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js',
    'pattern-victories.js', 'quest-progression.js', 'power-of-ten.js',
    'quest-celebration.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', game + '-quest.js']) w.eval(read(f));
  return { w, d, pending, vt, close: () => w.close() };
}

// Pump speech and virtual time until the game rests at ready/complete.
// want='complete' waits past the resting-ready beat between a correct
// guess and its auto-completion (the game sits at 'ready' for ~250ms
// while the guess celebration shows, before the moves start).
// A complete phase is only resting once the win presentation has
// been acknowledged and the banner buttons re-enable — until then
// New Mystery is disabled and a click would do nothing.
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
function guess(t, str) { eq(t).click(); type(t, str); key(t, 'ok').click(); }
function starCount(t) { return t.d.querySelectorAll('.stars span').length; }

(async () => {
  let checks = 0;

  // --- Addition 47+26, cars: no leak, keypad, early correct guess ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    const answer = 73;
    assert(!d.body.textContent.includes(String(answer)), 'nothing on the page leaks 73 before it is established');
    assert.equal(d.querySelector('#total-badge').textContent, 'Total stays the same', 'badge keeps conservation, drops the number');
    assert(eq(t).getAttribute('role') === 'button', '"?" is a control');
    assert(eq(t).classList.contains('predictable'), '"?" is tappable at the start');
    assert.equal(eq(t).textContent, '?', 'equation still asks');
    // Dismiss: the keypad opens and closes without disturbing the game.
    eq(t).click();
    assert.equal(sheet(t).hidden, false, 'keypad opens from the "?"');
    assert.equal(display(t).textContent, '?', 'display starts empty');
    assert.equal(key(t, 'ok').disabled, true, 'empty guess cannot be confirmed');
    assert.equal(d.querySelector('#keypad-equation').textContent, '47 + 26 = ?', 'keypad shows the problem, not the answer');
    type(t, '7'); type(t, '3');
    assert.equal(display(t).textContent, '73', 'digits build the number');
    key(t, 'back').click();
    assert.equal(display(t).textContent, '7', 'backspace deletes');
    key(t, '3').click();
    t.d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'dismiss closes the keypad');
    assert.equal(t.d.body.dataset.phase, 'ready', 'game is still ready after dismissing');
    assert.equal(eq(t).textContent, '?', 'dismissing guesses nothing');
    // The real guess: correct, before any move.
    guess(t, '73');
    assert.equal(sheet(t).hidden, true, 'keypad closes on a guess');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'auto-completion finishes the problem');
    assert.equal(eq(t).textContent, '73', 'the guessed answer ends up in the equation');
    assert(d.querySelector('#cheer').textContent.includes('47 + 26 = 73'), 'cheer names the solved equation');
    assert(d.querySelector('#cheer').textContent.includes('before moving anything'), 'earliest guess gets the earliest cheer');
    assert(starCount(t) > 26, `early guess earns more than the normal 26 stars (got ${starCount(t)})`);
    assert.equal(d.querySelector('#celebrate-banner').hidden, false, 'banner shows only at the end');
    assert.equal(d.querySelectorAll('#left-grid .obj').length + d.querySelectorAll('#right-grid .obj').length, 73, 'objects conserved through auto-completion');
    assert.equal(d.querySelector('#left-num').textContent, '73', 'the bigger panel holds the answer');
    // Landmarks still work on the next problem. A fresh problem is
    // random, and a landmark move may legitimately solve it (then the
    // phase is 'complete', not 'ready'), so retry with a new problem
    // until a landmark move leaves the game ready.
    let landmarkReady = false;
    for (let attempt = 0; attempt < 5 && !landmarkReady; attempt++) {
      d.querySelector('#new-mystery').click();
      await drive(t);
      assert.equal(t.d.body.dataset.phase, 'ready', 'a new problem starts after a predicted one');
      assert.equal(eq(t).textContent, '?', 'the new problem asks again');
      d.querySelector('.choice-btn').click();
      assert.equal(t.d.body.dataset.phase, 'moving', 'landmarks still move after a prediction');
      await drive(t);
      landmarkReady = t.d.body.dataset.phase === 'ready';
    }
    assert.equal(landmarkReady, true, 'the landmark move completes');
    checks++;
    t.close();
  }

  // --- Addition 47+26: wrong guess, locked until one move, then right ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    guess(t, '72');
    assert(d.querySelector('#captions').textContent.includes('Not quite'), 'wrong guess is gentle');
    assert(!d.querySelector('#captions').textContent.includes('73'), 'wrong guess never names the answer');
    assert(t.pending.some(u => u.text.includes('Not quite')), 'wrong guess is SPOKEN, not just captioned — the caption bar is visually hidden');
    assert.equal(eq(t).textContent, '?', 'a wrong guess does not enter the equation');
    assert.equal(t.d.body.dataset.phase, 'ready', 'game stays ready after a wrong guess');
    assert(eq(t).classList.contains('locked'), '"?" dims after a wrong guess');
    eq(t).click();
    assert.equal(sheet(t).hidden, true, '"?" does not reopen until a move is done');
    assert(d.querySelector('#captions').textContent.includes('Move one more'), 'tapping a locked "?" says what to do');
    d.querySelector('.choice-btn').click();
    assert.equal(t.pending.length, 0, 'the next move cancels the spoken line instead of talking over the count');
    await drive(t);
    assert(!eq(t).classList.contains('locked'), 'one ordinary move reopens guessing');
    assert(eq(t).classList.contains('predictable'), '"?" is tappable again');
    guess(t, '73');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'the second guess completes the problem');
    assert.equal(eq(t).textContent, '73', 'the right answer lands after the retry');
    checks++;
    t.close();
  }

  // --- Addition 12+3: late guess still feels rewarding; keypad cap ---
  {
    const t = boot('addition', 'cars', 12, 3), d = t.d;
    await drive(t);
    // Three-digit cap: four typed digits keep only the first three.
    eq(t).click();
    type(t, '1234');
    assert.equal(display(t).textContent, '123', 'keypad caps at three digits');
    t.d.querySelector('#keypad-close').click();
    // Two of the three moves by hand, then guess on the last one.
    d.querySelector('.choice-btn').click(); await drive(t);
    d.querySelector('.choice-btn').click(); await drive(t);
    guess(t, '15');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'late guess still auto-completes');
    assert(d.querySelector('#cheer').textContent.includes('just in time'), 'late guess still gets warm words');
    assert(starCount(t) > 26, `even the last-move guess earns more than 26 stars (got ${starCount(t)})`);
    checks++;
    t.close();
  }

  // --- Addition 99+99: three-digit sum, zero-move problems offer no guess ---
  {
    const t = boot('addition', 'cars', 99, 99), d = t.d;
    await drive(t);
    guess(t, '198');
    await drive(t, 60000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '99+99 auto-completes');
    assert.equal(eq(t).textContent, '198', 'three-digit answer lands in the equation');
    checks++;
    t.close();
  }
  {
    const t = boot('addition', 'cars', 47, 0), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '47+0 solves itself');
    assert.equal(eq(t).textContent, '47', 'zero-move answer is already there');
    eq(t).click();
    assert.equal(sheet(t).hidden, true, 'no keypad on a solved problem');
    checks++;
    t.close();
  }

  // --- Subtraction 84-27, mermaids: no leak, early correct guess ---
  {
    const t = boot('cancellation', 'mermaids', 84, 27), d = t.d;
    await drive(t);
    assert(!d.body.textContent.includes('57'), 'nothing on the page leaks 57 before it is established');
    assert(d.querySelector('#next-chip').textContent.includes('one ten'), 'next-move chip names the step, not the answer');
    assert(eq(t).classList.contains('predictable'), 'mermaid "?" is tappable too');
    guess(t, '57');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'subtraction auto-completes');
    assert.equal(eq(t).textContent, '57', 'the guessed difference lands in the equation');
    assert(d.querySelector('#cheer').textContent.includes('84 − 27 = 57'), 'cheer names the solved subtraction');
    assert(d.querySelector('#cheer').textContent.includes('before moving anything'), 'early subtraction guess gets the early cheer');
    assert(starCount(t) > 26, `early subtraction guess earns more than 26 stars (got ${starCount(t)})`);
    assert.equal(d.querySelector('#left-num').textContent, '57', 'the surviving panel holds the answer');
    checks++;
    t.close();
  }

  // --- Subtraction 5-5: zero is a guessable answer; 7-0 offers no guess ---
  {
    const t = boot('cancellation', 'cars', 5, 5), d = t.d;
    await drive(t);
    guess(t, '0');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', '5-5 auto-completes on a zero guess');
    assert.equal(eq(t).textContent, '0', 'zero lands in the equation');
    checks++;
    t.close();
  }
  {
    const t = boot('cancellation', 'cars', 7, 0), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '7-0 solves itself');
    eq(t).click();
    assert.equal(sheet(t).hidden, true, 'no keypad on a zero-move subtraction');
    checks++;
    t.close();
  }

  // --- Subtraction 30-12, cars: wrong guess, then a move, then right ---
  {
    const t = boot('cancellation', 'cars', 30, 12), d = t.d;
    await drive(t);
    guess(t, '19');
    assert(d.querySelector('#captions').textContent.includes('Not quite'), 'subtraction wrong guess is gentle');
    assert(!d.querySelector('#captions').textContent.includes('18'), 'subtraction wrong guess never names the answer');
    assert(t.pending.some(u => u.text.includes('Not quite')), 'subtraction wrong guess is spoken too');
    assert(eq(t).classList.contains('locked'), 'subtraction "?" locks after a wrong guess');
    d.querySelector('.choice-btn').click();
    assert.equal(t.pending.length, 0, 'the next cancel silences the spoken line');
    await drive(t);
    assert(eq(t).classList.contains('predictable'), 'subtraction "?" reopens after one cancel');
    guess(t, '18');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'subtraction retry completes');
    assert.equal(eq(t).textContent, '18', 'the right difference lands after the retry');
    checks++;
    t.close();
  }


  // --- v2: the "?" is unmissable — invite pill, then gone, then back ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    const invite = d.querySelector('#guess-invite');
    assert(invite, 'visible guess invite exists');
    assert(invite.textContent.includes('Tap the'), 'invite says to tap in plain words');
    assert(!invite.classList.contains('invite-hidden'), 'invite shows at the start of a problem');
    assert(invite.classList.contains('invite-active'), 'shown invite is part of the guess control');
    assert.equal(invite.getAttribute('aria-hidden'), 'true', 'invite stays aria-hidden (the "?" is the accessible control)');
    assert(!invite.hasAttribute('tabindex'), 'invite takes no tab stop');
    // Tapping the invite itself opens the keypad, same as the "?".
    invite.click();
    assert.equal(sheet(t).hidden, false, 'invite tap opens the keypad at step 0');
    d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'keypad dismisses after invite tap');
    assert(read('addition-quest.css').includes('q-bounce'), '"?" has the bounce animation');
    assert(read('addition-quest.css').includes('.guess-invite'), 'invite pill is styled');
    assert(read('addition-quest.css').includes('guess-cheer-pop'), 'instant cheer pop is styled');
    // One ordinary move and the invite is done — no nagging.
    d.querySelector('.choice-btn').click();
    await drive(t);
    assert(invite.classList.contains('invite-hidden'), 'invite goes away after the first move');
    assert(!invite.classList.contains('invite-active'), 'hidden invite is no longer part of the control');
    invite.click();
    assert.equal(sheet(t).hidden, true, 'hidden invite tap opens nothing');
    // Finish by hand, then a new problem brings the invite back.
    while (t.d.body.dataset.phase !== 'complete') { d.querySelector('.choice-btn').click(); await drive(t); }
    d.querySelector('#new-mystery').click();
    await drive(t);
    assert(!invite.classList.contains('invite-hidden'), 'invite is back on a new problem');
    assert(invite.classList.contains('invite-active'), 'invite is tappable again on a new problem');
    checks++;
    t.close();
  }
  {
    // A wrong guess hides the invite too (the "?" is locked, not inviting).
    const t = boot('cancellation', 'mermaids', 84, 27), d = t.d;
    await drive(t);
    const invite = d.querySelector('#guess-invite');
    assert(!invite.classList.contains('invite-hidden'), 'mermaid invite shows at the start');
    assert(invite.classList.contains('invite-active'), 'subtraction invite is part of the guess control');
    invite.click();
    assert.equal(sheet(t).hidden, false, 'subtraction invite tap opens the keypad at step 0');
    d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'subtraction keypad dismisses after invite tap');
    guess(t, '56');
    assert(invite.classList.contains('invite-hidden'), 'invite hides after a wrong guess');
    assert(!invite.classList.contains('invite-active'), 'invite deactivates after a wrong guess');
    assert(eq(t).classList.contains('locked'), 'locked "?" stays visibly locked');
    checks++;
    t.close();
  }

  // --- v2: a correct guess celebrates INSTANTLY, on screen, before the moves ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    // Count every spoken utterance from here on: the auto-play that
    // follows a correct guess must not speak at all.
    let speaks = 0;
    const origSpeak = t.w.speechSynthesis.speak;
    t.w.speechSynthesis.speak = u => { speaks++; origSpeak(u); };
    guess(t, '73');
    await tick();
    const cheer = d.querySelector('#guess-cheer');
    assert.equal(cheer.hidden, false, 'big cheer is on screen the moment ✓ is tapped');
    assert(cheer.textContent.includes('You guessed it!'), 'cheer says the win at once');
    assert(cheer.textContent.includes('Before moving anything'), 'early-guess cheer names how much was left');
    assert(starCount(t) > 26, `instant celebration already has more than 26 stars (got ${starCount(t)})`);
    assert.equal(t.d.body.dataset.phase === 'complete', false, 'the moves have not finished yet — the cheer came first');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'voice-free auto-play still finishes');
    assert.equal(speaks, 0, `auto-play after a correct guess speaks nothing (heard ${speaks} utterances)`);
    assert.equal(cheer.hidden, true, 'instant cheer hands over to the final banner');
    assert.equal(eq(t).textContent, '73', 'answer still lands after the fast finish');
    // Source-level: the auto-demo phase table really is collapsed —
    // 440 ms flights, faster than the 600 ms manual direct arc, never
    // the old 150 ms strobe.
    const aqSrc = read('addition-quest.js');
    assert(aqSrc.includes('auto: { signal: 0, telegraph: 140, direct: 440, directTen: 440, directHundred: 440, regroupHold: 140, settle: 140, rollStepMin: 16 }'), 'addition auto flights are 440ms');
    assert(aqSrc.includes('normal: { signal: 260, telegraph: 300, direct: 600, directTen: 700, directHundred: 900, regroupHold: 240, settle: 300, rollStepMin: 50 }'), 'addition manual flights are slower than auto');
    assert(read('addition-quest.js').includes('silentAuto || document.hidden'), 'addition auto-play has the voice-free guard');
    assert(read('addition-quest.js').includes('setTimeout(hideGuessCheer, isSuper ? 2400 : 1800)'), 'cheer steps aside by itself so the moves stay visible');
    checks++;
    t.close();
  }
  {
    // Same for subtraction, and ordinary choice-button play still speaks.
    const t = boot('cancellation', 'cars', 84, 27), d = t.d;
    await drive(t);
    let speaks = 0;
    const origSpeak = t.w.speechSynthesis.speak;
    t.w.speechSynthesis.speak = u => { speaks++; origSpeak(u); };
    guess(t, '57');
    await tick();
    assert.equal(d.querySelector('#guess-cheer').hidden, false, 'subtraction cheer is instant too');
    await drive(t, 30000, 'complete');
    assert.equal(speaks, 0, `subtraction auto-play speaks nothing (heard ${speaks})`);
    // Source-level: the auto-demo phase table really is collapsed —
    // 460 ms flights, faster than the 660 ms manual flight, never the
    // old 160 ms strobe.
    const cqSrc = read('cancellation-quest.js');
    assert(cqSrc.includes('auto: { signal: 0, telegraph: 140, flight: 460, pairHold: 140, settle: 140 }'), 'subtraction auto flights are 460ms');
    assert(cqSrc.includes('normal: { signal: 280, telegraph: 300, flight: 610, pairHold: 250, settle: 300 }'), 'subtraction manual flights are slower than auto');
    assert(read('cancellation-quest.js').includes('silentAuto || document.hidden'), 'subtraction auto-play has the voice-free guard');
    assert(read('cancellation-quest.js').includes('setTimeout(hideGuessCheer, isSuper ? 2400 : 1800)'), 'subtraction cheer steps aside by itself too');
    // A fresh problem, played by hand, still counts out loud.
    d.querySelector('#new-mystery').click();
    await drive(t);
    speaks = 0;
    d.querySelector('.choice-btn').click();
    await drive(t);
    assert(speaks > 0, `ordinary choice-button play still speaks (heard ${speaks})`);
    checks++;
    t.close();
  }

  // --- v3: calmer "?" bounce, finger inside the box by the dot ---
  for (const game of ['addition', 'cancellation']) {
    const css = read(game + '-quest.css');
    // Bounce: gentle 2s swell to 1.07, no rock/tilt, no 1.18 peak.
    assert(css.includes('animation: q-bounce 2s ease-in-out infinite'), game + ': "?" bounce is a slow 2s loop');
    const bounce = css.split('\n').find(l => l.startsWith('@keyframes q-bounce'));
    assert(bounce, game + ': q-bounce keyframes exist');
    assert(bounce.includes('scale(1.07)'), game + ': bounce peaks at 1.07, not 1.18');
    assert(!bounce.includes('rotate'), game + ': bounce has no rock/tilt');
    assert(!bounce.includes('scale(1.18)'), game + ': old aggressive 1.18 peak is gone');
    // Finger: inside the box, low on the right — right of the dot,
    // under the hook — not up in the top-right corner above the "?".
    // Note: the reduced-motion block also has a ::after rule (animation:
    // none) — take the one that actually draws the finger.
    const finger = (css.match(/\.equation \.q\.predictable::after \{[^}]*\}/g) || [])
      .find(r => r.includes('point-up.svg'));
    assert(finger, game + ': finger rule exists');
    assert(finger.includes('right: 0'), game + ': finger sits at the right edge of the "?" box, clear of the dot');
    assert(finger.includes('bottom: 1px'), game + ': finger sits low in the box, under the hook');
    assert(finger.includes('width: 18px'), game + ': finger is small enough not to cover the dot');
    assert(!finger.includes('left: calc(100%'), game + ': finger is no longer hanging off the top-right corner');
    assert(!finger.includes('top: -16px'), game + ': finger is no longer above the "?"');
    assert(css.includes('animation: q-point 2s ease-in-out infinite'), game + ': finger bob matches the calmer 2s loop');
    const point = css.split('\n').find(l => l.startsWith('@keyframes q-point'));
    assert(point && point.includes('translateY(2px)'), game + ': finger bob is a subtle 2px, not 4px');
    checks++;
  }

  // --- v5: invite is part of the guess control, underline only ---
  for (const game of ['addition', 'cancellation']) {
    const css = read(game + '-quest.css');
    // No yellow background, no border, no radius, no pill — the
    // invite and the "?" read as ONE control, not two buttons.
    const invite = (css.match(/\.guess-invite \{[^}]*\}/g) || [])
      .find(r => r.includes('font-size'));
    assert(invite, game + ': invite rule exists');
    assert(invite.includes('background: none'), game + ': invite has no yellow background');
    assert(invite.includes('border: none'), game + ': invite has no button border');
    assert(invite.includes('box-shadow: none'), game + ': invite has no button shadow');
    assert(!invite.includes('#ffe066'), game + ': invite yellow is gone');
    assert(!invite.includes('#f2b705'), game + ': invite gold border is gone');
    assert(invite.includes('pointer-events: none'), game + ': invite base state cannot be tapped');
    const active = (css.match(/\.guess-invite\.invite-active \{[^}]*\}/g) || [])[0] || '';
    assert(active.includes('pointer-events: auto'), game + ': shown invite is tappable');
    assert(active.includes('cursor: pointer'), game + ': shown invite has the pointer cursor');
    assert(active.includes('padding: 5px 12px'), game + ': shown invite pads its tap area');
    assert(active.includes('margin: -3px auto -1px'), game + ': padding offset by margins, block height unchanged');
    assert(active.includes('box-shadow: inset 0 -2px 0 rgba(242, 183, 5, .45)'),
      game + ': shown invite carries only a gold underline');
    const qHit = (css.match(/\.equation \.q\.predictable::before \{[^}]*\}/g) || [])[0] || '';
    assert(qHit.includes('inset: -6px -4px'), game + ': "?" hit area extends past its border');
    assert(!css.includes('.equation .q::before'), game + ': hit extension only while predictable');
    assert(invite.includes('color: var(--soft-ink)'), game + ': invite is calm dark text');
    // Finger (v4 nudge): right edge of the box, smaller, clear of the dot.
    const finger = (css.match(/\.equation \.q\.predictable::after \{[^}]*\}/g) || [])
      .find(r => r.includes('point-up.svg'));
    assert(finger, game + ': finger rule exists');
    assert(!finger.includes('right: 2px'), game + ': old finger offset (right: 2px) is gone');
    assert(!finger.includes('font-size: 18px'), game + ': old finger size (18px) is gone');
    checks++;
  }

  console.log(`${checks} quest-prediction scenarios passed.`);
})();
