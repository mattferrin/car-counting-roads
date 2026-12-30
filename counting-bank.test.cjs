'use strict';
/* Count Solve's number bank (counting-bank.js): pure data and
 * pure logic — number names, Matt's counting rule (2026-12-29:
 * by ones below the tens point; at and past it, by tens to the
 * last full ten, then by ones to finish), the chant as data
 * (whole → counted → whole), the rival and trio arithmetic,
 * and the settings example line. No DOM, no audio.
 * Run: node counting-bank.test.cjs */
const assert = require('node:assert/strict');
const B = require('./counting-bank.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const zero = () => 0;

/* ---- names ---- */
{
  eq(B.numberName(0), 'zero', 'name: 0');
  eq(B.numberName(7), 'seven', 'name: 7');
  eq(B.numberName(10), 'ten', 'name: 10');
  eq(B.numberName(13), 'thirteen', 'name: 13');
  eq(B.numberName(20), 'twenty', 'name: 20');
  eq(B.numberName(34), 'thirty-four', 'name: 34 hyphenates');
  eq(B.numberName(40), 'forty', 'name: 40 (not fourty)');
  eq(B.numberName(99), 'ninety-nine', 'name: 99');
  eq(B.numberName(100), 'one hundred', 'name: 100, the settings ceiling');
}

/* ---- the counting rule ---- */
{
  deep(B.countSteps(0), [], 'zero counts nothing');
  deep(B.countSteps(1), [1], 'one counts itself');
  deep(B.countSteps(5), [1, 2, 3, 4, 5], 'below ten: by ones');
  deep(B.countSteps(9), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'nine: by ones to the end');
  deep(B.countSteps(10), [10], 'ten itself is one full ten, no ones after');
  deep(B.countSteps(11), [10, 11], 'eleven: the ten, then ones');
  deep(B.countSteps(20), [10, 20], 'twenty: tens only');
  deep(B.countSteps(34), [10, 20, 30, 31, 32, 33, 34],
    'thirty-four: tens to the last full ten, then ones — Matt\u2019s rule verbatim');
  deep(B.countSteps(40), [10, 20, 30, 40], 'forty: lands on a full ten, stops');
  deep(B.countSteps(100),
    [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 'one hundred: tens all the way');
  for (let n = 0; n <= 100; n++) {
    const steps = B.countSteps(n);
    if (n === 0) { deep(steps, [], 'zero: empty'); continue; }
    eq(steps[steps.length - 1], n, `steps for ${n} end at the number itself`);
    ok(steps.every((v, i) => i === 0 || v > steps[i - 1]),
      `steps for ${n} strictly increase`);
  }
}

/* ---- the chant as data: whole → counted → whole ---- */
{
  eq(B.chantText(5), 'Five — one, two, three, four, five — five.',
    'chant: whole, counted by ones, whole');
  eq(B.chantText(34),
    'Thirty-four — ten, twenty, thirty, thirty-one, thirty-two, ' +
    'thirty-three, thirty-four — thirty-four.',
    'chant: the tens rule inside the chant');
  eq(B.chantText(0), 'Zero — zero.', 'chant: zero is the name twice');
  eq(B.chantText(10), 'Ten — ten — ten.', 'chant: ten counts itself once');
  const plan = B.chantPlan(34);
  eq(plan[0].part, 'whole', 'plan opens with the whole');
  eq(plan[plan.length - 1].part, 'whole', 'plan closes with the whole');
  deep(plan.filter((p) => p.part === 'step').map((p) => p.value),
    B.countSteps(34), 'plan steps are the counted sequence');
  deep(plan.filter((p) => p.part === 'whole').map((p) => p.value),
    [34, 34], 'plan wholes are the number, twice');
}

/* ---- rivals and trios ---- */
{
  eq(B.swapDigits(34), 43, 'swap: 34 → 43');
  eq(B.swapDigits(33), null, 'swap: equal digits have no swap');
  eq(B.swapDigits(7), null, 'swap: one digit has no swap');
  eq(B.rivalFor(5, { lower: 0, upper: 10 }, zero), 6,
    'rival: off by one first (draw 0 takes +1)');
  eq(B.rivalFor(0, { lower: 0, upper: 10 }, zero), 1, 'rival of zero is one');
  eq(B.rivalFor(10, { lower: 0, upper: 10 }, zero), 9, 'rival of ten is nine');
  eq(B.rivalFor(34, { lower: 11, upper: 40 }, zero), 35,
    'rival: off by one beats the digit swap');
  eq(B.rivalFor(5, { lower: 5, upper: 5 }, zero), null,
    'rival: a one-number span has none');

  const spans = [{ lower: 0, upper: 10 }, { lower: 11, upper: 40 },
    { lower: 0, upper: 100 }, { lower: 5, upper: 7 }, { lower: 0, upper: 3 }];
  for (const span of spans) {
    for (let t = span.lower; t <= span.upper; t++) {
      const r = B.rivalFor(t, span, zero);
      ok(r === null || (r !== t && r >= span.lower && r <= span.upper),
        `rival of ${t} in ${span.lower}–${span.upper} is in-span and other`);
      const trio = B.trioFor(t, span, zero);
      const values = trio.map((i) => i.value);
      eq(new Set(values).size, values.length,
        `trio for ${t} in ${span.lower}–${span.upper} is distinct`);
      eq(trio.filter((i) => i.role === 'target').length, 1,
        'trio has exactly one target');
      eq(trio.find((i) => i.role === 'target').value, t,
        'the trio target is the number itself');
      eq(trio.length, 3, 'a trio of three wherever three numbers stand');
      if (r !== null) {
        eq(trio.find((i) => i.role === 'rival').value, r,
          'the trio rival is the rival');
      }
    }
  }
}

/* ---- the rival fact: relation and opening plan ----
 * The praise rebalance (Matt, 2026-12-29): the rival's
 * answer is "Almost!" + the TRUE fact, composed of vouched
 * units — never praise, never a generic line. Every rival
 * rivalFor can deal has a relation; anything else earns
 * no fact at all. */
{
  eq(B.relationFor(6, 5), 'one-more', 'fact: one more');
  eq(B.relationFor(4, 5), 'one-less', 'fact: one less');
  eq(B.relationFor(15, 5), 'ten-more', 'fact: ten more');
  eq(B.relationFor(24, 34), 'ten-less', 'fact: ten less');
  eq(B.relationFor(43, 34), 'swap', 'fact: the digit swap');
  eq(B.relationFor(5, 5), null, 'fact: the target itself has none');
  eq(B.relationFor(7, 5), null, 'fact: off by two is no rival relation');
  eq(B.relationFor(10, 1), null, 'fact: 10 is not 1\u2019s swap (a trailing zero)');
  for (const span of [{ lower: 0, upper: 10 }, { lower: 0, upper: 100 },
      { lower: 11, upper: 40 }, { lower: 5, upper: 7 }]) {
    for (let t = span.lower; t <= span.upper; t++) {
      const r = B.rivalFor(t, span, zero);
      if (r !== null) {
        ok(B.relationFor(r, t) !== null,
          `fact: every dealt rival has one (rival ${r} of ${t})`);
      }
    }
  }
  deep(B.rivalOpeningPlan(6, 5),
    [{ phrase: 'almost' }, { value: 6 },
     { phrase: 'rel-one-more' }, { value: 5 }],
    'opening: "Almost! Six is one more than five." as units');
  deep(B.rivalOpeningPlan(43, 34),
    [{ phrase: 'almost' }, { value: 43 },
     { phrase: 'rel-swap' }, { value: 34 }],
    'opening: the swap fact names both numbers');
  deep(B.rivalOpeningPlan(7, 5), [{ phrase: 'almost' }],
    'opening: no relation, no fact — "Almost!" alone, never filler');
  const spoken = JSON.stringify(B.rivalOpeningPlan(6, 5)) +
    JSON.stringify(B.rivalOpeningPlan(43, 34));
  ok(!/praise|good|great/.test(spoken),
    'opening: no praise unit can appear in a rival response');
}

/* ---- the settings example line ---- */
{
  eq(B.examplesLine({ lower: 0, upper: 10 }), 'Examples: 0 · 5 · 10',
    'examples: low, middle, high of the default span');
  eq(B.examplesLine({ lower: 11, upper: 40 }), 'Examples: 11 · 25 · 40',
    'examples: the tens span');
  eq(B.examplesLine({ lower: 4, upper: 4 }), 'Examples: 4',
    'examples: a single-number span names it once');
  eq(B.examplesLine(null), '', 'examples: no span, no line');
}

console.log(`counting-bank: ${checks} checks passed`);
