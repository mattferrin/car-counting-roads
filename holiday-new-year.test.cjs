'use strict';
/* New Year pack behaviour.
 * Mirrors the Christmas pack cases (holiday-effects.test.cjs) against
 * holiday-new-year.js: switch, reduced motion, solve hook, move-burst
 * hook, Play hook, vocabulary (only the approved eleven, firework as
 * fallback, midnight clock as topper), explosion, clock-topper anchor /
 * orbit / pop-in survival, Auld Lang Syne + two-note chime data, the
 * gold-and-lavender CSS palette, and Christmas left untouched.
 * The game files are NOT loaded here: the layer only watches DOM
 * signals, so addition-play.html alone supplies every hook it needs,
 * except the topper case, which boots addition-quest.html for its #eq-q. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };
const { installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null;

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

function mount(w) {
  const script = w.document.createElement('script');
  Object.defineProperty(w.document, 'currentScript', { value: script });
  w.eval(read('holiday-new-year.js'));
  w.HolidayFX = script.effects;
  w.HolidayFX.init('new-year');
}

function bootQuest() {
  const dom = new JSDOM(read('addition-quest.html'), {
    url: 'https://example.test/test/addition-quest.html?a=3&b=9',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  const vt = installVirtualTime(w); activeVt = vt;
  w.matchMedia = q => ({ matches: false });
  w.eval(read('little-treasures.js'));
  mount(w);
  return { w, d, vt };
}

const sleep = ms => activeVt.advance(ms);

(async () => {
  /* 1. New Year on: flag set, ambient set + lights appear. */
  {
    const { d } = boot(false);
    assert.equal(d.body.dataset.holiday, 'new-year', 'New Year activation sets its flag');
    assert.ok(d.querySelector('.holiday-snow'), 'ambient container exists');
    assert.ok(d.querySelectorAll('.holiday-flake').length >= 14, 'enough flakes for the full set');
    const ambientIcons = new Set([...d.querySelectorAll('.holiday-flake use')]
      .map(u => u.getAttribute('href')));
    assert.equal(ambientIcons.size, 11,
      'all eleven New Year icons fall at once, not an alternating pair');
    for (const href of ambientIcons)
      assert.ok(href.startsWith('#lt-holidays-new-year-'), href + ' is New Year artwork');
    assert.equal(d.querySelectorAll('.holiday-light').length, 16, 'a string of lights');
    const garland = d.querySelector('.holiday-garland');
    const nav = d.querySelector('.top-nav');
    assert.ok(garland && nav && garland.nextElementSibling === nav,
      'lights sit in their own strip immediately above the navigation');
  }

  /* 2. Off: init(null) leaves nothing behind, and re-on works.
   * The Christmas pack is not reachable from this file. */
  {
    const { w, d } = boot(false);
    assert.equal(w.HolidayFX.init(null), false, 'null switches off');
    assert.equal(d.body.dataset.holiday, undefined, 'no holiday flag when off');
    assert.equal(d.querySelector('.holiday-snow'), null, 'ambient removed when off');
    assert.equal(w.HolidayFX.init('christmas'), false,
      'the New Year pack file does not activate Christmas');
    assert.equal(w.HolidayFX.init('new-year'), true, 'new-year switches back on');
    assert.equal(d.body.dataset.holiday, 'new-year');
  }

  /* 3. Reduced motion: flag set, but no flakes built. */
  {
    const { d } = boot(true);
    assert.equal(d.body.dataset.holiday, 'new-year');
    assert.equal(d.querySelector('.holiday-flake'), null, 'no flakes under reduced motion');
    assert.equal(d.querySelector('.holiday-light'), null, 'no lights under reduced motion');
  }

  /* 4. Solve hook: phase -> celebrating fires a snowfall. */
  {
    const { d } = boot(false);
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'solve fires a snowfall');
    assert.ok(d.querySelectorAll('.holiday-stars span').length >= 30, 'a big solve snowfall');
  }

  /* 5. Move-burst hook + Play round-number hook (same as Christmas). */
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
    assert.equal(host.querySelectorAll('.holiday-burst').length, 2,
      'two holiday icons ride each burst batch');
    const total = d.querySelector('#total');
    total.textContent = '20';
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'landing on 20 celebrates');
  }

  /* 6. Vocabulary: only the approved eleven; firework is the
   * fallback; every pool is the full set; music is Auld Lang Syne
   * plus a distinct two-note chime. */
  {
    const { w } = boot(false);
    const pack = w.HolidayFX.PACKS['new-year'];
    const approved = ['midnight-clock', 'firework', 'midnight-ball',
      'balloons', 'party-hat', 'confetti-cannon', 'party-blower',
      'party-face', 'midnight-bells', 'streamers', 'january-one']
      .map(n => 'holidays/new-year/' + n);
    assert.equal(pack.snowIcon, 'holidays/new-year/firework',
      'firework is the fallback particle');
    assert.equal(pack.topperIcon, 'holidays/new-year/midnight-clock',
      'midnight clock is the signature topper');
    for (const pool of ['ambientIcons', 'accentIcons', 'moveIcons', 'solveIcons']) {
      assert.deepEqual([...pack[pool]].sort(), [...approved].sort(),
        pool + ' is the full eleven-icon New Year set');
    }
    assert.equal(JSON.stringify(pack.jingle),
      JSON.stringify([294, 392, 392, 392, 494, 440, 392, 440,
        494, 392, 392, 494, 587, 494, 440, 392]),
      'Auld Lang Syne opening in G (D G G G B A G A, B G G B D B A G)');
    assert.equal(pack.chime.length, 2, 'two-note chime');
    assert.notEqual(JSON.stringify(pack.chime), JSON.stringify([1047, 784]),
      'chime is not the Christmas bell pair');
    assert.ok(!JSON.stringify(pack).includes('christmas'),
      'the New Year pack data has no Christmas dependency');
  }

  /* 7. Clock topper: midnight clock circles the answer on solve,
   * anchored INSIDE #eq-q, parks after its orbit, survives the
   * answer pop-in rewrite, and leaves on the next problem. */
  {
    const { d } = bootQuest();
    const eqQ = d.getElementById('eq-q');
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'a clock tops the answer on solve');
    assert.ok(topper.querySelector('use[href="#lt-holidays-new-year-midnight-clock"]'),
      'the topper is the supplied midnight-clock asset, not a star or emoji');
    assert.equal(topper.parentNode.id, 'eq-q', 'the clock is a child of the answer');
    assert.ok(topper.querySelector('.holiday-topper-icon'),
      'the clock glyph rides an inner span (twinkle lives there)');
    await sleep(950);
    assert.ok(topper.classList.contains('parked'), 'the clock parks after its orbit');
    eqQ.innerHTML = '73';
    await tick();
    const back = d.querySelector('.holiday-topper');
    assert.ok(back && back.classList.contains('parked'),
      'the clock comes back already parked after #eq-q is rewritten');
    d.body.setAttribute('data-phase', 'ready');
    await tick();
    assert.equal(d.querySelector('.holiday-topper'), null, 'the clock leaves on the next problem');
  }

  /* 8. Palette CSS: New Year scope only, the five lighting colours,
   * a gold selected-control flash, and a restrained
   * gold-and-lavender celebration glow. No Christmas selectors. */
  {
    const css = read('holiday-new-year.css');
    assert.ok(!css.includes('data-holiday="christmas"'),
      'New Year CSS has no Christmas-scoped rules');
    for (const hex of ['#f2b33d', '#7fb2e5', '#b79ced', '#43b3a2', '#e08a9b'])
      assert.ok(css.includes('background: ' + hex), 'lighting colour ' + hex + ' is used');
    const moving = css.slice(css.indexOf('[data-phase="moving"]'));
    assert.ok(moving.includes('background: #f4d35e'),
      'the tapped/selected control flashes gold');
    assert.ok(css.includes('body[data-holiday="new-year"][data-phase="complete"] .eqbar'),
      'solved glow is scoped to new-year');
    assert.ok(css.includes('rgba(183, 156, 237,'), 'celebration glow includes lavender');
    assert.ok(css.includes('@keyframes holiday-topper-orbit'),
      'the shared topper orbit keyframes exist');
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'),
      'reduced-motion rules are present');
  }

  /* 9. Christmas is untouched by this pack: its files still define
   * exactly the Christmas pack and its tree topper. */
  {
    const js = read('holiday-christmas.js');
    assert.ok(js.includes("snowIcon: 'holidays/christmas/snowflake'"));
    assert.ok(js.includes("'holidays/christmas/tree'"), 'Christmas topper is still the tree');
    assert.ok(!js.includes('new-year'), 'Christmas pack gained no New Year dependency');
    const css = read('holiday-effects.css');
    assert.ok(css.includes('body[data-holiday="christmas"]'),
      'Christmas CSS rules remain');
    assert.ok(!css.includes('data-holiday="new-year"'),
      'Christmas CSS gained no New Year rules');
  }

  console.log('9 holiday-new-year cases passed: switch, reduced motion, solve, move-burst, round-number, vocabulary/fallback/topper/music, clock-topper anchor/orbit/pop-in, palette CSS, christmas unchanged.');
})().catch(e => { console.error(e); process.exit(1); });
