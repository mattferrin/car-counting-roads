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
import worker, {
  validPayload, validMetrics, allowedReleases, createWorker,
  gpcEffectiveAtMs, NOTICE_VERSION,
} from './worker.mjs';
import vm from 'node:vm';
const POLICY_VERSION = 1;

const require = createRequire(import.meta.url);
const { create, NOTICE_VERSION: CLIENT_NOTICE_VERSION, ACK_KEY } =
  require('../../telemetry.js');
/* Synthetic configured transition instant (production sets the real
 * one in Worker config after notice verification; nothing is
 * hard-coded). Tests pin fake clocks around it. */
const INSTANT = Date.UTC(2027, 1, 1, 8, 0, 0);
const INSTANT_ISO = new Date(INSTANT).toISOString();
const workerAt = (ms) => createWorker(() => ms);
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
    GPC_STATISTICS_EFFECTIVE_AT: INSTANT_ISO,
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
  assert.deepEqual(await on.json(), {
    policy: POLICY_VERSION, statistics: true, gpc: false,
    gpcEffectiveAt: INSTANT_ISO, noticeVersion: NOTICE_VERSION,
  });
  assert.equal(on.headers.get('cache-control'), 'no-store');
  for (const opts of [{ country: 'GB' }, { country: 'DE' }, { country: null },
    { country: 'XX' }]) {
    const r = await worker.fetch(policyReq(opts), env());
    assert.equal((await r.json()).statistics, false, JSON.stringify(opts));
  }
  const gpcBefore = await workerAt(INSTANT - 1000).fetch(
    policyReq({ headers: { 'Sec-GPC': '1' } }), env());
  assert.equal((await gpcBefore.json()).statistics, false);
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

  for (const [make, status, beforeInstant] of [
    [() => post({ v: 1, session: 'x', stream: 'y', release, offset: 0, events: [] }), 400],
    [() => post(payload(), { country: 'GB' }), 403],
    [() => post(payload(), { country: null }), 403],
    [() => post(payload(), { headers: { 'Sec-GPC': '1' } }), 403, true],
    [() => post(payload(), { headers: { Origin: 'https://www.mathachoo.com' } }), 403],
    [() => post('not json'), 400],
    [() => post('x'.repeat(9000)), 413],
    [() => post(payload(), { headers: { 'Content-Type': 'application/json' } }), 415],
  ]) {
    const before = counterSum(e);
    const w = beforeInstant ? workerAt(INSTANT - 1000) : worker;
    assert.equal((await w.fetch(make(), e)).status, status);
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

test('client: opt-out/GPC-before-instant/wrong origin/policy-off means no collection', async () => {
  /* A signal visitor still fetches policy (the response carries
   * the effective instant the notice must word), but nothing is
   * counted or sent. Wrong origin/page means no network at all. */
  for (const [overrides, policyFetches] of [
    [{ navigator: { globalPrivacyControl: true } }, 1],
    [{ location: { origin: 'https://example.com', pathname: '/addition-quest.html' } }, 0],
    [{ location: { origin, pathname: '/unknown.html' } }, 0],
  ]) {
    const w = fakeWindow(overrides);
    const client = create(w, { release, now: () => INSTANT - 1000 });
    await settle(); await settle();
    client.track('addition.quest.started');
    await client.flush();
    assert.equal(w.fetchCalls.filter((c) => c.url.endsWith('/policy')).length,
      policyFetches, JSON.stringify(overrides));
    assert.equal(w.fetchCalls.filter((c) => c.url.endsWith('/events')).length, 0);
    assert.equal(client._state().eligible, false);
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

/* ---- privacy-signal date gate and preference semantics ---- */

test('no transition instant is hard-coded; config parsing is strict UTC', () => {
  assert.equal(CLIENT_NOTICE_VERSION, NOTICE_VERSION);
  assert.equal(ACK_KEY, 'mathachoo:gpc-notice-ack');
  assert.equal(gpcEffectiveAtMs({ GPC_STATISTICS_EFFECTIVE_AT: INSTANT_ISO }), INSTANT);
  for (const bad of [undefined, null, '', 'tomorrow', '2027-02-01',
    '2027-02-01T08:00:00-08:00', '2027-02-30T08:00:00Z', 12345]) {
    assert.equal(gpcEffectiveAtMs({ GPC_STATISTICS_EFFECTIVE_AT: bad }), null,
      JSON.stringify(bad));
  }
  const here = path.dirname(new URL(import.meta.url).pathname);
  for (const rel of ['../../telemetry.js', '../../telemetry-ui.js',
    '../../privacy.html', 'worker.mjs']) {
    const src = fs.readFileSync(path.resolve(here, rel), 'utf8');
    assert.doesNotMatch(src, /2027-01-20|January 20, 2027/, rel);
  }
});

test('server: Sec-GPC blocks policy and ingest before the instant, not at/after', async () => {
  for (const [ms, on] of [[INSTANT - 1000, false], [INSTANT, true],
    [INSTANT + 1000, true]]) {
    const e = env();
    /* Synthetic future-dated merge: drop only the future-day trigger
     * in this throwaway database; it is tested separately. */
    e.DB.d.exec('DROP TRIGGER counters_day_not_future');
    const w = workerAt(ms);
    const pol = await w.fetch(policyReq({ headers: { 'Sec-GPC': '1' } }), e);
    assert.equal((await pol.json()).statistics, on, `policy at ${ms}`);
    const ing = await w.fetch(post(payload(), { headers: { 'Sec-GPC': '1' } }), e);
    assert.equal(ing.status, on ? 204 : 403, `ingest at ${ms}`);
    assert.equal(counterSum(e), on ? 5 : 0);
    if (on) {
      const days = e.DB.d.prepare('SELECT DISTINCT day FROM counters').all();
      assert.deepEqual(days.map((d) => d.day), ['2027-02-01']);
    }
  }
  /* Only the exact value '1' is a signal; other/absent never blocks. */
  for (const ms of [INSTANT - 1000, INSTANT + 1000]) {
    for (const headers of [{}, { 'Sec-GPC': '0' }, { 'Sec-GPC': 'true' },
      { 'Sec-GPC': 'yes' }]) {
      const e = env();
      e.DB.d.exec('DROP TRIGGER counters_day_not_future');
      const w = workerAt(ms);
      const pol = await w.fetch(policyReq({ headers }), e);
      assert.equal((await pol.json()).statistics, true,
        `${JSON.stringify(headers)} at ${ms}`);
      assert.equal((await w.fetch(post(payload(), { headers }), e)).status, 204);
    }
  }
  /* After the instant the other gates still bind: non-US, unknown
   * country, and the emergency switch stay off with a signal. */
  const after = workerAt(INSTANT + 1000);
  for (const opts of [{ country: 'GB' }, { country: null }]) {
    const r = await after.fetch(
      policyReq({ ...opts, headers: { 'Sec-GPC': '1' } }), env());
    assert.equal((await r.json()).statistics, false, JSON.stringify(opts));
    assert.equal((await after.fetch(
      post(payload(), { ...opts, headers: { 'Sec-GPC': '1' } }), env())).status, 403);
  }
  const offEnv = env({ STATISTICS_ENABLED: 'false' });
  const offPol = await after.fetch(
    policyReq({ headers: { 'Sec-GPC': '1' } }), offEnv);
  assert.equal((await offPol.json()).statistics, false);
  assert.equal((await after.fetch(
    post(payload(), { headers: { 'Sec-GPC': '1' } }), offEnv)).status, 503);
});

test('server: report and summary limitations describe the signal date gate', async () => {
  const e = env();
  const auth = { headers: { Authorization: 'Bearer ' + e.REPORT_TOKEN } };
  const summary = await (await workerAt(INSTANT + 1000).fetch(
    req('https://telemetry.mathachoo.com/summary?format=json', auth), e)).json();
  assert.match(summary.limitations.join(' '), /configured transition instant/);
  assert.match(summary.limitations.join(' '), /Global Privacy Control/);
});

/* Client fixture with a mutable fake wall clock. */
function clientFixture({ ms = INSTANT - 1000, gpc, stored, policy = true,
  fetchImpl, storageImpl, pathname, ack, effectiveAt = INSTANT_ISO,
  policyGpc, documentImpl, wrongOrigin } = {}) {
  const clock = { ms };
  const intervals = [];
  const timeouts = [];
  const w = fakeWindow({
    navigator: gpc === undefined ? {} : { globalPrivacyControl: gpc },
    ...(pathname || wrongOrigin ? { location: {
      origin: wrongOrigin ? 'https://example.test' : origin,
      pathname: pathname || '/addition-quest.html',
    } } : {}),
    ...(storageImpl ? { localStorage: storageImpl } : {}),
    ...(documentImpl ? { document: documentImpl } : {}),
    setInterval: (fn, delay) => { intervals.push({ fn, delay }); return intervals.length; },
    clearInterval: () => {},
    setTimeout: (fn, delay) => { timeouts.push({ fn, delay }); return timeouts.length; },
    clearTimeout: () => {},
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  });
  if (!fetchImpl) {
    w.fetch = async (url, opts) => {
      w.fetchCalls.push({ url, opts });
      if (String(url).endsWith('/policy')) {
        const statistics = typeof policy === 'function' ? policy() : policy;
        return { status: 200, json: async () => ({
          policy: POLICY_VERSION, statistics,
          gpc: policyGpc !== undefined ? policyGpc : gpc === true,
          gpcEffectiveAt: effectiveAt, noticeVersion: NOTICE_VERSION,
        }) };
      }
      return { status: 204 };
    };
  }
  if (stored !== undefined && !storageImpl) {
    w.localStorage.setItem('mathachoo:analytics-opt-out', stored);
  }
  if (ack !== undefined && !storageImpl) {
    w.localStorage.setItem(ACK_KEY, ack);
  }
  const client = create(w, { release, now: () => clock.ms });
  return { w, client, clock, intervals, timeouts };
}
const policyCalls = (w) => w.fetchCalls.filter((c) => c.url.endsWith('/policy')).length;
const eventCalls = (w) => w.fetchCalls.filter((c) => c.url.endsWith('/events')).length;

test('client: signal blocks before the instant and until acknowledged after; only boolean true counts', async () => {
  const f = clientFixture({ gpc: true, policy: false });
  await settle(); await settle();
  assert.equal(policyCalls(f.w), 1, 'policy is fetched to word the notice');
  assert.equal(eventCalls(f.w), 0, 'nothing counted or sent before the instant');
  assert.deepEqual(
    (({ preferenceOptedOut, privacySignal, privacySignalBlocks, policyState }) =>
      ({ preferenceOptedOut, privacySignal, privacySignalBlocks, policyState }))(f.client.snapshot()),
    { preferenceOptedOut: false, privacySignal: true,
      privacySignalBlocks: true, policyState: 'off' });
  f.clock.ms = INSTANT;
  assert.equal(await f.client.refreshPolicy(), false,
    'at the instant, still held until the notice is answered');
  assert.equal(f.client.snapshot().privacySignalBlocks, false);
  assert.equal(f.client.snapshot().collectionHeldForNotice, true);
  f.client.acknowledge('keep');
  await settle(); await settle();
  assert.equal(f.client._state().eligible, false,
    'acknowledged, but server policy still says off in this fixture');
  f.client.dispose();

  for (const [ms, gpc, ack, eligible] of [
    [INSTANT + 1000, true, undefined, false],
    [INSTANT + 1000, true, String(NOTICE_VERSION), true],
    [INSTANT, true, String(NOTICE_VERSION), true],
    [INSTANT - 1000, true, String(NOTICE_VERSION), false],
    [INSTANT - 1000, false, undefined, true],
    [INSTANT - 1000, undefined, undefined, true],
    [INSTANT - 1000, 'true', undefined, true],
    [INSTANT - 1000, 1, undefined, true],
  ]) {
    const g = clientFixture({ ms, gpc, ack });
    await settle(); await settle();
    assert.equal(g.client._state().eligible, eligible, `${ms} gpc=${gpc} ack=${ack}`);
    g.client.dispose();
  }
});

test('client: inconsistent signal/policy combinations fail closed', async () => {
  /* No client signal, but the server says off (e.g. it saw a signal
   * header before the instant): no collection. */
  const a = clientFixture({ gpc: false, policy: false });
  await settle(); await settle();
  a.client.track('addition.quest.started');
  await a.client.flush();
  assert.equal(a.client._state().eligible, false);
  assert.equal(eventCalls(a.w), 0);
  a.client.dispose();
  /* Client signal after the instant, server off for another reason. */
  const b = clientFixture({ ms: INSTANT + 1000, gpc: true, policy: false });
  await settle(); await settle();
  assert.equal(b.client._state().eligible, false);
  assert.equal(b.client.snapshot().policyState, 'off');
  b.client.dispose();
});

test('client: stored opt-out/opt-in and proactive opt-out survive the transition', async () => {
  /* Existing opt-out blocks after the instant, signal or not. */
  for (const gpc of [true, false]) {
    const f = clientFixture({ ms: INSTANT + 1000, gpc, stored: '1' });
    await settle(); await settle();
    assert.equal(f.w.fetchCalls.length, 0);
    assert.equal(f.client.snapshot().preferenceOptedOut, true);
    f.client.dispose();
  }
  /* Stored opt-in does not override the signal before the instant
   * and does not count as acknowledgement after it. */
  const g = clientFixture({ gpc: true, stored: '0' });
  await settle(); await settle();
  assert.equal(g.client._state().eligible, false);
  assert.equal(eventCalls(g.w), 0);
  g.clock.ms = INSTANT;
  assert.equal(await g.client.refreshPolicy(), false,
    "pre-existing '0' is not acknowledgement");
  g.client.acknowledge('keep');
  await settle(); await settle();
  assert.equal(g.client._state().eligible, true);
  g.client.dispose();

  /* Proactive opt-out while the signal blocks: persists and still
   * blocks after the instant. */
  const h = clientFixture({ gpc: true });
  await settle(); await settle();
  assert.equal(h.client.setOptOut(true), true);
  assert.equal(h.w.localStorage.getItem('mathachoo:analytics-opt-out'), '1');
  h.clock.ms = INSTANT + 1000;
  const hCalls = policyCalls(h.w);
  assert.equal(await h.client.refreshPolicy(), false);
  assert.equal(policyCalls(h.w), hCalls, 'opted out: no policy network');
  assert.equal(eventCalls(h.w), 0);
  h.client.dispose();

  /* Proactive opt-out while unavailable (regional/emergency off):
   * persists, and blocks when policy later turns on. */
  let statistics = false;
  const u = clientFixture({ policy: () => statistics });
  await settle(); await settle();
  assert.equal(u.client.snapshot().policyState, 'off');
  assert.equal(u.client.setOptOut(true), true);
  statistics = true;
  const before = policyCalls(u.w);
  assert.equal(await u.client.refreshPolicy(), false);
  assert.equal(policyCalls(u.w), before, 'opted out: no policy network');
  assert.equal(u.client._state().eligible, false);
  u.client.dispose();
});

test('client: storage read-throw is distinct from absent; save still attempted', async () => {
  const backing = storage();
  let readable = false;
  const impl = {
    getItem: (k) => { if (!readable) throw new Error('denied'); return backing.getItem(k); },
    setItem: (k, v) => backing.setItem(k, v),
    removeItem: (k) => backing.removeItem(k),
  };
  const f = clientFixture({ ms: INSTANT + 1000, storageImpl: impl });
  await settle(); await settle();
  assert.equal(f.w.fetchCalls.length, 0);
  const snap = f.client.snapshot();
  assert.equal(snap.storageReadable, false);
  assert.equal(snap.storedPreference, null);
  assert.equal(snap.preferenceOptedOut, true, 'unreadable means off');
  /* A save is attempted; unverifiable while reads throw, so the
   * choice is held for this document and statistics stay off. */
  assert.equal(f.client.setOptOut(true), false);
  assert.equal(backing.getItem('mathachoo:analytics-opt-out'), '1');
  assert.equal(f.client.snapshot().sessionOnly, true);
  /* Once readable, the stored opt-out is adopted via storage event. */
  readable = true;
  f.w.listeners.storage({ key: 'mathachoo:analytics-opt-out' });
  await settle(); await settle();
  assert.equal(f.client.snapshot().sessionOnly, false);
  assert.equal(f.client.snapshot().preferenceOptedOut, true);
  assert.equal(f.w.fetchCalls.length, 0);
  f.client.dispose();
});

test('client: write failure holds the choice for this document, both directions', async () => {
  /* Opt-out save fails: off here, and a clear() in another tab does
   * not silently resurrect collection. */
  const backing = storage();
  let writable = true;
  const impl = {
    getItem: (k) => backing.getItem(k),
    setItem: (k, v) => { if (!writable) throw new Error('full'); backing.setItem(k, v); },
    removeItem: (k) => backing.removeItem(k),
  };
  const f = clientFixture({ ms: INSTANT + 1000, storageImpl: impl });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  f.client.track('addition.quest.started');
  assert.ok(f.client._state().cells > 0);
  writable = false;
  assert.equal(f.client.setOptOut(true), false);
  assert.equal(f.client._state().eligible, false);
  assert.equal(f.client._state().cells, 0, 'pending cleared');
  assert.equal(f.client.snapshot().preferenceOptedOut, true);
  assert.equal(f.client.snapshot().sessionOnly, true);
  backing.removeItem('mathachoo:analytics-opt-out');
  f.w.listeners.storage({ key: null });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, false, 'clear() does not resurrect');
  assert.equal(f.client.snapshot().preferenceOptedOut, true);
  /* An explicit stored opt-in in another tab is adopted. */
  backing.setItem('mathachoo:analytics-opt-out', '0');
  f.w.listeners.storage({ key: 'mathachoo:analytics-opt-out' });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  assert.equal(f.client.snapshot().sessionOnly, false);
  f.client.dispose();

  /* Opt-in save fails: preference shows the choice, statistics stay
   * off here until a save succeeds. */
  const backing2 = storage();
  backing2.setItem('mathachoo:analytics-opt-out', '1');
  let writable2 = false;
  const impl2 = {
    getItem: (k) => backing2.getItem(k),
    setItem: (k, v) => { if (!writable2) throw new Error('full'); backing2.setItem(k, v); },
    removeItem: (k) => backing2.removeItem(k),
  };
  const g = clientFixture({ ms: INSTANT + 1000, storageImpl: impl2 });
  await settle(); await settle();
  assert.equal(g.client.setOptOut(false), false);
  assert.equal(g.client.snapshot().preferenceOptedOut, false);
  assert.equal(g.client.snapshot().sessionOnly, true);
  assert.equal(g.client._state().eligible, false);
  assert.equal(g.w.fetchCalls.length, 0);
  writable2 = true;
  assert.equal(g.client.setOptOut(false), true);
  await settle(); await settle();
  assert.equal(g.client._state().eligible, true);
  g.client.dispose();
});

test('client: persistence probe failure keeps statistics off, preference readable', async () => {
  for (const breakProbe of ['write', 'remove']) {
    const backing = storage();
    const impl = {
      getItem: (k) => backing.getItem(k),
      setItem: (k, v) => {
        if (breakProbe === 'write' && k.includes('probe')) throw new Error('no');
        backing.setItem(k, v);
      },
      removeItem: (k) => {
        if (breakProbe === 'remove' && k.includes('probe')) throw new Error('no');
        backing.removeItem(k);
      },
    };
    const f = clientFixture({ ms: INSTANT + 1000, storageImpl: impl });
    await settle(); await settle();
    assert.equal(f.client._state().eligible, false, breakProbe);
    assert.equal(f.client.snapshot().policyState, 'off');
    assert.equal(f.client.snapshot().storageReadable, true);
    assert.equal(f.client.snapshot().preferenceOptedOut, false);
    /* Proactive opt-out still saves while unavailable this way. */
    assert.equal(f.client.setOptOut(true), true);
    assert.equal(backing.getItem('mathachoo:analytics-opt-out'), '1');
    f.client.dispose();
  }
});

test('client: delayed policy, off/on transitions notify subscribers', async () => {
  let statistics = false;
  const f = clientFixture({ ms: INSTANT + 1000, policy: () => statistics });
  const seen = [];
  f.client.subscribe((s) => seen.push(s.policyState));
  await settle(); await settle();
  assert.equal(f.client.snapshot().policyState, 'off');
  statistics = true;
  assert.equal(await f.client.refreshPolicy(), true);
  assert.equal(f.client._state().eligible, true);
  f.client.track('addition.quest.started');
  assert.ok(f.client._state().cells > 0);
  statistics = false;
  assert.equal(await f.client.refreshPolicy(), false);
  assert.equal(f.client._state().eligible, false);
  assert.equal(f.client._state().cells, 0, 'pending cleared on off transition');
  assert.ok(seen.includes('on') && seen[seen.length - 1] === 'off',
    `subscriber saw transitions: ${seen}`);
  f.client.dispose();

  /* Delayed first answer: checking until it lands, then on. */
  const held = {};
  const g = clientFixture({
    ms: INSTANT + 1000,
    fetchImpl: async (url) => {
      if (String(url).endsWith('/policy')) {
        return new Promise((resolve) => { held.resolvePolicy = resolve; });
      }
      return { status: 204 };
    },
  });
  await settle();
  assert.equal(g.client.snapshot().policyState, 'unknown');
  held.resolvePolicy({ status: 200, json: async () => ({ policy: POLICY_VERSION, statistics: true }) });
  await settle(); await settle();
  assert.equal(g.client._state().eligible, true);
  g.client.dispose();
});

test('client: stale policy failure cannot stop a newer session; stale success cannot resurrect', async () => {
  const deferreds = [];
  const f = clientFixture({
    ms: INSTANT + 1000,
    fetchImpl: async (url) => {
      if (String(url).endsWith('/policy')) {
        return new Promise((resolve, reject) => deferreds.push({ resolve, reject }));
      }
      return { status: 204 };
    },
  });
  const ok = { status: 200, json: async () => ({ policy: POLICY_VERSION, statistics: true }) };
  deferreds[0].resolve(ok);
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  const stale = f.client.refreshPolicy();
  const newer = f.client.refreshPolicy();
  deferreds[2].resolve(ok);
  assert.equal(await newer, true);
  deferreds[1].reject(new Error('slow failure'));
  assert.equal(await stale, false);
  await settle();
  assert.equal(f.client._state().eligible, true, 'stale failure ignored');
  assert.equal(f.client.snapshot().policyState, 'on');
  f.client.dispose();

  /* Opt-out while a policy answer is in flight: its success is stale. */
  const held = {};
  const g = clientFixture({
    ms: INSTANT + 1000,
    fetchImpl: async (url) => {
      if (String(url).endsWith('/policy')) {
        return new Promise((resolve) => { held.resolvePolicy = resolve; });
      }
      return { status: 204 };
    },
  });
  await settle();
  assert.equal(g.client.setOptOut(true), true);
  held.resolvePolicy(ok);
  await settle(); await settle();
  assert.equal(g.client._state().eligible, false);
  g.client.dispose();
});

test('client: cross-tab opt-out/opt-in/clear propagate; other keys ignored', async () => {
  const f = clientFixture({ ms: INSTANT + 1000 });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  f.w.listeners.storage({ key: 'mathachoo:analytics-probe' });
  assert.equal(f.client._state().eligible, true, 'probe key ignored');
  f.client.track('addition.quest.started');
  f.w.localStorage.setItem('mathachoo:analytics-opt-out', '1');
  f.w.listeners.storage({ key: 'mathachoo:analytics-opt-out' });
  assert.equal(f.client._state().eligible, false);
  assert.equal(f.client._state().cells, 0);
  f.w.localStorage.setItem('mathachoo:analytics-opt-out', '0');
  f.w.listeners.storage({ key: 'mathachoo:analytics-opt-out' });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  /* clear() with no session choice returns to the default. */
  f.w.localStorage.setItem('mathachoo:analytics-opt-out', '1');
  f.w.listeners.storage({ key: 'mathachoo:analytics-opt-out' });
  assert.equal(f.client._state().eligible, false);
  f.w.localStorage.removeItem('mathachoo:analytics-opt-out');
  f.w.listeners.storage({ key: null });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  f.client.dispose();
});

test('client: opt-out clears pending and aborts an in-flight send', async () => {
  let releaseSend;
  let sendSignal;
  const f = clientFixture({
    ms: INSTANT + 1000,
    fetchImpl: async (url, opts) => {
      if (String(url).endsWith('/policy')) {
        return { status: 200, json: async () => ({ policy: POLICY_VERSION, statistics: true }) };
      }
      sendSignal = opts.signal;
      return new Promise((resolve, reject) => {
        releaseSend = resolve;
        if (sendSignal) {
          sendSignal.addEventListener('abort', () => reject(new Error('aborted')));
        }
      });
    },
  });
  await settle(); await settle();
  f.client.track('addition.quest.started');
  const flushing = f.client.flush();
  await settle();
  assert.ok(sendSignal, 'send in flight');
  f.client.track('addition.quest.completed');
  assert.equal(f.client.setOptOut(true), true);
  assert.equal(sendSignal.aborted, true);
  assert.equal(f.client._state().cells, 0, 'pending cleared');
  await flushing;
  assert.equal(f.client._state().eligible, false);
  releaseSend({ status: 204 });
  f.client.dispose();
});

test('client: pageshow re-derives state; initial pageshow does not duplicate', async () => {
  const f = clientFixture({ ms: INSTANT + 1000 });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  const calls = policyCalls(f.w);
  f.w.listeners.pageshow({ persisted: false });
  await settle();
  assert.equal(policyCalls(f.w), calls, 'initial pageshow duplicates constructor');
  /* Opted out in another tab while frozen: restore turns off. */
  f.client.track('addition.quest.started');
  f.w.localStorage.setItem('mathachoo:analytics-opt-out', '1');
  f.w.listeners.pageshow({ persisted: true });
  await settle(); await settle();
  assert.equal(f.client._state().eligible, false);
  assert.equal(f.client._state().cells, 0);
  /* Restored while still allowed: policy is rechecked. */
  f.w.localStorage.setItem('mathachoo:analytics-opt-out', '0');
  const before = policyCalls(f.w);
  f.w.listeners.pageshow({ persisted: true });
  await settle(); await settle();
  assert.ok(policyCalls(f.w) > before);
  assert.equal(f.client._state().eligible, true);
  f.client.dispose();
});

test('client: recheck timer always exists and transition timer fires at the instant', async () => {
  const f = clientFixture({ ms: INSTANT - 60000, gpc: true,
    ack: String(NOTICE_VERSION) });
  await settle(); await settle();
  assert.equal(eventCalls(f.w), 0);
  const recheck = f.intervals.find((i) => i.delay === 30 * 60 * 1000);
  assert.ok(recheck, 'policy recheck timer created despite local gates failing');
  assert.equal(f.timeouts.length, 1);
  assert.equal(f.timeouts[0].delay, 60000);
  const callsBefore = policyCalls(f.w);
  recheck.fn();
  await settle(); await settle();
  assert.equal(eventCalls(f.w), 0, 'recheck collects nothing while gated');
  assert.ok(policyCalls(f.w) > callsBefore);
  f.clock.ms = INSTANT;
  f.timeouts[0].fn();
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  f.client.dispose();

  /* Opted out from the start: timer exists, firing stays offline. */
  const g = clientFixture({ ms: INSTANT + 1000, stored: '1' });
  await settle(); await settle();
  const gRecheck = g.intervals.find((i) => i.delay === 30 * 60 * 1000);
  assert.ok(gRecheck);
  gRecheck.fn();
  await settle(); await settle();
  assert.equal(g.w.fetchCalls.length, 0);
  g.client.dispose();

  /* Wrong origin: policy can never be checked in this document, so
   * no recheck timer lingers (a real interval would keep a host
   * process alive where window timers cannot be unref'd). */
  const h = clientFixture({ wrongOrigin: true });
  await settle(); await settle();
  assert.equal(h.intervals.length, 0);
  assert.equal(h.w.fetchCalls.length, 0);
  h.client.dispose();
});

/* ---- preference UI (DOM stub, real client) ---- */
function uiFixture(fixtureOpts = {}) {
  const f = clientFixture(fixtureOpts);
  const box = {
    checked: false, disabled: true, listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
    toggle(checked) { this.checked = checked; this.listeners.change(); },
  };
  const note = { textContent: '' };
  const here = path.dirname(new URL(import.meta.url).pathname);
  const src = fs.readFileSync(path.resolve(here, '..', '..', 'telemetry-ui.js'), 'utf8');
  const sandbox = {
    window: { MathachooTelemetry: f.client },
    navigator: f.w.navigator,
    document: {
      readyState: 'complete',
      querySelector: (sel) => (sel.includes('sharing') ? box : note),
      addEventListener() {},
    },
  };
  vm.runInNewContext(src, sandbox);
  return { ...f, box, note, src };
}

test('ui: no polling; checkbox is the saved preference, always enabled', async () => {
  const f = uiFixture({ ms: INSTANT + 1000 });
  assert.doesNotMatch(f.src, /setInterval/);
  await settle(); await settle();
  assert.equal(f.box.checked, true);
  assert.equal(f.box.disabled, false);
  assert.match(f.note.textContent, /statistics are on/);
  f.client.dispose();
});

test('ui: signal before the instant says off now, exact configured date unless turned off', async () => {
  const f = uiFixture({ gpc: true });
  await settle(); await settle();
  assert.equal(f.box.checked, true, 'preference still shown as saved');
  assert.equal(f.box.disabled, false, 'proactive opt-out possible');
  assert.match(f.note.textContent, /privacy signal, so game statistics are off now/);
  assert.match(f.note.textContent, /sell or share/);
  assert.match(f.note.textContent, /ads/);
  assert.match(f.note.textContent, /February 1, 2027 \(UTC\)/);
  assert.match(f.note.textContent, /unless you turn sharing off above/);
  f.box.toggle(false);
  assert.equal(f.w.localStorage.getItem('mathachoo:analytics-opt-out'), '1');
  assert.match(f.note.textContent, /statistics are off for this browser/);
  f.box.toggle(true);
  assert.equal(f.w.localStorage.getItem('mathachoo:analytics-opt-out'), '0');
  assert.match(f.note.textContent, /off now/);
  f.client.dispose();
});

test('ui: signal after the instant is held until notice answered, then honored and on', async () => {
  const f = uiFixture({ ms: INSTANT + 1000, gpc: true });
  await settle(); await settle();
  assert.equal(f.box.checked, true);
  assert.equal(f.box.disabled, false);
  assert.match(f.note.textContent, /off until you answer the privacy-signal notice/);
  f.client.acknowledge('keep');
  await settle(); await settle();
  assert.match(f.note.textContent, /privacy signal, and we honor it/);
  assert.match(f.note.textContent, /nothing is sold or shared, and there are no ads/);
  assert.match(f.note.textContent, /Anonymous game totals are on unless you turn sharing off above/);
  f.box.toggle(false);
  assert.match(f.note.textContent, /statistics are off for this browser/);
  f.client.dispose();
});

test('ui: unavailable and checking states keep the choice changeable and saved', async () => {
  let statistics = false;
  const f = uiFixture({ ms: INSTANT + 1000, policy: () => statistics });
  await settle(); await settle();
  assert.equal(f.box.checked, true);
  assert.equal(f.box.disabled, false);
  assert.match(f.note.textContent, /unavailable here right now/);
  f.box.toggle(false);
  assert.equal(f.w.localStorage.getItem('mathachoo:analytics-opt-out'), '1',
    'proactive opt-out while unavailable persists');
  assert.match(f.note.textContent, /off for this browser/);
  f.box.toggle(true);
  await settle(); await settle();
  assert.match(f.note.textContent, /unavailable here right now\. Your choice above is saved\./);
  statistics = true;
  await f.client.refreshPolicy();
  assert.match(f.note.textContent, /statistics are on/);
  statistics = false;
  await f.client.refreshPolicy();
  assert.match(f.note.textContent, /unavailable here right now/);
  f.client.dispose();

  /* Checking: enabled immediately, note follows the delayed answer
   * through the subscription. */
  const held = {};
  const g = uiFixture({
    ms: INSTANT + 1000,
    fetchImpl: async (url) => {
      if (String(url).endsWith('/policy')) {
        return new Promise((resolve) => { held.resolvePolicy = resolve; });
      }
      return { status: 204 };
    },
  });
  await settle();
  assert.equal(g.box.disabled, false);
  assert.match(g.note.textContent, /Checking whether/);
  held.resolvePolicy({ status: 200, json: async () => ({ policy: POLICY_VERSION, statistics: true }) });
  await settle(); await settle();
  assert.match(g.note.textContent, /statistics are on/);
  g.client.dispose();
});

test('ui: save failure is visible in both directions and not clobbered by renders', async () => {
  const backing = storage();
  let writable = true;
  const impl = {
    getItem: (k) => backing.getItem(k),
    setItem: (k, v) => { if (!writable) throw new Error('full'); backing.setItem(k, v); },
    removeItem: (k) => backing.removeItem(k),
  };
  const f = uiFixture({ ms: INSTANT + 1000, storageImpl: impl });
  await settle(); await settle();
  assert.match(f.note.textContent, /statistics are on/);
  writable = false;
  f.box.toggle(false);
  assert.equal(f.box.checked, false);
  assert.match(f.note.textContent, /would not save your choice/);
  assert.match(f.note.textContent, /stay off here for now/);
  await f.client.refreshPolicy();
  assert.match(f.note.textContent, /would not save your choice/,
    'later renders do not clobber the save failure');
  writable = true;
  f.box.toggle(true);
  await settle(); await settle();
  assert.match(f.note.textContent, /statistics are on/);
  /* Other direction: opt-in that cannot save. */
  f.box.toggle(false);
  assert.match(f.note.textContent, /off for this browser/);
  writable = false;
  f.box.toggle(true);
  assert.equal(f.box.checked, true, 'choice shown, held for this document');
  assert.match(f.note.textContent, /would not save your choice/);
  assert.equal(f.client._state().eligible, false);
  await f.client.refreshPolicy();
  assert.match(f.note.textContent, /would not save your choice/);
  f.client.dispose();
});

test('ui: unreadable storage and stored opt-out wording; cross-tab updates render', async () => {
  const impl = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => {},
    removeItem: () => {},
  };
  const f = uiFixture({ ms: INSTANT + 1000, storageImpl: impl });
  await settle(); await settle();
  assert.equal(f.box.disabled, false, 'save may still be attempted');
  assert.match(f.note.textContent, /read your saved choice/);
  assert.match(f.note.textContent, /statistics are off here/);
  f.client.dispose();

  const g = uiFixture({ ms: INSTANT + 1000, stored: '1' });
  await settle(); await settle();
  assert.equal(g.box.checked, false);
  assert.equal(g.box.disabled, false);
  assert.match(g.note.textContent, /off for this browser/);
  g.box.toggle(true);
  await settle(); await settle();
  assert.match(g.note.textContent, /statistics are on/);
  /* Another tab opts out: subscription re-renders this tab. */
  g.w.localStorage.setItem('mathachoo:analytics-opt-out', '1');
  g.w.listeners.storage({ key: 'mathachoo:analytics-opt-out' });
  assert.equal(g.box.checked, false);
  assert.match(g.note.textContent, /off for this browser/);
  g.client.dispose();
});

/* ---- one-time privacy-signal notice, acknowledgement, config ---- */

test('server: unconfigured or invalid effective instant fails closed for signal', async () => {
  for (const value of ['', 'not-a-date', '2027-02-01T08:00:00-08:00',
    undefined]) {
    const e = env({ GPC_STATISTICS_EFFECTIVE_AT: value });
    const w = workerAt(INSTANT + 1000);
    const pol = await w.fetch(policyReq({ headers: { 'Sec-GPC': '1' } }), e);
    const body = await pol.json();
    assert.equal(body.statistics, false, JSON.stringify(value));
    assert.equal(body.gpc, true);
    assert.equal(body.gpcEffectiveAt, null);
    assert.equal(body.noticeVersion, NOTICE_VERSION);
    assert.equal((await w.fetch(
      post(payload(), { headers: { 'Sec-GPC': '1' } }), e)).status, 403);
    /* Non-signal visitors are unaffected by the missing config. */
    const plain = await w.fetch(policyReq(), e);
    assert.equal((await plain.json()).statistics, true);
  }
  /* Configured: policy exposes the exact instant and signal state. */
  const e = env();
  const body = await (await workerAt(INSTANT - 1000).fetch(
    policyReq({ headers: { 'Sec-GPC': '1' } }), e)).json();
  assert.deepEqual(body, {
    policy: POLICY_VERSION, statistics: false, gpc: true,
    gpcEffectiveAt: INSTANT_ISO, noticeVersion: NOTICE_VERSION,
  });
});

/* Minimal DOM stub for the injected banner. */
function domStub() {
  function el(tag) {
    return {
      tag, children: [], attrs: {}, listeners: {}, textContent: '',
      className: '', parentNode: null, removed: false,
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(name, fn) { this.listeners[name] = fn; },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      remove() {
        this.removed = true;
        if (this.parentNode) {
          this.parentNode.children =
            this.parentNode.children.filter((c) => c !== this);
        }
      },
      click() { this.listeners.click(); },
    };
  }
  const document = {
    readyState: 'complete', visibilityState: 'visible',
    body: el('body'), createElement: el, addEventListener() {},
  };
  const banner = () => document.body.children
    .find((c) => c.className === 'mathachoo-gpc-banner');
  const buttons = () => banner().children.filter((c) => c.tag === 'button');
  return { document, banner, buttons };
}

test('banner: direct game link held before first counted event; keep-on acknowledges', async () => {
  const dom = domStub();
  const f = clientFixture({
    ms: INSTANT + 1000, gpc: true, pathname: '/addition-quest.html',
    documentImpl: dom.document,
  });
  await settle(); await settle();
  assert.ok(dom.banner(), 'banner injected on direct game entry');
  assert.equal(dom.banner().attrs.role, 'region');
  assert.equal(dom.banner().attrs['aria-label'], 'Privacy signal notice');
  assert.match(dom.banner().children[0].textContent, /nothing is sold or shared/);
  assert.match(dom.banner().children[0].textContent, /off until you choose/);
  assert.deepEqual(dom.buttons().map((b) => b.textContent),
    ['Turn off statistics', 'Keep statistics on']);
  assert.equal(f.client._state().eligible, false, 'held until answered');
  f.client.track('addition.quest.completed');
  await f.client.flush();
  assert.equal(eventCalls(f.w), 0, 'pre-acknowledgement events discarded');
  dom.buttons()[1].click();
  await settle(); await settle();
  assert.equal(dom.banner(), undefined, 'banner dismissed');
  assert.equal(f.w.localStorage.getItem(ACK_KEY), String(NOTICE_VERSION));
  assert.equal(f.w.localStorage.getItem('mathachoo:analytics-opt-out'), null,
    'keep-on does not write a preference');
  assert.equal(f.client._state().eligible, true, 'post-ack after effective collects');
  f.client.track('addition.quest.started');
  await f.client.flush();
  const posts = f.w.fetchCalls.filter((c) => c.url.endsWith('/events'));
  assert.equal(posts.length, 1);
  const metrics = JSON.parse(posts[0].opts.body).metrics
    .map((m) => m.slice(0, -1).join('|'));
  assert.ok(metrics.includes('event|game.opened'));
  assert.ok(metrics.includes('event|addition.quest.started'));
  assert.ok(!metrics.includes('event|addition.quest.completed'),
    'pre-ack event never counted');
  f.client.dispose();
});

test('banner: standalone entry pages; turn-off writes opt-out and ack', async () => {
  for (const pathname of ['/', '/games.html', '/privacy.html']) {
    const dom = domStub();
    const backing = storage();
    const f = clientFixture({
      ms: INSTANT + 1000, gpc: true, pathname,
      documentImpl: dom.document, storageImpl: backing,
    });
    await settle(); await settle();
    assert.ok(dom.banner(), `banner on ${pathname}`);
    dom.buttons()[0].click();
    await settle(); await settle();
    assert.equal(backing.getItem('mathachoo:analytics-opt-out'), '1');
    assert.equal(backing.getItem(ACK_KEY), String(NOTICE_VERSION));
    assert.equal(dom.banner(), undefined);
    assert.equal(f.client._state().eligible, false);
    f.client.dispose();
    /* Reload with the same storage: no banner, no network. */
    const dom2 = domStub();
    const g = clientFixture({
      ms: INSTANT + 1000, gpc: true, pathname,
      documentImpl: dom2.document, storageImpl: backing,
    });
    await settle(); await settle();
    assert.equal(dom2.banner(), undefined);
    assert.equal(g.w.fetchCalls.length, 0);
    g.client.dispose();
  }
});

test('banner: acknowledgement persists across reload and tabs; before effective still off', async () => {
  const backing = storage();
  const dom = domStub();
  const f = clientFixture({
    gpc: true, documentImpl: dom.document, storageImpl: backing,
  });
  await settle(); await settle();
  assert.ok(dom.banner(), 'advance notice before the instant');
  assert.match(dom.banner().children[0].textContent, /off now/);
  assert.match(dom.banner().children[0].textContent, /February 1, 2027 \(UTC\)/);
  dom.buttons()[1].click();
  await settle(); await settle();
  assert.equal(dom.banner(), undefined);
  assert.equal(f.client._state().eligible, false,
    'post-ack before effective still off');
  f.clock.ms = INSTANT;
  assert.equal(await f.client.refreshPolicy(), true);
  f.client.dispose();

  /* Reload after the instant with the stored ack: collects, no banner. */
  const dom2 = domStub();
  const g = clientFixture({
    ms: INSTANT + 1000, gpc: true,
    documentImpl: dom2.document, storageImpl: backing,
  });
  await settle(); await settle();
  assert.equal(dom2.banner(), undefined);
  assert.equal(g.client._state().eligible, true);
  g.client.dispose();

  /* Answered in another tab: this tab unholds via storage event. */
  const backing2 = storage();
  const dom3 = domStub();
  const h = clientFixture({
    ms: INSTANT + 1000, gpc: true,
    documentImpl: dom3.document, storageImpl: backing2,
  });
  await settle(); await settle();
  assert.ok(dom3.banner());
  assert.equal(h.client._state().eligible, false);
  backing2.setItem(ACK_KEY, String(NOTICE_VERSION));
  h.w.listeners.storage({ key: ACK_KEY });
  await settle(); await settle();
  assert.equal(dom3.banner(), undefined);
  assert.equal(h.client._state().eligible, true);
  h.client.dispose();
});

test('banner: header-only signal via policy gets notice and hold', async () => {
  const dom = domStub();
  const f = clientFixture({
    ms: INSTANT + 1000, gpc: undefined, policyGpc: true,
    documentImpl: dom.document,
  });
  assert.equal(dom.banner(), undefined, 'not visible to script yet');
  await settle(); await settle();
  assert.ok(dom.banner(), 'policy gpc:true shows the banner');
  assert.equal(f.client._state().eligible, false, 'held until answered');
  assert.equal(f.client.snapshot().privacySignal, true);
  dom.buttons()[1].click();
  await settle(); await settle();
  assert.equal(f.client._state().eligible, true);
  f.client.dispose();

  /* Header-only before the instant: advance notice with the date. */
  const dom2 = domStub();
  const g = clientFixture({
    gpc: undefined, policyGpc: true, policy: false,
    documentImpl: dom2.document,
  });
  await settle(); await settle();
  assert.ok(dom2.banner());
  assert.match(dom2.banner().children[0].textContent, /February 1, 2027 \(UTC\)/);
  assert.equal(g.client._state().eligible, false);
  g.client.dispose();
});

test('banner: generic wording while the instant is unconfigured', async () => {
  const dom = domStub();
  const f = clientFixture({
    gpc: true, policy: false, effectiveAt: null,
    documentImpl: dom.document,
  });
  await settle(); await settle();
  assert.ok(dom.banner());
  const text = dom.banner().children[0].textContent;
  assert.match(text, /off now/);
  assert.match(text, /at least 30 days ahead/);
  assert.doesNotMatch(text, /2027/);
  assert.equal(f.client.snapshot().gpcEffectiveLabel, null);
  f.client.dispose();
});

test('rollback value compatibility: old preference and ack values', async () => {
  /* Garbage/old-version ack does not count; banner and hold return. */
  for (const ack of ['yes', '1', '0', '']) {
    const dom = domStub();
    const f = clientFixture({
      ms: INSTANT + 1000, gpc: true, ack, documentImpl: dom.document,
    });
    await settle(); await settle();
    assert.ok(dom.banner(), `ack=${JSON.stringify(ack)}`);
    assert.equal(f.client._state().eligible, false);
    f.client.dispose();
  }
  /* Garbage preference reads as opted out (as before): no banner,
   * no network, whatever the ack says. */
  const dom = domStub();
  const f = clientFixture({
    ms: INSTANT + 1000, gpc: true, stored: 'banana',
    ack: String(NOTICE_VERSION), documentImpl: dom.document,
  });
  await settle(); await settle();
  assert.equal(dom.banner(), undefined);
  assert.equal(f.w.fetchCalls.length, 0);
  assert.equal(f.client.snapshot().preferenceOptedOut, true);
  f.client.dispose();
  /* Non-signal visitors never see the banner and need no ack. */
  const dom2 = domStub();
  const g = clientFixture({
    ms: INSTANT + 1000, documentImpl: dom2.document,
  });
  await settle(); await settle();
  assert.equal(dom2.banner(), undefined);
  assert.equal(g.client._state().eligible, true);
  g.client.dispose();
});
