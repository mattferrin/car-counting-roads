'use strict';
/* Test-map registration data — the quest area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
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
      // Word Solve (2026-12-28): the third Solve page — a declared
      // subject variant of the shared Solve machinery, at the root
      // beside the twin quests it shares it with.
      'word-quest.html', 'word-quest.css', 'word-quest.js',
      'word-quest-celebration.js', 'word-quest-pattern.js', 'word-arrival.js', 'word-stage.js', 'reading-words.js',
      'reading-rotation.js', 'reading-session.js',
      'reading-decode.js', 'reading-trace-geometry.js', 'reading-naked.js', 'reading-alpha.js',
      'reading-glyph-centre.js',
      'reading-keyboard.js', 'reading-chant.js', 'reading-submit.js',
      'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'reading-word-clips.js',
      'reading-letter-clips.js',
      // Count Solve (2026-12-29): the fourth Solve page — the
      // counting subject variant of the same shared machinery,
      // at the root beside the pages it shares it with. (Its
      // counting-* modules also match the legacy counting area's
      // prefix; they are filed here, with their subject.)
      'count-quest.html', 'count-quest.css', 'count-quest.js',
      'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js',
      'count-entry-display.js',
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
      'counting-bank.js', 'counting-session.js',
      'counting-decode.js', 'counting-voices.js', 'counting-cars.js',
      'counting-alpha.js',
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
      'solve-pattern-host.js', 'count-quest-pattern.js',
      'shape-quest.html', 'shape-quest.css', 'shape-quest.js',
      'shape-quest-pattern.js', 'shape-stage.js',
      'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
      'shape-quest-harness.cjs',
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
      'song-list.test.cjs', 'song-window.test.cjs',
      'sound-spinner.test.cjs', 'opening-song-first-tap.test.cjs',
      'audio-load-retry.test.cjs', 'audio-load-settle.test.cjs',
      'find-out-why.test.cjs', 'look-again.test.cjs',
      'power-song.test.cjs', 'power-song-dominance.test.cjs', 'power-song-story.test.cjs',
      'grouping.test.cjs', 'grouping-transitions.test.cjs',
      'adaptive-patterns.test.cjs', 'pattern-victories.test.cjs',
      'pattern-play.test.cjs', 'pattern-stash.test.cjs',
      'pattern-rework.test.cjs', 'pattern-display.test.cjs',
      'pattern-undo-return.test.cjs', 'pattern-strip-face.test.cjs',
      'pattern-redo-reliability.test.cjs',
      'pattern-celebration.test.cjs', 'pattern-power.test.cjs',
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
      'word-quest.test.cjs', 'word-quest-page.test.cjs',
      'word-quest-chant.test.cjs', 'word-quest-framing.test.cjs',
      'word-quest-keyboard.test.cjs', 'word-quest-pattern.test.cjs',
      'reading-bank.test.cjs',
      'reading-decode.test.cjs', 'reading-decode-check.test.cjs', 'reading-trace.test.cjs',
      'count-quest.test.cjs', 'counting-bank.test.cjs',
      'theme-leak-guard.test.cjs',
      'count-quest-pattern.test.cjs', 'count-quest-speech.test.cjs',
      'count-staged-entry.test.cjs',
      'count-submit-exclusion.test.cjs',
      'delete-visibility.test.cjs',
      'count-calculator-box.test.cjs',
      'counting-praise.test.cjs',
      'count-arrival.test.cjs', 'arrival-controls.test.cjs', 'audio-arbitration.test.cjs',
      'arrival-phases.test.cjs', 'arrival-phases-math.test.cjs',
      'sound-state.test.cjs', 'sound-state-pages.test.cjs', 'sound-state-repro.test.cjs',
      'sound-state-recovery.test.cjs', 'sound-reliability-twins.test.cjs',
      'solve-stage.test.cjs', 'solve-stage-math.test.cjs',
      'solve-planner.test.cjs',
      'solve-handoff.test.cjs',
      'solve-plan.test.cjs', 'solve-acceptance.test.cjs',
      'shapes-bank.test.cjs', 'shape-quest.test.cjs', 'shape-quest-hearing.test.cjs',
      'shape-quest-chant-voices.test.cjs',
      'celebration-sequence.test.cjs', 'celebration-scroll.test.cjs',
      'counting-alpha.test.cjs',
    ],
    // integration suites (boot one or both quest pages): quest-prediction,
    // quest-completion, quest-super-mystery, unified-quest, solve-clarity,
    // stuck-next-recovery, keypad-answer-speaker, profiles-quest.
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'quest-celebration-preview.html', reason: 'pin-blocked: preview page enumerated with the root pages by the pinned verifier' },
{ file: 'shape-quest-harness.cjs', reason: 'quest silo suite harness at the root: the Shape Solve suites\u2019 shared page boot (HTML, script sources in load order, the JSDOM), required by the hearing and chant-voices suites, beside the suites it serves' },
{ file: 'quest-preview.js', reason: 'quest silo subject at the root: shared Quest module loaded by both Solve pages at the slice root path, beside every other quest-* module' },
{ file: 'quest-preview-early.js', reason: 'quest silo subject at the root: the preview fragment parser, split from quest-preview.js so both Solve pages can load it ahead of adult-nav.js, beside every other quest-* module' },
{ file: 'audio-load-retry.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Quest transport\'s wedged-load recovery)' },
{ file: 'arrival-phases.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Arrival Phases pins F1-F12 for the Solve subject pages: Count, Word, Shapes)' },
{ file: 'arrival-phases-math.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Arrival Phases pins for the arithmetic pages and the Power of Ten lesson)' },
{ file: 'audio-load-settle.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the counting transport\'s load-settle guarantee under Count and Shape Solve)' },
{ file: 'quest-preview.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject' },
{ file: 'quest-preview-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=pattern state links, split from quest-preview.test.cjs at the size cap)' },
{ file: 'quest-preview-planner.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=planner state links for the unified Solve planner, beside the kind=pattern split)' },
{ file: 'quest-preview-catalog.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview catalog and the generated dev-config index block, split from quest-preview.test.cjs at the size cap)' },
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
{ file: 'pattern-celebration.test.cjs', reason: 'quest silo suite (pattern celebration on landing — the practice/transfer completion pin, PR #138): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-power.test.cjs', reason: 'quest silo suite (Power of Ten in the pattern process — selection before the lesson + celebration on a Power landing): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-inverse-visit.test.cjs', reason: 'quest silo suite (pattern process uniformity — the visit follows the inverse-scheduling win, the pair interior stays visit-free): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-seasonal-reliability.test.cjs', reason: 'quest silo suite (seasonal pattern icons never render blank — cold-load fallback, late-pack re-render, season turn, the Lunar row, and the no-pick Next pin): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'quest-range.test.cjs', reason: 'quest silo suite (the range contract, exhaustively — every range x both operations: the legal enumeration, draws, Power specs and the inverse pool): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'word-quest.html', reason: 'pin-blocked: page URL — the Word Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
{ file: 'word-quest.css', reason: 'quest silo subject at the root: the Word Solve page sheet, loaded by word-quest.html at the slice root path, beside every other quest sheet' },
{ file: 'word-quest.js', reason: 'quest silo subject at the root: the Word Solve page controller, loaded by word-quest.html at the slice root path, beside every other quest module' },
{ file: 'word-quest-celebration.js', reason: 'quest silo subject at the root: the Word Solve page\u2019s binding to the shared QuestCelebration system, loaded by word-quest.html at the slice root path' },
{ file: 'word-quest-pattern.js', reason: 'quest silo subject at the root: the Word Solve page\u2019s binding to the shared Solve session\u2019s Pattern strand (the PowerTen host, the win settlement, the pattern entry), loaded by word-quest.html at the slice root path' },
{ file: 'reading-words.js', reason: 'quest silo subject at the root: the Word Solve word bank and keyboard data, loaded by word-quest.html at the slice root path' },
{ file: 'reading-rotation.js', reason: 'quest silo subject at the root: the Word Solve rotation engine, loaded by word-quest.html at the slice root path' },
{ file: 'reading-session.js', reason: 'quest silo subject at the root: the Word Solve session setup and state-link parser, loaded by word-quest.html at the slice root path' },
{ file: 'reading-decode.js', reason: 'quest silo subject at the root: the Word Solve decoding encounters, loaded by word-quest.html at the slice root path' },
{ file: 'reading-trace-geometry.js', reason: 'quest silo subject at the root: the Word Solve decoding trace’s pure geometry (glyph edge anchors, bowed hop paths, points along them), split from reading-decode.js at the size cap in the reading-glyph-centre.js shape, loaded by word-quest.html at the slice root path' },
{ file: 'reading-naked.js', reason: 'quest silo subject at the root: the Word Solve naked-word capstone, loaded by word-quest.html at the slice root path' },
{ file: 'reading-alpha.js', reason: 'quest silo subject at the root: the Word Solve post-answer alphabet line, loaded by word-quest.html at the slice root path' },
{ file: 'reading-glyph-centre.js', reason: 'quest silo subject at the root: the Word Solve glyph centring (boxed letters centred on their measured ink, one treatment for the .q boxes and the decoding lit highlight), loaded by word-quest.html at the slice root path' },
{ file: 'reading-keyboard.js', reason: 'quest silo subject at the root: the Word Solve keyboard surface and case machine (the board renders as a pure reflection of encounter state), loaded by word-quest.html at the slice root path' },
{ file: 'reading-chant.js', reason: 'quest silo subject at the root: the Word Solve chant — its dispatch, session framing gate, first-tap rescue and Hear again replay (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'word-arrival.js', reason: 'quest silo subject at the root: the Word Solve session arrival binding — the cover, the opening-song claim for the first encounter, and the deal (split from word-quest.js at the size cap; the arrival factory itself is reading-chant.js\u2019s, Count\u2019s one-button lifecycle on the shared framing gate), loaded by word-quest.html at the slice root path' },
{ file: 'reading-submit.js', reason: 'quest silo subject at the root: the Word Solve separate submit — the hear/preview half of both operations and the check button that answers (taps only hear; the submit is the answer, 2026-12-30), loaded by word-quest.html at the slice root path' },
{ file: 'reading-voices.js', reason: 'quest silo subject at the root: the Word Solve chant voices (the word bank\u2019s canonical clips, alternating girl/guy), loaded by word-quest.html at the slice root path' },
{ file: 'reading-voice-warm.js', reason: 'quest silo subject at the root: the Word Solve chant channel\u2019s warming half (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-letter-channel.js', reason: 'quest silo subject at the root: the Word Solve chant channel\u2019s letter-clip half (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-plans.js', reason: 'quest silo subject at the root: the Word Solve chant channel\u2019s plan builders (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-word-clips.js', reason: 'quest silo subject at the root: the Word Solve chant clip manifest (generated by scripts/generate-word-clips.py — which of the 3-sound bank\u2019s canonical clips passed the Whisper gate), loaded by word-quest.html at the slice root path' },
{ file: 'reading-letter-clips.js', reason: 'quest silo subject at the root: the Word Solve letter clip manifest (generated by scripts/generate-letter-clips.py \u2014 which letter sounds and letter names passed the Whisper gate), loaded by word-quest.html at the slice root path' },
{ file: 'word-quest.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve page)' },
{ file: 'word-quest-page.test.cjs', reason: 'quest silo suite (the Word Solve page itself: arrival and state-link semantics, settings-shaped sessions, free case keys, the Back anchor, the state-link catalog — split from word-quest.test.cjs at the size cap): root with every other quest suite, co-located with its subject' },
{ file: 'word-quest-chant.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve chant, its voices and its alpha line)' },
{ file: 'word-quest-framing.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve session framing — opening song, first-encounter announcement — and the Hear again audio interrupt)' },
{ file: 'word-quest-keyboard.test.cjs', reason: 'quest silo suite (the Word Solve keyboard state: Hear again state fidelity, the completion board treatment and the Shift/Caps case machine — split from word-quest.test.cjs at the size cap): root with every other quest suite, co-located with its subject' },
{ file: 'word-quest-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Pattern woven into Word Solve sessions: the shared strand, counter and celebration)' },
{ file: 'celebration-container.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the shared celebration container in quest-celebration.css — no page sheet may grow its own)' },
{ file: 'reading-bank.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve bank)' },
{ file: 'reading-decode.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Word Solve decoding)' },
{ file: 'reading-decode-check.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the decoding selected-picture check, split from reading-decode.test.cjs at the size cap)' },
{ file: 'reading-trace.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the decoding arrow trace)' },
{ file: 'count-quest.html', reason: 'pin-blocked: page URL — the Count Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
{ file: 'count-quest.css', reason: 'quest silo subject at the root: the Count Solve page sheet, loaded by count-quest.html at the slice root path, beside every other quest sheet' },
{ file: 'count-quest.js', reason: 'quest silo subject at the root: the Count Solve page controller, loaded by count-quest.html at the slice root path, beside every other quest module' },
{ file: 'solve-sound.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared sound toggle (the app\u2019s sound-button contract + the mute duties), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-sound-judge.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared per-exercise sound detector (the essential-set judgement behind solve-sound.js\u2019s state: the dealt exercise\u2019s song + chant/question + feedback clips, judged at every deal on a bound, a suspended song start counted as failed), loaded by word-quest.html, count-quest.html and shape-quest.html at the slice root path' },
{ file: 'count-seed.js', reason: 'quest silo subject at the root: Count Solve\u2019s completion seed (the ribbon state links\u2019 boot: no arrival, the seeded encounter completed through the correct door), loaded by count-quest.html at the slice root path' },
{ file: 'count-next.js', reason: 'quest silo subject at the root: Count Solve\u2019s party present and Next door (the win\u2019s settle-and-present glue and the road onward: pattern visit, unified handoff, next turn), loaded by count-quest.html at the slice root path' },
{ file: 'shape-quest.html', reason: 'pin-blocked: page URL — the Shape Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
{ file: 'shape-quest.css', reason: 'quest silo subject at the root: the Shape Solve page sheet, loaded by shape-quest.html at the slice root path, beside every other quest sheet' },
{ file: 'shape-quest.js', reason: 'quest silo subject at the root: the Shape Solve page controller, loaded by shape-quest.html at the slice root path, beside every other quest module' },
{ file: 'shape-quest-pattern.js', reason: 'quest silo subject at the root: Shape Solve’s thin naming wrapper over solve-pattern-host.js, loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-bank.js', reason: 'quest silo subject at the root: the Shapes bank (the nine Stage 1 shapes as data: silhouettes, countable attributes, rivals, the chant as data), loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-session.js', reason: 'quest silo subject at the root: the Shapes session setup and state-link parser, loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-voices.js', reason: 'quest silo subject at the root: the Shapes chant voices (canonical shape-name clips or silence, the counted middle on the canonical number sprites), loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-bank.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Shapes bank)' },
{ file: 'shape-quest.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Shape Solve page)' },
{ file: 'shape-quest-hearing.test.cjs', reason: 'quest silo suite (the Shape Solve page\u2019s hearing-never-ends pins: speech counted at the Shapes voice door, the spent choice\u2019s repeatable hearing, and the canonical shape-name clip inventory \u2014 split from shape-quest.test.cjs at the size cap): root with every other quest suite, co-located with its subject' },
{ file: 'shape-quest-chant-voices.test.cjs', reason: 'quest silo suite (the Shape Solve chant\u2019s two-voice pins, Matt 2026-12-31: phrases and pacing counted at the shared counting transport \u2014 the no-count shapes\u2019 successive wholes get the pause and the other voice, the counting shapes\u2019 chant is untouched, and the chain settles with sound on and off): root with every other quest suite, co-located with its subject' },
{ file: 'solve-party.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared celebration binding + exit stop-duties (pagehide/visibilitychange), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-pattern-host.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared Pattern host binding (the PowerTen host over the shared session + the shared pattern entry), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'count-quest-pattern.js', reason: 'quest silo subject at the root: Count Solve\u2019s thin naming wrapper over solve-pattern-host.js, loaded by count-quest.html at the slice root path' },
{ file: 'count-quest-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Pattern woven into Count Solve sessions: the shared strand, counter and celebration, state-by-state against Numbers)' },
{ file: 'count-quest.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve page, its unified-plan arrival/handoff, and the one-Solve game list)' },
{ file: 'theme-leak-guard.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the theme-leak guard: the parent configuration\u2019s world reaches first paint, Count Solve\u2019s objects and labels, the shared Back artwork and the game-list card)' },
{ file: 'count-quest-speech.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve speech door: one utterance at a time, the tap-result lock and the transition stop)' },
{ file: 'count-staged-entry.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Count Solve staged big-number entry, serving legality against the configured span, and the one keypad language shared with the arithmetic keypad)' },
{ file: 'keypad-digit-speech.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the arithmetic keypad\u2019s digit speech: every digit tap speaks its own name through the canonical door, repeats and capped taps included, Delete silent, Enter unchanged)' },
{ file: 'count-calculator-box.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve calculator box: the boxed pad, the entry strip repeating the equation\u2019s slots from the same state, the strip\u2019s Hear again seat on the one replay, the keys\u2019 unshrunk scale, exploratory taps staying free)' },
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
{ file: 'count-submit-exclusion.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count entry package: clear-on-wrong-submit and auto-replace as separate pins, wrong-value exclusion in both deal shapes and decoding, hearing never ends on the pad keys and the spent decoding chip, the ledger exclusion-only with the hear-once book retired, Delete and first-submit scoring unchanged)' },
{ file: 'delete-visibility.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Delete-visibility, Matt 2026-12-31: the Delete key as Enter\u2019s mirror on the only two pads that carry one \u2014 the arithmetic dialog via quest-keypad.js renderKeypad and the Count pad via count-pad.js, the mermaid counting exercise being the same pad \u2014 present only while an entry stands to delete, absent while empty, standing small and disabled with the pad on a settled board, the spent-value deletability pin, and the audit scan pinning that no other surface carries a Delete key)' },
{ file: 'word-stage.js', reason: 'quest silo subject at the root: Word Solve\u2019s Solve Stage wiring + unified handoff (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'shape-stage.js', reason: 'quest silo subject at the root: Shape Solve\u2019s Solve Stage wiring + unified handoff (split from shape-quest.js at the size cap), loaded by shape-quest.html at the slice root path' },
{ file: 'count-arrival.js', reason: 'quest silo subject at the root: Count Solve\u2019s session arrival (the opening song, then the question, then the input \u2014 Start once, then Hear again on the one question button), loaded by count-quest.html at the slice root path' },
{ file: 'count-arrival.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve arrival drives: song\u2192question ordering on the sources, the Start handoff, the speaking cue, the input reveal, the replay lock, the state-link holds)' },
{ file: 'number-pad.css', reason: 'quest silo subject at the root: the ONE keypad language\u2019s geometry (calculator order, the 1.5x corner zero, backspace/check seats), single-source for Count Solve\u2019s digit pad and both arithmetic quests\u2019 answer keypad, loaded by all three pages at the slice root path' },
{ file: 'count-entry-display.js', reason: 'quest silo subject at the root: Count Solve\u2019s entry display (the equation\u2019s slots and the calculator box\u2019s entry-strip repeat, rendered from the one encounter state), loaded by count-quest.html at the slice root path' },
{ file: 'count-pad.js', reason: 'quest silo subject at the root: the Count Solve encoding digit pad (both entry modes: direct commit and staged composition) as a factory over the page controller\u2019s live state, loaded by count-quest.html at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
