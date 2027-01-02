'use strict';
/* Twin-parity registry — every function defined in the two Solve
 * quest controllers (addition-quest.js, 5,107 lines;
 * cancellation-quest.js, 4,901 lines), declared once as one of:
 *
 *   mirrored            the name exists in both controllers and
 *                       the bodies must stay equivalent under the
 *                       normalization documented in
 *                       twin-parity.test.cjs (comments stripped;
 *                       Addition<->Cancellation, aq-<->cq- and the
 *                       song-name swaps TenInOne<->StillTen /
 *                       HereToStay folded; whitespace collapsed).
 *   declared-difference the name exists in both and the bodies
 *                       legitimately differ; the reason is written
 *                       here and BOTH bodies are hash-pinned, so
 *                       any change to either body — including a
 *                       brand-new difference — fails the suite
 *                       until the entry is re-declared in the same
 *                       change.
 *   addition-only /     the name exists in one controller only,
 *   cancellation-only   with the reason it has no twin.
 *   shared              the name is defined in NEITHER controller:
 *                       it was extracted, single-source, into the
 *                       shared module named by the entry's
 *                       sharedIn (win-sequence.js from the
 *                       2026-12-24 win-sequence extraction;
 *                       quest-dom.js / quest-sounds.js /
 *                       quest-resize.js from the 2026-12-24
 *                       twin-controller unification slices 1-3;
 *                       quest-storage.js from slice 4;
 *                       quest-attempt.js from slice 5;
 *                       quest-prediction.js from slice 6;
 *                       quest-chest.js from slice 7;
 *                       quest-keypad.js from slice 8;
 *                       quest-counting.js from slice 9), its
 *                       body hash-pinned as sharedHash so a change
 *                       must be re-declared in the same change,
 *                       and any function definition with this name
 *                       reappearing in a controller fails.
 *
 * Why this exists (Matt, 2026-12-24): the two controllers are
 * hand-mirrored copies — 161 shared function names, most of them
 * body-identical — and every shared fix has to be made twice, by
 * memory. The December retrospective dismissed this with "no
 * documented divergence bug"; that was wrong. On 2026-12-05
 * Addition's guided-mode fix (rebuild the choice buttons after an
 * unsolved move) was never mirrored to Subtraction, and Ayan found
 * it live: on 25-11 the button still said 10 after the game had
 * moved 1. The same day, the Phase 4 strategic treatment passed
 * live on Addition while Subtraction still offered the pre-fix
 * choices. A registry does for the controllers what
 * storage-registry.cjs did for storage keys and
 * pressable-registry.cjs did for buttons: the enumeration becomes
 * a test, not a memory. A change to a mirrored behaviour must land
 * in both controllers, or the difference must be declared here,
 * in the same change (see AGENTS.md).
 *
 * The four asymmetries the 2026-12-24 twin-parity audit found
 * undeclared are classified in this registry, NOT fixed:
 * updateChoiceState (null-safety on newMysteryBtn), newRandomProblem
 * (announce threading), boardOverlay (no-board fallback), and
 * onClipsReady + revealSuperObjects (renderNextMove). The audit's
 * fourth item also mentioned a raw 'gate' substring count
 * difference between the files; that is a text count across
 * identifiers and comments, not a function, and the complete
 * function inventory below contains no unclassified asymmetry
 * corresponding to it. Classifying is not endorsing: each entry
 * says what the difference is so a future change has to face it
 * deliberately.
 *
 * What parity provably cannot catch (the audit, kept honest): a
 * bug present identically in both copies; the Dec 20 shared-
 * renderer symmetry class (both controllers were symmetric there);
 * the CSS cascade (the pressable registry's job); whether a
 * declared difference is pedagogically right (the Dec 5
 * source-side bridging asymmetry — addition's bridging check
 * tests only the destination side, left open for Matt's call —
 * lives in the policy modules and reaches the page through the
 * computeOffers entry, which records it; this registry does not
 * decide it); and real iOS device behaviour, which only a
 * device proves.
 *
 * Entry fields:
 *   name     the function name, exactly as defined
 *   kind     mirrored | declared-difference | addition-only |
 *            cancellation-only
 *   counts   definitions with this name per controller (nested
 *            helpers included; only 'finish' is above 1, on the
 *            cancellation side)
 *   reason   declared-difference and operation-only entries: why
 *            the asymmetry is intentional or classified
 *   addHash / canHash
 *            declared-difference entries only: first 16 hex of
 *            the SHA-256 of the side's normalized canonical text
 *            (params + body per definition, source order)
 *   sharedIn / sharedHash
 *            shared entries only: the shared module file, and
 *            the first 16 hex of the SHA-256 of the function's
 *            normalized canonical text in that file.
 *
 * SCENARIOS below maps the shared behavioural contract classes to
 * the suites that drive them on each operation. guided-multi-move
 * is driven inside twin-parity.test.cjs itself (the Dec 5
 * contract, both pages); the rest name the existing per-quest
 * suites, and the suite fails if a named file disappears or stops
 * referencing its operation's quest.
 */

const SCENARIOS = [
  {
    id: 'guided-multi-move',
    drivenHere: true,
    contract: 'After an unsolved guided move, the single choice button offers exactly the next engine move (solution.moves[stepIndex]). Driven in twin-parity.test.cjs on both pages with the mirrored pair 25+11 / 25-11: the first guided move is 10, and after it the button must offer 1 — the Dec 5 divergence, as a permanent scenario.',
    coverage: { addition: ['twin-parity.test.cjs'], cancellation: ['twin-parity.test.cjs'] },
  },
  {
    id: 'strategic-offers',
    contract: 'Strategic mode offers the policy module’s moves on both operations and rewrites them as moves are played (computeOffers / refreshChoices parity).',
    coverage: { addition: ['addition-strategic-quest.test.cjs'], cancellation: ['strategic-quest.test.cjs', 'durable-restore.test.cjs'] },
  },
  {
    id: 'keypad-speaker-attempts',
    contract: 'Independent-answer entry behaves identically on both quests: the keypad opens (closing every song window), the entered-number speaker disables in flight and re-enables, attempts are treasured and exhausted the same way.',
    coverage: { addition: ['keypad-answer-speaker.test.cjs'], cancellation: ['keypad-answer-speaker.test.cjs'] },
  },
  {
    id: 'win-next-release',
    contract: 'A completed exercise reaches the same settled win state on both quests and the single forward choice (Next) is released — never stuck pressed/disabled.',
    coverage: { addition: ['quest-completion.test.cjs', 'stuck-next-recovery.test.cjs'], cancellation: ['quest-completion.test.cjs', 'stuck-next-recovery.test.cjs'] },
  },
  {
    id: 'return-mid-win',
    contract: 'Returning to the page mid-win or after a long idle settles the pending presentation exactly once on both quests (recoverOnReturn parity); Back never bounces a journey in progress to the gate.',
    coverage: { addition: ['stuck-next-recovery.test.cjs', 'idle-restore.test.cjs'], cancellation: ['stuck-next-recovery.test.cjs', 'idle-restore.test.cjs'] },
  },
  {
    id: 'restore-mid-exercise',
    contract: 'An unfinished exercise restores with its board, attempts and moves intact on both quests, including after the tab’s session storage is discarded (durable mirror) — and a hosted inverse stage restores through the opposite page.',
    coverage: { addition: ['durable-restore.test.cjs', 'idle-restore.test.cjs'], cancellation: ['durable-restore.test.cjs', 'idle-restore.test.cjs'] },
  },
];

const ENTRIES = [
 {
  "name": "$",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "522b3f6c533da572",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): $ was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2027-01-01 (Ruling A): the keypad answer speaker now carries the shared data-sound-tap marker at its builder, so a soft-muted tap on it un-mutes through the transport's one arm."
 },
 {
  "name": "$all",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "94b24f25d22b6a0a",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): $all was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "annotationRects",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Cached board geometry (Stage 1, 2026-12-31): derives the quantity-annotation view's board-object rects from the remembered AdditionLayout plan for its measureObjects hook. Addition-only because cancellation's annotation is the membership-lanes view, whose marks track members through flights and keep live measurement by design (declared in quantity-annotations.js)."
 },
 {
  "name": "answerEntered",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "bdd7f12ad829ba10",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): answerEntered was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "applySuperToCurrentProblem",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "656f03adf957750d",
  "reason": "Single-source in quest-super.js since the 2026-12-24 twin-controller unification (slice 11, Super Mystery): applySuperToCurrentProblem was byte-identical in both controllers; it now lives in the QuestSuper factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. superMode/superHidden are written through set accessors over the controller slots; hideTreasureChest/openKeypad/setIntroCaption are the same function objects the controllers held. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-28 (Super promise screen): the tail no longer opens the keypad directly — it shows the wordless promise screen (showSuperPromise), with the one shortcut that a /test/ preview state link naming the dialog stage (kind=super&stage=dialog, read defensively off root.QuestPreview) still opens the keypad directly."
 },
 {
  "name": "arrowSvg",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "7434c8a27223a80e",
  "reason": "Single-source in quest-super.js since the 2026-12-28 Super promise screen: the one inline-SVG right arrow (stroke currentColor, the plus-badge pattern) painted into the promise go button and the Super dialog confirm key, so the way forward reads identically in both places. It lives at the module level of quest-super.js (not in the factory) because only quest-super.js paints it. Hash-pinned here so any change to the shared body is re-declared in the same change."
 },
 {
  "name": "attachWave",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "7c11e2467b92525b",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): attachWave was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "attemptAwaitingMove",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "4d02249bd418ef3e",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): attemptAwaitingMove was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "attemptScopeKey",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "a645fc2793f5153a",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): attemptScopeKey was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "attemptStorageKey",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "3b240ca77fe5d769",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): attemptStorageKey was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "autoCompleteRemaining",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-solve-routes.js",
  "sharedHash": "9b91887d4c12d7cf",
  "reason": "Single-source in quest-solve-routes.js since the 2026-12-24 twin-controller unification (slice 11, solve routes): autoCompleteRemaining was byte-identical in both controllers; it now lives in the QuestSolveRoutes factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. autoCompleting/silentAuto/fastSettle are written through set accessors over the controller slots the counting and flight code reads directly; onChoice/updateChoiceState are apply-wrapped, so the move engine is not rewired. Hash re-pinned in slice 12: its loop condition now calls the factory's own movesRemain directly instead of deps.movesRemain (movesRemain moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "badgeHtml",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "c5328b92a30e1008",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): badgeHtml was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "badgeIconHtml",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "c8abd0a689692120",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): badgeIconHtml was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2027-01-01 (theme-consistency redesign): the badge icon takes the ones-role symbol datum (id + viewBox) from the theme bundle through the themeLeftSymDatum dep; the aspect is the datum's own, never inferred from a symbol's name."
 },
 {
  "name": "badgeIconPx",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "ede608162c3fee5a",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): badgeIconPx was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "bigCheerSound",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "e70c58d78d799fbc",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): bigCheerSound was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "blip",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "3f7e42b887d3c1de",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): blip was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "boardStorageKey",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "f091b41180a829b0",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): boardStorageKey was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "boomSound",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "cf30ea4d44b689d1",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): boomSound was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "canPredict",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "b161b9128aa5a699",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): canPredict was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "cancelAttemptFeedback",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "a9082d6901f9a92a",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): cancelAttemptFeedback was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "cancelFallbackCelebration",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "c93e7891c7736e0d",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: cancelling the illustrated-fallback celebration handle was byte-identical in both controllers; the handle itself is WinSequence factory instance state, shared with presentRequired in the same factory. Hash-pinned here; a private copy in a controller fails the suite."
 },
 {
  "name": "celebrate",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "dffd9235e679701e",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the celebrate() entry (warm the celebration song, await the quest’s own showVictory, fall back to the committed-win presentation on error) was byte-identical in both controllers; showVictory itself stays in each controller as a declared difference and is passed in through deps. Hash-pinned here; a private copy in a controller fails the suite. Re-declared 2026-12-25 (entry-song warm): celebrate() also warms the next exercise's opening song beside the celebration song, so its load lands during the win/pattern step instead of beginning at that exercise's first instant."
 },
 {
  "name": "celebratePrediction",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "cheerSound",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "82c8f27828378c33",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): cheerSound was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "chestBurst",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "3f902407de541a24",
  "reason": "Single-source in quest-chest.js since the 2026-12-24 twin-controller unification (slice 7, treasure chest): chestBurst was byte-identical in both controllers; it now lives in the QuestChest factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the QuestDom helpers passed as values and controller functions apply-wrapped. Hash re-pinned in slice 12: it now calls the factory's own starBurst directly instead of deps.starBurst (starBurst moved into this factory in slice 12). The chest/cheer timers are factory instance state except flashTimer, which stays a controller slot (showSuperFlash, which stays in the controllers, also writes it) and arrives through a get/set accessor pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "clearBoardProgress",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "37a27b70230e1e9e",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): clearBoardProgress was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "clearCounting",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "797fa4e62762d2d5",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): clearCounting was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "clearDurableRecord",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "6114877f044cd5d5",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): clearDurableRecord was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "clearEmphasis",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-emphasis.js",
  "sharedHash": "3bc2207934abf4f9",
  "reason": "Single-source in quest-emphasis.js since the 2026-12-24 twin-controller unification (slice 11, speech emphasis/focal visibility): clearEmphasis was byte-identical in both controllers; it now lives in the QuestEmphasis factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. $all is the hosting controller's QuestDom function passed as a value. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "clip",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "55e61edc2fd9b51b",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: clip is the nested fragment player inside narrateVictory and moved with it into the WinSequence factory; it is registered separately because the parity inventory counts nested definitions. Hash-pinned here; a private copy in a controller fails the suite."
 },
 {
  "name": "closeKeypad",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "2a5cc8021e24e997",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): closeKeypad was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "consumePlannerDirective",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "ceb272da0ab86eb6",
  "reason": "Single-source in quest-planners.js since the Solve Planner wiring (PR 2b, 2026-12-30): the Next boundary's planner-directive consumer was never in the controllers at all — it is new shared machinery, born in the QuestPlanners factory, that reads the Solve plan's standing deal (SolveSession.currentDeal) and raises a dealt Power lesson or Inverse pair through the hosting page's PowerOfTen requestGuided door, starting a planned lesson through the shared startRequired. It reaches each quest's live state only through the factory's existing deps accessors (getPowerTen) in the same call order as the mirrored starters. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy appearing in a controller fails the suite."
 },
 {
  "name": "continuationProblem",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "2f9b5e0f4339a429",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): continuationProblem was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "currentExerciseId",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "ed5cca89554bf06a",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): currentExerciseId was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "disableBannerButtons",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "3918261b7e3f9b53",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): disableBannerButtons was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot). The banner DOM slots arrive through getters, so the disable still happens synchronously inside the forward calls, double-tap safe as before. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "dismissSuperPromise",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "53bd2fbfdf94716b",
  "reason": "Single-source in quest-super.js since the 2026-12-28 Super promise screen: dismissing the wordless promise (its go button's one click) clears the factory's promisePending state, hides the overlay and opens the keypad — the promise's only exit. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "durableRecordKey",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "654f35c545ec1e9f",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): durableRecordKey was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "el",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "4fad4fd18732dc69",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): el was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "emphasize",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-emphasis.js",
  "sharedHash": "67c11ad9fae16ac5",
  "reason": "Single-source in quest-emphasis.js since the 2026-12-24 twin-controller unification (slice 11, speech emphasis/focal visibility): emphasize was byte-identical in both controllers; it now lives in the QuestEmphasis factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The pair handle and counting numbers are read through getters over the controller slots at call time; attachWave is the hosting controller's QuestCounting function passed as a value. Speech attribution still fails closed exactly as before. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "enabledQuestOperations",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "46f1a46fcc46d801",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): enabledQuestOperations was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "ensureAttemptState",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "4bb282117c5d6c2e",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): ensureAttemptState was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "ensureCountingView",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "9d46250c9966d79f",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): ensureCountingView was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "ensureFocalVisible",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-emphasis.js",
  "sharedHash": "d478573c5fc22c71",
  "reason": "Single-source in quest-emphasis.js since the 2026-12-24 twin-controller unification (slice 11, speech emphasis/focal visibility): ensureFocalVisible was byte-identical in both controllers; it now lives in the QuestEmphasis factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. reducedMotion/sleep are the hosting controller's QuestDom functions passed as values; QuestPrediction reaches it through its existing apply-wrapped dep, unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "enterPatternView",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-pattern-entry.js",
  "sharedHash": "e3e09b76de79a167",
  "reason": "Single-source in quest-pattern-entry.js since the 2026-12-24 twin-controller unification (slice 11, pattern entry/continuation presentation): enterPatternView was byte-identical in both controllers; it now lives in the QuestPatternEntry factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. patternEntry/solved stay controller slots written through set accessors (newProblem writes patternEntry directly and quest-solve-routes.js reads the same slot); its dedicated comment moved with it and the var patternEntry declaration stays in the controllers. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "enteredNumberFrags",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "cf5f68825e555e04",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): enteredNumberFrags was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "flushPendingResize",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-resize.js",
  "sharedHash": "68da7927c2db32ae",
  "reason": "Single-source in quest-resize.js since the 2026-12-24 twin-controller unification (slice 3, resize/layout plumbing): flushPendingResize was byte-identical in both controllers; it now lives in the QuestResize factory, holds its own resizeFrame instance state, and reaches each quest's live layout state only through deps accessors (grids, lastGridWidths/pendingResize get-set, animating/phase get-set, pair, applyResize, updateChoiceState, paintStatus). applyResize stays in the controllers as a declared difference and can adopt the same plain get/set accessor shape unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "flyGuessIntoEquation",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "b0bb1895b722f2c4",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): flyGuessIntoEquation was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "forwardToGames",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "86865c34a6c05223",
  "reason": "Single-source in quest-planners.js since 2026-12-28 (Solve exit-door inventory follow-up): the inverse preview's stage-2 New/Next exit was a raw location.replace('games.html') hand-mirrored inside both controllers' initQuest — the one programmatic exit bypassing the planners routing door; it now routes through this shared body, gaining the door's disableBannerButtons and the __questForward marker (a same-window stand-down signal only: the startup guard, adult-nav's overlay suppression and the presentation gate read it on the source page; games.html never reads it, and forwardToLandingOrGames already records the same 'games.html' value for the same destination). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "forwardToLandingOrGames",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "d50916afaf5edeac",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): forwardToLandingOrGames was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot).  Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "forwardToOperation",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "27a3de8f94b22c20",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): forwardToOperation was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot).  Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2027-01-01 (theme-consistency redesign): the forward URL no longer carries ?theme= — the destination page's resolver reads the parent configuration."
 },
 {
  "name": "gridWidths",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-resize.js",
  "sharedHash": "d9906bbb7a87ae47",
  "reason": "Single-source in quest-resize.js since the 2026-12-24 twin-controller unification (slice 3, resize/layout plumbing): gridWidths was byte-identical in both controllers; it now lives in the QuestResize factory, holds its own resizeFrame instance state, and reaches each quest's live layout state only through deps accessors (grids, lastGridWidths/pendingResize get-set, animating/phase get-set, pair, applyResize, updateChoiceState, paintStatus). applyResize stays in the controllers as a declared difference and can adopt the same plain get/set accessor shape unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "groupRows",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "dd6f09f8df52e19f",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): groupRows was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "guidedEnabled",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "d057998dbd56810b",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): guidedEnabled was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot).  Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "has",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "hideGuessCheer",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "9970ca298a12ed16",
  "reason": "Single-source in quest-chest.js since the 2026-12-24 twin-controller unification (slice 7, treasure chest): hideGuessCheer was byte-identical in both controllers; it now lives in the QuestChest factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the QuestDom helpers passed as values and controller functions apply-wrapped. Hash re-pinned in slice 12: it now calls the factory's own starBurst directly instead of deps.starBurst (starBurst moved into this factory in slice 12). The chest/cheer timers are factory instance state except flashTimer, which stays a controller slot (showSuperFlash, which stays in the controllers, also writes it) and arrives through a get/set accessor pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "hideSuperPromise",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "16241eaecbac4d78",
  "reason": "Single-source in quest-super.js since the 2026-12-28 Super promise screen: takes the promise overlay down WITHOUT opening the keypad — updateSuperUI calls it whenever Super is left (a peek, a new problem), so a stale promise can never cover an ordinary exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "hideTreasureChest",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "6586354056281188",
  "reason": "Single-source in quest-chest.js since the 2026-12-24 twin-controller unification (slice 7, treasure chest): hideTreasureChest was byte-identical in both controllers; it now lives in the QuestChest factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the QuestDom helpers passed as values and controller functions apply-wrapped. Hash re-pinned in slice 12: it now calls the factory's own starBurst directly instead of deps.starBurst (starBurst moved into this factory in slice 12). The chest/cheer timers are factory instance state except flashTimer, which stays a controller slot (showSuperFlash, which stays in the controllers, also writes it) and arrives through a get/set accessor pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "iconHtml",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "04649b00ad940d8b",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): iconHtml was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "iconSpan",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "dc68ad416a8ed97b",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): iconSpan was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "independentAnswersEnabled",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "6794c6aaafea392f",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): independentAnswersEnabled was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "init",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-boot.js",
  "sharedHash": "40bbb51ed775181b",
  "reason": "Single-source in quest-boot.js since the 2026-12-24 twin-controller unification (slice 11, boot/config/presentation-gate): init was byte-identical in both controllers; it now lives in the QuestBoot factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. initQuest stays in the controllers as a declared twin difference and arrives apply-wrapped, so the boot sequence itself is not rewired. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "keypadPress",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "0a560b94c8a03298",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): keypadPress was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash re-pinned for the 2026-12-24 dialog rule: the 'ok' branch now lands the closeSongWindows claim at the commitment itself (a parseable guess from a manually opened visit; the factory's keypadVisitAutoOpen slot, written only by openKeypad, carries how the visit began), so an uncommitted keypad visit consumes no song while a committed answer's flow is unchanged. Hash re-pinned 2026-12-31 for digit speech: the digit branch now calls speakTappedDigit (registered shared in this file) on every tap, before the length-cap check, so repeats and capped taps speak the tapped digit's name while composition, Delete and Enter behaviour are byte-for-byte the bodies they were. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "lifeMark",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "loadAttemptState",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "e5a310d004cb00bd",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): loadAttemptState was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "mirrorRecord",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "4b1d487be268fd7d",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): mirrorRecord was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "mountChest",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "aed47fae348c08eb",
  "reason": "Single-source in quest-chest.js since the 2026-12-24 twin-controller unification (slice 7, treasure chest): mountChest was byte-identical in both controllers; it now lives in the QuestChest factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the QuestDom helpers passed as values and controller functions apply-wrapped. Hash re-pinned in slice 12: it now calls the factory's own starBurst directly instead of deps.starBurst (starBurst moved into this factory in slice 12). The chest/cheer timers are factory instance state except flashTimer, which stays a controller slot (showSuperFlash, which stays in the controllers, also writes it) and arrives through a get/set accessor pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "narrateVictory",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "c715092f7a2ba808",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the spoken victory narration was byte-identical in both controllers; it now lives in the WinSequence factory and reads each quest’s live state through deps accessors (sound, exercise, solution, profile, voice-flip read/store, questAudio, playFragment, eqQ). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "onWrongGuess",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "c0cdc0c33c3a8da5",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): onWrongGuess was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "openContinuation",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-pattern-entry.js",
  "sharedHash": "0d65393d59f3edf8",
  "reason": "Single-source in quest-pattern-entry.js since the 2026-12-24 twin-controller unification (slice 11, pattern entry/continuation presentation): openContinuation was byte-identical in both controllers; it now lives in the QuestPatternEntry factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. WinSequence reaches it through its existing apply-wrapped dep, unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "openKeypad",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "5efa34b1f7876db2",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): openKeypad was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash re-pinned for the 2026-12-24 dialog rule: the open-time closeSongWindows claim became the transport's interruptSongWindows (cancel only the sounding/pending jingle instance, claim nothing) and openKeypad records how the visit began in the factory's keypadVisitAutoOpen slot, which the commitment in keypadPress consults. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "openTreasureChest",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "dcf8e88a819d593f",
  "reason": "Single-source in quest-chest.js since the 2026-12-24 twin-controller unification (slice 7, treasure chest): openTreasureChest was byte-identical in both controllers; it now lives in the QuestChest factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the QuestDom helpers passed as values and controller functions apply-wrapped. Hash re-pinned in slice 12: it now calls the factory's own starBurst directly instead of deps.starBurst (starBurst moved into this factory in slice 12). The chest/cheer timers are factory instance state except flashTimer, which stays a controller slot (showSuperFlash, which stays in the controllers, also writes it) and arrives through a get/set accessor pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "ordinarySolving",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-solve-routes.js",
  "sharedHash": "2b180e6d188ac23f",
  "reason": "Single-source in quest-solve-routes.js since the 2026-12-24 twin-controller unification (slice 11, solve routes): ordinarySolving was byte-identical in both controllers; it now lives in the QuestSolveRoutes factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. patternEntry is read through a getter over the controller slot quest-pattern-entry.js writes through its set accessor; movesRemain was apply-wrapped until slice 12, when it moved into this same factory (its state-shape difference is the factory's remainingOf parameter), so ordinarySolving now calls the factory's own movesRemain directly — hash re-pinned in slice 12 for that call change only. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "paintStatus",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-status.js",
  "sharedHash": "fc18fd6b5cfdabd3",
  "reason": "Single-source in quest-status.js since the 2026-12-24 twin-controller unification (slice 11, status/equation presentation): paintStatus was byte-identical in both controllers; it now lives in the QuestStatus factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. phase is read through a getter over the controller slot quest-resize.js writes through its own pair; the QuestAudio transport is passed as a value. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "paintSuperDialog",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "8dc05385170a9020",
  "reason": "Single-source in quest-super.js since the 2026-12-28 Super promise screen: paints the Super dialog variant from updateSuperUI — the locked chest at the top of the keypad card, the ordinary Back button hidden (gone, not disabled) while the objects hide, the Peek button in Back's seat at the top of the card (peeking eyes and the word Peek only — Matt's 2026-12-28 revision, replacing the under-the-keys pill that also carried a faded chest and the world return art), and the confirm key's chest promise (check + arrow + chest, super-confirm class, chest aria-label) — and restores the plain dialog outside Super. Re-pinned 2026-12-29 for the Peek label polish: the Peek word lost its period ('Peek', like 'Back' — Matt, 2026-12-29); the dialog paint is otherwise unchanged. The dialog elements are read by id from the hosting page, whose markup is byte-identical on both quests. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "parentConfig",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "929485b5ddc5ec4c",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): parentConfig was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot).  Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "parseParams",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-boot.js",
  "sharedHash": "ee799ce76f9671ec",
  "reason": "Single-source in quest-boot.js since the 2026-12-24 twin-controller unification (slice 11, boot/config/presentation-gate): parseParams was byte-identical in both controllers; it now lives in the QuestBoot factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. THEMES is the hosting page's own theme table passed as a value, and theme is written only through its set accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-29 (theme alignment): with no valid ?theme= entry choice and no stored session theme, parseParams now falls back to the parent configuration's world (QuestProfiles.loadConfig), so a fresh direct arrival on a Mermaids profile no longer lands in Cars; the stored session theme still stands ahead of the config, as the first-paint script now orders it too."
 },
 {
  "name": "persistAttemptState",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "5ca405d4dcefd8bb",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): persistAttemptState was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "persistBoardProgress",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "06737fabbe9d520c",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): persistBoardProgress was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "poll",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "popSound",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "56d0f5fbf57a5722",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): popSound was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Hash re-pinned 2026-12-31: popSound now delegates to the factory's woodTick (the wood-tick tap sound picked by ear that day); the tick's synthesis lives in woodTick's body in the same factory."
 },
 {
  "name": "predictRouteShown",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "4feca6a0595073ff",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): predictRouteShown was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "presentCommitted",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "8e05ce0bb2b6dc37",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the committed-win replay presentation was byte-identical in both controllers; it now lives in the WinSequence factory, with newProblem/openContinuation passed through deps and the operation supplied by each quest’s completedMath dep (its own PAGE_OPERATION). Hash-pinned here; a private copy in a controller fails the suite. Re-pinned 2026-12-30 (Solve Stage PR 2): the win replay's display board names the 'win-replay' spec source — it enters as a kind:'review' spec through quest-stage.js, not a side paint. Re-pinned 2027-01-01 (win replay fidelity): presentCommitted now seats the replay as showVictory seats the win — the banner opens before presentWin measures its flights, the presentation carries finalCelebration with a lifecycle generation, and the win's pattern completion is read in presentWin's beat and carried — after the device verdict that the replayed win was a lesser ceremony than the win itself (flyer starting above the answer; the Sing re-arming a motif instead of the song). Re-pinned again the same day (win replay sequencing): the celebration now presents only after the collection flight lands, as showVictory's order has it — presenting in the flight's own beat stacked the flight's latency inside the receipt's window, and on a cold page the receipt fell back to the static beat before the stage had played, so the win's animation never played at all."
 },
 {
  "name": "presentRequired",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "9867bdcedbc64624",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the required-presentation path (shared celebration controller, illustrated fallback, no-code failsafe) was byte-identical in both controllers; the fallback handle is WinSequence factory instance state and the quest’s celebration/powerTen/banner/theme are read through deps accessors. Hash-pinned here; a private copy in a controller fails the suite. Re-pinned 2026-12-30 (celebration scroll guarantee): every branch now frames the banner once per committed presentation through frameCelebration (same factory), so a celebration never begins off-screen. Re-pinned 2027-01-01 (Sing control): the presentation records its info on the factory (lastInfo) so the celebration's Sing replay can re-present the same win from the top through the new replayCelebration door; the presentation itself is unchanged. Re-pinned 2027-01-01 (One Sing): the lastInfo record and the replayCelebration door are REMOVED with the celebration's Sing seat — presentRequired no longer records a replayable win; the presentation itself is unchanged. Re-pinned 2027-01-02 (standing-celebration Sing): the lastInfo record returns — the presentation records its info on the factory again so the restored replayCelebration door can re-present it; the presentation itself is unchanged."
 },
 {
  "name": "replayCelebration",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "2bbb57f6d024e33e",
  "reason": "Single-source in win-sequence.js: the celebration Sing's replay door — the last committed presentation re-presented through the celebration controller without its win identity (the receipt settled by the original presentRequired never settles twice), flagged a replay so the controller re-stages the standing draw identically, its song re-triggered through the controller. Built 2027-01-01 (Sing control), removed the same day with the seat (One Sing re-scope), restored 2027-01-02 under Matt's ruling that a standing celebration carries its Sing. Hash-pinned here; a private copy in a controller fails the suite."
 },
 {
  "name": "frameCelebration",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "4e19cc9ade5783f5",
  "reason": "Single-source in win-sequence.js (2026-12-30, celebration scroll guarantee): presentRequired’s framing step — the banner framed once per committed presentation through the shared celebration module’s one helper (QuestCelebration.scrollToCelebration), so the celebration and its Next begin in view on both quests. The banner arrives through the celebrateBanner dep and the reduced-motion reader through deps, in the factory’s usual pattern. Hash-pinned here; a private copy in a controller fails the suite."
 },
 {
  "name": "push",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "quietBoundaries",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "963ffac9800fcec6",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): quietBoundaries was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "read",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "179359e83c4d70c6",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): read differed between the controllers ONLY by the aq-/cq- storage prefix; it now lives in the QuestStorage factory with that prefix as the slice's one declared parameter (deps.prefix, 'aq-' in addition-quest.js, 'cq-' in cancellation-quest.js), so every key it produces is identical to the pre-extraction key for that quest (proven against storage-registry.cjs, whose quest-prefixed-settings sites were re-declared in the same change). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "readRecord",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "af0f9cf168b6b907",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): readRecord was byte-identical in both controllers; it now lives in the QuestStorage factory and reaches each quest's live state only through deps accessors (profileName/exercise/solution/stepIndex), with the aq-/cq- storage prefix as the slice's one declared parameter (deps.prefix). Key inventory is pinned by storage-registry.cjs, whose sites for this function were re-declared in the same change. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "recordGuessObservation",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "07ab17a4907a71d1",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): recordGuessObservation was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "reducedMotion",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "43f4041d7da3c0a8",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): reducedMotion was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "refreshChoices",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "a7b1695bfe0b5727",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): refreshChoices was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot). computeOffers/buildChoices are apply-wrapped (declared twin differences in the controllers); strategicOffers is written through its set accessor over the controller slot buildChoices reads. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "refreshProfile",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-boot.js",
  "sharedHash": "f1a1f49f94d0580b",
  "reason": "Single-source in quest-boot.js since the 2026-12-24 twin-controller unification (slice 11, boot/config/presentation-gate): refreshProfile was byte-identical in both controllers; it now lives in the QuestBoot factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. theme/profile/preloadGateArmed stay controller slots reached through get/set pairs; the original typeof-exercise guard was always true (exercise is a declared slot, null until a problem starts) and is read through the exercise getter. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "releaseInitialPresentation",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-boot.js",
  "sharedHash": "74729d6ce78e159e",
  "reason": "Single-source in quest-boot.js since the 2026-12-24 twin-controller unification (slice 11, boot/config/presentation-gate): releaseInitialPresentation was byte-identical in both controllers; it now lives in the QuestBoot factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. pageEl is read through a getter over the hosting controller's own slot. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "rememberGridWidths",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-resize.js",
  "sharedHash": "73f6acbaf5b4d83d",
  "reason": "Single-source in quest-resize.js since the 2026-12-24 twin-controller unification (slice 3, resize/layout plumbing): rememberGridWidths was byte-identical in both controllers; it now lives in the QuestResize factory, holds its own resizeFrame instance state, and reaches each quest's live layout state only through deps accessors (grids, lastGridWidths/pendingResize get-set, animating/phase get-set, pair, applyResize, updateChoiceState, paintStatus). applyResize stays in the controllers as a declared difference and can adopt the same plain get/set accessor shape unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "renderAttemptState",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "40f6b3511087202d",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): renderAttemptState was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "renderEquation",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-status.js",
  "sharedHash": "f3020217fdf7a4a9",
  "reason": "Single-source in quest-status.js since the 2026-12-24 twin-controller unification (slice 11, status/equation presentation): renderEquation was byte-identical in both controllers; it now lives in the QuestStatus factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. digitSpans is apply-wrapped (the controllers hold the CountingPresentation function in a var assigned after the factory block, the quest-prediction.js precedent); the equation DOM slots arrive through getters. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-declared 2027-01-02 (the answered-boxes build): the body now also drives the shared answer band (answer-band.js) from its solved branch — the twins are that decoration's fourth door and this factory is their one shared render path, so the guarded band call lives here rather than as a copy in each controller; Power challenges are excluded by ruling, predictions paint no band, and every pre-existing behaviour is unchanged."
 },
 {
  "name": "renderKeypad",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "6047cfbdc791567b",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): renderKeypad was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash-pinned here so any change to the shared body is re-declared in the same change, and  Hash re-pinned 2026-12-31 (Delete-visibility, Matt): renderKeypad’s confirm sync moved into the new syncEntryKeys (registered below), which also syncs the static back key — Delete exists only while the entry is non-empty and no guess is evaluating or converging, the confirm’s mirror.a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "replenishAttemptsAfterSuccessfulMove",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "65608578e509a027",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): replenishAttemptsAfterSuccessfulMove was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "restRectsFor",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Cached board geometry (Stage 1, 2026-12-31): both bodies derive a batch of objects' rest rects from the current step's layout plan plus one grid-origin read — the per-object getBoundingClientRect calls they replace were forcing whole-scene style recalculations per move on the floor tablet. The bodies differ because the board modules differ: addition projects AdditionLayout.plan through its displaySlots and geometryFor (ones-label rows); cancellation projects CancellationLayout.plan through CancellationBoard.activeSlots/activeGeometry. An id the plan does not place falls back to a live read in both.",
  "addHash": "5ec3c17c1a3a9b2b",
  "canHash": "ae89f7cfd8ac3843"
 },
 {
  "name": "resetCounting",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "ee65dbfe068eccbe",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): resetCounting was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "retainOrder",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "c63aef80702653ea",
  "reason": "Single-source in quest-dom.js (retained scene, Stage 2, 2026-12-31): the write-on-change child-order keeper both controllers' board layouts route through, so a layout pass leaves stationary pieces standing — no remove/re-insert churn on the retained scene. It lives in the QuestDom factory (leaf DOM, no live state). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "roadScene",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "ed9e623170592f99",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): roadScene was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "rollSteps",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "a75c7b26313b6b90",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): rollSteps was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "rollUnit",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "3dbe2b4d10ec6c79",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): rollUnit was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "scheduleResize",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-resize.js",
  "sharedHash": "9d3ff563b48c06fa",
  "reason": "Single-source in quest-resize.js since the 2026-12-24 twin-controller unification (slice 3, resize/layout plumbing): scheduleResize was byte-identical in both controllers; it now lives in the QuestResize factory, holds its own resizeFrame instance state, and reaches each quest's live layout state only through deps accessors (grids, lastGridWidths/pendingResize get-set, animating/phase get-set, pair, applyResize, updateChoiceState, paintStatus). applyResize stays in the controllers as a declared difference and can adopt the same plain get/set accessor shape unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "setCaption",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "3bf0df0c7aa2d19a",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): setCaption was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "setData",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "127ffef11856094c",
  "reason": "Single-source in quest-dom.js (retained scene, Stage 2, 2026-12-31): the write-on-change dataset door both controllers' board layouts route through, so a layout pass never dirties a stationary piece's style with a value it already carries. It lives in the QuestDom factory (leaf DOM, no live state). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "setIntroCaption",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "847aff55f571b272",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): setIntroCaption was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "setStyle",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "6e68939bc63c859e",
  "reason": "Single-source in quest-dom.js (retained scene, Stage 2, 2026-12-31): the write-on-change inline-style door both controllers' board layouts route through, so a layout pass never dirties a stationary piece's style with a value it already carries. It lives in the QuestDom factory (leaf DOM, no live state). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "setPhase",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-resize.js",
  "sharedHash": "ec0a4bcf3fcf7705",
  "reason": "Single-source in quest-resize.js since the 2026-12-24 twin-controller unification (slice 3, resize/layout plumbing): setPhase was byte-identical in both controllers; it now lives in the QuestResize factory, holds its own resizeFrame instance state, and reaches each quest's live layout state only through deps accessors (grids, lastGridWidths/pendingResize get-set, animating/phase get-set, pair, applyResize, updateChoiceState, paintStatus). applyResize stays in the controllers as a declared difference and can adopt the same plain get/set accessor shape unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "setSpeakerSpeaking",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "8ab4e7a92a9838ae",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): setSpeakerSpeaking was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "showGuessCheer",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "6821d86944775f50",
  "reason": "Single-source in quest-chest.js since the 2026-12-24 twin-controller unification (slice 7, treasure chest): showGuessCheer was byte-identical in both controllers; it now lives in the QuestChest factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the QuestDom helpers passed as values and controller functions apply-wrapped. Hash re-pinned in slice 12: it now calls the factory's own starBurst directly instead of deps.starBurst (starBurst moved into this factory in slice 12). The chest/cheer timers are factory instance state except flashTimer, which stays a controller slot (showSuperFlash, which stays in the controllers, also writes it) and arrives through a get/set accessor pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "showJourney",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "8ca4aa08550ceeaf",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): showJourney was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot). At 74 lines the largest mirrored body in either controller. presentCommitted/presentRequired are the hosting controller's WinSequence functions passed as values; enterPatternView/openContinuation (quest-pattern-entry.js, slice 11) and newProblem are apply-wrapped. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-30 (Solve Stage PR 2): its two entry display boards now name the 'journey-review' spec source — they deal as kind:'review' specs through quest-stage.js, never as entry paints; the rest of the body is unchanged. Re-pinned 2026-12-30 (transition ruling, F1): both entry display boards are DELETED — under Matt's ruling (a moment of nothing beats a moment of the wrong exercise) a continuation or pattern-presentation entry deals nothing, the boot's entry spec releases the gate over the undealt board, and the banner's Next deals the incoming exercise as the first exercise painted; the 'journey-review' source is retired with the boards, and the review kind's only producer is now win-sequence.js's win replay. Re-pinned 2027-01-02 (one post-win screen): the problem branch deals at boot through startRequired when the arrival is a picked plan forward (deps.pickedArrival) instead of standing the openContinuation banner — the player already confirmed on the previous page; plain returns keep the banner."
 },
 {
  "name": "showPatternEntry",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-pattern-entry.js",
  "sharedHash": "3053e0b927b12171",
  "reason": "Single-source in quest-pattern-entry.js since the 2026-12-24 twin-controller unification (slice 11, pattern entry/continuation presentation): showPatternEntry was byte-identical in both controllers; it now lives in the QuestPatternEntry factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. refreshProfile (quest-boot.js) is apply-wrapped; the banner DOM slots arrive through getters. Hash re-pinned 2026-12-25 for one added call: after enterPatternView, showPatternEntry now asks PowerOfTen to refreshPatternSurface, because entryOpportunity rendered the pattern area before the pattern-entry class landed and the entry visit came up with no palette (device report, 2026-12-25). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "showSuperFlash",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "4b10db88638ca173",
  "reason": "Single-source in quest-super.js since the 2026-12-24 twin-controller unification (slice 11, Super Mystery): showSuperFlash was byte-identical in both controllers; it now lives in the QuestSuper factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. superFlashEl/flashTimer stay controller slots reached through get/set pairs (quest-chest.js reaches flashTimer through its own pair); the 900ms timer callback re-reads the superFlashEl slot at fire time, exactly as the mirrored closure read the var. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "showSuperPromise",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "bc0390a408b9137b",
  "reason": "Single-source in quest-super.js since the 2026-12-28 Super promise screen: shows the promise a Super exercise opens on — the big locked chest, the hide-eyes badge and its speech bubble already in the static markup, and the go button painted here — wiring the go click once to dismissSuperPromise and latching the factory's promisePending state, which the controllers' onClipsReady consults so a Super never auto-opens past its promise. Falls back to opening the keypad directly on a page without the overlay. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-29 (promise words revision, Matt's device verdict): the go button is painted with its words ('Win a prize!') + the shared arrow instead of chest + arrow; the bubble's words are static markup, unchanged here."
 },
 {
  "name": "sleep",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "631d910df529a03f",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): sleep was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "speakAttemptFeedback",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "90b8e71be7260a2e",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): speakAttemptFeedback was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "speakCountWord",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "c801f0da2b0aaf41",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): speakCountWord was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "speakEnteredNumber",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "2736c0b946fa2183",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): speakEnteredNumber was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "speakTappedDigit",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "cb9d890d048313f8",
  "reason": "Single-source in quest-keypad.js since 2026-12-31 (digit speech, Matt: the Arithmetic keypad was silent while the Count pad speaks every tapped number — hearing-never-ends closed on this pad): speakTappedDigit is new code born in the QuestKeypad factory, never a controller body; keypadPress (its only caller) invokes it on every digit tap, before the length-cap check, and it speaks the single num-<digit> clip in the exercise's attempt voice through the same playFragment door and noSpeechFallback contract as speakEnteredNumber, after a stopSpeech cut at the shared door so a tap supersedes whatever is sounding (including the speaker's whole-number utterance, whose latch the cut releases). It reads live state only through the factory's existing deps accessors and the QuestAudio transport passed as stable values, and holds no state of its own. Hash re-pinned 2026-12-31 for tap dedupe (Matt): the body now first reads the transport's shared tap-guard claim (tap-speech-dedupe.js, held by playFragment) and returns without its cut or play call while the tapped digit's own name is still sounding — the burst produces one sound, every tap still composes in keypadPress, and different digits take the verbatim cut-and-speak path below the check. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "stale",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "6319162288e12503",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): stale is the nested staleness guard inside speakEnteredNumber, byte-identical in both controllers, and moved with its parent into the QuestKeypad factory, where it reads the factory's speakerAudioToken plus the hosting controller's live sound/keypad state through the same deps accessors as its parent, in the same order and on the same synchronous path. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "startExerciseSong",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-song-dance.js",
  "sharedHash": "aed4928b7ff4d1d6",
  "reason": "Single-source in quest-song-dance.js since the 2026-12-24 twin-controller unification (slice 10, song dance): startExerciseSong was byte-identical in both controllers; it now lives in the QuestSongDance factory, with the QuestAudio transport and currentExerciseId (the hosting controller's QuestAttempt function, slice 5) passed as stable values, and it calls the factory's own beginSongDance directly from the transport handle's start resolution — the claim/reset/attempt discipline and every jingle trigger or cancellation semantic are the verbatim body, unchanged. Hash re-pinned 2026-12-26 (inverse stage cues): the body now first sequences an inverse stage's label ahead of the opening song's attempt — the attempt itself moved verbatim into the factory's singFindOutWhy helper, reached directly for ordinary exercises and after the label's bounded moment for inverse stages, guarded by the speech token and the exercise identity so a superseded introduction never chains; the new inverseOperation dep (the hosting controller's pair/exercise slots) reports the stage, and the claim/reset/attempt discipline for the opening song is otherwise unchanged. Hash re-pinned again 2026-12-26 (inverse song redesign, Matt): the label-introduction chain is removed — an inverse stage's introduction is its ordinary opening song again, and the body's only inverse act is warming the stage's direction phrase (the inverseOperation dep) so no counted step waits on a cold decode; the opening song's claim/reset/attempt discipline is unchanged. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Hash re-pinned 2026-12-31 (Arrival Phases): the body no longer attempts the opening song at an exercise start — the song’s home is the pattern visit — so the trigger is now the arrival boundary only (the exercise-identity pointing every later claim reads, and the inverse stage’s direction-phrase warm); the beat dance and its three functions left the factory with the song, and their registry entries are removed in this change."
 },
 {
  "name": "startPlannedChoice",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "a3d7784ea1ead528",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): startPlannedChoice was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot). newProblem is apply-wrapped (a declared twin difference in the controllers). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-30 (Solve Stage PR 2): the same-operation deal names the 'planned-choice' spec source; the cross-operation commit-then-forward path is unchanged."
 },
 {
  "name": "startPlannedOrdinary",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "778bb2f65d7d8696",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): startPlannedOrdinary was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot). newProblem is apply-wrapped (a declared twin difference in the controllers). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-30 (Solve Stage PR 2): the same-operation deal names the 'planned-ordinary' spec source (or the caller's own source); the cross-operation commit-then-forward path is unchanged."
 },
 {
  "name": "startPreloadGate",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-boot.js",
  "sharedHash": "fb4a63bd3611beb1",
  "reason": "Single-source in quest-boot.js since the 2026-12-24 twin-controller unification (slice 11, boot/config/presentation-gate): startPreloadGate was byte-identical in both controllers; it now lives in the QuestBoot factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. preloadClips/markDegraded are the hosting controller's QuestAudio aliases passed as values and onClipsReady is apply-wrapped; preloadGateArmed stays a controller slot reached through a get/set pair. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-declared 2026-12-25 (entry-song warm): the gate also warms the opening song as the page opens, ahead of the entry pattern step and the first exercise."
 },
 {
  "name": "startRequired",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-planners.js",
  "sharedHash": "6e6d38335049f881",
  "reason": "Single-source in quest-planners.js since the 2026-12-24 twin-controller unification (slice 11, planners/routes): startRequired was byte-identical in both controllers; it now lives in the QuestPlanners factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The page operation is the one declared parameter (deps.pageOperation, the hosting controller's own PAGE_OPERATION slot). continuationProblem is the hosting controller's QuestAttempt function passed as a value; newProblem is apply-wrapped. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-30 (Solve Stage PR 2): the local deal names the 'required' spec source (the durable-restore path deals through it, its continuation problem being the restored journey's active exercise); the cross-operation commit-then-forward path is unchanged."
 },
 {
  "name": "startSuperMystery",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "26499ad95d1f5e15",
  "reason": "Single-source in quest-super.js since the 2026-12-24 twin-controller unification (slice 11, Super Mystery): startSuperMystery was byte-identical in both controllers; it now lives in the QuestSuper factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The entry guards are verbatim: the pattern fork's chest stamp choice remains the only way in and Power/transfer obligations still cannot be skipped. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "stepRouteShown",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "9457b466ffa76be4",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): stepRouteShown was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "store",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-storage.js",
  "sharedHash": "8666f19c9c13039a",
  "reason": "Single-source in quest-storage.js since the 2026-12-24 twin-controller unification (slice 4, storage & durable record): store differed between the controllers ONLY by the aq-/cq- storage prefix; it now lives in the QuestStorage factory with that prefix as the slice's one declared parameter (deps.prefix, 'aq-' in addition-quest.js, 'cq-' in cancellation-quest.js), so every key it produces is identical to the pre-extraction key for that quest (proven against storage-registry.cjs, whose quest-prefixed-settings sites were re-declared in the same change). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "submitGuess",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "3c157abaf8bf2fe1",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): submitGuess was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "superPromisePending",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "a482d7ebe24418d4",
  "reason": "Single-source in quest-super.js since the 2026-12-28 Super promise screen: the read side of the factory's promisePending state, bound as a same-named alias in both controllers (beside the other QuestSuper aliases) for the onClipsReady guard. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "syncAttemptValue",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-attempt.js",
  "sharedHash": "6c4c7f59ad8382fb",
  "reason": "Single-source in quest-attempt.js since the 2026-12-24 twin-controller unification (slice 5, attempt-state core): syncAttemptValue was byte-identical in both controllers; it now lives in the QuestAttempt factory, which reads no exercise or solution directly \u2014 exercise scoping arrives through the same controller's QuestStorage instance (slice 4) and live attemptState/keypadValue/attemptView/keypadSheet/powerTen state through get/set deps accessors over the hosting controller's own var slots, so a hosted inverse stage's attempt state is scoped by the hosting controller's live exercise. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "syncCounting",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "4d937c9d273cf680",
  "reason": "Single-source in quest-counting.js since the 2026-12-24 twin-controller unification (slice 9, counting sync): syncCounting was byte-identical in both controllers; it now lives in the QuestCounting factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, and consumes board/geometry ONLY through those accessors — the counting view is created from the hosting controller's own grids/numbers at call time, so no addition display geometry is baked in — with the QuestDom helpers and the QuestAudio transport/playFragment passed as values and popSound passed from the hosting controller's QuestSounds instance; countingView and countingToken stay controller slots (other controller code reads and writes them directly) reached through get/set accessor pairs. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "syncEntryKeys",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "3a50bb86830e9c30",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker), extracted from renderKeypad on 2026-12-31 for Delete-visibility: the one derivation of the dialog entry keys’ presence — the confirm exists only while a submit is possible (submit-visibility, Matt, 2026-12-30) and the back key, its mirror, only while there is something to delete and no guess is evaluating or converging (Matt, 2026-12-31) — hidden, never disabled, each seat standing empty at full size in the shared area map. It reaches each quest’s live state only through the factory’s deps accessors over the hosting controller’s own var slots, in the same call order as the renderKeypad body it was extracted from, so no call timing changes. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "syncSpeakerButton",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-keypad.js",
  "sharedHash": "42d222b2f9756572",
  "reason": "Single-source in quest-keypad.js since the 2026-12-24 twin-controller unification (slice 8, keypad + speaker): syncSpeakerButton was byte-identical in both controllers; it now lives in the QuestKeypad factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored bodies, so no call timing changes — with the PredictionEngine, the hosting controller's QuestAttempt and QuestPrediction instances and its QuestAudio transport passed as stable values, the QuestDom helpers (iconHtml, enteredNumberFrags) passed as values, and updateChoiceState apply-wrapped; speakerSpeaking and speakerAudioToken are factory instance state, read and written only by these functions (the resizeFrame/attemptAudioToken precedent). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "syncUrl",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-boot.js",
  "sharedHash": "5b33cd05109ce624",
  "reason": "Single-source in quest-boot.js since the 2026-12-24 twin-controller unification (slice 11, boot/config/presentation-gate): syncUrl was byte-identical in both controllers; it now lives in the QuestBoot factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. inverse/powerChallenge/powerFollowUp/theme are read only through getters over the hosting controller's own slots. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "treasureSound",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "7d27479544aa1af5",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): treasureSound was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "updatePredictionControl",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "923f93e6920598d0",
  "reason": "Single-source in quest-prediction.js since the 2026-12-24 twin-controller unification (slice 6, prediction/guess UI): updatePredictionControl was byte-identical in both controllers; it now lives in the QuestPrediction factory and reaches each quest's live state only through deps accessors over the hosting controller's own var slots, with the PredictionEngine and the slice-5 QuestAttempt instance passed as stable values and controller functions apply-wrapped. Hash re-pinned in slice 12: submitGuess now calls the factory's own onCorrectGuess directly instead of deps.onCorrectGuess (onCorrectGuess moved into this factory in slice 12). Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "updateSolveRoutes",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-solve-routes.js",
  "sharedHash": "6954db70458e13d0",
  "reason": "Single-source in quest-solve-routes.js since the 2026-12-24 twin-controller unification (slice 11, solve routes): updateSolveRoutes was byte-identical in both controllers; it now lives in the QuestSolveRoutes factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. predictRouteShown/stepRouteShown are the hosting controller's QuestPrediction functions passed as values; the route DOM slots arrive through getters. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-27 for the accepted \"Any tap is good.\" contender: the body now paints the single action line (I know! hidden whenever it cannot be used, never merely disabled; the \"Any tap is good.\" invitation, reached through the renamed getRouteTextEl dep, retires after the first successful move). Re-pinned again 2026-12-27 for the move-invitation unification + Matt's instruction/reassurance correction (22:53): the body now paints the reassurance text itself from the factory's REASSURANCE_TEXT (the one copy of the literal; both pages ship the span empty) and the reassurance shows exactly while the action line shows — as a truth it no longer retires after the first move; only instruction wording retires. Re-pinned 2027-01-02 for the move Undo (Matt, play-found on 13 − 3): the body now also creates the action line's Undo button once (the pattern step's registered .pattern-play-undo face, the app's one Undo face) and paints its visibility from the same state — standing exactly while a played move can be reversed (stepIndex > 0, ordinary solving, no temporary lock), hidden outright otherwise — with the reversal itself reached through the new undoMove dep and the face's mitten through the iconHtml dep."
 },
 {
  "name": "undoLastMove",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "addHash": "659c6df0325e47bf",
  "canHash": "be5ad1ecbc570974",
  "reason": "The move reversal (Matt, 2027-01-02 — the missing-Undo defect, found in play on the subtraction page's 13 − 3 and swept to both twins in the same change): step back one played move and repaint from the restored state (the resume repaint), trim the persisted board record with the step, attempts untouched. Declared difference, not mirrored, because each body clears exactly what its own controller's move start clears — cancellation clearMoveAnnotation + clearStillTenEmphasis and repaints its next-move chip (renderNextMove, a cancellation-only surface); addition clearRmHold + clearCounting + QuantityAnnotations.clear — and the shared spine (guards, step, repaint, pair restoreProgress, counting reset, persist, choice rebuild) is line-for-line the same. Its button is single-source in quest-solve-routes.js (updateSolveRoutes), which reaches this body through the apply-wrapped undoMove dep."
 },
 {
  "name": "nextMoveAnnouncement",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-solve-routes.js",
  "sharedHash": "9cc08732c679670a",
  "reason": "Single-source in quest-solve-routes.js since the 2026-12-27 move-invitation unification: the ONE writer of the cancellation page's screen-reader next-move chip text (all five branches — voices pending, solved, inverse pair, strategic, guided). The chip exists only on the cancellation page (twin registry: renderNextMove is cancellation-only; addition announces through its progress status instead), so only the cancellation controller consumes it, through renderNextMove as a thin state-snapshot delegate; the wording lives here so no chip literal lives in a controller. Before this change the five literals lived in renderNextMove's body in cancellation-quest.js, including the inverse-pair branch's retired instruction 'Tap to move' — the pair branch now names the pair stage's choice. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite (move-invitation-guard.test.cjs additionally locks the literals to this file)."
 },
 {
  "name": "updateSoundToggle",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-status.js",
  "sharedHash": "7240da3dd12f8539",
  "reason": "Single-source in quest-status.js since the 2026-12-24 twin-controller unification (slice 11, status/equation presentation): updateSoundToggle was byte-identical in both controllers; it now lives in the QuestStatus factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. The body carries no per-page difference and no sound key: the aq-/cq- sound-key dual-write lives in initQuest (addition falls back to 'cq-sound', cancellation to 'aq-sound'), which stays in the controllers as a declared twin difference, hash-pinned and untouched by this slice — the cross-wiring is preserved byte-for-byte by not moving it. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "updateSuperUI",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-super.js",
  "sharedHash": "2a19e7a04929cd9a",
  "reason": "Single-source in quest-super.js since the 2026-12-24 twin-controller unification (slice 11, Super Mystery): updateSuperUI was byte-identical in both controllers; it now lives in the QuestSuper factory and reads each quest's live state only through deps accessors over the hosting controller's own var slots — direct slot reads and writes in the same call order and on the same synchronous paths as the mirrored body, so no call timing changes by construction. THEMES is the hosting page's own theme table passed as a value; refreshProfile (quest-boot.js) and updateChoiceState are apply-wrapped and updatePredictionControl is the hosting controller's QuestPrediction function passed as a value. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-28 (Super promise screen): the body now also takes the promise screen down when Super is left (hideSuperPromise) and paints the Super dialog variant through paintSuperDialog; the superHidden reads are unchanged in number and order. Re-pinned 2026-12-29 for the Peek label polish: the board peek banner's word lost its period ('Peek', like 'Back' — Matt, 2026-12-29); the banner paint is otherwise unchanged. Re-pinned 2027-01-01 (theme-consistency redesign): the keypad return art is the theme bundle's accent role (symFor(theme, 'accent')), not a per-world symbol literal."
 },
 {
  "name": "userScrolledRecently",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "226e4a77d7ead0aa",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): userScrolledRecently was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "vibrate",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-dom.js",
  "sharedHash": "bde307d752883422",
  "reason": "Single-source in quest-dom.js since the 2026-12-24 twin-controller unification (slice 1, leaf DOM/utilities): vibrate was byte-identical in both controllers; it now lives in the QuestDom factory and reads each quest's live state only through deps accessors. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "whooshSound",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-sounds.js",
  "sharedHash": "245f80c41a9957ab",
  "reason": "Single-source in quest-sounds.js since the 2026-12-24 twin-controller unification (slice 2, sound one-liners): whooshSound was byte-identical in both controllers; it now lives in the QuestSounds factory and reaches the quest-audio transport only through the one deps.audio() accessor. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "applyResize",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Annotation ownership differs: addition clears the shared QuantityAnnotations layer; cancellation settles its per-page displayedAnnotation. Same family as the setTheme/newProblem annotation handling.",
  "addHash": "782820e18f89454e",
  "canHash": "892c65c14ec128c6"
 },
 {
  "name": "boardOverlay",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "AUDIT ASYMMETRY 3 — classified, not fixed: the no-board fallback differs — addition returns document.body with window scroll offsets; cancellation returns pageEl with null offsets, and its callers compensate for null. Recorded, not decided.",
  "addHash": "f62c4058b68e2f42",
  "canHash": "d55dda453c0445d8"
 },
 {
  "name": "buildChoices",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "The guided cue is operation-specific: addition’s need cue (ordinaryNeed — a move that fills the empty spaces to make a ten) vs cancellation’s borrow cue (ordinaryBorrow — a move that lands on a round ten), with matching badge and aria wording.",
  "addHash": "641e4ffa9c249fbb",
  "canHash": "79c4657607a3179c"
 },
 {
  "name": "clearBoundaryMarks",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-counting.js",
  "sharedHash": "7997f90c819b8780",
  "reason": "Single-source in quest-counting.js since twin slice 12 (declared-differences parameterization, group (ii) one-token): the two bodies differed ONLY by one class token — cancellation additionally clears 'group-boundary--opening' from its opening/separation bands, addition has no opening boundary state — now the ONE declared parameter deps.extraBoundaryClass (addition null, cancellation 'group-boundary--opening'), which the shared body prepends to the same selector list and removal list in the same order, so both quests' selector strings and removal orders are byte-equivalent to the originals. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "commitSolvedExercise",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "4fbdf5834a1c4911",
  "reason": "Single-source in win-sequence.js since twin slice 12 (declared-differences parameterization, group (i) state-shape): the two bodies differed ONLY by the engine state shape — E.isSolved(st, solution) with dest/source sides (addition) vs E.isSolved(st) with left/right (cancellation), and the committed answer/remaining fields following the same split — now the ONE declared parameter deps.stateShape { isSolved, answerOf, remainingOf }, supplied per controller as exactly those expressions over its own engine and live solution. Every other token is the verbatim shared body. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-31 (Matt's Super submit report): a successful commit now also settles the pattern slot at the same beat (powerTen.settlePatternSlot, guarded), so the pattern strip's Undo/Redo return leaves at the solving move instead of standing visible-but-unusable through the celebration until the win presentation."
 },
 {
  "name": "computeOffers",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Offer policy module differs: AdditionMoves.selectMoves (called with sourceSide) vs StrategicMoves.selectMoves (left/right only). The open Dec 5 bridging question (addition's bridging check tests only the destination side; 3,546 offered ones-group moves cross a boundary on the source side; left for Matt's call) lives in those modules and reaches the page here — recorded, not decided.",
  "addHash": "24c3cabcbd6f3735",
  "canHash": "fdc31c38f3f18886"
 },
 {
  "name": "finish",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 2
  },
  "reason": "Name-count asymmetry (addition 1, cancellation 2): the song-moment resolver nested in tenInOneMoment / stillTenMoment is the mirrored pair, and cancellation additionally defines a same-named nested resolver inside preparePairing (the corridor pairing wait) with no addition counterpart. Re-declared 2026-12-31 (Still Ten countable emphasis): the stillTenMoment resolver additionally clears the song's per-unit emphasis as its moment finishes, ahead of the win sequence; the tenInOneMoment resolver and the declared difference itself are unchanged.",
  "addHash": "5e08b1e846f62ac8",
  "canHash": "66c3e42a12fafd17"
 },
 {
  "name": "geometryFor",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Addition computes ones-label rows for the staging/count display and takes (grid, stagingTens, count, side); cancellation corridor geometry takes only (grid, theme).",
  "addHash": "316e028d7045b0b4",
  "canHash": "f89954e051c60cbf"
 },
 {
  "name": "unmuteFromSing",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "initQuest",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Bootstrap wiring differs where the boards differ: the element set (total-badge vs next-chip), the PowerOfTen.create options (operation name; keepFinalAnnotations on cancellation), and the anchors computation (destination/source cars vs left/right cars plus corridor bridging cars). Hashes re-pinned 2026-12-24 for PR #91 (audio preload, commit 57a6c51): its sound-toggle hurry/mute exemption landed inside this function identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-24 for the opening-song first-tap fix: the tap-to-end listener's sound-toggle exemption narrowed identically in both bodies to the song's pending state only (a sounding song now fades on a toggle tap too, via findOutWhySounding); the declared difference itself is unchanged. Re-pinned 2026-12-27 for the pattern Undo return visit: the onPatternReturnVisit hook landed inside this function identically in both bodies (refuse while animating, stop speech, present the pattern screen via showPatternEntry); the declared difference itself is unchanged. Re-pinned again 2026-12-27 for the \"Any tap is good.\" contender: the route element lookup changed identically in both bodies (#route-or -> #route-text, the invitation span in the new action line); the declared difference itself is unchanged. Re-pinned again 2026-12-28 for the Solve exit-door dedup: the inverse-preview stage-2 exit's raw location.replace('games.html') became a forwardToGames() call and the pagehide handler gained the celebration cancelAudio call its visibility-hidden branch already had, both identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-28 for the Make a Ten lesson song: the song hook (playCue / warm / playSong / playingSong / fadeSong through the transport's power surfaces) landed inside this function in both bodies, differing only by the operation name each body passes, as the create options already did; the declared difference itself is unchanged. Re-pinned again 2026-12-28 for the Make a Ten dominance fix: the song hook gained a sounding entry (the transport's powerSounding, read by the lesson's own tone gate) inside this function identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-28 for the Make a Ten cue dance: the song hook gained a cues entry (the transport's declared POWER_CUES choreography data) inside this function identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-28 for the Super Mystery promise screen: the attempt view gained the identical peekBtn (#keypad-peek) option in both bodies, and the keypad Peek button wiring (revealSuperObjects while superHidden) landed identically in both bodies beside the keypad-close wiring; the declared difference itself is unchanged. Re-pinned again 2026-12-29 for the unified Solve session: the Next handler gained the identical clean-boundary handoff call in both bodies (SolveSession.advanceFrom before the fresh draw), differing only by the page filename each body passes, as the create options already did; the declared difference itself is unchanged. Re-pinned again 2026-12-30 for the Make a Ten replay split: the song hook's playSong / playingSong / fadeSong entries now pass the quest's operation name to the transport's power surfaces (the replay sings only its own operation's part of the recording), identically in both bodies apart from the operation name each passes; the declared difference itself is unchanged. Re-pinned 2026-12-30 (Solve Stage PR 2): the boot tail's pattern-entry attempt and gate release now route through the page's QuestStage (commitEntry/settleEntry) when one is loaded — the direct releaseInitialPresentation call remains only as the no-Stage harness fallback — and the fresh inverse deal names the 'inverse-direct' spec source. Re-pinned 2026-12-30 (transition ruling, F2): the Next handler's inverse stage-2 branch changed identically in both bodies — the stage-2 deal now happens AT the tap (the restore became the committed spec's opening presentation inside pair.advance), with the handler arming animating + the 'restoring' phase after a successful deal and settling to 'complete' on a refused one; the declared difference itself is unchanged. Re-pinned 2026-12-31 (leave door): the review advance and the pattern return visit gained the identical leaveSongWindows call beside stopSpeech, and the pagehide handler gained it too, identically in both bodies; the declared difference itself is unchanged. Re-pinned 2026-12-30 (planner recovery): the served report is guarded on the exercise record standing — on the pattern step's Next the completed exercise is already settled and the slot is empty, so the report is absent there and the plan settles the deal as dealt; identically in both bodies, the declared difference itself unchanged. Re-pinned 2026-12-31 (sound reliability): the sound-toggle handler's unmute branch became the transport's recoverSound() door (the reset — close and replace a wedged context, re-prove on a running, advancing clock) in place of the plain resume sequence that could never clear an iOS interrupted context, identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-31 (tap-to-end widening): the start-song tap-to-end listener's trigger became the interaction itself — any tap fades the sounding opening song — instead of only taps inside a <button> element (the board's own surfaces, cars and counting/quantity cards, are plain elements; a tap on the \"20\" card left the song playing on device), the sound-toggle pending exemption unchanged, identically in both bodies; the declared difference itself is unchanged. Re-pinned 2026-12-31 (Arrival Phases): the sound-toggle mute branch lost its stopSongDance call (the dance is gone with the arrival song) and the tap-to-end listener gained the pattern-visit exemption (a visit is the song\u2019s home now; taps there are pattern selection, and only leaving the visit or muting ends it), identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-31 (Arrival Phases, tap-to-end order): inside the listener, the sound-toggle-while-sounding fade now runs BEFORE the pattern-visit exemption — a toggle tap on a sounding visit song must still fade it (the 2026-12-24 first-exercise rule), while every other tap on the visit stays exempt — identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-31 (merge with Power frame songs): the celebration song binding reads the kind\u2019s closing song from the one declared frame table (quest-songs.js FRAME) instead of naming playLookAgain directly — every kind names look-again today, so the played song is unchanged — identically in both bodies; the declared difference itself is unchanged. Re-pinned 2027-01-01 (Sing control): the celebration binding gained the Sing doors identically in both bodies — the song binding's stop (the transport's fade of the closing song), the singMuted reader, and the celebrationReplay door (reset the closing claim, re-present the recorded win through WinSequence.replayCelebration); the declared difference itself is unchanged. Re-pinned 2027-01-01 (two-silences Sing): the pattern-entry, celebration and Power deps gained the Sing presence doors identically in both bodies — patternSongHardMuted / patternSongUnmute, singHardMuted / singUnmute, and the Speak pill's soundHardMuted / soundUnmute, all reading the controller's soundAllowed and the shared unmuteFromSing; the declared difference itself is unchanged. Re-pinned 2027-01-01 (One Sing + Ruling A): the celebration binding lost its Sing doors — singMuted / singHardMuted / singUnmute and the celebrationReplay door are removed with the seat (the song binding's stop remains, as the closing song's stop door) — the Power deps gained closingSongPlaying / closingSongStop beside the patternSong doors, and the transport create gained the unmuteForSoundTap door (Ruling A's arm), identically in both bodies; the declared difference itself is unchanged. Re-pinned 2027-01-02 (theme follow-up): the boot restamp of <body data-theme> is guarded on the theme slot holding a world — the slot now takes the resolver’s verdict or null (no default world), and the Power things() closure reads the theme table through the empty-table guard; the declared difference itself is unchanged. Re-pinned 2027-01-02 (standing-celebration Sing): the celebration binding regained its Sing doors identically in both bodies — the celebrationReplay door (reset the closing claim, re-present the recorded win through WinSequence.replayCelebration), the two-silences readings (singMuted / singHardMuted / singUnmute), the start's speech stopper (singStopSpeech) and the One Sing covered reading (singCovered) — restoring, under Matt's 2027-01-02 ruling, the seat the 2027-01-01 One Sing re-scope removed; the declared difference itself is unchanged. Re-pinned 2027-01-02 (one post-win screen): the celebration binding gained the selection-song facade doors (the post-win visit's song playing/start/stop and its active reading), the PowerOfTen hooks gained presentationDone, reviewSettleHeld and visitSingCovered beside the patternSong doors, the planners deps gained the pickedArrival door, and the boot fork deals a picked plan landing directly instead of standing the entry visit — identically in both bodies; the declared difference itself is unchanged. Re-pinned 2027-01-02 (settle decoupled from the song): the PowerOfTen hooks gained presentationPerformanceDone beside presentationDone — the performance's own finish line, which the review's settled transition now waits on instead of the presentation's song-coupled end — identically in both bodies; the declared difference itself is unchanged.",
  "addHash": "fcf1afc3a55cd83e",
  "canHash": "c1f9c65ea63ec118"
 },
 {
  "name": "layoutPools",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Same job, different board modules: addition plans via AdditionLayout and display slots and paints the need slots; cancellation plans via AdditionBoard active slots/geometry, lays out the corridor and paints the borrow cue. Re-pinned 2026-12-31 (retained scene, Stage 2): both bodies route every style/dataset write through the QuestDom write-on-change door (setStyle/setData), and addition additionally keeps grid child order through retainOrder instead of re-appending every object on every pass, so a layout pass leaves stationary pieces untouched. What is drawn is unchanged; the declared difference itself is unchanged.",
  "addHash": "36035dde6abaaedd",
  "canHash": "4e5e532c0b0b4269"
 },
 {
  "name": "liftObjects",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Core flight choreography differs: addition lifts the moving set inside its grid for a transfer; cancellation lifts nodes into corridor slots and returns a landed promise exposing start(). Re-pinned 2026-12-31 (cached board geometry, Stage 1): both bodies stopped measuring every lifted node — addition takes the caller's plan-derived rects (restRectsFor) with a live-read fallback and remembers the wrap's union rect in document coordinates for the beat flights; cancellation derives its sources from restRectsFor plus any recorded separation offset. What is drawn is unchanged; the declared difference itself is unchanged.",
  "addHash": "ddea85c3132079f0",
  "canHash": "6d490fd71ad8573a"
 },
 {
  "name": "liftSourceRects",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation lift helper (cached board geometry, Stage 1, 2026-12-31): the lifting objects' source rects from restRectsFor plus any recorded separation offset. Cancellation-only because the separation offset it folds in exists only in the cancellation move; addition passes its plan-derived rects into liftObjects directly."
 },
 {
  "name": "movesRemain",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-solve-routes.js",
  "sharedHash": "eb8ee5191c52a554",
  "reason": "Single-source in quest-solve-routes.js since twin slice 12 (declared-differences parameterization, group (i) state-shape): the two bodies differed ONLY by the remaining-value field — addition reads st[solution.sourceSide], cancellation reads st.right — now the ONE declared parameter deps.remainingOf(state), supplied per controller as that exact expression over its live solution. Every other token is the verbatim shared body. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "newProblem",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Problem setup renders the operation’s board: addition resets regroup label rows and renders side roles and the total; cancellation clears difference-stage artefacts, resets and lays out the corridor, and renders the next move. Annotation clearing follows the applyResize family. Hashes re-pinned 2026-12-24 for PR #91 (audio preload, commit 57a6c51): its untouched-restore opening-song call landed inside this function identically in both bodies; the declared difference itself is unchanged. Hashes re-pinned 2026-12-26 (inverse song redesign, Matt): the inverse mount call gained its fifth argument identically in both bodies — the full-song hooks (play/playing over the transport's inverse-song surfaces) the completed pair's speak button sings through; the declared difference itself is unchanged. Hashes re-pinned 2026-12-27 (speak polish, Matt): the mount's song hooks gained a fade surface identically in both bodies — the transport's fadeInverseSong, which a speak re-press's graceful restart fades the sounding replay through; the declared difference itself is unchanged. Hashes re-pinned 2026-12-30 (transition ruling, F2): the inverse mount gained a second hook identically in both bodies — onStageStart, fired by pair.advance when the in-place second stage actually starts after its restore, releasing the 'restoring' phase the Next handler armed at the tap (animating off, phase 'ready', choices refreshed); the declared difference itself is unchanged. Hashes re-pinned 2026-12-31 (leave door): the deal gained the identical leaveSongWindows call beside stopSpeech, so leaving the replaced exercise fades every song, the dominant Power family included; the declared difference itself is unchanged. Hashes re-pinned 2026-12-31 (Power resume at the anchor): the Power lesson start gained the identical atAnchor option in both bodies — a board restored at stepIndex 1 starts the panel at question 2 over the restored board instead of re-asking question 1's played move (the device freeze, 'Invalid surviving identity'); the declared difference itself is unchanged. Hashes re-pinned 2026-12-31 (Arrival Phases): the deal lost its stopSongDance call; the Power lesson start gained the identical immediate option in both bodies (a lesson entered from a pattern visit presents its first question already open \u2014 patternEntry is captured at the deal\u2019s head for it, before the deal clears it); and the start-of-exercise boundary call lost its song-claim argument, startExerciseSong now taking none; the declared difference itself is unchanged. Hashes re-pinned 2027-01-01 (Sing control): the inverse mount's song hooks gained a muted entry identically in both bodies (the sound toggle's state, read by the completed pair's Sing for its absence rule); the declared difference itself is unchanged. Hashes re-pinned 2027-01-01 (two-silences Sing): the inverse mount's song hooks gained hardMuted and unmute entries identically in both bodies (the parent's hard silence and the shared unmuteFromSing), beside the muted entry the Sing control build added; the declared difference itself is unchanged. Hashes re-pinned 2027-01-01 (One Sing): the inverse mount's song hooks gained closingPlaying and closingStop entries identically in both bodies (the closing song's truth for the pair's one Sing); the declared difference itself is unchanged. Re-pinned 2027-01-02 (theme follow-up): the inverse mount receives the theme table through the empty-table guard (THEMES[theme] || themeTable()), so a no-verdict boot mounts no world; the declared difference itself is unchanged.",
  "addHash": "aa66cbd3e45fd733",
  "canHash": "711b4297d3c0234e"
 },
 {
  "name": "dealProblem",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "newRandomProblem",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "AUDIT ASYMMETRY 2 — classified, not fixed: cancellation takes (announce) and threads { announce } into newProblem, with callers passing false for no problem-start announcement; addition has no parameter and calls newProblem(a, b). The shapes differ even where the net behaviour matches; recorded, not decided. Re-pinned 2026-12-30 (Solve Stage PR 2): the draw now names the 'random' spec source in its dealProblem opts; the asymmetry itself is unchanged.",
  "addHash": "48c257b243897f14",
  "canHash": "490309ed200e3433"
 },
 {
  "name": "onChoice",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Move execution semantics differ by operation: addition transfers source->dest and detects compositions; cancellation cancels left/right and detects boundary moves. The surrounding contract (validate the amount, write the state, stop speech, unlock audio, phase + flight token) is shared. This function contains the guided buildChoices() branch whose one-sided loss was the Dec 5 divergence, so its bodies are hash-pinned: any change on either side must be re-declared here in the same change. Re-declared 2026-12-24 (D7 dead-code removal): the addition body lost only its two dead nested locals rectOfIds/destRectOfIds, proven to have zero call sites repo-wide; the declared difference itself is unchanged. Re-declared 2026-12-26 (inverse stage cues): both bodies gained the identical one-line cue in the shared pair branch — at a stage's first counted move (stepIndex 0) the pair move awaits the shared inversePhraseMoment (quest-song-dance.js) for the stage's operation, so the direction phrase sounds and ends before the move counts; the pair move itself and every other behaviour are unchanged, and the declared difference itself is unchanged. Re-declared again 2026-12-26 (inverse song redesign, Matt): the first-move-only cue is replaced identically in both bodies by the per-beat cue — the pair move's hooks now carry beforeBeat, awaited by the shared counting flow before every counted beat (the phrase sounds, then that beat moves and counts; the starting number is the initial pair, not a beat, and counts first with no phrase) — and the pair branch's stage-completion block now first awaits the shared inverseStageEndMoment (the stage's label, then its whole segment) ahead of the exercise's own completion; the declared difference itself is unchanged. Re-declared 2026-12-31 (Still Ten countable emphasis): the cancellation body additionally clears any sounding Still Ten unit emphasis at move start and arms the opened-ten capture beside the existing Still Ten gate; the addition body and the declared difference itself are unchanged. Re-declared 2026-12-31 (cached board geometry, Stage 1): the addition body now takes its source rects from restRectsFor and keeps them current through the preview/scroll shifts by translating them with the same deltas instead of re-measuring, passes them into liftObjects, reads the framing wrappers and the signal anchor from the wrappers' remembered document rects, passes the refreshed destination origin into onesRowRect, and derives landed offsets from the flight ends startBeatFlight records; the cancellation body and the declared difference itself are unchanged.",
  "addHash": "772b9669d1490d49",
  "canHash": "1014d6a9a7c69c24"
 },
 {
  "name": "onClipsReady",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Cancellation additionally calls renderNextMove() (cancellation-only) so the next-move cue repaints when the clips land; addition has no next-move renderer. (Audit asymmetry 4, renderNextMove half — classified, not fixed.) Re-pinned 2026-12-28 (Super promise screen): both bodies gained the identical guard — the waiting Super keypad opens only when no promise screen is pending (!superPromisePending(), the shared QuestSuper alias bound identically in both controllers); the declared difference itself is unchanged.",
  "addHash": "f16c738cbbe1cd9e",
  "canHash": "5eed188dff2e8727"
 },
 {
  "name": "onCorrectGuess",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-prediction.js",
  "sharedHash": "dc72e5a09debbf0b",
  "reason": "Single-source in quest-prediction.js since twin slice 12 (declared-differences parameterization, group (i) state-shape): the two bodies differed ONLY by the remaining-value state shape — solution.states[stepIndex][solution.sourceSide] with originalS (addition) vs solution.states[stepIndex].right with originalR (cancellation) — now the ONE declared parameter pair deps.remainingOf(state) + deps.getOriginalRemaining(), supplied per controller as exactly those expressions over its live solution and its own original-value slot. Every other token, await and celebration beat is the verbatim shared body. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite. Re-pinned 2026-12-31 (Matt's Super submit report): a correct guess now settles the pattern slot at the submit beat (deps.getPowerTen().settlePatternSlot, guarded), so the pattern strip's Undo/Redo return leaves with the guess instead of standing visible-but-unusable through the chest beat, answer flight and auto-demo until the win presentation."
 },
 {
  "name": "powerOfTenCues",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Power of Ten cue anchoring follows the board geometry: addition marks destination/source slots via display rows; cancellation marks the left/right grids directly. (Re-declared 2026-12-31 for the focal-ten change, Matt: at stage 1 only the focal ten band wears the ten green — addition takes the newest ten band via the mirrored-bottom-garage rule, cancellation the last ten band.)",
  "addHash": "ece6b92e21ed289a",
  "canHash": "c5f2b79b59f190c1"
 },
 {
  "name": "renderSide",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Flash and id details differ: cancellation suppresses the changed-flash when the digit HTML is unchanged; the fallback object-id construction differs (layout plan vs synthesised from the value). Re-pinned 2027-01-01 (theme-consistency redesign): buildGrid is called with a role key ('ones'/'tens') instead of a symbol id. Re-pinned 2027-01-02 (theme follow-up): the theme table is read through the empty-table guard (THEMES[theme] || themeTable()), so a no-verdict boot paints no world; the declared difference itself is unchanged.",
  "addHash": "c5e1fc72d58d6210",
  "canHash": "d6234677d0b3356f"
 },
 {
  "name": "restoreBoardProgress",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Inverse-stage hosting: each page restores the OPPOSITE operation’s inverse stage, so the replayed transition mirrors — addition’s restore applies the pair transition (both sides decrease, removed) for a hosted subtraction stage, cancellation’s applies the transfer transition for a hosted addition stage. The fits check follows the hosted stage’s arithmetic.",
  "addHash": "79664ed5966a412b",
  "canHash": "8501b6308e1363c3"
 },
 {
  "name": "revealSuperObjects",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Post-reveal refresh differs: addition re-renders the total (renderTotal, addition-only); cancellation renders the next move (renderNextMove, cancellation-only — same family as onClipsReady). The renderSide flash flags also differ per side.",
  "addHash": "f11cbcd745d76bb6",
  "canHash": "0d94fa886f9ffa19"
 },
 {
  "name": "rollDigits",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Digit-roll implementation differs: addition rolls through the engine rollUnit/rollSteps path; cancellation rolls by explicit hundreds/tens/ones decomposition of the remaining difference.",
  "addHash": "2a046e1d4223537b",
  "canHash": "66d80c32215e40d4"
 },
 {
  "name": "setTheme",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Theme repaint path differs by board: addition re-renders side roles and both sides; cancellation repaints the objects in both grids and in the corridor in place, and settles its displayed annotation. Re-pinned 2027-01-01 (theme-consistency redesign): setTheme no longer writes the stored session theme (the aq-/cq- theme keys are dead as resolution inputs); it only applies the journey's resolver-given world, and an invalid themeChanged value keeps the current world instead of silently becoming cars. Re-pinned 2027-01-02 (theme follow-up): the <body data-theme> stamp is guarded on the slot holding a world (never the string \"null\", never an invented world), the pair repaint and cancellation’s grid repaint read the theme table through the empty-table guard; the declared difference itself is unchanged.",
  "addHash": "a0ad40e97bac702a",
  "canHash": "82026308b20ba725"
 },
 {
  "name": "themeTable",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Declared 2027-01-01 (theme-consistency redesign): each controller derives its THEMES table from the theme bundles (window.ThemeBundles) — symbols by role, colours, nouns — instead of declaring world literals. Cancellation's derivation additionally carries per-child display names (the leftName/rightName fields), which are family data, not world data; that is the one declared difference.",
  "addHash": "cbe6bc88a9e3314c",
  "canHash": "c11a63f87c2ae8b5"
 },
 {
  "name": "showDestRing",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Signature and coordinate origin differ (rect + ringClass + glow vs a single targetRect), following the boardOverlay fallback difference.",
  "addHash": "f73979f76931b30f",
  "canHash": "12141dc17b32d11b"
 },
 {
  "name": "showSignal",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Signal flight differs: addition flies a signal between explicit rects under a phase variant; cancellation flies from the picked objects’ centroid with glowFor(amount) and a guarded removal. Re-pinned 2026-12-31 (cached board geometry, Stage 1): the cancellation body takes the picked objects' union from restRectsFor per side instead of measuring each picked object (the signal fires at move start, with every picked object at its plan slot); the addition body and the declared difference itself are unchanged.",
  "addHash": "e890b5dfb58fe34c",
  "canHash": "4adaeaa5e5758df5"
 },
 {
  "name": "showVictory",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Victory presentation anchors to the answer’s side: addition flies the answer from the destination side; cancellation from the left side, which also gains the difference-found class. The celebration op sign follows the operation (+ vs −).",
  "addHash": "8b83c1bb8a8ab07d",
  "canHash": "8f90e2f9ce953daf"
 },
 {
  "name": "starBurst",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "quest-chest.js",
  "sharedHash": "24c7496289bf471d",
  "reason": "Single-source in quest-chest.js since twin slice 12 (declared-differences parameterization, group (ii) one-flag): the two bodies differed ONLY by one flag — cancellation sets aria-hidden='true' on the burst host element, addition does not — now the ONE declared parameter deps.markAriaHidden (addition false, cancellation true), so addition's host still carries no aria-hidden attribute and cancellation's still does. Every other token is the verbatim shared body. Hash-pinned here so any change to the shared body is re-declared in the same change, and a private copy reappearing in a controller fails the suite."
 },
 {
  "name": "startBeatFlight",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Counting beat flights differ: addition flies units along the road via flyRoad with beat variants; cancellation lifts per-side pairs through liftObjects with denomination timing. Re-pinned 2026-12-31 (cached board geometry, Stage 1): the addition body places each unit's start centre from its wrapper's remembered document rect (plus the unit's own lift offsets) instead of measuring every unit per beat, and records each unit's flight end for the landing derivation; the cancellation body and the declared difference itself are unchanged.",
  "addHash": "f251b722dc9e6ebc",
  "canHash": "3afe5da9c1800f6a"
 },
 {
  "name": "startRoll",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Roll driver differs (with rollDigits): addition runs a self-contained rAF roller with nested timing helpers; cancellation delegates to its roll-step driver family (stopRoll/applyRollStep/frame).",
  "addHash": "695bdb50e73c6a4a",
  "canHash": "64907bb2969953a3"
 },
 {
  "name": "updateChoiceState",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "AUDIT ASYMMETRY 1 — classified, not fixed: addition guards `if (newMysteryBtn)` before disabling it and refreshes the theme control before the Power sync; cancellation dereferences newMysteryBtn unguarded and refreshes the theme control after. One side is defensive where the other is direct; recorded so any change re-declares it.",
  "addHash": "b88732984639ad93",
  "canHash": "758d1982975807b7"
 },
 {
  "name": "applyRmHold",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Reduced-motion hold management for composition arrivals."
 },
 {
  "name": "applyRoll",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal: applies one roll frame."
 },
 {
  "name": "burstAt",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer celebration helper: burst at an element position (cancellation counterpart family: burstAtPoint)."
 },
 {
  "name": "clampFinal",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal: final-position clamp."
 },
 {
  "name": "clearRmHold",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Reduced-motion hold management for composition arrivals."
 },
 {
  "name": "compositionEventFor",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Composition detection for the transfer engine: which group (five/ten/fifty/hundred) a move forms."
 },
 {
  "name": "compositionSizes",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Composition detection: the group sizes a move forms between two states."
 },
 {
  "name": "displayOnesRow",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: ones row of the display projection."
 },
 {
  "name": "displayRowCount",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: projection row count for the composition display (cancellation uses the corridor board)."
 },
 {
  "name": "displaySlot",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: single display slot lookup."
 },
 {
  "name": "displaySlots",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: display slot projection for a side."
 },
 {
  "name": "emphasizeHundredsDigit",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Composition beat emphasis: highlights the hundreds digit when a hundred forms."
 },
 {
  "name": "emphasizeTensDigit",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Composition beat emphasis: highlights the tens digit when a ten/fifty forms."
 },
 {
  "name": "ensureCaptionClear",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Caption clearing at the end of showVictory (the call itself is part of the showVictory declared difference)."
 },
 {
  "name": "flightDurationFor",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer flight helper: flight duration for a denomination."
 },
 {
  "name": "flyRoad",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer flight: flies units along the road between the pools."
 },
 {
  "name": "focalBandsFor",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board: focal bands for a composition size."
 },
 {
  "name": "formBoundaries",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board: draws the boundary marks when a group forms."
 },
 {
  "name": "frameMs",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal: frame scheduler."
 },
 {
  "name": "glowClassFor",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer flight helper: glow class for an amount (cancellation counterpart: glowFor)."
 },
 {
  "name": "nowMs",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal: clock source."
 },
 {
  "name": "onesRowRect",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: ones-row rectangle."
 },
 {
  "name": "ordinaryNeed",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Guided need cue behind buildChoices (cancellation counterpart: ordinaryBorrow)."
 },
 {
  "name": "paintNeedSlots",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Paints the need slots the guided need cue refers to."
 },
 {
  "name": "phaseVariant",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer flight helper: phase variant (signal/telegraph/direct timings) for a move."
 },
 {
  "name": "progress",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal: roll progress clamp helper."
 },
 {
  "name": "renderSideRoles",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board: renders the side role labels (smaller/bigger) for the transfer display."
 },
 {
  "name": "renderTotal",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board: renders the running total (cancellation renders the next move instead — see revealSuperObjects)."
 },
 {
  "name": "reviveTenInOneMoment",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Ten in One return-revival: releases the outstanding moment wait on page return."
 },
 {
  "name": "ringClassFor",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer flight helper: destination ring class for an amount."
 },
 {
  "name": "rollStepTotal",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal (see the startRoll declared difference)."
 },
 {
  "name": "rowRect",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: row rectangle."
 },
 {
  "name": "stage",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: nested staging helper."
 },
 {
  "name": "stageIsPowerStart",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Power anchors helper: whether a car set is exactly the Power starting operand (used by initQuest anchors)."
 },
 {
  "name": "stagingRectFor",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: staging rectangle for arriving objects."
 },
 {
  "name": "tenInOneComposeInPlan",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Ten in One plan test: whether a counting plan contains a compose-of-ten event (addition song family)."
 },
 {
  "name": "tenInOneMoment",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Ten in One song moment (addition song family; cancellation counterpart: stillTenMoment)."
 },
 {
  "name": "tick",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition rAF roll engine internal: per-frame tick."
 },
 {
  "name": "trailSparkles",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Transfer flight decoration: sparkles along a flight trail."
 },
 {
  "name": "applyRollStep",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll-step driver: applies one roll step (see the startRoll declared difference)."
 },
 {
  "name": "applySeparation",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Separation: applies the separation transition."
 },
 {
  "name": "bigBurstAtPoint",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Point-effect helper: large burst at viewport coordinates."
 },
 {
  "name": "buildGrid",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation board construction: builds a side grid of objects (addition builds through its layout/display path)."
 },
 {
  "name": "burstAtPoint",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Point-effect helper: burst at viewport coordinates (addition counterpart family: burstAt)."
 },
 {
  "name": "cancelBeat",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation counting beat: runs one cancellation beat of a move."
 },
 {
  "name": "clearMoveAnnotation",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation annotation model: clears the move annotation (addition clears the shared QuantityAnnotations layer instead — see applyResize)."
 },
 {
  "name": "clearSeparationTransition",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Separation: clears the separation transition state."
 },
 {
  "name": "corridorEl",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Corridor: the central corridor element (addition has no corridor; its middle is the transfer road)."
 },
 {
  "name": "corridorMetrics",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Corridor: metrics for corridor slots."
 },
 {
  "name": "corridorSlotBox",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Corridor: box for one corridor slot."
 },
 {
  "name": "decompHoldMs",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation beat phasing: decomposition hold duration."
 },
 {
  "name": "ensurePairMarks",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Pairing: ensures pair marks exist for the current state."
 },
 {
  "name": "focusMeeting",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Point-effect/flight helper: focuses the meeting point."
 },
 {
  "name": "frame",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll internals: nested frame closure for the roll-step driver."
 },
 {
  "name": "genuineBoundaries",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation boundary detection: the genuine ten-boundaries a move crosses."
 },
 {
  "name": "glowFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Flight helper: glow class for an amount (addition counterpart: glowClassFor)."
 },
 {
  "name": "groupingDiff",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation boundary detection: grouping difference between two states."
 },
 {
  "name": "guarded",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation async guard helper: wraps callbacks against stale tokens (used by its flight/signal code)."
 },
 {
  "name": "hereToStayInPlan",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Here to Stay plan test: whether a move enters the whole-tens-remaining state (cancellation song family)."
 },
 {
  "name": "isBoundaryMove",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation boundary detection: whether a move is a boundary (decomposition) move — used by onChoice."
 },
 {
  "name": "layoutCorridor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Corridor: lays out the cancelled pairs in the central corridor."
 },
 {
  "name": "markPairCancelled",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Pairing: marks a pair as cancelled."
 },
 {
  "name": "meetingPoint",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Point-effect/flight helper: the meeting point of the two sides."
 },
 {
  "name": "onEnd",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation pairing internals: nested transitionend handler inside preparePairing."
 },
 {
  "name": "openingBandsFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Separation: the opening bands for a decomposition."
 },
 {
  "name": "ordinaryBorrow",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Guided borrow cue behind buildChoices (addition counterpart: ordinaryNeed)."
 },
 {
  "name": "paintBorrowCue",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Paints the borrow cue the guided borrow refers to."
 },
 {
  "name": "pairHoldFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation beat phasing: pair hold duration for a denomination."
 },
 {
  "name": "pairKey",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Pairing: stable key for a cancellable pair."
 },
 {
  "name": "phasesFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation beat phasing: phase set for a move (addition counterpart family: phaseVariant)."
 },
 {
  "name": "pickedGroupsFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation board picking: picked objects grouped by denomination."
 },
 {
  "name": "pickedNodes",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation board picking: the nodes picked for a move."
 },
 {
  "name": "preparePairing",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Pairing: prepares the pairing for a counting beat (hosts the extra nested finish — see the finish declared difference)."
 },
 {
  "name": "preserve",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll internals: nested preserve closure for the roll driver."
 },
 {
  "name": "qualifies",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation song plan internals: nested qualification helper for the song plan tests."
 },
 {
  "name": "removeDestRing",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Flight helper: removes the destination ring."
 },
 {
  "name": "renderNextMove",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Next-move cue renderer (referenced by the onClipsReady and revealSuperObjects declared differences; addition renders its total instead). Since the 2026-12-27 move-invitation unification its body is a thin delegate: it snapshots live state and applies QuestSolveRoutes.nextMoveAnnouncement's result — the chip wording itself is single-source in quest-solve-routes.js."
 },
 {
  "name": "reviveStillTenMoment",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten return-revival: releases the outstanding moment wait on page return."
 },
 {
  "name": "roadMarkPending",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Flight helper: marks road slots pending for a flight."
 },
 {
  "name": "rowsFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll internals: rows for a roll step."
 },
 {
  "name": "separationOffsetFor",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Separation: offset for a separated group."
 },
 {
  "name": "setCorridorExpanded",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Corridor: expands/collapses the corridor for counting."
 },
 {
  "name": "shockwaveAtPoint",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Point-effect helper: shockwave at viewport coordinates."
 },
 {
  "name": "snapRoll",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll-step driver: snaps the roll to its final position."
 },
 {
  "name": "start",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll/pairing internals: nested start closure (roll-step driver / pairing flight family)."
 },
 {
  "name": "stillTenDecomposeInPlan",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten plan test: whether a counting plan contains a decompose-of-ten event (cancellation song family)."
 },
 {
  "name": "stillTenMoment",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten song moment (cancellation song family; addition counterpart: tenInOneMoment)."
 },
 {
  "name": "decomposeTenAt",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): per-beat resolver for the opened ten's ids on one side (cancellation song family; Ten in One needs no counterpart — its ten is composed, not split across two places)."
 },
 {
  "name": "stillTenOpenedTen",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): the opened ten from the move plan — the decompose beat's before-quantity Q names ids Q-10..Q-1, left ten winning when both sides decompose (cancellation song family)."
 },
 {
  "name": "stillTenUnitNodes",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): resolves the opened ten's unit nodes across the side's garage and the corridor pairs (cancellation song family)."
 },
 {
  "name": "clearStillTenEmphasis",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): removes the per-unit emphasis class and stops its watcher (cancellation song family)."
 },
 {
  "name": "showStillTenEmphasis",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): applies the per-unit ring to exactly the opened ten and watches playback for its end (cancellation song family)."
 },
 {
  "name": "watch",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): the nested playback watcher inside showStillTenEmphasis (cancellation song family)."
 },
 {
  "name": "singStillTen",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Still Ten countable emphasis (2026-12-31): the play-site wrapper that arms the song's picture off the unchanged transport attempt's own start signal (cancellation song family)."
 },
 {
  "name": "stopRoll",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation roll-step driver: stops the current roll."
 }
];

module.exports = { ENTRIES, SCENARIOS };
