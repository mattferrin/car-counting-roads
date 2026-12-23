'use strict';
/* Christmas pack behaviour.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node holiday-effects.test.cjs
 * Covers: the switch (christmas on, null off, unknown name inert),
 * reduced-motion (no flakes), the solve hook (phase -> celebrating
 * fires a snowfall + no crash without audio), the move-burst hook
 * (holiday sparkle rides the game's own burst), the Play hook (total
 * landing on a multiple of 10 celebrates; a plain +1 does not),
 * the Christmas vocabulary (only Matt's list, no generic stars),
 * the Christmas explosion (a double burst at one host explodes;
 * a single burst only sparkles), the tree topper (a Christmas tree
 * circles the answer once and parks beside it, anchored inside
 * #eq-q so it rides the banner shift, and survives the game
 * rewriting #eq-q when the answer pops in), and that an off layer
 * stays inert when the game keeps playing.
 * The game files are NOT loaded here: the layer only watches DOM
 * signals, so addition-play.html alone supplies every hook it needs,
 * except the topper case, which boots addition-quest.html for its #eq-q. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const tick = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };
const { installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null; // virtual time: sleep advances the active boot's clock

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
  w.eval(read('holiday-christmas.js'));
  w.HolidayFX = script.effects;
  w.HolidayFX.init('christmas');
}

function bootQuest(htmlFile) {
  const dom = new JSDOM(read(htmlFile || 'addition-quest.html'), {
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
  /* 1. Christmas on: flag set, snow + lights appear. */
  {
    const { d } = boot(false);
    assert.equal(d.body.dataset.holiday, 'christmas', 'Christmas activation sets its flag');
    assert.ok(d.querySelector('.holiday-snow'), 'snow container exists');
    assert.ok(d.querySelectorAll('.holiday-flake').length >= 14, 'enough flakes for the full set');
    const ambientIcons = new Set([...d.querySelectorAll('.holiday-flake use')]
      .map(u => u.getAttribute('href')));
    assert.equal(ambientIcons.size, 11,
      'all eleven Christmas icons fall at once, not an alternating pair');
    assert.equal(d.querySelectorAll('.holiday-light').length, 16, 'a string of lights');
    const garland = d.querySelector('.holiday-garland');
    const nav = d.querySelector('.top-nav');
    assert.ok(garland && nav && garland.nextElementSibling === nav,
      'lights sit in their own strip immediately above the navigation');
  }

  /* 2. Off: init(null) leaves nothing behind, and re-on works. */
  {
    const { w, d } = boot(false);
    assert.equal(w.HolidayFX.init(null), false, 'null switches off');
    assert.equal(d.body.dataset.holiday, undefined, 'no holiday flag when off');
    assert.equal(d.querySelector('.holiday-snow'), null, 'snow removed when off');
    assert.equal(d.querySelector('.holiday-garland'), null, 'no light strip left behind when off');
    assert.equal(w.HolidayFX.init('christmas'), true, 'christmas switches back on');
    assert.equal(d.body.dataset.holiday, 'christmas');
    assert.ok(d.querySelector('.holiday-snow'), 'snow returns');
  }

  /* 3. Unknown holiday: inert, no crash. */
  {
    const { w, d } = boot(false);
    assert.equal(w.HolidayFX.init('easter'), false, 'unknown pack is inert');
    assert.equal(d.body.dataset.holiday, undefined);
    assert.equal(d.querySelector('.holiday-snow'), null);
  }

  /* 4. Reduced motion: flag set (CSS gates the rest), but no flakes built. */
  {
    const { w, d } = boot(true);
    w.HolidayFX.init('christmas');
    assert.equal(d.body.dataset.holiday, 'christmas');
    assert.equal(d.querySelector('.holiday-flake'), null, 'no flakes under reduced motion');
    assert.equal(d.querySelector('.holiday-light'), null, 'no lights under reduced motion');
  }

  /* 5. Solve hook: phase -> celebrating fires a snowfall, no audio crash. */
  {
    const { d } = boot(false);
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'solve fires a snowfall');
    assert.ok(d.querySelectorAll('.holiday-stars span').length >= 30, 'a big solve snowfall');
  }

  /* 6. Move-burst hook: holiday sparkle rides the game's own burst. */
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
    assert.equal(sparkles.length, 2, 'two holiday flakes ride each burst batch');
    assert.equal(sparkles[0].style.left, '40px', 'sparkle starts where the burst started');
    assert.equal(sparkles[0].style.getPropertyValue('--dx'), '50px', 'sparkle flies the same way');
  }

  /* 7. Play hook: total landing on 20 celebrates; a plain +1 does not. */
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
    total.textContent = '20'; /* a +10 move landing on a round number */
    await tick();
    assert.ok(d.querySelector('.holiday-stars'), 'landing on 20 celebrates');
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
    assert.equal(d.querySelector('.holiday-burst'), null, 'no sparkle when off');
    assert.equal(d.querySelector('.holiday-stars'), null, 'no snowfall when off');
  }

  /* 9. Vocabulary: only Matt's Christmas list, no generic stars.
   * Escapes, not literals, so the file's encoding can never blur them. */
  {
    const { w } = boot(false);
    const pack = w.HolidayFX.PACKS.christmas;
    const approved = ['snowflake', 'tree', 'santa', 'snowman',
      'reindeer', 'present', 'sleigh', 'elf', 'bell', 'candy',
      'cookie'].map(n => 'holidays/christmas/' + n);
    const banned = ['celebrations/star', 'celebrations/sparkles',
      'worlds/speed-puff'];
    const all = pack.solveIcons.concat(pack.moveIcons, [pack.snowIcon]);
    assert.ok(all.length > 0, 'the pack has particles');
    all.forEach(c => assert.ok(approved.indexOf(c) !== -1, c + ' is on the Christmas list'));
    banned.forEach(c => assert.ok(all.indexOf(c) === -1, 'no generic star/sparkle in the holiday layer'));
    /* Maximum variety: every falling/riding pool is the full
     * eleven-icon set — ambient, accent, move and solve alike. */
    for (const pool of ['ambientIcons', 'accentIcons', 'moveIcons', 'solveIcons']) {
      assert.deepEqual([...pack[pool]].sort(), [...approved].sort(),
        pool + ' is the full eleven-icon Christmas set');
    }
  }

  /* 10. Christmas explosion: one burst batch sparkles; a second batch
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
  }

  /* 11. Tree topper: a Christmas tree circles the answer on solve,
   * anchored INSIDE #eq-q (not fixed to the viewport), and leaves
   * on the next problem. */
  {
    const { d } = bootQuest();
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'a tree tops the answer on solve');
    assert.ok(topper.querySelector('use[href="#lt-holidays-christmas-tree"]'),
      'the topper is the supplied Christmas tree asset, not a star or emoji');
    assert.equal(topper.parentNode.id, 'eq-q', 'the tree is a child of the answer, so it moves with it');
    assert.ok(topper.querySelector('.holiday-topper-tree'), 'the tree glyph rides an inner span (twinkle lives there)');
    assert.equal(topper.style.left, '', 'no measured viewport position: the old fixed-position bug is gone');
    assert.equal(topper.style.top, '', 'no measured viewport position: the old fixed-position bug is gone');
    d.body.setAttribute('data-phase', 'ready');
    await tick();
    assert.equal(d.querySelector('.holiday-topper'), null, 'the tree leaves on the next problem');
  }

  /* 12. Orbit then park: after the 0.8s orbit the tree is parked,
   * and the stylesheet defines that orbit ending at the answer's
   * right edge (adapting to any answer width). */
  {
    const { d } = bootQuest();
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper && !topper.classList.contains('parked'), 'the tree orbits first, it does not start parked');
    await sleep(950);
    assert.ok(topper.classList.contains('parked'), 'the tree parks after its orbit');
    const css = read('holiday-effects.css');
    assert.ok(css.includes('@keyframes holiday-topper-orbit'), 'the orbit keyframes exist');
    assert.ok(css.includes('calc(100% + 8px)'), 'the parked spot is just right of the answer, whatever its width');
    assert.ok(css.includes('#eq-q { position: relative; }') || css.includes('#eq-q{position:relative'), 'the answer is the positioning context');
    assert.ok(!css.includes('holiday-topper-drop'), 'the old drop-in animation is gone');
  }

  /* 13. Survives the answer pop-in: the game rewrites #eq-q when
   * the flyer lands (swapping "?" for the digits), which wipes a
   * child topper — the layer puts it back, parked once its orbit
   * already finished. */
  {
    const { d } = bootQuest();
    const eqQ = d.getElementById('eq-q');
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    eqQ.innerHTML = '73'; /* the game swapping "?" for the answer */
    await tick();
    let topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'the tree comes back after #eq-q is rewritten');
    assert.equal(topper.parentNode, eqQ, 'the replacement is anchored inside the answer again');
    await sleep(950); /* let the re-run orbit finish and park */
    eqQ.innerHTML = '73'; /* a second rewrite, after parking */
    await tick();
    topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'the tree comes back after a rewrite while parked');
    assert.ok(topper.classList.contains('parked'), 'the replacement comes back already parked');
  }

  /* 14. Survives the banner shift: showing the celebration banner
   * (which hides the world-line and shrinks the equation bar, moving
   * the answer) leaves the tree parked beside the answer — and a new
   * problem's own rewrite never resurrects it. */
  {
    const { d } = bootQuest();
    const eqQ = d.getElementById('eq-q');
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    await sleep(950);
    d.getElementById('celebrate-banner').classList.add('show');
    eqQ.textContent = '73'; /* the answer, revealed */
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'the tree is still there after the banner shows');
    assert.equal(topper.parentNode, eqQ, 'still anchored to the answer, not stranded at old viewport coordinates');
    assert.ok(topper.classList.contains('parked'), 'still parked beside the answer');
    d.body.setAttribute('data-phase', 'ready');
    eqQ.textContent = '?'; /* the new problem's own rewrite */
    await tick();
    assert.equal(d.querySelector('.holiday-topper'), null, 'a new problem never brings the old tree back');
  }

  /* 15. One continuous motion: the orbit is a single line, not a
   * loop plus a jump to park. It runs at a constant speed (linear —
   * ease-in-out would stall at every corner) and its last legs
   * follow the top edge to the top-right corner before stepping
   * down to the parking spot — never a long diagonal across the
   * answer in a few milliseconds, which was the Dec 3 teleport. */
  {
    const css = read('holiday-effects.css');
    assert.ok(css.includes('holiday-topper-orbit .8s linear forwards'), 'the orbit runs at a constant speed');
    const orbit = css.slice(css.indexOf('@keyframes holiday-topper-orbit'));
    const lastSteps = orbit.slice(orbit.indexOf('83%'));
    assert.ok(lastSteps.includes('90% { left: 50%; top: 0%;'), 'the loop closes along the top edge');
    assert.ok(lastSteps.includes('95% { left: 100%; top: 0%;'), 'the tree passes the top-right corner on its way to park');
    const parkStep = orbit.slice(orbit.indexOf('100%'));
    assert.ok(parkStep.includes('calc(100% + 8px)'), 'the final step is the short glide to the parking spot');
    /* The last leg is a short step (5% of the orbit), not a
     * cross-answer dash: from the top-right corner, not the far side. */
    assert.ok(!orbit.includes('92% { left: 0%; top: 0%;'), 'no long diagonal from the far corner to park');
  }

  /* 16. Canonical page: the Quest page wires the new versions, and the
   * fix behaves the same there. (There is no separate test copy to compare
   * against any more — the canonical root is the single source, and the
   * assembler's verification proves the deployed HTML is the deterministic
   * content-hash transform of these files, other files byte-identical.)
   * The gate, the game list and the board page load the layer too, so
   * the snow and lights cover the whole visit, not just the games. */
  {
    for (const page of ['index.html', 'games.html', 'addition-play.html', 'free-play.html',
        'addition-quest.html', 'cancellation-quest.html', 'install.html', 'cancellation-garage.html']) {
      const html = read(page);
      assert(html.includes('<!--seasonal-assets-->') && html.includes('seasonal-calendar.js'));
      assert(html.includes('src="holiday-effects.js"'));
      assert(!/holiday-effects\.css|holiday-christmas\.js|little-treasures-holiday/.test(html));
    }
    const { d } = bootQuest();
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'the tree tops the answer on the canonical page too');
    assert.equal(topper.parentNode.id, 'eq-q', 'anchored inside the answer on the canonical page too');
    await sleep(950);
    assert.ok(topper.classList.contains('parked'), 'parked on the canonical page too');
  }

  /* 17. Burst riders rotate through all eleven across bursts:
   * six separate-host bursts draw twelve riders from the
   * shuffled bag, so the first eleven are all different —
   * never the same snowflake+tree pair every time. Separate
   * hosts keep the double-burst explosion out of this case. */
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
  }

  console.log('17 holiday-effects cases passed: switch, reduced motion, solve, move-burst, round-number, off-inert, vocabulary, explosion, tree-topper anchor, orbit-then-park, pop-in survival, banner-shift survival, continuous orbit, canonical page, full-set variety.');
})().catch(e => { console.error(e); process.exit(1); });
