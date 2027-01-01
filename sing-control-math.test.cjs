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
const FakeTimers = require('@sinonjs/fake-timers');
const { bootQuest, settleQuest } = require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PV = require('./pattern-victories.js');
const drive = require('./test-helpers/power-lesson-drive.cjs');
const { bootPowerQuest, settle, startLesson, tapAnswer,
  panelOf, choicesOf, isSong } = drive;
const harness = require('./test-helpers/sing-math-harness.cjs');
const { read, flush, absent, visitSing, songUnits,
  bootEntryCanonical, visitStands, drainSongs, setupInverse } = harness;

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ================= the arithmetic entry visit ================= */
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
  eq(sing.querySelector('use').getAttribute('href'), '#lt-controls-sing-stop',
    'Sing: the stop face while the visit song sounds');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'Sing: the label reads Stop while the visit song sounds');

  /* Tap Sing: the song stops that instant; the face settles. */
  const unit = songUnits(t)[0];
  sing.click();
  await flush();
  eq(unit.source.stopped, true, 'Sing: the tap stops the visit song');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'quiet', 'Sing: the face settles quiet after the stop');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
    'Sing: the label reads Sing again after the stop');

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

/* The two silences on the arithmetic visit (Matt,
 * 2027-01-01): a KID mute (the sound icon tapped in play)
 * leaves the visit Sing standing in its muted face, and
 * its press un-mutes the whole page and sings from the
 * top; a PARENT silence (settings' Allow sound off)
 * retires the control — and the sound icon — entirely,
 * and nothing on the visit sounds. */
async function mathVisitTwoSilences() {
  const t = bootEntryCanonical();
  await visitStands(t);
  await drainSongs(t);
  eq(songUnits(t).length, 1, 'two-silences: the opening song sounds');
  for (let i = 0; i < 60 && t.d.body.dataset.audio !== 'ready'; i++) {
    await t.vt.advance(50); await flush();
  }
  eq(t.d.body.dataset.audio, 'ready', 'two-silences: the sound state settles ready');
  t.d.querySelector('#sound-toggle').click();
  await flush();
  await t.vt.advance(400); await flush();
  const sing = visitSing(t.d);
  ok(!!sing && !absent(sing), 'Sing: a kid mute leaves the visit control standing');
  eq(sing.dataset.singFace, 'muted', 'Sing: the kid-muted visit face is the muted face');
  ok(sing.classList.contains('qc-sing-muted'), 'Sing: the muted rendering stands');
  sing.click();
  await flush();
  for (let i = 0; i < 60 && songUnits(t).length < 2; i++) {
    await t.vt.advance(50); await flush();
  }
  eq(songUnits(t).length, 2, 'Sing: the muted press un-mutes and sings from the top');
  await t.vt.advance(400); await flush();
  eq(sing.dataset.singFace, 'singing', 'Sing: the face sings after the global un-mute');
  eq(t.d.querySelector('#sound-toggle').getAttribute('aria-pressed'), 'true',
    'Sing: the un-mute is global — the sound icon reads on again');
  t.close();
}

async function mathHardSilence() {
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
      const session = freshSession(false);
      session.pattern = PV.createState();
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 0, upper: 20 }, session });
      const key = 'quest-config:/test/:default';
      const cfg = JSON.parse(w.localStorage.getItem(key));
      cfg.soundAllowed = false;
      w.localStorage.setItem(key, JSON.stringify(cfg));
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
  await visitStands(t);
  ok(t.d.body.classList.contains('pattern-entry'),
    'hard silence: the visit still stands, silently');
  for (let i = 0; i < 40; i++) { await t.vt.advance(50); await flush(); }
  eq(songUnits(t).length, 0, 'hard silence: no song sounds on the visit');
  ok(absent(visitSing(t.d)), 'Sing: a parent silence retires the visit control');
  eq(t.d.querySelector('#sound-toggle').hidden, true,
    'hard silence: the sound icon itself is retired');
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
    eq(t.d.querySelector('.qc-sing-celebration'), null,
      'One Sing: no closing-song Sing stands beside the Power pill');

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
  eq(sing.querySelector('use').getAttribute('href'), '#lt-controls-sing-stop',
    'Power: the stop face while the song sounds');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'Power: the label reads Stop while the song sounds');

  /* Press while singing: STOP — the face settles quiet,
   * and no restart follows, however long the old restart
   * window is given. */
  sing.click();
  await t.vt.advance(2000); await flush();
  eq(songEver(), 1, 'Power: a press while singing stops — it never restarts');
  eq(sing.dataset.singFace, 'quiet', 'Power: the face settles quiet after the stop');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
    'Power: the label reads Sing again after the stop');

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
  eq(sing.querySelector('use').getAttribute('href'), '#lt-controls-sing-stop',
    'Inverse: the stop face while the song sounds');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Stop',
    'Inverse: the label reads Stop while the song sounds');
  /* A press while singing stops it — no restart follows. */
  sing.click();
  await flush();
  eq(song.fades.length, 1, 'Inverse: a press while singing fades the song');
  clock.tick(2000);
  await flush();
  eq(song.plays, 1, 'Inverse: the stop never becomes a restart');
  sing.singRefresh();
  eq(sing.dataset.singFace, 'quiet', 'Inverse: the face settles quiet');
  eq(sing.querySelector('.qc-sing-label').textContent, 'Sing',
    'Inverse: the label reads Sing again after the stop');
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
  /* The party seat, re-scoped (Matt, 2027-01-01 15:05 —
   * "Keep it — stop or replay the party song"): the
   * celebration controller seats its Sing ONLY for an
   * owner offering the party replay door (the Solve
   * subject pages' binding). The arithmetic controllers
   * offer none, so no celebration seat stands on their
   * completions — their ONE Sing is the lesson seat. */
  ok(qc.includes('qc-sing-celebration') &&
     qc.includes("typeof hooks.celebrationReplay === 'function'"),
    'Wiring: the celebration seat is gated on the owner\u2019s party replay door (subject pages only)');
  for (const twin of ['addition-quest.js', 'cancellation-quest.js']) {
    ok(!read(twin).includes('celebrationReplay'),
      'Wiring: ' + twin + ' offers no party replay door — no celebration seat, exactly one Sing (the lesson seat)');
  }
  /* Ruling A wiring: the arithmetic keypad's sound-making
   * keys carry the shared sound-tap marker in the static
   * HTML of both twin pages, and the shared transport
   * carries the one un-mute arm. */
  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    const html = read(page);
    ok(html.includes('data-digit="7" data-sound-tap') ||
       html.includes('data-sound-tap data-digit="7"') ||
       /data-digit="7"[^>]*data-sound-tap/.test(html),
      'Wiring: ' + page + ' marks its keypad digits as sound taps');
    ok(/data-digit="ok"[^>]*data-sound-tap/.test(html),
      'Wiring: ' + page + ' marks the keypad OK key as a sound tap');
    ok(!/data-digit="back"[^>]*data-sound-tap/.test(html),
      'Wiring: ' + page + ' leaves the silent Delete key unmarked');
  }
  ok(read('quest-audio.js').includes('unmuteForSoundTap'),
    'Wiring: the shared transport carries the sound-tap un-mute arm');
  ok(read('quest-keypad.js').includes('data-sound-tap'),
    'Wiring: the keypad speaker button is marked at its builder');
}

/* Ruling A on the arithmetic keypad (Matt, Jan 1): under
 * a kid (soft) mute, a tap on a keypad digit — a control
 * that would make noise with sound on — un-mutes the one
 * global sound state and then speaks its digit. Under a
 * parent (hard) silence the same tap produces nothing
 * and un-mutes nothing. Both boots carry the committed
 * 47+26 exercise the celebration drive uses. */
function bootActiveCanonical(hard) {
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
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 10, upper: 50 },
        active: { operation: 'addition', a: 47, b: 26, mode: null } });
      if (hard) {
        const key = 'quest-config:/test/:default';
        const cfg = JSON.parse(w.localStorage.getItem(key));
        cfg.soundAllowed = false;
        w.localStorage.setItem(key, JSON.stringify(cfg));
      }
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
}
async function audioReady(t) {
  for (let i = 0; i < 200 && t.d.body.dataset.audio !== 'ready'; i++) {
    await t.vt.advance(50); await flush();
  }
  eq(t.d.body.dataset.audio, 'ready', 'the page settles its sound state');
}
async function keypadTapUnmuteSoft() {
  const t = bootActiveCanonical(false);
  const doc = t.d;
  await settleQuest(t);
  eq(doc.body.dataset.phase, 'ready', 'Keypad: the seeded exercise stands ready');
  await audioReady(t);
  const toggle = doc.querySelector('#sound-toggle');
  eq(toggle.dataset.soundState, 'ready', 'Keypad: sound stands on');
  toggle.click(); await flush();
  eq(toggle.dataset.soundState, 'off', 'Keypad: the kid mute stands');
  doc.querySelector('#i-know').click(); await flush();
  const digit = doc.querySelector('.keypad-key[data-digit="7"]');
  ok(!!digit, 'Keypad: the digit key stands');
  digit.click();
  await flush();
  await t.vt.advance(300); await flush();
  eq(toggle.dataset.soundState, 'ready',
    'Ruling A: a keypad digit tap under a soft mute un-mutes the global sound state');
  ok(t.pending.some((u) => u.text === 'seven'),
    'Ruling A: the tapped digit speaks its name after the un-mute');
  t.close();
}
async function keypadTapUnmuteHard() {
  const t = bootActiveCanonical(true);
  const doc = t.d;
  await settleQuest(t);
  eq(doc.body.dataset.phase, 'ready', 'Keypad/hard: the seeded exercise stands ready');
  const toggle = doc.querySelector('#sound-toggle');
  ok(toggle.hidden, 'Keypad/hard: the parent silence hides the toggle');
  doc.querySelector('#i-know').click(); await flush();
  doc.querySelector('.keypad-key[data-digit="7"]').click();
  await flush();
  await t.vt.advance(300); await flush();
  ok(!t.pending.some((u) => u.text === 'seven'),
    'Ruling A/hard: the digit tap produces no sound under a parent silence');
  ok(toggle.hidden, 'Ruling A/hard: the tap un-mutes nothing');
  t.close();
}

(async () => {
  wiring();
  await mathVisitSing();
  await mathVisitTwoSilences();
  await mathHardSilence();
  await keypadTapUnmuteSoft();
  await keypadTapUnmuteHard();
  await powerCompletionSing();
  await inverseCompletionSing();
  console.log('sing-control-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
