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
      eq(s.segments.length, 1, `${id}: one unbroken loop to trace`);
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
    'Square — one, two, three, four sides — square!', 'square chant');
  eq(B.chantText(B.shape('triangle')),
    'Triangle — one, two, three sides — triangle!', 'triangle chant');
  eq(B.chantText(B.shape('circle')),
    'Circle — zero sides, zero corners — circle!', 'circle: the zero chant');
  eq(B.chantText(B.shape('oval')),
    'Oval — zero sides, zero corners — oval!', 'oval: the zero chant, name is oval');
  eq(B.chantText(B.shape('heart')),
    'Heart — zero sides, zero corners — heart!', 'heart: the zero chant');
  eq(B.chantText(B.shape('star')),
    'Star — one, two, three, four, five points — star!', 'star counts its points');
  eq(B.chantText(B.shape('pentagon')),
    'Pentagon — one, two, three, four, five sides — pentagon!', 'pentagon chant');
  deep(B.countSteps(B.shape('circle')), [0], 'zero shapes count the one zero');
  deep(B.countSteps(B.shape('square')), [1, 2, 3, 4], 'square counts to four');
  const plan = B.chantPlan(B.shape('square'));
  eq(plan[0].part, 'whole', 'plan opens with the whole');
  eq(plan[plan.length - 1].part, 'whole', 'plan closes with the whole');
  deep(plan.filter((p) => p.part === 'step').map((p) => p.value),
    [1, 2, 3, 4], 'plan steps are the counted sides');
  deep(plan.filter((p) => p.part === 'step').map((p) => p.trace),
    [0, 1, 2, 3], 'each counted side traces its own segment');
  const starPlan = B.chantPlan(B.shape('star'));
  deep(starPlan.filter((p) => p.part === 'step').map((p) => p.trace),
    [0, 1, 2, 3, 4], 'star steps trace its five points');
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
