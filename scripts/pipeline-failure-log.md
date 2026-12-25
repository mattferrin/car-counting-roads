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

### 2026-12-25 — PR #117 / main run 51805065538
- Failing check(s): deploy-cloudflare job, step "Verify Cloudflare deployment" (`scripts/cloudflare/verify-deployment.cjs`) — exit code 1 after all 6 attempts. The same run's verify job ran the FULL inventory on the merged tree and passed (2m33s); prepare passed; the deploy step itself succeeded and published.
- Classification: (c) flake
- Evidence: Cloudflare propagation slower than the verifier's bounded retry budget (delays 3/6/12/20/20s ≈ 61s of delay; the step ran 65s, 15:15:19–15:16:24Z, and exhausted its attempts). The verifier's own header documents this exact mode — a previous release identity still served after a successful upload, the same deployment verifying correctly later. Nothing was changed or re-deployed afterwards: at 15:19–15:23Z the live site verified coherent on independent checks (both slices' release.json name the expected SHAs — /test/ at the merge SHA aeedfc9, production at 0fb2dba with test_sha aeedfc9, one shared built_at; a test-slice page serves; a missing page returns 404). A persistent byte or identity mismatch would still have been failing then. Not (a): the failing check is not a suite and no subset selection is involved on main. Not (b): all 128 suites passed on the exact combined tree and the merge changed no site content.
- Fix (code): none in this entry. Candidate for a separate reviewed decision if this recurs: lengthen the verifier's propagation retry budget (the delays are tuned constants in verify-deployment.cjs). One occurrence is a flake; a pattern would make it a budget bug.
- Selection/structure improvement: none (not applicable — classification (c)).
- Subset-miss rate after this entry: 0 (a) in 1 recorded post-merge failure under the new model.

<!-- New post-merge failures go here, newest first:
### YYYY-MM-DD — PR #NNN / main run <id>
- Failing check(s):
- Classification: (a) subset miss | (b) combined-tree interaction | (c) flake
- Evidence:
- Fix (code):
- Selection/structure improvement (required for (a)):
- Subset-miss rate after this entry: X per N merges
-->
