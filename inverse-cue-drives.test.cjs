'use strict';
/* Inverse songs — full-page pair drives for the one-recording
 * redesign (Matt, 2026-12-26; companion to
 * inverse-cues.test.cjs, which pins the wiring and the
 * mocked-transport discipline).
 *
 * Both pair orders on both controllers, against the spec:
 * a stage is introduced by its ordinary opening song only
 * (no label at any introduction); the stage's starting number
 * counts first with NO phrase; every counted beat after that
 * is cued by the stage's direction phrase — the phrase
 * sounds, its moment ends, and only then does that beat move
 * and count, in the ordinary counting voice; a stage ends by
 * singing its label once — and nothing after it (the segment
 * replay that followed the label was removed 2026-12-27 —
 * it made kids impatient), with the exercise's closing song
 * waiting until the label ends; and the completed pair's
 * speak button sings
 * the full inverse song in the exercise's order while the
 * grid numbers dance on the inverse song's own beat. Plus:
 * an ordinary exercise hears no inverse song at all; a tab
 * discarded mid-stage returns from the durable mirror with
 * nothing replayed, and its later moves are phrased like any
 * counted beat (the new spec makes no resume exception);
 * re-entering through the pair entry URL restarts the pair
 * by design and the new stage is introduced and cued afresh.
 * Started units are named by their buffer's identity: a
 * fetched song by its path, a slice of the one recording by
 * its sample offset and length in the mocked 1000Hz realm,
 * the rendered reversal by its length. jsdom establishes
 * control flow, not device audio fidelity; how the songs
 * sound and feel on the iPad is a device verdict. */
const assert = require('node:assert/strict');
const { seedParentConfig, seedQuest } = require('./quest-test-harness.cjs');
const { flush, dumpStorage, wiped, bootQuest,
  DOCUMENT_SCRIPT_EXCLUSIONS } = require('./test-helpers/base.cjs');

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const FOWY = 'audio/lets-find-out-why-a-major.mp3';
const LOOK_AGAIN = 'audio/look-again.mp3';
const SINGLE_PATH = 'audio/now-we-go-up-down-single-d.mp3';
const SLICE_NAMES = {
  '2800,1390': 'phrase-up', '6810,1870': 'label-add', '585,8075': 'segment-add',
  '11500,2080': 'phrase-down', '15980,2000': 'label-sub', '9375,8595': 'segment-sub'
};
const UP = { phrase: 'phrase-up', label: 'label-add', segment: 'segment-add' };
const DOWN = { phrase: 'phrase-down', label: 'label-sub', segment: 'segment-sub' };
const INVERSE_NAMES = ['phrase-up', 'label-add', 'segment-add',
  'phrase-down', 'label-sub', 'segment-sub', 'song-master', 'song-flipped'];
const SONG_NAMES = new Set([FOWY, LOOK_AGAIN].concat(INVERSE_NAMES));

function nameFor(u) {
  const b = u.source && u.source.buffer;
  if (b) {
    if (b.bytes && b.bytes.path) {
      return b.bytes.path === SINGLE_PATH ? 'song-master' : b.bytes.path;
    }
    if (b._startSample !== undefined) {
      const n = SLICE_NAMES[b._startSample + ',' + b.length];
      if (n) return n;
    } else if (b.length === 19765) return 'song-flipped';
  }
  return u.text;
}

function bootPair(page, param, snap) {
  return bootQuest({
    page: page + '-quest.html',
    url: 'https://example.org/test/' + page + '-quest.html?theme=cars&inverse=' + param,
    pretendToBeVisual: true,
    matchMediaMatches: false,
    audio: 'canonical',
    seed(w) {
      seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
    },
    storage: snap,
    scripts: { mode: 'document', exclude: DOCUMENT_SCRIPT_EXCLUSIONS },
  });
}
/* One pump step: advance a little virtual time, then drain
 * pending audio into the ordered start log. Clips named in
 * t.hold are left sounding (collected in t.held for the
 * scenario to end explicitly); everything else is ended at
 * once, as a listener would hear it finish. */
async function pump(t, ms) {
  let remaining = ms || 50;
  while (remaining > 0) {
    const step = Math.min(remaining, 50);
    await t.vt.advance(step);
    remaining -= step;
    await flush();
    let u;
    while ((u = t.pending.shift())) {
      const name = nameFor(u);
      t.log.push(name);
      if (t.hold.includes(name)) t.held.push(u);
      else if (u.onend) u.onend();
    }
    await flush();
  }
}
async function until(t, pred, label, cap) {
  for (let elapsed = 0; elapsed < (cap || 90000); elapsed += 50) {
    if (pred()) return;
    await pump(t, 50);
  }
  ok(pred(), label);
}
function count(t, text) { return t.log.filter((x) => x === text).length; }
function idx(t, text) { return t.log.indexOf(text); }
function endHeld(t, text) {
  const i = t.held.findIndex((u) => nameFor(u) === text);
  ok(i >= 0, 'held clip is sounding: ' + text);
  const u = t.held.splice(i, 1)[0];
  if (u.onend) u.onend();
}
function claimKeysWith(t, prefix) {
  const keys = [];
  for (let i = 0; i < t.w.sessionStorage.length; i++) {
    const k = t.w.sessionStorage.key(i);
    if (k && k.indexOf(prefix) === 0) keys.push(k);
  }
  return keys;
}
function clickChoice(t, k, label) {
  const btn = t.d.querySelector('.choice-btn[data-choice-k="' + k + '"]');
  ok(!!btn, label + ': move ' + k + ' is offered');
  btn.click();
}
async function advanceToStage2(t, label) {
  await until(t, () => {
    const r = t.d.querySelector('#review-next');
    return (r && !r.hidden && !r.disabled) || !t.d.querySelector('#new-mystery').disabled;
  }, label + ': banner settles to review or continuation');
  const reviewNext = t.d.querySelector('#review-next');
  if (reviewNext && !reviewNext.hidden && !reviewNext.disabled) reviewNext.click();
  await until(t, () => !t.d.querySelector('#new-mystery').disabled,
    label + ': Next enabled after stage 1');
  t.d.querySelector('#new-mystery').click();
}
/* The header equation's operator sign at a stage's rest: the
 * glyph AND the operation its colour is keyed to (the stamped
 * data-operation the one shared rule in quest-shared.css reads)
 * both belong to the CURRENT stage. Stage 2 is hosted on stage
 * 1's page, so a page-derived colour would show the first
 * operation's colour on the second stage's sign (Matt,
 * 2026-12-26: a red plus where a green plus belonged). */
function headerSign(t, stage, label) {
  const sign = t.d.querySelector('.equation .op-sign');
  ok(!!sign, label + ': the header carries an operator sign');
  const up = stage === UP;
  ok(sign.textContent === (up ? '+' : '−') &&
     sign.dataset.operation === (up ? 'addition' : 'subtraction'),
    label + ': the header sign is the current stage\u2019s own operation sign, glyph and colour key together');
}
/* A stage's introduction (Arrival Phases, 2026-12-31):
 * quiet — no opening song (its home is the pattern visit,
 * and a pair's stages are dealt in place), and no inverse
 * song of any kind before the first counted move. */
async function stageIntro(t, stage, fowyBefore, label) {
  await pump(t, 1000);
  ok(count(t, FOWY) === fowyBefore,
    label + ': the stage is introduced in quiet — no opening song at its beginning');
  for (const name of [stage.phrase, stage.label, stage.segment]) {
    ok(count(t, name) === 0,
      label + ': no ' + name + ' at the introduction — the label belongs to the stage end now');
  }
}
/* A stage's first counted move (one beat): the starting
 * number counts first with no phrase; then the direction
 * phrase sounds and counting provably waits for its end;
 * then the beat counts in the ordinary counting voice. */
async function firstMoveCue(t, stage, label) {
  const logAtClick = t.log.length;
  clickChoice(t, '1', label);
  await until(t, () => count(t, stage.phrase) >= 1,
    label + ': the first counted beat is cued by its direction phrase');
  const phraseAt = idx(t, stage.phrase);
  ok(t.log.slice(logAtClick, phraseAt).some((x) => x && !SONG_NAMES.has(x)),
    label + ': the starting number counts first, before any phrase');
  const logAtPhrase = t.log.length;
  await pump(t, 1500);
  ok(t.log.length === logAtPhrase,
    label + ': counting does not begin until the phrase ends — nothing sounds after it while it is held');
  endHeld(t, stage.phrase);
  await until(t, () => t.d.body.dataset.phase === 'ready',
    label + ': the cued move settles');
  ok(t.log.slice(phraseAt + 1).some((x) => x && !SONG_NAMES.has(x)),
    label + ': the beat counts after the phrase, in the ordinary counting voice');
  ok(count(t, stage.phrase) === 1, label + ': one phrase for the one-beat move');
}
/* A two-beat move: one phrase per beat, each phrase ahead
 * of its own beat's counting word. */
async function secondMoveCues(t, stage, phrasesBefore, label) {
  const btn = t.d.querySelector('.choice-btn[data-choice-k="2"]');
  if (!btn) return;
  btn.click();
  await until(t, () => count(t, stage.phrase) >= phrasesBefore + 2,
    label + ': both beats of the move are cued');
  /* Settles back to ready — or, when this move completes the
   * stage (a ones part of 3 after the first move), onwards
   * into the stage-end sequence, whose label is held. */
  await until(t, () => t.d.body.dataset.phase === 'ready' || count(t, stage.label) >= 1,
    label + ': the two-beat move settles');
  const phrases = [];
  t.log.forEach((x, i) => { if (x === stage.phrase) phrases.push(i); });
  const second = phrases[phrasesBefore], third = phrases[phrasesBefore + 1];
  ok(t.log.slice(second + 1, third).some((x) => x && !SONG_NAMES.has(x)),
    label + ': a counting word lands between the two phrases — phrase, count, phrase, count');
}
/* Finish a stage: click solving moves until its end sings —
 * the label, once, and nothing after it: the segment replay
 * that used to follow the label was removed 2026-12-27 (a
 * first cut at that removal took the label too; restored
 * the same day). The exercise's closing song is held off
 * until the label ends, and only then the stage completes
 * and the closing song follows. */
async function finishStage(t, stage, lookAgainBefore, label) {
  for (let elapsed = 0; elapsed < 90000 && count(t, stage.label) === 0; elapsed += 100) {
    const btns = [...t.d.querySelectorAll('.choice-btn')].filter((b) => !b.disabled);
    if (btns.length && t.d.body.dataset.phase === 'ready') {
      btns.sort((a, b) => (+b.dataset.choiceK || 0) - (+a.dataset.choiceK || 0));
      btns[0].click();
    }
    await pump(t, 100);
  }
  ok(count(t, stage.label) === 1, label + ': the stage end sings its label, once');
  const lastWord = t.log.reduce((acc, x, i) => (x && !SONG_NAMES.has(x) ? i : acc), -1);
  ok(lastWord < idx(t, stage.label),
    label + ': the label follows the stage\'s last counting word');
  await pump(t, 1200);
  ok(count(t, stage.segment) === 0,
    label + ': no segment follows the label — the replay stays removed');
  ok(count(t, LOOK_AGAIN) === lookAgainBefore,
    label + ': the closing song waits for the stage end');
  ok(t.d.body.dataset.phase !== 'complete',
    label + ': the exercise does not complete over its stage\'s label');
  endHeld(t, stage.label);
  await until(t, () => t.d.body.dataset.phase === 'complete',
    label + ': the stage completes after its label');
  await pump(t, 1200);
  ok(count(t, stage.label) === 1 && count(t, stage.segment) === 0,
    label + ': nothing follows the label — no second label, no segment');
  await until(t, () => count(t, LOOK_AGAIN) >= lookAgainBefore + 1,
    label + ': the closing song follows the stage end');
}
/* One full pair, either order: stage 1 (quiet intro,
 * phrase-cued beats, a label-only ending), then stage 2
 * mirrors it with the other stage's songs on the same board. */
async function pairDrive(page, param, first, second, label) {
  const t = bootPair(page, param, undefined);
  t.log = []; t.held = [];
  t.hold = [FOWY, LOOK_AGAIN, first.label, first.segment, second.label, second.segment];
  await until(t, () => t.d.body.dataset.phase === 'ready',
    label + ': stage 1 rests ready');
  ok(t.d.querySelector('.quantities').dataset.inverseStage === '1',
    label + ': stage 1 on the board');
  // Lane listing direction follows each lane's own operation,
  // never its stage (Matt, 2026-12-27): lane 1 lists the first
  // operation and lane 2 the other, in both pair orders — so
  // the addition lane grows upward with its song and the
  // subtraction lane downward with its, whichever leads.
  const laneOps = [...t.d.querySelectorAll('.iv-lane')].map(l => l.dataset.op);
  ok(laneOps[0] === (first === UP ? 'addition' : 'cancellation') &&
     laneOps[1] === (first === UP ? 'cancellation' : 'addition'),
    label + ': lanes carry their own operations');
  headerSign(t, first, label + ' stage 1');
  await stageIntro(t, first, 0, label + ' stage 1');
  t.hold = t.hold.concat([first.phrase]);
  await firstMoveCue(t, first, label + ' stage 1');
  t.hold = t.hold.filter((n) => n !== first.phrase);
  await secondMoveCues(t, first, 1, label + ' stage 1');
  await finishStage(t, first, 0, label + ' stage 1');
  ok(claimKeysWith(t, 'mathachoo:' +
      (first === UP ? 'addition-goes-up' : 'subtraction-goes-down') + '-played:').length === 1,
    label + ': one label claim written for stage 1');
  ok(claimKeysWith(t, 'mathachoo:inverse-segment-' +
      (first === UP ? 'addition' : 'cancellation') + '-played:').length === 0,
    label + ': no segment claim written for stage 1 — no segment is sung');
  ok(claimKeysWith(t, 'mathachoo:now-we-go-').length === 0,
    label + ': the phrases took no claim (they are cues, spent only by a close)');
  await advanceToStage2(t, label);
  await until(t, () => t.d.querySelector('.quantities').dataset.inverseStage === '2',
    label + ': stage 2 on the same board', 60000);
  headerSign(t, second, label + ' stage 2');
  await stageIntro(t, second, 0, label + ' stage 2');
  t.hold = t.hold.concat([second.phrase]);
  await firstMoveCue(t, second, label + ' stage 2');
  t.hold = t.hold.filter((n) => n !== second.phrase);
  await finishStage(t, second, 1, label + ' stage 2');
  t.close();
  return t;
}

async function drivesPairs() {
  /* Add-first pair on the Addition page: up stage, then
   * down stage. */
  await pairDrive('addition', 'add', UP, DOWN, 'add-first');
  /* Subtract-first pair on the Subtraction page: down
   * stage, then up stage — the symmetric order on the twin
   * controller. */
  await pairDrive('cancellation', 'sub', DOWN, UP, 'subtract-first');
}

/* The completed pair's speak button: it wears the speaking
 * icon, and a press sings the FULL inverse song in the
 * exercise's order — the recording itself for an
 * addition-led pair, the rendered reversal for a
 * subtraction-led pair — while the grid numbers dance on
 * the inverse song's own beat (1114ms), stopping when the
 * song stops. */
async function drivesSpeak() {
  for (const [page, param, first, second, songName, label] of [
    ['addition', 'add', UP, DOWN, 'song-master', 'speak-add-led'],
    ['cancellation', 'sub', DOWN, UP, 'song-flipped', 'speak-sub-led']
  ]) {
    const t = bootPair(page, param, undefined);
    t.log = []; t.held = [];
    t.hold = [FOWY, LOOK_AGAIN, first.label, first.segment,
      second.label, second.segment, 'song-master', 'song-flipped'];
    await until(t, () => t.d.body.dataset.phase === 'ready',
      label + ': stage 1 rests ready');
    await stageIntro(t, first, 0, label + ' stage 1');
    await finishStage(t, first, 0, label + ' stage 1');
    await advanceToStage2(t, label);
    await until(t, () => t.d.querySelector('.quantities').dataset.inverseStage === '2',
      label + ': stage 2 on the same board', 60000);
    await stageIntro(t, second, 0, label + ' stage 2');
    await finishStage(t, second, 1, label + ' stage 2');
    await until(t, () => !!t.d.querySelector('.iv-replay'),
      label + ': the speak button appears at pair completion', 60000);
    const replay = t.d.querySelector('.iv-replay');
    ok(replay.getAttribute('aria-label') === 'Play the inverse song',
      label + ': the button is the speak button now');
    /* End every held closing song (the harness holds them
     * past their real length): the press below is the clean
     * case — the transport-level preempt of a sounding song
     * is pinned in inverse-cues.test.cjs. */
    for (let i = t.held.length - 1; i >= 0; i--) {
      if (nameFor(t.held[i]) === LOOK_AGAIN) {
        const u = t.held.splice(i, 1)[0];
        if (u.onend) u.onend();
      }
    }
    await pump(t, 300);
    /* The speaking icon itself is pinned at source level in
     * inverse-cues.test.cjs: this harness excludes the
     * Little Treasures scripts, so the button correctly
     * carries its glyph fallback here. */
    replay.click();
    await until(t, () => count(t, songName) >= 1,
      label + ': the full inverse song sings in the exercise\'s order');
    await until(t, () => t.d.querySelector('.quantities').classList.contains('iv-dancing'),
      label + ': the numbers dance to the song');
    const board = t.d.querySelector('.quantities');
    await until(t, () => t.d.querySelectorAll('svg.iv-arrows path.iv-arrow-hop').length > 0,
      label + ': the dot draws the first hop-arrow as the song sings');
    ok(board.style.getPropertyValue('--iv-dance-period') === '',
      label + ': the replay dance sets no bob period (the board variables are the celebration\'s), saw ' +
        board.style.getPropertyValue('--iv-dance-period'));
    endHeld(t, songName);
    await until(t, () => !board.classList.contains('iv-dancing'),
      label + ': the dance stops when the song stops');
    ok(t.d.querySelectorAll('svg.iv-arrows path').length > 0,
      label + ': the arrows drawn so far stay on the board after the stop');
    t.close();
  }
}

/* An ordinary exercise: no stage, no inverse songs — the
 * recording is never fetched into a start and no inverse
 * claim is ever written. */
async function drivesOrdinary() {
  const t = bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    pretendToBeVisual: true,
    matchMediaMatches: false,
    audio: 'canonical',
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 0, upper: 20 }, independentAnswers: true,
        active: { operation: 'addition', a: 10, b: 3, mode: null } });
    },
    scripts: { mode: 'document', exclude: DOCUMENT_SCRIPT_EXCLUSIONS },
  });
  t.log = []; t.held = []; t.hold = [];
  /* Arrival Phases: this boot is a resume (a seeded active
   * exercise) — straight to Play, no song and no visit. */
  await until(t, () => t.d.body.dataset.phase === 'ready',
    'ordinary: exercise rests ready');
  ok(count(t, FOWY) === 0,
    'ordinary: no opening song at a resume — the song lives on the pattern visit only');
  const btn = t.d.querySelector('.choice-btn');
  ok(!!btn, 'ordinary: a move choice is offered');
  btn.click();
  await until(t, () => t.d.body.dataset.phase === 'ready', 'ordinary: the move settles');
  for (const name of INVERSE_NAMES) {
    ok(count(t, name) === 0, 'ordinary: ' + name + ' never sounds');
  }
  ok(claimKeysWith(t, 'mathachoo:now-we-go-').length === 0 &&
     claimKeysWith(t, 'mathachoo:inverse-segment-').length === 0 &&
     claimKeysWith(t, 'mathachoo:addition-goes-up-played:').length === 0 &&
     claimKeysWith(t, 'mathachoo:subtraction-goes-down-played:').length === 0,
    'ordinary: no inverse claim is ever written');
  t.close();
}

/* The tab is discarded mid-stage (the iOS wholesale discard
 * the durable mirrors exist for): the session — claims
 * included — is gone, and the pair returns from its durable
 * mirror alone, mid-stage, board where the child left it.
 * Nothing replays: no opening song, no stage songs. And the
 * restored stage's later moves are cued like any counted
 * beat — the redesign phrases every beat, so a restore is
 * not an exception. */
async function drivesResume() {
  let t = bootPair('addition', 'add', undefined);
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => t.d.body.dataset.phase === 'ready',
    'resume: stage 1 rests ready');
  ok(count(t, FOWY) === 0,
    'resume: no opening song at the pair\'s introduction (Arrival Phases — quiet deals)');
  ok(count(t, UP.label) === 0, 'resume: no label at the introduction (new spec)');
  clickChoice(t, '1', 'resume');
  await until(t, () => count(t, UP.phrase) >= 1, 'resume: the first move is cued in the first window');
  await until(t, () => t.d.body.dataset.phase === 'ready', 'resume: the cued move settles');
  const rowsBefore = t.d.querySelectorAll('.iv-row').length;
  const snap = dumpStorage(t.w);
  t.close();
  t = bootPair('addition', 'add', wiped(snap));
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => t.d.body.dataset.phase === 'ready',
    'resume: the restored stage rests ready');
  ok(t.d.querySelector('.quantities').dataset.inverseStage === '1',
    'resume: the same stage is restored');
  ok(t.d.querySelectorAll('.iv-row').length === rowsBefore,
    'resume: the board is restored where the child left it');
  await pump(t, 1500);
  for (const name of [FOWY].concat(INVERSE_NAMES)) {
    ok(count(t, name) === 0, 'resume: ' + name + ' does not replay on a mid-stage restore');
  }
  const btn = [...t.d.querySelectorAll('.choice-btn')].find((b) => !b.disabled);
  ok(!!btn, 'resume: a further move is offered');
  btn.click();
  await until(t, () => count(t, UP.phrase) >= 1,
    'resume: the post-restore move is cued like any counted beat');
  await until(t, () => ['ready', 'complete'].includes(t.d.body.dataset.phase),
    'resume: the post-restore move settles');
  t.close();
}

/* Re-entering through the pair entry URL in the same session
 * restarts the pair by design (the controllers' fresh-entry
 * rule for inverse.first): the abandoned stage is dropped
 * and a genuinely new stage begins — in quiet (Arrival
 * Phases: no opening song at a deal; no label), its first
 * counted move cued by its phrase. Nothing double-plays
 * within the new stage. */
async function drivesReentry() {
  let t = bootPair('addition', 'add', undefined);
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => t.d.body.dataset.phase === 'ready',
    'reentry: stage 1 rests ready');
  const snap = dumpStorage(t.w);
  t.close();
  t = bootPair('addition', 'add', snap);
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => t.d.body.dataset.phase === 'ready',
    'reentry: the new stage rests ready');
  ok(count(t, FOWY) === 0,
    'reentry: the new stage is introduced in quiet — no opening song');
  ok(count(t, UP.label) === 0, 'reentry: no label at the new introduction');
  clickChoice(t, '1', 'reentry');
  await until(t, () => count(t, UP.phrase) >= 1,
    'reentry: the new stage\'s first counted move is cued by its phrase');
  await until(t, () => t.d.body.dataset.phase === 'ready', 'reentry: the cued move settles');
  ok(count(t, UP.phrase) === 1, 'reentry: the phrase is heard once for the one-beat move');
  t.close();
}

(async () => {
  await drivesPairs();
  await drivesSpeak();
  await drivesOrdinary();
  await drivesResume();
  await drivesReentry();
  console.log('inverse-cue-drives: ' + checks + ' checks passed — full-page pair drives: ' +
    'both pair orders on both controllers (opening-song-only introductions, starting number ' +
    'first with no phrase, a phrase before every counted beat, the label alone at each ' +
    'stage end with the closing song waiting and no segment after it, the speak button singing the full song in ' +
    'exercise order on the inverse beat), no inverse songs on ordinary exercises, no replay ' +
    'on resume, fresh pairs on re-entry');
})().catch((err) => { console.error(err); process.exit(1); });
