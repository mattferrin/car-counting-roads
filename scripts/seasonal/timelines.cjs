'use strict';
// node scripts/seasonal/timelines.cjs > seasonal-timelines.html
const { schedule, civil } = require('../../seasonal-calendar');
const packs = require('../../seasonal-packs.json');
const years = {};
for (let year = 2000; year <= 2099; year++) {
  const runs = years[year] = [];
  const end = Date.UTC(year+1, 0, 1) / 86400000;
  for (let day = Date.UTC(year, 0, 1) / 86400000; day < end; day++) {
    const date = civil(day);
    const { id } = schedule(...date.split('-').map(Number));
    if (runs.at(-1)?.id !== id) runs.push({ id, from: date, days: 0 });
    runs.at(-1).days++;
    runs.at(-1).to = date;
  }
}
const template = require('node:fs').readFileSync(__dirname + '/timeline.template', 'utf8');
process.stdout.write(template.replace('/*YEARS*/', JSON.stringify(years))
  .replace('/*PACKS*/', JSON.stringify(packs)));
