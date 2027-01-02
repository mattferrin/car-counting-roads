'use strict';
/* The celebration scroll guarantee (Matt, 2026-12-30):
 * every time the celebration animation plays, the view
 * scrolls so the celebration is visible and the continue
 * button is obvious. The guarantee lives in ONE helper —
 * QuestCelebration.scrollToCelebration — called exactly
 * once per presentation by the two commit doors:
 * SolveParty.celebrateCommitted (the Solve subject pages:
 * Count, Word, Shapes) and WinSequence.presentRequired
 * (the math quests: Addition, Cancellation). This suite
 * pins the helper's geometry contract and both doors'
 * call contracts.
 *
 * Harness limit, stated plainly: jsdom has no layout, so
 * real viewport geometry cannot be observed here. Geometry
 * is stubbed per element (the counting-alpha convention),
 * window.scrollTo is a recorder, and the guarantee is
 * pinned as a call contract — the right door calls the
 * helper once, at the presentation commit, after staging,
 * and the helper issues the right scroll for the measured
 * span. The page-level fact that every Solve page's
 * celebration flows through exactly one of the two doors
 * is pinned by celebration-sequence.test.cjs (the commit
 * contract) and the twin-parity guard (presentRequired
 * single-source), which stay green. Run with
 * NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const QC = require('./quest-celebration.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stubRect(el, top, bottom) {
  el.getBoundingClientRect = () => ({ top: top, bottom: bottom,
    height: bottom - top, left: 0, right: 300, width: 300,
    x: 0, y: top });
}
function stubViewport(win, scrollY, vh) {
  Object.defineProperty(win, 'scrollY',
    { value: scrollY, configurable: true, writable: true });
  Object.defineProperty(win, 'innerHeight',
    { value: vh, configurable: true, writable: true });
}
function scrollRecorder(win) {
  const calls = [];
  win.scrollTo = (a, b) => {
    calls.push(a && typeof a === 'object'
      ? { top: a.top, behavior: a.behavior }
      : { top: b, behavior: undefined });
  };
  return calls;
}

/* ------------------------------------------------------------------ */
/* Part A — the helper's geometry contract                             */
/* ------------------------------------------------------------------ */
{
  const dom = new JSDOM('<!doctype html><body></body>',
    { url: 'https://localhost/', pretendToBeVisual: true });
  const win = dom.window, doc = win.document;
  const banner = doc.createElement('div');
  const next = doc.createElement('button');
  doc.body.appendChild(banner); doc.body.appendChild(next);
  const calls = scrollRecorder(win);
  stubViewport(win, 0, 700);

  /* Below the fold, span fits: the smallest scroll that
   * brings the whole span in, bottom clear of the pills. */
  stubRect(banner, 900, 1200); stubRect(next, 1150, 1200);
  eq(QC.scrollToCelebration(banner, next, false), true,
    'A1: a below-fold celebration is scrolled to');
  deep(calls, [{ top: 576, behavior: 'smooth' }],
    'A1: dest bottom-aligns the span clear of the pill zone, smooth');

  /* Reduced motion: same destination, instant jump. */
  calls.length = 0;
  eq(QC.scrollToCelebration(banner, next, true), true,
    'A2: reduced motion still scrolls');
  deep(calls, [{ top: 576, behavior: 'auto' }],
    'A2: reduced motion jumps instantly (auto)');

  /* Already fully in view: the guarantee already holds —
   * no scroll is issued. */
  calls.length = 0;
  stubRect(banner, 100, 400); stubRect(next, 350, 400);
  eq(QC.scrollToCelebration(banner, next, false), false,
    'A3: an in-view celebration is left alone');
  deep(calls, [], 'A3: no scroll call when already framed');

  /* Partially above the viewport: scroll up just enough
   * to include the span's top at the margin. */
  calls.length = 0;
  stubViewport(win, 500, 700);
  stubRect(banner, -200, 100); stubRect(next, 60, 100);
  eq(QC.scrollToCelebration(banner, next, false), true,
    'A4: a celebration cut off at the top is scrolled back');
  deep(calls, [{ top: 292, behavior: 'smooth' }],
    'A4: dest puts the span top at the top margin');
  stubViewport(win, 0, 700);

  /* Taller than one viewport: bottom-align, so Next is
   * clear of the pills and the stage rides above it. */
  calls.length = 0;
  stubViewport(win, 0, 400);
  stubRect(banner, 500, 1100); stubRect(next, 1050, 1100);
  eq(QC.scrollToCelebration(banner, next, false), true,
    'A5: an over-tall span is still framed');
  deep(calls, [{ top: 776, behavior: 'smooth' }],
    'A5: dest bottom-aligns the span (Next visible, stage above)');
  stubViewport(win, 0, 700);

  /* A banner with no layout box (hidden) cannot be
   * framed: a measured no-op, never a blind scroll. */
  calls.length = 0;
  stubRect(banner, 0, 0);
  eq(QC.scrollToCelebration(banner, next, false), false,
    'A6: a hidden banner is not scrolled to');
  deep(calls, [], 'A6: no scroll call for an unlaid-out banner');

  /* Next outside the banner, below it: the union of the
   * two boxes is framed (without the union the dest would
   * be 176; framing Next too makes it 236). */
  calls.length = 0;
  stubRect(banner, 650, 800); stubRect(next, 810, 860);
  eq(QC.scrollToCelebration(banner, next, false), true,
    'A7: a Next below the banner is framed with it');
  deep(calls, [{ top: 236, behavior: 'smooth' }],
    'A7: dest covers the banner+Next union');

  /* The reduced-motion reader may be a function (the
   * doors pass theirs); a throwing reader degrades to
   * smooth, never to a broken presentation. */
  calls.length = 0;
  stubRect(banner, 900, 1200);
  eq(QC.scrollToCelebration(banner, null, () => true), true,
    'A8: a function reader is honoured');
  deep(calls, [{ top: 576, behavior: 'auto' }],
    'A8: function reader reporting reduce -> auto');
  calls.length = 0;
  eq(QC.scrollToCelebration(banner, null,
    () => { throw new Error('reader down'); }), true,
    'A9: a throwing reader cannot break the scroll');
  deep(calls, [{ top: 576, behavior: 'smooth' }],
    'A9: the fallback behaviour is smooth');

  eq(QC.scrollToCelebration(null, null, false), false,
    'A10: no banner, no scroll, no throw');
}

/* ------------------------------------------------------------------ */
/* Part B — the Solve door: SolveParty.celebrateCommitted              */
/* ------------------------------------------------------------------ */
/* Part B — the Solve door: SolveParty.celebrateCommitted              */
/* ------------------------------------------------------------------ */
function bootSolveDoor() {
  const dom = new JSDOM('<!doctype html><body></body>',
    { url: 'https://localhost/', runScripts: 'dangerously',
      pretendToBeVisual: true });
  const win = dom.window, doc = win.document;
  win.eval(read('theme-bundle-cars.js'));
  win.eval(read('theme-bundle-mermaids.js'));
  win.eval(read('theme-bundle-shared.js'));
  win.eval(read('theme-runtime.js'));
  win.eval(read('quest-celebration.js'));
  /* The binding is stubbed: these drives pin the DOOR
   * (solve-party.js), not the binding — the real binding's
   * present() unhides the banner and Next synchronously,
   * which the commit's present callback below mirrors. */
  win.WordQuestCelebration = { create: () => ({
    present() {}, cancel() {}, cancelAudio() {}, scopeExercise() {}
  }) };
  win.eval(read('solve-party.js'));
  const banner = doc.createElement('div');
  const cheer = doc.createElement('div');
  const next = doc.createElement('button');
  doc.body.appendChild(banner); doc.body.appendChild(cheer);
  doc.body.appendChild(next);
  const calls = [], events = [];
  win.scrollTo = (a, b) => {
    events.push('scroll');
    calls.push(a && typeof a === 'object'
      ? { top: a.top, behavior: a.behavior }
      : { top: b, behavior: undefined });
  };
  stubViewport(win, 0, 700);
  stubRect(banner, 900, 1200); stubRect(next, 1150, 1200);
  const sp = win.SolveParty.create({ banner: banner, cheer: cheer,
    next: next, soundOn: () => true, stopSpeech: () => {} });
  const commit = (praise) => ({ exerciseId: 't-1', praise: praise,
    present: () => { events.push('present'); } });
  return { win: win, sp: sp, calls: calls, events: events,
    banner: banner, next: next, commit: commit };
}

async function partB1() {
  const d = bootSolveDoor();
  /* A committed answer, celebration below the fold: the
   * door frames it once, after present() stages it. */
  d.sp.celebrateCommitted(d.commit((done) => done(false)));
  deep(d.events, ['present', 'scroll'],
    'B1: the scroll fires at the commit, after present()');
  deep(d.calls, [{ top: 576, behavior: 'smooth' }],
    'B1: one scroll, framing the banner+Next span');

  /* A commit whose celebration is already in view: the
   * door still calls the helper; the helper no-ops. */
  d.events.length = 0; d.calls.length = 0;
  stubRect(d.banner, 100, 400); stubRect(d.next, 350, 400);
  d.sp.celebrateCommitted(d.commit((done) => done(false)));
  deep(d.events, ['present'],
    'B2: in-view commit presents without scrolling');
  deep(d.calls, [], 'B2: no scroll call when already framed');
}

async function partB2() {
  const d = bootSolveDoor();
  /* Reduced motion at the door: the page's own reader
   * (solve-party's matchMedia reader) drives the jump. */
  d.win.matchMedia = () => ({ matches: true });
  d.sp.celebrateCommitted(d.commit((done) => done(false)));
  deep(d.calls, [{ top: 576, behavior: 'auto' }],
    'B3: reduced motion at the Solve door jumps instantly');
  delete d.win.matchMedia;

  /* The bounded fallback (a praise chain that never
   * reports) presents through the same done — and is
   * framed the same way. */
  d.events.length = 0; d.calls.length = 0;
  d.win.SolveParty.COMMIT_BOUND_MS = 25;
  d.sp.celebrateCommitted(d.commit(() => {}));
  await sleep(90);
  deep(d.events, ['present', 'scroll'],
    'B4: the bounded-fallback presentation is framed too');
  eq(d.calls.length, 1, 'B4: exactly one scroll for the fallback commit');
  d.win.SolveParty.COMMIT_BOUND_MS = 20000;
}

/* ------------------------------------------------------------------ */
/* Part C — the math door: WinSequence.presentRequired                 */
/* ------------------------------------------------------------------ */
function bootMathDoor() {
  const dom = new JSDOM('<!doctype html><body></body>',
    { url: 'https://localhost/', pretendToBeVisual: true });
  const win = dom.window, doc = win.document;
  global.window = win;
  global.document = doc;
  win.QuestCelebration = QC;
  const WinSequence = require('./win-sequence.js');
  const banner = doc.createElement('div');
  doc.body.appendChild(banner);
  const calls = [], events = [];
  win.scrollTo = (a, b) => {
    events.push('scroll');
    calls.push(a && typeof a === 'object'
      ? { top: a.top, behavior: a.behavior }
      : { top: b, behavior: undefined });
  };
  stubViewport(win, 0, 700);
  stubRect(banner, 900, 1200);
  function makeWinSeq(opts) {
    const rec = { present: 0, presentRequired: 0, finish: [] };
    const controller = {
      present() { rec.present++; events.push('stage'); },
      presentRequired(info, ack) {
        rec.presentRequired++; events.push('stage');
        ack('presented');
        return Promise.resolve('presented');
      },
      done() { return Promise.resolve('presented'); }
    };
    const ws = WinSequence.create({
      celebration: () => (opts && opts.controllerAbsent ? null : controller),
      celebrateBanner: () => banner,
      powerTen: () => ({ finishPresentation:
        (id, status) => rec.finish.push([id, status]) }),
      theme: () => 'cars',
      reducedMotion: () => !!(opts && opts.reduced)
    });
    return { ws: ws, rec: rec };
  }
  return { win: win, calls: calls, events: events, makeWinSeq: makeWinSeq };
}

async function partC1() {
  const d = bootMathDoor();
  /* Live-win shape (an id, through the controller's
   * required path): staged, then framed, once. */
  let m = d.makeWinSeq();
  const status = await m.ws.presentRequired(
    { id: 'w1', kind: 'ordinary', theme: 'cars' });
  eq(status, 'presented', 'C1: the required presentation settles');
  deep(m.rec.finish, [['w1', 'presented']],
    'C1: the receipt is acknowledged as before');
  deep(d.events, ['stage', 'scroll'],
    'C1: the scroll fires once, after the presentation is staged');
  deep(d.calls, [{ top: 576, behavior: 'smooth' }],
    'C1: the banner span is framed, smooth');

  /* No-id shape (through the controller's plain present):
   * framed the same way. */
  d.events.length = 0; d.calls.length = 0;
  m = d.makeWinSeq();
  await m.ws.presentRequired({ kind: 'ordinary', theme: 'cars' });
  eq(m.rec.present, 1, 'C2: the plain present ran');
  deep(d.events, ['stage', 'scroll'],
    'C2: the no-id presentation is framed once, after staging');
  eq(d.calls.length, 1, 'C2: exactly one scroll');
}

async function partC2() {
  const d = bootMathDoor();
  /* Controller absent, illustrated fallback present: the
   * fallback presents into the banner, and the door
   * frames it too. */
  d.win.CelebrationFallback = { present: () => ({
    promise: Promise.resolve('fallback'), cancel() {} }) };
  let m = d.makeWinSeq({ controllerAbsent: true });
  await m.ws.presentRequired({ id: 'w2', kind: 'ordinary', theme: 'cars' });
  await sleep(0);
  deep(m.rec.finish, [['w2', 'fallback']],
    'C3: the fallback receipt settles as before');
  eq(d.calls.length, 1, 'C3: the fallback presentation is framed once');
  eq(d.calls[0].top, 576, 'C3: the fallback framing targets the banner span');

  /* No controller and no fallback code at all: the
   * no-code failsafe still presents the banner state
   * (showVictory already unhid it), so the door frames
   * it; the bounded receipt still lands. */
  d.events.length = 0; d.calls.length = 0;
  d.win.CelebrationFallback = undefined;
  d.win.QuestCelebration = { scrollToCelebration: QC.scrollToCelebration };
  m = d.makeWinSeq({ controllerAbsent: true });
  await m.ws.presentRequired({ id: 'w3', kind: 'ordinary', theme: 'cars' });
  eq(d.calls.length, 1, 'C4: the failsafe presentation is framed once');
  await sleep(600);
  deep(m.rec.finish, [['w3', 'fallback']],
    'C4: the failsafe receipt lands on its bounded beat');
  d.win.QuestCelebration = QC;

  /* Reduced motion at the math door: the quest's own
   * reader drives the instant jump. */
  d.events.length = 0; d.calls.length = 0;
  m = d.makeWinSeq({ reduced: true });
  await m.ws.presentRequired({ id: 'w4', kind: 'ordinary', theme: 'cars' });
  deep(d.calls, [{ top: 576, behavior: 'auto' }],
    'C5: reduced motion at the math door jumps instantly');
}

(async () => {
  await partB1();
  await partB2();
  await partC1();
  await partC2();
  console.log('celebration-scroll.test.cjs: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
