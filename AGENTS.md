# Release safety

One canonical source: the repo root. The site deploys it as two
environments from two snapshots, via `.github/workflows/deploy-pages.yml`
(GitHub Actions), published only to Cloudflare Workers Static Assets
(Worker `mathachoo`, served at mathachoo.com); GitHub Pages is retired:

- `/` production, from the `PRODUCTION_SHA` pointer commit — Classic E mermaid.
- `/test/` staging, from the workflow run's HEAD commit — Classic E.

The slices are byte-identical copies of their snapshot's tree; the
only difference is the serving path. Classic E is the only mermaid
everywhere (Berry Star and the retired `/ayan/` and `/aliya/`
kid environments are gone; there is no runtime mermaid swap).
Titles carry no environment marker anywhere.
Keep rendering differences out of the build: the assembler
(`scripts/assemble-pages.cjs`) applies exactly one deterministic
build-time transform — local asset URLs in HTML become
`?h=<hash of that file's bytes in that slice>`, the manifest's icon
URLs the same, and identity meta lines naming the slice SHA are
injected after `<head>` — plus one content step in the same family:
each page's `<!--theme-resolver-->` token is replaced by the bytes
of `theme-resolver.js` verbatim (the one first-paint theme
resolver; see the theme rule below) — and its verifier re-derives that transform
exactly from the source bytes. The one explicit exception to slice
byte-identity is SEO, driven only by the assembler's `isProd` slice
flag (never inferred from a SHA, and fail-closed if not a boolean):
production `index.html` gets
`<link rel="canonical" href="https://mathachoo.com/">` and every
nonproduction HTML page gets
`<meta name="robots" content="noindex">` (pages stay crawlable so
crawlers can read it; it is not access control). Source pages must
not carry their own canonical/robots tags — the assembler rejects
them. The production slice also gets two assembler-generated files:
`sitemap.xml`, listing exactly the standalone public pages (the
gate, `privacy.html`, and the shareable `install.html` — the app
screens behind Play are session-gated and dev/preview pages are
not public, so neither is listed), and `robots.txt`, carrying only
the `Sitemap:` line for it (no crawl directives are ever emitted;
Cloudflare prepends its content-signals comment preamble at serve
time, which is not part of the file). Source trees must not carry
their own `sitemap.xml` or `robots.txt` — the assembler rejects
those too — and no nonproduction slice gets either file.
Verification requires their exact bytes when present; absence is
tolerated only in artifacts assembled by the previously pinned
assembler, until `TRUSTED_TOOLING_SHA` advances past this change
in a separate reviewed workflow change — that advance, not a
pointer promotion, is what first puts the sitemap on production. Because the assembler at HEAD builds every slice, this SEO
policy takes effect for all slices on deploy even when pointers do
not move; source title/description changes still reach production
only on promotion. Non-HTML/non-manifest
bytes stay identical to source; HTML/manifest equal the deterministic
transform of source, nothing else. Never bump `?v=N` by hand any
more: the pins still in the source are inert input the assembler
replaces. If a future environment needs a different rendering, extend
this same path branch; do not fork the files or add another transform.
Freshness (HEAD + the
`PRODUCTION_SHA` pointer) is checked twice — early and immediately before
publishing — so a stale run can never publish. `release-check.js`
compares the running page's own embedded release SHA against fresh
`release.json` for its own environment (storage keys are
per-environment); it never reloads when the fetch
fails, and its interaction guard is re-evaluated when the fetch
resolves (no page ever reloads after interaction in any
environment — a game in progress is never restarted by a deploy
landing while it sits idle; a stale gameplay page heals on its next
fresh entry, and an in-session reload restores the active
exercise's board progress from sessionStorage).

Quest profiles and parent configuration (`profiles.js`): there is
one profile, `default`; the serving path only decides the
environment (`/test/` staging, everywhere else production). No
stored or URL profile override is honoured. A new setup starts at
0–20 with independent answers on, strategic movement and NO world:
the configuration's theme is unset (null) until a parent chooses
one in Parental Settings — there is no default world.
One-time migration: when production has no stored parent
configuration, `loadConfig` adopts the first legacy
kid-environment configuration (`quest-config:/ayan/:ayan`, then
`quest-config:/aliya/:aliya`), normalized against the default
profile and saved under the production key; no other storage
migrates. The landing page (`index.html`)
is the only parent-configuration surface: its Parental settings
disclosure (`parent-settings.js`, opened from the top navigation;
hidden while closed so there is no second entry point) holds one
normalized, versioned
configuration per environment + profile — world (Cars / Mermaids,
the reusable segmented toggle in `theme-switch.js`, also fit for a
future operation switch; previews on the gate and is the game
list's ONLY world: the game list renders only the configured
world's Play links, and every page serves only that world),
operations (Addition / Subtraction), learning modes (guided
challenges / free exploration), independent answers (visible only
with guided challenges), and a 0–100
dual-handle number range.
At least one operation and one mode are required, guided challenges
require upper bound ≥ 1, and changes save automatically. The disclosure leads with
a full-bleed tinted header band carrying "There's no wrong
way to play. Every tap is meant to be fun." (plus, on a first
visit, why the panel opened), then, on the panel's muted
surface, three white grouped cards: a "Quick setup" section
first (the age presets, `age-presets.js` + `parent-age.js`:
tapping an age — or two, for siblings — writes that preset's
snapshot into the existing learning settings below in one
save; the lit age is derived from the live record, never
stored, so any manual change below reads Custom; the world,
sound, statistics and the Explore toggle are never written
by a preset), then a "Custom setup" section
(learning modes with independent answers nested under Solve,
the starting-number range, the operations) — the panel's one
collapsible section, a `details` in the panel's own disclosure
dialect whose summary is its heading: it starts collapsed on
every visit and no open state is stored — then "Additional
settings" (everything else, in its previous order); a plain
install footer (heading, one line, install link) sits last in
the panel, below every setting, and is hidden entirely when
the app already runs standalone. That layout is the same on
every visit. The Seasonal clock is a dev preview only: it
lives on the test slice's `dev-config.html` and is never
linked from Parental settings.
On an environment's first-ever visit — no stored configuration,
no legacy level choice, and nothing adopted from a retired kid
environment, all reported by `loadConfig`'s provenance fields —
the disclosure opens once on its own with a first-time line;
closing it saves the configuration exactly as shown — except the
world, which stays unset until the parent actually touches the
world toggle (whole-record saves never write the theme; the
toggle's `saveTheme` is the field's only writer) — (that
stored configuration is the marker; no extra key exists) and
shows a confirmation outside the panel saying it will not open
on its own again and where it lives from then on. Guided
ranges also carry a selector floor in `profiles.js`
`normalizeConfig` (the settings page re-renders from its result,
so the floor is selector behaviour, never an after-the-fact
widening): with addition enabled, upper must reach
2 × max(1, lower) — the smallest sum that operation can form —
or, past 100, the range becomes 50–100; subtraction-only guided
ranges need no floor, since a subtraction answer only shrinks. 
Easy/Medium/Big levels migrate to 2–20 / 10–50 / 20–100; legacy
per-mode operation restrictions migrate only when representable in
the shared operations × modes shape, otherwise the landing page
requires explicit parent resolution before anything is playable from
the draft. Every route shows the header and a Play button (the splash markup
is never shown); Play forwards (a parent who just
reopened Mathachoo! must always have time to select Parental
settings before pressing Play). Adult navigation
(`adult-nav.js`/`adult-nav.css`): one quiet `Privacy | Parental
settings` family in the shared top navigation on the gate, game
list, Solve, Explore and legacy Explore pages. On the gate,
Parental settings always opens the actual disclosure; on every
post-Play screen it opens guidance only ("Close Mathachoo!
completely, then reopen it. Select Parental settings before
pressing Play.") with no route into configuration — Play forwards
with `location.replace` and the install chain replaces too, so
history never walks back to the gate. Play sets a per-environment
session entry marker (`mathachoo:entered:<env>`); a fresh
navigation to a post-Play page without it (restored session or
relaunched app landing in gameplay, direct bookmark) replaces to
the gate, while reload/history/BFCache never bounce and storage
failure fails open. The marker never locks the gate. One repair:
an arrival carrying a journey in progress — in the live session
or in the journey's durable mirror (below) — is a continuation,
not a fresh arrival: the marker is restored and nothing bounces.
While a Quest journey has work in progress (active exercise,
unsettled presentation, Power/transfer obligation or
reservation), the session, the exercise's board/attempt records
and Explore's quantities are also mirrored into localStorage
under `mathachoo:durable:` keys, because iOS discards
backgrounded tabs wholesale, session storage included; a return
after that discard restores the unfinished exercise from the
mirror (a deliberate close/reopen therefore restores it too —
the platform offers no distinguishing signal). The mirrors are
removed when the journey settles idle / the exercise completes,
so a finished session or exercise never resurrects. One hard
boundary overrides the mirrors: arriving at the landing gate is
a new human play session (Matt, 2026-12-24 — two kids, each
starts at zero), so the gate's inline script first clears the
whole tab session and this environment's durable mirrors and
Power observation history, before Play can be pressed; settings
(parent configuration, theme, sound, telemetry consent) are
never cleared there. Restoration therefore happens only for
returns that land on a gameplay page; a return that lands on
the gate starts fresh. Every storage
key in the codebase — gameplay records, settings, consent,
bookkeeping, tooling, cosmetic — is registered in
`storage-registry.cjs` with its class and its behaviour at the
durable-mirror, landing-gate and restore boundaries, and
`storage-registry.test.cjs` statically scans the source and fails
when a key pattern has no registry entry (or an entry matches
nothing): a new storage key must be registered, with its boundary
behaviour decided, in the same change that introduces it.
Two growth rules bind that registry (Matt, 2026-12-24): one
logical state = one lifetime — keys in a registry `group` share
a `lifetime`, and a member whose lifetime differs must declare
the bridging rule in its entry (the entered marker is the
standing example: never mirrored, because entry is re-derived
from a surviving journey); and the boundary sets are derived
from the registry, never hand-listed — the gate-clear set is
every entry with `gateAction: cleared` (a local entry carries
the `gatePrefix` the gate loop matches, which is how the
`power-ten:` history is cleared by class, not by naming
pattern) and the durable-mirror set is every entry with
`mirrored` progress-gated or unconditional, each pinned by
`mirrorEvidence` in the mirror code, while a stored record
that can be served back must name a `validators` entry whose
read-path call the suite finds in the source.
`storage-registry.test.cjs` enforces both rules and fails on
drift in either direction.
Every pressable in the tree — every button-like control, plus
the card surfaces whose shadows are ring-only — is likewise
registered once in `pressable-registry.cjs` with its face class
(Button Whites, or a declared exception with its reason), its
raised ledge, its flat disabled state and its pressed behaviour,
and `pressable-contract.test.cjs` resolves the real cascade
(every linked sheet in link order, holiday and no-holiday,
each registered theme/pattern/install state) for every entry
and fails on any face declaration for an unregistered
button-like selector, on any registered face resolving to
something else, and on any entry or anchor matching nothing:
a new pressable must be registered, with its face class
decided, in the same change that introduces it.
The two Solve controllers (`addition-quest.js` and
`cancellation-quest.js`) are hand-mirrored twins: every function
in either is registered once in `twin-parity-registry.cjs` as
mirrored, declared-difference (reason written, both bodies
hash-pinned) or operation-only, and `twin-parity.test.cjs`
fails on an unregistered function, an undeclared difference, a
change to a declared difference that is not re-declared, or a
registry entry matching nothing: a change to a mirrored
behaviour lands in both controllers, or the difference is
declared, in the same change that makes it.
The two quest stylesheets (`addition-quest.css` and
`cancellation-quest.css`) were hand-mirrored twins; since the
2026-12-24 twin-stylesheet dedup they are no longer mirrored
for anything both quests share: every selector key in either
sheet, or in their single-source shared sheet
(`quest-shared.css`, linked by both quest pages immediately
after the quest sheet), is registered once in
`stylesheet-parity-registry.cjs` as shared (single-source in
`quest-shared.css`, hash-pinned there), a declared-difference
(reason written, both sides hash-pinned) or quest-only, and
`stylesheet-parity.test.cjs` fails on an unregistered key, a
shared key's copy reappearing in a quest sheet, an undeclared
divergence, a change to a declared difference or a shared key
that is not re-declared, or a registry entry matching nothing:
a change to a shared quest selector is made once in
`quest-shared.css` in the same change, or the difference is
declared in that registry in the same change.
The win-presentation core of the win sequence — victory
narration, the celebrate() entry, the required-presentation
path with its illustrated fallback, and the committed-win
replay presentation — is no longer mirrored at all: it lives
single-source in `win-sequence.js` (`WinSequence.create(deps)`,
loaded by both Quest pages immediately before the controller),
with each controller passing accessor closures over its own
live state in the `QuestAudio.create` pattern and binding the
shared functions to the same local names, so no call site
changed. Those functions are registered in
`twin-parity-registry.cjs` as `shared` (counts 0/0, body
hash-pinned in the shared file): a change to a shared win
function is made once in `win-sequence.js` and re-declared
there in the same change, and a private copy reappearing in
either controller fails the suite. `showVictory` deliberately stays in the controllers
as a declared difference, and the move-song families stay
operation-only. `commitSolvedExercise` moved into
`win-sequence.js` in slice 12: its bodies differed only by
the engine state shape, now the WinSequence factory's ONE
declared parameter `deps.stateShape` ({isSolved, answerOf,
remainingOf}), supplied per controller as exactly the
original expressions over its own engine and live solution.
The leaf DOM/utilities ($, $all, el, sleep, vibrate,
reducedMotion, userScrolledRecently, the icon/badge/caption
helpers, enteredNumberFrags) are likewise single-source in
`quest-dom.js` (`QuestDom.create(deps)`, twin-controller
unification slice 1, 2026-12-24): a dependency-free module —
no imports, only DOM/window globals plus deps accessors for
the four live-state touches (theme symbol, groupRows, caption
bar, last-scroll stamp) — loaded by both Quest pages
immediately before `win-sequence.js` and the controller, with
the shared functions bound to the same local names.
The little sounds (blip, popSound, boomSound, whooshSound,
cheerSound, bigCheerSound, treasureSound) are likewise
single-source in `quest-sounds.js` (`QuestSounds.create(deps)`,
slice 2, 2026-12-24): the quest-audio transport reaches the
factory through the ONE `deps.audio()` accessor returning the
quest's stable transport bundle, and the seven functions
contain no aq-/cq- key — the keyed song/jingle functions and
their documented cross-wiring stay untouched in the
controllers and `quest-audio.js`.
The resize/layout plumbing (gridWidths, rememberGridWidths,
flushPendingResize, scheduleResize, setPhase) is likewise
single-source in `quest-resize.js` (`QuestResize.create(deps)`,
slice 3, 2026-12-24): plain get/set deps accessors close over
each controller's own lastGridWidths / pendingResize /
animating / phase slots — one storage slot per variable, no
copy — so `applyResize`, a declared difference, stays in the
controllers and can adopt the same accessor shape unchanged;
only resizeFrame (touched solely by scheduleResize) moved
into the factory.
The storage & durable record (read, store, mirrorRecord,
readRecord, durableRecordKey, clearDurableRecord,
boardStorageKey, clearBoardProgress, persistBoardProgress,
attemptStorageKey, attemptScopeKey) is likewise single-source
in `quest-storage.js` (`QuestStorage.create(deps)`, slice 4,
2026-12-24): the ONE declared parameter is the quest's
storage prefix (`aq-` / `cq-`, passed as `deps.prefix`); every
other key shape is shared verbatim, live
profile/exercise/solution/stepIndex state arrives through
deps accessors over each controller's own var slots, and the
produced-key inventory is pinned by `storage-registry.cjs`
(whose sites for these functions were re-declared in the same
change). `restoreBoardProgress` deliberately stays in the
controllers as a declared difference — its board
reconstruction carries the cancelPair/addPair inverse-stage
difference — and calls the shared helpers through the
controllers' local aliases unchanged.
The attempt-state core (ensureAttemptState, loadAttemptState,
persistAttemptState, renderAttemptState, syncAttemptValue,
attemptAwaitingMove, currentExerciseId, continuationProblem,
enabledQuestOperations) is likewise single-source in
`quest-attempt.js` (`QuestAttempt.create(deps)`, slice 5,
2026-12-24): the factory reads no exercise or solution
directly — exercise scoping arrives through the same
controller's `QuestStorage` instance (slice 4), and live
attemptState/keypadValue/attemptView/keypadSheet/powerTen
state arrives through get/set deps accessors over the hosting
controller's own var slots, so a hosted inverse stage's
attempt state is always scoped by the hosting controller's
live exercise; the PredictionEngine is passed as a value and
`parentConfig` apply-wrapped.
The prediction/guess UI (predictRouteShown, stepRouteShown,
canPredict, updatePredictionControl, independentAnswersEnabled,
submitGuess, onWrongGuess, recordGuessObservation,
replenishAttemptsAfterSuccessfulMove, cancelAttemptFeedback,
speakAttemptFeedback, flyGuessIntoEquation) is likewise
single-source in `quest-prediction.js` (`QuestPrediction.create(deps)`,
slice 6, 2026-12-24): live solving state arrives through
get/set deps accessors over each controller's own var slots,
the PredictionEngine and the controller's QuestAttempt
instance (slice 5) are passed as stable values, and controller
functions are apply-wrapped. `celebratePrediction` (mirrored)
deliberately stays in the controllers — the factory reaches
it only through its apply-wrapped dep — so no celebration
timing is rewired, and no `closeSongWindows` call site moved.
`onCorrectGuess` joined this factory in slice 12: its bodies
differed only by the remaining-value state shape, now the
factory's declared parameter pair `deps.remainingOf(state)` /
`deps.getOriginalRemaining()`, supplied per controller as
exactly the original expressions (addition
`st[solution.sourceSide]` / `originalS`; cancellation
`st.right` / `originalR`).
attemptAudioToken is factory instance state, as only the two
feedback functions touched it.
The treasure chest (mountChest, openTreasureChest,
hideTreasureChest, chestBurst, showGuessCheer, hideGuessCheer)
is likewise single-source in `quest-chest.js`
(`QuestChest.create(deps)`, slice 7, 2026-12-24), together
with the TREASURE_CHARS / CHEST_SVG constants (TREASURE_CHARS
is aliased back into each controller for the win path's
falling-wave call). The chest DOM elements arrive through
deps accessors over each controller's own var slots and
showSuperFlash is apply-wrapped; the chest and
cheer timers are factory instance state, while flashTimer
stays a controller slot (showSuperFlash, which stays in the
controllers, also writes it) reached through a get/set pair.
`celebratePrediction` stays in the controllers and calls the
chest aliases exactly as before, so the staged beats are
unchanged; their on-device feel remains a device verdict.
`starBurst` joined this factory in slice 12: its bodies
differed only by cancellation's aria-hidden host attribute,
now the factory's ONE declared parameter
`deps.markAriaHidden` (addition false, cancellation true).
The keypad and entered-number speaker (renderKeypad,
openKeypad, closeKeypad, keypadPress, syncSpeakerButton,
setSpeakerSpeaking, speakEnteredNumber with its nested stale
guard, answerEntered) are likewise single-source in
`quest-keypad.js` (`QuestKeypad.create(deps)`, slice 8,
2026-12-24): live keypad/attempt state arrives through get/set
deps accessors over each controller's own var slots — direct
slot reads and writes in the same call order and on the same
synchronous paths as the mirrored bodies, so no call timing
changes by construction — the PredictionEngine and the
controller's QuestAttempt/QuestPrediction instances are
passed as stable values, and updateChoiceState is
apply-wrapped. speakerSpeaking and speakerAudioToken are
factory instance state (only these functions read or wrote
them). openKeypad's `closeSongWindows` call moves verbatim
inside the shared body: no jingle trigger or cancellation
semantics change, and the duplicated call-site dedup remains
slice 11's work. Dialog rule (Matt, 2026-12-24, superseding
that call's semantics): a dialog visit (keypad opened and
closed without a committed answer, Parental settings,
Privacy) is a temporary interruption, not a claim on the
exercise's songs — openKeypad now calls the transport's
`interruptSongWindows` (cancel only the sounding/pending
jingle instance, claim nothing, so unplayed jingles re-arm
on dialog exit), and the `closeSongWindows` claim lands at
the commitment in `keypadPress` ('ok', parseable guess,
manually opened visit only; a Super auto-open visit never
interrupts and never claims). Keypad blur and the iOS cold tap remain
device verdicts owed, as they were before the extraction.
The counting sync (ensureCountingView, syncCounting,
clearCounting, resetCounting, speakCountWord, rollUnit,
rollSteps, groupRows, quietBoundaries, roadScene, attachWave)
is likewise single-source in `quest-counting.js`
(`QuestCounting.create(deps)`, slice 9, 2026-12-24): the
factory consumes board/geometry ONLY through deps accessors
over each controller's own var slots — the counting view is
created at call time from the hosting page's own grids and
numbers, so no quest's display geometry is baked in — and
countingView / countingToken stay controller slots (the
counting sequences read and write them directly), reached
through get/set accessor pairs. rollDigits stays in the
controllers as a declared difference and calls the shared
rollUnit/rollSteps aliases; lastCounting stays a controller
`clearBoundaryMarks` joined this factory in slice 12: its
bodies differed only by cancellation's extra
`group-boundary--opening` class token, now the factory's ONE
declared parameter `deps.extraBoundaryClass` (addition null,
cancellation `'group-boundary--opening'`).
slot, untouched.
The boot/config/presentation-gate core (refreshProfile,
parseParams, syncUrl, releaseInitialPresentation, init,
startPreloadGate) is likewise single-source in
`quest-boot.js` (`QuestBoot.create(deps)`, slice 11,
2026-12-24): live state arrives through get/set deps
accessors over each controller's own var slots, THEMES and
the QuestAudio transport are passed as values, and
onClipsReady / initQuest are apply-wrapped — initQuest stays
in the controllers as a declared difference, so the boot
sequence itself is not rewired. refreshProfile's original
typeof-exercise guard was always true (exercise is a
declared slot) and is read through the exercise getter.
The journey/planning/routing core (parentConfig,
guidedEnabled, disableBannerButtons, forwardToOperation,
forwardToLandingOrGames, forwardToGames, startPlannedChoice,
startPlannedOrdinary, startRequired, showJourney,
refreshChoices) is likewise single-source in
`quest-planners.js` (`QuestPlanners.create(deps)`, slice
11, 2026-12-24): the page operation is the one declared
parameter (the controller's own PAGE_OPERATION slot, the
quest-storage prefix pattern), live state arrives through
deps getters over each controller's own var slots, the
QuestAttempt / WinSequence functions are passed as values,
and newProblem / computeOffers / buildChoices /
enterPatternView / openContinuation are apply-wrapped.
showJourney (74 lines) was the largest mirrored body in
either controller.
The Super Mystery core (showSuperFlash, updateSuperUI,
startSuperMystery, applySuperToCurrentProblem) is likewise
single-source in `quest-super.js` (`QuestSuper.create(deps)`,
slice 11, 2026-12-24): superMode / superHidden / flashTimer
and the super DOM slots stay controller slots reached
through get/set deps accessor pairs (quest-chest reaches
flashTimer through its own pair), THEMES is passed as a
value, and refreshProfile / updateChoiceState are
apply-wrapped.
The pattern-entry / continuation presentation
(enterPatternView, showPatternEntry, openContinuation) is
likewise single-source in `quest-pattern-entry.js`
(`QuestPatternEntry.create(deps)`, slice 11, 2026-12-24):
patternEntry and solved stay controller slots written
through set deps accessors (newProblem writes patternEntry
directly; quest-solve-routes reads the same slot), and
refreshProfile is apply-wrapped.
The speech emphasis / focal visibility core (clearEmphasis,
emphasize, ensureFocalVisible) is likewise single-source in
`quest-emphasis.js` (`QuestEmphasis.create(deps)`, slice 11,
2026-12-24): the pair handle and counting numbers are
controller slots read through deps getters at call time,
and $all / attachWave / reducedMotion / sleep are passed
as values.
The solve-route state (ordinarySolving, updateSolveRoutes,
autoCompleteRemaining) is likewise single-source in
`quest-solve-routes.js` (`QuestSolveRoutes.create(deps)`,
slice 11, 2026-12-24): the solving state and route DOM
slots stay controller slots reached through deps
getters/setters, predictRouteShown / stepRouteShown are
passed as values, and movesRemain / updateChoiceState /
onChoice are apply-wrapped.
The remaining-move predicate (`movesRemain`) is likewise
single-source in `quest-solve-routes.js` (`QuestSolveRoutes.create`,
slice 12, 2026-12-24): its two bodies differed only by the
engine state-shape field (addition `st[solution.sourceSide]`,
cancellation `st.right`), which is now the factory's ONE
declared parameter `deps.remainingOf(state)`, supplied per
controller as exactly that expression over its live solution;
strategicMode / stepIndex arrive through get deps accessors.
The status/equation presentation (updateSoundToggle,
paintStatus, renderEquation) is likewise single-source in
`quest-status.js` (`QuestStatus.create(deps)`, slice 11,
2026-12-24): the status/equation state and DOM slots stay
controller slots read through deps getters, $ / iconHtml /
the QuestAudio transport are passed as values, and
digitSpans is apply-wrapped. updateSoundToggle carries no
per-page difference and no sound key — the aq-/cq-
sound-key dual-write lives in initQuest (a declared
difference, untouched), preserved byte-for-byte by not
moving it.
The start-of-exercise song trigger and its equation beat
dance (startExerciseSong, beginSongDance, stopSongDance,
applySongDanceBeat) are likewise single-source in
`quest-song-dance.js` (`QuestSongDance.create(deps)`,
slice 10, 2026-12-24): the four bodies were byte-identical
in both controllers, comments included. The song-dance
state and the 540ms FIND_OUT_WHY_BEAT_MS grid are factory
instance state (only these four functions ever touched
them); the QuestAudio transport, the hosting controller's
QuestAttempt currentExerciseId and its QuestDom
reducedMotion are passed as stable values, and the equation
DOM slots (eqA / eqB / eqQ) stay controller slots read
through deps getters at call time. No jingle trigger or
cancellation semantics changed: the dance still begins only
from the transport handle's start resolution inside
startExerciseSong, and every stopSongDance call site in the
controllers calls the same local alias.
Arrival Phases amendment (2026-12-31): the exercise-start
song attempt and the equation dance are RETIRED — the
opening song's only home is the pattern visit (Pick), and
an exercise is dealt in quiet. beginSongDance,
applySongDanceBeat, stopSongDance and the dance state are
deleted; startExerciseSong remains as the deal's quiet
scoping step (it sets the jingle exercise and warms the
inverse cue, and attempts no song). The paragraph above
stands as the slice-10 record of what was unified before
the retirement.
Privacy opens a nondestructive modal overlay fetched from the same
slice's `privacy.html` (one source; the standalone URL and its
allowlisted returns keep working, with the same inviting themed
Back top and bottom); the statistics choice inside it binds through
`telemetry-ui.js`'s repeatable `bind()`. Both overlays share one
inviting Back control (Play's dimensional face, bounded breathing,
reversed shine, current themed artwork — the gold car or Classic E); Back,
Escape, backdrop and browser Back restore the exact originating
screen. `install.html` deliberately keeps only its standalone
Privacy link (no telemetry there, so no overlay choice could work).
The game list (`games.html`) shows only enabled modes/operations,
with no difficulty or capacity controls and no parent settings. Quest ordinary problems are drawn from the
single legal set defined once in `quest-range.js`: both positive
operands inside the configured inclusive range (subtraction
first ≥ second) and the answer never above the range maximum —
the minimum bounds the starting numbers only, so a subtraction
answer may be smaller than the lower bound. A newly offered Power
of Ten lesson and its follow-up practice are the ten-crossing
subset of that same legal set, enumerated from it rather than
re-bounded, committed as a pair only when
enumeration finds at least two distinct ten-crossing problems for
the operation; otherwise the due lesson defers without consuming
credit and ordinary play continues, rechecked at each win and on
reload/entry. Free Play permits each operand independently
from zero through the upper bound. URLs carry no theme entry
choice: `?theme=` is not a theme input anywhere (picker Play
links and state links are world-silent; the state-link fragment
has no theme parameter), and level/range/mode/operation/max/
problem URL values never override parent configuration. The
world comes only from the parent configuration, resolved before
first paint by the one resolver (`theme-resolver.js`, inlined by
the assembler at each page's token): a valid configured world is
served; no configured world means NO world is served — quest
pages forward to the gate, where the adult chooses in Parental
Settings. Pages consume the world as a bundle by role
(`theme-bundle-cars.js` / `theme-bundle-mermaids.js` via
`theme-runtime.js`): render helpers take role keys, never symbol
ids, and world literals are confined to the bundle files, the
resolver, and `theme-exception-registry.cjs`. Already-committed Quest exercises,
presentations, reservations and Power/transfer obligations are
honoured across settings changes; new settings apply to subsequent
ordinary and Power opportunities. The pattern step (Pattern Rework, 2026-12-25) follows every counted
win in every range and configuration: the child places one icon
from a fixed palette decoupled from exercise stamps, the pick is
that win's counted prize, and Undo/Redo edit the pattern only,
never the counter. Super Mystery is an ordinary scheduler citizen
gated only by the independent-answers setting. The resolved
profile name is exposed as `window.__questProfile`; Quest pages
start behind a static, geometry-preserving initial-presentation
gate (`.quest-initializing` + inert `.page`) that the controller
releases only after resolving the actual entry activity, and
keeps closed while forwarding. An inline startup guard in
`<head>` of both Quest pages and Explore (`free-play.html`, whose
body starts `hidden` instead of gated) watches that release: it
starts before any stylesheet or gameplay script, reveals a themed
recovery surface (Retry on a player tap only, plus Back to the
game list) outside the gameplay region when initialization is
confirmed failed, offers the same Back with a keep-waiting choice
when startup is merely slow (never declared a failure), and is
dismissed by the controller's successful reveal; an initialization
exception keeps the gate closed rather than revealing the
speculative shell. It never reloads on its own, never touches
storage, and never treats optional audio, artwork, seasonal or
telemetry failures as fatal. Fresh ordinary entry is normal;
Treasure Chest is reached only through a Super exercise — entered
via the scheduler's rotation or a committed/reserved one, never
through the pattern step — the post-completion banner offers
exactly one forward choice (Next), and a Super exercise's mode
never sticks into the next ordinary draw.
Profile/config storage keys are namespaced per environment path, so
a `/test/` choice can never leak into production. The
gate records its forward decision as `window.__gateForward`. The
release checker (`release-check.js`) runs on the game pages and in
`<head>` on the gate, game list, privacy and install pages — a cached installed
landing page must heal itself instead of reopening stale forever, but
never after a parent interacts (Parental settings, Play, privacy choice, Install) and
never once navigation away has begun. Every user-facing page
(gate/splash hero, game list, game pages, privacy, install hero) shows the commit
hash centred beneath the whole Mathachoo! mark, filled from the
loaded page's embedded release SHA in every environment:
`brand-footer.js` fills it where the checker ran before the tag was
parsed and couples the fixed bottom-left footer
mark's scale to distance-from-bottom (full at/near the bottom and on
fitting pages, compact while scrolling gameplay, click-through,
safe-area aware, reduced-motion binary); it never reloads anything.
The footer markup has one source (`FOOTER_HTML` in
`brand-footer.js`): `games.html` and `privacy.html` carry no static
copy — the script injects it on those two pages — while the hero
version-tag wraps on the gate/install pages stay static (in-flow,
layout-reserving) and the gameplay pages keep their static footers.

`install.html` is the shareable parent-facing installation page
(production `/install.html` is the public link; every slice carries
its own relative copy and all links stay in-slice): native
`beforeinstallprompt` button only when the browser offers one and
only on an explicit tap, manual device steps otherwise, standalone
arrival state with Play first, and a plain install footer at the
foot of the landing Parental settings disclosure (hidden when
already standalone). It wears the
brand hero with van and mermaid side by side in neutral whole-app
colours (brand teal, blue/berry accents), registers no
service worker of its own (the Option G offline keeper below is
registered by the release-check bootstrap, never by this page and
never to manufacture installability), adds no tracking or settings
writes, and leaves the
manifest name/icons/start URL/scope untouched.

Counting audio is canonical-or-silent (`quest-audio.js` for Solve
and Explore, `counting-voice.js` for the legacy play page;
`quest-clip-preload.js` fetches and decodes both content-hashed
number sprites and all five songs early on Solve and Explore,
warms their bytes at low priority on the game list, and the game
adopts its context and the decoded buffers — sprites via `take`,
songs via `takeSong`, with a force-cache fetch as the transport's
fallback; only the content-hashed sprites carry immutable
`_headers` caching, and a song replaced under the same name
needs its name bumped; the song set itself is enumerated
once in `quest-songs.js` — key, stem, and the url and claim
derived from them — and the preload, the `quest-audio.js`
transport and the suites all build from that table, with
`song-list.test.cjs` failing if a consumer or suite restates
the enumeration: adding a song is adding one entry there):
a counting sequence voices only when both recorded
voices are decoded and the context is running inside the bounded
start budget, otherwise it counts visually in silence and the
next sequence voices. Device speech is never substituted for a
missing recording, one ready voice never alternates with a
substitute, and recordings landing mid-sequence never switch
the backend part-way through. One warm-context exception: when
both sprites are already decoded but the context is merely
suspended/interrupted, only the current spoken pair is skipped
and canonical voices may join at the next pair boundary, on the
unchanged presentation grid (no added wait or shift). The sound
button paints the voices' state, not the context's (Matt,
2026-12-24, superseding the PR #30 "ready only while running"
rule, which spun endlessly on arrival because iOS cannot run a
context before the first gesture): ready once the voices are
decoded, whatever the context is doing; loading only while the
voices are actually fetching/decoding or a resume attempt is in
flight for a sound trying to play now (bounded, so it always
settles back to ready); unavailable only for genuinely
degraded/missing/closed/no-capability audio. The tap is decided
by the real context, not the paint: a tap while the context is
not running hurries/unlocks and never mutes; only a tap with
the context actually running mutes, and the ready aria label
says "tap to turn off" only in that state (plain "Sound on"
while the context is not running). Independent-answer feedback is also
recorded canonical speech (the exact remaining-tries phrases in
both voices, `audio/{boy,girl}/try-again-*.mp3` and
`look-again.mp3`, one voice per exercise, whole-phrase highlight
synced to actual clip playback); Solve uses no device speech.
Warm reloads reuse the hashed sprites via
HTTP cache (`force-cache`, with a reload-mode retry so a cached
error never latches). Option G (2027-01-01) adds the one service
worker: an assembler-generated `sw.js` per slice (a generated-file
class, byte-verified like the sitemap), holding a sealed per-build
shell cache (full manifest hash-verified at install; any miss
invalidates the whole build cache), network-first HTML always,
pass-through for `release.json`, telemetry and all audio, and no
force-control of open pages. `release-check.js` is its
registration bootstrap and kill switch: it consults each fresh
`release.json`'s assembler-written `kill` field before registering,
and after registration a fail-closed self-test (worker probe SHA
vs `release.json` SHA, plus one `?h=` asset's hashed bytes) keeps
or unregisters the worker — any doubt runs exactly as the
no-worker app did. The worker script itself is served `no-store`
and every `?h=`-addressed asset `immutable` (see
`scripts/cloudflare/_headers`).

Promotion is updating the `PRODUCTION_SHA` pointer to a
verified HEAD commit; rollback is pointing it back. `/test/` follows
HEAD, so iterating there is free; production only moves when
the pointer moves. Each pointer update is a pull request merged to protected
`main` after the required `verify` check. Never edit
production by hand — change the pointer or the source and let the workflow
deploy. A workflow run whose pointers or HEAD are no longer current when
it reaches the deploy step skips the deploy, so a stale run can never
overwrite a newer release. The deploy gate runs the full suite once, on
that run's HEAD source; a pinned snapshot was suite-verified when it was
promoted, and the assembler byte-verifies it again at deploy time.

Run the full suite from the repo root with the parallel runner:
`NODE_PATH=/tmp/jsdom-deps/node_modules node scripts/run-tests.cjs`
(install pinned deps first: `npm install --no-save --prefix
/tmp/jsdom-deps jsdom@31.0.0 @sinonjs/fake-timers@15.2.1`). The
runner discovers `test.cjs`, `test-themes.cjs`, and every
`*.test.cjs`, and prints per-file timings. Testing conventions
(virtual time at production durations, intermediate-state and
boundary assertions, completion lines) are in `scripts/TESTING.md`;
follow them when adding or migrating suites.
`environment.test.cjs` covers the two environments (Classic E at `/`
and `/test/`, and at the retired kid paths, which resolve to
production; no Berry Star anywhere, no "(Test)" titles;
the default profile resolves at first paint behind the initial gate;
the gate is the Play button (no splash, no auto-forward) plus
the Parental settings parent configuration, the game list is
`games.html`, the board is the unified Explore on `free-play.html`).
After a deploy, verify the live `release.json` files at `/` and
`/test/` name the expected SHAs.

The verified release is published to Cloudflare Workers Static
Assets (Worker `mathachoo`) on every push to `main` — Cloudflare is
the only publisher; there is no enablement gate. The workflow's
prepare job assembles and byte-verifies the two slices once and
uploads one shared artifact; the Cloudflare publication job is
serialized under its own concurrency group, re-checks freshness
immediately before publishing, and verifies its live URL against
the shared artifact.
Cloudflare tooling (pinned Wrangler, `_redirects`/`_headers`
templates, staging and verification scripts) lives under
`scripts/cloudflare/`, which the assembler excludes from every
slice; setup and rollback are documented in
`scripts/cloudflare/README.md`. Rollback is re-pointing
`PRODUCTION_SHA`; never roll Cloudflare back by changing a
pointer.

Deployment trust boundary: HEAD-controlled code executes only in the
unprivileged `verify` job (pull requests and `main`; no secrets, no
environment, no Actions cache, checkout credentials not persisted).
Prepare and publication jobs execute only tooling checked out from the
workflow's immutable `TRUSTED_TOOLING_SHA`; snapshot trees and the
assembled artifact are data, validated by release identity, path safety,
size/count bounds, immutable artifact ID, and tree hash. The operator
address lives only in the main-only `site-assembly` environment secret
and the Cloudflare token only in the main-only `cloudflare-production`
environment secret. No recurring
reviewer approval is configured. Updating deployment tooling requires
reviewing the tooling change, then explicitly advancing
`TRUSTED_TOOLING_SHA` in a workflow change through the owner's
authenticated GitHub session. These safeguards are reversible by the
owner through that session for authorized administration, then restored;
they are not an irreversible lockout.


Telemetry (`telemetry.js`, `telemetry-registry.js`,
`scripts/telemetry/`): aggregate statistics protocol v2 per the
2026-12-18 final handoff — US default-on only where server policy
allows, GB/EU/other/unknown off, GPC and Parental settings opt-out honored,
no session/stream identifiers or individual histories ever, daily
counters merged directly, v1 permanently rejected. Implemented and
tested locally; NOT deployed or collecting: server switch
`STATISTICS_ENABLED=false`, empty release allowlist, placeholder D1
ID, no telemetry Worker/D1/token exists. Submitted counts are
untrusted/fabricated, never evidence of genuine gameplay. Every rate
limiter fails closed; credentials, raw data, reports, exports, and
real-data fixtures never enter repo, slices, CI logs, or artifacts.
Activation needs owner push/deploy/production approval plus real
operator contact details in `privacy.html` (placeholder blocks
collection); see `scripts/telemetry/README.md`. No paid services, no
player authentication, no promoting pinned environments for tests.

Public GitHub publication safety: this repository is public, and
agents working here also see private context elsewhere. Before
sending anything to GitHub — a branch, commit, pull-request title or
body, comment, issue, screenshot, attachment, or log excerpt —
inspect the exact content for credentials and for private
operational information (unpublished vulnerabilities, credential
inventories, administrative or recovery details, private telemetry,
family information). Keep sensitive investigations in an
owner-controlled private location (Google Drive), not in GitHub;
public documentation covers sanitized, completed improvements and
infrastructure facts that are already inherently discoverable. Run
`node scripts/check-publication.cjs --staged` before pushing, and
pipe draft PR/comment text through
`node scripts/check-publication.cjs --stdin` where practical; its
output is redacted and a matched value must never be printed into
chat, logs, or a report. If a real credential is ever found in
public content, stop and prioritize revocation or rotation —
removing the commit is not remediation — and never publish a real
secret to test detection. The local scan, any hook, and the verify
job's tree scan are aids, not a universal boundary: they cannot see
content sent around them or judge private prose. GitHub secret
scanning and push protection backstop supported secret patterns on
pushes to this repository; everything else remains the publishing
agent's responsibility.
