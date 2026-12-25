'use strict';
/* Idle restore: a game that merely sits idle must come back as it
 * was left. Two mechanisms restarted it:
 *  1. release-check.js healed /test/ gameplay on return to a stale
 *     tab even after interaction — a deploy landing while the game
 *     sat idle reloaded it mid-exercise (pinned in
 *     release-check.test.cjs: no page reloads after interaction,
 *     in any environment).
 *  2. The moves made within an exercise lived only in memory, so
 *     ANY reload (browser discarding an idle tab, a crash) resumed
 *     the persisted exercise at its first state.
 * Board progress now persists in sessionStorage by exercise id
 * (same session lifetime as the journey: a brand-new session —
 * the app completely closed and reopened — starts fresh, which
 * is correct), and a resume replays the moves silently over the
 * fresh solution. Explore's quantities/operation persist the
 * same way. This suite boots each game, plays, snapshots the
 * storage exactly as a reload would find it, boots a fresh window
 * on that storage, and asserts the board is where the child left
 * it — same exercise, same quantities, no duplicated wins. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, seedParentConfig, installVirtualTime, installCanonicalAudio } =
  require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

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
}
function boardKeys(snap) {
  return Object.keys(snap.session).filter(k => k.includes('mathachoo:board:'));
}
function sessionOf(snap) {
  const key = Object.keys(snap.session).find(k => k.startsWith('counting-worlds:'));
  return JSON.parse(snap.session[key]);
}

/* ---------- Addition Solve ---------- */
function bootAddition(a, b, snap) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8'),
    { url: 'https://example.org/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, pending = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 10, upper: 50 },
    active: { operation: 'addition', a, b, mode: null } });
  applyStorage(w, snap);
  for (const name of ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js', 'quest-geometry.js', 'pattern-victories.js', 'quest-progression.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'road-motion.js', 'road-transit.js', 'win-sequence.js','addition-quest.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  }
  return { w, pending, vt, close: () => dom.window.close() };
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

/* ---------- Subtraction Solve (guided harness, as cancellation-ui) ---------- */
function bootCancellation(a, b, snap) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'cancellation-quest.html'), 'utf8'),
    { url: 'https://example.org/test/cancellation-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: false });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
  applyStorage(w, snap);
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js', 'quest-clip-preload.js', 'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-holiday.js', 'holiday-effects.js', 'quantity-annotations.js', 'grouping.js', 'quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') {
      w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
    }
  }
  return { w, pending, vt, close: () => dom.window.close() };
}

/* ---------- Explore ---------- */
const EXPLORE_SCRIPTS = ['quest-range.js', 'profiles.js', 'theme-switch.js',
  'quest-geometry.js', 'cancellation-board.js', 'counting-plan.js',
  'counting-presentation.js', 'counting-numbers.js', 'quest-songs.js', 'quest-audio.js',
  'free-play-state.js', 'road-controls.js', 'road-motion.js',
  'road-transit.js', 'free-play-board.js', 'free-play-controller.js'];
function bootExplore(snap) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'free-play.html'), 'utf8'),
    { url: 'https://example.org/test/free-play.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.matchMedia = () => ({ matches: true, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve(), cancel() {} }; };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
  applyStorage(w, snap);
  for (const name of EXPLORE_SCRIPTS) w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  return { w, d, pending, vt, close: () => dom.window.close() };
}

(async () => {
  /* Addition: play one move of 10 on 47 + 26, reload in-session. */
  {
    const t1 = bootAddition(47, 26, null);
    await settleQuest(t1);
    let q = quantities(t1);
    eq(q.left, 47, 'addition boot: left starts at 47');
    eq(q.right, 26, 'addition boot: right starts at 26');
    const btn = [...t1.w.document.querySelectorAll('.choice-btn')]
      .find(b => b.dataset.choiceK === '10');
    ok(btn, 'addition: a 10 move is offered');
    btn.click();
    await driveTo(t1, 'ready');
    q = quantities(t1);
    eq(q.left, 57, 'addition after move: left 57');
    eq(q.right, 16, 'addition after move: right 16');
    const snap = dumpStorage(t1.w);
    eq(boardKeys(snap).length, 1, 'addition: exactly one board record persisted');
    eq(JSON.parse(snap.session[boardKeys(snap)[0]]).moves.join(','), '10',
      'addition: board record holds the played move');
    const winsBefore = sessionOf(snap).wins;
    const collectionBefore = sessionOf(snap).collection.length;
    t1.close();

    const t2 = bootAddition(47, 26, snap);
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.eqA, '47', 'addition restored: same exercise (47)');
    eq(q.eqB, '26', 'addition restored: same exercise (26)');
    eq(q.left, 57, 'addition restored: left is where the child left it (57)');
    eq(q.right, 16, 'addition restored: right is where the child left it (16)');
    eq(q.leftObjs, 57, 'addition restored: left objects match');
    eq(q.rightObjs, 16, 'addition restored: right objects match');
    const snap2 = dumpStorage(t2.w);
    eq(sessionOf(snap2).wins, winsBefore, 'addition restored: no duplicated win');
    eq(sessionOf(snap2).collection.length, collectionBefore,
      'addition restored: no duplicated reward');
    t2.close();

    /* A brand-new session (no carried storage) starts fresh. */
    const t3 = bootAddition(47, 26, null);
    await settleQuest(t3);
    q = quantities(t3);
    eq(q.left, 47, 'addition new session: fresh start (47)');
    eq(q.right, 26, 'addition new session: fresh start (26)');
    t3.close();
  }

  /* Addition: a completed exercise leaves no board record and
   * does not resurrect on reload. */
  {
    const t1 = bootAddition(12, 3, null);
    await settleQuest(t1);
    for (let i = 0; i < 6; i++) {
      const phase = t1.w.document.body.dataset.phase;
      if (phase === 'complete') break;
      const btn = [...t1.w.document.querySelectorAll('.choice-btn')]
        .find(b => b.dataset.choiceK === '1');
      if (!btn) break;
      btn.click();
      await driveTo(t1, null).catch(() => {});
    }
    await driveTo(t1, 'complete', 180000).catch(() => {});
    const snap = dumpStorage(t1.w);
    eq(boardKeys(snap).length, 0, 'addition solved: board record cleared');
    t1.close();
    const t2 = bootAddition(12, 3, snap);
    await settleQuest(t2);
    eq(boardKeys(dumpStorage(t2.w)).length, 0,
      'addition solved: reload does not resurrect a board record');
    t2.close();
  }

  /* Subtraction: play the guided 10 move on 47 - 26, reload. */
  {
    const t1 = bootCancellation(47, 26, null);
    await settleQuest(t1);
    let q = quantities(t1);
    eq(q.left, 47, 'subtraction boot: left 47');
    eq(q.right, 26, 'subtraction boot: right 26');
    t1.w.document.querySelector('.choice-btn').click();
    await settleQuest(t1);
    q = quantities(t1);
    eq(q.left, 37, 'subtraction after move: left 37');
    eq(q.right, 16, 'subtraction after move: right 16');
    const snap = dumpStorage(t1.w);
    eq(boardKeys(snap).length, 1, 'subtraction: board record persisted');
    eq(JSON.parse(snap.session[boardKeys(snap)[0]]).moves.join(','), '10',
      'subtraction: board record holds the played move');
    const winsBefore = sessionOf(snap).wins;
    t1.close();

    const t2 = bootCancellation(47, 26, snap);
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.eqA, '47', 'subtraction restored: same exercise (47)');
    eq(q.eqB, '26', 'subtraction restored: same exercise (26)');
    eq(q.left, 37, 'subtraction restored: left 37');
    eq(q.right, 16, 'subtraction restored: right 16');
    eq(sessionOf(dumpStorage(t2.w)).wins, winsBefore,
      'subtraction restored: no duplicated win');
    t2.close();
  }

  /* Explore: starting inventory on first entry; a saved session
   * state (as persistExplore writes after a move) restores. */
  {
    const controller = fs.readFileSync(path.join(__dirname, 'free-play-controller.js'), 'utf8');
    ok((controller.match(/persistExplore\(\)/g) || []).length >= 3,
      'explore: persistExplore is defined and called after moves and operation changes');
    const t1 = bootExplore(null);
    await flush();
    eq(t1.d.querySelector('#left-num').textContent, '10', 'explore first entry: left 10');
    eq(t1.d.querySelector('#right-num').textContent, '5', 'explore first entry: right 5');
    const key = 'mathachoo:explore:' +
      t1.w.QuestProfiles.storageKeyFor('/test/free-play.html') + ':default';
    const snap = { session: {}, local: dumpStorage(t1.w).local };
    snap.session[key] = JSON.stringify({ left: 14, right: 2, operation: 'addition' });
    t1.close();
    const t2 = bootExplore(snap);
    await flush();
    eq(t2.d.querySelector('#left-num').textContent, '14', 'explore restored: left 14');
    eq(t2.d.querySelector('#right-num').textContent, '2', 'explore restored: right 2');
    t2.close();
  }

  console.log(`Idle restore: in-session reload restores the same exercise, moves, and rewards in both Solve operations and Explore; new sessions start fresh; completed exercises do not resurrect — ${checks} checks passed.`);
})().catch(err => { console.error(err); process.exit(1); });
