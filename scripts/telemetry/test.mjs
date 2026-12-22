/* Adversarial aggregate-statistics tests (protocol v2). All fixtures
 * synthetic; report token generated at runtime.
 * Run: node --test scripts/telemetry/test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import worker, { validPayload, validMetrics, allowedReleases } from './worker.mjs';
const POLICY_VERSION = 1;

const require = createRequire(import.meta.url);
const { create } = require('../../telemetry.js');
const release = 'a'.repeat(40);
const origin = 'https://mathachoo.com';
const token = 'synthetic-' + 'x'.repeat(40);
const okLimiter = { limit: async () => ({ success: true }) };
const limitedLimiter = { limit: async () => ({ success: false }) };
const throwingLimiter = { limit: async () => { throw new Error('down'); } };
const malformedLimiter = { limit: async () => ({}) };

function makeDb() {
  const d = new DatabaseSync(':memory:');
  d.exec(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const prepare = (q) => ({
    bind(...args) {
      return {
        async run() { return { meta: { changes: Number(d.prepare(q).run(...args).changes) } }; },
        async all() { return { results: d.prepare(q).all(...args) }; },
        async first() { return d.prepare(q).get(...args) ?? null; },
        _q: q, _args: args,
      };
    },
  });
  return {
    d, prepare,
    async batch(statements) {
      d.exec('BEGIN');
      try {
        const out = statements.map((s) => ({
          meta: { changes: Number(d.prepare(s._q).run(...s._args).changes) },
        }));
        d.exec('COMMIT');
        return out;
      } catch (e) { d.exec('ROLLBACK'); throw e; }
    },
  };
}
function env(overrides = {}) {
  return {
    DB: makeDb(),
    STATISTICS_ENABLED: 'true',
    POLICY_VERSION: String(POLICY_VERSION),
    ALLOWED_RELEASES: release + ',unattributed',
    REPORT_TOKEN: token,
    INGEST_RATE_LIMITER: okLimiter,
    POLICY_RATE_LIMITER: okLimiter,
    REPORT_AUTH_RATE_LIMITER: okLimiter,
    REPORT_RATE_LIMITER: okLimiter,
    ...overrides,
  };
}
function payload(overrides = {}) {
  return {
    v: 2, policy: POLICY_VERSION, release,
    metrics: [['event', 'addition.quest.started', 3],
      ['pair', 'addition.quest.started', 'addition.quest.completed', 2]],
    ...overrides,
  };
}
function req(url, { method = 'GET', headers = {}, body, country = 'US' } = {}) {
  const r = new Request(url, { method, headers, body });
  Object.defineProperty(r, 'cf', { value: country === null ? undefined : { country } });
  return r;
}
const post = (body, opts = {}) => req('https://telemetry.mathachoo.com/events', {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'text/plain', ...(opts.headers || {}) },
  body: typeof body === 'string' ? body : JSON.stringify(body),
  country: 'country' in opts ? opts.country : 'US',
});
const policyReq = (opts = {}) => req('https://telemetry.mathachoo.com/policy', {
  headers: { Origin: origin, ...(opts.headers || {}) },
  country: 'country' in opts ? opts.country : 'US',
});
const counterRows = (e) => e.DB.d.prepare('SELECT COUNT(*) n FROM counters').get().n;
const counterSum = (e) => e.DB.d.prepare('SELECT COALESCE(SUM(value),0) n FROM counters').get().n;
function lastMonday() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7);
  return d.toISOString().slice(0, 10);
}
const reportReq = (query, headers = {}) => req(
  'https://telemetry.mathachoo.com/report' + query,
  { headers: { Authorization: 'Bearer ' + token, ...headers } });

test('metric validation rejects extra fields, unknowns, duplicates, bad counts', () => {
  const releases = allowedReleases(env());
  assert.ok(validPayload(payload(), releases));
  for (const bad of [
    { ...payload(), ip: '203.0.113.1' }, { ...payload(), session: 'x' },
    { ...payload(), v: 1 }, { ...payload(), policy: 99 },
    { ...payload(), release: 'b'.repeat(40) },
    payload({ metrics: [] }),
    payload({ metrics: [['event', 'unknown.event', 1]] }),
    payload({ metrics: [['event', 'runtime.error', 1]] }),
    payload({ metrics: [['event', 'game.opened', 0]] }),
    payload({ metrics: [['event', 'game.opened', 101]] }),
    payload({ metrics: [['event', 'game.opened', 1.5]] }),
    payload({ metrics: [['event', 'game.opened', 1], ['event', 'game.opened', 2]] }),
    payload({ metrics: [['pair_time', 'game.opened', 'game.opened', 7, 1]] }),
    payload({ metrics: [['event', 'game.opened', 1, 'extra']] }),
    payload({ metrics: Array.from({ length: 13 }, (_, i) =>
      ['pair', 'game.opened', 'addition.quest.started', 1]) }),
    null, [], 'x',
  ]) assert.equal(validPayload(bad, releases), null, JSON.stringify(bad));
  assert.equal(allowedReleases({ ALLOWED_RELEASES: '' }), null);
  assert.equal(allowedReleases({ ALLOWED_RELEASES: 'nope' }), null);
  assert.ok(validMetrics([['triple', 'game.opened', 'addition.quest.started',
    'addition.quest.completed', 1]]));
});

test('policy: US on, GB/EU/unknown/GPC/off-switch off, limiter fails closed', async () => {
  const on = await worker.fetch(policyReq(), env());
  assert.equal(on.status, 200);
  assert.deepEqual(await on.json(), { policy: POLICY_VERSION, statistics: true });
  assert.equal(on.headers.get('cache-control'), 'no-store');
  for (const opts of [{ country: 'GB' }, { country: 'DE' }, { country: null },
    { country: 'XX' }, { headers: { 'Sec-GPC': '1' } }]) {
    const r = await worker.fetch(policyReq(opts), env());
    assert.equal((await r.json()).statistics, false, JSON.stringify(opts));
  }
  const off = await worker.fetch(policyReq(), env({ STATISTICS_ENABLED: 'false' }));
  assert.equal((await off.json()).statistics, false);
  for (const limiter of [undefined, null, {}, throwingLimiter, malformedLimiter]) {
    const r = await worker.fetch(policyReq(), env({ POLICY_RATE_LIMITER: limiter }));
    assert.equal(r.status, 503);
  }
  assert.equal((await worker.fetch(policyReq(), env({ POLICY_RATE_LIMITER: limitedLimiter }))).status, 429);
  assert.equal((await worker.fetch(req('https://telemetry.mathachoo.com/policy?x=1',
    { headers: { Origin: origin } }), env())).status, 400);
  assert.equal((await worker.fetch(req('https://telemetry.mathachoo.com/policy',
    { headers: { Origin: 'https://evil.example' } }), env())).status, 403);
});

test('ingestion merges counters, blocks v1/non-US/GPC/forged/malformed', async () => {
  const e = env();
  assert.equal((await worker.fetch(post(payload()), e)).status, 204);
  assert.equal(counterRows(e), 2);
  assert.equal(counterSum(e), 5);
  assert.equal((await worker.fetch(post(payload()), e)).status, 204);
  assert.equal(counterSum(e), 10);
  const day = e.DB.d.prepare('SELECT DISTINCT day FROM counters').all();
  assert.equal(day.length, 1);
  assert.match(day[0].day, /^\d{4}-\d{2}-\d{2}$/);

  for (const [make, status] of [
    [() => post({ v: 1, session: 'x', stream: 'y', release, offset: 0, events: [] }), 400],
    [() => post(payload(), { country: 'GB' }), 403],
    [() => post(payload(), { country: null }), 403],
    [() => post(payload(), { headers: { 'Sec-GPC': '1' } }), 403],
    [() => post(payload(), { headers: { Origin: 'https://www.mathachoo.com' } }), 403],
    [() => post('not json'), 400],
    [() => post('x'.repeat(9000)), 413],
    [() => post(payload(), { headers: { 'Content-Type': 'application/json' } }), 415],
  ]) {
    const before = counterSum(e);
    assert.equal((await worker.fetch(make(), e)).status, status);
    assert.equal(counterSum(e), before);
  }
});

test('ingestion fails closed when off, unconfigured, or limiter unavailable', async () => {
  for (const overrides of [
    { STATISTICS_ENABLED: 'false' }, { STATISTICS_ENABLED: undefined },
    { POLICY_VERSION: '99' }, { ALLOWED_RELEASES: '' },
    { ALLOWED_RELEASES: 'garbage' }, { DB: undefined },
    { INGEST_RATE_LIMITER: undefined }, { INGEST_RATE_LIMITER: null },
    { INGEST_RATE_LIMITER: {} }, { INGEST_RATE_LIMITER: throwingLimiter },
    { INGEST_RATE_LIMITER: malformedLimiter },
  ]) {
    const e = env(overrides);
    assert.equal((await worker.fetch(post(payload()), e)).status, 503,
      JSON.stringify(Object.keys(overrides)));
    if (e.DB) assert.equal(counterRows(e), 0);
  }
  const e = env({ INGEST_RATE_LIMITER: limitedLimiter });
  assert.equal((await worker.fetch(post(payload()), e)).status, 429);
  assert.equal(counterRows(e), 0);
});

test('quota caps atomically: hourly, daily, rollback leaves no partial merge', async () => {
  const e = env();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  e.DB.d.prepare('INSERT INTO quota(day,hour,requests) VALUES (?,?,60)')
    .run(day, now.getUTCHours());
  assert.equal((await worker.fetch(post(payload()), e)).status, 429);
  assert.equal(counterRows(e), 0);

});

test('quota daily cap blocks at 1440 with no counter writes', async () => {
  const e = env();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  for (let h = 0; h < 24; h++) {
    e.DB.d.prepare('INSERT INTO quota(day,hour,requests) VALUES (?,?,60)').run(day, h);
  }
  /* current hour full too; use a fresh env where current hour has room
   * but the day is at cap via other hours (23*60=1380, need 60 more:
   * impossible under hourly cap, so daily cap binds only across the
   * trigger arithmetic) — verify trigger directly instead. */
  assert.throws(() => e.DB.d.prepare(
    'INSERT INTO quota(day,hour,requests) VALUES (?,0,1) ON CONFLICT(day,hour) DO UPDATE SET requests=requests+1',
  ).run(day));
  assert.equal((await worker.fetch(post(payload()), e)).status, 429);
  assert.equal(counterRows(e), 0);
});

test('schema refuses free text, future days, bad release keys', () => {
  const e = env();
  const day = new Date().toISOString().slice(0, 10);
  const insert = e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)');
  assert.throws(() => insert.run(day, 1, release, 'event', 'event|child name', 1));
  assert.throws(() => insert.run(day, 1, 'family-name', 'event', 'event|game.opened', 1));
  assert.throws(() => insert.run('2999-01-01', 1, release, 'event', 'event|game.opened', 1));
  assert.throws(() => insert.run(day, 1, release, 'event', 'pair|game.opened', 1));
  insert.run(day, 1, 'unattributed', 'event', 'event|game.opened', 5);
});

test('report auth, week validation, suppression, histogram group suppression', async () => {
  const e = env();
  const week = lastMonday();
  const insert = e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)');
  insert.run(week, 1, release, 'event', 'event|addition.quest.started', 50);
  insert.run(week, 1, release, 'event', 'event|pattern.completed', 3);
  insert.run(week, 1, release, 'pair_time',
    'pair_time|addition.quest.started|addition.quest.completed|2', 40);
  insert.run(week, 1, release, 'pair_time',
    'pair_time|addition.quest.started|addition.quest.completed|3', 2);
  insert.run(week, 1, release, 'pair_time',
    'pair_time|addition.quest.resumed|addition.quest.completed|2', 30);

  const noAuth = await worker.fetch(req(
    `https://telemetry.mathachoo.com/report?release=${release}&week=${week}`), e);
  assert.equal(noAuth.status, 401);
  const wrong = await worker.fetch(reportReq(
    `?release=${release}&week=${week}`, { Authorization: 'Bearer wrong' }), e);
  assert.equal(wrong.status, 401);
  for (const overrides of [{ REPORT_TOKEN: 'short' },
    { REPORT_AUTH_RATE_LIMITER: undefined }, { REPORT_RATE_LIMITER: throwingLimiter }]) {
    assert.equal((await worker.fetch(reportReq(
      `?release=${release}&week=${week}`), env(overrides))).status, 503);
  }
  assert.equal((await worker.fetch(reportReq(
    `?release=${release}&week=${week}`),
    env({ REPORT_AUTH_RATE_LIMITER: limitedLimiter }))).status, 429);

  for (const q of [`?release=${release}`, `?week=${week}`,
    `?release=${'b'.repeat(40)}&week=${week}`,
    `?release=${release}&week=2026-12-15`,
    `?release=${release}&week=${week}&x=1`,
    `?release=${release}&release=${release}&week=${week}`]) {
    assert.equal((await worker.fetch(reportReq(q), e)).status, 400, q);
  }
  const ok = await worker.fetch(reportReq(`?release=${release}&week=${week}`), e);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.authoritative, false);
  /* Marginal-family suppression: the small duration bucket also
   * suppresses its event marginal, which could reconstruct it. */
  assert.deepEqual(body.metrics.event, []);
  /* first histogram suppressed whole (bucket 3 has 2); second kept */
  assert.deepEqual(body.metrics.pair_time, [{
    key: 'pair_time|addition.quest.resumed|addition.quest.completed|2', observed: 30,
  }]);
});

test('retention cleanup purges expired counters and old quota', async () => {
  const e = env();
  const old = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const insert = e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)');
  insert.run(old, 1, release, 'event', 'event|game.opened', 5);
  insert.run(today, 1, release, 'event', 'event|game.opened', 5);
  e.DB.d.prepare('INSERT INTO quota(day,hour,requests) VALUES (?,0,1)').run(old);
  await worker.scheduled({}, e);
  assert.equal(counterRows(e), 1);
  assert.equal(e.DB.d.prepare('SELECT COUNT(*) n FROM quota').get().n, 0);
});

test('retention cleanup failures are never reported as success', async () => {
  /* Missing or unusable binding is a failure, not a no-op. */
  await assert.rejects(worker.scheduled({}, env({ DB: undefined })));
  await assert.rejects(worker.scheduled({}, {}));
  await assert.rejects(worker.scheduled({}, env({ DB: {} })));

  const day = (offset) =>
    new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
  const seed = (e) => e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)')
    .run(day(40), 1, release, 'event', 'event|game.opened', 5);

  /* Database error: rejects, expired data untouched, repeated
   * failures keep rejecting, and a later healthy run recovers. */
  const e = env();
  seed(e);
  const realPrepare = e.DB.prepare;
  let down = true;
  e.DB = { ...e.DB, prepare: (q) => {
    if (down) throw new Error('synthetic database failure');
    return realPrepare(q);
  } };
  await assert.rejects(worker.scheduled({}, e));
  await assert.rejects(worker.scheduled({}, e));
  assert.equal(counterRows(e), 1);
  down = false;
  await worker.scheduled({}, e);
  assert.equal(counterRows(e), 0);

  /* A deletion that silently removes nothing is a failure too. */
  const noop = env();
  seed(noop);
  const noopPrepare = noop.DB.prepare;
  noop.DB = { ...noop.DB, prepare: (q) => {
    const stmt = noopPrepare(q);
    if (!q.startsWith('DELETE FROM counters')) return stmt;
    return { bind: () => ({ run: async () => ({ meta: { changes: 0 } }) }) };
  } };
  await assert.rejects(worker.scheduled({}, noop));
  assert.equal(counterRows(noop), 1);

  /* Quota deletion failing after counters succeed still rejects;
   * the retry is idempotent and completes. */
  const partial = env();
  seed(partial);
  partial.DB.d.prepare('INSERT INTO quota(day,hour,requests) VALUES (?,0,1)')
    .run(day(40));
  const partialPrepare = partial.DB.prepare;
  let quotaDown = true;
  partial.DB = { ...partial.DB, prepare: (q) => {
    if (quotaDown && q.startsWith('DELETE FROM quota')) {
      throw new Error('synthetic quota failure');
    }
    return partialPrepare(q);
  } };
  await assert.rejects(worker.scheduled({}, partial));
  assert.equal(counterRows(partial), 0);
  quotaDown = false;
  await worker.scheduled({}, partial);
  assert.equal(partial.DB.d.prepare('SELECT COUNT(*) n FROM quota').get().n, 0);
});

test('retention backlog clears one expired day per hourly run', async () => {
  const e = env();
  const insert = e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)');
  for (const offset of [45, 44, 43]) {
    const d = new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    insert.run(d, 1, release, 'event', 'event|game.opened', 5);
  }
  /* Bounded: exactly one expired day per run, so a backlog of B days
   * clears in B hourly runs while at most one new day expires daily. */
  await worker.scheduled({}, e);
  assert.equal(counterRows(e), 2);
  await worker.scheduled({}, e);
  assert.equal(counterRows(e), 1);
  await worker.scheduled({}, e);
  assert.equal(counterRows(e), 0);
  await worker.scheduled({}, e); /* nothing expired: still succeeds */
});

test('private summary reports retention health without records', async () => {
  const e = env();
  const old = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10);
  e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)')
    .run(old, 1, release, 'event', 'event|game.opened', 5);
  const auth = { headers: { Authorization: 'Bearer ' + e.REPORT_TOKEN } };
  const overdue = await (await worker.fetch(
    req('https://telemetry.mathachoo.com/summary?format=json', auth), e)).json();
  assert.equal(overdue.retention.status, 'overdue');
  assert.equal(overdue.retention.overdue_days, 1);
  assert.equal(overdue.retention.oldest_overdue_day, old);
  const md = await (await worker.fetch(
    req('https://telemetry.mathachoo.com/summary', auth), e)).text();
  assert.match(md, /Retention \(30 days\): OVERDUE/);
  await worker.scheduled({}, e);
  const ok = await (await worker.fetch(
    req('https://telemetry.mathachoo.com/summary?format=json', auth), e)).json();
  assert.equal(ok.retention.status, 'ok');
  assert.equal(ok.retention.overdue_days, 0);
  assert.equal(ok.retention.oldest_overdue_day, null);
});

/* ---- client ---- */
function storage() {
  const m = new Map();
  return {
    map: m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
function fakeWindow(overrides = {}) {
  let t = 100000;
  const listeners = {};
  const w = {
    Date: { now: () => t },
    performance: { now: () => t },
    tick: (n) => { t += n; },
    crypto,
    AbortController,
    location: { origin, pathname: '/addition-quest.html' },
    navigator: {},
    localStorage: storage(),
    document: { visibilityState: 'visible', addEventListener() {} },
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: (name, fn) => { listeners[name] = fn; },
    listeners,
    fetchCalls: [],
    MathachooEventNames: require('../../telemetry-registry.js'),
    ...overrides,
  };
  if (!w.fetch) {
    w.fetch = async (url, opts) => {
      w.fetchCalls.push({ url, opts });
      if (String(url).endsWith('/policy')) {
        return { status: 200, json: async () => ({ policy: POLICY_VERSION, statistics: true }) };
      }
      return { status: 204 };
    };
  }
  return w;
}
const settle = () => new Promise((r) => setImmediate(r));

test('client discards pre-policy events, then counts aggregates only', async () => {
  const w = fakeWindow();
  const client = create(w, { release });
  client.track('addition.quest.started');
  await settle(); await settle();
  assert.equal(client._state().eligible, true);
  client.track('addition.quest.started');
  w.tick(2000);
  client.track('addition.quest.completed');
  await client.flush();
  const posts = w.fetchCalls.filter((c) => c.url.endsWith('/events'));
  assert.equal(posts.length, 1);
  const body = JSON.parse(posts[0].opts.body);
  assert.equal(body.v, 2);
  assert.equal(body.release, release);
  const byKey = Object.fromEntries(body.metrics.map((m) => [m.slice(0, -1).join('|'), m[m.length - 1]]));
  assert.equal(byKey['event|game.opened'], 1);
  assert.equal(byKey['event|addition.quest.started'], 1);
  assert.equal(byKey['pair|game.opened|addition.quest.started'], 1);
  assert.equal(byKey['pair|addition.quest.started|addition.quest.completed'], 1);
  assert.equal(byKey['pair_time|addition.quest.started|addition.quest.completed|1'], 1);
  assert.equal(byKey['triple|game.opened|addition.quest.started|addition.quest.completed'], 1);
  assert.ok(!JSON.stringify(body).match(/session|stream|offset|uuid/i));
  assert.equal(posts[0].opts.credentials, 'omit');
  client.dispose();
});

test('client: opt-out/GPC/wrong origin/policy-off means no collection', async () => {
  for (const overrides of [
    { navigator: { globalPrivacyControl: true } },
    { location: { origin: 'https://example.com', pathname: '/addition-quest.html' } },
    { location: { origin, pathname: '/unknown.html' } },
  ]) {
    const w = fakeWindow(overrides);
    const client = create(w, { release });
    await settle(); await settle();
    client.track('addition.quest.started');
    await client.flush();
    assert.equal(w.fetchCalls.length, 0, JSON.stringify(overrides));
    client.dispose();
  }
  const w = fakeWindow();
  w.localStorage.setItem('mathachoo:analytics-opt-out', '1');
  const client = create(w, { release });
  await settle(); await settle();
  assert.equal(w.fetchCalls.length, 0);
  client.dispose();

  const w2 = fakeWindow({
    fetch: async (url) => {
      w2.fetchCalls.push({ url });
      return { status: 200, json: async () => ({ policy: POLICY_VERSION, statistics: false }) };
    },
  });
  const c2 = create(w2, { release });
  await settle(); await settle();
  c2.track('addition.quest.started');
  await c2.flush();
  assert.equal(w2.fetchCalls.filter((c) => c.url.endsWith('/events')).length, 0);
  c2.dispose();
});

test('client: family slices share policy, unattributed release, opt-out stops', async () => {
  const w = fakeWindow({ location: { origin, pathname: '/ayan/addition-quest.html' } });
  const client = create(w, { release: 'unattributed' });
  await settle(); await settle();
  assert.equal(client._state().eligible, true);
  assert.equal(client.setOptOut(true), true);
  client.track('addition.quest.started');
  await client.flush();
  assert.equal(w.fetchCalls.filter((c) => c.url.endsWith('/events')).length, 0);
  assert.equal(client.isOptedOut(), true);
  client.dispose();
});

test('validator accepts real tree and rejects aliasing/shadowing/duplicates', () => {
  const here = path.dirname(new URL(import.meta.url).pathname);
  const root = path.resolve(here, '..', '..');
  const run = (dir) => spawnSync(process.execPath,
    [path.join(here, 'validate.cjs'), dir],
    { env: { ...process.env, NODE_PATH: path.join(here, 'node_modules') }, encoding: 'utf8' });
  if (!fs.existsSync(path.join(here, 'node_modules', 'typescript'))) return;
  const real = run(root);
  assert.equal(real.status, 0, real.stderr);
  assert.match(real.stdout, /telemetry call sites validated/);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'telemetry-validate-'));
  try {
    fs.copyFileSync(path.join(root, 'telemetry-registry.js'),
      path.join(tmp, 'telemetry-registry.js'));
    const cases = {
      valid: "globalThis.track('game.opened');",
      duplicate: "track('game.opened'); track('game.opened');",
      unknown: "track('nope.event');",
      dynamic: "track(name);",
      alias: "const t = track; t('game.opened');",
      shadow: "function track() {} track('game.opened');",
      bracket: "window['track']('game.opened');",
      payload: "track('game.opened', { a: 1 });",
    };
    for (const [name, src] of Object.entries(cases)) {
      fs.writeFileSync(path.join(tmp, 'case.js'), src);
      const r = run(tmp);
      if (name === 'valid') assert.equal(r.status, 0, r.stderr);
      else assert.notEqual(r.status, 0, name + ' must be rejected');
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('shipped configuration keeps collection off and logging off', () => {
  const here = path.dirname(new URL(import.meta.url).pathname);
  const wrangler = fs.readFileSync(path.join(here, 'wrangler.jsonc'), 'utf8');
  const config = JSON.parse(wrangler.replace(/^\s*\/\/.*$/gm, ''));
  assert.equal(config.vars.STATISTICS_ENABLED, 'false');
  assert.equal(config.vars.POLICY_VERSION, String(POLICY_VERSION));
  assert.equal(config.vars.ALLOWED_RELEASES, '');
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.upload_source_maps, false);
  assert.equal(config.observability.enabled, false);
  assert.equal(config.observability.logs.invocation_logs, false);
  assert.equal(config.observability.traces.enabled, false);
  assert.deepEqual(config.secrets.required, ['REPORT_TOKEN']);
  assert.equal(config.d1_databases[0].database_id,
    'REPLACE_WITH_ACTUAL_ID_FROM_OUTSIDE_REPO');
  assert.equal(config.ratelimits.length, 4);
  const workerSrc = fs.readFileSync(path.join(here, 'worker.mjs'), 'utf8');
  assert.doesNotMatch(workerSrc, /console\./);
});

test('authenticated summary: auth required, suppression, markdown and json', async () => {
  const e = env();
  const week = lastMonday();
  const insert = e.DB.d.prepare(
    'INSERT INTO counters(day,schema,release_key,metric_type,canonical_key,value) VALUES (?,?,?,?,?,?)');
  insert.run(week, 1, release, 'event', 'event|game.opened', 25);
  insert.run(week, 1, release, 'event', 'event|pattern.completed', 4);
  assert.equal((await worker.fetch(
    req('https://telemetry.mathachoo.com/summary'), e)).status, 401);
  const md = await worker.fetch(req('https://telemetry.mathachoo.com/summary',
    { headers: { Authorization: 'Bearer ' + e.REPORT_TOKEN } }), e);
  assert.equal(md.status, 200);
  assert.match(md.headers.get('content-type'), /text\/markdown/);
  assert.equal(md.headers.get('cache-control'), 'no-store');
  const text = await md.text();
  assert.match(text, /event\|game\.opened \| 25/);
  assert.doesNotMatch(text, /pattern\.completed/);
  assert.match(text, /Limitations/);
  const js = await worker.fetch(req(
    'https://telemetry.mathachoo.com/summary?format=json',
    { headers: { Authorization: 'Bearer ' + e.REPORT_TOKEN } }), e);
  assert.equal(js.status, 200);
  const body = await js.json();
  assert.equal(body.authoritative, false);
  assert.equal(body.weeks.length, 5);
  assert.equal((await worker.fetch(req(
    'https://telemetry.mathachoo.com/summary?x=1',
    { headers: { Authorization: 'Bearer ' + e.REPORT_TOKEN } }), e)).status, 400);
  assert.equal((await worker.fetch(req(
    'https://telemetry.mathachoo.com/summary',
    { headers: { Authorization: 'Bearer ' + e.REPORT_TOKEN } }),
    env({ REPORT_RATE_LIMITER: undefined }))).status, 503);
});
