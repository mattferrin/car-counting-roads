/* Count Solve — the number bank: pure data and pure logic for
 * the counting subject (Cars → Number encoding, Number → Cars
 * decoding), the declared-data half of the subject the way
 * reading-words.js is Word Solve's. No DOM, no audio, no state:
 * number names, the counted sequence, the chant as data, the
 * rival and trio arithmetic, and the settings example line.
 *
 * The counting rule (Matt, 2026-12-29): below the tens point a
 * number is counted by ones; at and past it, count by tens to
 * the last full ten, then by ones to finish — 34 counts as
 * ten, twenty, thirty, thirty-one, thirty-two, thirty-three,
 * thirty-four. countSteps is that rule, once, for every
 * consumer (the chant, the counted light-up, the suites).
 *
 * The chant is whole → counted → whole, the word chant's shape
 * with the count as its middle: "Five — one, two, three, four,
 * five — five." It is spoken only; chantText exists as DATA
 * for the suites, exactly like reading-words' chantDisplay.
 */
(function (root) {
  'use strict';

  var MAX_NUMBER = 100; // the settings range ceiling (dual-range 0–100)

  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six',
    'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
    'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
    'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty',
    'seventy', 'eighty', 'ninety'];

  /* The number's name, 0–100: "seven", "forty-two",
   * "one hundred". Past the ceiling the name is the digits —
   * a range the settings cannot produce, so the fallback is a
   * contract guard, never a spoken path. */
  function numberName(n) {
    n = Math.floor(Number(n));
    if (!(n >= 0)) return String(n);
    if (n < 20) return ONES[n];
    if (n === 100) return 'one hundred';
    if (n > 100) return String(n);
    var ten = Math.floor(n / 10), one = n % 10;
    return one ? TENS[ten] + '-' + ONES[one] : TENS[ten];
  }

  function cap(text) { return text.charAt(0).toUpperCase() + text.slice(1); }

  /* The counted sequence for n, as the VALUES counted through:
   * by ones below ten; by tens to the last full ten, then by
   * ones. Zero counts nothing — its chant is the name twice. */
  function countSteps(n) {
    n = Math.floor(Number(n));
    var steps = [], v;
    if (!(n > 0)) return steps;
    if (n < 10) {
      for (v = 1; v <= n; v++) steps.push(v);
      return steps;
    }
    var lastTen = Math.floor(n / 10) * 10;
    for (v = 10; v <= lastTen; v += 10) steps.push(v);
    for (v = lastTen + 1; v <= n; v++) steps.push(v);
    return steps;
  }

  /* The chant as data: whole, counted, whole. */
  function chantText(n) {
    var name = cap(numberName(n));
    var steps = countSteps(n);
    if (!steps.length) return name + ' — ' + numberName(n) + '.';
    return name + ' — ' +
      steps.map(function (v) { return numberName(v); }).join(', ') +
      ' — ' + numberName(n) + '.';
  }

  /* The counted sequence as plan segments for the voices
   * module: the whole in voice A, the counted steps in voice
   * B, the whole again in voice A — the word chant's
   * alternation carried to numbers. */
  function chantPlan(n) {
    var steps = countSteps(n);
    var plan = [{ value: n, part: 'whole' }];
    steps.forEach(function (v) { plan.push({ value: v, part: 'step' }); });
    plan.push({ value: n, part: 'whole' });
    return plan;
  }

  function digitsOf(n) { return String(Math.floor(Number(n))).split(''); }

  /* The digit-swapped rival (34 → 43): the place-value rival,
   * defined only for two-digit numbers with distinct digits. */
  function swapDigits(n) {
    var d = digitsOf(n);
    if (d.length !== 2 || d[0] === d[1]) return null;
    return Number(d[1] + d[0]);
  }

  function inSpan(v, span) {
    return v != null && v >= span.lower && v <= span.upper && v >= 0;
  }

  /* The true rival for a target in a span: a real number in
   * the span a counter plausibly means instead — off by one
   * first (the classic counting slip), then the digit swap
   * (the place-value slip), then off by a ten. Deterministic
   * given the rng the caller passes (the rotation's seeded
   * draw in play, Math.random in previews). */
  function rivalFor(target, span, rng) {
    var rand = rng || Math.random;
    var near = [target + 1, target - 1].filter(function (v) {
      return inSpan(v, span) && v !== target;
    });
    if (near.length) return near[Math.floor(rand() * near.length)];
    var swap = swapDigits(target);
    if (inSpan(swap, span) && swap !== target) return swap;
    var tens = [target + 10, target - 10].filter(function (v) {
      return inSpan(v, span) && v !== target;
    });
    if (tens.length) return tens[Math.floor(rand() * tens.length)];
    return null;
  }

  /* The true relation of a landed number to the target it
   * was picked for — the fact the rival response speaks
   * (Matt, 2026-12-29, the praise rebalance): off by one,
   * off by a ten, or the digit swap. rivalFor only ever
   * deals these relations, so a rival pick always has one;
   * anything else earns null and no fact is composed — a
   * false or generic line is never spoken. The checks are
   * disjoint by construction (a digit swap differs from its
   * target by a multiple of nine, never by one or a ten). */
  function relationFor(landed, target) {
    if (landed === target + 1) return 'one-more';
    if (landed === target - 1) return 'one-less';
    if (landed === target + 10) return 'ten-more';
    if (landed === target - 10) return 'ten-less';
    if (swapDigits(target) === landed) return 'swap';
    return null;
  }

  /* The rival response's opening, as data: "Almost!" — the
   * tail of the vouched praise-almost take, sliced by the
   * clip generator, never regenerated — then the true fact,
   * composed from vouched units: the landed number's own
   * name (its sprite slice), the relation phrase ("is one
   * more than" and its kin, gated phrase clips), and the
   * target's name. NO praise sounds in a rival response,
   * ever: praise is the correct answer's alone (the
   * rebalance in counting-voices.js). A landed number with
   * no true relation earns the "Almost!" alone — the
   * rival's chant that follows still names and counts it. */
  function rivalOpeningPlan(landed, target) {
    var plan = [{ phrase: 'almost' }];
    var relation = relationFor(landed, target);
    if (relation) {
      plan.push({ value: landed });
      plan.push({ phrase: 'rel-' + relation });
      plan.push({ value: target });
    }
    return plan;
  }

  /* Decoding's three quantities: the target, its rival, and
   * one other real quantity — distinct, in the span where the
   * span allows, widened only as far as the trio needs (a
   * quantity is displayable from zero to the span's ceiling).
   * Returns [{value, role}] in draw order; the caller shuffles
   * the presentation. */
  function trioFor(target, span, rng) {
    var rand = rng || Math.random;
    var rival = rivalFor(target, span, rand);
    var used = { };
    used[target] = true;
    if (rival != null) used[rival] = true;
    var other = null;
    var widened = { lower: Math.min(span.lower, 0), upper: span.upper };
    var cands = [target + 2, target - 2, target + 10, target - 10,
      target + 20, target - 20, target + 1, target - 1];
    for (var i = 0; i < cands.length && other == null; i++) {
      if (inSpan(cands[i], widened) && !used[cands[i]]) other = cands[i];
    }
    if (other == null) {
      for (var v = widened.lower; v <= widened.upper && other == null; v++) {
        if (!used[v]) other = v;
      }
    }
    var items = [{ value: target, role: 'target' }];
    if (rival != null) items.push({ value: rival, role: 'rival' });
    if (other != null) items.push({ value: other, role: 'other' });
    return items;
  }

  /* The settings example line for a counting span, the Numbers
   * pattern from word-quest-settings: deterministic picks —
   * the span's low, middle and high numbers, named. */
  function examplesLine(span) {
    if (!span) return '';
    var picks = [];
    [span.lower,
     Math.floor((span.lower + span.upper) / 2),
     span.upper].forEach(function (v) {
      if (picks.indexOf(v) < 0) picks.push(v);
    });
    return 'Examples: ' + picks.join(' · ');
  }

  var api = { MAX_NUMBER: MAX_NUMBER, numberName: numberName,
    countSteps: countSteps, chantText: chantText, chantPlan: chantPlan,
    digitsOf: digitsOf, swapDigits: swapDigits, rivalFor: rivalFor,
    relationFor: relationFor, rivalOpeningPlan: rivalOpeningPlan,
    trioFor: trioFor, examplesLine: examplesLine };
  root.CountingBank = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
