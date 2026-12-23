'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { computeFestivalsForYear, getDailyPanchang, getInstantPanchang } = require('panchang-ts');

const { checkWiring } = require('../check-assembly.cjs');
const root = path.resolve(__dirname, '../../..');
const file = path.join(root, 'seasonal-calendar.js');
const keys = ['holi', 'onam', 'diwali'];
const delhi = { latitude: 28.6139, longitude: 77.2090 };
const kerala = { latitude: 8.5241, longitude: 76.9366 };
const timezone = 330;
const north = { timezone, masaSystem: 'purnimanta' };
const south = { timezone, masaSystem: 'amanta', region: 'kerala' };
const DAY = 86400000;
const first = 2024;
const last = 2045;

function one(listing, key, year) {
  const matches = listing.filter(entry => entry.festival.key === key);
  assert.equal(matches.length, 1, year + ' expected one ' + key + ', got ' + matches.length);
  const date = matches[0].date;
  assert(date instanceof Date && Number.isFinite(+date), 'Invalid instant for ' + key);
  // The returned instant is midnight in India, usually the previous UTC date.
  const regional = new Date(+date + timezone * 60000);
  assert.equal(regional.getUTCFullYear(), year, 'Wrong regional year for ' + key);
  return regional.getTime();
}

function evening(civil) {
  const noon = new Date(civil + (720 - timezone) * 60000);
  const { sun } = getDailyPanchang(noon, delhi, north);
  return { sunset: sun.set, ...getInstantPanchang(sun.set, delhi, north).angas };
}

// Reviewed regional decisions, scoped to the exact package output and
// independently checked astronomical circumstances. See HOLIDAYS.md.
// Never infer a rule for another year from a disputed observance.
function regionalChoice(key, civil) {
  if (key === 'holi' && civil === Date.UTC(2027, 2, 23)) {
    const firstNight = evening(civil - 2*DAY);
    const secondNight = evening(civil - DAY);
    assert.equal(firstNight.tithi.index, 14); // Purnima
    assert.equal(firstNight.karana.name, 'Vishti'); // Bhadra at sunset
    assert(+firstNight.karana.endTime > civil - DAY - timezone * 60000);
    assert(firstNight.tithi.endTime < secondNight.sunset);
    return civil - DAY; // Dahan on the first evening, colours the next day
  }
  if (key === 'diwali' && civil === Date.UTC(2024, 9, 31)) {
    assert.equal(evening(civil).tithi.index, 29); // Amavasya at both sunsets
    assert.equal(evening(civil + DAY).tithi.index, 29);
    return civil + DAY; // New Delhi Lakshmi Puja, second evening
  }
  return civil;
}

function generate() {
  const reference = fs.readFileSync(path.join(__dirname, 'almanacs.csv'), 'utf8').trim().split(/\r?\n/);
  assert.equal(reference.shift(), 'year,' + keys.join(','));
  assert.equal(reference.length, last - first + 1);
  const rows = [];
  for (let year = first; year <= last; year++) {
    const n = computeFestivalsForYear(year, delhi, north);
    const s = computeFestivalsForYear(year, kerala, south);
    const values = keys.map(key => {
      const raw = one(key === 'onam' ? s : n, key, year);
      const local = new Date(regionalChoice(key, raw));
      assert.equal(local.getUTCFullYear(), year);
      return String(local.getUTCMonth()+1).padStart(2,'0') + String(local.getUTCDate()).padStart(2,'0');
    });
    assert.equal([year, ...values].join(','), reference[year-first],
      'Unreviewed almanac mismatch for ' + year + ' (Holi, Onam, Diwali)');
    rows.push(values.join(''));
  }
  return { first, rows };
}

// Read a single JSON literal, never execute a promotion candidate.
const marker = /^  const india = (.+); \/\/ generated IST dates$/gm;
function readTable(source) {
  const blocks = [...source.matchAll(marker)];
  assert.equal(blocks.length, 1, 'Expected exactly one Indian calendar');
  return JSON.parse(blocks[0][1]);
}
function verifyCoverage(table, expected, releaseYear) {
  assert(Number.isInteger(table.first) && Array.isArray(table.rows));
  for (let year = releaseYear; year <= releaseYear + 11; year++) {
    const row = table.rows[year - table.first];
    assert(typeof row === 'string' && /^\d{12}$/.test(row), 'Insufficient calendar coverage for ' + year);
    assert.equal(row, expected.rows[year - expected.first], 'Unverified dates for ' + year);
  }
}

function verifyPromotion(sha, previous, expected, year, readBlob) {
  assert(/^[0-9a-f]{40}$/.test(sha), 'Invalid production SHA');
  // The current pre-calendar production release can remain in place
  // during development. A pointer change never receives this exemption.
  if (sha === previous && sha === '5bb4a6c660e5a9bcbb8f575d1405c01f99a03524') return;
  verifyCoverage(readTable(readBlob(sha, 'seasonal-calendar.js')), expected, year);
  checkWiring(name => readBlob(sha, name));
}

function main(mode) {
  assert(['--write', '--check', '--release'].includes(mode));
  const year = new Date().getUTCFullYear();
  const expected = generate();
  verifyCoverage(expected, expected, year);
  const source = fs.readFileSync(file, 'utf8');
  readTable(source);
  const next = source.replace(marker, '  const india = ' + JSON.stringify(expected) + '; // generated IST dates');
  if (mode === '--write') fs.writeFileSync(file, next);
  else assert(source === next, 'Generated calendar stale. Run npm run generate in scripts/seasonal/india.');
  if (mode === '--release') {
    const base = process.env.PREVIOUS_REF;
    assert(/^[0-9a-f]{40}$/.test(base), 'Missing comparison commit');
    const blob = (sha, name) => execFileSync('git', ['show', sha + ':' + name],
      { cwd: root, encoding: 'utf8', maxBuffer: 262144 });
    const previous = blob(base, 'PRODUCTION_SHA').trim();
    verifyPromotion(process.env.PROD_SHA, previous, expected, year, blob);
  }
  console.log('Regional calendars verified for ' + first + '–' + last + ', coverage required through ' + (year + 11));
}
if (require.main === module) main(process.argv[2]);
module.exports = { generate, one, readTable, verifyCoverage, verifyPromotion };
