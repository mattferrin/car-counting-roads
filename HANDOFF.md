# Counting Worlds reliability handoff — 2026-12-05

## Little Treasures SVG integration (2026-12-13, TEST ONLY)

All 58 supplied SVGs live byte-exact in `art/little-treasures/`
(manifest hashes verified; `little-treasures.test.cjs` re-checks
them) and render through a generated inline sprite,
`little-treasures.js` (rebuild: `node
scripts/build-little-treasures.cjs`). The sprite preserves each
asset's geometry/colors exactly — only internal ids are scoped
per symbol — and ships as a script so the assembler content-hash
gives exact cache invalidation. Native decorative emoji are gone
from rendered UI (source audit in the same test): victory stamps,
empty slots and 5/10/50/100 quantity tiles; the pickup mitten
replaces the eraser graphic and all user-facing erase language
("Pick up a stamp and collect it", armed state, total unchanged;
internal names still say eraser); sound/eyes/hide-eyes/point-up/
check/hourglass/power+transfer-bolt controls; celebration
particles, cheer, chest pile and locked mini chests
(treasure-chest-closed); cancellation discovery world icons;
Christmas particles/topper from `holidays/christmas/` (modular
pack, scheduling untouched). The big treasure chest keeps its
animated lid/glow/spill choreography — treasure-chest-open and
controls/swap have no current use case and ship unused rather
than forced in. Approved mermaid/camper/monster-truck gameplay
art and counting sprites are untouched (mode picker: worlds/car
asset, approved mermaid symbol). Light harmonization only: warm
cream shelf, artwork-first tokens/tiles, teal mitten/fusion
accents, choice-button alignment. Ghost examples stay dashed +
muted against solid earned stamps; a crossing stamp (bridge/
crown, worth one) cannot read as a quantity tile. Pointers
unchanged; `/test/` only.

## Pattern Victories fusion choreography (2026-12-12, TEST ONLY)

Refinement of the iteration-2 fusion beat on `main` HEAD for
`/test/` only; pointers unchanged. The single ~850ms fusion is
now staged waves (`PV.fusionWaves`): independent fusions run in
parallel in one wave, dependent fusions are sequential waves in
ascending denomination order, and no intermediate boundary is
skipped (49→50 shows ones→5, fives→10, tens→50; 99→100 chains
all four). Each wave is Establish (~900ms: actual constituents
in their collected positions, grouped with plus signs and an
equation line) → Converge (~700ms: constituents physically move
to the group centre, awaited WAAPI) → Fuse/recognize (~900ms:
numeral tile held where its constituents converged, equation
complete, next wave's constituents ringed); later dependent
waves 600/650/850ms. Completion sequences arrival → structure →
rosette → transfer flights → fusion on animation completion,
celebrations dim while the mathematics owns attention, the
shelf is framed in view before the first wave, tiles FLIP-slide
into settled order, and starting the next problem settles
instantly with no mandatory waiting. Reduced motion keeps the
staged holds/equation without movement. Loose-ones identity
follows collection order (`collectedSeq`), so a late-swept or
erased stamp shows its actual glyph. Coverage:
`pattern-victories.test.cjs` (fusion-wave property tests, stage
order in both quests, parallel/dependent chains, interrupt and
resize mid-fusion, reduced motion) plus full suite per
AGENTS.md; recordings + keyframes in
`~/workspace/pattern-victories-work/recordings-fusion/`
(frame-reviewed at stage boundaries with measured durations).
Child playtesting remains the next validation gate.

## Pattern Victories iteration 2 (2026-12-12, TEST ONLY)

Refinement of the prototype below on `main` HEAD for `/test/`
only; pointers unchanged. Detector now uses exact
complete-repeating-unit semantics (`ABA`/`ABCAB` are valid
cores; `ABAB`/`ABCABC` are not primitive). One derived
presentation state (`PV.derivePresentation`, from the actual
planned/visible/enabled choices) drives prompt, fork, bonus
target, grouping, eraser and accessibility — no arrows when no
pattern or invitation is underway, no impossible invitations,
mismatch/unavailable/forced contexts per the iteration-2
handoff table. Visual grammar is whitespace-first with atomic
units (long cores stack), fork arrows are DOM-measured
orthogonal branches with marker heads, settled collection is
clean numeral tiles with temporary constituent fusion
(5 ones→5, 2 fives→10, 5 tens→50, 2 fifties→100), and reward
choreography runs from before/after snapshots so no earned
stamp is ever shown in two places at once and the counter shows
arithmetic and bonus as two increments. Coverage:
`pattern-victories.test.cjs` (exhaustive exact-core oracle,
presentation fixtures, both-quest real-UI contexts,
choreography/fusion boundaries) plus the full suite per
AGENTS.md; visual QA screenshots in
`~/workspace/pattern-victories-work/shots-iteration2/`.
Child playtesting is still the next validation gate.

## Pattern Victories (2026-12-12, TEST ONLY)

Prototype on `main` HEAD for `/test/` only; production, Ayan and
Aliya pointers remain `5aee84ca16df9fdd9682de3002ef81d566842f6f`
until Matt play-tests and explicitly promotes. The victory shelf
is now a pattern playground: collected denominations (1/5/10/50/
100) above, the child's active stamp sequence beneath, and a fork
to truthful next-problem choices — pre-drawn plain (star) and
crossing-a-ten (10) normal categories plus the Super chest
opportunity. Two repeated units are recognized, a third earns
exactly one rosette bonus into the same victory total; generated
invitations show two example units plus one empty continuation.
Power/transfer/peeked/unplanned wins bank directly and freeze the
attempt; the eraser transfers an active stamp to collected
without losing the win. Aliya's gentle profile and Easy get no
pattern choices or bonus. Pure ledger/detector/generator logic is
`pattern-victories.js`; UI and choice planning live in
`power-of-ten.js`; coverage is `pattern-victories.test.cjs`
(pure + real-UI both quests) plus the full suite per AGENTS.md.

## Deployment model (since Dec 2026)

One canonical source: the repo root. The site deploys it as four
environments from four snapshots, via `.github/workflows/deploy-pages.yml`
(GitHub Actions; the Pages source is Actions, not branch deploy):

- `/` production, from the `PRODUCTION_SHA` pointer commit — Classic E mermaid.
- `/test/` staging, from the workflow run's HEAD commit — Classic E.
- `/ayan/` Ayan's environment, from the `AYAN_SHA` pointer commit — Classic E.
- `/aliya/` Aliya's environment, from the `ALIYA_SHA` pointer commit — Berry Star.

`/test/` follows HEAD, so iterating there is free: every push to main
redeploys it. Ayan, Aliya and production only move when their pointer moves.
The mermaid is a small runtime branch in each HTML page (path contains
`/aliya/` → swap Classic E refs to Berry Star), placed with the first-paint
inline script so it runs before any game script builds objects. Titles
carry no environment marker anywhere. The workflow assembles the slices
with `scripts/assemble-pages.cjs`, verifies every deployed byte against
its snapshot blob, writes `release.json` per slice, and runs the full
suite once, on that run's HEAD source. A pinned snapshot was
suite-verified when it was promoted, so a deploy never re-runs an old
snapshot's own tests. A run whose pointers or HEAD are no longer current
skips the deploy, so a stale run can never overwrite a newer release.

Promotion is updating a pointer (`PRODUCTION_SHA`, `AYAN_SHA` or `ALIYA_SHA`) to a
verified HEAD commit; rollback is pointing it back. Each pointer update is an
ordinary commit to `main`. Never edit production by hand.

## Current release status

- Production is v27 (`7402082` is the pointer): Super Mystery first-visit
  mode picker, staged treasure win, Classic E.
- Aliya is v28 (`b45eb8a` is the pointer): the same content Aliya had via
  the old `test/` folder, Berry Star.
- Ayan is `b45eb8a` (`AYAN_SHA`, the same commit as Aliya's pointer for now):
  `/ayan/` serves the old code, Classic E, until Matt promotes it — the new
  quest profiles and `/ayan/` wiring live in `/test/` only until then.
- HEAD is `b45eb8a` plus the deployment files; the v28 feature (mode picker
  as first paint) is the only unpromoted change, and it is test-only until
  Matt play-tests it.
- Baseline at `7402082` (before the migration): all 48 suites green, root
  and old `test/` folders both exit 0.
- First Actions deploy (run #1, Dec 5) FAILED in the production-slice
  suite on a flaky `quest-prediction` test: the fresh problem after
  `#new-mystery` is random, and a landmark click can legitimately solve it
  (~1 run in 8). Reproduced locally; fixed in the canonical draft by
  retrying with a new problem until a landmark move leaves the game ready
  (8/8 passes after the fix). The game code was never broken. The deploy
  gate now runs the suite once, on HEAD, so an old snapshot's own flaky
  tests can never fail a deploy.
- The canonical refactor (Dec 2026) deleted the old `test/` folder, unified
  the suites at the root (26 suites), and added `environment.test.cjs`
  (Classic E at `/` and `/test/`, Berry Star at `/aliya/`, no "(Test)"
  titles). The old per-folder promotion process is retired; see
  `workspace/counting-worlds/promotion-architecture-review.md` for the
  verified repo facts and the decision record.

## Next action

1. Verify the live four environments after the first Actions deploy:
   `/release.json`, `/test/release.json`, `/ayan/release.json`,
   `/aliya/release.json` name the expected SHAs; prod quest serves `?v=27` with Classic E, test and Aliya
   serve `?v=28` (Aliya with Berry Star, test with Classic E).
2. Matt play-tests the test links (v28 first paint).
3. Only on his explicit yes: promote v28 by updating `PRODUCTION_SHA` to
   the verified HEAD commit, then verify production the same way. Rollback
   is the pointer back to `7402082`.

## Writing and pushing

Browser publication is authorized by the user and works through GitHub's
normal Upload files interface in the authenticated session. The GitHub
connector's write API returns 403 (the App lacks write access) and
ordinary `git push` lacks credentials; these are access-method limitations,
not missing user permission. Public Git fetch works. Web upload does NOT
preserve subdirectories (it flat-stages at the upload folder), so a
multi-file landing takes one commit per folder; "Delete directory" in the
web UI removes a whole folder in one commit. Do not start a new auth flow
(`gh auth login`, PATs, tokens in chat or in Git commands).
