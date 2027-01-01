'use strict';
/* THE SING CONTROL (Matt, approved 2026-12-31 21:09) — the
 * pins for the arithmetic pages: the pattern visit's Sing,
 * the Power lesson's completion Sing (with its one
 * invitation pulse), and the inverse pair's completion Sing.
 * The design record is ~/workspace/arrival-rule/
 * SING-DESIGN.md. The Speak pill these seats wore becomes
 * Sing: same seat (the right cluster, immediately before
 * Next), same component family — but the face now tells the
 * truth about the song: singing (a tap stops) or quiet (a
 * tap plays from the top). The old press-while-sounding
 * restart is retired by the design: stop, then play, is how
 * a song is heard again. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const { bootQuest } = require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PV = require('./pattern-victories.js');
const drive = require('./test-helpers/power-lesson-drive.cjs');
const { bootPowerQuest, settle, startLesson, tapAnswer,
  panelOf, choicesOf, isSong } = drive;

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const absent = (btn) => !btn || btn.classList.contains('qc-sing-absent');
const visitSing = (doc) => doc.querySelector('.qc-sing.visit-sing');

/* ================= the arithmetic entry visit ================= */
const SONG = 'audio/lets-find-out-why-a-major.mp3';
const songUnits = (t) => t.pending.filter((u) => u.text === SONG);
function bootEntryCanonical() {
  return bootQuest({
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
      const session = freshSession(false);
      session.pattern = PV.createState();
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 0, upper: 20 }, session });
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
}
async function visitStands(t) {
  for (let i = 0; i < 60 && !t.d.body.classList.contains('pattern-entry'); i++) {
    await t.vt.advance(50); await flush();
  }
}
async function drainSongs(t) {
  for (let i = 0; i < 40 && !songUnits(t).length; i++) {
    await t.vt.advance(50); await flush();
  }
}

async function mathVisitSing() {
  const t = bootEntryCanonical();
  await visitStands(t);
  ok(t.d.body.classList.contains('pattern-entry'), 'the entry visit stands');
  await drainSongs(t);
  eq(songUnits(t).length, 1, 'the opening song sounds on the visit');
  const sing = visitSing(t.d);
  ok(!!sing, 'Sing: the arithmetic visit carries its Sing control');
  eq(sing.nextElementSibling, t.d.querySelector('#new-mystery'),
    'Sing: the visit control stands immediately before Next');
  ok(!sing.classList.contains('qc-sing-inviting'),
    'Sing: the pattern page gives NO invitation pulse');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'singing', 'Sing: the face sings with the visit song');
  eq(sing.querySelector('use').getAttribute('href'), '#lt-controls-sing',
    'Sing: filled notes while the visit song sounds');

  /* Tap Sing: the song stops that instant; the face settles. */
  const unit = songUnits(t)[0];
  sing.click();
  await flush();
  eq(unit.source.stopped, true, 'Sing: the tap stops the visit song');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'quiet', 'Sing: the face settles quiet after the stop');

  /* Tap again: a fresh song source — the restart from the top. */
  sing.click();
  await flush();
  await drainSongs(t);
  ok(songUnits(t).some((u) => u !== unit), 'Sing: the second tap restarts the song');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'singing', 'Sing: the face sings again');

  /* A pick stops the song; Sing's face follows; unpicking
   * restarts nothing (the settled pick rule). */
  const pick = t.d.querySelector('.pattern-play-choice');
  ok(!!pick, 'the palette stands on the visit');
  pick.click();
  await flush();
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'quiet', 'Sing: after a pick-stop the face stands quiet');

  /* Next retires the visit's Sing with the visit. */
  t.d.querySelector('#new-mystery').click();
  await flush();
  await t.vt.advance(400); await flush();
  ok(absent(visitSing(t.d)), 'Sing: Next retires the visit control');
  t.close();
}

/* ================= the Power lesson's completion ================= */
async function powerCompletionSing() {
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
    const sing = t.d.querySelector('.power-ten-speak');
    await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
        sing && !sing.hidden, 'the completed lesson offers its song control');
    ok(sing.classList.contains('qc-sing'),
      'Power: the completion pill is the shared Sing component now');
    eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
      'Power: the pill carries the word Sing');
    eq(sing.getAttribute('aria-label'), 'Play the Make a Ten song',
      'Power: the pill still names its song');
    eq(sing.dataset.singFace, 'quiet', 'Power: the pill rests in its quiet face');
    eq(sing.querySelector('use').getAttribute('href'), '#lt-controls-sing-quiet',
      'Power: outline notes at rest');
    const banner = t.d.getElementById('celebrate-banner');
    ok(banner.contains(sing), 'Power: the pill is seated in the celebration banner');
    const after = sing.nextElementSibling;
    ok(!!after && (after.id === 'review-next' || after.id === 'new-mystery'),
      'Power: the pill stands immediately BEFORE the banner\'s Next');
    ok(sing.classList.contains('qc-sing-inviting'),
      'Power: completion gives the ONE invitation pulse');

    await powerSingPresses(t, sing, op, seen);
  } finally { t.close(); }
}

/* The completed Power lesson's press discipline: a press
 * sings from the top and settles the invitation, a press
 * while singing stops (never restarts), the next press
 * sings again. Songs are counted ever-started (pending
 * plus drained), so a fade — which neither starts nor
 * drains a unit in this harness — reads honestly, and the
 * face is the stop's evidence. */
async function powerSingPresses(t, sing, op, seen) {
  const songEver = () => t.pending
      .filter((u) => u.source && isSong(u.source.buffer, op)).length +
    seen.filter((buf) => isSong(buf, op)).length;
  sing.click();
  ok(!sing.classList.contains('qc-sing-inviting'),
    'Power: a press settles the invitation');
  await t.vt.advance(600); await flush();
  eq(songEver(), 1, 'Power: the press starts the lesson song');
  await t.vt.advance(300); await flush();
  eq(sing.dataset.singFace, 'singing', 'Power: the face sings while the song sounds');

  /* Press while singing: STOP — the face settles quiet,
   * and no restart follows, however long the old restart
   * window is given. */
  sing.click();
  await t.vt.advance(2000); await flush();
  eq(songEver(), 1, 'Power: a press while singing stops — it never restarts');
  eq(sing.dataset.singFace, 'quiet', 'Power: the face settles quiet after the stop');

  /* Press again: the song from the top. (The harness
   * holds a faded source open until it is drained; on a
   * device the fade ends it on its own — drain it here
   * so the channel sees the end it is waiting for.) */
  while (t.pending.length) {
    const unit = t.pending.shift();
    if (unit.source && unit.source.buffer) seen.push(unit.source.buffer);
    if (unit.onend) unit.onend();
  }
  await flush();
  sing.click();
  await t.vt.advance(600); await flush();
  eq(songEver(), 2, 'Power: the next press sings the song again from the top');
}

/* ================= the inverse pair's completion ================= */
function setupInverse(path) {
  const { window } = new JSDOM(read(path.includes('addition')
    ? 'addition-quest.html' : 'cancellation-quest.html'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only',
    pretendToBeVisual: true });
  window.scrollTo = () => {}; /* jsdom: not implemented */
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  window.eval(read('quest-celebration.js'));
  window.eval(read('arrow-render.js'));
  window.eval(read('inverse-quest.js'));
  return window;
}
async function inverseCompletionSing() {
  const w = setupInverse('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
      'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  const song = { lead: null, live: false, plays: 0, fades: [],
    play(lead) { song.lead = lead; song.live = true; song.plays++;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    fade(lead) { song.fades.push(lead); song.live = false; },
    playing() { return song.live; } };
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
  ok(!!sing, 'Inverse: the completed pair offers its song control');
  ok(sing.classList.contains('qc-sing'),
    'Inverse: the pair\'s pill is the shared Sing component now');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
    'Inverse: the pill carries the word Sing');
  eq(sing.getAttribute('aria-label'), 'Play the inverse song',
    'Inverse: the pill still names its song');
  ok(sing.classList.contains('qc-sing-inviting'),
    'Inverse: completion gives the ONE invitation pulse');
  sing.click();
  await flush();
  eq(song.plays, 1, 'Inverse: a press sings the pair\'s song');
  eq(song.lead, 'addition', 'Inverse: the pair\'s lead operation leads the song');
  sing.singRefresh();
  eq(sing.dataset.singFace, 'singing', 'Inverse: the face sings while the song sounds');
  /* A press while singing stops it — no restart follows. */
  sing.click();
  await flush();
  eq(song.fades.length, 1, 'Inverse: a press while singing fades the song');
  clock.tick(2000);
  await flush();
  eq(song.plays, 1, 'Inverse: the stop never becomes a restart');
  sing.singRefresh();
  eq(sing.dataset.singFace, 'quiet', 'Inverse: the face settles quiet');
  /* A fresh press sings from the top. */
  sing.click();
  await flush();
  eq(song.plays, 2, 'Inverse: the next press sings from the top');
  clock.uninstall();
}

/* ================= wiring pins ================= */
function wiring() {
  const keypad = read('quest-keypad.js');
  ok(keypad.includes("iconHtml('controls/speak')"),
    'Wiring: the keypad number speaker keeps the Speak icon (untouched)');
  const iq = read('inverse-quest.js');
  ok(iq.includes('QC.buildSing(document,'), 'Wiring: the inverse pair builds Sing');
  ok(!iq.includes('QC.buildSpeak(document,'), 'Wiring: the inverse pair no longer builds Speak');
  const pot = read('power-of-ten.js');
  ok(pot.includes('QC.buildSing(doc,'), 'Wiring: the Power lesson builds Sing');
  ok(pot.includes("className: 'visit-sing'") || pot.includes('visit-sing'),
    'Wiring: the pattern visit builds its Sing in power-of-ten');
  const qc = read('quest-celebration.js');
  ok(qc.includes('qc-sing-celebration'), 'Wiring: the celebration controller seats its Sing');
}

(async () => {
  wiring();
  await mathVisitSing();
  await powerCompletionSing();
  await inverseCompletionSing();
  console.log('sing-control-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
