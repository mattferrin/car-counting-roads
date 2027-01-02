/* Answer prediction — DOM integration tests for both quests.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node quest-prediction.test.cjs
 * Parent configuration is seeded as a v2 config (guided + free,
 * independent answers on, single-operation pinning, a range covering
 * the problem — the migrated Easy/Medium/Big band where one covers
 * it); each specific problem is an already-committed active exercise
 * in normal mode (direct entry, no mode picker), and
 * URLs carry only the theme. The strategic-moves modules are
 * omitted, so play is guided one engine move at a time, as this
 * suite drives it. Power cadence is seeded far away (dueIn) so no
 * Power obligation interrupts a prediction scenario.
 * Covers, in both games and both themes: the "?" opens a keypad, the
 * keypad builds a number (digits, backspace, three-digit cap, empty
 * confirm does nothing, dismiss closes it), a correct guess flies into
 * the equation and auto-completes with a SCALED celebration (more stars
 * and warmer words than a normal finish, most of all for an early
 * guess), a wrong guess dims one of three attempt treasures
 * right-to-left, keeps the keypad, clears the entered answer at
 * once (equation back to ?, OK disabled), speaks the
 * exact remaining-tries phrase from a recorded canonical clip,
 * exhaustion hides the keypad behind an emphasised Back, Back
 * removes I know! until a successful move replenishes three
 * same-type treasures, zero-move problems offer no guess, zero is
 * a guessable answer, three-digit sums work, landmarks still work
 * after a prediction, and nothing on the page leaks the answer before
 * it is established (badge, captions, next-move chip).
 * v2 (Matt's play-test): the "?" is unmissable (visible invite pill at
 * the start of a problem, gone after the first move or guess, back on a
 * new problem), a correct guess celebrates INSTANTLY in the dialog
 * (remaining treasures converge on the answer) before the moves
 * start, and the auto-completion that follows is voice-free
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
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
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
  installCanonicalAudio(w, pending);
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
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'quest-celebration.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js']) w.eval(read(f));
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
    /* The star burst lives 2.6s while the reward sequence and
     * celebration stage now run after it; record the peak. */
    t.maxStars = Math.max(t.maxStars || 0,
      t.d.querySelectorAll('.stars span').length);
    const phase = t.d.body.dataset.phase;
    const review = t.d.querySelector('#review-next');
    const resting = phase === 'ready' ||
      (phase === 'complete' && (!t.d.querySelector('#new-mystery').disabled ||
        (review && !review.hidden && !review.disabled)));
    if (want) { if (phase === want && resting && !t.pending.length) return phase; }
    else if (resting && !t.pending.length) return phase;
  }
  throw Error('Quest failed to settle: ' + t.d.body.dataset.phase);
}
/* Explicit arithmetic-review transition: Next enters the
 * pattern-only view where stamp/Super choices become selectable. */
function advanceReview(t) {
  const r = t.d.querySelector('#review-next');
  if (r && !r.hidden && !r.disabled) { r.click(); return true; }
  return false;
}
function eq(t) { return t.d.querySelector('#eq-q'); }
function sheet(t) { return t.d.querySelector('#keypad-sheet'); }
function display(t) { return t.d.querySelector('#keypad-equation .q'); }
function key(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function type(t, str) { for (const ch of str) key(t, ch).click(); }
function guess(t, str) { t.d.querySelector('#i-know').click(); type(t, str); key(t, 'ok').click(); }
function treasures(t) { return [...t.d.querySelectorAll('.attempt-treasure')]; }
function dimmed(t) { return treasures(t).map(el => el.classList.contains('dimmed')); }
function treasureArt(t) {
  return treasures(t).map(el => el.querySelector('use')?.getAttribute('href'));
}
function phrase(t) { return t.d.querySelector('#keypad-feedback').textContent; }
function starCount(t) {
  return Math.max(t.maxStars || 0,
    t.d.querySelectorAll('.stars span').length);
}

(async () => {
  let checks = 0;

  // --- Addition 47+26, cars: no leak, keypad, early correct guess ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    const answer = 73;
    assert(!d.body.textContent.includes(String(answer)), 'nothing on the page leaks 73 before it is established');
    assert.equal(d.querySelector('#total-badge').textContent, 'Total stays the same', 'badge keeps conservation, drops the number');
    assert(!eq(t).getAttribute('role') && !eq(t).hasAttribute('tabindex'), '"?" is a plain placeholder, not a control');
    assert(!eq(t).classList.contains('predictable'), '"?" never renders as a tap target');
    assert.equal(eq(t).textContent, '?', 'equation still asks');
    // The "?" itself does nothing; I know! opens the keypad.
    eq(t).click();
    assert.equal(sheet(t).hidden, true, 'tapping the "?" does nothing');
    d.querySelector('#i-know').click();
    assert.equal(sheet(t).hidden, false, 'keypad opens from I know!');
    assert.equal(treasures(t).length, 3, 'three attempt treasures shown');
    assert.deepEqual(dimmed(t), [false, false, false], 'all treasures start coloured');
    assert.equal(new Set(treasureArt(t)).size, 1, 'the three treasures are identical');
    assert.equal(d.querySelector('#attempt-treasures').getAttribute('aria-label'),
      '3 tries left', 'attempt state is labelled for screen readers');
    assert.equal(display(t).textContent, '?', 'display starts empty');
    assert.equal(key(t, 'ok').hidden, true, 'empty guess cannot be confirmed — the confirm is absent, never disabled (submit-visibility)');
    assert.equal(key(t, 'ok').disabled, false, 'the confirm is never disabled');
    assert.equal(d.querySelector('#keypad-equation').textContent.replace(/\s/g, ''), '47+26=?', 'keypad shows the problem, not the answer');
    type(t, '7'); type(t, '3');
    assert.equal(display(t).textContent, '73', 'digits build the number');
    key(t, 'back').click();
    assert.equal(display(t).textContent, '7', 'backspace deletes');
    key(t, '3').click();
    t.d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'dismiss closes the keypad');
    assert.equal(t.d.body.dataset.phase, 'ready', 'game is still ready after dismissing');
    assert.equal(eq(t).textContent, '?', 'dismissing guesses nothing');
    // Reopening preserves the unsubmitted entered answer; submit it as-is.
    d.querySelector('#i-know').click();
    assert.equal(display(t).textContent, '73', 'reopening preserves the entered answer');
    key(t, 'ok').click();
    assert.equal(sheet(t).hidden, false,
      'correct answer is celebrated in the dialog first (treasures converge)');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'auto-completion finishes the problem');
    assert.equal(eq(t).textContent, '73', 'the guessed answer ends up in the equation');
    assert(!d.querySelector('#cheer').textContent.includes('You did it!'), 'no You did it cheer');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final banner has no visible cheer words for an ordinary guess');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final cheer is hidden, holding no space');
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
      advanceReview(t); d.querySelector('#new-mystery').click();
      await drive(t);
      assert.equal(t.d.body.dataset.phase, 'ready', 'a new problem starts after a predicted one');
      assert.equal(eq(t).textContent, '?', 'the new problem asks again');
      if (t.d.body.classList.contains('super-hidden')) {
        // The rotation's Super cannot move landmarks while
        // hidden; Peek reveals it and play continues ordinarily.
        t.d.querySelector('#super-peek-btn').click();
        await drive(t);
      }
      d.querySelector('.choice-btn').click();
      assert.equal(t.d.body.dataset.phase, 'moving', 'landmarks still move after a prediction');
      await drive(t);
      landmarkReady = t.d.body.dataset.phase === 'ready';
    }
    assert.equal(landmarkReady, true, 'the landmark move completes');
    checks++;
    t.close();
  }

  // --- Addition 47+26: wrong guess dims a treasure, retry in dialog ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    guess(t, '72');
    await tick();
    assert.equal(sheet(t).hidden, false, 'keypad stays open after a wrong guess');
    assert.equal(display(t).textContent, '?', 'incorrect submission clears the answer');
    assert.equal(key(t, 'ok').hidden, true, 'OK hidden until new digits after clearing');
    assert.equal(phrase(t), 'Try again. Two more tries.', 'exact first-wrong phrase visible');
    assert(!phrase(t).includes('73'), 'wrong guess never names the answer');
    assert.deepEqual(dimmed(t), [false, false, true], 'rightmost treasure dims first');
    assert.equal(d.querySelector('#attempt-treasures').getAttribute('aria-label'),
      '2 tries left', 'remaining tries labelled');
    assert(t.pending.some(u => u.text === 'audio/girl/try-again-two.mp3'),
      'recorded canonical clip speaks the phrase, not device speech');
    assert(d.querySelector('.attempt-phrase').classList.contains('attempt-speaking'),
      'whole phrase highlights while the clip plays');
    assert.equal(eq(t).textContent, '?', 'a wrong guess does not enter the equation');
    assert.equal(t.d.body.dataset.phase, 'ready', 'game stays ready after a wrong guess');
    const art = treasureArt(t);
    const heardBefore = t.pending.length;
    key(t, 'ok').click();
    assert.deepEqual(dimmed(t), [false, false, true],
      'duplicate OK on the same answer spends no try');
    assert.equal(t.pending.length, heardBefore, 'duplicate OK does not replay feedback');
    // Back and reopen: same treasures, same count, same answer.
    d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'Back dismisses the dialog');
    assert(!d.querySelector('#i-know').disabled,
      'I know! does not lock after a wrong guess');
    assert(!d.querySelector('.attempt-phrase').classList.contains('attempt-speaking'),
      'Back cancels the phrase highlight');
    d.querySelector('#i-know').click();
    assert.deepEqual(treasureArt(t), art, 'reopening does not reroll the treasure');
    assert.deepEqual(dimmed(t), [false, false, true], 'reopening does not replenish tries');
    assert.equal(display(t).textContent, '?', 'reopening shows the cleared entry, never the wrong answer');
    assert.equal(key(t, 'ok').hidden, true, 'reopened cleared entry keeps OK hidden');
    // An ordinary move neither replenishes nor dims; then correct
    // with two treasures remaining.
    d.querySelector('#keypad-close').click();
    d.querySelector('.choice-btn').click();
    await drive(t);
    d.querySelector('#i-know').click();
    assert.deepEqual(dimmed(t), [false, false, true], 'moving does not replenish tries');
    assert.equal(display(t).textContent, '?', 'moving does not resurrect the wrong answer');
    type(t, '73');
    assert.equal(display(t).textContent, '73', 'a fresh answer can be entered after clearing');
    assert.equal(key(t, 'ok').hidden, false, 'OK returns with new digits');
    assert.equal(key(t, 'ok').disabled, false, 'OK is never disabled');
    key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'correct with two remaining completes');
    assert.equal(eq(t).textContent, '73', 'the right answer lands after the retry');
    checks++;
    t.close();
  }

  // --- Exhaustion, both operations: Back removes I know! until a
  //     successful move replenishes three same-type treasures ---
  for (const [game, theme, a, b, wrongs, answer] of [
    ['addition', 'cars', 47, 26, ['72', '71', '70'], '73'],
    ['cancellation', 'cars', 30, 12, ['19', '17', '16'], '18'],
  ]) {
    const t = boot(game, theme, a, b), d = t.d;
    await drive(t);
    guess(t, wrongs[0]);
    assert.equal(phrase(t), 'Try again. Two more tries.', game + ': first phrase');
    assert.equal(display(t).textContent, '?', game + ': first wrong answer cleared');
    assert.equal(key(t, 'ok').hidden, true, game + ': OK hidden after first clearing');
    type(t, wrongs[1]); key(t, 'ok').click();
    assert.equal(phrase(t), 'Try again. One more try.', game + ': second phrase');
    assert.deepEqual(dimmed(t), [false, true, true], game + ': dimming moves left');
    assert.equal(display(t).textContent, '?', game + ': second wrong answer cleared');
    assert.equal(key(t, 'ok').hidden, true, game + ': OK hidden after second clearing');
    type(t, wrongs[2]); key(t, 'ok').click();
    await tick();
    assert.equal(phrase(t), "Let’s look again.", game + ': exhaustion phrase');
    assert.deepEqual(dimmed(t), [true, true, true], game + ': all treasures dimmed');
    assert.equal(display(t).textContent, '?', game + ': exhausted dialog shows ?, not the wrong answer');
    assert.equal(d.querySelector('.keypad-grid').hidden, true,
      game + ': keypad hidden at exhaustion, not disabled');
    assert(d.querySelector('#keypad-close').classList.contains('attempt-back-emphasis'),
      game + ': Back is emphasised at exhaustion');
    assert(t.pending.some(u => u.text.endsWith('/look-again.mp3')),
      game + ': exhaustion clip is canonical recorded speech');
    await sleep(5000); await tick();
    assert.equal(sheet(t).hidden, false, game + ': exhausted dialog never auto-dismisses');
    const exhaustedArt = treasureArt(t);
    d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, game + ': Back fully dismisses');
    assert.equal(d.querySelector('#i-know').hidden, true,
      game + ': I know! is removed after exhausted Back, not just disabled');
    assert.equal(d.querySelector('#route-text').hidden, false,
      game + ': "Any tap is good." remains (no move made yet)');
    assert.equal(d.querySelector('#route-step').hidden, false,
      game + ': action line remains');
    assert(d.querySelector('#route-step').textContent.includes('Any tap is good.'),
      game + ': step route still named');
    // Blocked taps restore nothing: hidden I know! and the ? itself.
    d.querySelector('#i-know').click(); eq(t).click(); await tick();
    assert.equal(sheet(t).hidden, true,
      game + ': no way to reopen the exhausted dialog');
    assert.equal(d.querySelector('#i-know').hidden, true,
      game + ': blocked tap does not restore I know!');
    // One successful mathematical move: I know! returns usable,
    // replenished to three coloured treasures of the same type.
    d.querySelector('.choice-btn').click(); await drive(t);
    assert.notEqual(t.d.body.dataset.phase, 'complete',
      game + ': first supported move does not solve yet');
    assert.equal(d.querySelector('#i-know').hidden, false,
      game + ': I know! returns after a successful move');
    assert.equal(d.querySelector('#i-know').disabled, false,
      game + ': returned I know! is usable');
    assert.equal(d.querySelector('#route-text').hidden, false,
      game + ': "Any tap is good." stays after the successful move (reassurance, not instruction — Matt, 2026-12-27 22:53; #186 pin reversed)');
    d.querySelector('#i-know').click();
    assert.equal(sheet(t).hidden, false, game + ': replenished keypad opens');
    assert.deepEqual(dimmed(t), [false, false, false],
      game + ': three coloured treasures again');
    assert.deepEqual(treasureArt(t), exhaustedArt,
      game + ': same treasure type, no reroll');
    assert.equal(display(t).textContent, '?', game + ': replenished entry is ?');
    assert.equal(phrase(t), '', game + ': no stale exhaustion phrase');
    if (game === 'addition') {
      type(t, answer); key(t, 'ok').click();
      await drive(t, 30000, 'complete');
      assert.equal(eq(t).textContent, answer,
        game + ': correct submission works after replenishment');
    } else {
      d.querySelector('#keypad-close').click();
      while (t.d.body.dataset.phase !== 'complete') {
        d.querySelector('.choice-btn').click(); await drive(t);
      }
      assert.equal(eq(t).textContent, answer,
        game + ': supported moves still complete after replenishment');
    }
    checks++;
    t.close();
  }

  // --- Addition 12+3: late guess still feels rewarding; keypad cap ---
  {
    const t = boot('addition', 'cars', 12, 3), d = t.d;
    await drive(t);
    // Three-digit cap: four typed digits keep only the first three.
    d.querySelector('#i-know').click();
    type(t, '1234');
    assert.equal(display(t).textContent, '123', 'keypad caps at three digits');
    t.d.querySelector('#keypad-close').click();
    // Two of the three moves by hand, then guess on the last one.
    // The typed 123 is still there to edit away first.
    d.querySelector('.choice-btn').click(); await drive(t);
    d.querySelector('.choice-btn').click(); await drive(t);
    d.querySelector('#i-know').click();
    assert.equal(display(t).textContent, '123', 'typed value survives moves and reopening');
    key(t, 'back').click(); key(t, 'back').click(); key(t, 'back').click();
    type(t, '15'); key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'late guess still auto-completes');
    assert.equal(d.querySelector('#cheer').textContent, '', 'late guess final banner has no visible cheer words');
    assert.equal(d.querySelector('#cheer').hidden, true, 'late guess final cheer is hidden, holding no space');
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
    assert(!d.querySelector('#i-know').disabled, 'mermaid I know! is available too');
    guess(t, '57');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'subtraction auto-completes');
    assert.equal(eq(t).textContent, '57', 'the guessed difference lands in the equation');
    assert(!d.querySelector('#cheer').textContent.includes('You did it!'), 'no You did it cheer');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final banner has no visible cheer words for an ordinary guess');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final cheer is hidden, holding no space');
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

  // --- Subtraction 30-12: two wrong, then correct with one remaining ---
  {
    const t = boot('cancellation', 'cars', 30, 12), d = t.d;
    await drive(t);
    guess(t, '19');
    await tick();
    assert.equal(sheet(t).hidden, false, 'subtraction keypad stays open after a wrong guess');
    assert.equal(phrase(t), 'Try again. Two more tries.', 'subtraction first phrase exact');
    assert(!phrase(t).includes('18'), 'subtraction wrong guess never names the answer');
    assert(t.pending.some(u => u.text === 'audio/girl/try-again-two.mp3'),
      'subtraction feedback is the recorded canonical clip');
    assert.deepEqual(dimmed(t), [false, false, true], 'subtraction dims rightmost first');
    assert.equal(display(t).textContent, '?', 'subtraction first wrong answer cleared');
    assert.equal(key(t, 'ok').hidden, true, 'subtraction OK hidden after clearing');
    type(t, '17'); key(t, 'ok').click();
    assert.equal(phrase(t), 'Try again. One more try.', 'subtraction second phrase exact');
    assert.deepEqual(dimmed(t), [false, true, true], 'subtraction dimming moves left');
    assert.equal(display(t).textContent, '?', 'subtraction second wrong answer cleared');
    type(t, '18'); key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'correct with one remaining completes');
    assert.equal(eq(t).textContent, '18', 'the right difference lands after retries');
    checks++;
    t.close();
  }

  // --- Simplified: no guess invite; I know! opens the keypad, "?" is plain ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    assert(!d.querySelector('#guess-invite'), 'no guess invite element');
    assert(!d.querySelector('#history'), 'no equation history element');
    eq(t).click();
    assert.equal(sheet(t).hidden, true, '"?" tap does nothing at step 0');
    d.querySelector('#i-know').click();
    assert.equal(sheet(t).hidden, false, 'I know! opens the keypad at step 0');
    d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'keypad dismisses');
    assert(!read('addition-quest.css').includes('q-bounce'), '"?" has no bounce animation');
    assert(!read('addition-quest.css').includes('.guess-invite'), 'no invite styling');
    assert(read('quest-shared.css').includes('guess-cheer-pop'), 'instant cheer pop is styled');
    d.querySelector('.choice-btn').click();
    await drive(t);
    assert(!d.querySelector('#history'), 'no history after a move either');
    while (t.d.body.dataset.phase !== 'complete') { d.querySelector('.choice-btn').click(); await drive(t); }
    advanceReview(t); d.querySelector('#new-mystery').click();
    await drive(t);
    assert(!d.querySelector('#guess-invite'), 'still no invite on a new problem');
    checks++;
    t.close();
  }
  {
    // A wrong guess keeps the dialog open (no invite to hide).
    const t = boot('cancellation', 'mermaids', 84, 27), d = t.d;
    await drive(t);
    assert(!d.querySelector('#guess-invite'), 'subtraction: no guess invite element');
    eq(t).click();
    assert.equal(sheet(t).hidden, true, 'subtraction "?" tap does nothing');
    d.querySelector('#i-know').click();
    assert.equal(sheet(t).hidden, false, 'subtraction I know! opens the keypad at step 0');
    d.querySelector('#keypad-close').click();
    assert.equal(sheet(t).hidden, true, 'subtraction keypad dismisses');
    guess(t, '56');
    assert.equal(sheet(t).hidden, false, 'wrong guess keeps the keypad open');
    d.querySelector('#keypad-close').click();
    assert(!d.querySelector('#i-know').disabled, 'I know! is not locked by a wrong guess');
    checks++;
    t.close();
  }

  // --- A correct guess celebrates instantly in the dialog, before the moves ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    // Count everything heard from here on (recorded clips and the
    // spoken line alike): auto-play after a correct guess is silent.
    const heard = [];
    const origPush = t.pending.push.bind(t.pending);
    t.pending.push = (...items) => {
      heard.push(...items.map((u) => u.text));
      return origPush(...items);
    };
    guess(t, '73');
    await tick();
    const cheer = d.querySelector('#guess-cheer');
    assert.equal(sheet(t).hidden, false,
      'dialog stays open while remaining treasures converge on the answer');
    assert.deepEqual(dimmed(t), [false, false, false],
      'all three treasures take part when none were spent');
    assert.equal(cheer.hidden, true,
      'no duplicated instant cheer pop on top of the convergence');
    assert(!d.querySelector('#captions').textContent.includes('You guessed it!'), 'ordinary guess leaves no caption words');
    assert.equal(t.d.body.dataset.phase === 'complete', false, 'the moves have not finished yet — the celebration came first');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'voice-free auto-play still finishes');
    /* Nothing auto-continues on any finish (2027-01-02
     * amendment): the visit — and its opening-song attempt —
     * waits for the child's tap on the standing review Next. */
    advanceReview(t);
    for (let i = 0; i < 100 && !heard.includes('audio/lets-find-out-why-a-major.mp3'); i++) {
      await sleep(100); const u = t.pending.shift(); if (u) u.onend(); await tick();
    }
    assert.deepEqual(heard,
      ['audio/girl/victory-got-it.mp3', 'audio/boy/victory-answer-is.mp3', 'seventy-three',
       'audio/look-again.mp3', 'audio/lets-find-out-why-a-major.mp3'],
      'auto-play counting is silent; victory narration sounds, then the celebration song (Look Again) at the final celebration — and, one post-win screen (2027-01-02), the pattern visit\u2019s opening song is attempted when the child\u2019s Next tap lands the selection on the standing win screen');
    assert.equal(cheer.hidden, true, 'ordinary guess never shows the old cheer pop');
    assert(starCount(t) > 26, `final victory still bursts scaled stars (got ${starCount(t)})`);
    assert.equal(eq(t).textContent, '73', 'answer still lands after the fast finish');
    // Source-level: the auto-demo phase table really is collapsed —
    // 660 ms flights, faster than the 900 ms manual direct arc, never
    // the old 150 ms strobe.
    const aqSrc = read('addition-quest.js');
    assert(aqSrc.includes('auto: { signal: 0, telegraph: 140, direct: 660, directTen: 660, directHundred: 660, regroupHold: 140, settle: 140, rollStepMin: 16 }'), 'addition auto flights are 660ms');
    assert(aqSrc.includes('normal: { signal: 260, telegraph: 300, direct: 900, directTen: 1050, directHundred: 1350, regroupHold: 240, settle: 300, rollStepMin: 50 }'), 'addition manual flights are slower than auto');
    assert(read('quest-counting.js').includes('getSilentAuto() || document.hidden'), 'addition auto-play has the voice-free guard (speakCountWord single-source in quest-counting.js, slice 9)');
    assert(read('quest-chest.js').includes('setTimeout(hideGuessCheer, 2400)'), 'Super cheer steps aside by itself so the moves stay visible (single-source in quest-chest.js, slice 7)');
    checks++;
    t.close();
  }
  {
    // Same for subtraction, and ordinary choice-button play still speaks.
    const t = boot('cancellation', 'cars', 84, 27), d = t.d;
    await drive(t);
    let speaks = 0;
    const origPush = t.pending.push.bind(t.pending);
    t.pending.push = (...items) => { speaks += items.length; return origPush(...items); };
    guess(t, '57');
    await tick();
    assert.equal(sheet(t).hidden, false,
      'subtraction dialog stays open for the treasure convergence');
    assert.equal(d.querySelector('#guess-cheer').hidden, true,
      'subtraction ordinary guess has no duplicated cheer pop');
    await drive(t, 30000, 'complete');
    /* Nothing auto-continues on any finish (2027-01-02
     * amendment): the visit's opening song is attempted
     * when the child's tap on the standing review Next
     * lands the selection on the standing win screen. */
    advanceReview(t);
    for (let i = 0; i < 100 && speaks < 5; i++) {
      await sleep(100); const u = t.pending.shift(); if (u) u.onend(); await tick();
    }
    assert.equal(speaks, 5,
      `subtraction auto-play counting is silent; victory narration sounds, then the celebration song (Look Again) at the final celebration — and, one post-win screen (2027-01-02), the pattern visit\u2019s opening song as the selection lands on the standing win screen (heard ${speaks})`);
    // Source-level: the auto-demo phase table really is collapsed —
    // 690 ms flights, faster than the 915 ms manual flight, never the
    // old 160 ms strobe.
    const cqSrc = read('cancellation-quest.js');
    assert(cqSrc.includes('auto: { signal: 0, telegraph: 140, flight: 690, pairHold: 140, settle: 140 }'), 'subtraction auto flights are 460ms');
    assert(cqSrc.includes('normal: { signal: 280, telegraph: 300, flight: 915, pairHold: 250, settle: 300 }'), 'subtraction manual flights are slower than auto');
    assert(read('quest-counting.js').includes('getSilentAuto() || document.hidden'), 'subtraction auto-play has the voice-free guard (speakCountWord single-source in quest-counting.js, slice 9)');
    assert(read('quest-chest.js').includes('setTimeout(hideGuessCheer, 2400)'), 'subtraction Super cheer steps aside by itself too (single-source in quest-chest.js, slice 7)');
    // A fresh problem, played by hand, still counts out loud.
    advanceReview(t); d.querySelector('#new-mystery').click();
    await drive(t);
    if (t.d.body.classList.contains('super-hidden')) {
      // The rotation's Super: Peek reveals it for hand play.
      t.d.querySelector('#super-peek-btn').click();
      await drive(t);
    }
    speaks = 0;
    d.querySelector('.choice-btn').click();
    await drive(t);
    assert(speaks > 0, `ordinary choice-button play still speaks (heard ${speaks})`);
    checks++;
    t.close();
  }

  // --- Plain "?": no bounce, finger, hit area or invite styling ---
  for (const game of ['addition', 'cancellation']) {
    const css = read(game + '-quest.css');
    assert(!css.includes('.guess-invite'), game + ': no guess invite styling');
    assert(!css.includes('.equation .q.predictable'), game + ': no predictable "?" styling');
    assert(!css.includes('.equation .q.locked'), game + ': no locked "?" styling');
    assert(!css.includes('q-bounce') && !css.includes('q-point'),
      game + ': no "?" bounce or pointing finger');
    assert(!css.includes('.equation .q::before') && !css.includes('.equation .q::after'),
      game + ': no "?" hit-area extension or finger pseudo-element');
    const html = read(game + '-quest.html');
    assert(html.includes('<span class="q" id="eq-q">?</span>'),
      game + ': "?" markup is a plain span');
    checks++;
  }

  console.log(`${checks} quest-prediction scenarios passed.`);
})();
