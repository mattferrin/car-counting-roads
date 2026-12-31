'use strict';
/* The Shapes bank (shapes-bank.js): pure data and pure logic —
 * the nine Stage 1 shapes in strict introduction order, each
 * shape's countable attribute, true rival, silhouette
 * segments, the chant as data (whole → counted → whole), and
 * the trio rule (target + true rival + one other, introduced
 * shapes only). No DOM, no audio.
 * Run: node shapes-bank.test.cjs */
const assert = require('node:assert/strict');
const B = require('./shapes-bank.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const zero = () => 0;

/* ---- the FINAL Stage 1 list and order ---- */
{
  deep(B.ids(), ['circle', 'square', 'triangle', 'rectangle', 'oval',
    'diamond', 'heart', 'star', 'pentagon'],
    'Stage 1: the final nine, in introduction order');
  eq(B.shape('hexagon'), null, 'Hexagon opens Stage 2 — it is NOT Stage 1 content');
  B.SHAPES.forEach((s, i) => eq(s.order, i + 1, `${s.id}: order is its list position`));
}

/* ---- attributes and rivals ---- */
{
  const want = {
    circle: [0, 0, 'oval'], square: [4, 4, 'rectangle'],
    triangle: [3, 3, 'square'], rectangle: [4, 4, 'square'],
    oval: [0, 0, 'circle'], diamond: [4, 4, 'square'],
    heart: [0, 0, 'star'], star: [0, 0, 'heart'],
    pentagon: [5, 5, 'square']
  };
  for (const id of B.ids()) {
    const s = B.shape(id);
    eq(s.sides, want[id][0], `${id}: sides`);
    eq(s.corners, want[id][1], `${id}: corners`);
    eq(s.rival, want[id][2], `${id}: true rival`);
    eq(s.name, id, `${id}: taught name is its id (oval is "oval")`);
  }
  eq(B.shape('star').countKind, 'points', 'Star counts points, not sides');
  eq(B.shape('star').count, 5, 'Star: five points');
  eq(B.shape('oval').formalNameVariant, 'ellipse',
    'oval records ellipse as its formal-name variant only');
  ok(!('formalNameVariant' in B.shape('circle')),
    'only oval carries a formal-name variant');
  const diamond = B.shape('diamond');
  eq(diamond.debutAfter, 'rectangle',
    'Diamond spacing hook: gated on Rectangle consolidation');
  ok(diamond.debutGap >= 3,
    'Diamond spacing hook: a real gap after Rectangle, not the next encounter');
}

/* ---- silhouettes: one segment per counted side ---- */
{
  for (const id of B.ids()) {
    const s = B.shape(id);
    if (s.countKind === 'sides') {
      eq(s.segments.length, s.sides, `${id}: one outline segment per side`);
    } else if (s.countKind === 'points') {
      eq(s.points.length, 5, 'star: five point markers for the trace');
      eq(s.segments.length, 1, 'star: one outline path under its points');
    } else {
      eq(s.segments.length, 1, `${id}: one unbroken loop, never traced by a count`);
    }
    const svg = B.svgFor(s);
    ok(svg.includes('viewBox="0 0 100 100"'), `${id}: own-drawn SVG`);
    ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(svg),
      `${id}: no emoji or OS glyphs in the art`);
  }
  ok(B.svgFor(B.shape('triangle')).includes('50 8'),
    'triangle is prototypical: point-up');
  ok(B.svgFor(B.shape('rectangle')).includes('94 26'),
    'rectangle is prototypical: horizontal, long');
  ok(B.svgFor(B.shape('diamond')).includes('50 6'),
    'diamond is prototypical: point-up');
  ok(B.svgFor(B.shape('pentagon')).includes('data-seg="4"'),
    'pentagon traces five sides');
}

/* ---- the chant as data: whole → counted → whole ---- */
{
  eq(B.chantText(B.shape('square')),
    'Square — zero, one, two, three, four sides — square!',
    'square chant: the count starts from zero');
  eq(B.chantText(B.shape('triangle')),
    'Triangle — zero, one, two, three sides — triangle!', 'triangle chant');
  eq(B.chantText(B.shape('rectangle')),
    'Rectangle — zero, one, two, three, four sides — rectangle!',
    'rectangle chant');
  eq(B.chantText(B.shape('diamond')),
    'Diamond — zero, one, two, three, four sides — diamond!', 'diamond chant');
  eq(B.chantText(B.shape('circle')),
    'Circle — circle!', 'circle does not count: whole, whole, no middle');
  eq(B.chantText(B.shape('oval')),
    'Oval — oval!', 'oval does not count; its name is oval');
  eq(B.chantText(B.shape('heart')),
    'Heart — heart!', 'heart does not count');
  eq(B.chantText(B.shape('star')),
    'Star — zero, one, two, three, four, five points — star!',
    'star counts its points, from zero');
  eq(B.chantText(B.shape('pentagon')),
    'Pentagon — zero, one, two, three, four, five sides — pentagon!',
    'pentagon chant');
  /* The non-counting shapes stand outside the counting frame
   * entirely (Matt, 2026-12-30): no shape declares a 'zero'
   * count, and their chants carry no count language and no
   * steps — they are named, never counted. */
  ok(B.SHAPES.every((s) => s.countKind !== 'zero'),
    "no shape declares the retired 'zero' countKind");
  for (const id of ['circle', 'oval', 'heart']) {
    const s = B.shape(id);
    eq(s.countKind, 'none', `${id}: a non-counting kind`);
    deep(B.countSteps(s), [], `${id}: no counted steps`);
    eq(B.chantPlan(s).filter((p) => p.part === 'step').length, 0,
      `${id}: the plan has no steps`);
    ok(!/sides|corners/.test(B.chantText(s)),
      `${id}: the chant names no sides or corners`);
  }
  deep(B.countSteps(B.shape('square')), [0, 1, 2, 3, 4],
    'square counts from zero to four');
  const plan = B.chantPlan(B.shape('square'));
  eq(plan[0].part, 'whole', 'plan opens with the whole');
  eq(plan[plan.length - 1].part, 'whole', 'plan closes with the whole');
  deep(plan.filter((p) => p.part === 'step').map((p) => p.value),
    [0, 1, 2, 3, 4], 'plan steps are zero, then the counted sides');
  deep(plan.filter((p) => p.part === 'step').map((p) => p.trace),
    [null, 0, 1, 2, 3],
    'zero traces nothing; each side from one traces its own segment');
  const zeroStep = plan.find((p) => p.part === 'step');
  ok('trace' in zeroStep && zeroStep.trace === null,
    'the zero step carries an explicit trace: null, not an omitted field');
  const starPlan = B.chantPlan(B.shape('star'));
  deep(starPlan.filter((p) => p.part === 'step').map((p) => p.trace),
    [null, 0, 1, 2, 3, 4],
    'star: zero traces nothing, then its five points in order');
}

/* ---- trios: target + true rival + one other, introduced only ---- */
{
  const all = B.ids();
  for (const id of all) {
    const trio = B.trioFor(id, all, zero);
    eq(trio.length, 3, `${id}: a trio of three`);
    eq(trio[0].id, id, `${id}: the target leads the draw`);
    ok(trio.some((t) => t.role === 'rival' && t.id === B.shape(id).rival),
      `${id}: its true rival is in the trio when introduced`);
    eq(new Set(trio.map((t) => t.id)).size, 3, `${id}: three distinct shapes`);
  }
  /* Circle first: its rival Oval is not yet introduced, so
   * the trio is the target + two introduced others — the
   * rival rule yields to the introduction rule. */
  const first = B.trioFor('circle', ['circle', 'square', 'triangle'], zero);
  deep(first.map((t) => t.id).sort(), ['circle', 'square', 'triangle'],
    'circle debut: no unintroduced rival in the trio');
  ok(first.every((t) => t.role !== 'rival'),
    'circle debut: nothing is labelled rival before Oval exists');
  /* Square with Rectangle introduced: the classic pair. */
  const sq = B.trioFor('square', ['circle', 'square', 'triangle', 'rectangle'], zero);
  ok(sq.some((t) => t.role === 'rival' && t.id === 'rectangle'),
    'square meets rectangle once rectangle is introduced');
}

console.log(`shapes-bank.test.cjs: ${checks} checks passed`);
