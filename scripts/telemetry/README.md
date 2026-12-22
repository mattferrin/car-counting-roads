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
| US | On unless opted out/emergency switch off; a Global Privacy Control signal also turns it off until the configured transition instant (below) and until the one-time privacy-signal notice is answered | Never | Available |
| GB, EU/EEA, all other, unknown | Off | Never | Available |

`GET /policy` (exact origin, no query, no-store, rate-limited)
returns `{policy, statistics, gpc, gpcEffectiveAt, noticeVersion}`
— never country. `gpc` reports whether this request carried
`Sec-GPC: 1`, so header-only signals that page script cannot see
still get the notice and the hold; it reflects the requester's own
header. Both policy and every ingestion request check
`request.cf.country`, policy version, release allowlist, and
emergency switch.

Privacy-signal transition: no effective instant is hard-coded.
The Worker variable `GPC_STATISTICS_EFFECTIVE_AT` holds one
unambiguous UTC instant (ISO 8601). Until it is configured, and if
it is ever invalid, a `Sec-GPC: 1` signal turns statistics off:
fail closed on uncertainty, server-side authoritatively. Nothing
is sold, shared for cross-context behavioral advertising, or used
for targeted advertising, and the signal is honored for those
purposes; before the instant it additionally suppresses anonymous
totals, and from the instant anonymous totals may be on unless the
manual preference is off or the one-time notice below is still
unanswered. The exact sequence that determines the instant:

1. Ship the code with `GPC_STATISTICS_EFFECTIVE_AT` unset/empty.
   Signal visitors get statistics off and the advance notice with
   generic wording (no date is claimed before one is configured).
2. Promote the release containing the updated privacy notice to
   production. Verify it live in production (the production
   `release.json` names the promoted release and the live
   `privacy.html` carries the updated notice). Record the
   verification instant in UTC.
3. The effective instant is verification + 30 days, in UTC.
4. Set `GPC_STATISTICS_EFFECTIVE_AT` to that instant and deploy
   the Worker once. Verify `/policy` exposes exactly that instant
   and `noticeVersion`; the client then words the exact date
   (UTC) in the notice and the preference note.
5. Never move the instant earlier. If configuration happens late
   enough that verification + 30 days is no longer at least 30
   days in the future, use configuration-deployment + 30 days
   instead: the effective instant is always a future instant at
   least 30 days after both public notice and its exact-date
   announcement, never retroactive and never shortened.

One-time notice and acknowledgement: a signal visitor who has not
answered the notice sees a non-modal, dismissible banner injected
by the shared client on every page it runs on (gate, game list,
direct game links, privacy page; installed-app entry
is the gate), before any newly permitted collection — as advance
notice before the instant and as explanation after it. Collection
is held and pre-acknowledgement events are discarded until they
answer with "Turn off statistics" (writes the manual opt-out) or
"Keep statistics on". Answering stores only
`mathachoo:gpc-notice-ack` = the notice version, browser-local and
never transmitted; an explicit preference-toggle change on a page
carrying the notice also counts as encountering it. A separate ack
key keeps rollback safe: older code ignores it, an existing `'1'`
opt-out is untouched by the transition or any rollback, and a
pre-existing explicit `'0'` does not count as acknowledgement.
Acknowledgement unknown or storage unreliable means off. Rolling
back (unsetting the variable or redeploying older code) turns
signal statistics off again; re-enabling later needs a new future
instant by the same sequence, and a notice-wording change bumps
`noticeVersion` so the notice is shown and answered again.
Missing/malformed bindings or config, wrong origin, unknown
country, stale policy, or invalid request means no writes. IP
geography is imperfect and is not a legal-residency test; unknown
fails closed. This is a reasoned risk-minimized implementation
choice, not a legal opinion.

Preference vs effective state: the Grown-ups/privacy checkbox shows
the saved preference and is always changeable — including while
statistics are unavailable, before the signal date gate lifts, or
outside the US — so opting out can be done ahead of time and
persists. The note under it describes the effective state. If a
save cannot be verified, the choice is held for that document only,
statistics stay off there in either direction, and the note says
the choice could not be saved. Storage that cannot be read is
distinct from no stored preference: statistics stay off, the note
says the saved choice cannot be read, and changing the choice may
still be attempted. Across tabs, an explicit stored opt-out or
opt-in is adopted; removing the key (or clearing storage) elsewhere
returns to the default preference but never resurrects collection
in a document holding an unsaved choice. Policy checks are
sequenced so a stale response cannot stop or restart a newer
session, and the UI renders from a client change subscription, not
polling.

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

Coverage: US/GB/EU/unknown policy and the configured GPC
transition at effective-1s/effective/effective+1s on client and
server (policy and ingest, signal present/absent/other values,
inconsistent client/server signal combinations, unconfigured and
invalid effective instant failing closed, policy date/notice
exposure), the one-time banner on direct game and standalone entry
pages before any counted event, acknowledgement persistence across
reload and tabs, banner opt-out, rollback value compatibility,
header-only signal notice via policy, pre-acknowledgement events
discarded, proactive opt-out while unavailable,
preference/effective-state UI semantics, storage read/write/probe
failure, stale policy responses, cross-tab preference changes,
forged origin/country cannot
override server, opt-out persistence, pre-policy discard, aggregate
math (pairs/triples/buckets), malformed/duplicate/oversized cells,
v1 blocked, quota hourly/daily atomic rollback, schema free-text
refusal, report auth/week/suppression, retention purge, validator
aliasing, shipped-config defaults, leakage guards.
