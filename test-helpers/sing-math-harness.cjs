'use strict';
/* Shared drivers and probes for the arithmetic Sing suites
 * (sing-control-math.test.cjs, sing-one-sing-math.test.cjs):
 * the canonical entry boot, the visit-standing wait, the
 * inverse pair's bare-page setup and the face probes — one
 * source, so a change lands in every arithmetic Sing suite
 * at the same time (the sing-suite-helpers.cjs pattern). */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { bootQuest } = require('./base.cjs');
const { seedQuest } = require('../quest-test-harness.cjs');
const { freshSession } = require('../quest-progression.js');
const PV = require('../pattern-victories.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const absent = (btn) => !btn || btn.classList.contains('qc-sing-absent');
const visitSing = (doc) => doc.querySelector('.qc-sing.visit-sing');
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
/* The committed-exercise boot (47+26 standing ready),
 * shared by the keypad and celebration-seat suites;
 * `hard` writes the parent silence into the stored
 * configuration before the page reads it. */
function bootActiveWin(hard) {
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
function setupInverse(p) {
  const { window } = new JSDOM(read(p.includes('addition')
    ? 'addition-quest.html' : 'cancellation-quest.html'), {
    url: 'https://mathachoo.com' + p, runScripts: 'outside-only',
    pretendToBeVisual: true });
  window.scrollTo = () => {}; /* jsdom: not implemented */
  window.QuestGeometry = require('../quest-geometry.js');
  window.QuestRange = require('../quest-range.js');
  window.CountingPlan = require('../counting-plan.js');
  window.CountingPresentation = require('../counting-presentation.js');
  window.QuestProfiles = require('../profiles.js');
  /* The page's own sprite scripts (deferred on the real
   * page): buildSing's icon html comes from them, and the
   * face pins below read the <use> they make possible. */
  window.eval(read('little-treasures-registry.js'));
  window.eval(read('little-treasures-controls.js'));
  window.eval(read('theme-bundle-cars.js'));
  window.eval(read('theme-bundle-mermaids.js'));
  window.eval(read('theme-bundle-shared.js'));
  window.eval(read('theme-runtime.js'));
  window.eval(read('quest-celebration.js'));
  window.eval(read('arrow-render.js'));
  window.eval(read('inverse-quest.js'));
  return window;
}

module.exports = { read, flush, absent, visitSing, SONG, songUnits,
  bootEntryCanonical, bootActiveWin, visitStands, drainSongs, setupInverse };
