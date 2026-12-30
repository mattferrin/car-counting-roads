'use strict';
/* "Make a Ten" dominance (Matt, 2026-12-28): on device, the
 * Power lesson's first board move cut off the song piece the
 * correct Q1 answer had just started ("Make a ten, split
 * the…"). His direction: the song is DOMINANT — the little
 * beeps and other sounds that interrupt it go away.
 *
 * Pinned here, at the transport and in full-page drives on
 * both quests (the family's wiring, slices and triggers are
 * pinned in power-song.test.cjs):
 *
 *   - a started piece plays to its natural end across the
 *     whole move lifecycle — the move entry's stopSpeech,
 *     beginMove, a commitment's closeSongWindows, a dialog's
 *     interruptSongWindows — and its window is never closed
 *     by the commitment that started it;
 *   - while a piece or the full song sounds, the move's own
 *     sounds do not start at all: counting fragments are
 *     refused at the transport, and in the drives no
 *     counting slice starts and no oscillator (every little
 *     sound is one) is even created under the choreography;
 *   - the only stops are the family's own boundaries: sound
 *     turning off stops everything at once, and the page
 *     going away (the controllers' visibility/pagehide
 *     stopSpeech) silences it like everything else;
 *   - a piece still pending behind a sounding song is not
 *     aborted by a move's speech-token bump. */
const assert = require('node:assert/strict');
const { freshSongAudio } = require('./test-helpers/song-transport-mock.cjs');
const drive = require('./test-helpers/power-lesson-drive.cjs');
const { bootPowerQuest, startLesson, speakAtCompletion,
  panelOf, choicesOf, isPiece, isMaster } = drive;

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }
drive.bindOk(ok);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freshAudio() {
  const realm = freshSongAudio({ masterLength: 21310, masterDuration: 21.31 });
  realm.close = () => {};
  return realm;
}

/* One started piece against the whole move lifecycle, in
 * sequence: every surface leaves it playing, and the
 * commitment never closes its window. */
function pieceSurvivesLifecycle(s, kind, operation, src) {
  const slot = kind + ':' + operation;
  for (const [surface, run] of [
      ['stopSpeech (the move entry\'s silence)', () => s.audio.stopSpeech()],
      ['beginMove (the counted move begins)', () => s.audio.beginMove()],
      ['closeSongWindows (a committed answer)', () => s.audio.closeSongWindows()],
      ['interruptSongWindows (a dialog visit)', () => s.audio.interruptSongWindows()]]) {
    run();
    ok(s.audio.powerCuePlaying(kind, operation) === true &&
       !s.log.stops.some((x) => x.src === src),
      slot + ': ' + surface + ' leaves the piece playing');
  }
  ok(s.audio.powerCuePlayed(kind, operation) === false,
    slot + ': the commitment never closed the piece\'s window');
}

async function transportDominancePieces() {
  /* The device defect, rehearsed at the transport. Both
   * operations, both pieces. */
  for (const operation of ['addition', 'cancellation']) {
    const s = freshAudio();
    try {
      s.audio.setJingleExercise('ex1');
      s.audio.preloadClips();
      await sleep(50);
      ok(s.audio.spritesDecoded(),
        operation + ': the counting voices are decoded (fragments can start when nothing sings)');
      const frag = (v) => s.audio.playFragment(
        { kind: 'boy', countSide: 'left', value: v }, 'num-' + v,
        s.audio.state.speechToken);
      for (const kind of ['question1', 'question2']) {
        const slot = kind + ':' + operation;
        const h = s.audio.playPowerCue(kind, operation);
        ok(!!h && await h.promise === true, slot + ': the piece starts');
        const src = s.log.starts[s.log.starts.length - 1];
        ok(s.audio.powerSounding() === true,
          slot + ': the song is dominant while the piece sounds');
        const refused = await frag(3);
        ok(refused.started === false && refused.cancelled === true &&
           s.log.starts[s.log.starts.length - 1] === src,
          slot + ': a counting fragment does not start while the piece sounds');
        pieceSurvivesLifecycle(s, kind, operation, src);
        src.onended();
        ok(s.audio.powerCuePlaying(kind, operation) === false &&
           s.audio.powerSounding() === false,
          slot + ': the piece ends only at its natural end');
        const voiced = await frag(4);
        ok(voiced.started === true,
          slot + ': counting voices again once the song is over');
        s.log.starts[s.log.starts.length - 1].onended();
      }
    } finally { s.close(); }
  }
}

async function transportDominanceStops() {
  /* The full song is dominant the same way; its stops are
   * mute and the page leaving. (In this realm the
   * transport's window is the global object, so the hidden
   * document is presented on it directly.) */
  const s = freshAudio();
  try {
    s.audio.setJingleExercise('ex1');
    const hs = s.audio.playPowerSong('addition');
    ok(!!hs && await hs.promise === true, 'the full song starts');
    const songSrc = s.log.starts[0];
    s.audio.stopSpeech(); s.audio.beginMove();
    s.audio.closeSongWindows(); s.audio.interruptSongWindows();
    ok(s.audio.powerSongPlaying('addition') === true &&
       !s.log.stops.some((x) => x.src === songSrc),
      'the move lifecycle leaves the full song playing too');
    songSrc.onended();
    const h2 = s.audio.playPowerCue('question1', 'addition');
    ok(!!h2 && await h2.promise === true, 'a piece starts for the mute check');
    const pieceSrc = s.log.starts[s.log.starts.length - 1];
    s.setSound(false);
    s.audio.stopSpeech();
    ok(s.log.stops.some((x) => x.src === pieceSrc),
      'mute: turning sound off stops the piece like everything else');
    pieceSrc.onended();
    ok(s.audio.powerCuePlaying('question1', 'addition') === false,
      'mute: the stopped piece releases');
    s.setSound(true);
    const hh = s.audio.playPowerCue('question1', 'addition');
    ok(!!hh && await hh.promise === true, 'hidden: the piece starts');
    const hsrc = s.log.starts[s.log.starts.length - 1];
    global.document = { hidden: true };
    try { s.audio.stopSpeech(); } finally { delete global.document; }
    ok(s.log.stops.some((x) => x.src === hsrc),
      'hidden: stopSpeech as the page leaves stops the piece — dominance ends at the page boundary');
    hsrc.onended();
    ok(s.audio.powerCuePlaying('question1', 'addition') === false,
      'hidden: the stopped piece releases');
  } finally { s.close(); }
}

async function transportDominancePending() {
  /* A dominant attempt still pending behind a sounding song
   * is not aborted by a move's speech-token bump: it starts
   * when the way clears. */
  const q = freshAudio();
  try {
    q.audio.setJingleExercise('ex1');
    ok(await (q.audio.playLookAgain() || {}).promise === true,
      'token: the closing song sounds');
    let cueStarted = null;
    const hc = q.audio.playPowerCue('question1', 'addition');
    hc.promise.then((v) => { cueStarted = v; });
    await sleep(300);
    ok(cueStarted === null, 'token: the piece waits behind the closing song');
    q.audio.stopSpeech();
    q.log.starts[0].onended();
    await sleep(400);
    ok(cueStarted === true,
      'token: stopSpeech\'s token bump did not abort the waiting piece — it starts');
    q.log.starts.forEach((x) => { if (x.onended) x.onended(); });
  } finally { q.close(); }
}

/* Count every oscillator the page creates from now on:
 * every little sound (beep, tone, whoosh) is an oscillator,
 * so a zero count proves none was even started. */
function countOscillators(t) {
  let count = 0;
  const AC = t.w.AudioContext;
  const orig = AC.prototype.createOscillator;
  AC.prototype.createOscillator = function () {
    count++;
    return orig.call(this);
  };
  return { total: () => count, reset: () => { count = 0; } };
}

/* The dominance drive: after each correct answer, hold the
 * piece's started unit UNENDED in the pending queue — the
 * harness's model of the song still sounding — while the
 * lesson's whole choreography runs under it, and prove the
 * move never stops the piece, no counting slice starts, and
 * no little sound is created. */
async function driveDominance(page, op, problem) {
  const t = bootPowerQuest(page, op, problem);
  const seen = [];
  try {
    const oscillators = countOscillators(t);
    await startLesson(t, seen, op);
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const plan = t.w.PowerOfTen.plan(op, a, b);
    const pieceUnit = (slot) => t.pending.find((u) =>
      u.source && u.source.buffer && isPiece(u.source.buffer, slot));
    const countingSlice = (buf) => !!buf &&
      buf._startSample !== undefined && buf.length < 2000 && !isMaster(buf);
    /* Run virtual time holding the piece's unit back; drain
     * every other started unit and return their buffers. */
    async function underSong(slot, until, label) {
      const drained = [];
      for (let i = 0; i < 1200; i++) {
        for (let j = t.pending.length - 1; j >= 0; j--) {
          const unit = t.pending[j];
          if (unit.source && unit.source.buffer && isPiece(unit.source.buffer, slot)) continue;
          t.pending.splice(j, 1);
          if (unit.source && unit.source.buffer) drained.push(unit.source.buffer);
          if (unit.onend) unit.onend();
        }
        if (until()) return drained;
        await t.vt.advance(50);
      }
      assert.fail('drive did not reach: ' + label);
    }
    for (const [kind, value, until] of [
        ['question1', plan.distance,
          () => choicesOf(t).length > 0 && panelOf(t).dataset.stage === '1'],
        ['question2', plan.remainder,
          () => panelOf(t).classList.contains('power-ten-complete')]]) {
      const slot = kind + ':' + op;
      oscillators.reset();
      choicesOf(t).find((c) => Number(c.dataset.value) === value).click();
      const drained = await underSong(slot, until,
        op + ': the choreography completes under ' + kind + '\'s piece');
      const unit = pieceUnit(slot);
      ok(!!unit && unit.source.stopped !== true,
        op + ': ' + kind + '\'s piece is never stopped by the move it accompanies');
      ok(drained.every((buf) => !countingSlice(buf)),
        op + ': no counting slice starts while ' + kind + '\'s piece sounds');
      ok(oscillators.total() === 0,
        op + ': no little sound (beep, tone, whoosh) is created while ' +
          kind + '\'s piece sounds');
      if (unit) {
        t.pending.splice(t.pending.indexOf(unit), 1);
        unit.onend();
      }
      seen.push(...drained);
    }
    await speakAtCompletion(t, seen, op);
  } finally { t.close(); }
}

(async () => {
  await transportDominancePieces();
  await transportDominanceStops();
  await transportDominancePending();
  await driveDominance('addition-quest.html', 'addition',
    { operation: 'addition', a: 9, b: 7 });
  await driveDominance('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 });
  console.log('power-song-dominance: ' + checks + ' checks passed — "Make a Ten" ' +
    'dominant over the Power lesson\'s move lifecycle: a started piece plays to ' +
    'its natural end across every move surface, the move\'s own sounds do not ' +
    'start while it sounds, and only mute or the page leaving stops it');
})().catch((e) => { console.error(e); process.exit(1); });
