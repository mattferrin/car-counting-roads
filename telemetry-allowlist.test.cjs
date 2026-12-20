'use strict';
/* Telemetry allowlist cap: the Worker treats >9 entries as invalid
 * and turns statistics off. Append-only registration once reached
 * 26 entries and silently disabled collection; nextAllowlist must
 * cap at 9, always keep this deploy's SHAs (HEAD + pinned
 * pointers) and 'unattributed', and drop the oldest priors. */
const assert = require('node:assert/strict');
const { nextAllowlist, MAX_ENTRIES } =
  require('./scripts/cloudflare/update-telemetry-allowlist.cjs');

const sha = n => String(n).padStart(40, '0');
let checks = 0;

// At cap, new HEAD: oldest dropped, production pointer retained.
{
  const entries = [sha(1), sha(2), sha(3), sha(4), sha(5), sha(6),
    sha(100), sha(101), 'unattributed']; // 9 entries
  const next = nextAllowlist(entries, [sha(102), sha(100), sha(100), sha(100)]);
  assert.equal(next.length, MAX_ENTRIES);
  assert(next.includes(sha(102)), 'new HEAD kept');
  assert(next.includes(sha(100)), 'production pointer kept');
  assert(!next.includes(sha(1)), 'oldest dropped');
  assert.equal(next[next.length - 1], 'unattributed');
  checks++;
}
// Over cap (the 26-entry incident) repairs even if SHAs present.
{
  const entries = Array.from({ length: 25 }, (_, i) => sha(i + 1))
    .concat('unattributed');
  const next = nextAllowlist(entries, [sha(25), sha(24)]);
  assert.equal(next.length, MAX_ENTRIES);
  assert(next.includes(sha(25)) && next.includes(sha(24)));
  assert(!next.includes(sha(1)));
  checks++;
}
// Under cap: priors preserved, new SHAs appended before unattributed.
{
  const next = nextAllowlist([sha(1), 'unattributed'], [sha(2), sha(1)]);
  assert.deepEqual(next, [sha(2), sha(1), 'unattributed']);
  checks++;
}
// Empty list bootstraps with unattributed.
{
  assert.deepEqual(nextAllowlist([], [sha(7)]), [sha(7), 'unattributed']);
  checks++;
}
// Many distinct deploy SHAs still cap (room floors at zero priors).
{
  const entries = [sha(1), sha(2), 'unattributed'];
  const deploy = Array.from({ length: 8 }, (_, i) => sha(50 + i));
  const next = nextAllowlist(entries, deploy);
  assert.equal(next.length, MAX_ENTRIES);
  assert.deepEqual(next, [...deploy, 'unattributed']);
  checks++;
}
console.log('telemetry-allowlist: ' + checks + ' checks passed');
