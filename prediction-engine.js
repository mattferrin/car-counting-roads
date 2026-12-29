/* Answer prediction — logic shared by Addition Quest and
 * Subtraction Quest.
 *
 * The attempt-treasure state machine is pure. The one DOM factory
 * at the bottom (createAttemptView) renders that state into the
 * keypad dialog both quests already own, so the treasures, exact
 * feedback phrases, exhausted layout and correct-answer
 * convergence cannot drift between operations. Audio, exercise
 * identity, persistence and the victory lifecycle stay with the
 * quest controllers. This module answers the questions that must
 * be the same in both games:
 *   - is this typed string a guess at all, and what number is it?
 *   - is the guess right?
 *   - how many independent tries remain, and what exactly is said?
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

  /* No cheer-suffix wording: the celebration is the big cheer
   * itself, with no explanatory sentence to decode. */

  /* The conservation badge in Addition Quest. The old text named the
   * total, which IS the answer — it gave the prediction away before
   * the child had a chance to guess. The total still never changes;
   * the badge now says so without naming it. */
  var TOTAL_BADGE_TEXT = 'Total stays the same';

  /* ---- independent-answer attempt treasures ----
   * Three tries belong to the exercise, not to the dialog: the
   * controllers persist this state by exercise id and restore it
   * verbatim on close/reopen/inspect/move/peek/reload. One treasure
   * type is rolled per exercise (gems favoured); each incorrect
   * submission dims one, right to left, and clears the entered
   * answer at once (the equation returns to ?; a submitted wrong
   * answer never reappears on reopen). After the third, Back/Peek
   * puts the exercise into awaitingMove: I know! is removed until
   * the next successful mathematical move, which replenishes all
   * three treasures of the same type (never a reroll). Moves
   * after only one or two wrong tries replenish nothing. The
   * phrases are exact —
   * visible and spoken (canonical recorded clips, never device
   * speech) — and never name the answer. */
  var ATTEMPT_TREASURES = [
    { name: 'celebrations/gem', weight: 0.40 },
    { name: 'celebrations/glowing-star', weight: 0.12 },
    { name: 'celebrations/party', weight: 0.12 },
    { name: 'celebrations/money-bag', weight: 0.12 },
    { name: 'celebrations/burst', weight: 0.12 },
    { name: 'worlds/flame', weight: 0.12 }
  ];
  var MAX_ATTEMPTS = 3;
  /* Keyed by tries remaining AFTER the incorrect submission. */
  var ATTEMPT_FEEDBACK = {
    2: { phrase: 'Try again. Two more tries.', clip: 'try-again-two' },
    1: { phrase: 'Try again. One more try.', clip: 'try-again-one' },
    0: { phrase: "Let’s look again.", clip: 'look-again' }
  };

  /* randomValue is a number in [0, 1). The controllers supply it
   * from crypto.getRandomValues where available, so the treasure
   * draw consumes neither the problem-generation nor the
   * celebration randomness stream. Boundaries are exact:
   * [0,.40) gem, then .12 bands in list order. */
  function pickAttemptTreasure(randomValue) {
    var r = typeof randomValue === 'number' && isFinite(randomValue)
      ? randomValue : 0;
    if (r < 0) r = 0;
    if (r >= 1) r = 1 - Number.EPSILON;
    var edge = 0;
    for (var i = 0; i < ATTEMPT_TREASURES.length; i++) {
      edge += ATTEMPT_TREASURES[i].weight;
      if (r < edge) return ATTEMPT_TREASURES[i].name;
    }
    return ATTEMPT_TREASURES[ATTEMPT_TREASURES.length - 1].name;
  }

  function isAttemptTreasure(name) {
    return ATTEMPT_TREASURES.some(function (t) { return t.name === name; });
  }

  function createAttemptState(treasure, voice) {
    return {
      treasure: isAttemptTreasure(treasure) ? treasure : ATTEMPT_TREASURES[0].name,
      voice: voice === 'boy' ? 'boy' : 'girl',
      wrong: 0,
      value: '',
      lastWrongValue: null,
      awaitingMove: false
    };
  }

  /* Restore only a state this module could have written; anything
   * else (older slice, hand-edited storage) is no state, and the
   * controller rolls a fresh exercise state. */
  function validateAttemptState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!isAttemptTreasure(raw.treasure)) return null;
    if (raw.voice !== 'boy' && raw.voice !== 'girl') return null;
    if (!Number.isInteger(raw.wrong) || raw.wrong < 0 || raw.wrong > MAX_ATTEMPTS) return null;
    if (typeof raw.value !== 'string' || !/^[0-9]{0,3}$/.test(raw.value)) return null;
    if (!(raw.lastWrongValue === null ||
        (Number.isInteger(raw.lastWrongValue) &&
         raw.lastWrongValue >= 0 && raw.lastWrongValue <= MAX_ANSWER))) return null;
    if (!(raw.awaitingMove === undefined ||
        typeof raw.awaitingMove === 'boolean')) return null;
    /* A submitted wrong answer must never reappear: clear a
     * persisted entry that is the last wrong submission (states
     * written before clearing shipped), and any entry at
     * exhaustion, where the keypad is hidden so nothing typed
     * can be unsubmitted. A genuinely unsubmitted entry (typed,
     * not yet entered, different from the last wrong answer)
     * still survives Back/reopen/reload as before. */
    var value = raw.value;
    if (raw.wrong >= MAX_ATTEMPTS ||
        (raw.lastWrongValue !== null &&
         parseGuess(value) === raw.lastWrongValue)) value = '';
    /* A persisted exhausted state always resumes awaiting a
     * move: awaitingMove=false only means "exhausted dialog
     * still open" within the live page, and a reload closes
     * that dialog — I know! must not reappear for a dialog
     * with nothing to do but go back. */
    var awaitingMove = raw.wrong >= MAX_ATTEMPTS;
    return {
      treasure: raw.treasure, voice: raw.voice, wrong: raw.wrong,
      value: value, lastWrongValue: raw.lastWrongValue,
      awaitingMove: awaitingMove
    };
  }

  function attemptsRemaining(state) {
    return state ? Math.max(0, MAX_ATTEMPTS - state.wrong) : MAX_ATTEMPTS;
  }

  function attemptFeedback(state) {
    if (!state || state.wrong <= 0) return null;
    return ATTEMPT_FEEDBACK[attemptsRemaining(state)] || null;
  }

  /* One incorrect submission: the entered answer clears
   * immediately (state.value = ''), so the equation shows ?
   * again and OK stays disabled until new digits are typed.
   * Resubmitting the identical value
   * without an intervening edit (the controller clears
   * lastWrongValue on edit) is a duplicate activation, not a new
   * try; an exhausted state cannot consume further tries. Returns
   * { consumed, remaining, feedback } and mutates state only when
   * a try is genuinely consumed. */
  function recordWrongAttempt(state, value) {
    var remaining = attemptsRemaining(state);
    if (!state || remaining <= 0 || value === state.lastWrongValue) {
      return { consumed: false, remaining: remaining,
        feedback: attemptFeedback(state) };
    }
    state.wrong++;
    state.lastWrongValue = value;
    state.value = '';
    state.awaitingMove = false; // dialog still open; Back sets it
    remaining = attemptsRemaining(state);
    return { consumed: true, remaining: remaining,
      feedback: ATTEMPT_FEEDBACK[remaining] };
  }

  function attemptAwaitingMove(state) {
    return !!(state && state.awaitingMove &&
      attemptsRemaining(state) <= 0);
  }

  /* Back/Peek from the exhausted dialog: I know! is removed
   * (not merely disabled) until a successful move, so the child
   * cannot reopen a dialog with nothing to do but go back. */
  function markAttemptAwaitingMove(state) {
    if (!state || attemptsRemaining(state) > 0) return false;
    state.awaitingMove = true;
    state.value = '';
    return true;
  }

  /* The next successful mathematical move earns a fresh set of
   * three tries — same treasure type, never a reroll. Exactly
   * once: the awaitingMove flag is the receipt, and only an
   * exhausted-awaiting state can replenish (moves after one or
   * two wrong tries change nothing). */
  function replenishAttemptsAfterMove(state) {
    if (!attemptAwaitingMove(state)) return false;
    state.wrong = 0;
    state.value = '';
    state.lastWrongValue = null;
    state.awaitingMove = false;
    return true;
  }

  /* ---- attempt view: the shared keypad-dialog rendering ----
   * opts: { document, treasuresEl, feedbackEl, gridEl, closeBtn,
   * iconHtml(name, className), reducedMotion() }. The quest
   * controllers own state/audio/submission; this view only paints
   * treasures + phrase, hides the keypad when exhausted,
   * emphasises Back, highlights the whole phrase while its clip
   * actually plays, and converges remaining treasures onto the
   * correct answer inside the dialog. */
  function createAttemptView(opts) {
    var doc = opts.document;
    var treasuresEl = opts.treasuresEl;
    var feedbackEl = opts.feedbackEl;
    var gridEl = opts.gridEl;
    var closeBtn = opts.closeBtn;
    var peekBtn = opts.peekBtn;
    var convergeFinish = null;
    var convergeAnimations = [];

    function treasureNodes() {
      return treasuresEl
        ? Array.prototype.slice.call(treasuresEl.querySelectorAll('.attempt-treasure'))
        : [];
    }

    function render(state) {
      if (!state) return;
      var remaining = attemptsRemaining(state);
      if (treasuresEl) {
        /* Rebuild only when the type changes; dimming toggles a
         * class in place so silhouettes, spacing and positions
         * never move between tries. */
        if (treasuresEl.dataset.treasure !== state.treasure ||
            treasureNodes().length !== MAX_ATTEMPTS) {
          treasuresEl.dataset.treasure = state.treasure;
          treasuresEl.innerHTML = '';
          for (var i = 0; i < MAX_ATTEMPTS; i++) {
            var span = doc.createElement('span');
            span.className = 'attempt-treasure';
            span.setAttribute('aria-hidden', 'true');
            span.innerHTML = opts.iconHtml(state.treasure, 'attempt-treasure-icon');
            treasuresEl.appendChild(span);
          }
        }
        treasureNodes().forEach(function (node, index) {
          node.classList.toggle('dimmed', index >= remaining);
        });
        treasuresEl.setAttribute('aria-label',
          remaining === 1 ? '1 try left' : remaining + ' tries left');
      }
      var feedback = attemptFeedback(state);
      if (feedbackEl) {
        var phrase = feedback ? feedback.phrase : '';
        var current = feedbackEl.querySelector('.attempt-phrase');
        if (!current || current.textContent !== phrase) {
          feedbackEl.innerHTML = '';
          if (phrase) {
            var phraseEl = doc.createElement('span');
            phraseEl.className = 'attempt-phrase';
            phraseEl.textContent = phrase;
            feedbackEl.appendChild(phraseEl);
          }
        }
      }
      var exhausted = remaining <= 0;
      if (gridEl) gridEl.hidden = exhausted;
      if (closeBtn) closeBtn.classList.toggle('attempt-back-emphasis', exhausted);
      if (peekBtn) peekBtn.classList.toggle('attempt-back-emphasis', exhausted);
      if (treasuresEl && treasuresEl.parentNode &&
          treasuresEl.parentNode.classList) {
        treasuresEl.parentNode.classList.toggle('attempts-exhausted', exhausted);
      }
    }

    function setHighlight(on) {
      if (!feedbackEl) return;
      var phraseEl = feedbackEl.querySelector('.attempt-phrase');
      if (phraseEl) phraseEl.classList.toggle('attempt-speaking', !!on);
    }

    function cancelConverge() {
      convergeAnimations.forEach(function (anim) {
        try { anim.cancel(); } catch (e) {}
      });
      convergeAnimations = [];
      if (convergeFinish) {
        var finish = convergeFinish;
        convergeFinish = null;
        finish();
      }
    }

    /* Remaining treasures pulse, then converge onto the correct
     * answer in the dialog equation; dimmed treasures stay put.
     * Resolves when the beat ends or cancelConverge() finishes it
     * early (Back/Escape during the beat). Reduced motion: no
     * travel, a brief still hold so the state change registers. */
    function converge(targetEl) {
      cancelConverge();
      var remainingNodes = treasureNodes().filter(function (node) {
        return !node.classList.contains('dimmed');
      });
      var reduced = opts.reducedMotion && opts.reducedMotion();
      if (reduced || !targetEl || !remainingNodes.length ||
          typeof remainingNodes[0].animate !== 'function') {
        return new Promise(function (resolve) {
          var timer = setTimeout(function () {
            convergeFinish = null;
            resolve();
          }, reduced ? 120 : 0);
          convergeFinish = function () {
            clearTimeout(timer);
            resolve();
          };
        });
      }
      var target = targetEl.getBoundingClientRect();
      var targetX = target.left + target.width / 2;
      var targetY = target.top + target.height / 2;
      return new Promise(function (resolve) {
        var done = false;
        function finish() {
          if (done) return;
          done = true;
          convergeAnimations = [];
          convergeFinish = null;
          resolve();
        }
        convergeFinish = finish;
        var pending = remainingNodes.length;
        remainingNodes.forEach(function (node, index) {
          var rect = node.getBoundingClientRect();
          var dx = targetX - (rect.left + rect.width / 2);
          var dy = targetY - (rect.top + rect.height / 2);
          var anim = node.animate([
            { transform: 'translate(0px, 0px) scale(1)', opacity: 1, offset: 0 },
            { transform: 'translate(0px, 0px) scale(1.28)', opacity: 1, offset: 0.28 },
            { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.5)',
              opacity: 0, offset: 1 }
          ], {
            duration: 720, delay: index * 70,
            easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards'
          });
          convergeAnimations.push(anim);
          anim.finished.then(function () {
            if (--pending <= 0) finish();
          }, function () {
            if (--pending <= 0) finish();
          });
        });
        /* Belt and braces: a hung animation never holds the
         * victory lifecycle hostage. */
        setTimeout(finish, 720 + remainingNodes.length * 70 + 250);
      });
    }

    function clear() {
      cancelConverge();
      setHighlight(false);
      if (treasuresEl) {
        treasuresEl.innerHTML = '';
        delete treasuresEl.dataset.treasure;
        treasuresEl.removeAttribute('aria-label');
      }
      if (feedbackEl) feedbackEl.innerHTML = '';
      if (gridEl) gridEl.hidden = false;
      if (closeBtn) closeBtn.classList.remove('attempt-back-emphasis');
      if (peekBtn) peekBtn.classList.remove('attempt-back-emphasis');
    }

    return {
      render: render,
      setHighlight: setHighlight,
      converge: converge,
      cancelConverge: cancelConverge,
      clear: clear
    };
  }

  return {
    MAX_DIGITS: MAX_DIGITS,
    MAX_ANSWER: MAX_ANSWER,
    TOTAL_BADGE_TEXT: TOTAL_BADGE_TEXT,
    ATTEMPT_TREASURES: ATTEMPT_TREASURES,
    MAX_ATTEMPTS: MAX_ATTEMPTS,
    ATTEMPT_FEEDBACK: ATTEMPT_FEEDBACK,
    pickAttemptTreasure: pickAttemptTreasure,
    createAttemptState: createAttemptState,
    validateAttemptState: validateAttemptState,
    attemptsRemaining: attemptsRemaining,
    attemptFeedback: attemptFeedback,
    recordWrongAttempt: recordWrongAttempt,
    attemptAwaitingMove: attemptAwaitingMove,
    markAttemptAwaitingMove: markAttemptAwaitingMove,
    replenishAttemptsAfterMove: replenishAttemptsAfterMove,
    createAttemptView: createAttemptView,
    parseGuess: parseGuess,
    isCorrect: isCorrect,
    stepsRemaining: stepsRemaining,
    remainingProportion: remainingProportion,
    celebrationTier: celebrationTier,
    extraStars: extraStars
  };
});
