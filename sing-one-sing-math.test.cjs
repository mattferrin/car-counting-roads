'use strict';
/* ONE SING on the arithmetic pages (Matt's rulings,
 * 2027-01-01 and 2027-01-02) — split from
 * sing-control-math.test.cjs at the file size cap. Each
 * standing screen carries ONE Sing: on a lesson
 * completion it is the lesson seat (the Power lesson's
 * pill, the inverse pair's pill), whose facade covers the
 * closing song while it sounds; on every other standing
 * celebration it is the celebration's own seat
 * (2027-01-02: a standing celebration carries its Sing),
 * the closing song's stop/replay — and the lesson seats
 * cover that seat while they stand. The shared harness is
 * test-helpers/sing-math-harness.cjs; the design record
 * is ~/workspace/arrival-rule/SING-DESIGN.md. Run with
 * NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const FakeTimers = require('@sinonjs/fake-timers');
const { bootQuest, settleQuest, driveTo } = require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const drive = require('./test-helpers/power-lesson-drive.cjs');
const { bootPowerQuest, settle, startLesson, tapAnswer,
  panelOf, choicesOf, isSong } = drive;
const harness = require('./test-helpers/sing-math-harness.cjs');
const { read, flush, absent, visitSing, visitStands, setupInverse,
  bootActiveWin } = harness;

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* The Power lesson's completion drive for the closing
 * pins: end every pending unit EXCEPT the closing song,
 * so the song is still live when the lesson completes
 * (the shared settle drains it). Reports the standing
 * pill's readiness plus the live-unit probes. */
async function completeWithClosingLive(t, seen, op) {
  const closingLive = () =>
    t.pending.filter((u) => /look-again/.test(u.text || ''));
  const songCount = () => seen.filter((buf) => isSong(buf, op)).length +
    t.pending.filter((u) => u.source && isSong(u.source.buffer, op)).length;
  let done = false;
  for (let i = 0; i < 600 && !done; i++) {
    for (let j = t.pending.length - 1; j >= 0; j--) {
      const u = t.pending[j];
      if (/look-again/.test(u.text || '')) continue;
      t.pending.splice(j, 1);
      if (u.source && u.source.buffer) seen.push(u.source.buffer);
      if (u.onend) u.onend();
    }
    await flush();
    const pill = t.d.querySelector('.power-ten-speak');
    done = panelOf(t).classList.contains('power-ten-complete') &&
      !!pill && !pill.hidden && closingLive().length > 0;
    if (!done) await t.vt.advance(50);
  }
  return { done, closingLive, songCount };
}

/* One Sing at the Power completion (Matt, Jan 1): while
 * the CLOSING song sounds — it auto-plays at the party
 * under the owed contract — the lesson's one Sing wears
 * its Stop face and a tap stops THAT song; once it ends,
 * the same pill is the lesson song's again. */
async function powerClosingStop() {
  const op = 'addition';
  const t = bootPowerQuest('addition-quest.html', op,
    { operation: 'addition', a: 9, b: 7 });
  t.w.scrollTo = () => {}; /* jsdom: not implemented */
  const seen = [];
  try {
    await startLesson(t, seen, op);
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const plan = t.w.PowerOfTen.plan(op, a, b);
    await tapAnswer(t, seen, plan.distance,
      { slot: 'question1:' + op, reached: 'question 1 answered' });
    await settle(t, seen, () => choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', 'the second question presents');
    await tapAnswer(t, seen, plan.remainder,
      { slot: 'question2:' + op, reached: 'question 2 answered' });
    const { done, closingLive, songCount } =
      await completeWithClosingLive(t, seen, op);
    ok(done, 'Power/One Sing: the lesson completes with the closing song sounding');
    const sing = t.d.querySelector('.power-ten-speak');
    await t.vt.advance(400); await flush();
    eq(sing.dataset.singFace, 'singing',
      'Power/One Sing: while the closing song sounds the pill wears the stop face');
    eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
      'Power/One Sing: the label reads Stop while the closing song sounds');
    const unit = closingLive()[0];
    const before = songCount();
    sing.click();
    await flush();
    await t.vt.advance(300); await flush();
    eq(unit.source.stopped, true,
      'Power/One Sing: the tap stops the closing song');
    eq(songCount(), before,
      'Power/One Sing: the tap does not start the lesson song');
    /* End the stopped unit the way a device fade ends it;
     * the pill is the lesson song's again. */
    if (unit.onend) unit.onend();
    await t.vt.advance(400); await flush();
    eq(sing.dataset.singFace, 'quiet',
      'Power/One Sing: once the closing song ends the pill rests quiet');
    sing.click();
    await t.vt.advance(600); await flush();
    eq(songCount(), before + 1,
      'Power/One Sing: the next press sings the lesson song from the top');
  } finally { t.close(); }
}

/* One Sing at the pair completion (Matt, Jan 1): while
 * the CLOSING song sounds, the pair's one Sing wears its
 * Stop face and a tap stops THAT song — the pair song is
 * neither started nor faded; once the closing song ends,
 * the pill is the pair song's again. The closing hooks
 * ride the same mount options the controllers pass. */
async function inverseClosingStop() {
  const w = setupInverse('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
      'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  const closing = { live: false, stops: 0 };
  const song = { lead: null, live: false, plays: 0, fades: [],
    play(lead) { song.lead = lead; song.live = true; song.plays++;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    fade(lead) { song.fades.push(lead); song.live = false; },
    playing() { return song.live; },
    closingPlaying() { return closing.live; },
    closingStop() { closing.stops++; closing.live = false; } };
  const ones = 3, total = 10 + ones;
  const view = w.InverseQuest.mount(
    { a: total, b: ones, operation: 'cancellation', inverse: 2 },
    { leftSym: 'car-blue', rightSym: 'car-gold' }, () => false,
    doc.querySelector('#choice-row'), { song });
  const plan = w.CountingPlan.plan({ operation: 'subtraction',
    left: total, right: ones, destSide: 'left', amount: ones });
  for (const beat of plan.beats) { view.beat(beat); await flush(); }
  view.complete();
  await flush();
  const sing = doc.querySelector('.iv-replay');
  ok(!!sing, 'Inverse/One Sing: the completed pair offers its song control');
  /* The closing song sounds, as it does at the party. */
  closing.live = true;
  sing.singRefresh();
  eq(sing.dataset.singFace, 'singing',
    'Inverse/One Sing: while the closing song sounds the pill wears the stop face');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'Inverse/One Sing: the label reads Stop while the closing song sounds');
  sing.click();
  await flush();
  eq(closing.stops, 1, 'Inverse/One Sing: the tap stops the closing song');
  eq(song.plays, 0, 'Inverse/One Sing: the tap does not start the pair song');
  eq(song.fades.length, 0, 'Inverse/One Sing: the tap does not fade the pair song');
  sing.singRefresh();
  eq(sing.dataset.singFace, 'quiet',
    'Inverse/One Sing: once the closing song stops the pill is the pair song\'s');
  sing.click();
  await flush();
  eq(song.plays, 1, 'Inverse/One Sing: the next press sings the pair song from the top');
  clock.uninstall();
}

/* The Arithmetic celebration (One Sing): driven on the
 * canonical boot with a committed active exercise (47+26,
 * the completion suites' own seed shape), solved the
 * arrival-phases way: "I know", the answer's digits on
 * the keypad, OK. */
async function mathCelebrationWin() {
  const t = bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      w.__questProfile = 'default';
      w.scrollTo = () => {}; /* jsdom: not implemented */
    },
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 10, upper: 50 },
        active: { operation: 'addition', a: 47, b: 26, mode: null } });
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
  const doc = t.d;
  await settleQuest(t);
  eq(doc.body.dataset.phase, 'ready', 'Arithmetic: the seeded exercise stands ready');
  /* Solved the way the arrival-phases drives solve: "I
   * know", then the answer's digits on the keypad, then
   * OK. (47 + 26 = 73.) */
  doc.querySelector('#i-know').click(); await flush();
  for (const digit of '73') {
    doc.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  doc.querySelector('.keypad-key[data-digit="ok"]').click(); await flush();
  await driveTo(t, 'complete', 30000);
  eq(doc.body.dataset.phase, 'complete', 'Arithmetic: the exercise completes');
  /* The win's celebration presents: advance virtual time,
   * ending speech but never the songs, until the stage
   * stands with its composition. */
  let stage = null;
  for (let i = 0; i < 600 && !stage; i++) {
    await t.vt.advance(100);
    for (let j = t.pending.length - 1; j >= 0; j--) {
      if (!/\.mp3$/.test(t.pending[j].text || '')) {
        const u = t.pending.splice(j, 1)[0];
        if (u && u.onend) u.onend();
      }
    }
    await flush();
    const s = doc.querySelector('#celebrate-banner .qc-stage');
    if (s && s.dataset.composition) stage = s;
  }
  ok(!!stage, 'Arithmetic: the win celebration stage stands');
  return { t, doc, stage };
}
/* One Sing at the Arithmetic celebration (Matt, Jan 1;
 * re-scoped by the 15:05 ruling, and restored by his
 * 2027-01-02 ruling): the closing song sounds at the
 * party — and the arithmetic celebration carries its OWN
 * Sing seat in the standard seat, the closing song's
 * stop/replay, because a standing celebration carries
 * its Sing on every surface. The Jan 1 no-seat pin is
 * superseded: while the song sounds the seat wears Stop
 * and a press stops the song (the celebration's own
 * flow then finishes, exactly as when the song ends on
 * its own — the song is the party's length). The
 * replay leg — press while quiet, the same celebration
 * re-staged with a fresh attempt — is pinned on the
 * solved standing board below, where the celebration
 * keeps standing after a stop. (No lesson seat stands
 * on this surface, so nothing covers the seat; the
 * covered screens — Power and inverse completions,
 * where the lesson seat is the one Sing — are pinned in
 * sing-control-math.test.cjs.) */
async function mathCelebrationSing() {
  const { t, doc, stage } = await mathCelebrationWin();
  ok(!!stage, 'One Sing: the Arithmetic celebration stage stands');
  const sing = doc.querySelector('.qc-sing-celebration');
  ok(!!sing, 'One Sing: the Arithmetic celebration carries its Sing seat');
  ok(!absent(sing), 'One Sing: the celebration seat stands (not retired)');
  const banner = doc.getElementById('celebrate-banner');
  ok(banner.contains(sing), 'One Sing: the seat stands in the celebration banner');
  const next = doc.querySelector('#review-next') || doc.querySelector('#new-mystery');
  eq(sing.nextElementSibling, next,
    'One Sing: the seat stands immediately before Next');
  /* The closing song sounds at the party (the drive above
   * ends speech but never songs, so its unit is pending). */
  const closing = await closingUnits(t, 1);
  ok(closing.length >= 1,
    'One Sing: the closing song still sounds at the celebration');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'singing',
    'One Sing: the seat wears Stop while the closing song sounds');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'One Sing: the label reads Stop');
  /* A press while sounding stops the song: the sounding
   * unit's source stops and the face settles quiet. */
  sing.click(); await flush();
  for (let i = 0; i < 60 && sing.dataset.singFace !== 'quiet'; i++) {
    await t.vt.advance(100); await flush();
  }
  eq(closing[0].source.stopped, true,
    'One Sing: the press stops the sounding closing song');
  eq(sing.dataset.singFace, 'quiet',
    'One Sing: the face settles quiet after the stop');
  t.close();
}

/* The pattern visit's seat on the SECOND visit (Matt's
 * Jan 1 observation: the Sing sat at the TOP of the page,
 * away from Next). The first visit seats the Sing before
 * Next; the visit must keep that seat after a full round
 * trip — exercise, win, review, Next — returns the shelf
 * from the strip to the banner. Driven from the shared
 * celebration win; the shelf's return path is the same
 * one the entry round trip exercises. */
async function mathSecondVisitSeat() {
  const { t, doc, stage } = await mathCelebrationWin();
  ok(!!stage, 'Second visit: the win celebration stands');
  /* One post-win screen, merged with the standing-celebration
   * Sing (2027-01-02): the finished win screen stands until
   * the review Next's tap lands the returning pattern visit
   * on its own screen — the tap is the only way in (nothing
   * auto-continues, 2027-01-02), and it is no ferry to a
   * second screen — and the merged screen's one Sing is the
   * celebration seat: it stands immediately before
   * #review-next, and the visit's own Sing is covered by it. */
  const reviewNext = doc.querySelector('#review-next');
  for (let i = 0; i < 60 && (reviewNext.hidden || reviewNext.disabled); i++) {
    await t.vt.advance(50); await flush();
  }
  ok(!reviewNext.hidden && !reviewNext.disabled,
    'Second visit: the review Next stands on the finished win screen');
  ok(!doc.body.classList.contains('pattern-entry'),
    'Second visit: nothing has moved on its own — the win screen stands');
  reviewNext.click(); await flush();
  await visitStands(t);
  ok(doc.body.classList.contains('pattern-entry'),
    'Second visit: the tap lands the pattern visit on the win’s screen');
  ok(reviewNext.hidden,
    'Second visit: the review Next steps aside once the visit stands');
  const seat = await seatStanding(t);
  ok(!!seat && !absent(seat),
    'Second visit: the celebration seat stands as the merged screen’s one Sing');
  eq(seat.nextElementSibling, doc.querySelector('#review-next'),
    'One Sing: the celebration seat stands immediately before #review-next');
  const covered = visitSing(doc);
  ok(!covered || absent(covered),
    'Second visit: the visit Sing is covered by the celebration seat');
  t.close();
}

/* The solved standing board (the preview's re-presented
 * win — Matt's 2027-01-02 report: the answered addition
 * page had no way to replay its song): the replay path
 * attempts no song, so the standing celebration is quiet
 * — and its seat stands, so a press replays the song (a
 * fresh transport attempt) with the celebration
 * re-staged, and a press while it sounds stops it. */
async function mathSolvedStandingSing() {
  const t = bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html#v=1&kind=solved&op=add',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      w.scrollTo = () => {}; /* jsdom: not implemented */
      w.SpeechSynthesisUtterance = w.SpeechSynthesisUtterance || function () {};
      w.speechSynthesis = w.speechSynthesis || { getVoices: () => [], cancel() {}, speak() {} };
    },
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 20 } });
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
  const doc = t.d;
  await settleQuest(t);
  const stage = await stageStanding(t);
  ok(!!stage, 'Solved standing: the re-presented celebration stands');
  eq(doc.body.dataset.phase, 'complete',
    'Solved standing: the board stands complete');
  const sing = await seatStanding(t);
  ok(!!sing && !absent(sing),
    'Solved standing: the celebration seat stands');
  eq(sing.nextElementSibling, doc.querySelector('#review-next'),
    'Solved standing: the seat stands immediately before the review Next');
  eq(t.pending.filter((u) => /look-again/.test(u.text || '')).length, 0,
    'Solved standing: the re-presentation attempted no song');
  /* A press replays: a fresh song attempt sounds and the
   * same celebration re-stages. */
  sing.click(); await flush();
  const units = await closingUnits(t, 1);
  ok(units.length >= 1,
    'Solved standing: the press makes a fresh closing-song attempt');
  const restaged = doc.querySelector('#celebrate-banner .qc-stage');
  ok(!!restaged && restaged !== stage,
    'Solved standing: the replay re-stages the celebration');
  eq(restaged.dataset.composition, stage.dataset.composition,
    'Solved standing: the replayed celebration is the same composition');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'singing',
    'Solved standing: the face sings with the replayed song');
  /* A press while sounding stops it. */
  sing.click(); await flush();
  for (let i = 0; i < 60 && sing.dataset.singFace !== 'quiet'; i++) {
    await t.vt.advance(100); await flush();
  }
  eq(sing.dataset.singFace, 'quiet',
    'Solved standing: the stop settles the face quiet');
  t.close();
}

/* The celebration seat's two silences (Matt, 2027-01-01's
 * model, on the seat his 2027-01-02 ruling restored): a
 * parent silence retires the seat outright; a kid mute
 * leaves it standing in its muted face, and its press
 * un-mutes the whole page and replays the song. Both legs
 * drive the committed 47+26 win the celebration drives
 * use (the harness's bootActiveWin). */
/* Shared waits for the celebration-seat pins: the stage
 * standing with its composition, the seat standing (the
 * component re-derives it on its light poll), and the
 * closing song's pending units. */
async function stageStanding(t) {
  let stage = null;
  for (let i = 0; i < 600 && !stage; i++) {
    await t.vt.advance(100); await flush();
    const s = t.d.querySelector('#celebrate-banner .qc-stage');
    if (s && s.dataset.composition) stage = s;
  }
  return stage;
}
async function seatStanding(t) {
  const seat = t.d.querySelector('.qc-sing-celebration');
  for (let i = 0; i < 60 && !(seat && !absent(seat)); i++) {
    await t.vt.advance(50); await flush();
  }
  return seat;
}
async function closingUnits(t, count, exclude) {
  let units = [];
  for (let i = 0; i < 100 && units.length < count; i++) {
    units = t.pending.filter((u) => /look-again/.test(u.text || '') &&
      !(exclude && exclude.includes(u)));
    if (units.length < count) { await t.vt.advance(100); await flush(); }
  }
  return units;
}
async function solveWin(t) {
  const doc = t.d;
  await settleQuest(t);
  eq(doc.body.dataset.phase, 'ready',
    'Celebration seat: the seeded exercise stands ready');
  doc.querySelector('#i-know').click(); await flush();
  for (const digit of '73') {
    doc.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  doc.querySelector('.keypad-key[data-digit="ok"]').click(); await flush();
  await driveTo(t, 'complete', 30000);
  ok(!!(await stageStanding(t)),
    'Celebration seat: the win celebration stage stands');
}
async function mathCelebrationHardSilence() {
  const t = bootActiveWin(true);
  await solveWin(t);
  const seat = t.d.querySelector('.qc-sing-celebration');
  ok(!!seat, 'Hard silence: the celebration seat is built');
  for (let i = 0; i < 60 && !absent(seat); i++) {
    await t.vt.advance(50); await flush();
  }
  ok(absent(seat),
    'Hard silence: a parent silence retires the celebration seat');
  eq(t.d.querySelector('#sound-toggle').hidden, true,
    'Hard silence: the sound icon itself is retired (the hard silence, not a mute)');
  eq(t.pending.filter((u) => /look-again/.test(u.text || '')).length, 0,
    'Hard silence: no closing song sounds at the celebration');
  t.close();
}
async function mathCelebrationSoftMute() {
  const t = bootActiveWin(false);
  const doc = t.d;
  await solveWin(t);
  for (let i = 0; i < 200 && doc.body.dataset.audio !== 'ready'; i++) {
    await t.vt.advance(50); await flush();
  }
  eq(doc.body.dataset.audio, 'ready',
    'Soft mute: the sound state settles ready');
  const seat = await seatStanding(t);
  ok(!!seat && !absent(seat),
    'Soft mute: the celebration seat stands at the win');
  const heard = await closingUnits(t, 1);
  eq(heard.length, 1, 'Soft mute: the closing song sounds at the celebration');
  const toggle = doc.querySelector('#sound-toggle');
  eq(toggle.dataset.soundState, 'ready', 'Soft mute: sound stands on');
  toggle.click(); await flush();
  await t.vt.advance(400); await flush();
  eq(toggle.dataset.soundState, 'off', 'Soft mute: the kid mute stands');
  for (let i = 0; i < 60 && seat.dataset.singFace !== 'muted'; i++) {
    await t.vt.advance(50); await flush();
  }
  ok(!absent(seat), 'Soft mute: the muted celebration seat stays standing');
  eq(seat.dataset.singFace, 'muted',
    'Soft mute: the celebration seat wears the muted face');
  seat.click(); await flush();
  const all = await closingUnits(t, 2);
  eq(toggle.dataset.soundState, 'ready',
    'Soft mute: the seat press un-mutes the whole page');
  eq(all.length, 2,
    'Soft mute: the press replays the closing song (a fresh attempt)');
  await t.vt.advance(400); await flush();
  eq(seat.dataset.singFace, 'singing',
    'Soft mute: the face sings with the replayed song');
  t.close();
}

/* The finished win screen STANDS (Matt, 2027-01-02,
 * the ruling restated literally the same day): nothing
 * auto-continues on any finish — not the song's end,
 * not a Stop press, not the performance's end. An
 * earlier build armed the review to settle into the
 * visit when the performance ended (itself a decoupling
 * from the song-coupled done()); the amendment cut the
 * arm, and the review Next's tap is the only way in.
 * This pin holds the end state on the arithmetic pages:
 * with the closing song still in flight (its unit never
 * ended by the drive), the clock runs well past the
 * performance's end and the win screen still stands —
 * no visit, the review Next up — until the tap lands
 * the visit in place, the song still sounding over it.
 * The door's discriminating pins (a song sounding from
 * the performance's start, a Stop press, an early song
 * end, a replay) live in settle-song-decouple.test.cjs,
 * at the controller and on the Count page, whose song
 * starts with the performance. */
async function mathSettleWaitsForTap() {
  const { t, doc, stage } = await mathCelebrationWin();
  ok(!!stage, 'Settle: the win celebration stands');
  const durMs = parseInt(stage.style.getPropertyValue('--qc-dur') || '0', 10);
  ok(durMs > 1000, 'Settle: the performance declares its duration');
  /* Advance the win's clock well past the performance's
   * end, ending speech units as they surface (the
   * drive's standing rule) but never a song unit: the
   * closing song stays in flight throughout. */
  let elapsed = 0, closingUnit = null;
  for (let i = 0; i < 200 && elapsed < durMs + 2500; i++) {
    await t.vt.advance(100); elapsed += 100;
    for (let j = t.pending.length - 1; j >= 0; j--) {
      if (!/\.mp3$/.test(t.pending[j].text || '')) {
        const u = t.pending.splice(j, 1)[0];
        if (u && u.onend) u.onend();
      }
    }
    await flush();
    if (!closingUnit) {
      closingUnit = t.pending.find((u) => /look-again/.test(u.text || '')) || null;
    }
  }
  ok(!!closingUnit, 'Settle: the closing song was in flight');
  ok(elapsed > durMs, 'Settle: the clock ran past the performance end');
  ok(!doc.body.classList.contains('pattern-entry'),
    'Settle: the performance ending landed nothing — the win screen stands');
  ok(t.pending.includes(closingUnit),
    'Settle: the closing song unit was never ended — nothing settled on it');
  const reviewNext = doc.querySelector('#review-next');
  ok(!!reviewNext && !reviewNext.hidden && !reviewNext.disabled,
    'Settle: the review Next stands on the finished screen');
  /* The child's own tap is what moves on: the visit
   * lands in place on the win screen, the song still
   * sounding over the landed selection. */
  reviewNext.click(); await flush();
  await t.vt.advance(300); await flush();
  ok(doc.body.classList.contains('pattern-entry'),
    'Settle: the review Next tap lands the visit in place');
  ok(t.pending.includes(closingUnit),
    'Settle: the closing song still sounds over the landed selection');
  t.close();
}

(async () => {
  await powerClosingStop();
  await inverseClosingStop();
  await mathCelebrationSing();
  await mathSecondVisitSeat();
  await mathSettleWaitsForTap();
  await mathSolvedStandingSing();
  await mathCelebrationHardSilence();
  await mathCelebrationSoftMute();
  console.log('sing-one-sing-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
