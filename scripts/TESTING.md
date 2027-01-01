# Testing conventions

Fast, trustworthy, sustainable: the suite verifies production
behavior at production durations, but almost never waits in real
time to do it.

## Running

```sh
npm install --no-save --prefix /tmp/jsdom-deps jsdom@31.0.0 @sinonjs/fake-timers@15.2.1
NODE_PATH=/tmp/jsdom-deps/node_modules node scripts/run-tests.cjs
```

`scripts/run-tests.cjs` discovers every entry point (`test.cjs`,
`test-themes.cjs`, and all `*.test.cjs` at the root; it fails if
either named file is missing), runs them as independent Node
processes, longest-first, and prints per-file status, duration, and
final output line, plus slowest files, wall/sum/median/worst, and
budget warnings. Options: `--concurrency N` (default
min(4, cpus)), `--timeout MS` (default 180000; a timed-out file is
killed and reported as a failure with its output), `--json PATH`,
`--shuffle SEED` (deterministic reordering for order-independence
checks), `--budget-file MS` / `--budget-total MS`, `--list`,
`--only a,b,c` (run exactly these entry points; CI's affected-subset
selection uses it — see "Pipeline gating" below), `--root DIR`. A failing file's full output is printed and the exit
code is nonzero. Never weaken verification to hit a budget:
budgets warn (`::warning::`), they do not fail, until measurements
justify enforcement. Current defaults: 20s per file, 60s total
wall; known CPU-bound exhaustive suites may exceed the per-file
budget legitimately — the warning is the prompt to look, not a
verdict.

## Runtime-error capture

Part 1 of the development-time error-capture strategy (2026-12-27;
production error reporting remains deferred — this is dev-only,
ships in no site slice, and transmits nothing). The runner starts
every suite process with
`--require scripts/error-capture-preload.cjs`. The preload records
runtime errors that occur while the suite runs — jsdom
`jsdomError` and window `error` / `unhandledrejection` events on
every window the suite creates (the JSDOM constructor is wrapped
at `require('jsdom')`, so every boot helper is covered without
per-suite code), Node-realm unhandled promise rejections, and
`console.error` calls — and at process exit forces that suite's
exit code to 1 if any recorded error survives the allowlist,
printing each error with its kind. A runtime error in development
therefore fails the run in the same run, with the error and the
suite named, instead of evaporating as a maybe-noticed glitch.
Uncaught exceptions in a suite's own Node code already crash it
nonzero and need no capture.

The ONE allowlist is `scripts/error-capture-allowlist.cjs`. An
entry excuses an error only for the named suite, only for the
exact pattern (substring or RegExp), and only with a reason
recorded; there is no blanket suppression. Current entries are
the two jsdom not-implemented classes (`window.scrollTo`,
navigation to another Document — jsdom limitations, not app
errors) for the suites that exercise them, and
startup-resilience's deliberate missing-script stimuli. A genuine
app error must never be allowlisted silently: fix it, or record
it as a tracked temporary excuse whose reason names the follow-up
that removes the entry. Set `MATHACHOO_ERROR_CAPTURE=0` to disable
injection for triage/comparison runs; CI never sets it.

The real-browser counterpart lives in `scripts/playtest-rig.cjs`:
`runScenarios` attaches `pageerror` and console-error listeners
to every page created from the launched browser, and a scenario
whose pages produced a runtime error counts as FAILED even if its
own assertions passed.

## Type contracts (JSDoc + checkJs)

Two core data modules carry their contracts as JSDoc types,
checked by TypeScript in checkJs mode — no `.ts` files, no build
step, nothing shipped (the configs live under `scripts/`, which
the assembler excludes). Run them from the repo root:

```sh
npx --yes -p typescript@5.7.3 tsc -p scripts/tsconfig.quest-range.json
npx --yes -p typescript@5.7.3 tsc -p scripts/tsconfig.profiles.json
```

- `quest-range.js` is the consumer side of the range contract:
  the legal-problem enumeration every generator draws from, its
  inputs and results typed against the shapes its callers use.
- `profiles.js` is the producer side: `normalizeConfig` turns raw
  storage/settings data (untrusted — strings, stale shapes from
  older versions) into the `NormalizedConfig`, whose range is
  quest-range's `RangeBounds`. One shape, named in both modules;
  the two checks together seal the chain from raw input to every
  generated problem.

CI runs both via the **types** gate (`scripts/check-types.cjs`,
which runs exactly the commands above with the same pinned
TypeScript): pre-merge when a typed module, a scoped config, or
the checker changes, and always post-merge — see "Pipeline
gating" below. A shape break — a renamed field, a string bound
leaking past normalization, a refactor that misses a caller —
therefore fails the build instead of drifting silently.

Standing rule: when the checker and the code disagree, that is a
**question to resolve** against the contract — work out which
side is wrong. Never edit the type to match the code just to go
green, and never silence a finding with `@ts-ignore` or
`@ts-nocheck`. (The one declared exception is documented in
`scripts/tsconfig.quest-range.json` itself: `strictNullChecks`
is off there, because the module's null invariants are
established across function boundaries the checker cannot
follow; every other strict flag is on in both configs.)

## Pipeline gating — one inventory, two scopes

There is a **single inventory** of checks: every suite the runner
discovers (`test.cjs`, `test-themes.cjs`, `*.test.cjs`) plus the
four verify-job gates (seasonal, telemetry, hygiene, types). Nothing has a separate
pre-merge list and post-merge list. The only difference between the
stages is scope:

- **Pre-merge (pull request):** the subset of the inventory whose
  scope the PR touches, selected by `scripts/affected-tests.cjs`
  from the map in `scripts/test-map.cjs`. Selection is
  directory-first: real directories carry directory rules
  (`scripts/deployment/`, `scripts/telemetry/`, `scripts/seasonal/`,
  `scripts/` loose tooling, `test-helpers/`, `audio/`, `art/`,
  `.github/`), and the flat root — where game code and its suites
  are co-located in one directory — is partitioned into declared
  subject **areas** (addition, cancellation, counting, quest,
  explore, inverse, power, seasonal, site, tooling). A suite lives
  in the area of the page/flow it boots; suites that boot a whole
  page are that area's integration suites. Suites whose subject is
  genuinely everywhere (the whole-tree registries and their locks)
  are scoped to the tooling area and run pre-merge exactly when the
  fallback below fires.
- **Contract-first selection (Step 2, 2026-12-31):** the map's
  registration DATA (areas, pages, the core scope, the contract
  scopes) lives as pure-data modules under `scripts/map-data/`,
  separate from the selector LOGIC in `scripts/test-map.cjs` —
  the map lock proves the data modules are function-free, so the
  two are mechanically distinguishable. A data-only map change
  (a routine suite registration, an area-membership edit) selects
  the scope its data file declares (its area / its contract +
  the map locks), never the full inventory; any change to the
  selector or contract LOGIC selects full, forever. Selection
  escalates by CONTRACT, not by file loads: a covered core file
  selects the core suites plus the suites of the contracts it
  participates in; a contract DATA change (a registry piece file)
  selects that contract's suites plus its registered areas only;
  a consumer-area file selects its area's suites plus the
  contract suites of contracts it participates in. The old
  page-loads escalation is retired for covered files — the
  page-load tables remain as data the lock pins to the pages,
  and the page rule below still applies to page changes
  themselves. Anything unmapped, uncovered, or logic stays
  full-class (the fail-safe list below). The declared scopes and
  the negative controls are pinned by `tooling/contract-map.test.cjs`;
  `scripts/contract-report.cjs` prints the wired selection beside
  the frozen pre-Step-2 model, and `--widths` regenerates the
  per-contract width table. Every selector and runner invocation
  appends one row to the private standing-measurement record
  (outside the repo; see `scripts/selector-measure.cjs`).
- **Post-merge (push to main):** the **complete inventory**, run by
  the same commands at full scope, against the combined merged
  tree. `prepare`/`deploy-cloudflare` need that run, so **/test/
  never receives a tree whose full inventory is red**.
- **Production promotion** is a state check, not an event: the
  pointer may only name a commit whose main-branch full-inventory
  run is green. A `PRODUCTION_SHA` change is itself full-suite
  class, so a promotion PR also runs the full inventory.

### Up-to-date branches and delta-subset re-verify

Branches must be up to date with main before merging (the
`protect-main` ruleset requires it). The reason is combination
risk: two branches can each pass their own subset and still
combine badly, and a break that only appears after merge would
falsely indict subsetting itself — the requirement protects trust
in the model, and the post-merge full run remains the guarantee
behind it, not a substitute for it.

Updating would be expensive if it re-ran the branch's whole
subset from scratch against every main commit, so re-verification
after an update is a **delta-subset**: the selector
(`scripts/affected-tests.cjs`, `--base` mode) unions

- (a) the PR's own changed files against the new base, and
- (b) the **delta** — files main brought in since the branch's
  previously synced base, recovered from git bookkeeping: the
  previously verified head is the first parent of the most recent
  main-sync merge in the branch's own first-parent history
  (GitHub's "update branch" and the ruleset's update path both
  produce such merges), and its merge-base with the new base is
  the old base; with no sync merge, the branch point is the old
  base.

Both sets resolve through the same map, so a fallback-class file
in either selects the full inventory; if the old base cannot be
established, the selector errors and fails safe to full. The
derivation is exact for merge-based updates and a superset of
the true delta in the other shapes reachable in this flow — it
never under-selects; a force-pushed rebase makes the prior head
unrecoverable from the checkout, in which case the union still
contains (a) recomputed against the new base on the combined
merge tree, and main's full inventory runs before any deploy.
The lock suite (`affected-tests.test.cjs`, §8) exercises the
delta against a scratch git history: fresh PR, un-updated branch,
merge-updated branch, and a fallback-class file arriving in the
delta.

### Workflow-step inventory (the rule applies to the workflow too)

The one-inventory rule covers every step of
`.github/workflows/deploy-pages.yml`, not just suites. Each step is
declared exactly once in `WORKFLOW_STEPS` in `scripts/test-map.cjs`:
as an inventory run (the suite subset pre-merge / the full suite
post-merge, or one of the two gates), as the selection machinery
itself, or as a named **exception** carrying its scope and the
reason it has no subset path (post-merge-only steps operate on the
merged snapshots, the shared artifact, or the live site; where
their logic is suite-covered, the declaration says which suite is
the pre-merge form of the same check). Checks that run outside the
workflow are declared in `NON_WORKFLOW_CHECKS` the same way. The
map lock (`affected-tests.test.cjs`, §9) parses the workflow and
fails if any step is undeclared, any declaration is stale, or any
exception lacks its scope/reason — so a new check cannot land
without either a co-located subset path or a reviewed exception.
Post-merge failures are recorded in
`scripts/pipeline-failure-log.md`, whose main-run ledger must
account for every red run on main before the next merge.

### Top-level silo gate (gradual, decoupled from ordinary fixes)

Files are being organized into folders that act as silos — a
subject and its suites together in the folder named for its area;
the folder is the subset unit. Enforcement is gradual, applies
**only to files a change touches**, and is **decoupled from
ordinary fixes** (Matt, 2026-12-25: "decouple the gates so the
fixes land first"), implemented as a **before/after
comparison**: the selector runs `topLevelViolations` in
`scripts/test-map.cjs` over the PR's own touched set on **both**
the merge-base tree (before) and the head tree (after), in
parallel, and the workflow's select step fails only on a
violation present after that was not present before — in
practice a **genuinely new** file at the top level that is not
on `TOP_LEVEL_ALLOWED` (24 entries, one reason each: the
pin-blocked pages and root contract assets whose move needs
a `TRUSTED_TOOLING_SHA` advance — a Matt-only decision — plus
the truly shared registries/harness and `PRODUCTION_SHA`). The
failure names the silo folder; the author files the new file
there (or adds it to the allowed list with a reason) in the
same change. A file at the top level in **both** trees never
fails, edited or not — the before tree is the baseline,
computed fresh on every PR, so it cannot go stale — and moving
files into silo folders happens **only in dedicated restructure
PRs**. The delta files main brought in for re-verify are not
the PR's touches and are never evaluated. A deleted or
moved-away file is not at the top level in the resulting tree
and never fails. Backstop: main runs the full inventory after
merge and production promotion requires it green, so anything
the comparison misses is caught on main before production.
First silo: `tooling/` (this lock suite lives there).
The full audit, per-area move plan, and the category-(1)/(2)
split are in `scripts/silo-restructure-plan.md`.

### Size caps (gradual, decoupled from ordinary fixes)

`scripts/size-caps.cjs`: a file is at most **600 lines**, a
function at most **60 own lines** (nested bodies excluded) with
**complexity at most 15** (own decision points + 1). The cap is
the size that fits comfortably in one read and can be reasoned
about as one unit. The first caps (1,200 / 100 / 25, set at the
measured p95) were a loose outlier ceiling, not a good size —
1,200 lines does not fit one read — and were tightened on
2026-12-25 to the values above, checked against the re-measured
distribution (file p95 1,030; function p95 52 lines / 17
complexity: the lines caps sit just above p95, the complexity
cap just below it, deliberately). The caps are decoupled from
ordinary fixes (2026-12-25, same decision and same
before/after mechanism as the silo gate): the check runs on
both trees over the same touched set, and only a file or
function that crosses a cap **because of this change** fails —
code already over cap in the base tree **never fails, touched
or not**, a fix may edit it freely, and bringing it under cap
happens only in a dedicated shrink PR. There is no baseline
file: the before tree is the baseline (last census, recorded
in `scripts/silo-restructure-plan.md`: 40 files, 194 functions
over a cap). The selector reports the diff and the select step
fails on it. Stated preference: one clear purpose
per file, related functions together, size capped —
one-function-per-file was considered and rejected (it multiplies
files and path/reference overhead and scatters functions that
belong together). The map lock (`tooling/affected-tests.test.cjs`
§§10–12) pins both gates.

### Future refinement (recorded, not built)

A **subset-disjointness exemption**: if the files main brought in
and the branch's touched set are disjoint across the selector's
whole dependency closure (directory scopes, page-load tables,
registries — not just the raw file lists), and neither side
touches a fallback-class file, then the combined tree's subset
result is provably the same as each side's own, so an
update-merge buys nothing and could be exempted. It stays future
for one concrete reason: GitHub's up-to-date rule is binary and
cannot conditionally exempt, so this would mean replacing the
platform rule with a custom CI-enforced gate — a trust trade
considered and declined for the current model, and delta-subset
re-verify already makes updating cheap.

### Fail-safe classes (subset selection can never skip these)

Selection fails toward the full inventory, never toward silence:

- any changed file the map does not claim (a new file must be
  claimed by the map in the same change — the lock suite
  `affected-tests.test.cjs` proves every tracked file resolves);
- any change to shared infrastructure: the suite harness
  (`quest-test-harness.cjs`, `test-helpers/`), the
  map/selector/runner themselves and the map's shared
  cross-cutting data table, the registry INDEX files and the
  registry pinning suites (registry DATA files are
  contract-scoped since Step 2 — see above), the assembler and
  loose `scripts/` tooling, `scripts/deployment/`,
  `scripts/cloudflare/`, the telemetry Worker tree
  (`scripts/telemetry/`), `.github/`, and `PRODUCTION_SHA`;
- a selector error (the selector prints `mode=full` rather than
  failing green).
- **Page rule:** a change to — or deletion of — any root HTML page
  also selects the page-booting/page-enumerating suites
  (`PAGE_SUITES` in the map), whatever area the page belongs to.
  Seeded by PR #115; see `scripts/pipeline-failure-log.md`.

The map's data is declared in one place (`scripts/map-data/`,
assembled by the logic in `scripts/test-map.cjs`), not scattered
conditionals. Per-file entries exist only as named, reasoned
exceptions (currently exactly one: `quest-test-harness.cjs`,
which a prefix rule would scope too narrowly). The lock suite
proves: every tracked file resolves, every suite is assigned to
a scope, every named suite exists, no rule is dead, and the docs
class (`*.md`/`*.txt`/`.gitignore`) can never claim a code file.

### Check placement (measured cost decides the stage)

Every check is placed by measured cost: cheap and parallel stays on
the branch; a check that becomes a bottleneck moves to the
post-merge gate, which runs immediately on merge (fan-out: the
runner's suite processes in parallel, gates as their own steps), so
its result is already a state of main whenever a promotion is
wanted. Placement is re-measured continuously; a move and its
measured reason are reported with the bottleneck numbers.

| Check | Scope | Pre-merge | Post-merge | Measured cost | Moves when |
|---|---|---|---|---|---|
| Suite inventory (128 suites) | directory/area-scoped | subset for touched scopes | full, parallel runner | full ≈ 3m22s CI (PR #111). Measured locally (contended VM, duration sums): a non-page file (`counting-voice.js`) selects 10 suites ≈ 1% of full duration; a page-loaded file (`addition-engine.js`, `quest-dom.js`) selects 83–90 suites ≈ 87–90% — the page-booting suites dominate duration, so subsetting pays most for non-page changes until page-boot coupling itself is reduced | a single suite crossing the per-file budget repeatedly is a suite-cost problem, not a placement problem |
| Map lock (`affected-tests.test.cjs`) | global (whole tree) | runs when map/runner/selector files change (full-class) and as part of any full selection | full inventory | seconds (in-runner) | n/a — it is the subset system's own guard |
| Duplication locks (`twin-parity`, `stylesheet-parity`) | whole-tree registries | contract scope (registry data change selects the contract's suites + registered areas, Step 2) | full inventory | twin-parity 20,379 ms local (Phase B eval) vs the 20 s per-file warn budget — **first named budget case** | if registry locks grow past ~60 s they move to a parallel post-merge-only job |
| Seasonal gate | `seasonal` area + `scripts/seasonal/` | when its scope is touched, or full mode | always | step time in verify job | if it exceeds the suite subset it gates, it becomes its own parallel job |
| Telemetry gate | `scripts/telemetry/` + root telemetry files | when its scope is touched, or full mode | always | step time in verify job | same as seasonal |
| Hygiene gate (Phase B) | whole tree (`scripts/check-hygiene.cjs` + `scripts/hygiene-baseline.json`) | any non-docs change, or full mode | always | ~6–9 s local (contended VM, 2026-12-25) | if it crosses ~30 s it moves to the post-merge gate like other bottlenecks |
| Artifact validation (`validate-artifact`, trusted tooling) | global | n/a (no artifact pre-merge) | every main run, in `prepare` | seconds | n/a |
| Complexity ratchet, shipped-bytes budget | — | not yet built; when built they enter this table as inventory items under the same placement rule | — | — | decided by their first measurements |

Per-file runtime budgets stay warn-only (20 s/file, 60 s aggregate)
until measurements justify enforcement; the twin-parity suite is the
named first case to watch.

### When main goes red

A red full-inventory run on main means: no deploy happens, and
fixing main is the top item in the pipeline bottleneck queue —
ahead of new feature work. Every such failure gets a classified
review in `scripts/pipeline-failure-log.md`. The four classes, one
line each, do not overlap:

- **(a) SUBSET MISS** — a check that should have run before merge did not run, so the break was not caught on the branch.
- **(b) COMBINED-TREE INTERACTION** — the parts pass on their own and only fail when everything is merged together.
- **(c) FLAKE** — the same code, with no change, passes on a re-run; the failure does not repeat.
- **(d) STALE GATE DEFINITION** — a check fails because its own definition is out of date with the current code (e.g. it still requires something that was intentionally deleted or renamed), not because the code under test is broken and not because subsetting missed it.

A subset miss is not closed by
the code fix alone — the map or structure improvement is part of
the fix, and the subset-miss rate is reported with the bottleneck
numbers.

### Structure note — physical folders: decided, TO DO

Decision (2026-12-25, Matt): **organize files into physical
folders that act as silos.** This is in scope. This section is
the one place this decision is recorded.

What that means, in plain terms:

- Each folder is a silo. A subject and the checks that cover it
  live together in its folder.
- The folder is the subset unit: a change in one folder runs
  that folder's checks before merge, and the full set after
  merge — the same one-inventory, two-scopes rule as now.
- The map enforces the organization for NEW files: a genuinely
  new file at the top level, or a new check not in its subject's
  folder, is caught by the map lock and fails. Existing files
  are grandfathered (decoupled 2026-12-25, see the silo gate
  section above): they move only in dedicated restructure PRs,
  never as a side effect of an ordinary fix.

Where things stand today (honest state, not the end state):

- Files still live in a flat root. Co-location is by declared
  subject area in the map data (`scripts/map-data/areas/`) — the
  10 areas
  (addition, cancellation, counting, quest, explore, inverse,
  power, seasonal, site, tooling) — and the map lock (PR #125)
  enforces that declaration. That is the interim model, not
  the folder model above.

What is NOT done in this change:

- The restructure itself is **not built here**. Moving the
  files, updating the map and lock to enforce folders as
  silos, and any `TRUSTED_TOOLING_SHA` pin change that needs
  are a separate, larger build in this track, which follows.
  No pin change is merged in this change.

## Virtual time

Integration suites run on a deterministic virtual clock
(`installVirtualTime` in `quest-test-harness.cjs`, backed by
`@sinonjs/fake-timers`). Install it on the JSDOM window before
evaluating game scripts (or in `beforeParse` when inline page
scripts must be virtual too). It virtualizes `setTimeout`,
`setInterval`, `Date`, `performance.now`, and
`requestAnimationFrame` in that realm; `setImmediate` and
microtasks stay real so promise ordering is preserved. The clock
starts at the real current time, so seasonal behavior matches the
calendar; pass `{ now }` to pin a date.

Rules:

- **Production durations, virtual clock.** Never zero or cap
  `CountingPresentation.TIMING`, never intercept the 8,000ms
  watchdog, never shorten a timer to make a suite faster. Advance
  the clock instead: `await vt.advance(ms)`. The one justified
  exception must carry an in-code comment saying what it isolates
  and where the production durations are covered instead.
- **Assert intermediate states.** Choreography is verified as it
  unfolds: quantities and digits mid-move, identity of surviving
  objects, ordering of speech, locks held and released, completion
  exactly once. Advancing in small steps (10–100ms) observes
  transient states; a step that overshoots a transient assertion
  is a test bug — shrink the step, don't drop the assertion.
- **Boundary checks.** Where a guarantee is a duration, assert
  both sides: 7,999ms still locked, 8,000ms released; 2,499ms
  start gate closed, 2,500ms open.
- **Bounded condition waits.** `vt.runUntil(pred, { step, limit,
  label })` or an explicit bounded loop with a diagnostic label.
  Never poll with real sleeps; never wait unbounded.
- **External events stay manual.** Speech synthesis, audio
  playback, fetch, and `element.animate` completions are fired by
  the test, in the order and at the virtual times the scenario
  dictates. Failure paths (audio error, watchdog recovery, stale
  callbacks after cancellation) are first-class cases.
- **Completion line required.** Virtual timers do not keep Node
  alive: an awaited promise nobody advances exits 0 silently,
  skipping every later assertion. Every async suite must print a
  completion line as its last act; the runner prints each file's
  final line so a silent truncation is visible in the summary.
- **Determinism.** No dependence on wall-clock time, execution
  order, or shared state between files. Use `seedRandom` from the
  harness when randomness must be reproducible. Suites must not
  share temp paths or ports (use `fs.mkdtempSync`); files run in
  parallel processes.
- **Real-time waits** are justified only when the behavior under
  test is itself real-time (e.g. a genuine network or OS timer
  contract). Document why in the suite. There are currently none.

## Coverage shape

- Pure mathematics is verified exhaustively and independently of
  presentation: `test.cjs` checks every upper bound 0–100 against
  an oracle written from the rules, not from the implementation.
  Theme is presentation-only; `test-themes.cjs` verifies both
  theme contexts expose the identical model rather than crossing
  the sweep with themes.
- Exhaustive oracles that are CPU-bound (not wait-bound) stay
  exhaustive; parallelism overlaps them. Trimming distinct inputs
  needs measurement plus a mutation experiment showing the trimmed
  set still detects the fault class.
- Before optimizing a suite, check it actually asserts what it
  claims: a suite that exits 0 without printing its completion
  line has a coverage hole, not a pass.

## Floor device profile (floor-fire-hd8-v1, 2026-12-31)

The game is held to the weakest still-commonly-purchased tablet:
one named profile in `scripts/floor-profile.cjs` (Fire HD 8 2020
class — quad Cortex-A53, 2 GB, 1280×800, old Silk; 6× CDP CPU
throttle; Chromium 90 / ES2021 engine floor; task/frame/arrival
budgets). Every floor check imports that module; a profile
change is a change there, versioned — no per-suite improvisation.

- **Timing budgets** run in the real-browser rig,
  `scripts/floor-budgets.cjs`, because jsdom cannot measure
  real CPU time. The metric is probe latency (how long an
  animation-frame answer — a tap — waits; pacing-immune, unlike
  task totals). The profile records the thresholds (a probe
  over 250 ms is a stall; over 10% stalled probes is over
  budget); the rig reports against them in v1 rather than
  failing — its host is shared and load swamps the signal,
  so enforcement waits for the phase-2 runner decision.
  Arrival's 2.5 s is the device target (the rig's
  arrival wall time measures the rig — splash, preload,
  overhead — and is reported, not gated); the Power and
  Solve scenarios report their
  latency baselines in v1 (their move-beat stalls are measured
  and on record in the rig header; enforcement is the
  follow-up, per the budget rule above). It is a declared
  non-workflow check (see the map); the affected silo of a
  touched area lists its scenario as a required local step.
- **Discard/restore** is a standard simulated case for every
  resumable flow: play to a mid-flow checkpoint, wipe the
  session (durable mirror alone survives), reboot, resume at
  the same step, finish clean, zero runtime errors.
  `floor-discard.test.cjs` (Power, both operations, and a
  Super Mystery exercise), `floor-discard-explore.test.cjs`
  (Explore mid-count); ordinary Solve and the inverse pair
  are covered by `durable-restore.test.cjs`. The pattern step
  is the journey's idle boundary (fresh start by design) and
  the Count / Word / Shapes pages carry no durable exercise
  state (fresh start by design) — neither is a resumable
  flow. A flow that gains a mirror or a resume path gains
  its discard case in the same change.
- **Engine age**: `floor-engine-age.test.cjs` statically scans
  shipped sources for post-floor APIs (the profile's denylist;
  declared exceptions are exact, reasoned, shrink-only), and
  `floor-absence.test.cjs` boots every game page with those
  globals deleted. The scan is whole-tree by subject, so the
  selector adds it at the set level to the pre-merge subset of
  any change touching a shipped root source (`*.js` at the
  root — the exact set the scan reads); docs, tests-only,
  style, page-markup and tooling changes do not select it.
  (Before 2026-12-31 it ran only in the full inventory, and
  post-floor patterns from PRs #410/#414 reached main uncaught.) Honest limits: Silk's modified copy of a
  page cannot be simulated in-page, throttling is a model of
  the tablet (calibration anchor in the profile module), and
  the 2 GB memory ceiling is reported, not gated.
