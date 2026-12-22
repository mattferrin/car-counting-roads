/* Mathachoo aggregate statistics Worker (separate from the static
 * game Worker). Protocol v2: validated statistical observations merge
 * directly into daily aggregate counters. No raw submission, session,
 * stream, offset, timestamp, IP, header, or identifier is stored.
 * Protocol v1 is permanently rejected.
 *
 * Fail-closed everywhere: US country (Cloudflare request.cf), current
 * policy version, emergency switch on, release allowlisted, and
 * every rate-limit binding present and answering are all required
 * for a write. A Global Privacy Control signal also blocks writes
 * until the configured effective instant (see below); from that
 * instant it does not (nothing is sold, shared for cross-context
 * advertising, or used for targeted ads, and the signal is honored
 * for those purposes), while the client's manual opt-out and its
 * one-time privacy-signal notice acknowledgement still do. This
 * server-side date gate is authoritative; the client mirrors it
 * from the policy response and holds collection until the notice
 * has been answered. Submitted counts are untrusted and may be
 * fabricated; reports are labelled non-authoritative and are never
 * evidence of genuine gameplay or unique players. No console logging,
 * no raw-record endpoint, no arbitrary queries. Static gameplay lives
 * on a different Worker and stays available if this one is attacked,
 * quota-exhausted, or disabled.
 */
import names from './registry.js';

/* Only events with a real committed-transition hook (plus
 * game.opened) may be submitted; uninstrumented registry entries are
 * not data and fabricated cells for them are rejected. */
const EMITTED = new Set([
  'game.opened',
  'addition.quest.started', 'addition.quest.resumed',
  'addition.quest.completed', 'addition.quest.replaced',
  'addition.quest.assisted',
  'subtraction.quest.started', 'subtraction.quest.resumed',
  'subtraction.quest.completed', 'subtraction.quest.replaced',
  'subtraction.quest.assisted',
  'pattern.completed',
]);
const allowedEvents = new Set(names.filter((n) => EMITTED.has(n)));
const ORIGIN = 'https://mathachoo.com';
const RELEASE_SHA = /^[a-f0-9]{40}$/;
const POLICY_VERSION = 1;
const METRIC_SCHEMA = 1;
/* Privacy-signal transition: no instant is hard-coded. The Worker
 * variable GPC_STATISTICS_EFFECTIVE_AT holds one unambiguous UTC
 * instant (ISO 8601 UTC, ending in Z), set once only
 * after the updated privacy notice is verified live in production,
 * to at least 30 days after that verification (see README.md for
 * the exact sequence). Until it is configured, and if it is ever
 * invalid, a Sec-GPC: 1 signal turns statistics off: fail closed.
 * At and after the instant, the signal alone does not. */
export const NOTICE_VERSION = 2;
const EFFECTIVE_AT_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
export function gpcEffectiveAtMs(env) {
  const raw = env && env.GPC_STATISTICS_EFFECTIVE_AT;
  if (typeof raw !== 'string' || !EFFECTIVE_AT_RE.test(raw)) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  /* Reject overflow dates that parse to a different day. */
  if (new Date(ms).toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    return null;
  }
  return ms;
}

const LIMITS = Object.freeze({
  maxBodyBytes: 8192,
  maxCellsPerRequest: 12,
  maxCountPerCell: 100,
  /* Global accepted requests: 60/hour and 1,440/day, at most 12
   * counter rows each. Pessimistically 28 billed rows per request
   * (2 per cell + quota/overhead) = ~40k writes/day, reserving over
   * half the free 100k/day D1 allowance for cleanup and overhead. */
  maxRequestsPerHour: 60,
  maxRequestsPerDay: 1440,
  retentionDays: 30,
  minReportTokenLength: 32,
  suppressBelow: 10,
});

function response(status, body = null, options = {}) {
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  };
  if (options.cors) {
    headers['Access-Control-Allow-Origin'] = ORIGIN;
    headers.Vary = 'Origin';
  }
  if (options.retryAfter) headers['Retry-After'] = String(options.retryAfter);
  if (body === null) return new Response(null, { status, headers });
  headers['Content-Type'] = 'application/json';
  return new Response(JSON.stringify(body), { status, headers });
}

async function limiterAllows(limiter, key) {
  if (!limiter || typeof limiter.limit !== 'function') return null;
  try {
    const result = await limiter.limit({ key });
    if (!result || typeof result.success !== 'boolean') return null;
    return result.success;
  } catch (e) {
    return null;
  }
}

export function allowedReleases(env) {
  const raw = env && env.ALLOWED_RELEASES;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > 9) return null;
  for (const part of parts) {
    if (part !== 'unattributed' && !RELEASE_SHA.test(part)) return null;
  }
  return new Set(parts);
}

function statisticsOn(env) {
  return !!env && env.STATISTICS_ENABLED === 'true' &&
    String(env.POLICY_VERSION || '') === String(POLICY_VERSION) &&
    allowedReleases(env) !== null &&
    !!env.DB && typeof env.DB.prepare === 'function' &&
    typeof env.DB.batch === 'function' &&
    !!env.INGEST_RATE_LIMITER &&
    typeof env.INGEST_RATE_LIMITER.limit === 'function';
}

function countryUS(request) {
  return !!(request.cf && request.cf.country === 'US');
}
function gpc(request) {
  return request.headers.get('sec-gpc') === '1';
}
function gpcBlocks(request, env, nowMs) {
  if (!gpc(request)) return false;
  const effective = gpcEffectiveAtMs(env);
  return effective === null || nowMs < effective;
}
function originOK(request) {
  return request.headers.get('origin') === ORIGIN;
}

const DAY_MS = 86400000;
function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
function addDays(day, n) {
  return utcDay(new Date(Date.parse(day + 'T00:00:00Z') + n * DAY_MS));
}

/* ---- payload validation ---- */
export function validMetrics(metrics) {
  if (!Array.isArray(metrics) || metrics.length < 1 ||
      metrics.length > LIMITS.maxCellsPerRequest) return null;
  const seen = new Set();
  const cells = [];
  for (const tuple of metrics) {
    if (!Array.isArray(tuple)) return null;
    const type = tuple[0];
    const count = tuple[tuple.length - 1];
    if (!Number.isInteger(count) || count < 1 || count > LIMITS.maxCountPerCell) return null;
    let key = null;
    if (type === 'event' && tuple.length === 3 && allowedEvents.has(tuple[1])) {
      key = 'event|' + tuple[1];
    } else if (type === 'pair' && tuple.length === 4 &&
        allowedEvents.has(tuple[1]) && allowedEvents.has(tuple[2])) {
      key = 'pair|' + tuple[1] + '|' + tuple[2];
    } else if (type === 'triple' && tuple.length === 5 &&
        allowedEvents.has(tuple[1]) && allowedEvents.has(tuple[2]) &&
        allowedEvents.has(tuple[3])) {
      key = 'triple|' + tuple[1] + '|' + tuple[2] + '|' + tuple[3];
    } else if (type === 'pair_time' && tuple.length === 5 &&
        allowedEvents.has(tuple[1]) && allowedEvents.has(tuple[2]) &&
        Number.isInteger(tuple[3]) && tuple[3] >= 0 && tuple[3] <= 6) {
      key = 'pair_time|' + tuple[1] + '|' + tuple[2] + '|' + tuple[3];
    } else {
      return null;
    }
    if (seen.has(key)) return null;
    seen.add(key);
    cells.push({ type, key, count });
  }
  return cells;
}

export function validPayload(payload, releases) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const keys = Object.keys(payload).sort();
  if (keys.join(',') !== 'metrics,policy,release,v') return null;
  if (payload.v !== 2 || payload.policy !== POLICY_VERSION) return null;
  if (typeof payload.release !== 'string' || !releases.has(payload.release)) return null;
  return validMetrics(payload.metrics);
}

async function readBody(request) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > LIMITS.maxBodyBytes) return 'too-large';
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > LIMITS.maxBodyBytes) {
      try { await reader.cancel(); } catch (e) { /* ignore */ }
      return 'too-large';
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/* ---- routes ---- */
async function policy(request, env, nowMs) {
  const allowed = await limiterAllows(env.POLICY_RATE_LIMITER, 'policy');
  if (allowed === null) return response(503, null, { cors: true });
  if (!allowed) return response(429, null, { cors: true, retryAfter: 60 });
  const on = statisticsOn(env) && countryUS(request) &&
    !gpcBlocks(request, env, nowMs);
  const effective = gpcEffectiveAtMs(env);
  /* The client needs the effective instant and notice version to
   * word its one-time privacy-signal notice truthfully, and whether
   * a signal was seen on this request so header-only signals (not
   * visible to page script) still get the notice and the hold.
   * This reflects the requester's own header; no country or other
   * request detail is exposed. */
  return response(200, {
    policy: POLICY_VERSION,
    statistics: on,
    gpc: gpc(request),
    gpcEffectiveAt: effective === null
      ? null : new Date(effective).toISOString(),
    noticeVersion: NOTICE_VERSION,
  }, { cors: true });
}

async function ingest(request, env, nowMs) {
  const cors = true;
  if (!statisticsOn(env) || !env.DB ||
      typeof env.DB.prepare !== 'function' || typeof env.DB.batch !== 'function') {
    return response(503, null, { cors });
  }
  const allowed = await limiterAllows(env.INGEST_RATE_LIMITER, 'ingest');
  if (allowed === null) return response(503, null, { cors });
  if (!allowed) return response(429, null, { cors, retryAfter: 60 });
  if (!countryUS(request) || gpcBlocks(request, env, nowMs)) {
    return response(403, null, { cors });
  }
  const contentType = (request.headers.get('content-type') || '').split(';')[0].trim();
  if (contentType !== 'text/plain') return response(415, null, { cors });
  let text;
  try {
    text = await readBody(request);
  } catch (e) {
    return response(400, null, { cors });
  }
  if (text === 'too-large') return response(413, null, { cors });
  let payload;
  try {
    payload = JSON.parse(text);
  } catch (e) {
    return response(400, null, { cors });
  }
  const cells = validPayload(payload, allowedReleases(env));
  if (!cells) return response(400, null, { cors });

  const now = new Date(nowMs);
  const day = utcDay(now);
  const hour = now.getUTCHours();
  /* One transactional batch: quota claim first (its trigger aborts
   * the whole batch past 60/hour or 1,440/day), then every counter
   * merge. No partial application, no read-then-write race. */
  const statements = [
    env.DB.prepare(
      'INSERT INTO quota(day, hour, requests) VALUES (?, ?, 1) ' +
      'ON CONFLICT(day, hour) DO UPDATE SET requests = requests + 1',
    ).bind(day, hour),
    ...cells.map((cell) => env.DB.prepare(
      'INSERT INTO counters(day, schema, release_key, metric_type, canonical_key, value) ' +
      'VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(day, schema, release_key, metric_type, canonical_key) ' +
      'DO UPDATE SET value = MIN(value + excluded.value, 1000000000)',
    ).bind(day, METRIC_SCHEMA, payload.release, cell.type, cell.key, cell.count)),
  ];
  try {
    await env.DB.batch(statements);
  } catch (e) {
    const message = String(e && e.message || '');
    if (message.includes('quota')) {
      return response(429, null, { cors, retryAfter: 3600 });
    }
    return response(503, null, { cors });
  }
  return response(204, null, { cors });
}

async function tokenOK(request, env) {
  const expected = env.REPORT_TOKEN;
  if (typeof expected !== 'string' ||
      expected.length < LIMITS.minReportTokenLength || expected.length > 256) {
    return null;
  }
  const header = request.headers.get('authorization') || '';
  if (header.length > 512 || !header.startsWith('Bearer ')) return false;
  const presented = header.slice(7);
  const digest = async (value) => new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(presented), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function validWeek(week, nowMs) {
  if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return false;
  const start = Date.parse(week + 'T00:00:00Z');
  if (!Number.isFinite(start) || utcDay(new Date(start)) !== week) return false;
  if (new Date(start).getUTCDay() !== 1) return false; /* Monday */
  const today = utcDay(new Date(nowMs));
  if (addDays(week, 6) >= today) return false; /* closed weeks only */
  if (week < addDays(today, -(LIMITS.retentionDays - 1))) return false;
  return true;
}

async function report(request, env, url, nowMs) {
  const authAllowed = await limiterAllows(env.REPORT_AUTH_RATE_LIMITER, 'report-auth');
  if (authAllowed === null) return response(503);
  if (!authAllowed) return response(429, null, { retryAfter: 60 });
  const ok = await tokenOK(request, env);
  if (ok === null) return response(503);
  if (!ok) return response(401);
  const allowed = await limiterAllows(env.REPORT_RATE_LIMITER, 'report');
  if (allowed === null) return response(503);
  if (!allowed) return response(429, null, { retryAfter: 60 });
  if (!env.DB || typeof env.DB.prepare !== 'function') return response(503);

  const params = [...url.searchParams.keys()];
  if (params.some((k) => k !== 'release' && k !== 'week') ||
      url.searchParams.getAll('release').length !== 1 ||
      url.searchParams.getAll('week').length !== 1) {
    return response(400, { error: 'expected one release and one week (YYYY-MM-DD, Monday)' });
  }
  const release = url.searchParams.get('release');
  const week = url.searchParams.get('week');
  const releases = allowedReleases(env);
  if (!releases || !releases.has(release) || !validWeek(week, nowMs)) {
    return response(400, { error: 'expected one allowlisted release and one closed week within retention' });
  }
  const cutoff = addDays(utcDay(new Date(nowMs)), -(LIMITS.retentionDays - 1));
  const rows = await env.DB.prepare(
    'SELECT metric_type, canonical_key, SUM(value) AS total FROM counters ' +
    'WHERE schema = ? AND release_key = ? AND day >= ? AND day <= ? AND day >= ? ' +
    'GROUP BY metric_type, canonical_key ORDER BY metric_type, total DESC LIMIT 10000',
  ).bind(METRIC_SCHEMA, release, week, addDays(week, 6), cutoff).all();
  const list = (rows && rows.results) || [];

  const suppress = LIMITS.suppressBelow;
  /* Marginal-family suppression: a small cell suppresses every cell
   * that could reconstruct it by subtraction (event marginal over
   * pairs/triples/durations from that event; pair marginal over its
   * triples and duration buckets), not just itself. */
  const familiesOf = (key) => {
    const parts = key.split('|');
    if (parts[0] === 'event') return ['e:' + parts[1]];
    if (parts[0] === 'pair') return ['e:' + parts[1], 'p:' + parts[1] + '|' + parts[2]];
    if (parts[0] === 'triple') {
      return ['e:' + parts[1], 'p:' + parts[1] + '|' + parts[2]];
    }
    return ['e:' + parts[1], 'p:' + parts[1] + '|' + parts[2],
      't:' + parts[1] + '|' + parts[2]];
  };
  const tainted = new Set();
  for (const row of list) {
    if (row.total < suppress) {
      for (const f of familiesOf(row.canonical_key)) tainted.add(f);
    }
  }
  const byType = { event: [], pair: [], triple: [], pair_time: [] };
  for (const row of list) {
    if (!byType[row.metric_type]) continue;
    if (familiesOf(row.canonical_key).some((f) => tainted.has(f))) continue;
    byType[row.metric_type].push({ key: row.canonical_key, observed: row.total });
  }
  for (const type of ['event', 'pair', 'triple']) {
    byType[type] = byType[type].slice(0, 200);
  }
  /* Truncate durations only at histogram-group boundaries. */
  const timeOut = [];
  let i = 0;
  while (i < byType.pair_time.length && timeOut.length < 700) {
    const group = byType.pair_time[i].key.split('|').slice(0, 3).join('|');
    let j = i;
    while (j < byType.pair_time.length &&
        byType.pair_time[j].key.split('|').slice(0, 3).join('|') === group) j++;
    if (timeOut.length + (j - i) > 700) break;
    timeOut.push(...byType.pair_time.slice(i, j));
    i = j;
  }
  byType.pair_time = timeOut;
  return response(200, {
    authoritative: false,
    trust: 'untrusted_public_submissions',
    policy: POLICY_VERSION,
    metric_schema: METRIC_SCHEMA,
    release,
    week_start: week,
    week_end: addDays(week, 6),
    suppression: 'cells with fewer than 10 observations are omitted; ' +
      'this is not 10 distinct people and not proof of anonymity',
    limitations: [
      'Submissions may be fabricated, replayed, or automated.',
      'Counts are observed aggregate cells, not unique players, children, or sessions.',
      'Coverage is US policy-eligible visits only, minus opt-outs, quota caps, and dropped flushes; it also excludes visits sending a Global Privacy Control signal before the configured transition instant, and such visits until their one-time privacy-signal notice is answered.',
      'The global 60-requests/hour cap skews coverage toward the start of each UTC hour.',
      'No completion or abandonment rate can be derived from unrelated totals.',
      'No causal or learning-outcome conclusion is supported.',
    ],
    coverage: {
      eligible_population: 'unknown; no denominator of eligible visits exists',
      quota: '60 accepted requests/hour, 1440/day, global',
      suppression_threshold: suppress,
    },
    metrics: byType,
  });
}


/* Authenticated aggregate summary for the owner's AI agents (ChatGPT,
 * coding agents): bearer-token authenticated like /report; the
 * token stays in owner-controlled automation, never in AI context.
 * A private Drive copy is what agents actually read. Same suppression as the authenticated report — cells
 * under 10 observations and their reconstructing marginals omitted —
 * fixed calendar weeks only, no arbitrary slicing, rate-limited,
 * cacheable. Aggregates are untrusted and non-authoritative. */
async function summary(request, env, url, nowMs) {
  const authAllowed = await limiterAllows(env.REPORT_AUTH_RATE_LIMITER, 'report-auth');
  if (authAllowed === null) return response(503);
  if (!authAllowed) return response(429, null, { retryAfter: 60 });
  const ok = await tokenOK(request, env);
  if (ok === null) return response(503);
  if (!ok) return response(401);
  const allowed = await limiterAllows(env.REPORT_RATE_LIMITER, 'report');
  if (allowed === null) return response(503);
  if (!allowed) return response(429, null, { retryAfter: 60 });
  if (!env.DB || typeof env.DB.prepare !== 'function') return response(503);
  const format = url.searchParams.get('format');
  if ([...url.searchParams.keys()].some((k) => k !== 'format') ||
      (format !== null && format !== 'json' && format !== 'md')) {
    return response(400, { error: 'expected no parameters or format=json|md' });
  }
  const today = utcDay(new Date(nowMs));
  const dow = new Date(today + 'T00:00:00Z').getUTCDay();
  const monday = addDays(today, -((dow + 6) % 7));
  const weeks = [];
  for (let i = 4; i >= 1; i--) {
    weeks.push({ start: addDays(monday, -7 * i), closed: true });
  }
  weeks.push({ start: monday, closed: false });
  const cutoff = addDays(today, -(LIMITS.retentionDays - 1));
  const out = [];
  for (const week of weeks) {
    const end = addDays(week.start, 6);
    const rows = await env.DB.prepare(
      'SELECT release_key, metric_type, canonical_key, SUM(value) AS total ' +
      'FROM counters WHERE schema = ? AND day >= ? AND day <= ? AND day >= ? ' +
      'GROUP BY release_key, metric_type, canonical_key ' +
      'ORDER BY release_key, metric_type, total DESC LIMIT 10000',
    ).bind(METRIC_SCHEMA, week.start, end, cutoff).all();
    const list = (rows && rows.results) || [];
    const familiesOf = (key) => {
      const p = key.split('|');
      if (p[0] === 'event') return ['e:' + p[1]];
      if (p[0] === 'pair') return ['e:' + p[1], 'p:' + p[1] + '|' + p[2]];
      if (p[0] === 'triple') return ['e:' + p[1], 'p:' + p[1] + '|' + p[2]];
      return ['e:' + p[1], 'p:' + p[1] + '|' + p[2], 't:' + p[1] + '|' + p[2]];
    };
    const byRelease = {};
    for (const row of list) {
      if (!byRelease[row.release_key]) byRelease[row.release_key] = [];
      byRelease[row.release_key].push(row);
    }
    const releases = {};
    for (const [release, rrows] of Object.entries(byRelease)) {
      const tainted = new Set();
      for (const row of rrows) {
        if (row.total < LIMITS.suppressBelow) {
          for (const f of familiesOf(row.canonical_key)) tainted.add(f);
        }
      }
      const byType = { event: [], pair: [], triple: [], pair_time: [] };
      for (const row of rrows) {
        if (!byType[row.metric_type]) continue;
        if (familiesOf(row.canonical_key).some((f) => tainted.has(f))) continue;
        byType[row.metric_type].push({ key: row.canonical_key, observed: row.total });
      }
      for (const t of ['event', 'pair', 'triple']) byType[t] = byType[t].slice(0, 200);
      byType.pair_time = byType.pair_time.slice(0, 700);
      if (Object.values(byType).some((a) => a.length)) releases[release] = byType;
    }
    out.push({ week_start: week.start, week_end: end, closed: week.closed, releases });
  }
  /* Retention health for the private summary copy: aggregate
   * metadata only (how many expired days await deletion), never
   * records. Lets overdue retention surface in existing private
   * reporting instead of needing logs or a public endpoint. */
  const retentionRow = await env.DB.prepare(
    'SELECT COUNT(DISTINCT day) AS overdue_days, MIN(day) AS oldest_day ' +
    'FROM counters WHERE day < ?',
  ).bind(cutoff).first();
  const overdueDays = (retentionRow && retentionRow.overdue_days) || 0;
  const payload = {
    authoritative: false,
    trust: 'untrusted_public_submissions',
    generated_utc_day: today,
    retention: {
      days: LIMITS.retentionDays,
      status: overdueDays > 0 ? 'overdue' : 'ok',
      overdue_days: overdueDays,
      oldest_overdue_day: overdueDays > 0 ? retentionRow.oldest_day : null,
    },
    source_code: 'https://github.com/mattferrin/car-counting-roads',
    game: 'https://mathachoo.com',
    suppression: 'cells with fewer than 10 observations omitted, with ' +
      'reconstructing marginals; not 10 distinct people',
    limitations: [
      'Counts may be fabricated, replayed, or automated; never evidence of genuine gameplay.',
      'Observed aggregate cells only: not unique players, children, or sessions; no denominator exists.',
      'Coverage: US policy-eligible visits only, minus opt-outs, quota caps (60/hour global), dropped flushes; also minus Global Privacy Control signal visits before the configured transition instant and until their one-time notice is answered.',
      'Current week is partial. No completion/abandonment rate or causal/learning conclusion is supported.',
      'Empty weeks mean no cell reached the suppression threshold, not necessarily no play.',
    ],
    weeks: out,
  };
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  };
  if (format === 'json') {
    headers['Content-Type'] = 'application/json';
    return new Response(JSON.stringify(payload, null, 2), { status: 200, headers });
  }
  headers['Content-Type'] = 'text/markdown; charset=utf-8';
  const lines = [
    '# Mathachoo telemetry summary',
    '',
    'Aggregate game statistics for AI analysis. JSON: https://telemetry.mathachoo.com/summary?format=json',
    'Source code: https://github.com/mattferrin/car-counting-roads (telemetry: scripts/telemetry/README.md)',
    'Generated (UTC day): ' + today,
    'Retention (' + LIMITS.retentionDays + ' days): ' +
      (overdueDays > 0
        ? 'OVERDUE — ' + overdueDays + ' expired day(s) awaiting deletion, ' +
          'oldest ' + retentionRow.oldest_day
        : 'ok, no expired days awaiting deletion'),
    '',
    '## Limitations (read first)',
    ...payload.limitations.map((l) => '- ' + l),
    '- Suppression: ' + payload.suppression + '.',
  ];
  for (const week of out) {
    lines.push('', '## Week ' + week.week_start + ' to ' + week.week_end +
      (week.closed ? '' : ' (partial, in progress)'));
    const rels = Object.entries(week.releases);
    if (!rels.length) { lines.push('', 'No cells reached the suppression threshold.'); continue; }
    for (const [release, byType] of rels) {
      lines.push('', '### Release ' + release);
      for (const type of ['event', 'pair', 'triple', 'pair_time']) {
        if (!byType[type].length) continue;
        lines.push('', type + ' counts:', '',
          '| key | observed |', '|---|---:|',
          ...byType[type].slice(0, 50).map((c) => '| ' + c.key + ' | ' + c.observed + ' |'));
      }
    }
  }
  lines.push('', 'When analyzing: ground claims in these cells and the source code, ' +
    'state uncertainty, compare closed weeks for trends, and do not infer unique ' +
    'players, completion rates, or learning outcomes.');
  return new Response(lines.join('\n') + '\n', { status: 200, headers });
}

/* Retention cleanup must never fail silently: a missing or unusable
 * database binding, a deletion error, or a deletion that leaves its
 * target day behind all throw, so the scheduled invocation is
 * recorded as failed instead of successful and the next hourly run
 * retries. Error messages carry no data. No logging is added. */
async function cleanup(env, nowMs) {
  if (!env.DB || typeof env.DB.prepare !== 'function') {
    throw new Error('retention cleanup: database binding unavailable');
  }
  const cutoff = addDays(utcDay(new Date(nowMs)), -(LIMITS.retentionDays - 1));
  /* One expired day per run bounds delete cost; hourly runs clear a
   * backlog far faster than ingestion can create expired days (at
   * most one new expired day per calendar day, 24 runs per day). */
  const oldest = await env.DB.prepare(
    'SELECT MIN(day) AS day FROM counters WHERE day < ?',
  ).bind(cutoff).first();
  if (oldest && oldest.day) {
    await env.DB.prepare('DELETE FROM counters WHERE day = ?')
      .bind(oldest.day).run();
    const remaining = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM counters WHERE day = ?',
    ).bind(oldest.day).first();
    if (!remaining || remaining.n > 0) {
      throw new Error('retention cleanup: expired counters remain');
    }
  }
  const quotaCutoff = addDays(utcDay(new Date(nowMs)), -2);
  await env.DB.prepare('DELETE FROM quota WHERE day < ?')
    .bind(quotaCutoff).run();
  const quotaRemaining = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM quota WHERE day < ?',
  ).bind(quotaCutoff).first();
  if (!quotaRemaining || quotaRemaining.n > 0) {
    throw new Error('retention cleanup: expired quota rows remain');
  }
}

/* The clock is injectable for synthetic tests of the signal date
 * gate; production always reads the real clock. */
export function createWorker(nowFn = () => Date.now()) {
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        const nowMs = nowFn();
        if (url.pathname === '/policy' && request.method === 'GET') {
          if (url.search) return response(400, null, { cors: true });
          if (!originOK(request)) return response(403, null, { cors: true });
          return await policy(request, env || {}, nowMs);
        }
        if (url.pathname === '/events' && request.method === 'POST') {
          if (url.search) return response(400, null, { cors: true });
          if (!originOK(request)) return response(403, null, { cors: true });
          return await ingest(request, env || {}, nowMs);
        }
        if (url.pathname === '/summary' && request.method === 'GET') {
          return await summary(request, env || {}, url, nowMs);
        }
        if (url.pathname === '/report' && request.method === 'GET') {
          return await report(request, env || {}, url, nowMs);
        }
        return response(404);
      } catch (e) {
        return response(503);
      }
    },
    /* Failures propagate: Cloudflare records the invocation as failed,
     * and the hourly schedule retries. Swallowing the error here would
     * report a failed deletion as a successful cleanup. */
    async scheduled(event, env) {
      await cleanup(env || {}, nowFn());
    },
  };
}

export default createWorker();
