'use strict';
/* Durable restore: a game left open must survive the tab itself.
 *
 * Device report (2026-12-24): an inverse exercise left open —
 * never closed — was gone on return; the child landed on the
 * landing page. Root cause: everything the earlier returns
 * relied on lived in sessionStorage (the quest journey in
 * power-of-ten.js, the board/attempt records in the Solve
 * controllers, the entered marker's journey repair in
 * adult-nav.js), and iOS discards a backgrounded tab wholesale,
 * session storage included. The return was indistinguishable
 * from a brand-new arrival, so the gate bounced it and there
 * was nothing left to restore. Inverse pairs were worse: their
 * moves were never persisted at all, and board restore was
 * explicitly skipped for them.
 *
 * The fix mirrors the unfinished work durably (localStorage,
 * 'mathachoo:durable:' keys): the journey while it has work in
 * progress, the board/attempt records while their exercise is
 * unfinished, and Explore's quantities. Mirrors clear when the
 * journey settles / the exercise completes, so a finished
 * exercise never resurrects and a genuinely fresh arrival still
 * bounces to the gate.
 *
 * This suite plays real moves, then wipes ONLY sessionStorage
 * (keeping localStorage — exactly what a discarded tab loses),
 * reboots on the durable records alone, and asserts the game is
 * where the child left it: same exercise, same board, inverse
 * stage + moves + stamp intact, wins/rewards exactly once, no
 * gate bounce. On the unfixed code every scenario fails at the
 * wipe: the reboot finds no journey, restarts the exercise at
 * its first state, and (for the pair) restarts stage 1. */
/* Boot, storage, counters and quest driving are single-source in
 * test-helpers/base.cjs (shared with idle-restore.test.cjs); this
 * suite declares only what is its own: durableKeys, the inverse-pair
 * and gate-page boots, and the win-settling drivers below. */
const { JSDOM } = require('jsdom');
const { seedParentConfig } = require('./quest-test-harness.cjs');
const { read, flush, createCounters, dumpStorage, wiped, sessionOf,
  DOCUMENT_SCRIPT_EXCLUSIONS, bootQuest, bootAddition, bootCancellation,
  bootExplore, driveTo, settleQuest, quantities } =
  require('./test-helpers/base.cjs');
const counters = createCounters();
const { ok, eq } = counters;

function durableKeys(snap, part) {
  return Object.keys(snap.local).filter(k =>
    k.startsWith('mathachoo:durable:') && (!part || k.includes(part)));
}
function choiceBtn(t, k) {
  return [...t.w.document.querySelectorAll('.choice-btn')]
    .find(b => b.dataset.choiceK === String(k) && !b.disabled && !b.hidden);
}
function liveNext(t) {
  const nm = t.w.document.querySelector('#new-mystery');
  return nm && !nm.hidden && !nm.disabled ? nm : null;
}
function liveReviewNext(t) {
  const rn = t.w.document.querySelector('#review-next');
  return rn && !rn.hidden && !rn.disabled ? rn : null;
}
/* Drive a win until its presentation has settled in the journey
 * (the review advance is clicked whenever it is the live step):
 * only then is the journey idle and its durable mirror due to
 * be removed. */
async function driveWinSettled(t, inverse) {
  await driveTo(t, 'complete');
  await drainUntil(t, () => {
    const rn = liveReviewNext(t);
    if (rn) rn.click();
    const s = sessionOf(dumpStorage(t.w), inverse);
    return !!s && !s.journey.presentation;
  }, 'the win presentation settles', 180000);
}
async function drainUntil(t, pred, label, maxMs = 120000) {
  for (let elapsed = 0; elapsed < maxMs; elapsed += 100) {
    await t.vt.advance(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await flush();
    if (pred()) return;
  }
  throw new Error('Timed out waiting for: ' + label);
}

/* ---------- Inverse pair pages: this suite's declared extension
 * of the shared bootQuest (full document script set, canonical
 * audio; strategic-moves.js stays in — pair choices are strategic
 * offers, unlike the guided suites that skip it). ---------- */
function bootInverse(page, param, snap) {
  return bootQuest({
    page,
    url: 'https://example.org/test/' + page + '?theme=cars&inverse=' + param,
    pretendToBeVisual: true,
    matchMediaMatches: false,
    audio: 'canonical',
    seed(w) {
      seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 } });
    },
    storage: snap,
    scripts: { mode: 'document', exclude: DOCUMENT_SCRIPT_EXCLUSIONS },
  });
}
function inverseBoard(t) { return t.w.document.querySelector('.quantities'); }
function laneRows(t, stage) {
  const lane = t.w.document.querySelector('[data-stage="' + stage + '"]');
  return lane ? lane.querySelectorAll('.iv-row').length : -1;
}

/* ---------- adult-nav gate boots (as stuck-next-recovery) ---------- */
function bootPage(file, urlPath, seed) {
  const dom = new JSDOM(read(file),
    { url: 'https://example.org' + urlPath, runScripts: 'outside-only' });
  const w = dom.window;
  if (seed) seed(w);
  w.eval(read('adult-nav.js'));
  return { dom, w, nav: w.MathachooAdultNav };
}
const JOURNEY_KEY = 'counting-worlds:quest-profile:/test/:default';
const MARKER_KEY = 'mathachoo:entered:/test/';
function journeyJson(journey, extra) {
  return JSON.stringify(Object.assign({
    wins: 0, collection: [], lastCompleted: null,
    journey: Object.assign({ sessionId: 's1', nextId: 3, active: null,
      presentation: null, obligation: null, reservation: null }, journey || {})
  }, extra || {}));
}
function setNavType(w, type) {
  w.performance.getEntriesByType = () => [{ type }];
}

(async () => {
  /* ===== A. Addition: move, session discarded, durable restore ===== */
  {
    const t1 = bootAddition(47, 26, null);
    await settleQuest(t1);
    choiceBtn(t1, 10).click();
    await driveTo(t1, 'ready');
    let q = quantities(t1);
    eq(q.left, 57, 'A: after move left 57');
    eq(q.right, 16, 'A: after move right 16');
    const snap = dumpStorage(t1.w);
    eq(durableKeys(snap, 'counting-worlds:').length, 1,
      'A: the unfinished journey is mirrored durably');
    eq(durableKeys(snap, 'mathachoo:board:').length, 1,
      'A: the played move is mirrored durably');
    eq(JSON.parse(snap.local[durableKeys(snap, 'mathachoo:board:')[0]]).moves.join(','), '10',
      'A: durable board record holds the played move');
    const winsBefore = sessionOf(snap).wins;
    t1.close();

    const t2 = bootAddition(47, 26, wiped(snap));
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.eqA, '47', 'A restored: same exercise (47)');
    eq(q.eqB, '26', 'A restored: same exercise (26)');
    eq(q.left, 57, 'A restored: left is where the child left it (57)');
    eq(q.right, 16, 'A restored: right is where the child left it (16)');
    const snap2 = dumpStorage(t2.w);
    ok(snap2.session[JOURNEY_KEY], 'A restored: session rehydrated from the mirror');
    eq(sessionOf(snap2).wins, winsBefore, 'A restored: no duplicated win');
    t2.close();
  }

  /* ===== B. Subtraction: move, session discarded, durable restore ===== */
  {
    const t1 = bootCancellation(47, 26, null);
    await settleQuest(t1);
    t1.w.document.querySelector('.choice-btn').click();
    await settleQuest(t1);
    let q = quantities(t1);
    eq(q.left, 37, 'B: after move left 37');
    eq(q.right, 16, 'B: after move right 16');
    const snap = dumpStorage(t1.w);
    eq(durableKeys(snap, 'mathachoo:board:').length, 1,
      'B: the played move is mirrored durably');
    const winsBefore = sessionOf(snap).wins;
    t1.close();

    const t2 = bootCancellation(47, 26, wiped(snap));
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.eqA, '47', 'B restored: same exercise (47)');
    eq(q.left, 37, 'B restored: left 37');
    eq(q.right, 16, 'B restored: right 16');
    eq(sessionOf(dumpStorage(t2.w)).wins, winsBefore,
      'B restored: no duplicated win');
    t2.close();
  }

  /* ===== C. A completed exercise clears its mirrors and never
   * resurrects: after the win settles, no durable journey or
   * board record remains, and a session-less reboot starts the
   * exercise at its first state. ===== */
  {
    const t1 = bootAddition(12, 3, null);
    await settleQuest(t1);
    for (let i = 0; i < 6; i++) {
      if (t1.w.document.body.dataset.phase === 'complete') break;
      const btn = choiceBtn(t1, 1);
      if (!btn) break;
      btn.click();
      await driveTo(t1, null).catch(() => {});
    }
    await driveWinSettled(t1, false);
    const snap = dumpStorage(t1.w);
    eq(durableKeys(snap, 'mathachoo:board:').length, 0,
      'C: solved exercise leaves no durable board record');
    eq(durableKeys(snap, 'counting-worlds:').length, 0,
      'C: settled journey leaves no durable mirror');
    t1.close();

    /* A session-less reboot has nothing to resurrect from: it
     * takes the fresh-journey path (pattern entry for a brand-new
     * journey), never the solved board, and no board record
     * appears in either store. */
    const t2 = bootAddition(12, 3, wiped(snap));
    for (let i = 0; i < 200; i++) {
      await t2.vt.advance(100);
      const u = t2.pending.shift();
      if (u) u.onend();
      await flush();
    }
    const q2 = quantities(t2);
    const phase2 = t2.w.document.body.dataset.phase;
    ok(!(phase2 === 'complete' && q2.left === 15 && q2.right === 0),
      'C: the solved board does not resurrect on a session-less reboot');
    ok(t2.w.document.body.classList.contains('pattern-entry') || phase2 === 'ready',
      'C: the session-less reboot starts a fresh journey');
    eq(durableKeys(dumpStorage(t2.w), 'mathachoo:board:').length, 0,
      'C: no durable board record resurrects on reboot');
    eq(Object.keys(dumpStorage(t2.w).session)
      .filter(k => k.includes('mathachoo:board:')).length, 0,
      'C: no session board record resurrects on reboot');
    t2.close();
  }

  /* ===== D. Inverse pair, addition first: the device scenario.
   * Stage 1 move -> discard -> stage 1 resumed with its move.
   * Solve stage 1 -> stage 2 -> move -> discard -> stage 2
   * resumed with stage, moves and stamp intact, win not
   * duplicated. Solve stage 2 -> mirrors clear. ===== */
  {
    const t1 = bootInverse('addition-quest.html', 'add', null);
    await settleQuest(t1);
    eq(inverseBoard(t1).dataset.inverseStage, '1', 'D: pair starts at stage 1');
    let q = quantities(t1);
    eq(q.left, 10, 'D: stage 1 left 10');
    eq(q.right, 3, 'D: stage 1 right 3');
    choiceBtn(t1, 1).click();
    await driveTo(t1, 'ready');
    q = quantities(t1);
    eq(q.left, 11, 'D: after Move 1, left 11');
    eq(q.right, 2, 'D: after Move 1, right 2');
    eq(laneRows(t1, 1), 2, 'D: stage 1 lane holds the initial row + 1 beat row');
    let snap = dumpStorage(t1.w);
    eq(durableKeys(snap, ':inverse').length, 1,
      'D: the pair journey is mirrored durably');
    eq(durableKeys(snap, 'mathachoo:board:').length, 1,
      'D: the pair move is mirrored durably');
    eq(JSON.parse(snap.local[durableKeys(snap, 'mathachoo:board:')[0]]).moves.join(','), '1',
      'D: durable board record holds the pair move');
    t1.close();

    const t2 = bootInverse('addition-quest.html', 'add', wiped(snap));
    await settleQuest(t2);
    eq(t2.w.__questForward, undefined, 'D restored: no forward away from the game');
    eq(inverseBoard(t2).dataset.inverseStage, '1', 'D restored: still stage 1');
    q = quantities(t2);
    eq(q.left, 11, 'D restored: left is where the child left it (11)');
    eq(q.right, 2, 'D restored: right is where the child left it (2)');
    eq(laneRows(t2, 1), 2, 'D restored: stage 1 lane rebuilt with the played beat');
    eq(sessionOf(dumpStorage(t2.w), true).wins, 0, 'D restored: no win invented');

    /* Solve stage 1 (Move 2), advance to stage 2 in place. */
    choiceBtn(t2, 2).click();
    await driveWinSettled(t2, true);
    eq(sessionOf(dumpStorage(t2.w), true).wins, 1, 'D: stage 1 win recorded once');
    await drainUntil(t2, () => {
      if (inverseBoard(t2).dataset.inverseStage === '2' &&
          t2.w.document.body.dataset.phase === 'ready') return true;
      const rn = liveReviewNext(t2);
      if (rn) { rn.click(); return false; }
      const nm = liveNext(t2);
      if (nm) nm.click();
      return false;
    }, 'D: stage 2 begins in place', 180000);
    q = quantities(t2);
    eq(q.left, 13, 'D stage 2: left 13');
    eq(q.right, 3, 'D stage 2: right 3');
    eq(laneRows(t2, 1), 4, 'D stage 2: stage 1 history rows retained');
    eq(t2.w.document.querySelectorAll('.iv-medal').length, 1,
      'D stage 2: the one strip medallion is present');
    eq(t2.w.document.querySelectorAll('.iv-medal.earned').length, 0,
      'D stage 2: the strip medallion is still unearned (the outward stamp lives in the celebration, not the strip)');

    /* One stage-2 move, then discard the session again. */
    choiceBtn(t2, 1).click();
    await driveTo(t2, 'ready');
    q = quantities(t2);
    eq(q.left, 12, 'D stage 2 after Cancel 1: left 12');
    eq(q.right, 2, 'D stage 2 after Cancel 1: right 2');
    eq(laneRows(t2, 2), 2, 'D stage 2 lane holds the initial row + 1 beat row');
    snap = dumpStorage(t2.w);
    t2.close();

    /* Return to the addition page: the restored stage-2 exercise
     * belongs to the other operation, so the page resumes it by
     * the designed forward to the continuation page — not a
     * bounce to the gate, and not a restart. */
    const t3 = bootInverse('addition-quest.html', 'add', wiped(snap));
    await drainUntil(t3, () => !!t3.w.__questForward,
      'D stage 2 restored: the pair resumes via its continuation forward', 60000);
    ok(String(t3.w.__questForward).includes('inverse=continue'),
      'D stage 2 restored: forward target is the pair continuation, not the gate');
    const snapFwd = dumpStorage(t3.w);
    t3.close();

    /* Follow the forward with the session discarded AGAIN: the
     * continuation page must still find the pair (its check runs
     * before the session is rehydrated, so it reads the durable
     * mirror itself). */
    const t4 = bootInverse('cancellation-quest.html', 'continue', wiped(snapFwd));
    await settleQuest(t4);
    eq(inverseBoard(t4).dataset.inverseStage, '2',
      'D stage 2 restored: the pair resumes at stage 2, not stage 1');
    q = quantities(t4);
    eq(q.left, 12, 'D stage 2 restored: left is where the child left it (12)');
    eq(q.right, 2, 'D stage 2 restored: right is where the child left it (2)');
    eq(laneRows(t4, 1), 4, 'D stage 2 restored: stage 1 rows intact');
    eq(laneRows(t4, 2), 2, 'D stage 2 restored: stage 2 lane rebuilt with the played beat');
    eq(t4.w.document.querySelectorAll('.iv-medal').length, 1,
      'D stage 2 restored: the one strip medallion is intact');
    eq(t4.w.document.querySelectorAll('.iv-medal.earned').length, 0,
      'D stage 2 restored: the strip medallion is unearned, exactly as left');
    eq(sessionOf(dumpStorage(t4.w), true).wins, 1,
      'D stage 2 restored: the stage 1 win is not duplicated');

    /* Solve stage 2: the pair completes and its mirrors clear. */
    choiceBtn(t4, 2).click();
    await driveWinSettled(t4, true);
    const snapEnd = dumpStorage(t4.w);
    eq(sessionOf(snapEnd, true).wins, 2, 'D: both stage wins recorded, once each');
    eq(durableKeys(snapEnd, ':inverse').length, 0,
      'D: the completed pair leaves no durable journey mirror');
    eq(durableKeys(snapEnd, 'mathachoo:board:').length, 0,
      'D: the completed pair leaves no durable board record');
    t4.close();
  }

  /* ===== E. Inverse pair, subtraction first: stage 1 move,
   * discard, resume on the other controller. ===== */
  {
    const t1 = bootInverse('cancellation-quest.html', 'sub', null);
    await settleQuest(t1);
    eq(inverseBoard(t1).dataset.inverseStage, '1', 'E: pair starts at stage 1');
    let q = quantities(t1);
    eq(q.left, 13, 'E: stage 1 left 13');
    eq(q.right, 3, 'E: stage 1 right 3');
    choiceBtn(t1, 1).click();
    await driveTo(t1, 'ready');
    q = quantities(t1);
    eq(q.left, 12, 'E: after Cancel 1, left 12');
    eq(q.right, 2, 'E: after Cancel 1, right 2');
    const snap = dumpStorage(t1.w);
    eq(durableKeys(snap, 'mathachoo:board:').length, 1,
      'E: the pair move is mirrored durably');
    t1.close();

    const t2 = bootInverse('cancellation-quest.html', 'sub', wiped(snap));
    await settleQuest(t2);
    eq(inverseBoard(t2).dataset.inverseStage, '1', 'E restored: still stage 1');
    q = quantities(t2);
    eq(q.left, 12, 'E restored: left is where the child left it (12)');
    eq(q.right, 2, 'E restored: right is where the child left it (2)');
    eq(laneRows(t2, 1), 2, 'E restored: stage 1 lane rebuilt with the played beat');
    t2.close();
  }

  /* ===== F. Explore: quantities restore from the durable mirror
   * alone, and persistExplore writes the mirror. ===== */
  {
    const controller = read('free-play-controller.js');
    ok(controller.includes("localStorage.setItem('mathachoo:durable:'+exploreKey"),
      'F: persistExplore mirrors the record durably');
    const key = 'mathachoo:explore:quest-profile:/test/:default';
    const snap = { session: {}, local: {}, wipe: false };
    snap.local['mathachoo:durable:' + key] =
      JSON.stringify({ left: 14, right: 2, operation: 'addition' });
    const t1 = bootExplore(snap);
    await flush();
    eq(t1.d.querySelector('#left-num').textContent, '14',
      'F: durable-only restore: left 14');
    eq(t1.d.querySelector('#right-num').textContent, '2',
      'F: durable-only restore: right 2');
    t1.close();
  }

  /* ===== G. The gate: entry is derived from the journey, in
   * whichever store survived. ===== */
  {
    /* G1: durable journey in progress, no session, no marker ->
     * stays on picker and gameplay pages, marker restored. */
    for (const [file, url] of [['games.html', '/test/games.html'],
        ['addition-quest.html', '/test/addition-quest.html']]) {
      const { dom, w, nav } = bootPage(file, url, w2 => {
        w2.localStorage.setItem('mathachoo:durable:' + JOURNEY_KEY,
          journeyJson({ active: { id: 's1:2', operation: 'addition', a: 47, b: 26 } },
            { wins: 1 }));
      });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'G1: durable journey in progress does not bounce (' + file + ')');
      eq(w.sessionStorage.getItem(MARKER_KEY), '1',
        'G1: the returning game re-marks entry (' + file + ')');
      dom.window.close();
    }
    /* G2: the pair's journey lives under the ':inverse' scope. */
    {
      const { dom, w, nav } = bootPage('addition-quest.html',
        '/test/addition-quest.html', w2 => {
          w2.localStorage.setItem('mathachoo:durable:' + JOURNEY_KEY + ':inverse',
            journeyJson({ active: { id: 's1:2', operation: 'cancellation', a: 13, b: 3, inverse: 2 } },
              { wins: 1 }));
        });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'G2: durable inverse journey does not bounce the game page');
      eq(w.sessionStorage.getItem(MARKER_KEY), '1',
        'G2: the returning pair re-marks entry');
      dom.window.close();
    }
    /* G3: a durable record whose journey is NOT in progress is
     * not an entry pass: a gameplay arrival still bounces. */
    {
      const { dom, w, nav } = bootPage('addition-quest.html',
        '/test/addition-quest.html', w2 => {
          w2.localStorage.setItem('mathachoo:durable:' + JOURNEY_KEY,
            journeyJson({}, {}));
        });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), true,
        'G3: an idle durable record does not bypass the gate');
      eq(w.sessionStorage.getItem(MARKER_KEY), null,
        'G3: bounce does not invent a marker');
      dom.window.close();
    }
    /* G4: durable Explore state alone establishes the picker. */
    {
      const { dom, w, nav } = bootPage('games.html', '/test/games.html', w2 => {
        w2.localStorage.setItem(
          'mathachoo:durable:mathachoo:explore:quest-profile:/test/:default',
          JSON.stringify({ left: 14, right: 2, operation: 'addition' }));
      });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'G4: picker accepts a durable Explore session');
      dom.window.close();
    }
    /* G5: nothing anywhere -> fresh arrival still bounces. */
    {
      const { dom, w, nav } = bootPage('games.html', '/test/games.html');
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), true,
        'G5: fresh arrival with nothing stored still bounces');
      dom.window.close();
    }
  }

  console.log(`Durable restore: a discarded session restores the unfinished exercise — journey, board and pair stage — from localStorage mirrors in both Solve operations, the inverse pair in both orders, and Explore; completed work clears its mirrors and never resurrects; the gate derives entry from the surviving journey — ${counters.checks} checks passed.`);
})().catch(err => { console.error(err); process.exit(1); });
