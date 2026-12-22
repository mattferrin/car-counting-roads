# Mathachoo aggregate statistics — policy, security, runbook

Final direction (2026-12-18): US default-on aggregate analytics under
a narrow COPPA internal-operations interpretation, implemented and
tested locally, **not yet deployed or collecting**. This supersedes
the earlier retained-session design and indefinite privacy gate.
Protocol v1 is permanently rejected; there is no migration of
histories. No accounts, parental enrollment, age gates, advertising,
cross-site tracking, paid services, or player authentication.

## Policy (server-enforced, same in every slice)

| Cloudflare country | Custom statistics | Detailed traces/histories | Gameplay |
|---|---|---|---|
| US | On unless opted out/GPC/emergency switch off | Never | Available |
| GB, EU/EEA, all other, unknown | Off | Never | Available |

`GET /policy` (exact origin, no query, no-store, rate-limited)
returns only `{policy, statistics}` — never country. Both policy and
every ingestion request check `request.cf.country`, policy version,
release allowlist, emergency switch, and `Sec-GPC`. Missing/malformed
bindings or config, wrong origin, unknown country, stale policy, or
invalid request means no writes. IP geography is imperfect and is not
a legal-residency test; unknown fails closed. This is a reasoned
risk-minimized implementation choice, not a legal opinion.

## Data contract

Browser counts in memory per document only: registered event counts,
adjacent bigrams/trigrams (rolling two-event buffer, reset at
document/policy/opt-out boundaries and after 30 min idle), and
pair-duration histogram buckets [0,1),[1,3),[3,10),[10,30),[30,120),
[120,600),>=600 seconds (gaps over 30 min omitted). `game.opened`
emits once after eligibility is known on a game page; pre-policy
events are discarded, never queued. No session/stream/batch IDs,
timestamps, profiles, operands, answers, URLs, referrers, device
details, locale, or error text leave the browser. Release attribution
uses the assembler-injected `analytics-release` meta: full SHA only
for a release shared with public production/test, otherwise the
common `unattributed` cohort, so a personalized slice cannot label
family activity. Payloads are fixed tagged tuples, max 12 cells,
count 1–100 per cell, 8 KiB body, no duplicate keys, canonical sort,
at most 4 requests per 30 seconds, no retries for ambiguous delivery.

Server merges validated cells directly into daily counters keyed
`(UTC day, metric_schema, release_key, metric_type, canonical_key)`.
No raw table, no identity, no country, no raw JSON. Network
identifiers are processed by Cloudflare for delivery, security, and
regional eligibility only; they are never stored in or joined to
statistics, and limiter keys are global constants. The unavoidable
transient association at the request-processing layer is not claimed
away. Counts may be fabricated and are never authoritative evidence
of genuine gameplay, unique players, completion, or abandonment.

## Quota, retention, reports

Global quota 60 accepted requests/hour and 1,440/day, enforced by
trigger inside the same D1 transaction as the counter merges (abort
rolls back everything). Pessimistically ~28 billed rows/request,
~40k writes/day, reserving over half the free 100k/day allowance.
All four rate limiters (policy, ingest, report-auth, report) fail
closed. Daily counters retained 30 days (hourly cron deletes one
expired day per run; queries also filter), quota rows 48 hours.
Cleanup failures are never silent: a missing database binding, a
deletion error, or a deletion that leaves its target day behind
fails the scheduled invocation (visible in Cloudflare execution
status, retried next hour), and the authenticated summary reports
retention health (expired days awaiting deletion) as aggregate
metadata only. No persistent logs or traces are enabled for this. D1
Time Travel can restore up to 7 days beyond deletion; if recovery
would resurrect deleted data, start fresh. No raw exports or backups.

Reports: bearer token (≥32 chars, digest-compared, Worker secret
only), pre/post-auth limiters, one allowlisted release, one fixed
closed UTC calendar week (Monday) within retention, no arbitrary SQL
or date slicing. Cells under 10 observations suppressed (whole
duration histogram suppressed if any bucket is small); that is not 10
people and not proof of anonymity. Output labels `authoritative:
false`, coverage, and limitations; top-N bounded. AI receives
approved aggregates only, never the token. No automatic deployment
from untrusted telemetry.

AI-agent access: statistics and insights are private.
`GET https://telemetry.mathachoo.com/summary` (markdown;
`?format=json`) requires the report bearer token — last four closed
weeks plus the current partial week, same suppression and
limitations as the authenticated report. Owner-controlled automation
fetches it with the token (never in AI context) and maintains a
private Google Drive copy ("Mathachoo Telemetry Summary") that
authorized AI agents (ChatGPT with Drive connected, coding agents)
read directly. No public endpoint, no manual export.

Hosting visibility without new tracking: Cloudflare zone Traffic
dashboard (requests, bandwidth, estimated visitors). IP-based visitor
estimates include bots and shared addresses; they are not players.
Keep weekly private totals if judging domain value; any future
automation uses a scoped read-only token and no raw logs.

## Operator safeguards

Public source; credentials and data private. Assembler/gitignore/
tracked-scan refuse credential, database, dump, export, and report
files in git and slices; CI uploads only the site artifact. Telemetry
Worker observability, invocation logs, traces, preview URLs,
workers.dev, and source maps off; provider-level operational logging
is audited separately — no claim of zero logging everywhere. Scoped
expiring tokens; owner handles authenticator/security-key MFA and
recovery codes. Cloudflare DPA/security commitments to be audited
and documented as verified facts, not blanket COPPA assertions.

The written security program is kept privately by the owner, outside this public repository.

Privacy notice: `privacy.html`, linked from Grown-ups, with the
statistics choice also exposed there. **Blocker before publication/
collection: real operator name, mailing address, telephone, and
privacy email** (§312.4) — never publish a home address silently or
invent contact details; the page currently carries an explicit
placeholder and collection must not start until it is replaced.

## Deploy/activation runbook (not yet executed)

Normal owner approval required for push, account changes, and
production activation. Free plan only; stop if payment is requested.

1. Account security precondition: authenticator/security-key 2FA,
   backup codes stored, deploy token scoped to static Worker with
   expiry; telemetry deploy uses a least-privilege expiring token.
2. Verify rate-limit namespace IDs 1001–1004 unused.
3. `npm ci --ignore-scripts --prefix scripts/telemetry`; run tests.
4. Create D1, apply schema remotely explicitly:
   `wrangler d1 execute mathachoo-telemetry --remote --file scripts/telemetry/schema.sql`.
   Database ID stays out of repo/logs/chat.
5. Temp config outside repo: real database ID substituted, `main`
   rewritten to the absolute `worker.mjs` path. Report token in a
   mode-0600 secrets file outside repo. Deploy once with
   `--secrets-file` so Worker, secret, and off-switches
   (`STATISTICS_ENABLED=false`, empty allowlist) land atomically.
   Delete temp files.
6. Smoke with synthetic fixtures only: `/policy` statistics false,
   `/events` 503, v1 rejected, `/report` 401 unauthenticated;
   observability/logs/traces off, no workers.dev/preview, cron
   registered, Workers Caching off for static Worker, gameplay
   untouched in all four environments. Never contaminate live data.
7. Push to test per existing workflow; do not promote family/
   production pointers for tests. Complete privacy notice contact
   details. On owner production-activation approval: set
   `ALLOWED_RELEASES` to exact public SHA(s) plus `unattributed` (retain prior releases in the allowlist through the 30-day retention so their weeks stay reportable),
   `STATISTICS_ENABLED=true`, confirm policy on an eligible visit,
   verify counters merge and emergency-off stops writes.
8. Report retrieval: token only in `Authorization` header from
   password manager/0600 file — never URL, shell literal, chat, CI.
   Emergency off: switch false + redeploy; game keeps serving.

## Tests

```sh
node telemetry.test.cjs
node --test scripts/telemetry/test.mjs
NODE_PATH=scripts/telemetry/node_modules node scripts/telemetry/validate.cjs .
```

Coverage: US/GB/EU/unknown/GPC policy, forged origin/country cannot
override server, opt-out persistence, pre-policy discard, aggregate
math (pairs/triples/buckets), malformed/duplicate/oversized cells,
v1 blocked, quota hourly/daily atomic rollback, schema free-text
refusal, report auth/week/suppression, retention purge, validator
aliasing, shipped-config defaults, leakage guards.
