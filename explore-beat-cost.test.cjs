'use strict';
/* EXPLORE BEAT COST (Matt's Fire tablet, 2026-12-31): while a
 * move's counting ran, taps and scrolling froze behind it —
 * measured at 6x CPU throttle, every counting beat produced
 * long main-thread tasks (~200ms for a small move, ~1s with
 * 90 cars on the board). The cause was free-play-board's
 * animate(): each beat moved one car but snapshot() ran
 * getBoundingClientRect on EVERY unit on the board (up to
 * ~180), two or three times per beat, so the beat's cost
 * scaled with the whole board instead of the change.
 *
 * The board places every unit at coordinates it computes
 * itself, so snapshot() now DERIVES each unit's viewport
 * rect from its zone's origin plus the box layoutRaw
 * recorded as it placed the unit (verified exact against
 * getBoundingClientRect, <0.01px, in a real browser). This
 * suite pins the contract on the real page stack: during a
 * full move, no unit element is ever measured — the only
 * geometry reads left are the three zone elements — and
 * the move still lands exactly. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootFreePlay } = require('./quest-test-harness.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const boot = (opts = {}) => bootFreePlay(__dirname, opts);

async function driveMove(t) {
  for (let i = 0; i < 400; i++) {
    await t.vt.advance(50); await flush();
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
    if (!t.w.FreePlayView.snapshot().busy && i > 10) return;
  }
  throw new Error('move did not settle within bounded virtual time');
}

(async () => {
  const t = boot(), d = t.d;
  await flush();
  eq(d.querySelector('.equation').getAttribute('aria-label'),
     '10 plus 5 equals 15', 'boot state is 10 + 5');

  /* Count geometry reads on unit elements from here on. Zone
   * elements (the two grids and the corridor) may still be
   * measured — three reads per snapshot is the design. */
  let unitReads = 0;
  const proto = t.w.Element.prototype;
  const orig = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function () {
    if (this.classList && this.classList.contains('obj')) unitReads++;
    return orig.call(this);
  };
  try {
    d.querySelector('[data-action="down"]').click(); await flush();
    await driveMove(t);
  } finally {
    proto.getBoundingClientRect = orig;
  }
  eq(unitReads, 0,
     'no unit element is measured during a full counting move (was: every unit, 2-3x per beat)');
  eq(d.querySelector('.equation').getAttribute('aria-label'),
     '8 plus 7 equals 15', 'the transfer move still lands exactly (10 + 5, down 2 -> 8 + 7)');
  t.close();

  /* The Object.hasOwn hardening (same build, separate commit):
   * free-play-state's can() ran on every refresh including the
   * first, and Object.hasOwn exists only in Chromium 93+ — on
   * an older engine (old Fire-tablet Silk) the controller died
   * mid-boot and the whole page stayed dead. The replacement
   * (hasOwnProperty.call) is universally supported. Pin both
   * halves: the page boots and plays with the API absent, and
   * no shipped script may use the too-new API again. */
  {
    const t2 = boot({ noHasOwn: true }), d2 = t2.d;
    await flush();
    eq(d2.body.hidden, false,
       'no-hasOwn: the page finishes booting with Object.hasOwn absent');
    eq(d2.querySelector('.equation').getAttribute('aria-label'),
       '10 plus 5 equals 15', 'no-hasOwn: boot state is 10 + 5');
    d2.querySelector('[data-action="down"]').click(); await flush();
    await driveMove(t2);
    eq(d2.querySelector('.equation').getAttribute('aria-label'),
       '8 plus 7 equals 15', 'no-hasOwn: a full move still lands exactly');
    t2.close();
    for (const f of fs.readdirSync(__dirname)) {
      if (!f.endsWith('.js') || f.endsWith('.test.cjs')) continue;
      ok(!fs.readFileSync(path.join(__dirname, f), 'utf8').includes('Object.hasOwn('),
         'no shipped script uses Object.hasOwn (too new for old Silk engines): ' + f);
    }
  }
  console.log('explore-beat-cost: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
