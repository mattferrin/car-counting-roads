/* Answer prediction — pure logic shared by Addition Quest and
 * Subtraction Quest.
 *
 * No DOM, no audio, no rendering here. The UI in each quest file owns
 * the keypad, the flyer and the auto-completion; this module only
 * answers the questions that must be the same in both games:
 *   - is this typed string a guess at all, and what number is it?
 *   - is the guess right?
 *   - how much of the problem is still unsolved (the proportion of
 *     mathematical steps remaining), and how big should the reward be?
 *
 * Celebration scales on the PROPORTION of steps remaining, never on
 * elapsed time: a child who guesses before moving anything gets the
 * biggest celebration, a child who guesses on the last move still gets
 * a real one (never less than the normal completion celebration —
 * the extra here only ever ADDS stars, sound and words).
 *
 * Works in browsers and in Node (for tests):
 *   <script src="prediction-engine.js">  -> window.PredictionEngine
 *   const P = require('./prediction-engine.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PredictionEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_DIGITS = 3;   // answers run 0..999 in both quests
  var MAX_ANSWER = 999;

  /* The typed string -> a number, or null when it is not a guess.
   * "0" is a real guess (5 - 5, 0 + 0). Leading zeroes are forgiven
   * ("007" is 7); an empty string, anything but digits, more than
   * three digits, or a value above 999 is not a guess. */
  function parseGuess(text) {
    if (typeof text !== 'string') return null;
    if (!/^[0-9]{1,3}$/.test(text)) return null;
    var n = parseInt(text, 10);
    if (n > MAX_ANSWER) return null;
    return n;
  }

  function isCorrect(guess, answer) {
    return typeof guess === 'number' && guess === answer;
  }

  /* Steps still to play: total moves minus moves already played. */
  function stepsRemaining(totalMoves, stepIndex) {
    if (!totalMoves || totalMoves <= 0) return 0;
    var remaining = totalMoves - (stepIndex || 0);
    return remaining < 0 ? 0 : remaining;
  }

  /* Proportion of the maths still unsolved, 0..1. A problem with no
   * moves at all (0 + 0, 7 - 0) is already solved, so it counts as
   * fully known — but such a problem never offers a guess anyway. */
  function remainingProportion(totalMoves, stepIndex) {
    if (!totalMoves || totalMoves <= 0) return 1;
    return stepsRemaining(totalMoves, stepIndex) / totalMoves;
  }

  /* Celebration tier from the proportion remaining. The thresholds
   * are deliberately coarse so a child never has to do the maths:
   * guessing before anything has moved is spectacular, guessing
   * with most of the problem still to go is great, guessing near
   * the end is still a genuine win. */
  function celebrationTier(proportion) {
    if (proportion >= 0.75) return 'spectacular';
    if (proportion >= 0.4) return 'great';
    return 'good';
  }

  /* Extra falling stars on top of the normal celebration's 26.
   * Disproportionate by design: the earliest guess earns double
   * the stars, a late guess still earns visibly more than normal. */
  function extraStars(proportion) {
    var tier = celebrationTier(proportion);
    if (tier === 'spectacular') return 26;
    if (tier === 'great') return 14;
    return 6;
  }

  /* The extra cheer words for a correct prediction. Always positive,
   * never a score or a time: it names how much maths was left, which
   * is the thing being rewarded. */
  function cheerSuffix(proportion, remaining) {
    if (remaining <= 0) return 'You guessed it just in time!';
    if (proportion >= 0.999) return 'You guessed it before moving anything — amazing!';
    if (proportion >= 0.75) return 'You guessed it with ' + remaining + (remaining === 1 ? ' move' : ' moves') + ' still to go — amazing!';
    if (proportion >= 0.4) return 'You guessed it with ' + remaining + (remaining === 1 ? ' move' : ' moves') + ' still to go — great thinking!';
    return 'You guessed it just in time — great thinking!';
  }

  /* The conservation badge in Addition Quest. The old text named the
   * total, which IS the answer — it gave the prediction away before
   * the child had a chance to guess. The total still never changes;
   * the badge now says so without naming it. */
  var TOTAL_BADGE_TEXT = 'Total stays the same';

  /* Gentle, brief, and it never names the answer. After a wrong guess
   * the child does one ordinary move, then the "?" is tappable again. */
  var WRONG_GUESS_TEXT = 'Not quite — that is not the answer. Move one more, then guess again!';

  return {
    MAX_DIGITS: MAX_DIGITS,
    MAX_ANSWER: MAX_ANSWER,
    TOTAL_BADGE_TEXT: TOTAL_BADGE_TEXT,
    WRONG_GUESS_TEXT: WRONG_GUESS_TEXT,
    parseGuess: parseGuess,
    isCorrect: isCorrect,
    stepsRemaining: stepsRemaining,
    remainingProportion: remainingProportion,
    celebrationTier: celebrationTier,
    extraStars: extraStars,
    cheerSuffix: cheerSuffix
  };
});
