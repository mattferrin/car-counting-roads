# Counting Worlds reliability handoff — 2026-12-05

## Counting redesign: vertical garages, trails, corridor, whole-number voices (2026-12-17, TEST ONLY)

Matt's counting-redesign handoff, implemented for /test/ only;
production/Ayan/Aliya pointers unchanged (1923d17).

- Both Quests always vertical stacked garages; choices above,
  equation/history, pattern strip, rewards, celebrations,
  parent/profile config, Power secrecy, independent fast silent
  verification, reduced motion and mute preserved. Top garage
  objects above its counting lane at the seam edge; bottom lane at
  its seam edge, objects below (display projection mirrors the
  bottom garage; logical layout/IDs unchanged).
- Object counting chips removed. Aligned trails: current whole
  quantities equally large/bold seated in the current cell, old
  quantities shrink into uniform aligned trails, simultaneous
  directional roll, gold zero. Outward interval brackets (above
  top trail, below bottom) span actual endpoints (5 steps = 6
  endpoints), segment brackets at denomination boundaries, wrap
  with repeated-endpoint continuity, capped at 3 rows x 10 steps.
  No number line or empty cells.
- Subtraction pairs meet in the shared central cancellation
  corridor, bond, cancel in sync with the numeric beat, persist
  coupled/desaturated/crossed exactly once; corridor expands
  during pairing, contracts to compact persistent pairs, wraps
  10 per row. Addition transfer conserved; stable IDs/grouping.
- Whole-number speech (Matt override): tens moves count whole
  quantities by tens, ones by ones, mixed segments at their step
  size; no tens/ones answer announcement. Synthesized locally
  with Piper (en_US-ryan-high male / en_US-lessac-high female,
  length_scale 0.85), one sprite per voice 0..200
  (audio/<voice>/numbers-<md5[:8]>.mp3 content-hashed, ~1.2 MB each, manifest
  counting-numbers.js; scripts/generate-counting-numbers.py).
  Raw registers measured too close (median F0 176 vs 192 Hz), so
  sprites are pitch-shifted apart (boy -4, girl +3 semitones,
  rubberband, duration preserved): measured F0 144 vs 232 Hz
  (ratio 1.61), RMS matched 0.117/0.117, mean slice duration
  0.918/0.903 s (scripts/analyze-counting-numbers.py). Playback
  adds continuation/closure detune (+70/-50 cents) and subtle
  panning (-0.22/+0.22). Sprites lazy-load in the background and
  never gate choices; first move awaits in-flight sprite bounded,
  then whole-number device-speech fallback. Ears gate: voices not
  auditioned here.
- One event sequence (selection ~900 ms, pairing ~1400 ms,
  counting floor 850 ms/pair, settle ~1200 ms; spoken pair short
  gap 125 ms, long gap 600 ms, post-clip, never overlapping).
  Muted/reduced keep cadence; auto verification compressed/silent.
  Voice move durations are speech-bound: by-1 ~6.1 s, by-5 ~14.1 s,
  mixed 35 ~22.1 s (analytic from manifest durations); playtest
  may revisit pacing.
- Validation: full suite (test.cjs, test-themes.cjs, all 61
  *.test.cjs with jsdom), rendered Chromium screenshots both
  quests/themes at 320/360/390 incl. dense/near-100, crossing
  ten, mixed, zero, corridor, super-hidden, muted/reduced.
  Headless screenshots are not iPhone proof; Matt/kid playtest
  in /test/ is the gate before any promotion.

## Parent-owned configuration (2026-12-17, TEST ONLY)

Supersedes every level-picker / capacity-slider / per-mode operation
checkbox description below. One normalized, versioned parent
configuration on the landing page (operations, guided/free modes,
independent answers, 0-100 dual-handle starting range) is shared by
Quest and Free Play, isolated by environment + profile. Legacy
levels migrate to ranges (Easy 2-20, Medium 10-50, Big 20-100);
unrepresentable legacy per-mode operation restrictions require
explicit parent resolution. Quest ordinary operands are positive
and inside the inclusive range; Free Play operands are independently
0..upper. No child difficulty/capacity controls; URLs carry theme
only. Committed Quest work is honoured across settings changes;
pattern invitations suspend below two attainable genuine categories
per operation. See AGENTS.md for the current architecture contract.

## Slider consistency + Free Play grammar (2026-12-14, TEST ONLY, uncommitted)

Matt: theme slider (Ayan/Aliya) and capacity slider (count up to)
treated inconsistently; Free Play buttons not raised the standard way.

- One slider language via tokens in counting-base.css
  (`--slider-track-bg/border`, `--slider-thumb-bg/border`,
  `--slider-ink/muted`; mermaids overrides thumb/ink teal). Both
  sliders: pill track (999px, 3px padding, tap-shadow), tinted
  thumb with 2px identity border, 36px segments, 15px/800 labels,
  muted unselected / identity selected, bare unselected segments.
  Track height 44px both (theme 36→44, capacity 54→44); sound pill
  min-height 44 to match the toggles row. Only difference left:
  stop count (2 vs 3) and width (210 vs 240). Capacity thumb now
  carries the theme tint; theme preview colours preserved.
- Stale `.home-capacity button` rules in counting-worlds.css
  (boxed buttons, dead aria-pressed selected state) removed —
  chooser-card capacity is the same slider as in Play.
- Free Play route plates (both Play sheets): edge 3px→standard
  4px `rgba(35,63,84,.28)` + lift drop-shadow, matching
  --tap-shadow; active squash 1px, disabled flat (unchanged).
  Garage plate stroke 2.5→2 to match Addition Play.
- Audit inventory: theme slider, sound pill (Addition Play),
  SVG route plates, capacity slider, All-games footer,
  chooser choose-world cards — all now standard raised treatment.
- interaction-grammar contracts updated (266 checks): slider
  tokens/geometry both sheets, plate filter string.
- Shots: workspace/pattern-unified-quest-work/shots-slider-play/
  (before/after, both Play pages + games, both themes, 390/820).

## Alignment polish + down-cue (2026-12-14, TEST ONLY, uncommitted)

Matt iPhone screenshot (mermaids addition Power): plus medallion
off-seam, glyph low in circle, reservation chip overlapping
toggles; then 'Choices' down-cue showing with New Mystery visible
and All games overlapping it; minus glyph also low.

- Plus medallion: `left: calc(50% - 8px)` guess removed — panels
  are equal flex halves, seam is the quantities centre, `left:50%`.
  Measured badge centre − seam centre: −8px → 0.00px at 390/820,
  both themes/quests. Minus was already 0/0 on cancel seam.
- Signs are drawn SVG bars (plus/minus medallions + small
  operation-badge), not text glyphs. Measured glyph centre −
  circle centre 0.00/0.00 both signs, medallion and badge.
- Reservation chip root cause: inline-flex appended after history;
  with history display:none (Power/banner) it sat 0px under the
  toggles and their tap-shadow overlapped its dashed border. Now
  centred flex row, margin 8px auto 2px, nowrap (one line,
  38→31px tall). Real Power state gap 0 → 8px.
- Down cue: relabelled 'More below'. Framing bottom-align now
  reserves 76px pill clearance (was 8px, parking choices under
  All games). Cue shows only when choice row is essentially
  below the fold (top > edge−24, bottom beyond pill zone), hides
  at max scroll when choices are on screen, refreshes on scroll /
  resize / visualViewport resize+scroll / banner ResizeObserver /
  settled ladder (350/900/1800ms). Settled nudge scrolls choices
  clear of pills after banner growth, never against user scroll.
  Click lands choices 84px above viewport bottom. Banner bottom
  padding 8→14px. Verified headless: hidden when visible
  (390/820), shown below fold (390x420), click scrolls + hides,
  no cue/All-games overlap with banner buttons at settled,
  click-landing and bottom positions.
- All-games pill wandered mid-scroll on iOS (scroll to bottom,
  back up: pill over lower panel). No transformed/filtered
  ancestor exists; footer was a fixed descendant of the scrolling
  .page column, which iOS Safari repaints late in momentum
  scroll. Footer is now a direct body child on all four game
  pages (selectors body:has(> .quest-footer) ...), translateZ(0)
  layer promotion; down-cue likewise appended to body. Headless:
  pill viewport rect constant (right 10, bottom 12) at top /
  bottom / mid / up positions, both quests + both Play pages +
  banner state; ancestors BODY/HTML, transform/filter none.
  iOS device confirmation still owed.
- Sweep: chip one-line; no other misalignment found in ready /
  banner / Power states at 390/820 both themes (pattern strip,
  Power markers, equation, footer pill checked in screenshots
  shots-alignment/).

## Button boundaries, Power contrast/markers, operator medallions (2026-12-14, TEST ONLY)

Matt's screenshot: Power choice buttons dark brown, numerals barely
visible. Root cause: the guess-polish round made `.choice-num`
background transparent globally; Power choices had a dark accent
fill, so the brown numeral sat on dark brown/purple. Power choices
now use the transfer-button language — soft white-to-accent fill,
3px accent border, accent numeral (stage 0 gold `#925006` on
cream, stage 1 purple `#6633a1` on lavender); retry is white with
dashed accent border. Audit: `.choice-num` only occurs on white
transfer buttons and Power choices; no other dark context.

One-boundary family: white `0 0 0 3px #fff` rings removed from
`.choice-btn` and predictable `?`; glows are ambient only (no
expanding ring in choice/banner/super/power-next pulses); the
holiday dashed outline outside `#eq-q` removed; need-choice's
dashed cue is now the button's own border; armed pattern buttons
lost outer rings; footer dock slab removed so the All-games pill
stands alone. Tap edge + squash, hit-area `::before`s, box sizes,
`q-bounce`/`q-point`, `choice-glow` name all preserved.

Power micro-celebration: the 950ms star/check is now two persistent
earned-marker slots in the Power title (dashed faint slot → soft
fill, solid stage-accent border, star/check, 1.4s pop, stays for
the lesson; reset on start/clear; wrong/retry earns nothing;
reduced motion: appears, no pop, stays).

Operator medallions: plus/minus badges are 46px saturated signs
(addition green `#1c7a38`, subtraction orange `#c25e00`, white
sign, darker ring, ambient shadow, `pointer-events:none`, no tap
edge — prominence by colour/size, grammar preserved). Subtraction
had NO badge markup (orphaned CSS); `.minus-badge` now rides the
cancel seam between the stacked panels (seam 21→36px, label
shifted right of the medallion). Equation `.op-sign` coloured to
match. On operation switch the medallion pulses (two beats, 2.4s,
scale property; reduced motion static) in sync with the cue.
Operation cue: 900ms → 2.4s, larger clamp text, gentle fade,
non-blocking, dismisses early on first pointerdown.

Tests: interaction-grammar 231 checks (one-boundary, Power
contrast pairing, medallion/cue contracts), quantity-annotations
marker persistence/reset/wrong-earns-nothing, unified-quest
minus-badge + pulse + 2.4s cue. Visual QA headless 390 + 820 both
themes: ready boards both quests, Power stage 0/1 (subtraction
mermaids stage 1 marker earned, purple choices), switch cue
mid-display (`shots-button-polish/`, facts/facts2.json).
Pointers unchanged; `/test/` only. Not committed by the
implementing agent; working tree only.

## Guess control + transfer-button hit-area polish (2026-12-14, TEST ONLY)

Matt: the guess invite under the "?" felt like the whole thing
should be clickable, and the bordered transfer-choice boxes should
be buttons right out to their borders. Both quests symmetric. The
invite is now part of the guess control while shown
(`invite-active` toggled with the same show boolean; click opens
the keypad through the existing guards, handler re-checks the
class so a hidden invite is a no-op) — plain text with only a gold
underline, no pill; active padding exactly offset by negative
margins, block height unchanged. It stays `aria-hidden`, no
tabindex — the "?" is the accessible control, now with a
`:focus-visible` ring in counting-base and a `::before` hit
extension (`inset:-6px -4px`) only while predictable. The
invite's off-axis point-up icon is removed; the in-box finger
does the job. Choice buttons: `::before` hit area `inset:-4px`
closes the 8px row gap without overlap, glow halo shrunk (rest
10px/2px, peak 16px/5px) so neighbouring halos separate,
`.choice-num` is plain 22px text (nested chip background gone),
badge icon cap 16→20px (k=1 and large-k badges verified to fit).
Tests: quest-prediction invite-active + invite-tap-opens-keypad
both quests + hidden no-op, interaction-grammar hit-area/glow
contract (211 checks), little-treasures icon removal. Visual QA
headless 390 + 820 both quests ready board: underline invite,
invite tap opens keypad, halos separated, docW = viewport
(`~/workspace/pattern-unified-quest-work/shots-guess-polish/`).
Pointers unchanged; `/test/` only. Not committed by the
implementing agent; working tree only.

## All-games button unified (2026-12-14, TEST ONLY)

Matt liked the compact bottom-right All-games pill and noticed it
wasn't the form everywhere. Audit: same markup on all four game
pages, four CSS forms — Addition Quest banner-hidden was a big
fixed bottom-centre dock (180×116) overlaying the caption,
banner-shown shrank to the corner pill; Subtraction Quest solving
was an in-flow centred pill below the fold and banner-shown an
accidental in-flow full-width bar; Addition Play had the big dock;
Garage an in-flow compact pill. Fix is CSS-only, mostly deletions:
the corner pill is now the `storybook.css` base (fixed, right 10px,
bottom 12px + safe-area inset, row link min-height 44px, 22px icon,
`--tap-shadow` kept), page bottom padding 154px → 76px + safe-area
so scrolled-to-end content clears it. Deleted: the
quest-celebration banner-state footer block, cancellation-quest's
static footer override (and its 14px page-padding override, which
would have defeated the reserved space), and both garage footer
override blocks. `storybook.css` is now the only sheet that styles
the footer; `interaction-grammar.test.cjs` contracts that (189
checks). Stacking: footer z-40 stays under keypad z-90 and mode
picker z-200; the down-cue keeps bottom-left, opposite corner.
Visual QA headless 390×844, both quests banner shown + hidden,
both Play pages: identical 136×54 pill at right 10 / bottom 12,
no caption overlap, no full-width bar, docW 390 everywhere
(`~/workspace/pattern-unified-quest-work/shots-all-games/`).

Continue-placement audit conclusion: leave alone. The banner slot
is consistent; the Power continuation sitting below is deliberate
(lesson composition), and a fixed bottom continue would be a
redesign, not a consistency fix. Pointers unchanged; `/test/` only.

## Grown-ups config moved to the gate (2026-12-14, TEST ONLY)

Matt's correction: the parent-only selection belongs on the first
page (where Easy/Medium/Big are chosen), not on the game list where
the kids are. The collapsed Grown-ups disclosure now sits in
`index.html` inside `#gate`, below the level cards on the general
route and below the splash on `/ayan/` + `/aliya/`; wiring extracted
to `parent-settings.js` (profiles.js + parent-settings.js defer on
the gate, before the holiday layer). `games.html` has no disclosure
and `games.js` only reads the stored config to render cards (mixed
Quest / single-op / Play hiding unchanged). Config semantics
unchanged: same four checkboxes, env+profile localStorage key,
defaults all-on, last-in-group uncheck reverts with the aria-live
note, sessionStorage never touched. Gate behaviour: on the general
route, using Grown-ups never forwards and a level tap still stores +
forwards; on a kid splash, tapping Grown-ups cancels the ~1.5s
auto-forward (click/toggle pause, click-to-forward ignores clicks
inside the disclosure), a "Tap outside this box when you're done."
hint shows only on kid routes, and tapping outside forwards.
Pointers unchanged; `/test/` only.

## Reading-independent interaction grammar (2026-12-14, TEST ONLY)

Increment 3 of the unified-quest handoff, built on Increments 1–2
(same working tree). One rule everywhere, shadow/outline only, zero
layout shift: **pressable = thick bottom edge that squashes on press;
flat = picture.** Colour/glow stays reserved for the next action.

Tokens in `counting-base.css` (`--tap-edge`, `--tap-lift`,
`--tap-shadow`, `--tap-edge-pressed`). Tier 2 (edge + `:active`
pressed edge + brightness .97, existing transforms kept):
choose-world, level-card, pill, footer-home (dock slab removed),
theme-switch track (unselected theme pill gets border + white-ish
fill, no own edge), capacity-picker track (unselected stops get
inset ring + white-ish fill), history-toggle, keypad-key,
mode-choice-normal, super-peek-btn, pattern-eraser,
power-ten-choices, qc-down-cue — plus the same treatment for the
other plainly-pressable grown-up controls (parent-settings
summary/checkbox rows at 44px, parents summary/mini, power-ten
title button, home-capacity buttons, eraser-armed pattern tokens).
Tier 1 gradient/glow buttons (banner mysteries, choice-btn,
predictable "?", power-next, mode-choice-super, pattern choices)
prepend `--tap-edge` in base and inside banner-pulse / super-pulse /
choice-glow / power-next-pulse keyframes so the pulse never eats the
edge; `q-bounce`/`q-point` animation strings are byte-identical.

Inverse/flatten: keypad-close is now a real pill (border, edge,
padding trimmed 8/12 → 6/10 so outer size is unchanged);
`.quest-resume-link` was deleted in Increment 2 (dead CSS remains in
quest-celebration.css, no markup/JS — left alone). Containers flat
(`0 1px 0 rgba(35,63,84,.08)` or none) in the winning sheet: eqbar,
side, caption-bar, choose-game (level-card re-adds the edge),
celebrate-banner, keypad-card, victory-shelf + banked tray,
super-peek, power-ten panel. Badges flat: plus/minus-badge tint, no
shadow; size/history/who tags explicit no border/shadow; choice-num
and victory-chip borders made transparent (geometry kept, tint
kept); free-total/garage-result backgrounds transparent (negative
text still contrasts on the cream eqbar); keypad-display is an
inset well; qc-achievement-stamp drops ring+shadow, keeps art and a
thin border; super-chest-mini stops bobbing inside super-peek (the
mode-choice chest still bobs). Pattern tokens keep dashed/ghost.
Non-predictable "?" no longer pulses (flat dashed picture);
predictable keeps q-bounce, locked unchanged. Disabled choice-btn
stops glowing, flattens to the pressed edge, desaturates; disabled
keypad/power keys flatten. Play route plates get
`drop-shadow(0 3px 0 …)` in both counting-worlds and
cancellation-garage, flat when disabled, 1px squash on press.

Idle attention cue: `@keyframes tap-cue` once in counting-base
(gold outline ring, offset 2→7px, fade), applied as a second finite
animation (2 iterations) after a delay — choice-btn 6s, banner
mysteries + pattern choices + power-next 5s, mode-choice-normal 6s,
choose-world/level-card 8s; not on Play routes or secondary
controls. Reduced motion gets `tap-cue-static` explicitly at every
call site: a still gold ring appearing after the same delay,
forwards — not the global RM collapse. Ring overflow checked:
banner/choice outlines overlap gaps/neighbours visually but nothing
clips them (no overflow-hidden ancestor on those paths; choose-game
padding absorbs the choose-world ring). Holiday layer still loads
last: its complete-state eqbar/banner festive glow overriding the
flatten at solve is the documented exception. No grammar built on
dead `.landmark`.

Tests: new `interaction-grammar.test.cjs` CSS contract (171 checks:
tokens once, tier1/tier2 selectors, flatten list in winning sheet,
keypad pill, disabled, tap-cue once + delayed finite + RM static,
plates both sheets, parent settings, no landmark grammar). No
existing test needed changes. Full suite green: `test.cjs`,
`test-themes.cjs`, and all 56 `*.test.cjs` pass. Visual QA: headless Chromium
390×844, after-only (HEAD worktree would lack Increments 1–2):
gate, games + parent settings open, both quests pattern-entry /
ready / banner (solved via keypad guess), keypad, mode picker
(unhidden for the shot — pattern entry bypasses it), both Play
pages; shots + computed-style facts in
`~/workspace/pattern-unified-quest-work/shots-grammar/`. Verified
computed: edge shadow on pressables, flat containers, non-predictable
"?" animation none vs predictable q-bounce, choice-btn
`choice-glow, tap-cue` delays `0s, 6s`, banner/pattern tap-cue 5s,
RM tap-cue-static forwards, plate drop-shadow + disabled none, no
horizontal overflow (docW 390 everywhere). The Increment 2 operation
badge initially widened the three-across pattern choices and
truncated their labels at 390px; it now rides each button's corner
(absolute, no inline width), restoring stamp + label room. Not
verified: physical devices /
Tesla / iOS, child comprehension — Ayan/Aliya playtesting is the
gate. Pointers unchanged; `/test/` only. Not committed by the
implementing agent; working tree only.

## Unified mixed-operation Quest + grown-up config + operation cue (2026-12-14, TEST ONLY)

Increment 2 of the unified-quest handoff, built on Increment 1
(pattern discovery, same working tree). The Quest is now ONE
journey across addition and subtraction in every environment,
including `/ayan/` and `/aliya/`; the dedicated-environment
splash, hardcoded level/theme and no-picker flow are unchanged.
One Quest card on `games.html` (mixed copy, enters
`addition-quest.html`); transitions happen only when an
ordinary/reserved problem starts, by committing the exact planned
exercise into the shared session and `location.replace`-ing to the
other quest page with only `?theme=` in the URL (recorded as
`window.__questForward`). There is no resume link any more:
outstanding foreign work auto-forwards (presentation without
settling, anything else committed exactly first).

Scheduler (`quest-progression.js`, pure `chooseNextOperation`):
both operations enabled, the next ordinary switches with
probability 0.5 after 1 consecutive problem and 1.0 after 2 — max
ordinary run 2, each operation at least once in every 3 ordinary
problems, ~50/50 long-run (seeded simulation in
`quest-progression.test.cjs`). `operationRun` counts all kinds;
Power stays in the triggering operation, its transfer likewise,
and the stamp reserved at the Power banner is planned in the
contrast operation (`journey.reservationOperation`, fixed when
the Power obligation is created). `nextOrdinaryOperation` is
persisted, so replans/reloads never re-roll; the first ordinary
problem is the entry operation. Legacy sessions migrate: run
derived from `lastCompleted`, next unset, an existing Power
reserves in its own operation as before.

Grown-up config (`profiles.js` + collapsed "Grown-ups" disclosure
at the bottom of `games.html` everywhere): four checkboxes (Quest
Addition/Subtraction, Free Play Addition/Subtraction), defaults
all-on = zero extra effort. Stored per environment + profile
under `quest-config:<env>:<profile>` in localStorage; writing it
never touches the sessionStorage victory session. Corrupt or
both-off groups heal to all-on within the profile ceiling
(`questOperations`/`playOperations`, both operations for every
profile today). Unchecking the last box in a group reverts with
an aria-live note. Quest single-operation shows only that quest
card with its original title; Play config hides Play cards.
Disabling an operation mid-session honours outstanding work
(active/obligation/reservation/presentation) exactly, then the
scheduler retargets the stored next operation and runs
single-operation. A disabled page operation with nothing
outstanding forwards at boot before any picker.

Operation cue: every stamp-choice button (including reservation
choices) and the Saved Mystery always carry a +/− sign badge and
an aria-label naming adding/taking away. On starting a problem
whose operation differs from the last completed one, a shared
non-blocking `.operation-cue` (injected by `power-of-ten.js`,
~900ms, pointer-events none, static fade under reduced motion,
aria-live "Now adding" / "Now taking away") shows groups
converging under + or pairs crossed out under − with the
remainder lit. No new audio files; the cue never gates input.
Sound toggle dual-writes `aq-sound`/`cq-sound` so the choice is
already right on arrival across pages.

Both engines load on both quest pages (before `power-of-ten.js`);
cross-operation choices are planned with the other engine exactly
as drawn (truthful stamp categories, avoid-numbers only within
the same operation), and Super Mystery arrives hidden across the
forward. Non-pattern paths (Easy/gentle New Mystery, Super
fallback, entry, level switch) plan through the same scheduler
(`planOrdinary`) and commit-then-forward when foreign.

Tests: config unit tests (`profiles.test.cjs`), scheduler
simulation + complete/reserve/retarget/migration
(`quest-progression.test.cjs`), games disclosure/cards/isolation
(`environment.test.cjs`), and a new two-page jsdom harness
(`unified-quest.test.cjs`, shared storage snapshots capturing
`__questForward`): cross-operation banner choice exact resume,
reservation contrast end-to-end, gentle/Easy alternation,
super-hidden cross-operation, config-disable honouring
outstanding work, double-tap/reload exactly-once, boot forwards
with no resume link, both-engines source contract. The
single-quest integration suites (pattern-victories,
power-next-iteration, quantity-annotations) pin their operation
through the grown-up config in their boot helpers — their intent
is per-quest mechanics; mixing is covered by the new harness.

Not verified: physical devices / Tesla / iOS, literal listening,
child comprehension of the cue and the mixed journey — Ayan and
Aliya playtesting is the gate. Pointers unchanged; `/test/` only.
Not committed by the implementing agent; working tree only.

## Pattern-discovery milestone + individual stamp (2026-12-14, TEST ONLY)

Increment 1 of the unified-quest handoff. Forming the first two
complete units of a spontaneous pattern is now its own celebrated
milestone, distinct from completion: the two units are outlined
on the shelf as one discovered structure (gentle teal glow, two
notes, no shake, no rosette), then the separate celebration stage
dances exactly those two units with a magical/gentle motif, then
the guaranteed seasonal slot — continuation gated throughout,
exactly like completion. No bonus, no collection, no generated-
level change: both units stay active and the third unit still
earns the one bonus on completion.

Semantics (`pattern-victories.js`): a discovery is keyed by the
first two units' exact event ids (`celebratedDiscoveries`,
persisted, bounded at 64), so extending, mismatching or reviving
the same two units never re-celebrates, while the same core built
from new events discovers again. Only a win or a non-completing
repair (mitten pickup) that forms the two units emits
`result.discovery`; reconcile/boot and the post-completion
re-evaluation consume the key silently, and completion supersedes
discovery (a completing win/repair never also discovers).
Invitation progress is not a discovery (ghost examples are not
earned units); a departure-formed candidate discovers normally.
`quest-progression.js` carries `discovery` on the win and
achievement, celebration `'pattern-discovery'`, and repair
presentations for discovery as well as completion (unique
`:discovery` presentation id, erased stamp as the achievement).

Individual stamp: the stamp that formed/completed the pattern —
or the picked-up stamp on a repair — now rides in the left
medallion zone of the pattern stage in BOTH phases; units shift
right beside it and shrink in two steps (cells >= 9, >= 13, the
largest also wrapping) so a core-6 pattern fits a 390px stage.
Discovery stage: two units, no ghost/plus/rosette. Completion
stage unchanged otherwise (three units, ghost examples, rosette
final beat). Shelf hook renamed `onPatternCompletion` ->
`onPatternMilestone` (both quests symmetric: priority, fallback
labels, journey label).

Not verified: physical devices / Tesla / iOS, literal listening,
child comprehension — Ayan playtesting is the gate. Pointers
unchanged; `/test/` only. Not committed by the implementing
agent; working tree only.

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

<!-- deploy retry: Pages step failed after tests passed -->

<!-- deploy retry 2 -->
