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
 *                       sharedIn (today win-sequence.js, the
 *                       2026-12-24 win-sequence extraction), its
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "$all",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "answerEntered",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "applySongDanceBeat",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "applySuperToCurrentProblem",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "attachWave",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "attemptAwaitingMove",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "attemptScopeKey",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "attemptStorageKey",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "autoCompleteRemaining",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "badgeHtml",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "badgeIconHtml",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "badgeIconPx",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "beginSongDance",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "bigCheerSound",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "blip",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "boardStorageKey",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "boomSound",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "canPredict",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "cancelAttemptFeedback",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "sharedHash": "29717c0e4064fd25",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the celebrate() entry (warm the celebration song, await the quest’s own showVictory, fall back to the committed-win presentation on error) was byte-identical in both controllers; showVictory itself stays in each controller as a declared difference and is passed in through deps. Hash-pinned here; a private copy in a controller fails the suite."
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "chestBurst",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "clearBoardProgress",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "clearCounting",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "clearDurableRecord",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "clearEmphasis",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "continuationProblem",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "currentExerciseId",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "disableBannerButtons",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "durableRecordKey",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "el",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "emphasize",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "enabledQuestOperations",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "ensureAttemptState",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "ensureCountingView",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "ensureFocalVisible",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "enterPatternView",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "enteredNumberFrags",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "flushPendingResize",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "flyGuessIntoEquation",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "forwardToLandingOrGames",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "forwardToOperation",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "gridWidths",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "groupRows",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "guidedEnabled",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "hideTreasureChest",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "iconHtml",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "iconSpan",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "independentAnswersEnabled",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "init",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "keypadPress",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "mirrorRecord",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "mountChest",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "openContinuation",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "openKeypad",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "openTreasureChest",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "ordinarySolving",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "paintStatus",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "parentConfig",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "parseParams",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "persistAttemptState",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "persistBoardProgress",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "predictRouteShown",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "presentCommitted",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "79be57d0b08ad620",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the committed-win replay presentation was byte-identical in both controllers; it now lives in the WinSequence factory, with newProblem/openContinuation passed through deps and the operation supplied by each quest’s completedMath dep (its own PAGE_OPERATION). Hash-pinned here; a private copy in a controller fails the suite."
 },
 {
  "name": "presentRequired",
  "kind": "shared",
  "counts": {
   "addition": 0,
   "cancellation": 0
  },
  "sharedIn": "win-sequence.js",
  "sharedHash": "c7c9f460d653510d",
  "reason": "Single-source in win-sequence.js since the 2026-12-24 win-sequence extraction: the required-presentation path (shared celebration controller, illustrated fallback, no-code failsafe) was byte-identical in both controllers; the fallback handle is WinSequence factory instance state and the quest’s celebration/powerTen/banner/theme are read through deps accessors. Hash-pinned here; a private copy in a controller fails the suite."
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
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "read",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "readRecord",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "recordGuessObservation",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "reducedMotion",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "refreshChoices",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "refreshProfile",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "releaseInitialPresentation",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "rememberGridWidths",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "renderAttemptState",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "renderEquation",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "renderKeypad",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "replenishAttemptsAfterSuccessfulMove",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "resetCounting",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "roadScene",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "rollSteps",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "rollUnit",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "scheduleResize",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "setCaption",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "setIntroCaption",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "setPhase",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "setSpeakerSpeaking",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "showGuessCheer",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "showJourney",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "showPatternEntry",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "showSuperFlash",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "sleep",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "speakAttemptFeedback",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "speakCountWord",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "speakEnteredNumber",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "stale",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "startExerciseSong",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "startPlannedChoice",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "startPlannedOrdinary",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "startPreloadGate",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "startRequired",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "startSuperMystery",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "stepRouteShown",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "stopSongDance",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "store",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "submitGuess",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "syncAttemptValue",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "syncCounting",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "syncSpeakerButton",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "syncUrl",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "treasureSound",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "updatePredictionControl",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "updateSolveRoutes",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "updateSoundToggle",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "updateSuperUI",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "userScrolledRecently",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "vibrate",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
 },
 {
  "name": "whooshSound",
  "kind": "mirrored",
  "counts": {
   "addition": 1,
   "cancellation": 1
  }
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
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Cancellation additionally clears the 'group-boundary--opening' state from its opening/separation bands; addition has no opening boundary state.",
  "addHash": "28afec9994602b0f",
  "canHash": "c93ab3b06e5ec8f2"
 },
 {
  "name": "commitSolvedExercise",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Engine API shape: E.isSolved(st, solution) with dest/source sides (addition) vs E.isSolved(st) with left/right (cancellation); the committed answer/remaining fields follow the same split.",
  "addHash": "b2f1d9f7725e98b6",
  "canHash": "2a2e6d79d66100cb"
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
  "reason": "Name-count asymmetry (addition 1, cancellation 2): the song-moment resolver nested in tenInOneMoment / stillTenMoment is the mirrored pair, and cancellation additionally defines a same-named nested resolver inside preparePairing (the corridor pairing wait) with no addition counterpart.",
  "addHash": "5e08b1e846f62ac8",
  "canHash": "5c18f33ff0d0441f"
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
  "name": "initQuest",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Bootstrap wiring differs where the boards differ: the element set (total-badge vs next-chip), the PowerOfTen.create options (operation name; keepFinalAnnotations on cancellation), and the anchors computation (destination/source cars vs left/right cars plus corridor bridging cars). Hashes re-pinned 2026-12-24 for PR #91 (audio preload, commit 57a6c51): its sound-toggle hurry/mute exemption landed inside this function identically in both bodies; the declared difference itself is unchanged. Re-pinned again 2026-12-24 for the opening-song first-tap fix: the tap-to-end listener's sound-toggle exemption narrowed identically in both bodies to the song's pending state only (a sounding song now fades on a toggle tap too, via findOutWhySounding); the declared difference itself is unchanged.",
  "addHash": "04e2cd963ad76e7f",
  "canHash": "3a727638f188b055"
 },
 {
  "name": "layoutPools",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Same job, different board modules: addition plans via AdditionLayout and display slots and paints the need slots; cancellation plans via AdditionBoard active slots/geometry, lays out the corridor and paints the borrow cue.",
  "addHash": "196b7af9b603fb65",
  "canHash": "fd9b06aef459ff7c"
 },
 {
  "name": "liftObjects",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Core flight choreography differs: addition lifts the moving set inside its grid for a transfer; cancellation lifts nodes into corridor slots and returns a landed promise exposing start().",
  "addHash": "77d5daee1b2bd0ca",
  "canHash": "cb639c2152201527"
 },
 {
  "name": "movesRemain",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Engine state shape: addition reads st[solution.sourceSide]; cancellation reads st.right.",
  "addHash": "9e188f4468efb42b",
  "canHash": "ed24e09916fe2134"
 },
 {
  "name": "newProblem",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Problem setup renders the operation’s board: addition resets regroup label rows and renders side roles and the total; cancellation clears difference-stage artefacts, resets and lays out the corridor, and renders the next move. Annotation clearing follows the applyResize family. Hashes re-pinned 2026-12-24 for PR #91 (audio preload, commit 57a6c51): its untouched-restore opening-song call landed inside this function identically in both bodies; the declared difference itself is unchanged.",
  "addHash": "09217cfa37f6ed5f",
  "canHash": "dabfa1bd2caa0c7c"
 },
 {
  "name": "newRandomProblem",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "AUDIT ASYMMETRY 2 — classified, not fixed: cancellation takes (announce) and threads { announce } into newProblem, with callers passing false for no problem-start announcement; addition has no parameter and calls newProblem(a, b). The shapes differ even where the net behaviour matches; recorded, not decided.",
  "addHash": "3e8d25f394b67c41",
  "canHash": "f691c50f4d8aeff9"
 },
 {
  "name": "onChoice",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Move execution semantics differ by operation: addition transfers source->dest and detects compositions; cancellation cancels left/right and detects boundary moves. The surrounding contract (validate the amount, write the state, stop speech, unlock audio, phase + flight token) is shared. This function contains the guided buildChoices() branch whose one-sided loss was the Dec 5 divergence, so its bodies are hash-pinned: any change on either side must be re-declared here in the same change.",
  "addHash": "060f7472acb244af",
  "canHash": "526af0230b4b9382"
 },
 {
  "name": "onClipsReady",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Cancellation additionally calls renderNextMove() (cancellation-only) so the next-move cue repaints when the clips land; addition has no next-move renderer. (Audit asymmetry 4, renderNextMove half — classified, not fixed.)",
  "addHash": "aa6d75d3e3bc71ee",
  "canHash": "ef065b66cac73241"
 },
 {
  "name": "onCorrectGuess",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Prediction proportion/remaining read the engine state shape: st[solution.sourceSide] (addition) vs st.right (cancellation).",
  "addHash": "223102a476327618",
  "canHash": "15be99c05516e76c"
 },
 {
  "name": "powerOfTenCues",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Power of Ten cue anchoring follows the board geometry: addition marks destination/source slots via display rows; cancellation marks the left/right grids directly.",
  "addHash": "3d6a7643731689ea",
  "canHash": "a8ad162787121e07"
 },
 {
  "name": "renderSide",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Flash and id details differ: cancellation suppresses the changed-flash when the digit HTML is unchanged; the fallback object-id construction differs (layout plan vs synthesised from the value).",
  "addHash": "81d1f19b365787ea",
  "canHash": "9843c92cf98e1075"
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
  "reason": "Theme repaint path differs by board: addition re-renders side roles and both sides; cancellation repaints the objects in both grids and in the corridor in place, and settles its displayed annotation.",
  "addHash": "104226d327e06671",
  "canHash": "fc6996cc1748f83d"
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
  "reason": "Signal flight differs: addition flies a signal between explicit rects under a phase variant; cancellation flies from the picked objects’ centroid with glowFor(amount) and a guarded removal.",
  "addHash": "e890b5dfb58fe34c",
  "canHash": "d0224df6e3f2607e"
 },
 {
  "name": "showVictory",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Victory presentation anchors to the answer’s side: addition flies the answer from the destination side; cancellation from the left side, which also gains the difference-found class. The celebration op sign follows the operation (+ vs −).",
  "addHash": "56d1ff36a2f38faa",
  "canHash": "d220f35971f627e9"
 },
 {
  "name": "starBurst",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Cancellation sets aria-hidden on the burst host element; addition does not. Minor and recorded.",
  "addHash": "572b112ccf81b18d",
  "canHash": "35bb55c21fb4ad62"
 },
 {
  "name": "startBeatFlight",
  "kind": "declared-difference",
  "counts": {
   "addition": 1,
   "cancellation": 1
  },
  "reason": "Counting beat flights differ: addition flies units along the road via flyRoad with beat variants; cancellation lifts per-side pairs through liftObjects with denomination timing.",
  "addHash": "1148eec7b854f0fb",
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
  "addHash": "619335a25dd47af7",
  "canHash": "77cf484df8350a71"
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
  "name": "destRectOfIds",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: destination bounding rect of a set of object ids."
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
  "name": "rectOfIds",
  "kind": "addition-only",
  "counts": {
   "addition": 1,
   "cancellation": 0
  },
  "reason": "Addition display-board geometry: bounding rect of a set of object ids."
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
  "name": "historyGrid",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation board: the history grid element for completed rows."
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
  "name": "placeObject",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation board construction: places one object node."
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
  "reason": "Next-move cue renderer (referenced by the onClipsReady and revealSuperObjects declared differences; addition renders its total instead)."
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
  "name": "selectedObjects",
  "kind": "cancellation-only",
  "counts": {
   "addition": 0,
   "cancellation": 1
  },
  "reason": "Cancellation board picking: the currently selected objects."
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
