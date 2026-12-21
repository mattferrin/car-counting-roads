'use strict';
/**
 * Add deployed release SHAs to the telemetry Worker's
 * ALLOWED_RELEASES variable.
 *
 * MANUAL USE ONLY. This script is deliberately NOT run by the
 * deploy workflow: the site-Worker token cannot (and must not)
 * edit the telemetry Worker, and no telemetry token lives in CI.
 * Until a credential-free synchronization replaces it, statistics
 * for new SHAs fail closed and registration is a manual step the
 * owner runs with a telemetry-scoped credential. The pure
 * nextAllowlist logic stays covered by telemetry-allowlist.test.cjs.
 *
 * Security shape:
 * - Run by hand only, with a credential scoped to the telemetry
 *   Worker supplied by the owner for that run; never wired into
 *   the site deployment job or given the site-Worker token.
 * - Reads the telemetry Worker's current settings and writes back
 *   the identical bindings with only ALLOWED_RELEASES changed.
 *   Secret bindings are round-tripped by name/type only; their
 *   values are never read (the API does not return them) or logged.
 * - Only well-formed 40-hex SHAs from this deploy are added.
 *   The Worker treats a list over 9 entries as invalid and turns
 *   statistics off, so the list is capped at 9: this deploy's SHAs
 *   (HEAD plus the production/Ayan/Aliya pointers, so production
 *   never ages out) and 'unattributed' are always kept, remaining
 *   slots go to the most recent prior entries, and the oldest are
 *   dropped. (Append-only growth reached 26 entries once and
 *   silently turned statistics off; the cap prevents a repeat.)
 * - Any failure exits non-zero visibly; statistics for the new
 *   release simply stay closed until the variable is fixed.
 */
const assert = require('node:assert/strict');

const MAX_ENTRIES = 9; // Worker validity cap (scripts/telemetry/worker.mjs)

/* Pure: current entries + this deploy's SHAs -> next entry list.
 * Keeps this deploy's SHAs (deduped, in given order) and
 * 'unattributed'; fills remaining slots with the newest prior
 * entries; drops the oldest. Also repairs an over-cap list even
 * when this deploy's SHAs are already present. */
function nextAllowlist(entries, shas) {
  const keep = [...new Set(shas)];
  const prior = entries.filter(
    (s) => s !== 'unattributed' && !keep.includes(s));
  const room = MAX_ENTRIES - keep.length - 1; // 1 slot: 'unattributed'
  return [...(room > 0 ? prior.slice(-room) : []), ...keep, 'unattributed'];
}

async function main() {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const worker = process.env.TELEMETRY_WORKER || 'mathachoo-telemetry';
  const shas = (process.env.RELEASE_SHAS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  assert(account && token, 'Cloudflare credentials missing');
  assert(shas.length && shas.every((s) => /^[a-f0-9]{40}$/.test(s)),
    'RELEASE_SHAS must be comma-separated 40-hex SHAs');

  const base = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(account) + '/workers/scripts/' +
    encodeURIComponent(worker) + '/settings';
  const headers = {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
  };

  async function call(method, body) {
    const r = await fetch(base, {
      method, headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    const data = await r.json().catch(() => null);
    assert(r.ok && data && data.success,
      method + ' telemetry settings failed: HTTP ' + r.status);
    return data.result;
  }

  const settings = await call('GET');
  const bindings = Array.isArray(settings.bindings) ? settings.bindings : [];
  const allowed = bindings.find((b) => b.name === 'ALLOWED_RELEASES');
  assert(allowed && typeof allowed.text === 'string',
    'ALLOWED_RELEASES variable not found on telemetry Worker');
  const entries = allowed.text.split(',').map((s) => s.trim()).filter(Boolean);
  const next = nextAllowlist(entries, shas);
  if (next.join(',') === entries.join(',')) {
    console.log('Telemetry allowlist already contains this release.');
    return;
  }
  allowed.text = next.join(',');
  await call('PATCH', { bindings });
  console.log('Telemetry allowlist set to ' + next.length +
    ' entries (cap ' + MAX_ENTRIES + ').');
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

module.exports = { nextAllowlist, MAX_ENTRIES };
