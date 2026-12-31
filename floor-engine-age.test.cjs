'use strict';
/* FLOOR ENGINE AGE — static scan (floor-fire-hd8-v1, 2026-12-31).
 *
 * The floor engine is Chromium 90 / ES2021 (the 2020 Fire HD 8's
 * Silk class). Shipped code may only use APIs that exist there.
 * This scan fails on any use of a post-floor API from the ONE
 * denylist in scripts/floor-profile.cjs, over every shipped root
 * *.js source (test suites and .cjs tooling are not shipped).
 *
 * Founding case: free-play-state.js called Object.hasOwn
 * (Chromium 93+); harness-verified 2026-12-31 that its absence
 * kills Explore's controller at boot. The scan carried it as a
 * declared exception until the Explore build's hardening landed
 * (PR #375); the exception list is empty again, and any future
 * exception is shrink-only: if it stops matching, this suite
 * fails, so it cannot rot in place.
 *
 * The runtime half of the gate is floor-absence.test.cjs (every
 * page boots with the denylisted globals deleted). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { SCAN_DENYLIST, SCAN_EXCEPTIONS } =
  require('./scripts/floor-profile.cjs');

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const root = __dirname;
const shipped = fs.readdirSync(root)
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'))
  .sort();
ok(shipped.length > 40, 'scan covers the shipped root sources (' +
  shipped.length + ' files)');

const hits = [];
for (const file of shipped) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  for (const entry of SCAN_DENYLIST) {
    if (entry.pattern.test(src)) hits.push({ file, name: entry.name });
  }
}

/* Every hit must be a declared exception, and every declared
 * exception must still match (shrink-only). */
for (const hit of hits) {
  ok(SCAN_EXCEPTIONS.some((e) => e.file === hit.file && e.name === hit.name),
    'post-floor API in shipped code: ' + hit.name + ' in ' + hit.file +
    ' — rewrite to the floor form or declare an exception with its reason');
}
for (const e of SCAN_EXCEPTIONS) {
  ok(hits.some((h) => h.file === e.file && h.name === e.name),
    'scan exception no longer matches (remove it): ' + e.name +
    ' in ' + e.file);
  ok(typeof e.reason === 'string' && e.reason.length > 0,
    'scan exception carries its reason: ' + e.name + ' in ' + e.file);
}
ok(hits.length === SCAN_EXCEPTIONS.length,
  'the shipped tree carries exactly the declared post-floor uses (' +
  hits.length + ' found, ' + SCAN_EXCEPTIONS.length + ' declared)');

console.log('floor-engine-age: ' + checks + ' checks passed — shipped ' +
  'sources use no post-floor (Chromium 90) APIs beyond the ' +
  SCAN_EXCEPTIONS.length + ' declared exception(s)');
