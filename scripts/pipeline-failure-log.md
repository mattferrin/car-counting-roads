# Pipeline failure log — the failure-learning loop

Every failure of the post-merge gate on `main` (full inventory red
after a merge) gets a short review here, classified into exactly one
of:

Each failure gets exactly one class. The four classes do not overlap:

- **(a) SUBSET MISS** — a check that should have run before merge did not run, so the break was not caught on the branch.
- **(b) COMBINED-TREE INTERACTION** — the parts pass on their own and only fail when everything is merged together.
- **(c) FLAKE** — the same code, with no change, passes on a re-run; the failure does not repeat.
- **(d) STALE GATE DEFINITION** — a check fails because its own definition is out of date with the current code (e.g. it still requires something that was intentionally deleted or renamed), not because the code under test is broken and not because subsetting missed it.

For (a), the fix is not closed by fixing the code: it includes the
map / co-location change that makes this class of break fail on
the branch next time. For (c), record the evidence for calling it
that (a green re-run of the identical tree, plus the suspected
mechanism). Class (d) was adopted on 2026-12-25.

**Quality metric:** subset-miss rate = (a)-classified failures per
merges to main. It is reported with the pipeline bottleneck numbers
and is expected to trend toward zero as co-location improves. If it
does not, the subset system itself is the top pipeline bottleneck.

## Seed entry — PR #115 (Legacy deletions), 2026-12-25 — worked example

PR #115 retired the legacy Play pages (`addition-play.html`,
`cancellation-garage.html`). The old full pre-merge gate caught the
breakage: 10 suites failed with ENOENT on `addition-play.html`
(environment, holiday-effects, holiday-new-year, release-check,
play-capacity, visual-harmony, navigation-terminology, play-controls,
theme-switch, no-zoom) — suites that boot or enumerate the Play
pages, plus the seasonal effects that decorate every page.

Classification, had this failed post-merge under the subset model:
**(a) SUBSET MISS** — the deleted pages' own areas (addition,
cancellation) do not own those 10 suites, so a naive directory
selection would not have run them.

Design consequence, built into `scripts/test-map.cjs` from day one:
the **page rule** — a change to (or deletion of) any root HTML page
also selects the page-booting / page-enumerating suite set
(`PAGE_SUITES`), whatever area the page belongs to. The map lock
suite (`affected-tests.test.cjs`) carries this as a spot-check named
for this entry. This is the loop working as intended: a failure
class identified once becomes a selection rule, not a hope.

## Entries

### 2026-12-25 — PR #117 + PR #118 / main runs 51805065538 and 51810171770 — CORRECTED ENTRY
- Failing check(s): deploy-cloudflare job, step "Verify Cloudflare deployment" (`scripts/cloudflare/verify-deployment.cjs`) — exit code 1 after all 6 attempts, in both runs. Both runs' verify jobs ran the FULL inventory on the merged tree and passed; prepare passed; the deploy steps themselves succeeded and published. (Run 51810171770 was the merge run of PR #118, which carried this log's original entry — it failed identically, which is what prompted reading the step log.)
- Classification: **(d) STALE GATE DEFINITION** (adopted 2026-12-25; this entry replaces the original (c) flake classification, which was wrong). Established cause: **stale gate definition in pinned trusted tooling** — the verifier the deploy job runs is checked out from `TRUSTED_TOOLING_SHA` (cc0d1de), whose required-pages list still demands `addition-play.html` (and `cancellation-garage.html`). PR #115 legitimately retired those pages and updated the repo-side verifier on main (6efe15a), but the pinned copy never advanced, so the gate has been requiring a deliberately deleted page on every main run since.
- Evidence: the step log (read 2026-12-25 in the owner's authenticated session) shows the identical assertion on every attempt of both runs, from the first second: `test/: required page addition-play.html missing from artifact` (AssertionError at verify-deployment.cjs:181, verifySlice). The production slice verified fine on every attempt. Deterministic and immediate is the opposite of the propagation mode the original entry inferred from the step's duration alone; the duration was just the retry budget being spent on a failure that could never clear. Reproduced locally 2026-12-25: the pinned verifier, run against a faithfully assembled two-slice artifact (production 0fb2dba, test 5106252), fails with the identical message; the corrected verifier (main's current file) passes the live site completely on the first attempt. Not (a): no subset selection exists on main and the failing check is not a suite. Not (b): all suites passed on the exact combined trees and neither merge broke site content. Not (c): same assertion, same values, every attempt, both runs, and a local deterministic reproduction.
- Fix (code): the verifier fix already exists on main (6efe15a, PR #115). What is missing is the `TRUSTED_TOOLING_SHA` advance that makes the deploy job run it — staged as a separate decision package for the owner (pin advance is never advanced silently). The earlier candidate fix in the original entry (lengthen the retry budget) is withdrawn: the budget was never the problem.
- Selection/structure improvement: none for subsetting. Process note: a gate that reads its requirements from a pinned tree needs its requirements re-audited whenever a change retires something the gate enumerates — PR #115 updated every repo-side surface and the pinned surface was the one place that audit could not reach by construction.
- Corrected counts after this entry: 2 recorded post-merge failures under the new model, both this single root cause, both class (d); (a) 0, (b) 0, (c) 0, (d) 2 after correction. Subset-miss rate: 0.

## Main-run ledger (since PR #117, the first merge under the subset model)

Every `push` run on main, from the Actions record. A red run MUST
have an entry below (or an explicit same-root-cause line here)
before the next merge lands — an unlogged red run is itself a
process failure, because the subset-miss rate is computed from
this log.

| Main run | Merge | Result | Entry |
|---|---|---|---|
| 51805065538 | PR #117 (aeedfc9) | red — deploy-cloudflare / Verify Cloudflare deployment | corrected entry below (stale gate definition) |
| 51810171770 | PR #118 (5106252) | red — same step, same assertion | corrected entry below (stale gate definition) |
| 51818609595 | PR #119 (536d354) | red — same step | completion entry below (same root cause, previously unlogged) |
| 51819466278 | PR #120 (debf3ec) | red — same step | completion entry below (same root cause, previously unlogged) |
| 51820828043 | PR #121 (3b0e45c) | green — first fully green run under the new model | pin advance landed the verifier fix |
| 51824195012 | PR #122 (0fdb85e) | green | — |

## Entries (continued)

### 2026-12-25 — PR #119 + PR #120 / main runs 51818609595 and 51819466278 — COMPLETION ENTRY
- Failing check(s): deploy-cloudflare job, step "Verify Cloudflare deployment" — identical to the two runs in the corrected entry above (job/step record read from the Actions API 2026-12-25: verify job green on the full inventory in both runs, prepare green, deploy step failed at live verification).
- Classification: **(d) STALE GATE DEFINITION** — same root cause as the corrected entry (pinned verifier requiring the pages PR #115 retired). Not (a): no subset selection exists on main and the failing check is a post-merge-only exception (see WORKFLOW_STEPS in `scripts/test-map.cjs`). Not (b): all suites passed on the exact combined trees. Not (c): deterministic, identical assertion, and already locally reproduced in the corrected entry.
- Evidence: this entry exists because the original log recorded only the first two red runs; the pipeline-principles audit (2026-12-25) compared the log against the full Actions record and found these two runs missing from it. The log, not the classification, was incomplete.
- Fix (code): already landed — PR #121 advanced `TRUSTED_TOOLING_SHA` to 536d354, and the two main runs after it (51820828043, 51824195012) are fully green.
- Selection/structure improvement: the main-run ledger above is now part of this log, with the rule that every red main run is entered or explicitly cross-referenced here before the next merge. The workflow-step inventory lock in `affected-tests.test.cjs` also now declares this check as a named post-merge-only exception whose requirements live in pinned tooling, so a future requirements change in a deletion PR has a declared surface to audit against.
- Corrected totals after this entry: 4 red main runs under the new model, all one root cause, all class (d); (a) 0, (b) 0, (c) 0, (d) 4 runs / 1 root cause. **Subset-miss rate: 0 per 6 merges to main since PR #117.**

<!-- New post-merge failures go here, newest first:
### YYYY-MM-DD — PR #NNN / main run <id>
- Failing check(s):
- Classification: (a) subset miss | (b) combined-tree interaction | (c) flake | (d) stale gate definition
- Evidence:
- Fix (code):
- Selection/structure improvement (required for (a)):
- Subset-miss rate after this entry: X per N merges
-->
