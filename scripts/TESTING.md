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
`--root DIR`. A failing file's full output is printed and the exit
code is nonzero. Never weaken verification to hit a budget:
budgets warn (`::warning::`), they do not fail, until measurements
justify enforcement. Current defaults: 20s per file, 60s total
wall; known CPU-bound exhaustive suites may exceed the per-file
budget legitimately — the warning is the prompt to look, not a
verdict.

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
