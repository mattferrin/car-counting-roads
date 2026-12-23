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
    'holiday-effects.js']) w.eval(read(file));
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
  off();
  assert.equal(requests.length, 0);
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
  assert.equal(fx.status, 'default');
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
  console.log('Seasonal lifecycle passed for midnight, DST, resume, stale and failed loads, teardown and overrides.');
})().catch(e => { console.error(e); process.exitCode = 1; });
