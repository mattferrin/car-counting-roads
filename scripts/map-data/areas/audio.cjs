'use strict';
/* Test-map registration data — the audio area: the shared
 * audio layer of the Solve pages and the twin quests.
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
 * shared Solve core left by Step 3). The quest-audio transport
 * and the clip preload, the song set's one enumeration, and
 * the Solve subject pages' shared sound toggle and per-exercise
 * sound judge — with the suites that pin them: the transport's
 * recovery and policy, the songs and their windows, the Sing
 * control, and the truthful sound state's model and real-page
 * drives. The little-sounds and song-dance FACTORIES stay in
 * the twins area with the other twin-shared factories; their
 * behaviour is pinned by the song suites here and by
 * twin-parity, as before.
 */

const AREA = {
    prefixes: [],
    files: [
      'quest-audio.js', 'quest-clip-preload.js', 'quest-songs.js',
      'solve-sound.js', 'solve-sound-judge.js',
    ],
    suites: [
      'quest-audio-recovery.test.cjs',
      'quest-clip-preload.test.cjs', 'quest-audio-policy.test.cjs',
      'song-list.test.cjs', 'song-window.test.cjs',
      'sound-spinner.test.cjs', 'opening-song-first-tap.test.cjs',
      'audio-load-retry.test.cjs',
      'find-out-why.test.cjs', 'look-again.test.cjs',
      'power-song.test.cjs', 'power-song-dominance.test.cjs',
      'power-song-story.test.cjs',
      'ten-in-one.test.cjs', 'still-ten.test.cjs',
      'here-to-stay.test.cjs',
      'sing-control.test.cjs', 'sing-control-count.test.cjs',
      'sing-control-math.test.cjs',
      'sing-one-sing-math.test.cjs', 'sing-replay-identity.test.cjs',
      'sing-speech-preemption.test.cjs', 'settle-song-decouple.test.cjs',
      'audio-arbitration.test.cjs',
      'arrival-controls.test.cjs',
      'sound-state.test.cjs', 'sound-state-pages.test.cjs',
      'sound-state-repro.test.cjs',
      'sound-state-recovery.test.cjs',
      'song-single-instance.test.cjs',
      'song-advancement-watch.test.cjs',
      'sound-reliability-twins.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'audio-load-retry.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Quest transport\'s wedged-load recovery)' },
{ file: 'sing-control.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Sing control pins for the shared component and the Word / Shapes subject pages)' },
{ file: 'sing-speech-preemption.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Sing \u2194 Hear again mutual-preemption pins for the Solve subject pages — a Sing start stops in-flight question speech through the shared component\u2019s start door; a Hear again replay yields the song)' },
{ file: 'sing-control-count.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Sing control pins for the Count subject page — the visit seat, the mute cycle, the failed visit — split from sing-control.test.cjs at the size cap)' },
{ file: 'song-single-instance.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the single-instance pins for the shared jingle machinery — the doubled arrival song: a started attempt is never orphaned by its own defer bookkeeping, forced in every ordering at the transport and on all three Solve arrival pages)' },
{ file: 'song-advancement-watch.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the advancement-watch pins for the shared jingle machinery — a song started on a context that reads running while its clock never advances is proven never to have sounded and is released stop-first, so the wedged celebration song recovers; an advancing song is never touched)' },
{ file: 'sing-control-math.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Sing control pins for the arithmetic pages, the Power of Ten lesson and the inverse pair)' },
{ file: 'sing-one-sing-math.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the One Sing pins for the arithmetic pages — the closing-song Stop treatment and the celebration seat removal — split from sing-control-math.test.cjs at the size cap)' },
{ file: 'sing-replay-identity.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the party Sing replay-identity pins for the Solve subject pages — a replay re-stages the standing composition and motif, restored with the celebration seat by the 2027-01-01 15:05 ruling)' },
{ file: 'settle-song-decouple.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the finished-screen-stands pins — the celebration controller\u2019s performanceDone door resolves on the performance term alone while done() keeps its own waiters, and on the real Count page no finish lands the post-win visit: not the song\u2019s end, not a Stop press, not the performance\u2019s end, and not a replay\u2019s re-presented end; the child\u2019s Next tap lands it)' },
{ file: 'solve-sound.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared sound toggle (the app\u2019s sound-button contract + the mute duties), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-sound-judge.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared per-exercise sound detector (the essential-set judgement behind solve-sound.js\u2019s state: the dealt exercise\u2019s song + chant/question + feedback clips, judged at every deal on a bound, a suspended song start counted as failed), loaded by word-quest.html, count-quest.html and shape-quest.html at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
