'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { installVirtualTime } = require('./quest-test-harness.cjs');
const { transformHtml } = require('./scripts/assemble-pages.cjs');
const read = file => fs.readFileSync(file, 'utf8');
const key = 'mathachoo:/test/:seasonalOffsetMs';
process.env.TZ = 'America/Los_Angeles';
const local = s => new Date(s).getTime();

function boot(file, now) {
  const html = transformHtml(read(file), file.split('/').pop(), __dirname, 'a'.repeat(40),
    'unattributed', false).text;
  const w = new JSDOM(html, { url: 'https://example.test/test/' + file, runScripts: 'outside-only' }).window;
  const vt = installVirtualTime(w, { now });
  const d = w.document;
  const requests = [];
  let script;
  Object.defineProperty(d, 'currentScript', { get: () => script });
  const append = d.head.appendChild.bind(d.head);
  d.head.appendChild = node => {
    const url = new URL(node.src || node.href);
    const done = node.onload;
    assert.match(url.search, /^\?h=[a-f0-9]{12}$/);
    assert.match(node.integrity, /^sha256-/);
    requests.push({ node, finish() {
      if (node.src) {
        script = node;
        w.eval(read(url.pathname.split('/').pop()));
        script = null;
      }
      done();
    } });
    return append(node);
  };
  for (const file of ['little-treasures-registry.js', 'little-treasures-controls.js',
    'quest-celebration.js', 'scripts/seasonal/seasonal-clock.js', 'seasonal-calendar.js',
    'holiday-engine.js', 'holiday-effects.js']) w.eval(read(file));
  return { w, d, vt, requests };
}

(async () => {
  const { w, d, vt, requests } = boot('addition-quest.html', local('2026-11-26T23:59:59'));
  const fx = w.HolidayFX;
  assert.equal(requests.length, 0);
  await vt.advance(999);
  assert.equal(requests.length, 0);
  await vt.advance(1);
  const stale = requests.splice(0);
  assert.equal(stale.length, 3);
  const jump = (date, event) => {
    vt.clock.setSystemTime(local(date));
    w.dispatchEvent(new w.Event(event));
  };
  const off = () => {
    assert(!d.querySelector('[data-holiday], .holiday-flake, .holiday-garland, .holiday-topper, .holiday-burst, #lt-sprite-holiday-christmas'));
    assert(!w.QuestCelebration.getSeasonalAccent());
    assert(w.LittleTreasures.has('controls/check'));
    assert(!w.LittleTreasures.has('holidays/christmas/tree'));
  };
  jump('2026-12-26T01:00', 'pageshow');
  /* Dec 26 schedules New Year: the Christmas load is superseded by a
   * New Year load, then jumping back to Dec 25 supersedes that too. */
  const supersededNewYear = requests.splice(0, 3);
  assert.deepEqual(supersededNewYear.map(r =>
    new URL(r.node.src || r.node.href).pathname.split('/').pop()).sort(),
    ['holiday-new-year.css', 'holiday-new-year.js',
     'little-treasures-holiday-new-year.js'],
    'Dec 26 starts loading only the New Year pack');
  jump('2026-12-25T23:59:59', 'focus');
  stale.forEach(r => r.finish());
  await vt.advance(0);
  off();
  for (let i = 0; i < 3; i++) {
    assert.equal(requests.length, 3);
    const pending = requests.splice(0);
    pending.forEach((r, j) => j === i ? r.node.onerror() : r.finish());
    await vt.advance(0);
    off();
    assert.equal(fx.status, 'failed');
    jump('2026-12-26T01:00', 'timechange');
    jump('2026-12-25T23:59:59', 'timezonechange');
    /* The Dec 26 excursion started (and superseded) a New Year load;
     * discard it — what remains is the fresh Christmas attempt, and
     * neither clock event retried the failed pack itself. */
    assert.deepEqual(requests.splice(0, 3).map(r =>
      new URL(r.node.src || r.node.href).pathname.split('/').pop()).sort(),
      ['holiday-new-year.css', 'holiday-new-year.js',
       'little-treasures-holiday-new-year.js']);
  }
  for (let i = 0; i < 3; i++) {
    assert.equal(requests.length, 3);
    requests.splice(0).reverse().forEach(r => r.finish());
    await vt.advance(0);
    assert.equal(fx.status, 'active');
    const snow = d.querySelector('.holiday-snow');
    assert(snow && w.QuestCelebration.getSeasonalAccent());
    fx.refresh();
    assert.equal(d.querySelector('.holiday-snow'), snow);
    assert.equal(requests.length, 0);
    d.body.dataset.phase = 'celebrating';
    await vt.advance(0);
    assert(d.querySelector('.holiday-topper'));
    await vt.advance(1000);
    off();
    d.body.dataset.phase = 'ready';
    vt.clock.setSystemTime(local(i === 2 ? '2026-12-24T12:00' : '2026-12-25T23:59:59'));
    d.dispatchEvent(new w.Event('visibilitychange'));
    /* The midnight crossing above started a New Year load (Dec 26),
     * which returning to a Christmas date superseded; discard it so
     * only the fresh Christmas attempt remains. */
    assert.deepEqual(requests.splice(0, 3).map(r =>
      new URL(r.node.src || r.node.href).pathname.split('/').pop()).sort(),
      ['holiday-new-year.css', 'holiday-new-year.js',
       'little-treasures-holiday-new-year.js']);
  }
  await vt.advance(15000);
  off();
  // A timeout can straddle a network outage. A late result from the
  // failed attempt must not install itself over its replacement.
  const expired = requests.splice(0);
  assert.equal(expired.length, 3);
  assert.equal(fx.status, 'failed');
  fx.refresh();
  assert.equal(requests.length, 0);
  const reconnect = () => w.dispatchEvent(new w.Event('online'));
  reconnect();
  reconnect();
  assert.equal(requests.length, 3);
  expired.forEach(r => r.finish());
  await vt.advance(0);
  off();
  requests.splice(0).forEach(r => r.finish());
  await vt.advance(0);
  assert.equal(fx.status, 'active');
  reconnect();
  assert.equal(requests.length, 0);
  jump('2026-12-26T01:00', 'pageshow');
  reconnect();
  /* Dec 26 is no longer a gap: the New Year pack loads, and a
   * reconnect during loading does not duplicate the request. */
  assert.equal(fx.status, 'loading');
  assert.equal(requests.length, 3);
  requests.splice(0).forEach(r => r.finish());
  await vt.advance(0);
  assert.equal(fx.status, 'active');
  assert(d.querySelector('.holiday-snow'), 'New Year ambient is live on Dec 26');
  assert(w.LittleTreasures.has('holidays/new-year/midnight-clock'));
  assert(!w.LittleTreasures.has('holidays/christmas/tree'),
    'the Christmas sprite is unregistered after the switch');
  assert(!d.querySelector('#lt-sprite-holiday-christmas'),
    'no mixed Christmas artwork after the switch');
  for (const [date, hours] of [['2026-03-08', 23], ['2026-11-01', 25]]) {
    jump(date + 'T00:00', 'pageshow');
    const start = w.seasonalNow();
    const midnight = new w.Date(start);
    midnight.setHours(24, 0, 0, 0);
    assert.equal(midnight - start, hours * 3600000);
    vt.clock.tick(hours * 3600000);
    assert.equal(w.seasonalNow().getHours(), 0);
    assert.equal(w.seasonalNow().getDate(), start.getDate()+1);
  }
  jump('2026-12-26T01:00', 'pageshow');
  process.env.TZ = 'Pacific/Honolulu';
  vt.clock.tick(30000);
  assert.equal(fx.status, 'loading', 'same instant is Christmas in Honolulu');
  process.env.TZ = 'America/Los_Angeles';
  vt.clock.tick(30000);
  assert.equal(fx.status, 'loading',
    'the same instant is Dec 26 in Los Angeles, so New Year loads');
  jump('2027-01-02T12:00', 'pageshow');
  /* Jan 2 switches the schedule to Lunar New Year, which now has
   * a pack: it loads in place of New Year (before the pack
   * landed, this date fell back to the default appearance). */
  assert.equal(fx.status, 'loading',
    'the Lunar New Year pack loads once the schedule switches to it');
  const lunarLoad = requests.splice(0).filter(r =>
    (r.node.src || r.node.href).includes('lunar'));
  assert.deepEqual(lunarLoad.map(r =>
    new URL(r.node.src || r.node.href).pathname.split('/').pop()).sort(),
    ['holiday-lunar-new-year.css', 'holiday-lunar-new-year.js',
     'little-treasures-holiday-lunar-new-year.js'],
    'Jan 2 starts loading only the Lunar New Year pack');
  lunarLoad.forEach(r => r.finish());
  await vt.advance(0);
  assert.equal(fx.status, 'active');
  assert(w.LittleTreasures.has('holidays/lunar-new-year/lantern'),
    'Lunar New Year artwork is live on Jan 2');
  assert(!w.LittleTreasures.has('holidays/new-year/midnight-clock'),
    'the New Year sprite is unregistered after the switch');
  jump('2027-02-07T12:00', 'pageshow');
  assert.equal(fx.status, 'default',
    'Lunar New Year decorations are gone once the next holiday is a packless one');
  assert(!w.LittleTreasures.has('holidays/lunar-new-year/lantern'),
    'the Lunar New Year sprite is unregistered after its window');
  w.close();
  const config = boot('scripts/seasonal/dev-config.html', local('2026-07-01T12:00'));
  const form = config.d.querySelector('form');
  form.querySelector('input').value = '2026-12-25T23:59:59';
  form.requestSubmit();
  const storage = config.w.localStorage;
  assert.equal(+storage.getItem(key), local('2026-12-25T23:59:59') - config.w.Date.now());
  assert.equal(config.d.querySelector('#scheduled').textContent, 'christmas');
  await config.vt.advance(1000);
  assert.equal(config.d.querySelector('#scheduled').textContent, 'new-year');
  assert.equal(config.requests.length, 0);
  form.querySelector('[type=button]').click();
  assert.equal(storage.getItem(key), null);
  for (const [date, id] of [['2027-03-22','holi'], ['2026-08-26','onam'], ['2028-10-17','diwali']]) {
    form.querySelector('input').value = date + 'T00:01';
    form.requestSubmit();
    assert.equal(config.d.querySelector('#scheduled').textContent, id);
    assert.equal(config.d.querySelector('#decoration').textContent, 'Default appearance');
    assert.match(config.d.querySelector('#coverage').textContent, /All calendars available/);
    jump(date + 'T00:01', 'pageshow');
    assert.equal(fx.status, 'default');
  }
  form.querySelector('input').value = '2046-08-26T00:01';
  form.requestSubmit();
  assert.match(config.d.querySelector('#coverage').textContent, /Omitted in 2046.*holi, onam, diwali/);
  config.w.close();

  /* Lazy loading, pinned: a packless date fetches nothing at all,
   * and a Christmas date fetches exactly the three Christmas
   * assets — no New Year file is ever requested. */
  const filenames = reqs => reqs.map(r =>
    new URL(r.node.src || r.node.href).pathname.split('/').pop()).sort();
  {
    const idle = boot('addition-quest.html', local('2026-07-04T12:00'));
    await idle.vt.advance(1000);
    assert.equal(idle.requests.length, 0, 'a packless date loads no pack assets');
    assert.equal(idle.w.HolidayFX.status, 'default');
    idle.w.close();
  }
  {
    const xmas = boot('addition-quest.html', local('2026-12-25T12:00'));
    await xmas.vt.advance(1000);
    assert.deepEqual(filenames(xmas.requests.splice(0)),
      ['holiday-christmas.js', 'holiday-effects.css',
       'little-treasures-holiday-christmas.js'],
      'Christmas loads only its own three assets');
    xmas.w.close();
  }

  /* The seamless switch, pinned: one live session crosses from
   * Christmas (Dec 25) to New Year (Dec 26) with no reload. The
   * Christmas pack is torn down completely — decorations, topper
   * and sprite registration — the New Year pack takes its place,
   * and a solve afterwards raises exactly one topper: the new
   * pack's clock, never a leftover tree, never both. */
  {
    const s = boot('addition-quest.html', local('2026-12-25T12:00'));
    await s.vt.advance(1000);
    s.requests.splice(0).forEach(r => r.finish());
    await s.vt.advance(0);
    assert.equal(s.d.body.dataset.holiday, 'christmas');
    s.d.body.dataset.phase = 'celebrating';
    await s.vt.advance(0);
    assert(s.d.querySelector('.holiday-topper'), 'Christmas topper live before the switch');
    s.vt.clock.setSystemTime(local('2026-12-26T01:00'));
    s.w.dispatchEvent(new s.w.Event('pageshow'));
    const ny = s.requests.splice(0);
    assert.equal(ny.length, 3, 'the switch loads the three New Year assets');
    ny.forEach(r => r.finish());
    await s.vt.advance(0);
    assert.equal(s.w.HolidayFX.status, 'active');
    assert.equal(s.d.body.dataset.holiday, 'new-year', 'New Year is the live pack after the switch');
    assert(!s.d.querySelector('#lt-sprite-holiday-christmas'),
      'the Christmas sprite node is gone after the switch');
    assert(!s.w.LittleTreasures.has('holidays/christmas/tree'),
      'the Christmas artwork is unregistered after the switch');
    assert(s.w.LittleTreasures.has('holidays/new-year/midnight-clock'),
      'the New Year artwork is registered after the switch');
    assert.equal(s.d.querySelectorAll('use[href*="christmas"]').length, 0,
      'no Christmas artwork remains anywhere after the switch');
    assert(s.d.querySelector('.holiday-snow'), 'New Year ambient is live after the switch');
    assert.equal(s.d.querySelector('.holiday-topper'), null,
      'the old topper does not survive the switch');
    s.d.body.dataset.phase = 'ready';
    await s.vt.advance(0);
    s.d.body.dataset.phase = 'celebrating';
    await s.vt.advance(0);
    const toppers = s.d.querySelectorAll('.holiday-topper');
    assert.equal(toppers.length, 1, 'exactly one topper after the switch — never both packs\'');
    assert(toppers[0].querySelector('use[href="#lt-holidays-new-year-midnight-clock"]'),
      'the post-switch topper is the New Year clock');
    s.w.close();
  }
  console.log('Seasonal lifecycle passed for midnight, DST, resume, stale and failed loads, teardown and overrides, lazy pack loading and the seamless in-place holiday switch.');
})().catch(e => { console.error(e); process.exitCode = 1; });
