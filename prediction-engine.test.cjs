/* Answer prediction — pure logic tests. Run: node prediction-engine.test.cjs
 * Covers the typed guess (including zero, leading zeroes, the three-digit
 * cap and non-guesses), correctness, the steps-remaining proportion and
 * the celebration scaling (earlier guesses earn disproportionately more,
 * late guesses still earn more than a normal finish, never less), the
 * leak-free badge, and the attempt-treasure state machine (weighted
 * treasure draw, exact remaining-tries phrases/clips, duplicate and
 * exhausted submissions never consume a try, every incorrect
 * submission clears the entered answer at once, Back at
 * exhaustion awaits a successful move, and that move replenishes
 * three same-type treasures exactly once). */
'use strict';
const assert = require('node:assert/strict');
const P = require('./prediction-engine.js');

let checks = 0;
function check(actual, expected, label) { assert.equal(actual, expected, label); checks++; }

// --- parseGuess: what counts as a guess ---
check(P.parseGuess('0'), 0, 'zero is a real guess (5 - 5, 0 + 0)');
check(P.parseGuess('7'), 7, 'one digit');
check(P.parseGuess('73'), 73, 'two digits');
check(P.parseGuess('198'), 198, 'three digits: the biggest sums');
check(P.parseGuess('999'), 999, 'three digits: the biggest differences');
check(P.parseGuess('007'), 7, 'leading zeroes are forgiven');
check(P.parseGuess('000'), 0, 'all zeroes is zero');
check(P.parseGuess(''), null, 'empty is not a guess');
check(P.parseGuess('1234'), null, 'four digits is not a guess');
check(P.parseGuess('12a'), null, 'letters are not a guess');
check(P.parseGuess(' 7'), null, 'spaces are not a guess');
check(P.parseGuess('-5'), null, 'a minus is not a guess');
check(P.parseGuess('7.5'), null, 'a decimal is not a guess');
check(P.parseGuess(null), null, 'null is not a guess');
check(P.parseGuess(73), null, 'a number is not a typed guess');
assert.equal(P.MAX_DIGITS, 3, 'keypad caps at three digits');
assert.equal(P.MAX_ANSWER, 999, 'answers run 0..999');

// --- isCorrect ---
assert.equal(P.isCorrect(73, 73), true, 'right guess');
assert.equal(P.isCorrect(72, 73), false, 'wrong guess');
assert.equal(P.isCorrect(0, 0), true, 'zero answer guessed');
assert.equal(P.isCorrect(0, 5), false, 'zero is not every answer');

// --- steps remaining / proportion: the reward is about the maths ---
check(P.stepsRemaining(8, 0), 8, 'nothing moved yet: all 8 steps remain');
check(P.stepsRemaining(8, 1), 7, 'one move done: 7 remain');
check(P.stepsRemaining(8, 7), 1, 'one step left');
check(P.stepsRemaining(8, 8), 0, 'solved: none remain');
check(P.stepsRemaining(0, 0), 0, 'a problem with no moves has none remaining');
assert.equal(P.remainingProportion(8, 0), 1, 'all of the maths still to go');
assert.equal(P.remainingProportion(8, 4), 0.5, 'half the maths still to go');
assert.equal(P.remainingProportion(8, 7), 0.125, 'almost done');
assert.equal(P.remainingProportion(3, 2), 1 / 3, 'a third left');
assert.equal(P.remainingProportion(0, 0), 1, 'no-move problem counts as fully known');

// --- celebration scaling: earlier is disproportionately bigger ---
assert.equal(P.celebrationTier(1), 'spectacular', 'guess before moving anything');
assert.equal(P.celebrationTier(0.75), 'spectacular', 'three quarters left is spectacular');
assert.equal(P.celebrationTier(0.74), 'great', 'just under is great');
assert.equal(P.celebrationTier(0.4), 'great', 'two fifths left is great');
assert.equal(P.celebrationTier(0.39), 'good', 'just under is good');
assert.equal(P.celebrationTier(0), 'good', 'even the last move is a real win');
const early = P.extraStars(1), mid = P.extraStars(0.5), late = P.extraStars(0.1);
assert(early > mid && mid > late, `extra stars fall with the proportion: ${early} > ${mid} > ${late}`);
assert.equal(early, 26, 'the earliest guess doubles the normal star count');
assert.equal(mid, 14, 'a middle guess adds about half again');
assert.equal(late, 6, 'a late guess still adds stars');
assert(late > 0, 'even a late guess earns MORE than the normal celebration — never less');
assert.equal(P.cheerSuffix, undefined, 'no explanatory cheer-suffix wording to decode');

// --- leak-free wording ---
assert.equal(P.TOTAL_BADGE_TEXT, 'Total stays the same', 'badge keeps the lesson, drops the number');
assert(!/\d/.test(P.TOTAL_BADGE_TEXT), 'the badge names no number at all');
assert.equal(P.WRONG_GUESS_TEXT, undefined, 'device-speech wrong-guess line is retired');

// --- attempt treasures: weighted draw, exact bands ---
assert.deepEqual(P.ATTEMPT_TREASURES.map(t => t.name), [
  'celebrations/gem', 'celebrations/glowing-star', 'celebrations/party',
  'celebrations/money-bag', 'celebrations/burst', 'worlds/flame'
], 'only the six approved treasure assets');
assert(Math.abs(P.ATTEMPT_TREASURES.reduce((sum, t) => sum + t.weight, 0) - 1) < 1e-9,
  'treasure weights sum to 1');
check(P.pickAttemptTreasure(0), 'celebrations/gem', 'gem band starts at 0');
check(P.pickAttemptTreasure(0.3999), 'celebrations/gem', 'gem band is 40%');
check(P.pickAttemptTreasure(0.40), 'celebrations/glowing-star', 'star band starts at .40');
check(P.pickAttemptTreasure(0.5199), 'celebrations/glowing-star', 'star band is 12%');
check(P.pickAttemptTreasure(0.52), 'celebrations/party', 'party band starts at .52');
check(P.pickAttemptTreasure(0.64), 'celebrations/money-bag', 'money-bag band starts at .64');
check(P.pickAttemptTreasure(0.76), 'celebrations/burst', 'burst band starts at .76');
check(P.pickAttemptTreasure(0.88), 'worlds/flame', 'flame band starts at .88');
check(P.pickAttemptTreasure(0.9999), 'worlds/flame', 'flame band ends at 1');
check(P.pickAttemptTreasure(1), 'worlds/flame', 'out-of-range 1 clamps into the last band');
check(P.pickAttemptTreasure(-1), 'celebrations/gem', 'out-of-range negative clamps into the first band');

// --- attempt state machine: exact phrases, duplicate/exhausted guards ---
assert.equal(P.MAX_ATTEMPTS, 3, 'three independent tries per exercise');
let attempt = P.createAttemptState('celebrations/gem', 'girl');
assert.equal(P.attemptsRemaining(attempt), 3, 'fresh exercise has three tries');
assert.equal(P.attemptFeedback(attempt), null, 'no feedback before a wrong try');
attempt.value = '72';
let result = P.recordWrongAttempt(attempt, 72);
check(attempt.value, '', 'first incorrect submission clears the entered answer');
assert.deepEqual(result, { consumed: true, remaining: 2,
  feedback: { phrase: 'Try again. Two more tries.', clip: 'try-again-two' } },
  'first incorrect submission: exact phrase and clip');
result = P.recordWrongAttempt(attempt, 72);
assert.equal(result.consumed, false, 'duplicate activation of the same answer spends no try');
assert.equal(P.attemptsRemaining(attempt), 2, 'duplicate leaves two tries');
attempt.lastWrongValue = null; // controller clears this on a genuine edit
attempt.value = '72';
result = P.recordWrongAttempt(attempt, 72);
check(attempt.value, '', 'second incorrect submission clears the entered answer');
assert.deepEqual(result.feedback,
  { phrase: 'Try again. One more try.', clip: 'try-again-one' },
  'edited resubmission is a new decision: second exact phrase');
attempt.value = '71';
result = P.recordWrongAttempt(attempt, 71);
check(attempt.value, '', 'third incorrect submission clears the entered answer');
assert.deepEqual(result, { consumed: true, remaining: 0,
  feedback: { phrase: "Let’s look again.", clip: 'look-again' } },
  'third incorrect submission exhausts the tries');
result = P.recordWrongAttempt(attempt, 70);
assert.equal(result.consumed, false, 'exhausted state consumes no further tries');
assert.equal(attempt.wrong, 3, 'wrong count caps at three');
check(P.attemptAwaitingMove(attempt), false,
  'exhausted dialog still open is not yet awaiting a move');
check(P.replenishAttemptsAfterMove(attempt), false,
  'no replenishment before Back');
check(P.markAttemptAwaitingMove(attempt), true,
  'Back at exhaustion marks awaiting-move');
check(P.attemptAwaitingMove(attempt), true, 'awaiting a successful move');
check(P.replenishAttemptsAfterMove(attempt), true,
  'successful move replenishes');
check(P.attemptsRemaining(attempt), 3, 'three tries again');
check(attempt.treasure, 'celebrations/gem', 'same treasure type, no reroll');
check(attempt.value, '', 'replenished entry is cleared');
check(attempt.lastWrongValue, null, 'replenished duplicate guard resets');
check(P.replenishAttemptsAfterMove(attempt), false,
  'replenishment is exactly once');
let partial = P.createAttemptState('worlds/flame', 'boy');
P.recordWrongAttempt(partial, 1);
check(P.markAttemptAwaitingMove(partial), false,
  'one wrong try never awaits a move');
check(P.replenishAttemptsAfterMove(partial), false,
  'move after one wrong try replenishes nothing');
check(P.attemptsRemaining(partial), 2, 'partial tries stay spent');
P.recordWrongAttempt(partial, 2);
check(P.replenishAttemptsAfterMove(partial), false,
  'move after two wrong tries replenishes nothing');
check(P.attemptsRemaining(partial), 1, 'two spent tries stay spent');
for (const remaining of [2, 1, 0]) {
  assert(!/\d/.test(P.ATTEMPT_FEEDBACK[remaining].phrase),
    'feedback phrase names no answer digit');
}

// --- persisted state validation ---
assert.deepEqual(P.validateAttemptState(
  { treasure: 'worlds/flame', voice: 'boy', wrong: 2, value: '7', lastWrongValue: 72 }),
  { treasure: 'worlds/flame', voice: 'boy', wrong: 2, value: '7', lastWrongValue: 72,
    awaitingMove: false },
  'an unsubmitted entry still round-trips');
check(P.validateAttemptState(
  { treasure: 'worlds/flame', voice: 'boy', wrong: 2, value: '72', lastWrongValue: 72 }).value,
  '', 'a persisted submitted wrong answer never reappears');
check(P.validateAttemptState(
  { treasure: 'worlds/flame', voice: 'boy', wrong: 3, value: '70', lastWrongValue: 70 }).value,
  '', 'an exhausted persisted entry clears to ?');
check(P.validateAttemptState(
  { treasure: 'worlds/flame', voice: 'boy', wrong: 3, value: '', lastWrongValue: 70,
    awaitingMove: false }).awaitingMove,
  true, 'persisted exhaustion resumes awaiting a move (reload closes dialog)');
check(P.validateAttemptState(
  { treasure: 'worlds/flame', voice: 'boy', wrong: 3, value: '', lastWrongValue: 70 }).awaitingMove,
  true, 'legacy exhausted state resumes awaiting a move');
for (const bad of [null, {}, { treasure: 'celebrations/star', voice: 'girl', wrong: 0, value: '', lastWrongValue: null },
    { treasure: 'celebrations/gem', voice: 'device', wrong: 0, value: '', lastWrongValue: null },
    { treasure: 'celebrations/gem', voice: 'girl', wrong: 4, value: '', lastWrongValue: null },
    { treasure: 'celebrations/gem', voice: 'girl', wrong: 1, value: '1234', lastWrongValue: null },
    { treasure: 'celebrations/gem', voice: 'girl', wrong: 1, value: '7', lastWrongValue: 1000 }]) {
  assert.equal(P.validateAttemptState(bad), null, 'foreign/corrupt attempt state is rejected');
}
checks += 20;

// --- convergence: only remaining (coloured) treasures animate ---
{
  const fakeClassList = () => {
    const set = new Set();
    return {
      add: (n) => set.add(n),
      remove: (n) => set.delete(n),
      contains: (n) => set.has(n),
      toggle: (n, force) => { if (force) set.add(n); else set.delete(n); }
    };
  };
  const fakeEl = () => ({
    className: '', textContent: '', innerHTML: '', hidden: false,
    dataset: {}, children: [], animations: [],
    classList: fakeClassList(),
    setAttribute() {}, removeAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    querySelector(sel) {
      return this.children.find((c) => ('.' + c.className) === sel) || null;
    },
    querySelectorAll(sel) {
      return this.children.filter((c) => ('.' + c.className) === sel);
    },
    getBoundingClientRect: () => ({ left: 0, top: 100, width: 44, height: 44 }),
    animate(frames, opts) {
      this.animations.push({ frames, opts });
      return { finished: Promise.resolve(), cancel() {} };
    }
  });
  const treasuresEl = fakeEl();
  treasuresEl.parentNode = fakeEl();
  const view = P.createAttemptView({
    document: { createElement: () => fakeEl() },
    treasuresEl, feedbackEl: fakeEl(), gridEl: fakeEl(), closeBtn: fakeEl(),
    iconHtml: () => '<svg></svg>', reducedMotion: () => false
  });
  const state = P.createAttemptState('celebrations/gem', 'girl');
  P.recordWrongAttempt(state, 72); // two coloured, rightmost dimmed
  view.render(state);
  const nodes = treasuresEl.querySelectorAll('.attempt-treasure');
  assert.deepEqual(nodes.map((n) => n.classList.contains('dimmed')),
    [false, false, true], 'rightmost treasure is the dimmed one');
  view.converge({ getBoundingClientRect: () =>
    ({ left: 200, top: 0, width: 40, height: 40 }) });
  assert.deepEqual(nodes.map((n) => n.animations.length), [1, 1, 0],
    'dimmed treasure does not participate in convergence');
  assert.equal(nodes[0].animations[0].frames.at(-1).opacity, 0,
    'coloured treasures fade out as they converge (pale mid-frame)');
  checks += 3;
}

console.log(`${checks} prediction-engine checks passed.`);
