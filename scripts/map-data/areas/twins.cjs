'use strict';
/* Test-map registration data — the twins area: the twin-shared
 * factory layer of the two quest controllers.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * STEP 4 (2027-01-01): split out of the quest remnant (the
 * shared Solve core left by Step 3). The single-source
 * factories both quest controllers host (the twin-controller
 * unification slices: dom, boot, resize, status, counting,
 * emphasis, keypad, planners, solve routes, super, chest,
 * sounds, song-dance and the win sequence), the shared quest
 * sheet, the range module, the prediction factory, the one
 * keypad language's sheets and its speech-dedupe guard — with
 * the suites that pin the twin pages' shared layer end to end:
 * the completion and review drives, the twin and stylesheet
 * parity locks, the keypad suites and the cross-surface audits
 * whose subjects are the twin pages. This area is also the
 * twin pages' boot area (their loads are this layer). The
 * treasures engine and sheet sit here: both quest pages embed
 * them and the quest suites exercise them there; the seasonal
 * area cross-claims both, and Count/Shapes cross-claim the
 * sheet, exactly as before. quest-range.js keeps its power
 * cross-claim, as before.
 */

const AREA = {
    prefixes: [],
    files: [
      'quest-dom.js', 'quest-boot.js', 'quest-resize.js',
      'quest-status.js', 'quest-counting.js',
      'quest-emphasis.js', 'quest-keypad.js',
      'quest-planners.js', 'quest-solve-routes.js',
      'quest-super.js', 'quest-chest.js', 'quest-sounds.js',
      'quest-song-dance.js', 'win-sequence.js',
      'quest-shared.css', 'quest-range.js',
      'quest-prediction.js',
      'number-pad.css', 'keypad-modal.css',
      'tap-speech-dedupe.js',
      'narration-hold.js',
      'answer-band.js', 'answer-band.css',
      'little-treasures.js', 'little-treasures.css',
    ],
    suites: [
      'quest-completion.test.cjs', 'quest-review.test.cjs',
      'twin-parity.test.cjs', 'stylesheet-parity.test.cjs',
      'environment.test.cjs', 'release-check.test.cjs',
      'startup-resilience.test.cjs', 'waiting-room.test.cjs',
      'keypad-answer-speaker.test.cjs',
      'keypad-digit-speech.test.cjs', 'keypad-modal.test.cjs',
      'tap-speech-dedupe.test.cjs',
      'narration-hold.test.cjs',
      'delete-visibility.test.cjs', 'choice-width.test.cjs',
      'solve-move-undo.test.cjs',
      'theme-leak-guard.test.cjs',
      'place-value-highlight.test.cjs',
      'quest-super-mystery.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'quest-range.test.cjs', reason: 'quest silo suite (the range contract, exhaustively — every range x both operations: the legal enumeration, draws, Power specs and the inverse pool): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'solve-move-undo.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Solve move Undo, Matt 2027-01-02: the action line\'s Undo button absent before the first move, one played move reversed per tap back to the first state in both operations, the persisted board record trimming with each step, and the reversal offered on a resumed board)' },
{ file: 'waiting-room.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the counting waiting room inside the shared startup guard — the complements-to-ten trade on the slow surface of all six guarded pages: the numerals==sizes invariant sampled across the trade, stepwise-by-one in both directions, theme-symbol selection from the body dataset, failed-mode absence, ready mid-cycle and the Keep-waiting restart)' },
{ file: 'theme-leak-guard.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the theme-leak guard, reshaped by the theme-consistency redesign, 2027-01-01: the one resolver\u2019s verdicts — config only, ?theme= and the stored session theme dead, no answer serves no world — the Count rendered smoke check, the plain top Back, the picker\u2019s world-silent Play links, the confinement scan over theme-exception-registry.cjs, and the settings-flip/begin() pins)' },
{ file: 'keypad-digit-speech.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the arithmetic keypad\u2019s digit speech: every digit tap speaks its own name through the canonical door, repeats and capped taps included, Delete silent, Enter unchanged)' },
{ file: 'choice-width.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the choice rows at phone width, cross-subject: Count decoding\u2019s tenframe cards and Word decoding\u2019s picture chips fit the page column by construction — the fit arithmetic over the sheets\u2019 declared measures, the tenframe scaling as one unit, and the Count chip\u2019s choice-key boundary)' },
{ file: 'tap-speech-dedupe.js', reason: 'quest silo subject at the root: the ONE shared tap-speech dedupe guard (Matt, 2026-12-31: a key re-tapped while its own sound still sounds does not restart it — the burst makes one sound, every tap still registers, different keys still cut in, nothing is queued), loaded by addition-quest.html, cancellation-quest.html, count-quest.html and word-quest.html ahead of quest-audio.js at the slice root path; each speech door (QuestAudio, CountingVoices, the ReadingVoices letter channel) creates its own instance' },
{ file: 'tap-speech-dedupe.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (tap speech dedupe at the three speech doors: the guard\u2019s claim/release pins, the arithmetic keypad burst on both twins, the Count door and Count pad, and the Word keyboard — one sound per burst, input registering on every tap)' },
{ file: 'narration-hold.js', reason: 'quest silo subject at the root: the ONE shared narration hold (Matt, 2027-01-01: ONE VOICE AT A TIME, single-sourced — dedup is unconditional, so the hold lives in exactly one home behind a stable contained contract and no speech door carries a copy: take/release/yield occupancy, exactly-once release across settle, the 20s bound, supersede and stop, the generation discipline, the bound read at take time), loaded by count-quest.html, shape-quest.html and word-quest.html ahead of their speech doors at the slice root path; each door (CountingVoices, ShapesVoices, the ReadingVoices letter channel) creates its own instance' },
{ file: 'narration-hold.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the narration hold\u2019s own pins, door-free: holds nesting by count, exactly-once release on every path, a pre-supersede or pre-stop release never freeing a later hold, the bound read at take time, the narrate wrap releasing ahead of the entry\u2019s own end)' },
{ file: 'answer-band.js', reason: 'quest silo subject at the root: the ONE shared answer band (Matt, 2027-01-02, the answered-boxes audition: dedup is unconditional — the answered state\u2019s decoration lives in exactly one home behind a stable contained contract and no subject carries a copy: the band layout, the meandering line, the symmetric \u00b13 windows, the burst, the petering, the number/letter/shape station builders), loaded by addition-quest.html, cancellation-quest.html, count-quest.html, word-quest.html and shape-quest.html at the slice root path; each subject\u2019s own door (quest-status.js, counting-alpha.js, reading-alpha.js, shape-stage.js) calls it at its commit and clears it on every other render; Power of Ten excluded by ruling' },
{ file: 'answer-band.css', reason: 'quest silo subject at the root: the answer band\u2019s sheet (the seat, the burst, the shapes\u2019 line and settle, and the number stations\u2019 palette moved out of count-quest.css so the twins wear the same stations from the same home), loaded by all five Solve pages at the slice root path' },
{ file: 'delete-visibility.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Delete-visibility, Matt 2026-12-31: the Delete key as Enter\u2019s mirror on the only two pads that carry one \u2014 the arithmetic dialog via quest-keypad.js renderKeypad and the Count pad via count-pad.js, the mermaid counting exercise being the same pad \u2014 present only while an entry stands to delete, absent while empty, standing small and disabled with the pad on a settled board, the spent-value deletability pin, and the audit scan pinning that no other surface carries a Delete key)' },
{ file: 'number-pad.css', reason: 'quest silo subject at the root: the ONE keypad language\u2019s geometry (calculator order, the 1.5x corner zero, backspace/check seats), single-source for Count Solve\u2019s digit pad and both arithmetic quests\u2019 answer keypad, loaded by all three pages at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
