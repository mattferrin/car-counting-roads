'use strict';
/* Power of Ten — Speak scrolls to the song's stage (Matt,
 * 2026-12-31, Fire tablet): at the end of a lesson the Speak
 * button sits beside Next at the bottom of the page, while
 * the song's show — the dancing cars, the green ten — plays
 * up on the board. Tapping Speak started the song and the
 * dance but never moved the page, so a child scrolled down
 * at Next heard the song and saw none of it.
 *
 * The rule this suite pins: a Speak press that actually
 * starts the song first frames the song's stage — the panel
 * and the focal ten, through the lesson's own frameFocal —
 * once, at the tap (the immediate start and the
 * fade-and-restart path both count; a press that starts
 * nothing never moves the view). The song's choreography
 * is untouched. Driven on both operations with stubbed
 * geometry (the pattern the quantity suites use): the view
 * parked at the bottom, the focal ten up at the top, and
 * the scroll destination asserted against the ten's rect. */
const assert = require('node:assert/strict');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const drive = require('./test-helpers/power-lesson-drive.cjs');
drive.bindOk(ok);
const { bootPowerQuest, settle, startLesson, tapAnswer, panelOf, isSong } = drive;

async function tick(t, ms) { for (let i = 0; i < ms; i += 100) await t.vt.advance(100); }

function stubRect(el, top, bottom) {
  /* The panel measures a car's visible glyph (its first
   * child), not the slot — stub the node rectOf reads. */
  const node = el.classList && el.classList.contains('obj') && el.firstElementChild
    ? el.firstElementChild : el;
  node.getBoundingClientRect = function () {
    return { top: top, bottom: bottom, left: 0, right: 390,
      width: 390, height: bottom - top, x: 0, y: top };
  };
}

/* Park the view at the bottom and lay out the stage: the
 * focal ten (the destination grid's last ten cars — the
 * slice the focal-ten fix established) near the top of the
 * page, the panel far below the fold. Returns the captured
 * scrollTo calls. */
function parkViewAtBottom(t, op, destSel) {
  const scrollCalls = [];
  Object.defineProperty(t.w, 'innerHeight', { value: 800, configurable: true });
  Object.defineProperty(t.w, 'scrollY', { value: 1500, configurable: true });
  t.w.scrollTo = function (opts) { scrollCalls.push(opts); };
  const destCars = Array.from(t.d.querySelectorAll(destSel + ' .obj'));
  const focal = destCars.slice(-10);
  ok(focal.length === 10, op + ': the completed board holds its focal ten');
  focal.forEach((el) => stubRect(el, 100, 160));
  stubRect(panelOf(t), 900, 1400);
  return scrollCalls;
}

async function driveSpeakScroll(page, op, problem, destSel) {
  const t = bootPowerQuest(page, op, problem);
  t.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  t.w.scrollTo = () => {};
  const seen = [];
  try {
    await startLesson(t, seen, op);
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const spec = t.w.PowerOfTen.plan(op, a, b);
    await tapAnswer(t, seen, spec.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    await settle(t, seen, () => drive.choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    await tapAnswer(t, seen, spec.remainder,
      { slot: 'question2:' + op, reached: op + ': the second piece starts' });
    const speak = t.d.querySelector('.power-ten-speak');
    await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
        speak && !speak.hidden, op + ': the completed lesson offers Speak');
    const scrollCalls = parkViewAtBottom(t, op, destSel);

    /* Document coordinates: the ten's glyph at viewport top
     * 100 with the view parked at scrollY 1500 is document
     * 1600; frameFocal's destination is that minus its 10px
     * margin. The panel (document 2400) cannot fit with it,
     * so the focal top wins, as in the lesson's own beats. */
    const songsBefore = seen.filter((x) => isSong(x, op)).length;
    speak.click();
    ok(scrollCalls.length === 1 && scrollCalls[0] &&
        Math.abs(scrollCalls[0].top - 1590) < 2,
      op + ': the Speak tap scrolls once, to the focal ten (dest ' +
        (scrollCalls[0] && scrollCalls[0].top) + ', ten at document 1600 − margin)');
    /* A second press while the song sounds is the Sing
     * STOP: it fades the song, scrolls nothing, and never
     * becomes a restart, however long the old restart
     * window (550ms) is given. A third press, on the quiet
     * face, sings from the top — and that start frames the
     * stage again, exactly one more framing. The song-start
     * evidence is gathered at the end: buffer starts surface
     * in the harness only as virtual time advances. */
    speak.click();
    ok(scrollCalls.length === 1,
      op + ': a stop press does not scroll');
    await tick(t, 700);
    ok(scrollCalls.length === 1,
      op + ': the stop never becomes a restart (no framing follows it)');
    speak.click();
    ok(scrollCalls.length === 2 && Math.abs(scrollCalls[1].top - 1590) < 2,
      op + ': the fresh press frames the stage again when the song restarts from the top');
    /* The first press's song start surfaces in the harness
     * as time advances (the fresh press's song start rides
     * the transport's fade bookkeeping, which the mock clock
     * does not reproduce — its framing above is the pin;
     * that Sing sings at all is power-song's own pin). */
    await settle(t, seen, () => seen.filter((x) => isSong(x, op)).length > songsBefore,
      op + ': the first press sang');
  } finally { t.close(); }
}

(async () => {
  await driveSpeakScroll('addition-quest.html', 'addition',
    { operation: 'addition', a: 15, b: 6 }, '#left-grid');
  await driveSpeakScroll('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 }, '#left-grid');
  console.log('power-speak-scroll: ' + checks + ' checks passed — a song-starting Speak tap frames the focal ten, on both operations');
})().catch((e) => { console.error(e); process.exit(1); });
