'use strict';
/* Solve Plan (solve-planner.js + solve-planner-table.js +
 * solve-session.js + solve-plan.js): the planner half of the
 * unified Solve session, at the session seam. Pins:
 *  - the entry deal is the page the picker linked to
 *    (cfg.firstDeal), whatever the registry order says;
 *  - a drive of Next boundaries holds the planner's hard
 *    guarantees at the seam, for any fall of its random
 *    tie-breaks: no type twice in a row, every enabled type
 *    dealt inside the drive, navigation exactly when the
 *    deal changes subject — or, same subject, direction —
 *    and the forward target is the dealt subject's page;
 *  - the premises at the seam: a shown item is planPick's
 *    answer at its type's standing deal, serving it clears
 *    the debt, and expressed interest is the pick when no
 *    debt stands.
 * Split from unified-solve.test.cjs at the size cap (the
 * solve-subtitle.test.cjs precedent); the registry and the
 * legacy-engine pins stay there.
 * Run: NODE_PATH=<jsdom> node solve-plan.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ---- the plan dealing, planner plans: the table deals ---- */
{
  const dom = new JSDOM('', { url: 'https://mathachoo.com/test/games.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('solve-planner-table.js'));
  w.eval(read('solve-planner.js'));
  w.eval(read('solve-session.js'));
  w.eval(read('solve-plan.js'));
  const S = w.SolveSession;
  const plan = () => S.read();
  const CFG = { mathOperations: ['addition', 'cancellation'],
    countOperations: [], wordOperations: ['encoding', 'decoding'],
    shapesOperations: [], guided: false, powerEligible: false,
    pairEligible: false, superEnabled: false };
  /* The entry deal is the page the picker linked to. */
  S.begin({ subjects: { arithmetic: true, words: true },
    mathPage: 'addition-quest.html', theme: 'cars', wordMode: 'encoding',
    plannerCfg: CFG, firstDeal: { subject: 'words', direction: 'encoding' } });
  ok(plan().planner, 'planner: the plan carries planner state');
  eq(plan().deal.type, 'word-enc',
    'planner: slot 1 is the entry deal, not the registry order');
  eq(plan().pendingWord, true, 'planner: the entry turn is pending');
  eq(S.subjectForTurn(plan(), 0), 'words',
    'planner: the standing deal is the current turn');
  const arrival = S.wordArrival('fresh');
  eq(arrival.mode, 'encoding', 'planner: the arrival carries the dealt mode');
  /* A drive of boundaries: the hard guarantees hold at the
   * session seam, for any fall of the planner's random
   * tie-breaks — no type twice in a row, every enabled type
   * covered inside its window, navigation exactly when the
   * deal changes subject or (same subject) direction. */
  const seen = {};
  let prevType = plan().deal.type;
  let subject = 'words';
  let mode = 'encoding';
  for (let i = 0; i < 30; i++) {
    seen[prevType] = true;
    const info = { page: 'addition-quest.html', theme: 'cars',
      snapshot: null, served: { type: prevType } };
    if (subject === 'words') { info.wordMode = mode; info.wordOps = { encoding: true, decoding: true }; }
    const moved = S.advanceFrom(subject, info);
    const deal = plan().deal;
    ok(deal.type !== prevType,
      'planner: no type deals twice in a row (slot ' + deal.slot + ')');
    const expectMove = deal.subject !== subject ||
      (subject === 'words' && deal.direction !== mode);
    eq(moved, expectMove,
      'planner: navigation exactly on a subject/direction change (slot ' +
      deal.slot + ')');
    if (moved && deal.subject !== subject) {
      /* World-silent handoff (theme-consistency redesign): no
       * theme rides the forward — the target page's resolver
       * reads the world from the parent configuration, which
       * is this session's world by construction. */
      eq(w.__solveForward, deal.subject === 'words'
        ? 'word-quest.html'
        : (deal.operation === 'cancellation'
          ? 'cancellation-quest.html' : 'addition-quest.html'),
      'planner: the handoff forwards to the dealt subject\u2019s page, carrying no theme');
    }
    subject = deal.subject;
    mode = deal.direction;
    prevType = deal.type;
  }
  ok(seen.add && seen.sub && seen['word-enc'] && seen['word-dec'],
    'planner: every enabled type was dealt inside the drive');
  /* The premises at the seam: a shown word is owed at the
   * standing deal; serving it clears the debt. */
  S.begin({ subjects: { words: true }, wordMode: 'decoding',
    plannerCfg: Object.assign({}, CFG, { mathOperations: [] }),
    firstDeal: { subject: 'words', direction: 'decoding' } });
  eq(plan().deal.type, 'word-dec', 'planner: Words-only entry deal');
  S.noteShown('words', 'decoding', 'cat');
  eq(S.planPick('words'), 'cat',
    'planner: a shown item is the pick at its type\u2019s next deal');
  S.advanceFrom('words', { wordMode: 'decoding',
    served: { type: 'word-dec', itemId: 'cat' } });
  eq(S.planPick('words'), null,
    'planner: serving the shown item clears its debt');
  S.noteInterest('words', plan().deal.direction, 'dog');
  eq(S.planPick('words'), 'dog',
    'planner: expressed interest is the pick when no debt stands');
  dom.window.close();
}

console.log('solve-plan: ' + checks + ' checks passed');
