'use strict';
/* Test-map registration data — the count area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * STEP 3 (2026-12-31): the Count Solve consumer area, split out of the
 * pre-split quest area. Home files are Count Solve's own (the
 * count-quest page, the count-* family, and the counting-*
 * modules that are Count's — bank, session, decode, voices,
 * cars, alpha, numbers; until this split those were claimed by
 * the legacy counting area's counting- prefix as well as by the
 * quest area, and counting-numbers.js was claimed by the legacy
 * area alone, so its changes ran no Count page suites at all).
 * Cross-claimed here because the Count page loads them:
 * reading-rotation.js and word-quest-celebration.js (Word
 * homes), little-treasures.css (the treasures icon sheet, home
 * in the quest area) and number-pad.css (the one keypad
 * language's geometry, home in the quest area — the Count pad's
 * keys are pinned by this area's calculator-box suite).
 * counting-bank.js, counting-voices.js and counting-numbers.js
 * are cross-claimed by Shapes as well: the Shape page loads all
 * three for its counting chant. counting-transport.js (the
 * shared speech transport split out of counting-voices.js) is
 * claimed here and cross-claimed by Shapes on the same terms:
 * both pages load it immediately before counting-voices.js.
 */


const AREA = {
    prefixes: [],
    files: [
      'count-quest.html', 'count-quest.css', 'count-quest.js',
      'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js',
      'count-entry-display.js', 'count-quest-pattern.js',
      'counting-bank.js', 'counting-session.js',
      'counting-decode.js', 'counting-transport.js', 'counting-voices.js', 'count-prompt.js', 'counting-cars.js',
      'counting-alpha.js', 'counting-numbers.js',
      // Cross-claims (homes in word / the quest area; the Count
      // page loads them all — see the header).
      'reading-rotation.js', 'rotation-progress.js', 'word-quest-celebration.js',
      'little-treasures.css', 'number-pad.css', 'narration-hold.js',
      'answer-band.js', 'answer-band.css',
    ],
    suites: [
      'count-quest.test.cjs', 'counting-bank.test.cjs',
      'count-quest-pattern.test.cjs', 'count-quest-speech.test.cjs',
      'count-staged-entry.test.cjs',
      'count-submit-exclusion.test.cjs',
      'count-decode-check.test.cjs',
      'count-calculator-box.test.cjs',
      'counting-praise.test.cjs',
      'count-arrival.test.cjs', 'counting-alpha.test.cjs', 'age-band-scheduler.test.cjs',
      'solve-entry-gate.test.cjs',
      'song-yield.test.cjs',
      'counting-silent-settle.test.cjs',
      // Cross-claim (home in the quest area): the tap-speech
      // dedupe suite boots the Count page and drives the
      // CountingVoices door and the Count pad, so a change to
      // this area's chant/arrival modules (counting-voices,
      // count-quest, count-next) must select it — the Repro 19
      // follow-up (2027-01-01): PR #431 changed exactly those
      // modules, the subset never ran this suite, and the
      // interaction only failed in the full inventory on main.
      'tap-speech-dedupe.test.cjs',
      // The Count door's one-voice adoption pins: the door
      // consumes the shared narration hold (home in the
      // quest area), so a change to this area's door must
      // select them.
      'count-one-voice.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'count-quest.html', reason: 'pin-blocked: page URL — the Count Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
{ file: 'count-quest.css', reason: 'count silo subject at the root: the Count Solve page sheet, loaded by count-quest.html at the slice root path, beside every other quest sheet' },
{ file: 'count-quest.js', reason: 'count silo subject at the root: the Count Solve page controller, loaded by count-quest.html at the slice root path, beside every other quest module' },
{ file: 'count-seed.js', reason: 'count silo subject at the root: Count Solve’s completion seed (the ribbon state links’ boot: no arrival, the seeded encounter completed through the correct door), loaded by count-quest.html at the slice root path' },
{ file: 'count-next.js', reason: 'count silo subject at the root: Count Solve’s party present and Next door (the win’s settle-and-present glue and the road onward: pattern visit, unified handoff, next turn), loaded by count-quest.html at the slice root path' },
{ file: 'count-quest-pattern.js', reason: 'count silo subject at the root: Count Solve’s thin naming wrapper over solve-pattern-host.js, loaded by count-quest.html at the slice root path' },
{ file: 'count-quest-pattern.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (Pattern woven into Count Solve sessions: the shared strand, counter and celebration, state-by-state against Numbers)' },
{ file: 'count-quest.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve page, its unified-plan arrival/handoff, and the one-Solve game list)' },
{ file: 'count-quest-speech.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve speech door: one utterance at a time, the tap-result lock and the transition stop)' },
{ file: 'count-staged-entry.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (Count Solve staged big-number entry, serving legality against the configured span, and the one keypad language shared with the arithmetic keypad)' },
{ file: 'count-calculator-box.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve calculator box: the boxed pad, the entry strip repeating the equation’s slots from the same state, the question box’s Hear again seat on the one replay, the keys’ unshrunk scale, exploratory taps staying free)' },
{ file: 'count-submit-exclusion.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count entry package: clear-on-wrong-submit and auto-replace as separate pins, wrong-value exclusion in both deal shapes and decoding, hearing never ends on the pad keys and the spent decoding chip, the ledger exclusion-only with the hear-once book retired, Delete and first-submit scoring unchanged)' },
{ file: 'count-decode-check.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (Count decoding check-persistence: the submitted pick keeps its check in settled, softened form in both outcomes — the spent chip through its hearings and the next preview, the target through the party — derived by counting-decode.js\u2019s paintSettledMarks, with the flat mark\u2019s dress pinned statically)' },
{ file: 'count-arrival.js', reason: 'count silo subject at the root: Count Solve’s session arrival (the opening song, then the question, then the input — Start once, then Hear again on the one question button), loaded by count-quest.html at the slice root path' },
{ file: 'count-arrival.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve arrival drives: song→question ordering on the sources, the Start handoff, the speaking cue, the input reveal, the replay lock, the state-link holds)' },
{ file: 'solve-entry-gate.test.cjs', reason: 'count silo suite (cross-claimed by Shapes/Word drives): the Solve subject pages’ startup gate while the entry visit stands — the first-commit entry spec releases it, pinned on the real Count arrival/natural/encode-zero entries, the Shapes natural entry, and the Word arrival control' },
{ file: 'count-entry-display.js', reason: 'count silo subject at the root: Count Solve’s entry display (the equation’s slots and the calculator box’s entry-strip repeat, rendered from the one encounter state), loaded by count-quest.html at the slice root path' },
{ file: 'count-pad.js', reason: 'count silo subject at the root: the Count Solve encoding digit pad (both entry modes: direct commit and staged composition) as a factory over the page controller’s live state, loaded by count-quest.html at the slice root path' },
{ file: 'counting-bank.js', reason: 'count silo subject at the root: the Count Solve number bank (names, the counted sequence, the chant as data, rivals), loaded by count-quest.html and by the gate (for the settings examples) at the slice root path' },
{ file: 'counting-session.js', reason: 'count silo subject at the root: the Count Solve session setup and state-link parser, loaded by count-quest.html at the slice root path' },
{ file: 'counting-decode.js', reason: 'count silo subject at the root: the Count Solve decoding encounters, loaded by count-quest.html at the slice root path' },
{ file: 'counting-voices.js', reason: 'count silo subject at the root: the Count Solve chant voices (the Quests’ canonical number sprites, alternating boy/girl), loaded by count-quest.html at the slice root path' },
{ file: 'count-prompt.js', reason: 'count silo subject at the root: the Count Solve decoding prompt’s controller voice (the two-beat speaker’s glow wiring and the digit-name delegate), split from count-quest.js at the size cap, loaded by count-quest.html at the slice root path' },
{ file: 'counting-transport.js', reason: 'count silo subject at the root: the shared speech transport (context, bounded loader, sprites, phrases, the one-buffer player) under Count Solve’s and Shape Solve’s speech doors, split out of counting-voices.js at the size cap, loaded by count-quest.html and shape-quest.html immediately before counting-voices.js at the slice root path' },
{ file: 'counting-cars.js', reason: 'count silo subject at the root: the Count Solve car-group builder (one quantity of cars for the encoding given and decoding choices, hue by place value), loaded by count-quest.html at the slice root path' },
{ file: 'counting-alpha.js', reason: 'count silo subject at the root: the Count Solve number ribbon (the alphabet line’s analogue: the neighbouring-numbers window behind a committed number, on reading-alpha.js’s mirrored walk-and-nudge mechanism, negatives spun around zero), loaded by count-quest.html at the slice root path' },
{ file: 'counting-alpha.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve number ribbon and zero-serving: the window, the mirrored signs, the loose walk and the nudge overlap rule under stubbed geometry, the empty scene and the empty chip)' },
{ file: 'counting-bank.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve bank)' },
{ file: 'counting-praise.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (the Count Solve praise rebalance: praise exclusive to the correct answer, a wrong pick’s name the whole of its feedback, the vouched slices pinned byte-for-byte)' },
{ file: 'counting-silent-settle.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (Repro 19 at the channel: the counting chant’s silent-settle report — the bounded start budget absorbing a gesture’s async resume, the pending/dead reasons, a muted march reporting nothing, under an honestly modelled locked context)' },
{ file: 'count-one-voice.test.cjs', reason: 'count silo suite: root with every other count suite, co-located with its subject (ONE VOICE AT A TIME at the Count door, Matt 2027-01-01: the correct response takes the shared narration hold — home in narration-hold.js, never a copy in the door — the pad’s name speech and the decoding count-aloud yield inside the window and speak again at its settle, a question begin supersedes, the door’s stop releases, the hold bounded; driven at the door over a hand-released transport stub)' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
