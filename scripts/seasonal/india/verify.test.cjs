'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { one, readTable, verifyCoverage, verifyPromotion } = require('./generate.cjs');
const source = fs.readFileSync(__dirname + '/../../../seasonal-calendar.js', 'utf8');
const expected = readTable(source);

test('the listing is IST and contains one valid observation for each key', () => {
  const festival = { key: 'holi' };
  const entry = { festival, date: new Date('2026-03-03T18:30:00Z') };
  assert.equal(one([entry], 'holi', 2026), Date.UTC(2026, 2, 4));
  for (const entries of [[], [entry, entry], [{festival, date:new Date(NaN)}],
    [{festival, date:new Date('2026-12-31T18:30:00Z')}], [{...entry, festival:{key:'holika_dahan'}}]]) {
    assert.throws(() => one(entries, 'holi', 2026));
  }
});

test('two independent offline generations match the committed bytes across host zones', () => {
  for (const TZ of ['Pacific/Honolulu', 'Pacific/Kiritimati']) {
    execFileSync(process.execPath, ['generate.cjs', '--check'], { cwd: __dirname, env: { ...process.env, TZ } });
  }
});

test('promotion checks the actual pinned calendar and rejects missing or corrupt lookahead', () => {
  const sha = 'a'.repeat(40);
  const old = '5bb4a6c660e5a9bcbb8f575d1405c01f99a03524';
  const release = expected.first + expected.rows.length - 12;
  const check = (text, change = html => html) => verifyPromotion(sha, old, expected, release, (ref, name) => {
    assert.equal(ref, sha);
    if (name === 'seasonal-calendar.js') return text;
    return change(fs.readFileSync(__dirname + '/../../../' + name, 'utf8'), name);
  });
  check(source);
  assert.throws(() => check(source, (text, name) => name === 'seasonal-packs.json' ? '[]' : text), /Christmas/);
  for (const disconnected of ['', '<!--<script src="seasonal-calendar.js"></script>-->',
    '<script data-src="seasonal-calendar.js"></script>']) {
    assert.throws(() => check(source, (text, name) => name.endsWith('.html')
      ? disconnected + '<script src="holiday-effects.js"></script>' : text), /expected one seasonal-calendar/);
  }
  for (const replacement of ['', 'async defer', 'nomodule defer', 'type="application/json" defer']) {
    assert.throws(() => check(source, html => html.replace('src="holiday-effects.js" defer',
      'src="holiday-effects.js" ' + replacement)), /deferred classic script/);
  }
  assert.throws(() => check(source, html => html.replace('<!--seasonal-assets-->', '')), /misplaced/);
  assert.throws(() => check(source, html => html.replace('little-treasures-registry.js', 'other.js')), /registry/);
  assert.throws(() => verifyCoverage(expected, expected, release+1), /Insufficient/);
  assert.throws(() => check(''), /exactly one/);
  assert.throws(() => check(source + '\n' + source), /exactly one/);
  assert.throws(() => verifyPromotion(old, sha, expected, release, () => ''), /exactly one/);
  verifyPromotion(old, old, expected, release, () => assert.fail('unchanged legacy production'));
  for (const broken of [expected.rows.slice(0,-1), expected.rows.with(-1,'023108251108'),
    expected.rows.with(-3, null), expected.rows.with(-5, 'xxxx')]) {
    assert.throws(() => check(source.replace(JSON.stringify(expected.rows), JSON.stringify(broken))));
  }
});
