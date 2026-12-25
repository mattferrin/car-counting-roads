'use strict';
/* New Year pack: the shared battery (holiday-pack-battery.cjs)
 * plus the checks that are New Year's alone — the Auld Lang Syne /
 * midnight-bell data, the gold-and-lavender palette, and that the
 * Christmas pack stands on the same shared contract with no
 * cross-pack dependency either way.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node holiday-new-year.test.cjs
 * The game files are NOT loaded here: the layer only watches DOM
 * signals, so addition-play.html alone supplies every hook it
 * needs, except the topper cases, which boot addition-quest.html
 * for its #eq-q. */
const assert = require('node:assert/strict');
const { runHolidayBattery, createPackHarness, read } = require('./holiday-pack-battery.cjs');

const NEW_YEAR_ICONS = ['midnight-clock', 'firework', 'midnight-ball',
  'balloons', 'party-hat', 'confetti-cannon', 'party-blower',
  'party-face', 'midnight-bells', 'streamers', 'january-one']
  .map(n => 'holidays/new-year/' + n);

const spec = {
  id: 'new-year',
  file: 'holiday-new-year.js',
  cssFile: 'holiday-new-year.css',
  otherId: 'christmas',
  icons: NEW_YEAR_ICONS,
  fallback: 'holidays/new-year/firework',
  topper: 'holidays/new-year/midnight-clock'
};
const h = createPackHarness(spec);

(async () => {
  const batteryCases = await runHolidayBattery(spec);

  /* New Year music data: Auld Lang Syne opening (traditional, in
   * G) and a two-note midnight-bell chime that is NOT the
   * Christmas bell pair; the pack data carries no Christmas
   * dependency. (The battery pins the pools, fallback and topper;
   * this pins the exact melody.) */
  {
    const { w } = h.boot(false);
    const pack = w.HolidayFX.PACKS['new-year'];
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

  /* Palette CSS: New Year scope only, the five lighting colours,
   * a gold selected-control flash, and a restrained
   * gold-and-lavender celebration glow. No Christmas selectors. */
  {
    const css = read('holiday-new-year.css');
    assert.ok(!css.includes('data-holiday="christmas"'),
      'New Year CSS has no Christmas-scoped rules');
    for (const hex of ['#f2b33d', '#7fb2e5', '#b79ced', '#43b3a2', '#e08a9b'])
      assert.ok(css.includes('background: ' + hex), 'lighting colour ' + hex + ' is used');
    const moving = read('holiday-shared.css')
      .slice(read('holiday-shared.css').indexOf('[data-phase="moving"]'));
    assert.ok(moving.includes('background: #f4d35e'),
      'the tapped/selected control flashes the shared gold (identical in every pack, so it lives in holiday-shared.css)');
    assert.ok(css.includes('body[data-holiday="new-year"][data-phase="complete"] .eqbar'),
      'solved glow is scoped to new-year');
    assert.ok(css.includes('rgba(183, 156, 237,'), 'celebration glow includes lavender');
  }

  /* Christmas stands on the same shared contract: its pack is
   * data-driven like this one (topper included), its stylesheet
   * carries the shared topper rules, and neither pack's files
   * gained a dependency on the other. */
  {
    const js = read('holiday-christmas.js');
    assert.ok(js.includes("snowIcon: 'holidays/christmas/snowflake'"));
    assert.ok(js.includes("topperIcon: 'holidays/christmas/tree'"),
      'Christmas topper comes from its topperIcon data field, like New Year');
    assert.ok(!js.includes('new-year'), 'Christmas pack gained no New Year dependency');
    const css = read('holiday-effects.css');
    assert.ok(css.includes('body[data-holiday="christmas"]'),
      'Christmas CSS rules remain');
    assert.ok(read('holiday-shared.css').includes('.holiday-topper-icon'),
      'the shared sheet carries the shared topper inner-span rule for every pack');
    assert.ok(!css.includes('data-holiday="new-year"'),
      'Christmas CSS gained no New Year rules');
  }

  console.log(batteryCases + ' shared battery cases + 3 new-year-specific cases passed: auld lang syne/bell data, palette CSS, christmas on the shared contract.');
})().catch(e => { console.error(e); process.exit(1); });
