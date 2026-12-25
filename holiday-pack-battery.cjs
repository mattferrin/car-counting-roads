'use strict';
/* Shared holiday-pack behaviour battery.
 *
 * Every seasonal pack is the same lifecycle, timing, placement and
 * particle budgets with different data (artwork pools, fallback,
 * topper, music) — since the holiday-engine dedup that lifecycle
 * lives once in holiday-engine.js and each pack file is data only.
 * Until now each pack carried a hand-copied suite, and the copies
 * drifted: New Year generalised the topper into a data field
 * (topperIcon) and Christmas was never back-ported, so its
 * showTopper hardcoded the tree. This battery is the one set of
 * behaviour assertions every pack must pass, parameterised by the
 * pack's data. A new pack fills in a spec and inherits the whole
 * battery; per-pack suites keep only pack-specific data checks
 * (exact melodies, palettes, vocabulary bans).
 *
 * A spec is validated before anything boots, and the live pack
 * data is validated against it: a pack entry missing a required
 * field (no topperIcon, a pool short an icon, no chime) is
 * rejected here, in the suite, not on a kid's iPad. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };
const { installVirtualTime } = require('./quest-test-harness.cjs');

const POOLS = ['ambientIcons', 'accentIcons', 'moveIcons', 'solveIcons'];
const PACK_FIELDS = ['snowIcon', 'topperIcon', ...POOLS,
  'jingle', 'jingleStep', 'chime', 'chimeStep'];

/* Spec validation: the contract a pack author fills in. Throws on
 * the first missing or inconsistent field. */
function validatePackSpec(spec) {
  assert.ok(spec && typeof spec === 'object', 'a pack spec is required');
  for (const field of ['id', 'file', 'cssFile', 'otherId', 'icons', 'fallback', 'topper'])
    assert.ok(spec[field], 'pack spec is missing ' + field);
  assert.ok(Array.isArray(spec.icons) && spec.icons.length === 11,
    spec.id + ': a pack ships exactly eleven icons');
  assert.equal(new Set(spec.icons).size, 11, spec.id + ': the eleven icons are distinct');
  assert.ok(spec.icons.includes(spec.fallback),
    spec.id + ': the fallback icon is one of the eleven');
  assert.ok(spec.icons.includes(spec.topper),
    spec.id + ': the topper icon is one of the eleven');
  assert.notEqual(spec.otherId, spec.id, spec.id + ': otherId names a different pack');
  return spec;
}

/* Live-data validation: the pack's own PACKS entry, as loaded,
 * against the spec. This is the assertion Christmas fails until
 * its topper is data-driven like every other pack's. */
function validatePackData(pack, spec) {
  assert.ok(pack, spec.id + ': the pack file defines its PACKS entry');
  for (const field of PACK_FIELDS)
    assert.ok(pack[field] !== undefined && pack[field] !== null,
      spec.id + ': PACKS entry is missing required field ' + field);
  assert.equal(pack.snowIcon, spec.fallback, spec.id + ': fallback icon matches the spec');
  assert.equal(pack.topperIcon, spec.topper,
    spec.id + ': the topper comes from the topperIcon data field, not a hardcoded asset');
  for (const pool of POOLS)
    assert.deepEqual([...pack[pool]].sort(), [...spec.icons].sort(),
      spec.id + ': ' + pool + ' is the full eleven-icon set');
  assert.ok(Array.isArray(pack.jingle) && pack.jingle.length >= 2 &&
    pack.jingle.every(n => typeof n === 'number'),
    spec.id + ': the jingle is a note sequence');
  assert.ok(typeof pack.jingleStep === 'number' && pack.jingleStep > 0,
    spec.id + ': the jingle has a step');
  assert.ok(Array.isArray(pack.chime) && pack.chime.length === 2 &&
    pack.chime.every(n => typeof n === 'number' && n > 0),
    spec.id + ': the explosion chime is two notes');
  assert.ok(typeof pack.chimeStep === 'number' && pack.chimeStep > 0,
    spec.id + ': the chime has a step');
  return pack;
}

/* Boot helpers for one pack file, mirroring the per-pack suites:
 * addition-play.html supplies every hook the layer watches, except
 * the topper cases, which boot addition-quest.html for its #eq-q. */
function createPackHarness(spec) {
  validatePackSpec(spec);
  let activeVt = null;
  function mount(w) {
    const script = w.document.createElement('script');
    Object.defineProperty(w.document, 'currentScript', { value: script });
    /* The pack file is data only; the shared engine it delegates
     * to is loaded first, exactly as every page loads it before
     * the loader. */
    w.eval(read('holiday-engine.js'));
    w.eval(read(spec.file));
    w.HolidayFX = script.effects;
    w.HolidayFX.init(spec.id);
  }
  function boot(reducedMotion) {
    const dom = new JSDOM(read('addition-play.html'), {
      url: 'https://example.test/test/addition-play.html?theme=cars&max=20',
      runScripts: 'outside-only', pretendToBeVisual: true
    });
    const w = dom.window, d = w.document;
    const vt = installVirtualTime(w); activeVt = vt;
    w.matchMedia = q => ({ matches: !!reducedMotion && q.indexOf('reduce') !== -1 });
    w.eval(read('little-treasures.js'));
    mount(w);
    return { w, d, vt };
  }
  function bootQuest(reducedMotion) {
    const dom = new JSDOM(read('addition-quest.html'), {
      url: 'https://example.test/test/addition-quest.html?a=3&b=9',
      runScripts: 'outside-only', pretendToBeVisual: true
    });
    const w = dom.window, d = w.document;
    const vt = installVirtualTime(w); activeVt = vt;
    w.matchMedia = q => ({ matches: !!reducedMotion && q.indexOf('reduce') !== -1 });
    w.eval(read('little-treasures.js'));
    mount(w);
    return { w, d, vt };
  }
  const sleep = ms => activeVt.advance(ms);
  return { boot, bootQuest, sleep, mount };
}

const topperHref = spec => '#lt-' + spec.topper.split('/').join('-');

/* A pack's effective stylesheet: the shared structural sheet its
 * colours-only sheet imports, then the pack sheet itself. */
const readPackCss = spec => read('holiday-shared.css') + '\n' + read(spec.cssFile);

/* The battery itself. Resolves to the number of cases run; the
 * calling suite prints the completion line. */
async function runHolidayBattery(spec) {
  validatePackSpec(spec);
  const h = createPackHarness(spec);
  const { boot, bootQuest, sleep } = h;
  let cases = 0;

  /* 0. Negative controls: a spec or a live pack entry missing a
   * required field is rejected before it can ship. */
  {
    assert.throws(() => validatePackSpec({ ...spec, topper: undefined }),
      /missing topper/, 'a spec with no topper is rejected');
    assert.throws(() => validatePackSpec({ ...spec, icons: spec.icons.slice(1) }),
      /eleven/, 'a spec short an icon is rejected');
    /* Built from the spec, not the live pack, so the controls are
     * independent of any one pack's own defects. */
    const conforming = {
      snowIcon: spec.fallback, topperIcon: spec.topper,
      ambientIcons: spec.icons.slice(), accentIcons: spec.icons.slice(),
      moveIcons: spec.icons.slice(), solveIcons: spec.icons.slice(),
      jingle: [440, 440], jingleStep: 0.16, chime: [880, 660], chimeStep: 0.14
    };
    validatePackData(conforming, spec); /* a complete entry is accepted */
    assert.throws(() => validatePackData({ ...conforming, topperIcon: undefined }, spec),
      /topperIcon/, 'a pack entry with no topperIcon field is rejected');
    assert.throws(() => validatePackData({ ...conforming, solveIcons: undefined }, spec),
      /solveIcons/, 'a pack entry with no solve pool is rejected');
    cases++;
  }

  /* 1. Pack data contract: pools, fallback, topper, music. */
  {
    const { w } = boot(false);
    validatePackData(w.HolidayFX.PACKS[spec.id], spec);
    cases++;
  }

  /* 2. On: flag set, ambient set + lights appear, garland in its
   * own strip immediately above the navigation. */
  {
    const { d } = boot(false);
    assert.equal(d.body.dataset.holiday, spec.id, spec.id + ' activation sets its flag');
    assert.ok(d.querySelector('.holiday-snow'), 'ambient container exists');
    assert.ok(d.querySelectorAll('.holiday-flake').length >= 14, 'enough flakes for the full set');
    const ambientIcons = new Set([...d.querySelectorAll('.holiday-flake use')]
      .map(u => u.getAttribute('href')));
    assert.equal(ambientIcons.size, 11, 'all eleven icons fall at once, not an alternating pair');
    for (const href of ambientIcons)
      assert.ok(spec.icons.some(name => href === '#lt-' + name.split('/').join('-')),
        href + ' is ' + spec.id + ' artwork');
    assert.equal(d.querySelectorAll('.holiday-light').length, 16, 'a string of lights');
    const garland = d.querySelector('.holiday-garland');
    const nav = d.querySelector('.top-nav');
    assert.ok(garland && nav && garland.nextElementSibling === nav,
      'lights sit in their own strip immediately above the navigation');
    cases++;
  }

  /* 3. Off: init(null) leaves nothing behind, re-on works, and a
   * different pack's id is inert in this pack's file. */
  {
    const { w, d } = boot(false);
    assert.equal(w.HolidayFX.init(null), false, 'null switches off');
    assert.equal(d.body.dataset.holiday, undefined, 'no holiday flag when off');
    assert.equal(d.querySelector('.holiday-snow'), null, 'ambient removed when off');
    assert.equal(d.querySelector('.holiday-garland'), null, 'no light strip left behind when off');
    assert.equal(w.HolidayFX.init(spec.otherId), false,
      spec.otherId + ' is not reachable from the ' + spec.id + ' pack file');
    assert.equal(w.HolidayFX.init(spec.id), true, spec.id + ' switches back on');
    assert.equal(d.body.dataset.holiday, spec.id);
    assert.ok(d.querySelector('.holiday-snow'), 'ambient returns');
    cases++;
  }

  /* 4. Reduced motion: the flag is set (CSS gates the rest) but
   * nothing is built — no flakes, no lights, and on a quest page
   * no topper and no solve snowfall either. */
  {
    const { d } = boot(true);
    assert.equal(d.body.dataset.holiday, spec.id);
    assert.equal(d.querySelector('.holiday-flake'), null, 'no flakes under reduced motion');
    assert.equal(d.querySelector('.holiday-light'), null, 'no lights under reduced motion');
    const quest = bootQuest(true);
    quest.d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    assert.equal(quest.d.querySelector('.holiday-topper'), null, 'no topper under reduced motion');
    assert.equal(quest.d.querySelector('.holiday-stars'), null, 'no snowfall under reduced motion');
    cases++;
  }

  /* 5. Solve hook: phase -> celebrating fires a big snowfall. */
  {
    const { d } = boot(false);
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'solve fires a snowfall');
    assert.ok(d.querySelectorAll('.holiday-stars span').length >= 30, 'a big solve snowfall');
    cases++;
  }

  /* 6. Move-burst hook: two holiday riders ride the game's own
   * burst, starting where it started and flying the same way. */
  {
    const { d } = boot(false);
    const host = d.createElement('div');
    host.className = 'side';
    d.body.appendChild(host);
    const burst = d.createElement('span');
    burst.className = 'arrival-burst';
    burst.style.left = '40px'; burst.style.top = '30px';
    burst.style.setProperty('--dx', '50px'); burst.style.setProperty('--dy', '-30px');
    host.appendChild(burst);
    await tick();
    const sparkles = host.querySelectorAll('.holiday-burst');
    assert.equal(sparkles.length, 2, 'two holiday icons ride each burst batch');
    assert.equal(sparkles[0].style.left, '40px', 'rider starts where the burst started');
    assert.equal(sparkles[0].style.getPropertyValue('--dx'), '50px', 'rider flies the same way');
    cases++;
  }

  /* 7. Play hook: a plain +1 does not celebrate; a +10 landing on
   * a round number does. */
  {
    const { d } = boot(false);
    const total = d.querySelector('#total');
    assert.equal(total.textContent, '10', 'play page starts at 10');
    total.textContent = '11';
    await tick();
    assert.equal(d.querySelector('.holiday-stars'), null, 'no celebration for 11');
  }
  {
    const { d } = boot(false);
    const total = d.querySelector('#total');
    total.textContent = '20';
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'landing on 20 celebrates');
    cases++;
  }

  /* 8. Off stays inert while the game keeps playing. */
  {
    const { w, d } = boot(false);
    w.HolidayFX.init(null);
    const host = d.createElement('div');
    d.body.appendChild(host);
    const burst = d.createElement('span');
    burst.className = 'arrival-burst';
    host.appendChild(burst);
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    assert.equal(d.querySelector('.holiday-burst'), null, 'no rider when off');
    assert.equal(d.querySelector('.holiday-stars'), null, 'no snowfall when off');
    cases++;
  }

  /* 9. Explosion: one burst batch only sparkles; a second batch
   * at the same host within a blink explodes. */
  {
    const { d } = boot(false);
    const host = d.createElement('div');
    host.className = 'side';
    d.body.appendChild(host);
    const burst1 = d.createElement('span');
    burst1.className = 'arrival-burst';
    burst1.style.left = '40px'; burst1.style.top = '30px';
    host.appendChild(burst1);
    await tick();
    assert.equal(d.querySelector('.holiday-stars'), null, 'a single burst only sparkles');
    const burst2 = d.createElement('span');
    burst2.className = 'arrival-burst';
    burst2.style.left = '40px'; burst2.style.top = '30px';
    host.appendChild(burst2);
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'the double burst explodes');
    cases++;
  }

  /* 10. Topper: the pack's signature icon circles the answer
   * once and parks beside it, anchored INSIDE #eq-q (never a
   * measured viewport position), exactly one at a time, restored
   * already parked when the game rewrites #eq-q, and gone on the
   * next problem. The glyph rides the shared inner span class —
   * the twinkle lives there, in the pack's own stylesheet. */
  {
    const { d } = bootQuest(false);
    const eqQ = d.getElementById('eq-q');
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'the signature icon tops the answer on solve');
    assert.equal(d.querySelectorAll('.holiday-topper').length, 1, 'exactly one topper');
    assert.ok(topper.querySelector('use[href="' + topperHref(spec) + '"]'),
      'the topper is the pack\'s supplied signature asset, not a star or emoji');
    assert.equal(topper.parentNode.id, 'eq-q', 'the topper is a child of the answer, so it moves with it');
    assert.ok(topper.querySelector('.holiday-topper-icon'),
      'the topper glyph rides the shared inner span (twinkle lives there)');
    assert.equal(topper.style.left, '', 'no measured viewport position: the old fixed-position bug is gone');
    assert.equal(topper.style.top, '', 'no measured viewport position: the old fixed-position bug is gone');
    assert.ok(!topper.classList.contains('parked'), 'the topper orbits first, it does not start parked');
    await sleep(950);
    assert.ok(topper.classList.contains('parked'), 'the topper parks after its orbit');
    eqQ.innerHTML = '73'; /* the game swapping "?" for the answer */
    await tick();
    const back = d.querySelector('.holiday-topper');
    assert.ok(back, 'the topper comes back after #eq-q is rewritten');
    assert.equal(d.querySelectorAll('.holiday-topper').length, 1, 'still exactly one topper');
    assert.equal(back.parentNode, eqQ, 'the replacement is anchored inside the answer again');
    assert.ok(back.classList.contains('parked'), 'the replacement comes back already parked');
    d.body.setAttribute('data-phase', 'ready');
    await tick();
    assert.equal(d.querySelector('.holiday-topper'), null, 'the topper leaves on the next problem');
    cases++;
  }

  /* 11. Topper CSS contract, in the pack's own stylesheet: the
   * shared orbit at a constant speed, the parked spot just right
   * of the answer whatever its width, the answer as positioning
   * context, the shared inner-span rule, and reduced motion
   * hiding the topper. */
  {
    const css = readPackCss(spec);
    assert.ok(css.includes('@keyframes holiday-topper-orbit'), 'the orbit keyframes exist');
    assert.ok(css.includes('holiday-topper-orbit .8s linear forwards'),
      'the orbit runs at a constant speed');
    assert.ok(css.includes('calc(100% + 8px)'), 'the parked spot is just right of the answer');
    assert.ok(css.includes('#eq-q { position: relative; }') || css.includes('#eq-q{position:relative'),
      'the answer is the positioning context');
    assert.ok(/\.holiday-topper-icon\s*\{/.test(css),
      'the shared topper inner-span rule exists in ' + spec.cssFile);
    assert.ok(/\.holiday-topper-icon \.lt-icon\s*\{/.test(css),
      'the shared topper icon sizing rule exists in ' + spec.cssFile);
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'),
      'reduced-motion rules are present');
    assert.ok(!css.includes('holiday-topper-drop'), 'the old drop-in animation is gone');
    cases++;
  }

  /* 12. Burst riders rotate through all eleven across bursts:
   * six separate-host bursts draw twelve riders from the shuffled
   * bag, so the first eleven are all different — never the same
   * pair every time — and no icon doubles back-to-back across
   * the bag boundary. Separate hosts keep the double-burst
   * explosion out of this case. */
  {
    const { d } = boot(false);
    const riders = [];
    for (let b = 0; b < 6; b++) {
      const host = d.createElement('div');
      d.body.appendChild(host);
      const burst = d.createElement('span');
      burst.className = 'arrival-burst';
      burst.style.left = '40px'; burst.style.top = '30px';
      host.appendChild(burst);
      await tick();
      host.querySelectorAll('.holiday-burst use')
        .forEach(u => riders.push(u.getAttribute('href')));
    }
    assert.equal(riders.length, 12, 'two riders per burst');
    assert.equal(new Set(riders.slice(0, 11)).size, 11,
      'first eleven riders are all different icons');
    assert.notEqual(riders[11], riders[10], 'no back-to-back repeat across the bag boundary');
    cases++;
  }

  return cases;
}

module.exports = { runHolidayBattery, createPackHarness, validatePackSpec, validatePackData, readPackCss, tick, read };
