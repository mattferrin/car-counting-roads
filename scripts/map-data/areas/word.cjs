'use strict';
/* Test-map registration data — the word area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * STEP 3 (2026-12-31): the Word Solve consumer area, split out of the
 * pre-split quest area. Home files are Word Solve's own (the
 * word-quest page and the reading-* family). Two of them are
 * also loaded by other subject pages and are cross-claimed in
 * those subjects' areas as well, so their changes run those
 * subjects' suites too: reading-rotation.js (Count and Shape
 * Solve load the rotation engine), rotation-progress.js (the
 * rotation\u2019s durable record; all three Solve pages load it,
 * cross-claimed in Count and Shapes) and word-quest-celebration.js
 * (Count and Shape Solve load Word's celebration binding as
 * theirs). reading-submit.js is cross-claimed by Shapes only
 * (the Shape page loads Word's submit).
 */


const AREA = {
    prefixes: [],
    files: [
      'word-quest.html', 'word-quest.css', 'word-quest.js',
      'word-quest-celebration.js', 'word-quest-pattern.js', 'word-arrival.js', 'word-stage.js', 'word-equation.js', 'reading-words.js',
      'reading-rotation.js', 'reading-session.js', 'rotation-progress.js',
      'reading-decode.js', 'reading-guide.js', 'reading-trace.js', 'reading-trace-geometry.js', 'reading-naked.js', 'reading-alpha.js',
      'reading-glyph-centre.js',
      'reading-keyboard.js', 'reading-chant.js', 'reading-submit.js',
      'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'reading-word-clips.js',
      'reading-letter-clips.js',
      // Cross-claims (home in the quest area): the shared
      // narration hold the Word door consumes, and the
      // shared answer band the alphabet door paints into.
      'narration-hold.js',
      'answer-band.js', 'answer-band.css',
    ],
    suites: [
      'word-quest.test.cjs', 'word-quest-page.test.cjs',
      'word-quest-chant.test.cjs', 'word-quest-band.test.cjs', 'word-quest-framing.test.cjs',
      'word-quest-keyboard.test.cjs', 'word-quest-keyboard-cake.test.cjs', 'word-quest-pattern.test.cjs',
      'reading-bank.test.cjs', 'age-band-scheduler.test.cjs',
      'reading-decode.test.cjs', 'reading-guide.test.cjs', 'reading-decode-check.test.cjs', 'reading-trace.test.cjs', 'reading-glyph-centre.test.cjs',
      'song-yield.test.cjs',
      'word-one-voice.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'word-quest.html', reason: 'pin-blocked: page URL — the Word Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
{ file: 'word-quest.css', reason: 'word silo subject at the root: the Word Solve page sheet, loaded by word-quest.html at the slice root path, beside every other quest sheet' },
{ file: 'word-quest.js', reason: 'word silo subject at the root: the Word Solve page controller, loaded by word-quest.html at the slice root path, beside every other quest module' },
{ file: 'word-quest-celebration.js', reason: 'word silo subject at the root: the Word Solve page’s binding to the shared QuestCelebration system, loaded by word-quest.html at the slice root path' },
{ file: 'word-quest-pattern.js', reason: 'word silo subject at the root: the Word Solve page’s binding to the shared Solve session’s Pattern strand (the PowerTen host, the win settlement, the pattern entry), loaded by word-quest.html at the slice root path' },
{ file: 'reading-words.js', reason: 'word silo subject at the root: the Word Solve word bank and keyboard data, loaded by word-quest.html at the slice root path' },
{ file: 'reading-rotation.js', reason: 'word silo subject at the root: the Word Solve rotation engine, loaded by word-quest.html at the slice root path' },
{ file: 'reading-session.js', reason: 'word silo subject at the root: the Word Solve session setup and state-link parser, loaded by word-quest.html at the slice root path' },
{ file: 'reading-decode.js', reason: 'word silo subject at the root: the Word Solve decoding encounters, loaded by word-quest.html at the slice root path' },
{ file: 'reading-guide.js', reason: 'word silo subject at the root: the Word Solve stage-4 guide — the guided tap-by-letter sequence for the decoding blend (split from reading-decode.js at the size cap in the reading-trace-geometry.js shape), loaded by word-quest.html at the slice root path' },
{ file: 'reading-trace-geometry.js', reason: 'word silo subject at the root: the Word Solve decoding trace’s pure geometry (glyph edge anchors, bowed hop paths, points along them), split from reading-decode.js at the size cap in the reading-glyph-centre.js shape, loaded by word-quest.html at the slice root path' },
{ file: 'reading-trace.js', reason: 'word silo subject at the root: the Word Solve decoding trace’s draw (the glowing dot, the staggered hop arrows, the finish/clear discipline), split from reading-decode.js at the size cap in the reading-guide.js shape, loaded by word-quest.html at the slice root path' },
{ file: 'reading-naked.js', reason: 'word silo subject at the root: the Word Solve naked-word capstone, loaded by word-quest.html at the slice root path' },
{ file: 'reading-alpha.js', reason: 'word silo subject at the root: the Word Solve post-answer alphabet line, loaded by word-quest.html at the slice root path' },
{ file: 'reading-glyph-centre.js', reason: 'word silo subject at the root: the Word Solve glyph centring (boxed letters centred on their measured ink, one treatment for the .q boxes and the decoding lit highlight), loaded by word-quest.html at the slice root path' },
{ file: 'reading-keyboard.js', reason: 'word silo subject at the root: the Word Solve keyboard surface and case machine (the board renders as a pure reflection of encounter state), loaded by word-quest.html at the slice root path' },
{ file: 'reading-chant.js', reason: 'word silo subject at the root: the Word Solve chant — its dispatch, session framing gate, first-tap rescue and Hear again replay (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'word-arrival.js', reason: 'word silo subject at the root: the Word Solve session arrival binding — the cover, the opening-song claim for the first encounter, and the deal (split from word-quest.js at the size cap; the arrival factory itself is reading-chant.js’s, Count’s one-button lifecycle on the shared framing gate), loaded by word-quest.html at the slice root path' },
{ file: 'reading-submit.js', reason: 'word silo subject at the root: the Word Solve separate submit — the hear/preview half of both operations and the check button that answers (taps only hear; the submit is the answer, 2026-12-30), loaded by word-quest.html at the slice root path' },
{ file: 'reading-voices.js', reason: 'word silo subject at the root: the Word Solve chant voices (the word bank’s canonical clips, alternating girl/guy), loaded by word-quest.html at the slice root path' },
{ file: 'word-one-voice.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (ONE VOICE AT A TIME at the Word door, Matt 2027-01-01, entries classified by their own settled rulings: the blend and the guide’s replay take the shared narration hold, home in narration-hold.js, never a copy in the door, and tap speech yields inside their windows; the two submit responses are begins, not holds — Word’s post-submit sequences are interruptible by design since 2026-12-29 — and only supersede; a question begin supersedes, the door’s stop releases, the hold bounded, and the page’s tap-token friction pinned as observed; driven at the door over a fake clip context)' },
{ file: 'reading-voice-warm.js', reason: 'word silo subject at the root: the Word Solve chant channel’s warming half (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-letter-channel.js', reason: 'word silo subject at the root: the Word Solve chant channel’s letter-clip half (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-plans.js', reason: 'word silo subject at the root: the Word Solve chant channel’s plan builders (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-word-clips.js', reason: 'word silo subject at the root: the Word Solve chant clip manifest (generated by scripts/generate-word-clips.py — which of the 3-sound bank’s canonical clips passed the Whisper gate), loaded by word-quest.html at the slice root path' },
{ file: 'reading-letter-clips.js', reason: 'word silo subject at the root: the Word Solve letter clip manifest (generated by scripts/generate-letter-clips.py — which letter sounds and letter names passed the Whisper gate), loaded by word-quest.html at the slice root path' },
{ file: 'word-quest.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the Word Solve page)' },
{ file: 'word-quest-page.test.cjs', reason: 'word silo suite (the Word Solve page itself: arrival and state-link semantics, settings-shaped sessions, free case keys, the Back anchor, the state-link catalog — split from word-quest.test.cjs at the size cap): root with every other word suite, co-located with its subject' },
{ file: 'word-quest-chant.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the Word Solve chant, its voices and its alpha line)' },
{ file: 'word-quest-band.test.cjs', reason: 'word silo suite (the Word Solve answer band: the post-answer alphabet band and the digraph reveal\u2019s split box — split from word-quest-chant.test.cjs at the size cap): root with every other word suite, co-located with its subject' },
{ file: 'word-quest-framing.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the Word Solve session framing — opening song, first-encounter announcement — and the Hear again audio interrupt)' },
{ file: 'word-quest-keyboard.test.cjs', reason: 'word silo suite (the Word Solve keyboard state: Hear again state fidelity, the completion board treatment and the Shift/Caps case machine — split from word-quest.test.cjs at the size cap): root with every other word suite, co-located with its subject' },
{ file: 'word-quest-keyboard-cake.test.cjs', reason: 'word silo suite (the CAKE-middle keyboard drives: uniform tap/submit discipline and the settled board — split from word-quest-keyboard.test.cjs at the size cap, booting through its shared harness): root with every other word suite, co-located with its subject' },
{ file: 'word-quest-pattern.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (Pattern woven into Word Solve sessions: the shared strand, counter and celebration)' },
{ file: 'reading-bank.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the Word Solve bank)' },
{ file: 'reading-decode.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (Word Solve decoding)' },
{ file: 'reading-guide.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the Word Solve stage-4 guide, split from reading-decode.test.cjs at the size cap)' },
{ file: 'reading-decode-check.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the decoding selected-picture check, split from reading-decode.test.cjs at the size cap)' },
{ file: 'reading-trace.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the decoding arrow trace)' },
{ file: 'rotation-progress.js', reason: 'word silo subject at the root: the rotation\u2019s durable per-item record (stage and retirement per subject, restored at seed), loaded by all three Solve pages at the slice root path; home here with the rotation engine it serves' },
{ file: 'age-band-scheduler.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subjects (the age presets\u2019 working bands, the three session creators\u2019 band steering, and the durable record\u2019s two-day proof)' },
{ file: 'word-stage.js', reason: 'word silo subject at the root: Word Solve’s Solve Stage wiring + unified handoff (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'word-equation.js', reason: 'word silo subject at the root: the Word Solve question renderer — the word as an equation, one renderer for every encounter kind (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
{ file: 'reading-glyph-centre.test.cjs', reason: 'word silo suite: root with every other word suite, co-located with its subject (the glyph centring corrections under a stubbed measurement world — the deferred correction must re-measure after an animation, never replay a stale page coordinate: the vanishing final letter at the stage-4 completion, Matt 2027-01-02)' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
