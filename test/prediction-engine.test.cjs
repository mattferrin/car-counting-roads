/* Answer prediction — pure logic tests. Run: node prediction-engine.test.cjs
 * Covers the typed guess (including zero, leading zeroes, the three-digit
 * cap and non-guesses), correctness, the steps-remaining proportion and
 * the celebration scaling (earlier guesses earn disproportionately more,
 * late guesses still earn more than a normal finish, never less), and
 * the leak-free badge / wrong-guess wording. */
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
assert(P.cheerSuffix(1, 8).includes('before moving anything'), 'earliest cheer names the feat');
assert(P.cheerSuffix(0.5, 4).includes('4 moves still to go'), 'middle cheer counts the moves left');
assert(P.cheerSuffix(0.125, 1).includes('just in time'), 'late cheer is still warm');
assert(!/second|minute|timer|score|point/.test(P.cheerSuffix(1, 8)), 'no time, no score, no penalty in the cheer');

// --- leak-free wording ---
assert.equal(P.TOTAL_BADGE_TEXT, 'Total stays the same', 'badge keeps the lesson, drops the number');
assert(!/\d/.test(P.TOTAL_BADGE_TEXT), 'the badge names no number at all');
assert(!/\d/.test(P.WRONG_GUESS_TEXT), 'a wrong guess never names the answer');
assert(/not quite/i.test(P.WRONG_GUESS_TEXT), 'a wrong guess is gentle');

console.log(`${checks} prediction-engine checks passed.`);
