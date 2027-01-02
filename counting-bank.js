/* Count Solve — the number bank: pure data and pure logic for
 * the counting subject (the world's objects → Number encoding,
 * Number → the world's objects decoding — Cars → Number and
 * Number → Cars in the Cars world), the declared-data half of
 * the subject the way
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

  /* The ENCODING count-off's plan (Matt, 2027-01-02 —
   * a closed ruling, scoped to the encoding submit
   * alone): after a correct encoding submit, the number
   * is counted off PURE — zero, one, two, …, N, by ones,
   * every segment a counted step in the counting voice.
   * No whole-number bookends: the target is not announced
   * before the count and not repeated after it; the
   * count's last word IS the answer. This plan is
   * deliberately NOT the chant's: the chant (chantPlan —
   * the question chant, Hear again, and decoding's
   * correct response) keeps its whole → counted → whole
   * shape, and the count-aloud (countSteps) keeps the
   * tens rule — the count-off is a third, separate plan
   * so neither shape can drift the other. */
  function countOffPlan(n) {
    n = Math.floor(Number(n));
    var plan = [];
    if (!(n >= 0)) return plan;
    for (var v = 0; v <= n; v++) plan.push({ value: v, part: 'step' });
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

  /* The difficulty ladder, declared once, in this subject's
   * own terms: number bands. The age presets (age-presets.js)
   * pick a rung per operation; the rung is the WORKING BAND —
   * where in the span the child's piles live — while the span
   * itself stays the eligibility ceiling. The two directions
   * are not symmetric (the audit, 2026-12-31): counting a
   * pile and naming it (encoding) is capped by how large a
   * pile a child can count reliably, while finding the pile
   * for a given numeral (decoding) leans on numeral reading
   * and runs half a band ahead — each decoding rung is its
   * encoding rung's upper half. Zero rides the first rung
   * only: it is introduced there, and higher bands work
   * above it. */
  var LADDER_RUNGS = {
    c1: { lo: 0, hi: 5 }, c2: { lo: 1, hi: 10 },
    c3: { lo: 3, hi: 20 }, c4: { lo: 8, hi: 30 },
    c5: { lo: 15, hi: 50 },
    c1d: { lo: 3, hi: 5 }, c2d: { lo: 6, hi: 10 },
    c3d: { lo: 12, hi: 20 }, c4d: { lo: 20, hi: 30 },
    c5d: { lo: 33, hi: 50 }
  };
  var LADDER_ORDER = {
    encoding: ['c1', 'c2', 'c3', 'c4', 'c5'],
    decoding: ['c1d', 'c2d', 'c3d', 'c4d', 'c5d']
  };
  function ladderItems(id) {
    var rung = LADDER_RUNGS[id];
    if (!rung) return [];
    var ids = [];
    for (var v = rung.lo; v <= rung.hi; v++) ids.push(String(v));
    return ids;
  }
  var LADDER = { rungs: LADDER_RUNGS, order: LADDER_ORDER,
    itemsFor: ladderItems };

  var api = { MAX_NUMBER: MAX_NUMBER, numberName: numberName,
    countSteps: countSteps, chantText: chantText, chantPlan: chantPlan,
    countOffPlan: countOffPlan,
    digitsOf: digitsOf, swapDigits: swapDigits, rivalFor: rivalFor,
    trioFor: trioFor, examplesLine: examplesLine, LADDER: LADDER };
  root.CountingBank = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
