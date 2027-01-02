'use strict';
/* Test-map registration data — the shapes area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * STEP 3 (2026-12-31): the Shape Solve consumer area, split out of
 * the pre-split quest area. Home files are Shape Solve's own
 * (the shape-quest page, its harness, the shapes-* family).
 * Cross-claimed here because the Shape page loads them:
 * counting-bank.js, counting-voices.js and counting-numbers.js
 * (Count homes — the counting shapes' chant rides Count's bank
 * and voices), reading-rotation.js and word-quest-celebration.js
 * (Word homes) and reading-submit.js (Word's submit), and
 * little-treasures.css (the treasures icon sheet, home in the
 * quest area). audio-load-settle is filed here by boot
 * evidence: it drives the Shape page alone (its sibling
 * audio-load-retry, the twins' transport pin, stays in the
 * quest area), and its Count-side guarantee rides the
 * counting-voices cross-claim above. counting-transport.js
 * (the shared speech transport split out of
 * counting-voices.js, Count home) is cross-claimed here on
 * the same terms: the Shape page loads it immediately
 * before counting-voices.js. first-tap-speech is filed
 * here following audio-load-settle: a shared-transport
 * guarantee driven through the Shape door, its Count side
 * riding the counting-voices cross-claim.
 */


const AREA = {
    prefixes: [],
    files: [
      'shape-quest.html', 'shape-quest.css', 'shape-quest.js',
      'shape-quest-pattern.js', 'shape-stage.js',
      'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
      'shape-quest-harness.cjs',
      // Cross-claims (homes in count / word / the quest area;
      // the Shape page loads all seven — see the header).
      'counting-bank.js', 'counting-transport.js', 'counting-voices.js', 'counting-numbers.js',
      'narration-hold.js', 'answer-band.js', 'answer-band.css',
      'reading-rotation.js', 'rotation-progress.js', 'reading-submit.js',      'word-quest-celebration.js', 'little-treasures.css',
    ],
    suites: [
      'shapes-bank.test.cjs', 'shape-quest.test.cjs', 'shape-quest-hearing.test.cjs',
      'shape-quest-chant-voices.test.cjs', 'shape-quest-color-scheme.test.cjs', 'shape-quest-layout.test.cjs',
      'shape-quest-one-voice.test.cjs',
      'shape-quest-settled-check.test.cjs',
      'audio-load-settle.test.cjs', 'first-tap-speech.test.cjs', 'age-band-scheduler.test.cjs',      // Cross-claimed (homes in the quest/site areas): floor-absence
      // boots all three Solve subject pages, Shape Solve included —
      // the one-line prompt change (#410) removed the .equation
      // element its Shape aliveness check read, and the silo missed
      // it because this suite was not claimed here.
      'floor-absence.test.cjs',
      'song-yield.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'shape-quest-harness.cjs', reason: 'shapes silo suite harness at the root: the Shape Solve suites’ shared page boot (HTML, script sources in load order, the JSDOM), required by the hearing and chant-voices suites, beside the suites it serves' },
{ file: 'audio-load-settle.test.cjs', reason: 'shapes silo suite: root with every other shapes suite, co-located with its subject (the counting transport\'s load-settle guarantee under Count and Shape Solve)' },
{ file: 'first-tap-speech.test.cjs', reason: 'shapes silo suite: root with every other shapes suite, co-located with its subject (the shared speech transport\'s first-tap guarantee — one tap on Hear again speaks, on the unlocking tap too — under Shape and Count Solve, driven with a resume that stays pending until released)' },
{ file: 'shape-quest.html', reason: 'pin-blocked: page URL — the Shape Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
{ file: 'shape-quest.css', reason: 'shapes silo subject at the root: the Shape Solve page sheet, loaded by shape-quest.html at the slice root path, beside every other quest sheet' },
{ file: 'shape-quest.js', reason: 'shapes silo subject at the root: the Shape Solve page controller, loaded by shape-quest.html at the slice root path, beside every other quest module' },
{ file: 'shape-quest-pattern.js', reason: 'shapes silo subject at the root: Shape Solve’s thin naming wrapper over solve-pattern-host.js, loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-bank.js', reason: 'shapes silo subject at the root: the Shapes bank (the nine Stage 1 shapes as data: silhouettes, countable attributes, rivals, the chant as data), loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-session.js', reason: 'shapes silo subject at the root: the Shapes session setup and state-link parser, loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-voices.js', reason: 'shapes silo subject at the root: the Shapes chant voices (canonical shape-name clips or silence, the counted middle on the canonical number sprites), loaded by shape-quest.html at the slice root path' },
{ file: 'shapes-bank.test.cjs', reason: 'shapes silo suite: root with every other shapes suite, co-located with its subject (the Shapes bank)' },
{ file: 'shape-quest.test.cjs', reason: 'shapes silo suite: root with every other shapes suite, co-located with its subject (the Shape Solve page)' },
{ file: 'shape-quest-hearing.test.cjs', reason: 'shapes silo suite (the Shape Solve page’s hearing-never-ends pins: speech counted at the Shapes voice door, the spent choice’s repeatable hearing, and the canonical shape-name clip inventory — split from shape-quest.test.cjs at the size cap): root with every other shapes suite, co-located with its subject' },
{ file: 'shape-quest-chant-voices.test.cjs', reason: 'shapes silo suite (the Shape Solve chant’s two-voice pins, Matt 2026-12-31: phrases and pacing counted at the shared counting transport — the no-count shapes’ successive wholes get the pause and the other voice, the counting shapes’ chant is untouched, and the chain settles with sound on and off): root with every other shapes suite, co-located with its subject' },
{ file: 'shape-quest-color-scheme.test.cjs', reason: 'shapes silo suite (the light-only declaration pins, split from shape-quest.test.cjs at the size cap: every page’s color-scheme meta and the harmony sheet’s :root property, held after the 2027-01-01 automatic-darkening sighting on the Shape page): root with every other shapes suite, co-located with its subject' },
{ file: 'shape-quest-layout.test.cjs', reason: 'shapes silo suite (the Shape Solve choice rows’ spread pins, Matt 2027-01-01: both answer rows spread across the board’s width with space-evenly at natural item size, the wrap as the intrinsic room rule — split from shape-quest.test.cjs at the size cap): root with every other shapes suite, co-located with its subject' },
{ file: 'shape-quest-one-voice.test.cjs', reason: 'shapes silo suite (the Shape Solve one-voice pins, Matt 2027-01-01: while a post-submit narration holds the Shapes door’s voice, tap speech yields at the door — dropped, never queued, the narration never cut — and speaks again the instant it ends; the hold bounded and released by the door’s stop; driven at the door over a hand-released transport stub and on the real page over a gated transport): root with every other shapes suite, co-located with its subject' },
{ file: 'shape-quest-settled-check.test.cjs', reason: 'shapes silo suite (check-stays, whole, Matt 2027-01-01: the settled check a submitted pick keeps — no check before a submit and never an empty settled row, the mark’s inertness, its centred seat under its pick with idempotent re-seats, and its standing under a fresh preview until the target’s settles beside it; pentagon, both directions; split out of shape-quest-hearing.test.cjs when the stacked hearing branches carried that suite past the file cap combined, its per-submit pins riding the hearing suite’s wrongSubmit/completes): root with every other shapes suite, co-located with its subject' },
{ file: 'shape-stage.js', reason: 'shapes silo subject at the root: Shape Solve’s Solve Stage wiring + unified handoff (split from shape-quest.js at the size cap), loaded by shape-quest.html at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
