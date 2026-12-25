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

## Pipeline gating — one inventory, two scopes

There is a **single inventory** of checks: every suite the runner
discovers (`test.cjs`, `test-themes.cjs`, `*.test.cjs`) plus the two
verify-job gates (seasonal, telemetry). Nothing has a separate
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
- **Post-merge (push to main):** the **complete inventory**, run by
  the same commands at full scope, against the combined merged
  tree. `prepare`/`deploy-cloudflare` need that run, so **/test/
  never receives a tree whose full inventory is red**.
- **Production promotion** is a state check, not an event: the
  pointer may only name a commit whose main-branch full-inventory
  run is green. A `PRODUCTION_SHA` change is itself full-suite
  class, so a promotion PR also runs the full inventory.

### Fail-safe classes (subset selection can never skip these)

Selection fails toward the full inventory, never toward silence:

- any changed file the map does not claim (a new file must be
  claimed by the map in the same change — the lock suite
  `affected-tests.test.cjs` proves every tracked file resolves);
- any change to shared infrastructure: the registries
  (`twin-parity-registry.cjs`, `stylesheet-parity-registry.cjs`,
  `storage-registry.cjs`, `pressable-registry.cjs`,
  `ui-contracts.cjs`), the suite harness (`quest-test-harness.cjs`,
  `test-helpers/`), the map/selector/runner themselves, the
  assembler and loose `scripts/` tooling, `scripts/deployment/`,
  `scripts/cloudflare/`, the telemetry Worker tree
  (`scripts/telemetry/`), `.github/`, and `PRODUCTION_SHA`;
- a selector error (the selector prints `mode=full` rather than
  failing green).
- **Page rule:** a change to — or deletion of — any root HTML page
  also selects the page-booting/page-enumerating suites
  (`PAGE_SUITES` in the map), whatever area the page belongs to.
  Seeded by PR #115; see `scripts/pipeline-failure-log.md`.

The map is data in one declared place (`scripts/test-map.cjs`), not
scattered conditionals. Per-file entries exist only as named,
reasoned exceptions (currently exactly one:
`quest-test-harness.cjs`, which a prefix rule would scope too
narrowly). The lock suite proves: every tracked file resolves,
every suite is assigned to a scope, every named suite exists, no
rule is dead, and the docs class (`*.md`/`*.txt`/`.gitignore`) can
never claim a code file.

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
| Suite inventory (129 suites) | directory/area-scoped | subset for touched scopes | full, parallel runner | full ≈ 3m22s CI (PR #111). Measured locally (contended VM, duration sums): a non-page file (`counting-voice.js`) selects 10 suites ≈ 1% of full duration; a page-loaded file (`addition-engine.js`, `quest-dom.js`) selects 83–90 suites ≈ 87–90% — the page-booting suites dominate duration, so subsetting pays most for non-page changes until page-boot coupling itself is reduced | a single suite crossing the per-file budget repeatedly is a suite-cost problem, not a placement problem |
| Map lock (`affected-tests.test.cjs`) | global (whole tree) | runs when map/runner/selector files change (full-class) and as part of any full selection | full inventory | seconds (in-runner) | n/a — it is the subset system's own guard |
| Duplication locks (`twin-parity`, `stylesheet-parity`) | whole-tree registries | full-class trigger (registry change) | full inventory | twin-parity 20,379 ms local (Phase B eval) vs the 20 s per-file warn budget — **first named budget case** | if registry locks grow past ~60 s they move to a parallel post-merge-only job |
| Seasonal gate | `seasonal` area + `scripts/seasonal/` | when its scope is touched, or full mode | always | step time in verify job | if it exceeds the suite subset it gates, it becomes its own parallel job |
| Telemetry gate | `scripts/telemetry/` + root telemetry files | when its scope is touched, or full mode | always | step time in verify job | same as seasonal |
| Artifact validation (`validate-artifact`, trusted tooling) | global | n/a (no artifact pre-merge) | every main run, in `prepare` | seconds | n/a |
| Complexity ratchet, shipped-bytes budget | — | not yet built; when built they enter this table as inventory items under the same placement rule | — | — | decided by their first measurements |

Per-file runtime budgets stay warn-only (20 s/file, 60 s aggregate)
until measurements justify enforcement; the twin-parity suite is the
named first case to watch.

### When main goes red

A red full-inventory run on main means: no deploy happens, and
fixing main is the top item in the pipeline bottleneck queue —
ahead of new feature work. Every such failure gets a classified
review in `scripts/pipeline-failure-log.md` (subset miss /
combined-tree interaction / flake); a subset miss is not closed by
the code fix alone — the map or structure improvement is part of
the fix, and the subset-miss rate is reported with the bottleneck
numbers.

### Structure note (directory-first, honestly stated)

Sources and suites are co-located today in the flat root (a suite
sits beside the code it covers), and the map's areas are the
declared partition of that directory. A physical split of the root
into per-area directories is **not** done here: page/asset URLs are
slice-relative and the trusted assembler (pinned at
`TRUSTED_TOOLING_SHA`) assembles the flat tree, so moving sources
is a trusted-tooling change that must be staged and reviewed
separately, with its own before/after measurement. The areas are
named so that such a split, if ever justified, follows the map
exactly.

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
