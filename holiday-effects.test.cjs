'use strict';
/* Christmas pack: the shared battery (holiday-pack-battery.cjs)
 * plus the checks that are Christmas's alone — the Jingle Bells /
 * bell-chime data, the ban on generic stars in the Christmas
 * layer, the orbit's fine geometry, survival of the banner shift,
 * and the canonical pages' seasonal wiring.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node holiday-effects.test.cjs
 * The game files are NOT loaded here: the layer only watches DOM
 * signals, so addition-play.html alone supplies every hook it
 * needs, except the topper cases, which boot addition-quest.html
 * for its #eq-q. */
const assert = require('node:assert/strict');
const { runHolidayBattery, createPackHarness, readPackCss, tick, read } = require('./holiday-pack-battery.cjs');

const CHRISTMAS_ICONS = ['snowflake', 'tree', 'santa', 'snowman',
  'reindeer', 'present', 'sleigh', 'elf', 'bell', 'candy', 'cookie']
  .map(n => 'holidays/christmas/' + n);

const spec = {
  id: 'christmas',
  file: 'holiday-christmas.js',
  cssFile: 'holiday-effects.css',
  otherId: 'new-year',
  icons: CHRISTMAS_ICONS,
  fallback: 'holidays/christmas/snowflake',
  topper: 'holidays/christmas/tree'
};
const h = createPackHarness(spec);

(async () => {
  const batteryCases = await runHolidayBattery(spec);

  /* Christmas music data: Jingle Bells opening (E E E, E E E,
   * E G C D E; 0 is a rest) and the two-note Christmas bell. */
  {
    const { w } = h.boot(false);
    const pack = w.HolidayFX.PACKS.christmas;
    /* JSON comparison, not deepEqual: the pack arrays are created
     * in the page realm, whose Array prototype differs. */
    assert.equal(JSON.stringify(pack.jingle),
      JSON.stringify([659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659]),
      'Jingle Bells opening');
    assert.equal(pack.jingleStep, 0.16, 'jingle step');
    assert.equal(JSON.stringify(pack.chime), JSON.stringify([1047, 784]),
      'two-note Christmas bell');
    assert.equal(pack.chimeStep, 0.14, 'chime step');
  }

  /* Vocabulary ban: no generic stars or sparkles anywhere in the
   * Christmas layer — a five-pointed yellow star could just be a
   * star to a kid. (The battery proves every pool is the eleven;
   * this proves none of the eleven is a generic stand-in.) */
  {
    const { w } = h.boot(false);
    const pack = w.HolidayFX.PACKS.christmas;
    const banned = ['celebrations/star', 'celebrations/sparkles', 'worlds/speed-puff'];
    const all = pack.solveIcons.concat(pack.moveIcons, [pack.snowIcon, pack.topperIcon]);
    banned.forEach(c => assert.ok(all.indexOf(c) === -1,
      'no generic star/sparkle in the Christmas layer'));
  }

  /* Orbit geometry, the fine print: one continuous line, not a
   * loop plus a jump. The last legs follow the top edge to the
   * top-right corner before stepping down to the parking spot —
   * never a long diagonal across the answer in a few milliseconds,
   * which was the Dec 3 teleport. (The battery pins the orbit's
   * existence, speed and parked spot; this pins its path.) */
  {
    const css = readPackCss(spec);
    const orbit = css.slice(css.indexOf('@keyframes holiday-topper-orbit'));
    const lastSteps = orbit.slice(orbit.indexOf('83%'));
    assert.ok(lastSteps.includes('90% { left: 50%; top: 0%;'), 'the loop closes along the top edge');
    assert.ok(lastSteps.includes('95% { left: 100%; top: 0%;'), 'the tree passes the top-right corner on its way to park');
    const parkStep = orbit.slice(orbit.indexOf('100%'));
    assert.ok(parkStep.includes('calc(100% + 8px)'), 'the final step is the short glide to the parking spot');
    assert.ok(!orbit.includes('92% { left: 0%; top: 0%;'), 'no long diagonal from the far corner to park');
  }

  /* Banner-shift survival: showing the celebration banner (which
   * hides the world-line and shrinks the equation bar, moving the
   * answer) leaves the tree parked beside the answer — and a new
   * problem's own rewrite never resurrects it. */
  {
    const { d } = h.bootQuest(false);
    const eqQ = d.getElementById('eq-q');
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    await h.sleep(950);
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

  /* Canonical pages: every user-facing page carries the seasonal
   * marker and the shared loader, and no page links a pack file
   * directly — packs load lazily through the loader alone. (There
   * is no separate test copy to compare against any more — the
   * canonical root is the single source, and the assembler's
   * verification proves the deployed HTML is the deterministic
   * content-hash transform of these files.) The topper behaves
   * the same on the canonical quest page. */
  {
    for (const page of ['index.html', 'games.html', 'addition-play.html', 'free-play.html',
        'addition-quest.html', 'cancellation-quest.html', 'install.html', 'cancellation-garage.html']) {
      const html = read(page);
      assert(html.includes('<!--seasonal-assets-->') && html.includes('seasonal-calendar.js'));
      assert(html.includes('src="holiday-engine.js"'), page + ': shared holiday engine loads');
      assert(html.indexOf('src="holiday-engine.js"') < html.indexOf('src="holiday-effects.js"'),
        page + ': engine loads before the seasonal loader');
      assert(html.includes('src="holiday-effects.js"'));
      assert(!/holiday-effects\.css|holiday-christmas\.js|little-treasures-holiday/.test(html));
    }
    const { d } = h.bootQuest(false);
    d.body.setAttribute('data-phase', 'celebrating');
    await tick();
    const topper = d.querySelector('.holiday-topper');
    assert.ok(topper, 'the tree tops the answer on the canonical page too');
    assert.equal(topper.parentNode.id, 'eq-q', 'anchored inside the answer on the canonical page too');
    await h.sleep(950);
    assert.ok(topper.classList.contains('parked'), 'parked on the canonical page too');
  }

  console.log(batteryCases + ' shared battery cases + 5 christmas-specific cases passed: jingle/bell data, generic-star ban, orbit geometry, banner-shift survival, canonical wiring.');
})().catch(e => { console.error(e); process.exit(1); });
