'use strict';
/* Test-map registration data — the quest area: the shared Solve
 * core that remains after the Step-3 split.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * STEP 3 (2026-12-31): the pre-split quest area (122 suites) held
 * the three Solve subject pages and the shared machinery in one
 * scope, so any subject change paid for all of it. The subjects
 * are now their own consumer areas — word, count, shapes (see
 * areas/word.cjs, areas/count.cjs, areas/shapes.cjs) — and this
 * area keeps only what is genuinely shared: the quest-* prefix
 * family (the twin-shared factories), the solve-* machinery the
 * subject pages hold in common, the Pattern strand (a strand
 * woven through every Solve page, with no page of its own — its
 * files are core files carried by the pattern contract), the
 * road/grouping/prediction machinery, and the suites that test
 * that shared machinery or span more than one subject. A file
 * another subject's page loads is cross-claimed in that subject's
 * area as well (see the subject area files), so a shared file's
 * change still runs the suites of every subject that loads it.
 */

const AREA = {
    // The twin Solve quests and everything they share. quest-* is a
    // prefix family, minus the harness exception below.
    prefixes: ['quest-'],
    files: [
      // depth.css: the one shared depth-motion sheet, linked by
      // both quest pages (and Explore/gate/install/Word Solve);
      // its behaviour is pinned by the quest celebration suites.
      'depth.css',
      'solve-clarity.css', 'quantity-annotations.css',
      'quantity-annotations.js', 'keypad-modal.css', 'win-sequence.js',
      // number-pad.css: the ONE keypad language's geometry,
      // single-source — linked by both quest pages (their
      // answer keypad) and by Count Solve (its digit pad).
      'number-pad.css',
      'prediction-engine.js', 'grouping.js', 'celebration-fallback.js',
      'road-controls.js', 'road-motion.js', 'road-transit.js',
      'road-scene.css', 'pattern-victories.js', 'pattern-units.js',
      'pattern-state.js', 'pattern-play.js',
      // The treasures engine is embedded in both quest pages (via
      // little-treasures-quest.js); quest suites exercise it there.
      'little-treasures.js',
      // The Solve pages' shared framing gate (the one
      // song→question arbitration), loaded by both subject
      // pages ahead of their chant/arrival modules.
      'solve-framing.js',
      // The Solve subject pages' ONE paint door (the Solve
      // Stage), loaded by all three subject pages ahead of
      // their controllers.
      'solve-stage.js',
      // The unified Solve session's ONE scheduling policy (the
      // Solve Planner: the share/deadline table and the deal),
      // loaded by the game list and every Solve page ahead of
      // solve-session.js.
      'solve-planner.js',
      // The planner's one share/deadline table and guided
      // eligibility (the dealer's WHAT; solve-planner.js is
      // the HOW), loaded ahead of solve-planner.js everywhere.
      'solve-planner-table.js',
      // The Solve session's planner half (solve-session.js's
      // delegation target: standing deals, served-settling and
      // the premise doors), loaded right after solve-session.js
      // by the game list and every Solve page.
      'solve-plan.js',
      // The math twins' Solve Stage wiring (PR 2), loaded by
      // both quest pages ahead of their controllers.
      'quest-stage.js',
      // The universal submit rule's ONE ledger (wrong-submit
      // exclusion only — the hear-once book is retired),
      // consumed by Count Solve's pad and decoding,
      // Word Solve's decoding and Shape Solve.
      'solve-submit-ledger.js',
      // The ONE shared tap-speech dedupe guard (Matt,
      // 2026-12-31): a key re-tapped while its own sound is
      // still sounding does not restart it. Loaded by both
      // quest pages and both subject pages ahead of
      // quest-audio.js; each speech door creates its own
      // instance of the one guard.
      'tap-speech-dedupe.js',
      // The Solve subject pages' shared sound toggle and
      // celebration/exit-duties module (Word Solve + Count
      // Solve controllers both create them).
      'solve-sound.js', 'solve-party.js',
      // The Solve subject pages' shared per-exercise sound
      // detector (the essential-set judgement behind the
      // toggle's state), loaded beside the toggle.
      'solve-sound-judge.js',
      // The Solve subject pages' shared Pattern host binding
      // (solve-pattern-host.js), named per page by
      // word-quest-pattern.js / count-quest-pattern.js.
      'solve-pattern-host.js',
      // The icon sheet: count-quest.html links it (its banner
      // Next is an lt-icon), as the quest pages already did.
      'little-treasures.css',
    ],
    suites: [
      'quest-geometry.test.cjs', 'quest-grouping.test.cjs',
      'quest-prediction.test.cjs', 'quest-progression.test.cjs',
      'quest-completion.test.cjs', 'quest-review.test.cjs',
      'quest-preview.test.cjs', 'quest-preview-pattern.test.cjs',
      'quest-preview-planner.test.cjs', 'quest-preview-catalog.test.cjs',
      'quest-preview-solved.test.cjs',
      'parent-config.test.cjs', 'level-picker.test.cjs',
      'release-check.test.cjs',
      'quest-celebration.test.cjs', 'quest-super-mystery.test.cjs',
      'quest-audio-recovery.test.cjs', 'quest-clip-preload.test.cjs',
      'quest-audio-policy.test.cjs', 'unified-quest.test.cjs',
      'solve-clarity.test.cjs', 'stuck-next-recovery.test.cjs',
      'ten-in-one.test.cjs', 'still-ten.test.cjs',
      'here-to-stay.test.cjs', 'place-value-highlight.test.cjs',
      'boundary-landings.test.cjs', 'liveness-invariant.test.cjs',
      'phase-visibility.test.cjs', 'gate-clear.test.cjs',
      'durable-restore.test.cjs', 'idle-restore.test.cjs',
      'floor-discard.test.cjs', 'floor-absence.test.cjs',
      'celebration-next-at-start.test.cjs',
      'celebration-reliability.test.cjs',
      'celebration-container.test.cjs',
      'keypad-answer-speaker.test.cjs', 'keypad-digit-speech.test.cjs', 'keypad-modal.test.cjs',
      'tap-speech-dedupe.test.cjs',
      'song-list.test.cjs', 'song-window.test.cjs',
      'sound-spinner.test.cjs', 'opening-song-first-tap.test.cjs',
      'audio-load-retry.test.cjs',
      'find-out-why.test.cjs', 'look-again.test.cjs',
      'power-song.test.cjs', 'power-song-dominance.test.cjs', 'power-song-story.test.cjs',
      'grouping.test.cjs', 'grouping-transitions.test.cjs',
      'adaptive-patterns.test.cjs', 'pattern-victories.test.cjs',
      'pattern-play.test.cjs', 'pattern-stash.test.cjs',
      'pattern-rework.test.cjs', 'pattern-display.test.cjs',
      'pattern-undo-return.test.cjs', 'pattern-strip-face.test.cjs',
      'pattern-redo-reliability.test.cjs', 'pattern-submit-hide.test.cjs',
      'pattern-celebration.test.cjs', 'pattern-power.test.cjs',
      'pattern-power-strip.test.cjs',
      'pattern-inverse-visit.test.cjs',
      'pattern-single-celebration.test.cjs',
      'pattern-seasonal-reliability.test.cjs',
      'profiles-quest.test.cjs', 'approach-pause-fuse.test.cjs',
      'selector-geometry.test.cjs', 'number-trail.test.cjs',
      'road-scene.test.cjs', 'prediction-engine.test.cjs',
      'quantity-annotations.test.cjs', 'road-controls.test.cjs',
      'road-motion.test.cjs', 'road-transit-bounded-finish.test.cjs',
      'startup-resilience.test.cjs',
      // The whole-tree registry locks whose registered surface is the
      // quest machinery: shared-module bodies are hash-pinned in
      // twin-parity-registry, quest sheets in stylesheet-parity, and
      // storage keys in storage-registry. A quest change can break
      // any of them, so they are quest-scoped as well as tooling.
      'twin-parity.test.cjs', 'stylesheet-parity.test.cjs',
      'storage-registry.test.cjs', 'environment.test.cjs',
      // Cross-subject suites stay here, with the shared machinery
      // they pin: the theme-leak guard (every page's first paint),
      // the Delete-visibility audit (every Solve surface), the
      // choice-width fit arithmetic (Count's and Word's decoding
      // rows against the one page column), the
      // solve-framing family's arrival/sound-state suites (the
      // shared framing gate and sound state machine, driven
      // through whichever subject page specimens they boot), the
      // shared celebration sequence (SolveParty's door on all
      // three subject pages), and the unified Solve Stage /
      // Planner / handoff suites (every Solve page's machinery).
      'theme-leak-guard.test.cjs',
      'delete-visibility.test.cjs',
      'choice-width.test.cjs',
      'arrival-controls.test.cjs', 'audio-arbitration.test.cjs',
      'arrival-phases.test.cjs', 'arrival-phases-math.test.cjs',
      'sing-control.test.cjs', 'sing-control-math.test.cjs',
      'sound-state.test.cjs', 'sound-state-pages.test.cjs', 'sound-state-repro.test.cjs',
      'sound-state-recovery.test.cjs', 'sound-reliability-twins.test.cjs',
      'solve-stage.test.cjs', 'solve-stage-math.test.cjs',
      'solve-planner.test.cjs',
      'solve-handoff.test.cjs',
      'solve-plan.test.cjs', 'solve-acceptance.test.cjs',
      'celebration-sequence.test.cjs', 'celebration-scroll.test.cjs',
    ],
    // integration suites (boot one or both quest pages): quest-prediction,
    // quest-completion, quest-super-mystery, unified-quest, solve-clarity,
    // stuck-next-recovery, keypad-answer-speaker, profiles-quest.
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'quest-celebration-preview.html', reason: 'pin-blocked: preview page enumerated with the root pages by the pinned verifier' },
{ file: 'quest-preview.js', reason: 'quest silo subject at the root: shared Quest module loaded by both Solve pages at the slice root path, beside every other quest-* module' },
{ file: 'quest-preview-early.js', reason: 'quest silo subject at the root: the preview fragment parser, split from quest-preview.js so both Solve pages can load it ahead of adult-nav.js, beside every other quest-* module' },
{ file: 'quest-preview-solved.js', reason: 'quest silo subject at the root: the preview kind=solved seeding (a committed win built through the progression committer), split from quest-preview.js at the size cap, beside every other quest-* module' },
{ file: 'audio-load-retry.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Quest transport\'s wedged-load recovery)' },
{ file: 'arrival-phases.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Arrival Phases pins F1-F12 for the Solve subject pages: Count, Word, Shapes)' },
{ file: 'arrival-phases-math.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Arrival Phases pins for the arithmetic pages and the Power of Ten lesson)' },
{ file: 'sing-control.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Sing control pins for the Solve subject pages: Count, Word, Shapes)' },
{ file: 'sing-control-math.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Sing control pins for the arithmetic pages, the Power of Ten lesson and the inverse pair)' },
{ file: 'quest-preview.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject' },
{ file: 'quest-preview-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=pattern state links, split from quest-preview.test.cjs at the size cap)' },
{ file: 'quest-preview-planner.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=planner state links for the unified Solve planner, beside the kind=pattern split)' },
{ file: 'quest-preview-catalog.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview catalog and the generated dev-config index block, split from quest-preview.test.cjs at the size cap)' },
{ file: 'quest-preview-solved.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=solved state links, split from quest-preview.test.cjs at the size cap, beside the kind=pattern split)' },
{ file: 'floor-discard.test.cjs', reason: 'quest silo suite (floor discard/restore: the Power lesson simulated-discard cases, both operations): root until the dedicated quest silo move, with every other quest suite' },
// (c) Quest-silo subjects split out of pattern-play.js by the
  // size-cap shrink inside PR #132 (2026-12-25): the quest silo
  // folder does not exist yet (quest moves last, in its own
  // dedicated restructure PR), and both quest pages load these
  // by bare name alongside pattern-play.js, so they sit at the
  // root with it until that move.
  { file: 'pattern-units.js', reason: 'quest silo subject (pattern data + unit mathematics split from pattern-play.js, PR #132): root until the dedicated quest silo move; both quest pages load it by bare name' },
{ file: 'pattern-state.js', reason: 'quest silo subject (pattern state + serialization split from pattern-play.js, PR #132): root until the dedicated quest silo move; both quest pages load it by bare name' },
{ file: 'pattern-stash.test.cjs', reason: 'quest silo suite (display reads + stash model split from pattern-play.test.cjs by the PR #132 size-cap shrink): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-display.test.cjs', reason: 'quest silo suite (final-wireframe display scenarios split from pattern-rework.test.cjs by the PR #132 size-cap shrink): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-undo-return.test.cjs', reason: 'quest silo suite (the strip Undo return visit, 2026-12-27 — the fat-finger trip back to the pattern step and the same-exercise resume): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-strip-face.test.cjs', reason: 'quest silo suite (the strip return button\u2019s hit-testing and face metrics through the real CSS cascade, split from pattern-undo-return.test.cjs at the size cap): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-redo-reliability.test.cjs', reason: 'quest silo suite (the cancelled-stash paths into the strip return\u2019s Redo face, split from pattern-undo-return.test.cjs at the size cap): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-submit-hide.test.cjs', reason: 'quest silo suite (the strip return hides at the submit, 2026-12-31 — the Super submit-beat drive, the shared commit doors at unit level, and the subject pages\u2019 SolveParty onCommit wiring): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-celebration.test.cjs', reason: 'quest silo suite (pattern celebration on landing — the practice/transfer completion pin, PR #138): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-power.test.cjs', reason: 'quest silo suite (Power of Ten in the pattern process — selection before the lesson + celebration on a Power landing): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-power-strip.test.cjs', reason: 'quest silo suite (the Power lesson strip\u2019s empty slot — the buttonless blank circle while the Power challenge closes the return, 2026-12-31): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-inverse-visit.test.cjs', reason: 'quest silo suite (pattern process uniformity — the visit follows the inverse-scheduling win, the pair interior stays visit-free): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-seasonal-reliability.test.cjs', reason: 'quest silo suite (seasonal pattern icons never render blank — cold-load fallback, late-pack re-render, season turn, the Lunar row, and the no-pick Next pin): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'quest-range.test.cjs', reason: 'quest silo suite (the range contract, exhaustively — every range x both operations: the legal enumeration, draws, Power specs and the inverse pool): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'celebration-container.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the shared celebration container in quest-celebration.css — no page sheet may grow its own)' },
{ file: 'solve-sound.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared sound toggle (the app\u2019s sound-button contract + the mute duties), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-sound-judge.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared per-exercise sound detector (the essential-set judgement behind solve-sound.js\u2019s state: the dealt exercise\u2019s song + chant/question + feedback clips, judged at every deal on a bound, a suspended song start counted as failed), loaded by word-quest.html, count-quest.html and shape-quest.html at the slice root path' },
{ file: 'solve-party.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared celebration binding + exit stop-duties (pagehide/visibilitychange), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-pattern-host.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared Pattern host binding (the PowerTen host over the shared session + the shared pattern entry), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'theme-leak-guard.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the theme-leak guard: the parent configuration\u2019s world reaches first paint, Count Solve\u2019s objects and labels, the shared Back artwork and the game-list card)' },
{ file: 'keypad-digit-speech.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the arithmetic keypad\u2019s digit speech: every digit tap speaks its own name through the canonical door, repeats and capped taps included, Delete silent, Enter unchanged)' },
{ file: 'choice-width.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the choice rows at phone width, cross-subject: Count decoding\u2019s tenframe cards and Word decoding\u2019s picture chips fit the page column by construction — the fit arithmetic over the sheets\u2019 declared measures, the tenframe scaling as one unit, and the Count chip\u2019s choice-key boundary)' },
{ file: 'tap-speech-dedupe.js', reason: 'quest silo subject at the root: the ONE shared tap-speech dedupe guard (Matt, 2026-12-31: a key re-tapped while its own sound still sounds does not restart it — the burst makes one sound, every tap still registers, different keys still cut in, nothing is queued), loaded by addition-quest.html, cancellation-quest.html, count-quest.html and word-quest.html ahead of quest-audio.js at the slice root path; each speech door (QuestAudio, CountingVoices, the ReadingVoices letter channel) creates its own instance' },
{ file: 'tap-speech-dedupe.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (tap speech dedupe at the three speech doors: the guard\u2019s claim/release pins, the arithmetic keypad burst on both twins, the Count door and Count pad, and the Word keyboard — one sound per burst, input registering on every tap)' },
{ file: 'solve-framing.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared framing gate (song\u2192question arbitration: arm, settle, bound, release), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-stage.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE paint door (the Solve Stage: the session layer resolves a fully-composed spec, the Stage commits it whole in one task, resume re-presents without re-dealing, and its first commit is the only gate release), loaded by count-quest.html, word-quest.html and shape-quest.html at the slice root path' },
{ file: 'solve-planner.js', reason: 'quest silo subject at the root: the unified Solve session\u2019s ONE scheduling policy (the share/deadline table and the deal: eligibility, hard guards, deadline pressure, chains, interest, deficit ledger), loaded by games.html and every Solve page ahead of solve-session.js at the slice root path' },
{ file: 'solve-plan.js', reason: 'quest silo subject at the root: the Solve session\u2019s planner half (solve-session.js\u2019s delegation target: standing deals, served-settling via the planner\u2019s correctServed, and the shown/interest premise doors), loaded right after solve-session.js by games.html and every Solve page at the slice root path' },
{ file: 'solve-planner-table.js', reason: 'quest silo subject at the root: the unified Solve planner\u2019s ONE share/deadline table and guided-eligibility derivation (the dealer\u2019s WHAT, split from solve-planner.js at the size cap), loaded ahead of solve-planner.js by games.html and every Solve page at the slice root path' },
{ file: 'solve-planner.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Solve Planner proof: the table pinned against the proposal, guided eligibility against QuestRange\u2019s enumeration, and the 10,000-session-per-configuration simulation with per-session hard assertions)' },
{ file: 'solve-plan.test.cjs', reason: 'quest silo suite: root with every other quest suite (the Solve Plan seam proof: entry deal, boundary guarantees and the shown/interest premises at the session door \u2014 split from unified-solve.test.cjs at the size cap)' },
{ file: 'solve-acceptance.test.cjs', reason: 'quest silo suite: root with every other quest suite (the unified Solve planner acceptance tick-list: one long all-subject session drive at the session seam plus the math directive seam pins)' },
{ file: 'quest-stage.js', reason: 'quest silo subject at the root: the math twins\u2019 Solve Stage wiring (PR 2: every boot/Next deal is a named spec source, showJourney\u2019s entry board is a kind:review spec, and quest-boot\u2019s gate release is the Stage\u2019s releaseGate dep), loaded by addition-quest.html and cancellation-quest.html at the slice root path' },
{ file: 'solve-submit-ledger.js', reason: 'quest silo subject at the root: the universal submit rule\u2019s ONE shared ledger (per-exercise wrong-submit exclusion only — the hear-once book is retired, hearing never ends), loaded by count-quest.html and word-quest.html at the slice root path and consumed by Count Solve\u2019s pad and decoding and Word Solve\u2019s decoding' },
{ file: 'delete-visibility.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Delete-visibility, Matt 2026-12-31: the Delete key as Enter\u2019s mirror on the only two pads that carry one \u2014 the arithmetic dialog via quest-keypad.js renderKeypad and the Count pad via count-pad.js, the mermaid counting exercise being the same pad \u2014 present only while an entry stands to delete, absent while empty, standing small and disabled with the pad on a settled board, the spent-value deletability pin, and the audit scan pinning that no other surface carries a Delete key)' },
{ file: 'number-pad.css', reason: 'quest silo subject at the root: the ONE keypad language\u2019s geometry (calculator order, the 1.5x corner zero, backspace/check seats), single-source for Count Solve\u2019s digit pad and both arithmetic quests\u2019 answer keypad, loaded by all three pages at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
