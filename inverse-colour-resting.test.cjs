'use strict';
/* The inverse compare colouring's RESTING state (Matt's hard
 * rule, 2026-12-27: colour applied before anything dances,
 * never taken away while the board shows).
 *
 * PR #167's device failure root cause: the colouring's resting
 * state — pill fill and value shift — lived only inside the
 * iv-match / iv-shift animations' forwards fill, so any dance
 * class that set the `animation` shorthand replaced the
 * animation list and stripped fill and shift off its terms for
 * seconds at a time. The jsdom choreography suite could not
 * see it: it never loads a stylesheet, and its colour
 * assertions checked class presence only.
 *
 * This suite closes that hole the way pattern-undo-return's
 * hit-testing pin does: the page's REAL linked cascade is
 * applied to the booted DOM and the assertions read
 * getComputedStyle — the resolved background and transform of
 * the real coloured terms — before, during and after a full
 * Speak replay, plus after a tap-stop. On the pre-fix CSS the
 * number terms compute to a transparent background and a
 * `none` transform (their state exists only in keyframes);
 * with the resting state as plain declarations they compute
 * to their REGION fill (Matt, 2026-12-27: a background tint
 * per colour group — sequence pale blue, ones amber, totals
 * plum, the same in both boxes) and the shifted transform at
 * every phase, whatever dance classes come and go. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const source = readFileSync('inverse-quest.js', 'utf8');
const css = readFileSync('inverse-quest.css', 'utf8');

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

function setup(path) {
  const {window} = new JSDOM(readFileSync(path.includes('addition') ? 'addition-quest.html' : 'cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only'
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  /* quest-celebration.js loads before the pair, as on the pages: its Speak is the shared component. */
  window.eval(readFileSync('quest-celebration.js', 'utf8'));
  window.eval(readFileSync('arrow-render.js', 'utf8'));
  window.eval(source);
  /* The real cascade: every sheet the page links, in link
   * order, applied as style elements (jsdom does not fetch
   * linked sheets under outside-only). */
  const doc = window.document;
  for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) {
    const href = link.getAttribute('href').split('?')[0];
    const style = doc.createElement('style');
    style.textContent = readFileSync(href, 'utf8');
    doc.head.appendChild(style);
  }
  return window;
}

/* Mount a completed pair (the choreography suite's drive) with
 * a stubbed full-song surface, under a fake clock. */
function completedPair({ones = 3} = {}) {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']
  });
  const song = { lead: null, live: false,
    play(lead) { song.lead = lead; song.live = true;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    playing() { return song.live; },
    fade() { song.live = false; } };
  const total = 10 + ones;
  const view = w.InverseQuest.mount({a: total, b: ones, operation: 'cancellation', inverse: 2},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'), { song });
  const plan = w.CountingPlan.plan({operation: 'subtraction',
    left: total, right: ones, destSide: 'left', amount: ones});
  return { w, doc, clock, song, view, plan,
    board: doc.querySelector('.iv-board') };
}

async function driveToCompletion(t) {
  for (const beat of t.plan.beats) {
    t.view.beat(beat);
    await flush();
  }
  t.view.complete();
  await flush();
  assert.ok(t.board.classList.contains('iv-compare'), 'pair completed: board coloured');
  assert.ok(t.doc.querySelector('.iv-replay'), 'speak button present at completion');
}

function colouredTerms(doc) {
  return [...doc.querySelectorAll(
    '.iv-lane .iv-left, .iv-lane .iv-right, .iv-lane .iv-fixed')];
}
function colouredSigns(doc) {
  return [...doc.querySelectorAll('.iv-lane .op-sign, .iv-lane .iv-op-eq')]
    .filter(el => el.style.getPropertyValue('--off'));
}

/* The region fills, by role class: the colouring's three
 * groups (see inverse-quest.css). */
const REGION_FILL = {
  'iv-left': 'rgb(220, 233, 247)',
  'iv-right': 'rgb(246, 223, 174)',
  'iv-fixed': 'rgb(239, 217, 232)'
};
/* The resting-state probe: every coloured term computes to
 * its REGION's pill fill and to a real (non-none) transform,
 * and every centred sign to a real transform — identical to
 * the baseline captured at completion, at every phase. */
function probeResting(t, baseline, label) {
  const terms = colouredTerms(t.doc);
  assert.ok(terms.length >= 16, label + ': the completed board carries its terms');
  terms.forEach((term, i) => {
    const cs = t.w.getComputedStyle(term);
    const role = ['iv-left', 'iv-right', 'iv-fixed']
      .find(c => term.classList.contains(c));
    assert.equal(cs.backgroundColor, REGION_FILL[role],
      label + ': term ' + i + ' keeps its region fill (' + role + ')');
    assert.notEqual(cs.transform, 'none',
      label + ': term ' + i + ' keeps its value shift');
    assert.equal(cs.transform, baseline.terms[i],
      label + ': term ' + i + ' transform is its resting transform');
  });
  colouredSigns(t.doc).forEach((sign, i) => {
    const cs = t.w.getComputedStyle(sign);
    assert.equal(cs.transform, baseline.signs[i],
      label + ': sign ' + i + ' keeps its centred offset');
  });
  assert.ok(t.board.classList.contains('iv-compare'),
    label + ': the colouring itself is still applied');
}
function captureBaseline(t) {
  return {
    terms: colouredTerms(t.doc).map(term => t.w.getComputedStyle(term).transform),
    signs: colouredSigns(t.doc).map(sign => t.w.getComputedStyle(sign).transform)
  };
}

async function restingStateTest() {
  const t = completedPair();
  await driveToCompletion(t);
  const baseline = captureBaseline(t);
  probeResting(t, baseline, 'at completion');
  // Colour fully landed (3220ms for this pair's step data).
  t.clock.tick(3300);
  probeResting(t, baseline, 'after the colouring settles');
  // A full Speak replay, probed mid-dance (answer landing and
  // label, when the old dance held its classes on the terms)
  // and after the dance ends.
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'replay dance running');
  t.clock.tick(5015);
  probeResting(t, baseline, 'during the replay (answer landing)');
  t.clock.tick(6810 - 5015);
  probeResting(t, baseline, 'during the replay (label)');
  t.clock.tick(19765 + 1500);
  probeResting(t, baseline, 'after the replay ends');
  // A second replay, tap-stopped mid-dance: colour still on.
  // (The first song has ended by now; the stub's live flag
  // falls with it, as the transport's playing() does.)
  t.song.live = false;
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'second replay running');
  t.clock.tick(3000);
  const other = t.doc.createElement('button');
  t.doc.body.appendChild(other);
  other.click();
  await flush();
  assert.ok(!t.board.classList.contains('iv-dancing'), 'tap stopped the dance');
  probeResting(t, baseline, 'after a tap-stop');
  t.view.remove();
  t.clock.uninstall();
  t.w.close();
}

/* Structural pins: the resting state is declared, and no
 * forwards fill remains for a dance to lose. */
function structuralTest() {
  assert.ok(/\.iv-compare \.iv-left,\.iv-compare \.iv-right \{\s*background:var\(--match\)/.test(css),
    'the pill fill is a plain background declaration on the coloured terms');
  assert.ok(css.includes('.iv-compare .iv-left {--match:#DCE9F7}') &&
    css.includes('.iv-compare .iv-right {--match:#F6DFAE}') &&
    css.includes('.iv-compare .iv-fixed {background:#EFD9E8}'),
    'the region tints are the declared resting fills: sequence blue, ones amber, totals plum');
  assert.ok(/\.iv-compare \.iv-row :is\(\.iv-left,\.iv-right,\.iv-fixed\) \{\s*transform:translateX\(var\(--off\)\)/.test(css),
    'the value shift is a plain transform declaration on the coloured terms');
  assert.ok(/\.iv-compare \.iv-row > :is\(\.op-sign,\.iv-op-eq\) \{\s*transform:translateX\(var\(--off\)\)/.test(css),
    'the signs\' centred offset is a plain transform declaration');
  const compareAnimations = css.match(/\.iv-compare[^{]*\{[^}]*animation:[^}]*\}/g) || [];
  assert.ok(compareAnimations.length >= 3, 'the compare entrance animations are present');
  for (const rule of compareAnimations) {
    assert.ok(!/forwards|both/.test(rule),
      'no compare animation carries a forwards fill: ' + rule.slice(0, 60));
  }
  const matchFrames = css.match(/@keyframes iv-match \{[^}]*\}/);
  assert.ok(matchFrames && !/background/.test(matchFrames[0]),
    'iv-match no longer paints the fill in its keyframes');
}

/* The pair cross and its bond (Matt, 2026-12-29): the cross is a
 * neutral UI mark in the corridor slate family — never red — and
 * while a pair's cross shows, a solid slate bond runs the path's
 * span behind it, living exactly as long as the cross does. Read
 * through the real cascade, like the resting state above: on the
 * pre-fix CSS the mark computes to rgb(143, 53, 42), the halo to
 * its red twin, and the path's ::before computes to no content
 * in every state. */
const SLATE = 'rgb(82, 100, 115)';
async function pairBondTest() {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  const view = w.InverseQuest.mount({a: 13, b: 3, operation: 'cancellation', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'), {});
  const bondOf = p => w.getComputedStyle(p, '::before');
  const paths = [...doc.querySelectorAll('.iv-path')];
  assert.equal(paths.length, 3, 'three pair routes on the 13 - 3 board');
  for (const p of paths) {
    assert.equal(bondOf(p).content, 'none', 'no bond before any cross shows');
    assert.equal(w.getComputedStyle(p.querySelector('.iv-mark')).color, SLATE,
      'the mark (here the × text fallback, coloured by inheritance) is slate, not red');
    assert.equal(w.getComputedStyle(p.querySelector('.iv-cross')).color, SLATE,
      'the cross seat is slate, not red');
  }
  // The guidance half still paints its segment while no cross
  // shows on its route: travel/retrace halves are untouched.
  const nextUpper = doc.querySelector('.iv-upper.iv-next');
  assert.ok(nextUpper, 'a next route is cued before the first beat');
  assert.equal(w.getComputedStyle(nextUpper).backgroundColor, 'rgb(50, 95, 118)',
    'the iv-next guidance segment keeps the path colour at rest');
  const plan = w.CountingPlan.plan({operation: 'subtraction',
    left: 13, right: 3, destSide: 'left', amount: 1});
  view.beat(plan.beats[0]);
  await flush();
  const paired = doc.querySelector('.iv-path:has(> .iv-cross.iv-pair)');
  assert.ok(paired, 'the beaten pair shows its cross');
  const bond = bondOf(paired);
  assert.equal(bond.backgroundColor, SLATE, 'the pair bond is solid slate');
  assert.equal(bond.width, '3px', 'the pair bond is the corridor 3px');
  const pairedCars = doc.querySelectorAll('.iv-car.iv-paired');
  assert.equal(pairedCars.length, 2, 'the pair cars wear the pairing halo');
  assert.ok(w.getComputedStyle(pairedCars[0]).boxShadow
    .includes('rgba(82, 100, 115, 0.55)'), 'the pairing halo is slate, not red');
  for (const p of paths) if (p !== paired)
    assert.equal(bondOf(p).content, 'none', 'unpaired routes carry no bond');
  view.remove();
  clock.uninstall();
  w.close();
}

/* Stage 2 addition: crosses arrive clipped (iv-half, mark
 * hidden) — the bond lives there too, for exactly the cross's
 * lifetime, and the retrace halves keep their declarations. */
async function clippedBondTest() {
  const w2 = setup('/test/addition-quest.html?inverse=add');
  const doc2 = w2.document;
  const view2 = w2.InverseQuest.mount({a: 10, b: 3, operation: 'addition', inverse: 2},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc2.querySelector('#choice-row'), {});
  const halves = [...doc2.querySelectorAll('.iv-path')];
  assert.ok(halves.length && halves.every(p =>
    p.querySelector('.iv-cross').classList.contains('iv-half')),
    'stage 2 addition crosses arrive clipped');
  for (const p of halves) {
    assert.equal(w2.getComputedStyle(p, '::before').backgroundColor, SLATE,
      'the bond shows under a clipped cross');
    assert.equal(w2.getComputedStyle(p.querySelector('.iv-mark')).display, 'none',
      'the clipped cross still hides its mark');
  }
  assert.ok(css.includes('.iv-old,.iv-next {background:currentColor; opacity:.32}') &&
    css.includes('.iv-next {opacity:.85}') &&
    css.includes('.iv-next:after,.iv-old:after'),
    'the travel halves and their arrowheads keep their declarations');
  view2.remove();
  w2.close();
}

(async () => {
  structuralTest();
  await restingStateTest();
  await pairBondTest();
  await clippedBondTest();
  console.log('inverse-colour-resting.test.cjs: resting state holds before, during and after a full replay; pair cross slate with its bond');
})().catch(error => { console.error(error); process.exit(1); });
