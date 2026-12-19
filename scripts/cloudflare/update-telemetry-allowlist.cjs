'use strict';
/**
 * Add the just-deployed release SHAs to the telemetry Worker's
 * ALLOWED_RELEASES variable, so test statistics never fail closed
 * waiting for a manual dashboard edit.
 *
 * Security shape:
 * - Runs only in the deploy job, after the site deploy verified,
 *   with the same scoped Cloudflare token (step-scoped env).
 * - Reads the telemetry Worker's current settings and writes back
 *   the identical bindings with only ALLOWED_RELEASES extended.
 *   Secret bindings are round-tripped by name/type only; their
 *   values are never read (the API does not return them) or logged.
 * - Only well-formed 40-hex SHAs from this deploy are appended;
 *   existing entries (including 'unattributed') are preserved.
 * - Any failure exits non-zero and fails the job visibly. The site
 *   is already deployed by then; statistics for the new release
 *   simply stay closed until the variable is fixed.
 */
const assert = require('node:assert/strict');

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

(async () => {
  const settings = await call('GET');
  const bindings = Array.isArray(settings.bindings) ? settings.bindings : [];
  const allowed = bindings.find((b) => b.name === 'ALLOWED_RELEASES');
  assert(allowed && typeof allowed.text === 'string',
    'ALLOWED_RELEASES variable not found on telemetry Worker');
  const entries = allowed.text.split(',').map((s) => s.trim()).filter(Boolean);
  const missing = shas.filter((s) => !entries.includes(s));
  if (!missing.length) {
    console.log('Telemetry allowlist already contains this release.');
    return;
  }
  const tail = entries[entries.length - 1] === 'unattributed'
    ? entries.pop() : null;
  entries.push(...missing);
  if (tail) entries.push(tail);
  allowed.text = entries.join(',');
  await call('PATCH', { bindings });
  console.log('Telemetry allowlist extended with ' + missing.length +
    ' release SHA(s).');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
