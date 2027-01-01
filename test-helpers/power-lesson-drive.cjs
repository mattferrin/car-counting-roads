'use strict';
/* The Power lesson drive machinery the power-song suites
 * share (power-song.test.cjs, power-song-dominance.test.cjs):
 * boot a quest page to a due Power lesson on the canonical
 * harness and drive it — start the lesson, tap wrong and
 * correct answers, press Speak at completion — recording
 * every started buffer in `seen` as it drains. One mechanism,
 * both suites: a change to the drive lands in both at once.
 * Assertions inside the drive count through the calling
 * suite's own ok(), bound once via bindOk. */
const assert = require('node:assert/strict');
const { bootQuest } = require('./base.cjs');
const { seedQuest } = require('../quest-test-harness.cjs');
const PV = require('../pattern-victories.js');

let okFn = null;
function bindOk(fn) { okFn = fn; }
function ok(cond, label) { okFn(cond, label); }

/* The four pieces, as (startSample, length) at the mocked
 * 1kHz rate — the declared seconds, exactly. */
const PIECES = {
  'question1:addition': [440, 4820],
  'question2:addition': [5260, 5260],
  'question1:cancellation': [10520, 5260],
  'question2:cancellation': [15780, 5530],
};

function bootPowerQuest(page, op, problem) {
  return bootQuest({
    page, url: 'https://example.org/test/' + page,
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      /* jsdom reports the page hidden (prerender); a song
       * attempt on a hidden page is refused by design, so the
       * drive presents a visible page, as the other song
       * suites do. */
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      for (const id of ['left-grid', 'right-grid']) {
        const el = w.document.getElementById(id);
        if (el) Object.defineProperty(el, 'clientWidth', { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
    },
    seed(w) {
      /* The repo's own lesson-drive seeding (power-flight-
       * freeze): a committed Power obligation in the journey,
       * so the page boots to the banner offering the Power
       * continuation and the lesson starts in-flow. */
      const session = require('../quest-progression.js').freshSession(false);
      session.pattern = PV.createState();
      session.journey = { sessionId: 'seed', nextId: 10, active: null,
        obligation: { kind: 'power', operation: op, problem },
        reservation: null, presentation: null, reservationOperation: null };
      seedQuest(w, { path: '/test/', quest: op,
        range: { lower: 0, upper: 20 }, session });
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
}

/* Advance virtual time, ending every started unit, until the
 * predicate holds; every started buffer-source buffer is
 * recorded in `seen` as it is drained. */
async function settle(t, seen, pred, label) {
  for (let i = 0; i < 600; i++) {
    while (t.pending.length) {
      const unit = t.pending.shift();
      if (unit.source && unit.source.buffer) seen.push(unit.source.buffer);
      if (unit.onend) unit.onend();
    }
    if (pred()) return;
    await t.vt.advance(50);
  }
  assert.fail('drive did not reach: ' + label);
}

const isPiece = (b, slot) => !!b && b._startSample === PIECES[slot][0] &&
  b.length === PIECES[slot][1];
/* Each operation's Speak replay, as (startSample, length)
 * at the mocked 1kHz rate: the operation's own part of the
 * recording — its two pieces back to back (Matt, 2026-12-30:
 * the replay sings only its own operation's verses, never
 * the whole recording). */
const SONGS = {
  addition: [440, 10080],
  cancellation: [10520, 10790],
};
const isSong = (b, op) => !!b && b._startSample === SONGS[op][0] &&
  b.length === SONGS[op][1];
const isMaster = (b) => !!b && b.bytes && b.bytes.path === 'audio/make-a-ten.mp3';
const panelOf = (t) => t.d.querySelector('.power-ten');
const choicesOf = (t) => [...t.d.querySelectorAll('.power-ten-choices button')];

/* Boot to the offered Power continuation and start the
 * lesson. A real session unlocks the audio context with the
 * child's first tap anywhere (the document pointerdown
 * listener); a synthetic .click() fires no pointerdown, so
 * the drive supplies the tap a real session guarantees
 * before the lesson begins. */
async function startLesson(t, seen, op) {
  t.d.body.dispatchEvent(new t.w.MouseEvent('pointerdown', { bubbles: true }));
  await settle(t, seen, () => {
    const next = t.d.querySelector('#new-mystery');
    return next && !next.hidden && !next.disabled &&
      next.dataset.powerNext === 'true';
  }, op + ': the Power continuation is offered');
  t.d.querySelector('#new-mystery').click();
  seen.length = 0;
  await settle(t, seen, () => panelOf(t) && !panelOf(t).hidden &&
      choicesOf(t).length > 0,
    op + ': the due lesson presents its first question');
}

async function tapWrongAnswer(t, seen, plan, op) {
  const wrong = choicesOf(t).find((c) => Number(c.dataset.value) !== plan.distance);
  const heardBefore = seen.length;
  wrong.click();
  await t.vt.advance(300);
  while (t.pending.length) {
    const unit = t.pending.shift();
    if (unit.source && unit.source.buffer) seen.push(unit.source.buffer);
    if (unit.onend) unit.onend();
  }
  ok(seen.slice(heardBefore).every((buf) => !isPiece(buf, 'question1:' + op) && !isMaster(buf)),
    op + ': a wrong tap sings nothing');
}

async function tapAnswer(t, seen, value, label) {
  choicesOf(t).find((c) => Number(c.dataset.value) === value).click();
  await settle(t, seen, () => seen.some((buf) => isPiece(buf, label.slot)),
    label.reached);
}

async function speakAtCompletion(t, seen, op) {
  const speak = t.d.querySelector('.power-ten-speak');
  await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
      speak && !speak.hidden, op + ': the completed lesson offers its song button');
  /* The Sing build (Matt, approved 2026-12-31): the
   * completion pill is the shared Sing component now — the
   * word Sing, the notes icon, the quiet face at rest. */
  ok(speak.textContent.includes('Sing'),
    op + ': the song button carries its Sing label');
  ok(speak.getAttribute('aria-label') === 'Play the Make a Ten song',
    op + ': the song button names the song');
  /* The seat (the layout rule, Matt 2026-12-31): at
   * completion the button sits in the celebration banner's
   * right cluster, immediately BEFORE the banner's Next —
   * the inverse pair's arrangement — and NOT in the lesson
   * panel, where it used to sit apart from the continue
   * control. */
  const banner = t.d.getElementById('celebrate-banner');
  ok(speak.classList.contains('qc-sing'),
    op + ': the song button wears the shared Sing component\'s class');
  ok(!!banner && banner.contains(speak),
    op + ': the song button is seated in the celebration banner');
  ok(!panelOf(t).contains(speak),
    op + ': the song button no longer sits in the lesson panel');
  const nextSibling = speak.nextElementSibling;
  ok(!!nextSibling && (nextSibling.id === 'review-next' || nextSibling.id === 'new-mystery'),
    op + ': the song button stands immediately before the banner\'s Next');
  const songsBefore = seen.filter((b) => isSong(b, op)).length;
  speak.click();
  await settle(t, seen, () => seen.filter((b) => isSong(b, op)).length > songsBefore,
    op + ': the Sing tap starts this operation\'s part of the song');
  ok(true, op + ': the song button sang this operation\'s part of the song — its own verses only');
  /* Leaving the completed lesson: the presented banner's
   * Next starts the follow-up practice, the new-problem draw
   * clears the lesson, and the speak button must be parked
   * out of the shared banner by then — hidden, back in the
   * lesson's title row, never riding the banner into the
   * next view. (The review advance into the pattern view
   * parks it the same way; that call site is source-pinned
   * in power-song.test.cjs.) */
  const next = t.d.getElementById('new-mystery');
  await settle(t, seen, () => banner.classList.contains('show') &&
      next && !next.hidden && !next.disabled,
    op + ': the celebration presents the banner and its Next');
  ok(banner.contains(speak) && !speak.hidden,
    op + ': the speak button is still seated and offered in the presented banner');
  next.click();
  await settle(t, seen, () => speak.hidden,
    op + ': the next problem parks the speak button');
  ok(!banner.contains(speak) &&
      panelOf(t).querySelector('.power-ten-title').contains(speak),
    op + ': the parked speak button is out of the banner, back in the title row');
}

module.exports = { bindOk, PIECES, SONGS, bootPowerQuest, settle, isPiece,
  isSong, isMaster, panelOf, choicesOf, startLesson, tapWrongAnswer,
  tapAnswer, speakAtCompletion };
