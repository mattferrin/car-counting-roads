'use strict';
/* ARRIVAL PHASES (Matt, 2026-12-31) — the F-pins for the
 * arithmetic pages (Addition / Subtraction), REVISED-PREP.md
 * §6. The pattern page is the song's home: the opening song
 * is attempted on pattern visits (entry and post-win) and
 * nowhere else; leaving a visit stops it that instant and
 * deals exactly once, in quiet; a Power lesson entered from
 * a visit presents its first question already open; a
 * resume goes straight to Play. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const H = require('./test-helpers/pattern-rework-helpers.cjs');
const { bootAddition, bootQuest, dumpStorage, driveTo,
  settleQuest, quantities } = require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PV = require('./pattern-victories.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const SONG = 'audio/lets-find-out-why-a-major.mp3';
const songUnits = (t) => t.pending.filter((u) => u.text === SONG);

/* A canonical-audio addition boot with no committed
 * exercise: the entry pattern visit stands. */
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
async function drainSongs(t) {
  for (let i = 0; i < 40 && !songUnits(t).length; i++) {
    await t.vt.advance(50); await flush();
  }
}
/* The entry visit stands at boot (no exercise phase ever
 * settles — settleQuest is for dealt boards). */
async function visitStands(t) {
  for (let i = 0; i < 60 && !t.d.body.classList.contains('pattern-entry'); i++) {
    await t.vt.advance(50); await flush();
  }
}

/* F1 (entry) + F2 + F11: the song sounds on the entry
 * visit; Next stops it that instant; the exercise that
 * deals wears no dance and attempts no second song. */
async function entryVisitSong() {
  const t = bootEntryCanonical();
  await visitStands(t);
  ok(t.d.body.classList.contains('pattern-entry'),
    'F1 entry: the pattern visit stands at boot');
  ok(t.d.body.dataset.phase !== 'ready',
    'F1 entry: no exercise is dealt while the visit stands (the board is the placeholder, unready)');
  await drainSongs(t);
  eq(songUnits(t).length, 1, 'the opening song sounds on the entry visit');
  const unit = songUnits(t)[0];
  t.d.querySelector('#new-mystery').click();
  await flush();
  eq(unit.source.stopped, true, 'F2: Next stops the song that instant');
  ok(!t.d.body.classList.contains('pattern-entry'),
    'the visit is left on Next');
  for (let i = 0; i < 40 && t.d.body.dataset.phase !== 'ready'; i++) {
    await t.vt.advance(50); await flush();
  }
  eq(t.d.body.dataset.phase, 'ready', 'the exercise deals at the exit');
  eq(t.d.querySelector('.equation').classList.contains('eq-dancing'), false,
    'F11: the dealt exercise wears no dance class');
  eq(songUnits(t).filter((u) => u !== unit).length, 0,
    'F11: the deal attempts no opening song of its own');
  t.close();
}

/* F5: the song ending on its own advances nothing — the
 * visit still stands, undealt, until Next. */
async function songEndWaits() {
  const t = bootEntryCanonical();
  await visitStands(t);
  await drainSongs(t);
  eq(songUnits(t).length, 1, 'F5: the song sounds on the visit');
  const unit = songUnits(t)[0];
  if (unit.onend) unit.onend(); // the song ends, on its own
  await t.vt.advance(2000); await flush();
  ok(t.d.body.classList.contains('pattern-entry'),
    'F5: the pattern page still stands after the song ends');
  ok(t.d.body.dataset.phase !== 'ready',
    'F5: no exercise was dealt by the song ending');
  t.close();
}

/* F1 (post-win) + F6 + F10: after a counted win the visit
 * stands with no next exercise shown; Next with no pick
 * settles the visit exactly once and deals exactly the
 * next exercise, once. */
async function postWinVisit() {
  const game = H.boot('addition', { problem: { a: 47, b: 26 } });
  await H.solveByMoves(game);
  await H.toPatternScreen(game);
  ok(game.d.body.classList.contains('pattern-entry'),
    'F1 post-win: the pattern visit stands after the win');
  const before = H.operands(game);
  H.clickNext(game); // no pick
  await H.waitFor(() => !game.d.body.classList.contains('pattern-entry'),
    'the visit is left');
  const after = H.operands(game);
  ok(after[0] !== 0 || after[1] !== 0, 'F6: Next with no pick still begins');
  /* Exactly once: a second Next belongs to the new
   * exercise's own life — the dealt operands do not change
   * again without a win. */
  const dealt = H.operands(game).join('+');
  await game.vt.advance(300);
  eq(H.operands(game).join('+'), dealt,
    'F10: the exit dealt exactly once — the operands are stable');
  game.close();
}

/* F4: a Power lesson entered from a pattern visit presents
 * its first question ALREADY OPEN — choices standing with
 * no time passing and no further tap. The control half: the
 * same lesson reached with no visit in front (a boot
 * obligation) keeps its establish beat — choices arrive
 * only after it. */
async function powerQ1Open() {
  /* The pattern-power boot recipe (that suite's pin A):
   * a seeded ordinary exercise whose win makes the lesson
   * due — pattern step first, then the lesson. */
  const t = bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    matchMediaMatches: true,
    audio: 'canonical',
    setup(w) {
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      w.__questProfile = 'default';
    },
    seed(w) {
      const session = freshSession(false);
      session.pattern = PV.createState();
      session.dueIn = 1; // the first win makes the lesson due
      session.sincePower = 99;
      session.journey = { sessionId: 'seed', nextId: 10,
        active: { id: 'seed:1', kind: 'ordinary', operation: 'addition',
          a: 47, b: 26, mode: 'normal',
          range: { lower: 0, upper: 100 }, choice: null, assisted: false },
        obligation: null, reservation: null, presentation: null,
        reservationOperation: null };
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 0, upper: 100 }, session });
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
  const d = t.d;
  await driveTo(t, 'ready');
  d.querySelector('#i-know').click(); await flush();
  for (const digit of '73') {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click(); await flush();
  await driveTo(t, 'complete');
  for (let i = 0; i < 60 && !(d.querySelector('#review-next') &&
      !d.querySelector('#review-next').hidden && !d.querySelector('#review-next').disabled); i++) await t.vt.advance(50), await flush();
  d.querySelector('#review-next').click(); await flush();
  for (let i = 0; i < 60 && !d.body.classList.contains('pattern-entry'); i++) await t.vt.advance(50), await flush();
  ok(d.body.classList.contains('pattern-entry'),
    'F4: the pattern visit stands between the win and the lesson');
  ok(!d.body.classList.contains('power-ten-playing'),
    'F4: no lesson stands during Pick');
  d.querySelector('#new-mystery').click(); await flush();
  /* Leaving the visit may stand the Power continuation
   * banner first; accepting it is the same door's second
   * half, not a middle button of the lesson itself. */
  const banner = d.querySelector('#new-mystery');
  if (banner && !banner.hidden && banner.dataset.powerNext === 'true') {
    banner.click(); await flush();
  }
  const choices = d.querySelectorAll('.power-ten-choices button');
  ok(d.body.classList.contains('power-ten-playing'),
    'F4: the lesson panel stands at the visit exit');
  eq(choices.length, 3,
    'F4: Q1 choices are standing at first appearance — no middle door, no wait');
  t.close();

  const { bootPowerQuest, settle } =
    require('./test-helpers/power-lesson-drive.cjs');
  const ctl = bootPowerQuest('addition-quest.html', 'addition', { a: 47, b: 26 });
  ctl.d.body.dispatchEvent(new ctl.w.MouseEvent('pointerdown', { bubbles: true }));
  await settle(ctl, [], () => {
    const b = ctl.d.querySelector('#new-mystery');
    return b && !b.hidden && !b.disabled && b.dataset.powerNext === 'true';
  }, 'the continuation banner stands');
  ctl.d.querySelector('#new-mystery').click();
  await flush();
  eq(ctl.d.querySelectorAll('.power-ten-choices button').length, 0,
    'F4 control: with no visit in front, the lesson keeps its establish beat');
  ctl.close();
}

/* F7: resuming a half-finished exercise — no song attempt,
 * no pattern visit, the board exactly as left, straight to
 * Play. */
async function resumeStraightToPlay() {
  const t1 = bootAddition(47, 26, null);
  await settleQuest(t1);
  const btn = [...t1.w.document.querySelectorAll('.choice-btn')]
    .find((b) => b.dataset.choiceK === '10');
  ok(btn, 'F7 setup: a 10 move is offered');
  btn.click();
  await driveTo(t1, 'ready');
  const snap = dumpStorage(t1.w);
  t1.close();
  const t2 = bootAddition(47, 26, snap);
  await settleQuest(t2);
  await t2.vt.advance(500); await flush();
  eq(t2.d.body.classList.contains('pattern-entry'), false,
    'F7: no pattern visit stands over a resume');
  eq(songUnits(t2).length, 0, 'F7: no song is attempted on a resume');
  const q = quantities(t2);
  eq(q.left, 57, 'F7: the board is intact (57)');
  eq(q.right, 16, 'F7: the board is intact (16)');
  t2.close();
}

/* A PICK STOPS THE SONG (Matt, 2026-12-31, the visit
 * follow-up): a pattern pick is the visit's quiet signal —
 * the child needs a way to stop the music that is not
 * muting the whole app, and a pick is a tap she knows she
 * can undo. The pick stops the visit's song in the shared
 * visit machinery (power-of-ten's pick handler); unpicking
 * does not restart it, and no second pick revives it —
 * the song never resumes on that visit. (Device report:
 * before this rule the arithmetic pages' tap-to-end fade
 * exempted pattern-entry taps wholesale, so a pick left
 * the music playing.) */
async function pickStopsSong() {
  const t = bootEntryCanonical();
  await visitStands(t);
  await drainSongs(t);
  eq(songUnits(t).length, 1, 'pick setup: the song sounds on the entry visit');
  const unit = songUnits(t)[0];
  for (let i = 0; i < 60 && !t.d.querySelector('.pattern-play-choice'); i++) {
    await t.vt.advance(50); await flush();
  }
  ok(!!t.d.querySelector('.pattern-play-choice'),
    'pick setup: the palette stands on the visit');
  t.d.querySelector('.pattern-play-choice').click();
  await flush();
  eq(unit.source.stopped, true, 'a pattern pick stops the visit song');
  await t.vt.advance(1000); await flush();
  eq(songUnits(t).length, 1, 'the song does not resume after the pick');
  const undo = t.d.querySelector('.pattern-play-undo');
  ok(!!undo, 'pick setup: the Undo button stands after a pick');
  undo.click();
  await flush();
  await t.vt.advance(500); await flush();
  eq(songUnits(t).length, 1, 'unpicking does not restart the song');
  const repick = t.d.querySelector('.pattern-play-choice');
  ok(!!repick, 'pick setup: the palette returns after the unpick');
  repick.click();
  await flush();
  await t.vt.advance(500); await flush();
  eq(songUnits(t).length, 1, 'a second pick does not revive the song');
  t.close();
}

(async () => {
  await entryVisitSong();
  await songEndWaits();
  await postWinVisit();
  await powerQ1Open();
  await resumeStraightToPlay();
  await pickStopsSong();
  console.log('arrival-phases-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
