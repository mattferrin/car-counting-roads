'use strict';
/* ONE SING on the arithmetic pages (Matt's ruling,
 * 2027-01-01) — split from sing-control-math.test.cjs at
 * the file size cap. Each surface carries ONE Sing, its
 * own song's: the celebration seats NO Sing of its own,
 * and while the closing song sounds at the party, the
 * surface's standing Sing (the Power lesson's pill, the
 * inverse pair's pill) wears its Stop face for the CLOSING
 * song and a tap stops THAT song. The shared harness is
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
const { read, flush, absent, visitSing, visitStands, setupInverse } = harness;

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
 * re-scoped by the 15:05 ruling): the closing song still
 * sounds at the party — and the arithmetic celebration
 * carries NO Sing seat of its own, because the surface's
 * ONE Sing is the lesson seat (its facade covers the
 * closing song). The party seat and its replay-identity
 * pins live on the SUBJECT pages only
 * (sing-replay-identity.test.cjs, sing-control-count) —
 * the arithmetic controllers offer the celebration
 * controller no party replay door, so no seat is built
 * here. What remains pinned: the stage stands, the
 * closing song sounds, and no celebration Sing exists. */
async function mathCelebrationNoSing() {
  const { t, doc, stage } = await mathCelebrationWin();
  ok(!!stage, 'One Sing: the Arithmetic celebration stage stands');
  eq(doc.querySelector('.qc-sing-celebration'), null,
    'One Sing: the Arithmetic celebration carries NO Sing seat');
  /* The closing song sounds at the party (the drive above
   * ends speech but never songs, so its unit is pending). */
  let closing = [];
  for (let i = 0; i < 100 && !closing.length; i++) {
    closing = t.pending.filter((u) => /look-again/.test(u.text || ''));
    if (!closing.length) { await t.vt.advance(100); await flush(); }
  }
  ok(closing.length >= 1,
    'One Sing: the closing song still sounds at the celebration');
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
  /* The win routes through the arithmetic review: its
   * Next (the review Next, the banner's visible one) is
   * the way forward to the returning pattern visit. */
  const reviewNext = doc.querySelector('#review-next');
  for (let i = 0; i < 200 &&
       !(reviewNext.classList.contains('show') && !reviewNext.hidden); i++) {
    await t.vt.advance(100); await flush();
  }
  ok(reviewNext.classList.contains('show') && !reviewNext.hidden,
    'Second visit: the review Next stands');
  reviewNext.click(); await flush();
  await visitStands(t);
  ok(doc.body.classList.contains('pattern-entry'),
    'Second visit: the pattern visit returns');
  /* The component re-derives its face on its light poll;
   * the standing assertion waits for that derivation. */
  for (let i = 0; i < 60; i++) {
    const s = visitSing(doc);
    if (s && !absent(s)) break;
    await t.vt.advance(50); await flush();
  }
  const sing = visitSing(doc);
  ok(!!sing && !absent(sing), 'Second visit: the visit Sing stands again');
  eq(sing.nextElementSibling, doc.querySelector('#new-mystery'),
    'One Sing: on the second visit the Sing still stands immediately before Next');
  t.close();
}

(async () => {
  await powerClosingStop();
  await inverseClosingStop();
  await mathCelebrationNoSing();
  await mathSecondVisitSeat();
  console.log('sing-one-sing-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
