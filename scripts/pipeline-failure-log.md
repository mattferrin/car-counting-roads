# Pipeline failure log — the failure-learning loop

Every failure of the post-merge gate on `main` (full inventory red
after a merge) gets a short review here, classified into exactly one
of:

- **(a) SUBSET MISS** — the failing check was directory-scoped but
  not selected for that PR, or its subject was not co-located with
  the change that broke it. The fix is not closed by fixing the code:
  it includes the map / co-location / structure change that makes
  this class of break fail on the branch next time.
- **(b) COMBINED-TREE INTERACTION** — genuinely only visible with
  everything merged. This is the class the main gate exists for; no
  honest subset change would have caught it.
- **(c) FLAKE** — non-deterministic, with the evidence for calling
  it that (a green re-run of the identical tree, plus the suspected
  mechanism).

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
- Classification: **NOT (c). This entry replaces the original (c) flake classification, which was wrong.** Established cause: **stale gate definition in pinned trusted tooling** — the verifier the deploy job runs is checked out from `TRUSTED_TOOLING_SHA` (cc0d1de), whose required-pages list still demands `addition-play.html` (and `cancellation-garage.html`). PR #115 legitimately retired those pages and updated the repo-side verifier on main (6efe15a), but the pinned copy never advanced, so the gate has been requiring a deliberately deleted page on every main run since. Proposed taxonomy addition, recorded here as a PROPOSAL for the owner's decision, not adopted by this edit: **(d) STALE GATE DEFINITION** — the check's own requirements no longer match the intended state of the tree (distinct from (a) the check was not selected, (b) working code broke in combination, (c) non-determinism). Until (d) is adopted, this entry stands as the recorded instance the proposal is based on.
- Evidence: the step log (read 2026-12-25 in the owner's authenticated session) shows the identical assertion on every attempt of both runs, from the first second: `test/: required page addition-play.html missing from artifact` (AssertionError at verify-deployment.cjs:181, verifySlice). The production slice verified fine on every attempt. Deterministic and immediate is the opposite of the propagation mode the original entry inferred from the step's duration alone; the duration was just the retry budget being spent on a failure that could never clear. Reproduced locally 2026-12-25: the pinned verifier, run against a faithfully assembled two-slice artifact (production 0fb2dba, test 5106252), fails with the identical message; the corrected verifier (main's current file) passes the live site completely on the first attempt. Not (a): no subset selection exists on main and the failing check is not a suite. Not (b): all suites passed on the exact combined trees and neither merge broke site content. Not (c): same assertion, same values, every attempt, both runs, and a local deterministic reproduction.
- Fix (code): the verifier fix already exists on main (6efe15a, PR #115). What is missing is the `TRUSTED_TOOLING_SHA` advance that makes the deploy job run it — staged as a separate decision package for the owner (pin advance is never advanced silently). The earlier candidate fix in the original entry (lengthen the retry budget) is withdrawn: the budget was never the problem.
- Selection/structure improvement: none for subsetting. Process note: a gate that reads its requirements from a pinned tree needs its requirements re-audited whenever a change retires something the gate enumerates — PR #115 updated every repo-side surface and the pinned surface was the one place that audit could not reach by construction.
- Corrected counts after this entry: 2 recorded post-merge failures under the new model, both this single root cause; (a) 0, (b) 0, (c) 0 after correction. Subset-miss rate: 0.

<!-- New post-merge failures go here, newest first:
### YYYY-MM-DD — PR #NNN / main run <id>
- Failing check(s):
- Classification: (a) subset miss | (b) combined-tree interaction | (c) flake
- Evidence:
- Fix (code):
- Selection/structure improvement (required for (a)):
- Subset-miss rate after this entry: X per N merges
-->
