'use strict';
/* Power of Ten — the big-10 callout (Matt, 2026-12-31): a
 * fairly large green "10" in the free margin right of the
 * top garage, level with the crack above the focal ten,
 * with two arrows bracketing the focal row's two ends —
 * "that is a 10", named on the board itself.
 *
 * The lifecycle this suite pins, on both operations:
 *   - absent before the ten's moment (question 1 in
 *     addition, the approach in subtraction);
 *   - present from the ten's moment (the completion /
 *     landing beat) through the second question, numeral
 *     right of the board column at the crack above the
 *     focal row, exactly two arrows ending on the focal
 *     rowband's two ends — and on no other row;
 *   - retired at the second answer;
 *   - back at the settle with the outlines — subtraction's
 *     arrows then landing on the opened ten's two clusters
 *     (the grid row and the corridor group);
 *   - a first-ten lesson centres the numeral on its single
 *     row; reduced motion draws the arrows whole (.still);
 *   - document coordinates: a scroll change plus a layout
 *     redraw leaves every coordinate untouched, and the
 *     module registers no scroll listener.
 *
 * Geometry is stubbed at the prototype level (the pattern
 * the quantity suites use, generalised): every .obj glyph,
 * rowband, grid and side reports a fixed DOCUMENT rect,
 * reported viewport-shifted by the suite's scroll offset,
 * exactly as a real browser reports it — so docRect in the
 * panel nets the same document coordinates at any scroll. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const drive = require('./test-helpers/power-lesson-drive.cjs');
drive.bindOk(ok);
const { bootPowerQuest, settle, startLesson, tapAnswer, panelOf } = drive;
const source = readFileSync('power-of-ten.js', 'utf8');

async function tick(t, ms) { for (let i = 0; i < ms; i += 100) await t.vt.advance(100); }

function stubGeometry(t, scroll) {
  const R = (left, top, width, height) => ({ left: left, top: top - scroll.y,
    right: left + width, bottom: top - scroll.y + height,
    width: width, height: height, x: left, y: top - scroll.y });
  const orig = t.w.Element.prototype.getBoundingClientRect;
  t.w.Element.prototype.getBoundingClientRect = function () {
    const el = this;
    const cls = el.classList;
    const obj = cls && cls.contains('obj') ? el
      : (el.parentElement && el.parentElement.classList &&
         el.parentElement.classList.contains('obj') ? el.parentElement : null);
    if (obj) {
      const grid = obj.closest('.grid');
      if (grid) {
        const idx = Array.from(grid.querySelectorAll('.obj')).indexOf(obj);
        const baseTop = grid.id === 'left-grid' ? 200 : 700;
        return R(110 + (idx % 10) * 56, baseTop + 6 + Math.floor(idx / 10) * 60, 44, 30);
      }
      const corridor = obj.closest('.cancel-corridor, .quest-seam');
      if (corridor) {
        const idx = Array.from(corridor.querySelectorAll('.obj')).indexOf(obj);
        return R(300 + idx * 56, 500, 44, 30);
      }
      return R(0, 0, 0, 0);
    }
    if (cls && cls.contains('rowband')) {
      const grid = el.closest('.grid');
      const i = Array.from(grid.querySelectorAll('.rowband')).indexOf(el);
      const baseTop = grid.id === 'left-grid' ? 200 : 700;
      return R(97, baseTop + i * 60, 583, 44);
    }
    if (cls && cls.contains('grid')) {
      return el.id === 'left-grid' ? R(100, 200, 577, 360) : R(100, 700, 577, 200);
    }
    if (cls && cls.contains('side')) return R(80, 180, 640, 740);
    return orig.call(el);
  };
  Object.defineProperty(t.d.documentElement, 'clientWidth',
    { value: 1024, configurable: true });
  Object.defineProperty(t.w, 'scrollY', { configurable: true, get: () => scroll.y });
}

function callout(t) {
  const num = t.d.querySelector('.power-ten-bignum');
  const arrows = Array.from(t.d.querySelectorAll('.power-ten-callout-arrow'));
  const heads = Array.from(t.d.querySelectorAll('.power-ten-callout-head'));
  return { num: num, arrows: arrows, heads: heads,
    ends: arrows.map((p) => {
      const pts = p.getAttribute('d').trim().split(/\s*L\s*/);
      return pts[pts.length - 1];
    }) };
}

async function driveCallout(page, op, problem, opts) {
  const t = bootPowerQuest(page, op, problem);
  const scroll = { y: 0 };
  stubGeometry(t, scroll);
  if (!opts.reduced) {
    t.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  }
  t.w.scrollTo = () => {};
  const seen = [];
  try {
    await startLesson(t, seen, op);
    ok(!callout(t).num, op + ': no callout before the ten\'s moment');
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const spec = t.w.PowerOfTen.plan(op, a, b);
    await tapAnswer(t, seen, spec.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    await settle(t, seen, () => drive.choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    let c = callout(t);
    ok(!!c.num && c.num.textContent === '10',
      op + ': the big 10 stands through the second question');
    ok(c.num.style.left === opts.numLeft && c.num.style.top === opts.numTop,
      op + ': the numeral seats right of the board at the crack (left ' +
        c.num.style.left + ', top ' + c.num.style.top + ')');
    ok(c.arrows.length === 2 && c.heads.length === 2,
      op + ': exactly two arrows with heads bracket the focal row');
    ok(c.ends.indexOf(opts.nearEnd) >= 0 && c.ends.indexOf(opts.farEnd) >= 0,
      op + ': the arrows end on the focal rowband\'s two ends (' +
        c.ends.join(' / ') + ')');
    ok(c.arrows.every((p) => p.getAttribute('class').includes(opts.still ? 'still' : 'draw')),
      op + ': the arrows ' + (opts.still ? 'stand whole under reduced motion' : 'draw on'));
    await finishCallout(t, seen, spec, opts, scroll, c, op);
  } finally { t.close(); }
}

/* Scroll integrity, the second answer's retirement, and
 * the settle return — the back half of every drive. */
async function finishCallout(t, seen, spec, opts, scroll, c, op) {
  const beforeD = c.arrows.map((p) => p.getAttribute('d')).join('|');
  scroll.y = 900;
  t.w.dispatchEvent(new t.w.Event('resize'));
  await tick(t, 120);
  c = callout(t);
  ok(!!c.num && c.num.style.left === opts.numLeft && c.num.style.top === opts.numTop &&
      c.arrows.map((p) => p.getAttribute('d')).join('|') === beforeD,
    op + ': scrolling and redrawing move nothing (document coordinates)');
  scroll.y = 0;
  const btn = drive.choicesOf(t).find((x) =>
    Number(x.dataset.value) === spec.remainder);
  btn.click();
  await tick(t, 800);
  ok(!callout(t).num, op + ': the second answer retires the callout');
  const speak = t.d.querySelector('.power-ten-speak');
  await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
      speak && !speak.hidden, op + ': the lesson completes');
  c = callout(t);
    ok(!!c.num, op + ': the callout stands again at the settle');
    ok(c.arrows.length === opts.settleArrows,
      op + ': the settle draws ' + opts.settleArrows + ' arrows (got ' + c.arrows.length + ')');
    if (opts.corridorEnd) {
      /* The corridor cluster's own completion box encodes
       * its rect (top = the stubbed corridor row at 500,
       * minus the box's 5px pad): the settle arrow must end
       * on that cluster's right tip — box right − pad + 4 —
       * at the corridor row's centre height. */
      const box = Array.from(t.d.querySelectorAll('.power-ten-tenbox'))
        .find((b) => b.style.top === '495px');
      ok(!!box, op + ': the corridor cluster carries its completion box');
      const boxRight = parseFloat(box.style.left) + parseFloat(box.style.width);
      ok(c.ends.indexOf((boxRight - 1) + ' 515') >= 0,
        op + ': a settle arrow lands on the corridor cluster\'s right tip (' +
          c.ends.join(' / ') + ', box right ' + boxRight + ')');
    }
}

(async () => {
  /* 15 + 6 and 25 − 6: the focal row is the second band
   * (top 260..304, crack 252 above it); the board column's
   * right edge is 720, so the numeral seats at 744, top
   * 252 − 33 = 219; band tips at x 683 (near) and 101 (far),
   * centre height 282. */
  const later = { numLeft: '744px', numTop: '219px', nearEnd: '684 282',
    farEnd: '101 282', still: false, settleArrows: 2 };
  await driveCallout('addition-quest.html', 'addition',
    { operation: 'addition', a: 15, b: 6 }, later);
  await driveCallout('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 },
    Object.assign({}, later, { settleArrows: 3, corridorEnd: true }));
  /* 11 − 7, reduced motion: the single ten row (band
   * 200..244, centre 222) — the numeral centres on it. */
  await driveCallout('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 },
    { numLeft: '744px', numTop: '189px', nearEnd: '684 222', farEnd: '101 222',
      still: true, reduced: true, settleArrows: 3, corridorEnd: true });
  ok(!/addEventListener\('scroll'/.test(source),
    'the panel registers no scroll listener (document coordinates only)');
  console.log('power-big-ten: ' + checks + ' checks passed — the big-10 callout brackets the focal ten, on both operations');
})().catch((e) => { console.error(e); process.exit(1); });
