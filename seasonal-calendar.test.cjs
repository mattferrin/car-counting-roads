'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { schedule, annual, select, civil, priority, unresolved, indianRange } = require('./seasonal-calendar');
const [headers, ...rows] = fs.readFileSync('scripts/seasonal/reference.csv', 'utf8').trim().split('\n');
assert.equal(rows.length, 100);
const [indianHeader, ...regional] = fs.readFileSync('scripts/seasonal/india/almanacs.csv', 'utf8').trim().split('\n');
assert.equal(indianHeader, 'year,holi,onam,diwali');
const fixtures = new Map(regional.map(row => {
  const [year, ...days] = row.split(',');
  return [+year, days.map(mmdd => year + '-' + mmdd.slice(0,2) + '-' + mmdd.slice(2))];
}));
assert.deepEqual(indianRange, [2024, 2045]);
assert.deepEqual(unresolved(2027), []);
for (const y of [2023, 2046]) assert.deepEqual(unresolved(y), ['holi', 'onam', 'diwali']);
assert.equal(schedule(2024,11,1).id, 'diwali');
assert.equal(schedule(2024,11,2).id, 'day-of-the-dead');
assert.equal(schedule(2030,3,20).id, 'holi'); // wins over Nowruz
assert.equal(schedule(2027,3,21).next, '2027-03-23');
assert.equal(schedule(2027,3,23).id, 'songkran');
assert.deepEqual(priority, ('christmas halloween lunar-new-year new-year valentines diwali holi mid-autumn ' +
  'carnival thanksgiving nowruz songkran childrens-day onam tanabata day-of-the-dead festa-junina midsummer st-patricks').split(' '));
for (let i = 0; i < priority.length; i++) {
  const events = priority.slice(i).reverse().map(id => ({ id, start: 7, end: 7 }));
  for (const today of [6, 7]) assert.equal(select(events, today).id, priority[i]);
}
assert.equal(schedule(2026, 2, 17).id, 'lunar-new-year'); // Carnival collision
assert.equal(schedule(2023, 6, 24).id, 'festa-junina');
assert.equal(schedule(2026, 12, 26).next, '2027-01-02');
assert.throws(() => schedule(2026, 2, 29));
assert.equal(annual(2100).length, 14);
assert.equal(annual(1999).length, 14);
let checked = 0;
for (const [i, row] of rows.entries()) {
  const year = 2000+i;
  const events = annual(year);
  const indian = fixtures.get(year);
  assert.equal(events.length, indian ? 19 : 16);
  assert.equal(new Set(events.map(e => e.id)).size, events.length);
  if (indian) ['holi','onam','diwali'].forEach((id,j) => {
    assert.equal(civil(events.find(e => e.id === id).start), indian[j]);
  });
  const starts = Object.fromEntries(events.map(e => [e.id, civil(e.start)]));
  const dates = row.split(',');
  headers.split(',').forEach((id, j) => assert.equal(starts[id], dates[j]));
  // Independent daily oracle. Mark only celebration days, then propagate
  // the nearest future winner backwards from the following January 1.
  const first = Date.UTC(year, 0, 1) / 86400000;
  const last = Date.UTC(year+1, 0, 1) / 86400000;
  let nextId = 'new-year', next = (year + 1) + '-01-02', following = 'lunar-new-year';
  const fixed = { '01-01':'new-year', '02-14':'valentines', '03-17':'st-patricks',
    '03-20':'nowruz', '04-13':'songkran', '04-14':'songkran', '04-15':'songkran',
    '05-05':'childrens-day', '06-24':'festa-junina', '08-06':'tanabata',
    '08-07':'tanabata', '08-08':'tanabata', '10-31':'halloween',
    '11-01':'day-of-the-dead', '11-02':'day-of-the-dead', '12-25':'christmas' };
  for (let n = last-1; n >= first; n--) {
    const iso = civil(n);
    const [, m, d] = iso.split('-').map(Number);
    const weekday = new Date(n*86400000).getUTCDay();
    const candidates = [fixed[iso.slice(5)], headers.split(',')[dates.indexOf(iso)]];
    if (indian) candidates.push(['holi','onam','diwali'][indian.indexOf(iso)]);
    if (m === 6 && d >= 20 && d <= 26 && weekday === 6) candidates.push('midsummer');
    if (m === 11 && d >= 22 && d <= 28 && weekday === 4) candidates.push('thanksgiving');
    const expected = priority.find(id => candidates.includes(id)) || nextId;
    if (expected !== nextId) {
      next = civil(n+1);
      following = nextId;
    }
    const actual = schedule(year, m, d);
    assert.equal(actual.id, expected, iso);
    assert.equal(actual.next, next, iso);
    if (next < (year+1) + '-01-01') assert.equal(actual.nextId, following, iso);
    nextId = expected;
    checked++;
  }
}
assert.equal(checked, 36525);
console.log(checked + ' civil days passed, including leap months, unique winners and transitions.');
