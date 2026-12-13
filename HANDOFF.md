# Counting Worlds reliability handoff — 2026-12-05

## Completion stage: pattern is the actor (2026-12-13, TEST ONLY)

Matt's playtest corrections: (1) the completion outline seemed
to outline where the reward goes, then vanished before the
rosette appeared in added space — the outline now persists
through the rosette reveal, whose slot is reserved inside the
enclosure from the first completion frame (enclosure padding
reserved too, no layout jump); (2) suppressing the celebration
stage on pattern completion was an over-correction of "focus
only on the pattern" — the separate celebration display is
back, with the PATTERN ITSELF as the actor: actual completed
units (ghost examples still ghosted) dance rhythmically
centre-stage with a triumphant/magical motif and the rosette
as final beat, no character/prop backdrop, Christmas particles
subdued, guaranteed seasonal music in its own slot after the
motif. Sequence: shelf outline/shake/notes -> rosette inside
outline -> collapse/transfer/fusion -> stage pattern dance ->
seasonal slot -> continuation (completion gate preserved).
Collection-induced completions present the same stage via the
quests' `onPatternCompletion` hook. Ordinary wins: the earned
stamp keeps joining the animation but in its own left medallion
zone; actor/prop shift right and wide-travel dances use
contained variants — measured zero stamp/actor/prop overlap
across all 229 compositions at 390px. Stage-bottom Christmas
icons raised (fall 84px -> 72px) so each is recognizable,
still slightly tucked.

## Child-perspective continuation grammar (2026-12-13, TEST ONLY)

Matt's playtest: Power lesson completed (28+3=31), banner showed
the banked tray, then a fresh generated invitation (ghost
star/bridge/bridge units + purple holes), then a single
"New Mystery" button for the required transfer — no arrows, no
stamp choices. The child appeared directed to continue a pattern
they never chose, when the transfer win actually banks and fills
no slot. Root cause: forced states derived `slotsInactive` but
still rendered invitation examples + holes, and a post-completion
invitation created in the ledger was presented before the
transfer. Inactive styling was not a truthful signal.

Fix: one grammar in `PV.derivePresentation` (`canChoose` /
`paused` / `preview` inputs), rendered identically in both
quests. Genuine choice = fork arrows from active future holes to
every stamp button (the picked stamp really fills the next
hole); chosen problem in progress = translucent preview in its
hole with inactive continuity holes, no fork; everything else =
PAUSED: earned sequence only in a dashed grey enclosure with a
pause badge and non-actionable desaturated tokens below the
banked-tray divider — no examples, holes, fork, bonus target,
preview or mitten — or banked tray only when nothing is earned.
The transfer button carries the transfer bolt it banks (never a
pattern stamp); Power keeps its gold bolt. A fresh invitation
created by a completion that also triggered Power waits in the
ledger and is revealed unchanged, with choices + arrows, only
after the transfer. Resume/reload/navigation with a transfer
owed now presents the single transfer continuation itself
(`transferEntry` in both quests; level/test-problem/mode-switch
bypasses guarded), instead of a mode picker over a replayed
lesson. Power + transfer non-optional, completion gate, frozen
pattern, banked separation, pending preview, fill-the-holes,
seasonal slot and exactly-once accounting preserved.

Audit (child reading -> UI now; fixtures in
`pattern-victories.test.cjs`, screenshots in
`child-perspective/`):

| State | Child reading | UI |
|---|---|---|
| Entry / ordinary win / generated invitation | I choose a stamp; it fills the next hole | examples + active holes + fork to stamp buttons + bonus target |
| Exploration (incl. departure retirement) | I choose; my stamp extends my sequence | earned + trailing holes + fork (was: no fork) |
| Recognized | I choose; matching completes for a bonus | grouped units + holes + fork + bonus target |
| Departure / recovery | I chose differently; I can still recover | sequence in place + holes + fork |
| Mismatch | I choose what comes next; no bonus promised | prefix grouped, remainder + holes + fork, no bonus (was: no fork) |
| Unavailable expected | I choose among the real stamps; it fills the hole, no bonus this step | active holes + fork to real choices, bonus withheld (was: inactive holes, no fork) |
| Post-completion | Pattern paid; now I choose the next one | dance gated with no buttons, then fresh invitation + fork (or Power, below) |
| Power pending | No choice; Power next, pattern waits | single gold Power button, paused sequence / tray only (was: invitation + inactive holes) |
| Power lesson | No choice; lesson, pattern waits | lesson panel, paused strip / nothing, no preview |
| Transfer next | No choice; one more mystery banks a bolt, pattern waits | single transfer-bolt button, paused sequence / tray only, NO invitation or holes (the bug) |
| Transfer problem | Solving the required one; pattern waits | transfer identity, paused strip / nothing |
| Super choice | I choose the chest; it fills only if I don't peek | fork incl. chest button, contingent preview in hole |
| Peek fallback | Chest gone; this win banks, pattern waits | preview + examples + holes dissolve to paused at peek (was: holes restored) |
| Unplanned / single continuation | No stamp chosen; win banks | paused sequence / tray only |
| Easy (frozen attempt) | No pattern here; wins bank | paused earned stamps, no holes/examples |
| Aliya gentle | Shells collect; no pattern | legacy shell shelf, no pattern layer |
| Resume: completed | I choose the next stamp | entry invitation/exploration + fork |
| Resume: unfinished chosen | My stamp is filling its hole | preview restored in strip |
| Resume: Power pending / transfer owed | No choice; the forced step is next | Power / transfer entry, paused, single button (was: transfer resume fell to mode picker) |
| Resume: unfinished unplanned | Win banks, pattern waits | paused strip |

Evidence: `child-perspective/` (390px headless Chromium:
transfer-next with fresh invitation = tray + single button only,
transfer problem, after-transfer invitation + choices + arrows
both quests, paused earned attempt, Power-pending paused,
exploration and mismatch forks; qa.log facts, no overflow).
Not verified: Tesla/iOS/physical devices, literal listening,
child comprehension — Ayan playtesting is the gate. Pointers
unchanged; `/test/` only.

## Pattern completion finishes before Power; Power non-optional (2026-12-13, TEST ONLY)

Matt completed a pattern on a Power-triggering win and went
straight to Power Mystery — the outline/dance/notes/collapse
never happened. Root cause: the banner (with the live gold
Power button and an "ordinary mystery instead" bypass) was
presented before the completion choreography, so one tap
preempted it. Fixed with a completion gate: while a completed
pattern celebrates — outline/dance/notes, rosette, collapse/
transfer, fusion, collection, and the guaranteed seasonal slot
(quest-celebration now exposes a done() promise that resolves
only after the seasonal music fully plays; a muted slot is
brief) — no continuation is presented at all (buttons hidden
and disabled, layout held). Only when the celebration is 100%
finished does the next thing appear: Power Mystery if due,
otherwise the fresh invitation choices. Applies to spontaneous,
generated, Super and collection-induced (mitten) completions in
both quests; a 30s stall guard can never trap the child.

Power is now non-optional, superseding the decline path: the
"ordinary mystery instead" button, the mid-lesson exit (which
converted to an ordinary problem), mode switches, difficulty
switches, test-problem buttons and entry/navigation deferral
are all removed or guarded. Once Power is offered, the lesson
and its required transfer are the way forward; entry/resume
with Power pending presents the Power Mystery itself. After
lesson + transfer, pattern choices resume with the frozen
attempt and fresh guidance as before. Evidence:
`power-sequencing/` (390px: dance gated with no buttons, Power
presented alone after, lesson with no exit; qa.log timings).
Pointers unchanged; `/test/` only.

## Pattern Victories pending preview + incomplete couples + completion dance (2026-12-13, TEST ONLY)

Matt's playtest: invitation bridge-star | bridge-star, click
bridge, and nothing showed that this problem's bridge was filling
the next hole; after earning it, the bridge sat singular followed
by a couple of holes instead of as part of an incomplete couple.
Fixed both. The chosen stamp now previews translucent (dashed
purple outline, readable icon, gentle breathe; static under
reduced motion) inside the exact next hole for the whole problem
— guided, exploration, recognized, departure/recovery and entry
first pick, both quests — and solidifies in that same slot on
solving, holes replenishing after. Preview is presentation only
(no ledger event); it restores from the persisted pending choice
on resume/reload, replaces cleanly on the next choice, and never
shows for forced Power/transfer. The Super chest preview is
contingent (small "?" badge, aria "if solved without peeking, not
earned yet") and dissolves immediately on peek; the fallback win
banks, pattern unchanged, no departure counted. Declining Power
now presents the ordinary stamp choices (pattern-enabled levels)
instead of an unplanned random problem, so the declined-to stamp
is genuinely chosen and previews in its hole; Easy/gentle keep
the immediate ordinary problem.

Partial continuations group as incomplete units in every state:
earned stamps, the pending preview and the hole that completes
the current unit share one grouping — (bridge □),
(bridge preview □), (earned bridge + star preview) — for
guided and recognized cores 2-4 and departure/recovery
fragments. Extra trailing holes sit outside the unit, distinct
from the completing hole, never revealing the missing stamp.
Completion now celebrates the structure before collapsing it:
the entire completed pattern (ghost examples still ghosted,
earned units solid) gets a glowing gold outline enclosure, the
whole pattern shakes gently as one object with units bouncing
rhythmically inside it, four synchronized notes, held ~1.25s —
then rosette, transfer and fusion as before. The pattern itself
is the performance: no randomized character stage competes on a
pattern completion (ordinary wins keep it, Super keeps its
chest); seasonal backdrop particles dim during the dance and the
guaranteed seasonal music keeps its own slot after, never over
the pattern notes. Reduced motion: outline + hold, no shake.
Collection-induced completion gets the same beat. No glowing
connector to the celebration below (Matt flagged it confusing).
Evidence: `pending-preview/` (390px screenshots + qa.log: exact
bridge scenario invitation -> preview in problem -> earned
incomplete couple, Super contingent preview, completion dance
with no character stage). Pointers unchanged; `/test/` only.

## Pattern Victories fill-the-holes correction (2026-12-13, TEST ONLY)

Matt's playtest caught earned stamps rendering on a detached row
above the ghost example units while the continuation holes below
stayed empty. Fixed: one chronological sequence in place in every
state. Guided invitations use the recognized two-row grammar —
ghost examples demonstrate on the top row; the child's earned
stamps fill the continuation positions on the row below in
chronological order whether or not they match (AC, ACA, ACAB all
extend the same sequence), with at least two replenishing future
holes immediately after the last earned stamp (more while a longer
core needs them). Paused/unavailable invitations keep the same
structure with inactive holes and no fork/bonus promise. Stamp
arrival flights target the earned token by event id, so they land
filling its slot; fork arrows originate from the union of the
active future holes. Departure counting, retirement, cooldown,
bonus exactly-once, banked/building separation, and mitten
collect/collapse are unchanged.

Post-completion guidance (same round, Matt's playtest): the
iteration-1 any-bonus 6-win invitation cooldown left the first
pick after completing a pattern unguided, so it is removed.
After spontaneous, generated, or collection-induced completion,
a fresh optional pattern is offered immediately and revealed
with the continuation choices once the completion beat settles.
Bonus-farm economics are bounded by complexity progression
instead of a waiting period: generatedLevel rises with every
bonus, cores lengthen 2 -> 3 -> 4 (plain AB revisited only
every fourth invitation), typical generated cycle 3-4 arithmetic
wins per bonus, discovery 6+, and every stamp still requires a
correctly solved problem. The cooldown mechanism remains only
for invitation retirement/staleness, where the child chose
their own direction and exploration is intentional.

Fork geometry + in-problem strip (same round, Matt's nitpicks):
the fork was often first rendered while the banner was hidden,
measuring zero rects and keeping fallback-fraction endpoints
that pointed nowhere near the buttons (audit: up to ~165px error
wide, ~49px at 390px). renderFork now retries until measured,
then remeasures after the entrance settle and once late; audit
across entry/matching/departure/recovery/recognized/
post-completion, both quests, 375/390/430/wide/landscape, after
settle/scroll/resize: endpoint error mostly <=0.3px, worst
~4px wide before the late pass, 0 after resize. Origin is the
union of the active future holes. The in-problem pattern strip
shows the whole continuity context — ghost examples, earned
stamps in place, inactive future holes — in compact styling
with no fork or bonus target, instead of only two empty
circles. Evidence:
`fill-the-holes/` (390/375px screenshots + qa.log). Pointers
unchanged; `/test/` only.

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

## Musical Victory Surprises and Completion Consistency (2026-12-13)

Shared presentation-only celebration system for both quests
(`quest-celebration.js` / `quest-celebration.css`), replacing
subtraction's three fixed surprise combinations per theme and
addition's particle burst. Compositional: primary actor x
compatible secondary x compatible dance x compatible motif —
12 actors, 4-5 curated secondaries each, 12 dances, 12 original
motifs (2 per personality), 229 actor/secondary/dance
compositions, all canonical Little Treasures art, no native
emoji. Original successful combinations preserved and lead each
theme (truck+speed-puff+wheelie, dolphin+water+leap). Selection
is a private seeded RNG with shuffled actor bags and
recent-history exclusion; it never touches problem generation,
cadence or pattern eligibility. Deterministic fixture:
`quest-celebration-preview.html` shows every composition; tap to
play dance+motif.

Lifecycle (authoritative, `QuestCelebration.lifecycle` phases
math -> narration -> accounting -> collection -> continuation ->
performance -> seasonal): answer established, zero-ones narration
awaited (`speakLine` now returns a promise), victory recorded
exactly once, collection/pattern/fusion presented, continuation
controls live throughout, then the short musical performance
below the controls. Pattern/fusion outrank decoration (stage
hidden until its beat); pickup mitten cancels the performance;
rapid continuation cancels stage, timers and already-scheduled
notes; theme switch re-renders a compatible still composition
without replay; mute/visibility silence sounding audio via an
audio epoch without cancelling pending beats. One audio context:
the quest's, with its gesture unlock; a suspended context means a
silent dance, never a late burst. Power of Ten completion
callback is awaited; Power tones use the shared context;
`presentWin` returns its presentation promise. Guided Power
banner sits directly after the lesson in BOTH operations
(addition gained subtraction's relocation), ordinary/transfer in
the upper home, Power-exit restores the ordinary home; single
continuation button, no clones.

**Guaranteed seasonal-music slot (Matt's steer, 2026-12-13):**
when a holiday pack is active — on the holiday itself included —
its full music always gets its own deliberate moment, sequenced
after the victory motif's cadence tail (and after Super's chest
cheer and collection), never overlapping narration, Power music
or the motif, never suppressed by the random system. Future
holidays plug in by registering `{name, icons, notes, stepMs}`;
no rotation/scheduling architecture was built. The Christmas
pack is currently always active (`ACTIVE_HOLIDAY='christmas'`),
so the guarantee includes Christmas Day. Mute stays silent;
rapid continuation cancels; the child is never trapped. The
holiday layer no longer starts competing jingles/snowfall on
quest pages (even if the celebration module fails to load);
Play pages keep their original solve moment.

Validation: full suite per AGENTS.md (see commit), adversarial
review findings fixed (Super seasonal slot, narration await,
cadence-tail overlap, mute/theme audio epochs, compatible theme
switch, Power-exit banner), rendered QA at 375/390/wide/landscape
plus preview grid, offline WAV renders of all motifs and the
seasonal sequence. Not verified: literal listening, Tesla/iOS
devices, child comprehension. Deployed to /test/ only;
production/Ayan/Aliya pointers unchanged.

## Christmas variety (2026-12-13, test only)

Matt asked for the greatest amount of different Christmas pictures
falling instead of the alternating snowflake/tree pair. Every
falling/riding pool now draws from all eleven supplied Christmas
assets (bell, candy, cookie, elf, present, reindeer, santa,
sleigh, snowflake, snowman, tree) in shuffled bags — the whole
set shows before any icon repeats, never back-to-back: ambient
fall (14 narrow / 18 wide, slightly larger), quest seasonal-accent
stage particles (eight different per celebration, shuffled),
move-burst riders (rotate across bursts via a persistent queue),
and solve snowfall (shuffled per burst). Vocabulary rule,
reduced-motion silence, fusion-focus dimming and the guaranteed
seasonal-music slot unchanged. Validation: full suite per
AGENTS.md, headless Chromium at 390px (ambient 14 flakes / 11
distinct, accent 8/8 distinct, no overflow). Deployed to /test/
only; production/Ayan/Aliya pointers unchanged.

## Mathematically Integrated Victory Presentation (2026-12-13, test only)

Completion is now one framed composition in both quests: solved
equation, banner (cheer, collection shelf, continuation choices,
musical stage), and the completed board in the same viewport as
far as it fits, in sequence math -> emphasis -> celebration ->
continuation. Baseline defect fixed: addition's caption-clearance
scroll could yank equation/stage/choices entirely offscreen at
performance start (375x667, landscape, wide); it now yields while
the celebrate banner shows.

How: completion compaction in `quest-celebration.css` (equation
card, banner, board headings shrink; board objects/groups never
shrink; fixed All-games dock becomes a corner pill; guided Power
completion yields toggles/history so equation+board+lesson+
banner fit together). `QuestCelebration.planFraming` (pure,
unit-tested) makes one framing plan per completion from settled
document coordinates: minimal scroll, top-align when the board
is partial, bottom-align only if choices would strand, never
fight a deliberate user scroll, downward "Choices" cue only when
choices genuinely sit below the fold. Animation+music start
after framing settles. When the real board cannot fully fit, a
one-line math echo inside the banner carries the solved quantity
in the established 100/50/10/5/1 grouping vocabulary (tiles sum
to the answer; round-ten landmark outlined) — never a second
board. Synchronized gold emphasis lands with the performance on
the answer numeral, completed board number, completed ten/hundred
groups, Power anchors/result, and the echo. Pattern completion /
fusion keep their focal beat inside the same banner before the
stage frames; Super keeps chest payoff with echo+emphasis+
framing and no stage; seasonal slot, Christmas variety, pickup
mitten, Aliya gentle, Easy, mute and themes preserved. Restored
Super/Power titles now use Little Treasures icons, not native
emoji.

Measured at performance start (headless Chromium, evidence in
`integrated-presentation/`): 390x844 medium both ops — equation,
banner, stage, choices fully visible, board complete (addition)
or answer garage complete (subtraction), scroll 0. 375x667 big —
all focal elements full, board partial with echo. Landscape
844x390 — focal full, board heading/top rows plus echo. Wide
1280x800 — focal full at scroll 0, board partial with echo.
Guided Power both ops — equation, board, lesson, banner, stage,
choices all in frame; transfer returns to ordinary upper home.
Pattern completion, fusion-to-5, Super, Aliya, Easy, round-ten,
reduced motion, rapid continuation, manual-scroll-no-fight all
verified rendered; down cue unit-tested (framing bottom-aligns
choices into view even at 375x360, so the cue is a safety net).
Not verified: Tesla/iOS/physical devices, literal listening,
child comprehension — Ayan playtesting is the gate. Deployed to
/test/ only; production/Ayan/Aliya pointers unchanged.

## 2026-12-13 — Pattern Victories: continuous child-directed discovery (test only)

Pattern building is now one continuous activity in three states —
guided invitation, independent exploration, recognized discovery —
derived by the single `derivePresentation` model. Future positions
are always visible while pattern play is enabled: guided shows
example units plus outlined continuation, exploration shows the
earned sequence in actual order plus two replenishing trailing
slots (promising a place, never a bonus or hidden answer), and
recognized shows grouped repeating units plus structured completion
slots. Paused states (forced Power/transfer, unfinished problem,
unavailable expected stamp) keep the structure visible with
inactive slots and no fork/bonus advertisement. During an
unfinished problem the shelf rides in a compact pattern strip above
the board (banked tray hidden there), so context persists without
misleading actionability; the same shelf node moves back into the
banner at completion — never cloned.

Fresh entry (and quest-navigation return, completed-problem resume,
and switching into a pattern-enabled difficulty) presents the
pattern opportunity with genuine planned stamp choices and no
manufactured victory or post-victory lifecycle; choosing a stamp
starts its exact pre-drawn problem. Unfinished specific problems
are preserved with their pending choice.

Invitations are responsive: every eligible stamp appends
chronologically; a first departure is preserved with the invitation
retained for recovery (AB|AB|□□ → AC → ACA fresh matching
continuation → ACAB pays once); two consecutive meaningful
departures retire the examples into exploration with sequence,
collection controls and future slots preserved and no immediate
replacement invitation (existing cooldown). Departure accounting
captures invitation identity + expected stamp at problem selection
and persists it in the pending choice; forced/ineligible/peeked/
unavailable outcomes never count. Matching resets the count.

Collecting a middle stamp collapses the sequence with a restrained
FLIP animation coordinated with the pickup-mitten transfer
(ABCAB□□ → collect C → ABAB□□, recognition revealed); collection
is available in guided, exploration and recognized states.

Banked credit vs building: the shelf now has two regions — a
tinted tray for collected denominations/stamps (including forced
Power/transfer credit, which still counts and fuses visibly) above
a dashed divider, and the pattern being built below it — so
non-optional credit no longer reads as filling pattern slots.

Celebrations reflect achievement: the win transaction passes an
authoritative achievement context (earned stamp, completion core,
before/after) into quest-celebration; ordinary wins carry the
actual earned stamp in the randomized stage, completions replay
the three actual repeating units rhythmically. Motif phrases are
normalized to about 2.5–3.0s with dance and the guaranteed seasonal
slot synchronized; fusion stages are not lengthened. Presentation
only — no ledger events or duplicate transfers.

Evidence: `continuous-discovery/` (390px screenshots + qa.log:
entry both quests, invitation, departure, retirement, recognized,
unfinished strip, banked/building separation, middle collect
before/after, ordinary + completion celebration, long sequence,
completed resume; no overflow). Not verified: Tesla/iOS/physical
devices, literal listening, child comprehension — Ayan playtesting
is the gate. Deployed to /test/ only; production/Ayan/Aliya
pointers unchanged.
