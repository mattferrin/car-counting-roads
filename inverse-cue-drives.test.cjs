'use strict';
/* Inverse stage cues — full-page pair drives
 * (companion to inverse-cues.test.cjs, which pins the wiring
 * and the mocked-transport discipline).
 *
 * Both pair orders on both controllers: each stage is
 * introduced by its label ahead of the opening song (the
 * opening song never starts while the label sounds), the
 * stage's first counted move is cued by its direction phrase
 * (counting provably waits for the phrase's end, then
 * proceeds in the ordinary counting voice), later moves are
 * uncued, and each cue is heard exactly once per stage under
 * its own claim. Plus: an ordinary exercise hears no cue at
 * all; a tab discarded mid-stage returns from the durable
 * mirror with nothing replayed and no re-cue; re-entering
 * through the pair entry URL restarts the pair by design and
 * the new stage is introduced and cued afresh; and a move
 * tap during the label supersedes the introduction chain
 * (no late opening song) while the tap's own move still
 * gets its phrase — a cancelled cue never strands counting.
 * jsdom establishes control flow, not device audio fidelity;
 * how the cues sound and feel on the iPad is a device
 * verdict. */
const assert = require('node:assert/strict');
const { seedParentConfig, seedQuest } = require('./quest-test-harness.cjs');
const { flush, dumpStorage, wiped, bootQuest,
  DOCUMENT_SCRIPT_EXCLUSIONS } = require('./test-helpers/base.cjs');

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const UP = 'audio/now-we-go-up.mp3';
const DOWN = 'audio/now-we-go-down.mp3';
const ADD_LABEL = 'audio/addition-goes-up.mp3';
const SUB_LABEL = 'audio/subtraction-goes-down.mp3';
const FOWY = 'audio/lets-find-out-why.mp3';
const CUES = [UP, DOWN, ADD_LABEL, SUB_LABEL];
const ALL_SONGS = [FOWY].concat(CUES);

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
      t.log.push(u.text);
      if (t.hold.includes(u.text)) t.held.push(u);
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
  const i = t.held.findIndex((u) => u.text === text);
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
function cueClaimKeys(t, cue) {
  return claimKeysWith(t,
    'mathachoo:' + cue.split('/').pop().replace('.mp3', '') + '-played:');
}
function clickChoice(t, k, label) {
  const btn = t.d.querySelector('.choice-btn[data-choice-k="' + k + '"]');
  ok(!!btn, label + ': move ' + k + ' is offered');
  btn.click();
}
async function completeStage(t, label) {
  for (let i = 0; i < 40 && t.d.body.dataset.phase !== 'complete'; i++) {
    const btns = [...t.d.querySelectorAll('.choice-btn')].filter((b) => !b.disabled);
    if (!btns.length) { await pump(t, 100); continue; }
    btns.sort((a, b) => (+b.dataset.choiceK || 0) - (+a.dataset.choiceK || 0));
    btns[0].click();
    await until(t, () => ['ready', 'complete'].includes(t.d.body.dataset.phase),
      label + ': a solving move settles');
  }
  ok(t.d.body.dataset.phase === 'complete', label + ': the stage completes');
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
/* A stage's introduction: its label sounds first; while it
 * sounds the opening song does not start; when it ends the
 * opening song follows. */
async function stageIntro(t, stage, fowyBefore, label) {
  await until(t, () => count(t, stage.label) >= 1,
    label + ': the stage is introduced by its label', 60000);
  ok(count(t, stage.label) === 1, label + ': the label is heard exactly once');
  await pump(t, 2000);
  ok(count(t, FOWY) === fowyBefore,
    label + ': the opening song waits for the label — never over or under it');
  ok(count(t, stage.phrase) === 0,
    label + ': no direction phrase before the first counted move');
  endHeld(t, stage.label);
  await until(t, () => count(t, FOWY) >= fowyBefore + 1,
    label + ': the opening song follows the label');
  ok(idx(t, stage.label) < t.log.lastIndexOf(FOWY),
    label + ': the label precedes the opening song');
}
/* A stage's first counted move: the direction phrase cues
 * it — counting does not begin until the phrase ends, then
 * proceeds in the ordinary counting voice. */
async function firstMoveCue(t, stage, label) {
  clickChoice(t, '1', label);
  await until(t, () => count(t, stage.phrase) >= 1,
    label + ': the first counted move is cued by its direction phrase');
  const phraseAt = idx(t, stage.phrase);
  await pump(t, 1500);
  ok(t.log.length === phraseAt + 1,
    label + ': counting does not begin until the phrase ends — nothing sounds after it while it is held');
  endHeld(t, stage.phrase);
  await until(t, () => t.d.body.dataset.phase === 'ready',
    label + ': the cued move settles');
  ok(t.log.slice(phraseAt + 1).some((x) => x.indexOf('audio/') !== 0),
    label + ': counting fragments follow the phrase, in the ordinary counting voice');
  ok(count(t, stage.phrase) === 1, label + ': the phrase is heard once for the stage');
}
/* One full pair, either order: stage 1 (label, opening song,
 * phrase-cued first move, uncued later moves), then stage 2
 * mirrors it with the other stage's clips on the same board. */
async function pairDrive(page, param, first, second, label) {
  const t = bootPair(page, param, undefined);
  t.log = []; t.held = []; t.hold = ALL_SONGS.slice();
  await until(t, () => t.d.body.dataset.phase === 'ready',
    label + ': stage 1 rests ready');
  ok(t.d.querySelector('.quantities').dataset.inverseStage === '1',
    label + ': stage 1 on the board');
  await stageIntro(t, first, 0, label + ' stage 1');
  await firstMoveCue(t, first, label + ' stage 1');
  await completeStage(t, label + ' stage 1');
  ok(count(t, first.phrase) === 1, label + ': later moves of the stage are not cued');
  await advanceToStage2(t, label);
  await until(t, () => t.d.querySelector('.quantities').dataset.inverseStage === '2',
    label + ': stage 2 on the same board', 60000);
  await stageIntro(t, second, 1, label + ' stage 2');
  await firstMoveCue(t, second, label + ' stage 2');
  for (const cue of CUES) {
    ok(count(t, cue) === 1, label + ': ' + cue + ' heard exactly once across the pair');
    ok(cueClaimKeys(t, cue).length === 1, label + ': one claim written for ' + cue);
  }
  t.close();
}

async function drivesPairs() {
  /* Add-first pair on the Addition page: up stage, then
   * down stage. */
  await pairDrive('addition', 'add',
    { label: ADD_LABEL, phrase: UP }, { label: SUB_LABEL, phrase: DOWN },
    'add-first');
  /* Subtract-first pair on the Subtraction page: down
   * stage, then up stage — the symmetric order on the twin
   * controller. */
  await pairDrive('cancellation', 'sub',
    { label: SUB_LABEL, phrase: DOWN }, { label: ADD_LABEL, phrase: UP },
    'subtract-first');
}

/* An ordinary exercise: no stage, no cues — the four clips
 * never sound and no cue claim is ever written. */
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
  await until(t, () => t.d.body.dataset.phase === 'ready' && count(t, FOWY) >= 1,
    'ordinary: exercise rests ready with the opening song');
  const btn = t.d.querySelector('.choice-btn');
  ok(!!btn, 'ordinary: a move choice is offered');
  btn.click();
  await until(t, () => t.d.body.dataset.phase === 'ready', 'ordinary: the move settles');
  for (const cue of CUES) {
    ok(count(t, cue) === 0, 'ordinary: ' + cue + ' never sounds');
    ok(cueClaimKeys(t, cue).length === 0, 'ordinary: no claim written for ' + cue);
  }
  t.close();
}

/* The tab is discarded mid-stage (the iOS wholesale discard
 * the durable mirrors exist for): the session — claims
 * included — is gone, and the pair returns from its durable
 * mirror alone, mid-stage, board where the child left it.
 * The restore discipline, not the claims, is what prevents
 * replay: the stage is already underway, so its introduction
 * is not re-run and its next move is not re-cued. */
async function drivesResume() {
  let t = bootPair('addition', 'add', undefined);
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => t.d.body.dataset.phase === 'ready' && count(t, FOWY) >= 1,
    'resume: stage 1 rests ready');
  ok(count(t, ADD_LABEL) === 1, 'resume: the label played in the first window');
  clickChoice(t, '1', 'resume');
  await until(t, () => count(t, UP) >= 1, 'resume: the first move is cued in the first window');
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
  for (const song of ALL_SONGS) {
    ok(count(t, song) === 0, 'resume: ' + song + ' does not replay on a mid-stage restore');
  }
  const btn = [...t.d.querySelectorAll('.choice-btn')].find((b) => !b.disabled);
  ok(!!btn, 'resume: a further move is offered');
  btn.click();
  await until(t, () => ['ready', 'complete'].includes(t.d.body.dataset.phase),
    'resume: the post-restore move settles');
  ok(count(t, UP) === 0, 'resume: a stage already underway is never re-cued');
  t.close();
}

/* Re-entering through the pair entry URL in the same session
 * restarts the pair by design (the controllers' fresh-entry
 * rule for inverse.first): the abandoned stage is dropped
 * and a genuinely new stage begins, so its introduction
 * plays again — the label, then the opening song — and the
 * new stage's first counted move is cued by its phrase.
 * Nothing double-plays within the new stage. */
async function drivesReentry() {
  let t = bootPair('addition', 'add', undefined);
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => t.d.body.dataset.phase === 'ready' && count(t, FOWY) >= 1,
    'reentry: stage 1 rests ready');
  ok(count(t, ADD_LABEL) === 1, 'reentry: the label played in the first window');
  const snap = dumpStorage(t.w);
  t.close();
  t = bootPair('addition', 'add', snap);
  t.log = []; t.held = []; t.hold = [];
  await until(t, () => count(t, ADD_LABEL) >= 1,
    'reentry: the new stage is introduced again by its label');
  await until(t, () => count(t, FOWY) >= 1,
    'reentry: the opening song follows the replayed label');
  ok(idx(t, ADD_LABEL) < idx(t, FOWY), 'reentry: the label precedes the opening song');
  clickChoice(t, '1', 'reentry');
  await until(t, () => count(t, UP) >= 1,
    'reentry: the new stage\'s first counted move is cued by its phrase');
  await until(t, () => t.d.body.dataset.phase === 'ready', 'reentry: the cued move settles');
  ok(count(t, UP) === 1, 'reentry: the phrase is heard once');
  t.close();
}

/* A move tap while the label is still sounding: the tap
 * supersedes the introduction (the speech token moves on),
 * so the opening song never chains in late — and the tap's
 * own move still gets its direction phrase, after which
 * counting proceeds. */
async function drivesTapDuringLabel() {
  const t = bootPair('addition', 'add', undefined);
  t.log = []; t.held = []; t.hold = ALL_SONGS.slice();
  await until(t, () => t.d.body.dataset.phase === 'ready' && count(t, ADD_LABEL) >= 1,
    'tap-during-label: stage rests ready with the label sounding');
  clickChoice(t, '1', 'tap-during-label');
  await until(t, () => count(t, UP) >= 1,
    'tap-during-label: the move is cued by its direction phrase');
  await pump(t, 3000);
  ok(count(t, FOWY) === 0,
    'tap-during-label: the superseded introduction never chains the opening song in late');
  endHeld(t, UP);
  await until(t, () => t.d.body.dataset.phase === 'ready',
    'tap-during-label: the cued move settles and counting proceeds');
  ok(count(t, ADD_LABEL) === 1 && count(t, UP) === 1,
    'tap-during-label: label and phrase each heard exactly once');
  t.close();
}

(async () => {
  await drivesPairs();
  await drivesOrdinary();
  await drivesResume();
  await drivesReentry();
  await drivesTapDuringLabel();
  console.log('inverse-cue-drives: ' + checks + ' checks passed — full-page pair drives: ' +
    'both pair orders on both controllers (label ahead of the opening song at each stage ' +
    'introduction, direction phrase cueing each stage\'s first counted move, counting itself ' +
    'untouched), no cues on ordinary exercises, no replay on resume, superseded introductions ' +
    'never chain late');
})().catch((err) => { console.error(err); process.exit(1); });
