'use strict';
/* Shared boot/base helper for the restore suites (idle-restore and
 * durable-restore) — the single source for the harness code those
 * two suites used to copy verbatim:
 *
 *   read                     repo-root-relative file read
 *   flush / tick             real-event-loop yields; the depth is an
 *                            explicit parameter (default 12, the
 *                            depth both suites always used)
 *   createCounters           ok/eq assertion counters
 *   dumpStorage/applyStorage session+local snapshot and restore;
 *                            applyStorage honours snap.wipe (a
 *                            discarded tab: apply, then clear the
 *                            session store) — idle snapshots never
 *                            set wipe, so their behaviour is the
 *                            plain apply both suites had
 *   wiped                    snapshot reduced to its durable
 *                            (localStorage) half, marked for wipe
 *   sessionOf                journey session lookup, with the
 *                            inverse-pair scope as a parameter
 *   bootQuest                the one JSDOM boot: every difference
 *                            between the games is a declared
 *                            parameter (page, url, pretendToBeVisual,
 *                            viewport, matchMedia, animate variant,
 *                            readyState configurability, setup hook,
 *                            seed hook, storage snapshot, and the
 *                            script mode below)
 *   bootAddition / bootCancellation / bootExplore
 *                            the three boots both suites shared,
 *                            expressed once via bootQuest
 *   driveTo / settleQuest / quantities
 *                            the shared quest driving and board read
 *
 * Audio is declared, not improvised: audio:'canonical' is the only
 * supported mode, and every boot — Addition included — installs
 * installCanonicalAudio from quest-test-harness.cjs. (The copied
 * bootAddition used to install its own device-speech stub while the
 * copied bootCancellation used canonical audio; there is one audio
 * harness now.) Script loading is likewise declared per boot:
 *   scripts: { mode:'list', list }     evaluate exactly these files
 *   scripts: { mode:'document',
 *              exclude }               evaluate the page's own
 *                                      script[src] set minus these
 * quest-test-harness.cjs is untouched: seeding, virtual time and
 * canonical audio still live there and are consumed, not copied. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, seedParentConfig, installVirtualTime, installCanonicalAudio } =
  require('../quest-test-harness.cjs');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

async function flush(depth = 12) {
  for (let i = 0; i < depth; i++) await new Promise(setImmediate);
}
const tick = flush;

function createCounters() {
  let checks = 0;
  const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
  const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
  return { ok, eq, get checks() { return checks; } };
}

function dumpStorage(w) {
  const snap = { session: {}, local: {} };
  for (let i = 0; i < w.sessionStorage.length; i++) {
    const k = w.sessionStorage.key(i); snap.session[k] = w.sessionStorage.getItem(k);
  }
  for (let i = 0; i < w.localStorage.length; i++) {
    const k = w.localStorage.key(i); snap.local[k] = w.localStorage.getItem(k);
  }
  return snap;
}
function applyStorage(w, snap) {
  if (!snap) return;
  for (const [k, v] of Object.entries(snap.local)) w.localStorage.setItem(k, v);
  for (const [k, v] of Object.entries(snap.session)) w.sessionStorage.setItem(k, v);
  /* A discarded tab loses the whole session and nothing else:
   * the reboot must live on the durable records alone. */
  if (snap.wipe) w.sessionStorage.clear();
}
function wiped(snap) { return { session: {}, local: snap.local, wipe: true }; }

function sessionOf(snap, inverse) {
  const suffix = inverse ? ':inverse' : '';
  const key = Object.keys(snap.session).find(k =>
    k.startsWith('counting-worlds:') && k.endsWith(suffix) &&
    (inverse || !k.endsWith(':inverse')));
  return key ? JSON.parse(snap.session[key]) : null;
}

/* The script sets / exclusions the shared boots are declared with. */
const ADDITION_SCRIPTS = ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js', 'quest-geometry.js', 'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'road-motion.js', 'road-transit.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', 'addition-quest.js'];
const EXPLORE_SCRIPTS = ['quest-range.js', 'profiles.js', 'theme-switch.js',
  'quest-geometry.js', 'cancellation-board.js', 'counting-plan.js',
  'counting-presentation.js', 'counting-numbers.js', 'quest-songs.js', 'quest-audio.js',
  'free-play-state.js', 'road-controls.js', 'road-motion.js',
  'road-transit.js', 'free-play-board.js', 'free-play-controller.js'];
const DOCUMENT_SCRIPT_EXCLUSIONS = ['release-check.js', 'quest-clip-preload.js', 'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-holiday.js', 'holiday-effects.js', 'quantity-annotations.js', 'grouping.js', 'quest-grouping.js'];

function bootQuest(opts) {
  if (opts.audio !== 'canonical') {
    throw new Error("bootQuest: audio must be declared as 'canonical'");
  }
  if (!opts.scripts || !['list', 'document'].includes(opts.scripts.mode)) {
    throw new Error("bootQuest: scripts.mode must be 'list' or 'document'");
  }
  const dom = new JSDOM(read(opts.page), {
    url: opts.url, runScripts: 'outside-only',
    pretendToBeVisual: !!opts.pretendToBeVisual,
  });
  const w = dom.window, pending = [];
  Object.defineProperty(w.document, 'readyState',
    { value: 'complete', configurable: !!opts.readyStateConfigurable });
  if (opts.viewport) {
    Object.defineProperty(w, 'innerWidth', { value: opts.viewport.width, configurable: true });
    Object.defineProperty(w, 'innerHeight', { value: opts.viewport.height, configurable: true });
  }
  w.matchMedia = opts.matchMediaListeners
    ? () => ({ matches: opts.matchMediaMatches, addEventListener() {}, addListener() {} })
    : () => ({ matches: opts.matchMediaMatches });
  w.HTMLElement.prototype.animate = opts.animateCancel
    ? function () { return { finished: Promise.resolve(), cancel() {} }; }
    : function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  if (opts.setup) opts.setup(w);
  if (opts.seed) opts.seed(w);
  applyStorage(w, opts.storage);
  if (opts.scripts.mode === 'list') {
    for (const name of opts.scripts.list) w.eval(read(name));
  } else {
    for (const script of w.document.querySelectorAll('script[src]')) {
      const filename = new URL(script.src).pathname.split('/').pop();
      if (!opts.scripts.exclude.includes(filename)) w.eval(read(filename));
    }
  }
  return { w, d: w.document, pending, vt, close: () => dom.window.close() };
}

function bootAddition(a, b, snap) {
  return bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      for (const id of ['left-grid', 'right-grid']) {
        Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
    },
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 10, upper: 50 },
        active: { operation: 'addition', a, b, mode: null } });
    },
    storage: snap,
    scripts: { mode: 'list', list: ADDITION_SCRIPTS },
  });
}

function bootCancellation(a, b, snap) {
  return bootQuest({
    page: 'cancellation-quest.html',
    url: 'https://example.org/test/cancellation-quest.html?theme=cars',
    pretendToBeVisual: true,
    matchMediaMatches: false,
    audio: 'canonical',
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
        independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
    },
    storage: snap,
    scripts: { mode: 'document',
      exclude: [...DOCUMENT_SCRIPT_EXCLUSIONS, 'strategic-moves.js'] },
  });
}

function bootExplore(snap) {
  return bootQuest({
    page: 'free-play.html',
    url: 'https://example.org/test/free-play.html',
    readyStateConfigurable: true,
    matchMediaMatches: true,
    matchMediaListeners: true,
    animateCancel: true,
    audio: 'canonical',
    seed(w) {
      seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
    },
    storage: snap,
    scripts: { mode: 'list', list: EXPLORE_SCRIPTS },
  });
}

async function driveTo(t, want, maxMs = 120000) {
  for (let elapsed = 0; elapsed < maxMs; elapsed += 100) {
    await t.vt.advance(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await flush();
    const phase = t.w.document.body.dataset.phase;
    if (want ? phase === want : (phase === 'ready' || phase === 'complete')) return phase;
  }
  throw new Error('Quest failed to settle: ' + t.w.document.body.dataset.phase);
}
async function settleQuest(t) {
  for (let i = 0; i < 4000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift();
    if (u) u.onend();
    await t.vt.advance(100);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase), 'quest settles');
}
function quantities(t) {
  const d = t.w.document;
  return {
    left: Number(d.querySelector('#left-num').textContent),
    right: Number(d.querySelector('#right-num').textContent),
    leftObjs: d.querySelectorAll('#left-grid .obj').length,
    rightObjs: d.querySelectorAll('#right-grid .obj').length,
    eqA: d.querySelector('#eq-a').textContent,
    eqB: d.querySelector('#eq-b').textContent,
  };
}

module.exports = { read, flush, tick, createCounters,
  dumpStorage, applyStorage, wiped, sessionOf,
  ADDITION_SCRIPTS, EXPLORE_SCRIPTS, DOCUMENT_SCRIPT_EXCLUSIONS,
  bootQuest, bootAddition, bootCancellation, bootExplore,
  driveTo, settleQuest, quantities };
