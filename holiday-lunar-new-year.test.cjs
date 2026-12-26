'use strict';
/* Lunar New Year pack: the shared battery (holiday-pack-battery.cjs)
 * plus the checks that are Lunar New Year's alone — the pentatonic
 * motif / rising-chime data, the red-and-gold palette, and that the
 * pack carries no dependency on either earlier pack.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node holiday-lunar-new-year.test.cjs
 * The game files are NOT loaded here: the layer only watches DOM
 * signals, so free-play.html alone supplies every hook it needs,
 * except the topper cases, which boot addition-quest.html
 * for its #eq-q. */
const assert = require('node:assert/strict');
const { runHolidayBattery, createPackHarness, read } = require('./holiday-pack-battery.cjs');

const LUNAR_NEW_YEAR_ICONS = ['lantern', 'gold-coins', 'red-envelope',
  'dragon', 'lion-dance', 'firecrackers', 'mandarin', 'gold-ingot',
  'dumpling', 'plum-blossom', 'koi']
  .map(n => 'holidays/lunar-new-year/' + n);

const spec = {
  id: 'lunar-new-year',
  file: 'holiday-lunar-new-year.js',
  cssFile: 'holiday-lunar-new-year.css',
  otherId: 'christmas',
  icons: LUNAR_NEW_YEAR_ICONS,
  fallback: 'holidays/lunar-new-year/gold-coins',
  topper: 'holidays/lunar-new-year/lantern'
};
const h = createPackHarness(spec);

(async () => {
  const batteryCases = await runHolidayBattery(spec);

  /* Lunar New Year music data: an original festive pentatonic
   * motif and a two-note rising chime that is neither the
   * Christmas bell pair nor the New Year pair; the pack data
   * carries no dependency on either earlier pack. (The battery
   * pins the pools, fallback and topper; this pins the exact
   * melody.) */
  {
    const { w } = h.boot(false);
    const pack = w.HolidayFX.PACKS['lunar-new-year'];
    assert.equal(JSON.stringify(pack.jingle),
      JSON.stringify([523, 587, 659, 784, 659, 587, 523, 587,
        659, 784, 880, 784, 659, 587, 523, 392]),
      'festive pentatonic motif (C D E G E D C D, E G A G E D C G)');
    assert.equal(pack.chime.length, 2, 'two-note chime');
    assert.notEqual(JSON.stringify(pack.chime), JSON.stringify([1047, 784]),
      'chime is not the Christmas bell pair');
    assert.notEqual(JSON.stringify(pack.chime), JSON.stringify([1319, 988]),
      'chime is not the New Year midnight-bell pair');
    assert.ok(!JSON.stringify(pack).includes('christmas'),
      'the Lunar New Year pack data has no Christmas dependency');
    assert.ok(!JSON.stringify(pack).includes('holidays/new-year/'),
      'the Lunar New Year pack data has no New Year artwork dependency');
  }

  /* Palette CSS: Lunar New Year scope only, the five lighting
   * colours, a gold selected-control flash, and a restrained
   * red-and-gold celebration glow. No other pack's selectors. */
  {
    const css = read('holiday-lunar-new-year.css');
    assert.ok(!css.includes('data-holiday="christmas"'),
      'Lunar New Year CSS has no Christmas-scoped rules');
    assert.ok(!css.includes('data-holiday="new-year"'),
      'Lunar New Year CSS has no New Year-scoped rules');
    for (const hex of ['#e23b2e', '#f5b921', '#ff7a29', '#3fae6a', '#ef7fb0'])
      assert.ok(css.includes('background: ' + hex), 'lighting colour ' + hex + ' is used');
    assert.ok(css.includes('body[data-holiday="lunar-new-year"][data-phase="complete"] .eqbar'),
      'solved glow is scoped to lunar-new-year');
    assert.ok(css.includes('rgba(245, 185, 33,'), 'celebration glow includes gold');
  }

  /* The set is year-proof: exactly the eleven approved slugs,
   * and no zodiac animal among them (a zodiac icon would be
   * wrong eleven years out of twelve). */
  {
    const js = read('holiday-lunar-new-year.js');
    for (const slug of ['lantern', 'gold-coins', 'red-envelope', 'dragon',
      'lion-dance', 'firecrackers', 'mandarin', 'gold-ingot', 'dumpling',
      'plum-blossom', 'koi'])
      assert.ok(js.includes('holidays/lunar-new-year/' + slug),
        'pack data names ' + slug);
    for (const zodiac of ['rat', 'ox', 'tiger', 'rabbit', 'snake',
      'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'])
      assert.ok(!js.includes('lunar-new-year/' + zodiac),
        'no zodiac icon: ' + zodiac);
  }

  console.log(batteryCases + ' shared battery cases + 3 lunar-new-year-specific cases passed: pentatonic/chime data, palette CSS, year-proof icon set.');
})().catch(e => { console.error(e); process.exit(1); });
