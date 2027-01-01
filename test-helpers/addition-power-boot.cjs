'use strict';
/* The addition-quest Power boot the pattern Power suites
 * share (pattern-power.test.cjs, pattern-power-strip
 * .test.cjs): boot the real addition-quest stack with a
 * seeded journey and a fresh pattern state, virtual time
 * at production durations, canonical recorded audio, per
 * TESTING.md — plus the drive that advances virtual time
 * until a page predicate holds. One mechanism, both
 * suites: a change to the boot or the drive lands in both
 * at once (the hygiene gate's duplication rule). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PV = require('../pattern-victories.js');
const { freshSession } = require('../quest-progression.js');
const { seedQuest, installVirtualTime, installCanonicalAudio } =
  require('../quest-test-harness.cjs');

const ROOT = path.join(__dirname, '..');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

function bootAdditionPowerQuest(decorate) {
  const html = fs.readFileSync(path.join(ROOT, 'addition-quest.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  /* jsdom's window.scrollTo exists but reports Not
   * implemented; browsers implement it and the app calls
   * it legitimately during play — stub it, as the suite
   * helpers do, rather than widening the error-capture
   * allowlist (a scripts/ change, which selects FULL). */
  w.scrollTo = () => {};
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  /* jsdom rects are zero; the receipt's visible beat needs
   * the celebration stage to read as on-screen, as on a
   * device (the celebration-next-at-start boot's mock). */
  const zeroRect = w.HTMLElement.prototype.getBoundingClientRect;
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.classList && this.classList.contains('qc-stage')
      ? { x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 200,
          width: 320, height: 200 }
      : zeroRect.call(this);
  };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {}, finish() {} };
  };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  const session = freshSession();
  session.pattern = PV.createState();
  session.dueIn = 99; session.sincePower = 99;
  session.journey = { sessionId: 'seed', nextId: 10, active: null,
    obligation: null, reservation: null, presentation: null,
    reservationOperation: null };
  if (decorate) decorate(session);
  /* Range 0-100, as in power-flight-freeze: a Power pair
   * needs a single-digit operand, which a two-digit lower
   * bound would rule out of the configured range entirely
   * (the lesson would defer, by design). */
  seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 0, upper: 100 }, session });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js')
      w.eval(fs.readFileSync(path.join(ROOT, filename), 'utf8'));
  }
  return { dom, w, d, pending, vt, close: () => dom.window.close() };
}

async function drivePowerLesson(t, pred, label, budgetMs = 120000) {
  let elapsed = 0;
  while (!pred()) {
    if (elapsed >= budgetMs)
      assert.fail('did not reach expected state: ' + label +
        ` after ${elapsed} virtual ms (phase=${t.d.body.dataset.phase})`);
    await t.vt.advance(50); elapsed += 50;
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
  return elapsed;
}

module.exports = { bootAdditionPowerQuest, drivePowerLesson };
