'use strict';
/* Power of Ten win-presentation LEDGER guard (Phase 1, guard only —
 * no production code was moved or changed to add this suite).
 *
 * What is being guarded: the settlement ledger underneath Power's
 * visual presentation. The ledger state is the journey's pending
 * presentation record: QuestProgression.complete() creates it when
 * a win is committed (PowerOfTen.commitExercise), and
 * QuestProgression.settle() clears it exactly once, by id
 * (PowerOfTen.finishPresentation). PowerOfTen.recoverOnReturn() is
 * the liveness wrapper: a win whose presentation beats died with a
 * backgrounded page (the PR #62 stuck-Next mechanism — in-page
 * timers/promises destroyed by iOS while the committed win
 * survives) must still settle, exactly once, after a return.
 *
 * The contracts below are written from that design, not from the
 * implementation's current behaviour:
 *  1. Exactly-once settlement: a presented win settles exactly
 *     once via finishPresentation. A second finish, a finish for
 *     an unknown id, or a finish after recovery is a no-op and
 *     never changes the win count.
 *  2. Recover settles the pending: commit a win, never settle it
 *     (its beats are dead), recoverOnReturn() arms a return grace;
 *     when the grace fires the pending presentation settles
 *     exactly once and continuation is released
 *     (awaitingPresentation() false). A second recover changes
 *     nothing.
 *  3. Commit-before-present / idempotent commit: no presentation
 *     exists for an uncommitted exercise id (finishing one is a
 *     no-op), a commit with a wrong answer or a bogus id commits
 *     nothing, and committing the same exercise twice counts once.
 *
 * Scope honesty: presentWin — the visual presentation itself
 * (stamp flights, reward waves, framing) — is Power's intentionally
 * distinct design and is NOT driven here; it is covered by the
 * quest-completion / celebration suites. This guard drives the
 * real PowerOfTen.create() API (authorize / commitExercise /
 * finishPresentation / recoverOnReturn / awaitingPresentation /
 * sessionState) in a minimal jsdom page, gentle profile (no
 * pattern system), so the only machinery under test is the ledger.
 *
 * Negative controls (run on a scratch copy, never on main; the
 * mutations and results are recorded in the build report):
 *  (a) finishPresentation's settle call dropped -> the suite goes
 *      red: a finished win stays pending, and recovery never
 *      settles it either.
 *  (b) settle result ignored in finishPresentation (a second
 *      finish "succeeds") + recovery settling twice -> the suite
 *      goes red: second finish / finish-after-recovery return
 *      true instead of the required no-op false.
 * A suite that stays green under either mutation is premise-pinning
 * and fails its own acceptance. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { installVirtualTime } = require('./quest-test-harness.cjs');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

/* Minimal page carrying only the furniture PowerOfTen.create()
 * looks up at construction: the equation rail, the celebration
 * banner with its gate buttons, the pattern strip, and a row to
 * attach the lesson panel to. */
function boot() {
  const html = '<!DOCTYPE html><html><head></head><body>' +
    '<div class="quantity-equation-row"></div>' +
    '<div data-quest-banner-home><section id="celebrate-banner">' +
    '<button id="new-mystery" hidden></button>' +
    '<button id="super-mystery" hidden></button>' +
    '<button id="normal-mystery" hidden></button>' +
    '</section></div>' +
    '<div id="quest-pattern-strip"></div><div id="choice-row"></div>' +
    '</body></html>';
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/addition-quest.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  for (const f of ['quest-range.js', 'pattern-victories.js',
    'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js']) w.eval(read(f));
  const powerTen = w.PowerOfTen.create(
    w.document.querySelector('#choice-row'), 'addition', {
      gentle: true,
      sessionKey: 'counting-worlds:test:power-ledger-guard',
      range: () => ({ lower: 0, upper: 20 }),
      guidedEnabled: () => true,
      mentalAnswer: () => true,
      enabledOperations: () => ['addition'],
      engine: null, engines: {}
    }, 'power-ten:test:power-ledger-guard');
  return { dom, w, vt, powerTen };
}

const outcome = (a, b) => ({ operation: 'addition', a, b, answer: a + b, remaining: 0 });

(async () => {
  /* ---- 1. Exactly-once settlement ---- */
  {
    const { dom, powerTen } = boot();
    const ex = powerTen.authorize(8, 5, {});
    ok(ex && ex.id, 'an ordinary exercise is authorized');
    const win = powerTen.commitExercise(ex.id, outcome(8, 5));
    ok(win && win.id, 'commit returns the win receipt');
    eq(powerTen.awaitingPresentation(), true, 'the committed win is pending settlement');
    eq(powerTen.sessionState().wins, 1, 'the win is counted at commit time');

    eq(powerTen.finishPresentation('no-such:999', 'presented'), false,
      'finishing an unknown id is a no-op');
    eq(powerTen.awaitingPresentation(), true,
      'the unknown finish did not settle the real presentation');
    eq(powerTen.sessionState().wins, 1, 'the unknown finish changed no count');

    eq(powerTen.finishPresentation(win.id, 'presented'), true,
      'the first finish settles the presentation');
    eq(powerTen.awaitingPresentation(), false, 'nothing is pending after the finish');
    eq(powerTen.sessionState().wins, 1, 'settlement does not recount the win');

    eq(powerTen.finishPresentation(win.id, 'presented'), false,
      'a second finish of the same id is a no-op');
    eq(powerTen.finishPresentation(win.id, 'fallback'), false,
      'a fallback finish after a presented finish is also a no-op');
    eq(powerTen.sessionState().wins, 1, 'repeated finishes never double-count');
    dom.window.close();
  }

  /* ---- 3. Commit-before-present / idempotent commit ---- */
  {
    const { dom, powerTen } = boot();
    eq(powerTen.finishPresentation('session:999', 'presented'), false,
      'finishing before any commit is a no-op');
    eq(powerTen.awaitingPresentation(), false, 'no presentation exists before a commit');
    eq(powerTen.commitExercise('bogus:1', outcome(8, 5)), null,
      'committing a bogus exercise id commits nothing');
    eq(powerTen.awaitingPresentation(), false, 'the bogus commit created no presentation');
    eq(powerTen.sessionState().wins, 0, 'the bogus commit counted nothing');

    const ex = powerTen.authorize(8, 5, {});
    eq(powerTen.finishPresentation(ex.id, 'presented'), false,
      'an authorized but uncommitted exercise has no presentation to finish');
    eq(powerTen.commitExercise(ex.id,
      { operation: 'addition', a: 8, b: 5, answer: 14, remaining: 0 }), null,
      'committing with a wrong answer commits nothing');
    eq(powerTen.sessionState().wins, 0, 'the wrong-answer commit counted nothing');
    eq(powerTen.awaitingPresentation(), false, 'the wrong-answer commit left nothing pending');

    const win = powerTen.commitExercise(ex.id, outcome(8, 5));
    ok(win && win.id, 'the correct commit succeeds after the failed attempts');
    eq(powerTen.sessionState().wins, 1, 'the win is counted once');
    eq(powerTen.commitExercise(ex.id, outcome(8, 5)), null,
      'committing the same exercise a second time commits nothing again');
    eq(powerTen.sessionState().wins, 1, 'the double commit still counts exactly once');
    eq(powerTen.awaitingPresentation(), true,
      'the original presentation is still the one pending after the double commit');
    eq(powerTen.finishPresentation(win.id, 'presented'), true,
      'and it still settles under its original receipt id');
    dom.window.close();
  }

  /* ---- 2. Recover settles the pending (PR #62 mechanism) ---- */
  {
    const { dom, vt, powerTen } = boot();
    eq(powerTen.recoverOnReturn(), false,
      'recover with nothing pending is a no-op');
    await vt.advance(30000); await flush();
    eq(powerTen.awaitingPresentation(), false, 'the idle recover armed nothing');
    eq(powerTen.sessionState().wins, 0, 'the idle recover counted nothing');

    const ex = powerTen.authorize(9, 6, {});
    const win = powerTen.commitExercise(ex.id, outcome(9, 6));
    ok(win && win.id, 'the win is committed');
    eq(powerTen.awaitingPresentation(), true,
      'the win sits pending: its presentation beats will never fire (destroyed timers)');
    eq(powerTen.sessionState().wins, 1, 'the win is already counted, exactly once');

    eq(powerTen.recoverOnReturn(), true, 'the return arms recovery for the pending win');
    await vt.advance(4999); await flush();
    eq(powerTen.awaitingPresentation(), true,
      'one ms before the return grace fires, the win is still pending');
    await vt.advance(1); await flush();
    eq(powerTen.awaitingPresentation(), false,
      'at the grace boundary the pending win settles and continuation is released');
    eq(powerTen.sessionState().wins, 1, 'recovery settled without recounting the win');

    eq(powerTen.recoverOnReturn(), false, 'a second recover after settlement is a no-op');
    await vt.advance(30000); await flush();
    eq(powerTen.awaitingPresentation(), false, 'nothing resurrects after the second recover');
    eq(powerTen.sessionState().wins, 1, 'the second recover changed no count');
    eq(powerTen.finishPresentation(win.id, 'fallback'), false,
      'a finish arriving after recovery is a no-op, never a second settlement');
    eq(powerTen.sessionState().wins, 1, 'the post-recovery finish changed no count');
    dom.window.close();
  }

  console.log(`power-presentation-ledger: all ${checks} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
