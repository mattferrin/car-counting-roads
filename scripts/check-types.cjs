'use strict';
/* Type-contract gate — the scoped JSDoc type checks for the two
 * typed core data modules, Node stdlib only (the one external tool,
 * TypeScript, is fetched pinned by npx at run time; no dependency
 * is added and nothing here ships — scripts/ is excluded from the
 * assembled site).
 *
 *   node scripts/check-types.cjs
 *
 * Runs, from the repo root, the same commands a developer runs by
 * hand:
 *
 *   npx --yes -p typescript@5.7.3 tsc -p scripts/tsconfig.quest-range.json
 *   npx --yes -p typescript@5.7.3 tsc -p scripts/tsconfig.profiles.json
 *
 * quest-range.js is the consumer side of the range contract (the
 * legal-problem enumeration every generator draws from);
 * profiles.js is the producer side (normalizeConfig turns raw
 * storage/settings data into the NormalizedConfig whose range is
 * quest-range's RangeBounds — one shape, named in both modules).
 * The checks guard those contracts: a future edit that breaks a
 * shape — a field renamed, a string bound leaking past
 * normalization, a caller missed by a refactor — fails here
 * instead of drifting silently.
 *
 * Standing rule (scripts/TESTING.md "Type contracts"): when the
 * checker and the code disagree, that is a question to resolve
 * against the contract — never silence it by editing the type to
 * match the code, and never with @ts-ignore / @ts-nocheck.
 *
 * Exit code is nonzero if either check fails or cannot run.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const TYPESCRIPT_PACKAGE = 'typescript@5.7.3';
const CONFIGS = [
  'scripts/tsconfig.quest-range.json',
  'scripts/tsconfig.profiles.json',
];

let failures = 0;
for (const config of CONFIGS) {
  console.log(`\n=== type check: ${config} ===`);
  const result = spawnSync(
    'npx',
    ['--yes', '-p', TYPESCRIPT_PACKAGE, 'tsc', '-p', config],
    { cwd: root, stdio: 'inherit' },
  );
  if (result.error) {
    console.error(`type check could not run for ${config}: ${result.error.message}`);
    failures++;
  } else if (result.status !== 0) {
    console.error(`type check FAILED: ${config} (tsc exit ${result.status})`);
    failures++;
  } else {
    console.log(`type check passed: ${config}`);
  }
}

if (failures > 0) {
  console.error(`\ntype-contract gate: ${failures} of ${CONFIGS.length} checks failed`);
  process.exit(1);
}
console.log('\ntype-contract gate: all checks passed');
