'use strict';
/* Delete-visibility (Matt, 2026-12-31): the Delete key
 * is the Enter key's mirror. Enter exists only while a
 * submit is possible (submit-visibility, #361); Delete
 * exists only while there is something to delete —
 * hidden while the entry is empty, and on a settled
 * board, where the committed entry still stands, it
 * stands with the pad in the pad's own settled
 * treatment (small and disabled, like every digit —
 * Matt's second photo: everything shrank after the
 * correct answer except Delete). Its seat in the shared area
 * map (number-pad.css) stands empty at full size in both
 * states, so no key moves or resizes when it comes and
 * goes. Matt's words: "shouldn't have the option to hit
 * the delete key when it's not actively going to do
 * something."
 *
 * The surfaces, audited at HEAD: exactly two pads carry
 * a Delete key —
 *   the arithmetic answer dialog (addition + cancellation
 *     share quest-keypad.js; the static key in each page's
 *     grid is synced by renderKeypad), and
 *   the Count Solve pad (count-pad.js), which is ONE pad
 *     for both worlds — the mermaid "How many?" exercise
 *     is this same pad on the same page (count-quest.html
 *     carries a single #digit-pad and count-pad.js names
 *     no theme), so the mermaid instance is covered by
 *     this rule, not a third surface.
 * Word Solve's keyboard, Shapes, Count decoding and
 * Pattern carry no Delete key at all (pinned below by
 * source scan, not assumed).
 *
 * One rule, two presence idioms — the same split #361
 * shipped for Enter: the dialog's static key is hidden
 * via its hidden flag; the Count pad builds its key only
 * while the condition holds. The Count condition is the
 * RAW entry, deliberately not the pad's exclusion-aware
 * hasPreview: a spent value arms no submit, but a child
 * who composed one must still be able to delete it —
 * Delete edits, it never submits (pinned below).
 *
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ---- the Count pad, driven as a factory over stub state
 * (the count-submit-exclusion harness pattern). ---- */
function padDrive(cur, lock) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="digit-pad"></div></body>',
    { runScripts: 'dangerously' });
  const doc = dom.window.document;
  dom.window.eval(read('solve-submit-ledger.js'));
  dom.window.eval(read('count-pad.js'));
  const pad = dom.window.CountPad.create({
    $: (id) => doc.getElementById(id),
    el: (tag, cls) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      return n;
    },
    Bank: { digitsOf: (v) => String(v).split('') },
    Ledger: dom.window.SolveSubmitLedger,
    getCur: () => cur,
    getResultLock: () => lock || null,
    cutFeedback: () => {},
    speakWrongName: () => {},
    renderEquation: () => {},
    completeEncounter: () => {},
  });
  pad.buildPad();
  const act = (a) => doc.querySelector(`#digit-pad [data-action="${a}"]`);
  const key = (d) => doc.querySelector(`#digit-pad [data-digit="${d}"]`);
  return { dom, pad, act, key };
}
const directCur = () => ({ staged: false, value: 5, digits: ['5'], pos: 0,
  filled: '', rival: null, entry: '', preview: null, clean: true, complete: false });
const stagedCur = () => ({ staged: true, value: 57, digits: ['5', '7'], pos: 0,
  filled: '', rival: null, entry: '', preview: null, clean: true, complete: false });

/* Direct mode: nothing entered — no Delete, no check. */
{
  const cur = directCur();
  const d = padDrive(cur);
  eq(d.act('back'), null, 'count direct, empty: no Delete key stands');
  eq(d.act('ok'), null, 'count direct, empty: no check stands (the #361 mirror)');
  d.key('5').click(); // a choice tap previews 5
  ok(d.act('back'), 'count direct, preview stands: Delete appears');
  ok(d.act('ok'), 'count direct, preview stands: check appears beside it');
  d.act('back').click(); // delete the only digit
  eq(cur.preview, null, 'count direct: Delete clears the preview');
  eq(d.act('back'), null, 'count direct, cleared: Delete is gone in the same change');
  eq(d.act('ok'), null, 'count direct, cleared: check is gone with it');
  d.dom.window.close();
}
/* Settled board (Matt's second photo, 2026-12-31): the
 * committed entry still stands, so Delete stands with
 * it — but shrunk with the rest of the pad. Every digit
 * key takes the small non-choice face when the board
 * completes (the live set empties); Delete takes the
 * same face, disabled like every other key. A full-size
 * Delete under a shrunken pad is the defect this pins. */
{
  const done = directCur(); done.complete = true; done.preview = '5';
  const d1 = padDrive(done);
  const back = d1.act('back');
  ok(back, 'count direct, settled: Delete stands with the committed entry');
  eq(back.disabled, true, 'count direct, settled: Delete is disabled like every key');
  ok(back.className.includes('cq-key-small') && !back.className.includes('cq-key-live'),
    'count direct, settled: Delete wears the small face — the pad\u2019s one settled rule');
  ok(d1.key('5').className.includes('cq-key-small'),
    'count direct, settled: the digit keys wear the same small face');
  d1.dom.window.close();
  const stagedDone = stagedCur(); stagedDone.complete = true; stagedDone.entry = '57';
  const d2 = padDrive(stagedDone);
  ok(d2.act('back') && d2.act('back').className.includes('cq-key-small'),
    'count staged, settled: Delete stands, small, with the composed entry');
  d2.dom.window.close();
  /* The result lock (the correct answer's sequence
   * playing): keys stand live-sized but disabled — and
   * Delete matches them, present and disabled. */
  const locked = directCur(); locked.preview = '5';
  const d3 = padDrive(locked, { ok: true });
  ok(d3.act('back') && d3.act('back').disabled && d3.act('back').className.includes('cq-key-live'),
    'count direct, result lock: Delete stands disabled, live-sized like the digits');
  d3.dom.window.close();
}
/* Staged mode: compose, delete down to empty. */
{
  const cur = stagedCur();
  const d = padDrive(cur);
  eq(d.act('back'), null, 'count staged, empty: no Delete key stands');
  d.key('5').click();
  ok(d.act('back'), 'count staged, one digit composed: Delete appears');
  d.key('7').click();
  d.act('back').click();
  eq(cur.entry, '5', 'count staged: Delete removes the last digit only');
  ok(d.act('back'), 'count staged, a digit remains: Delete stays');
  d.act('back').click();
  eq(cur.entry, '', 'count staged: Delete empties the entry');
  eq(d.act('back'), null, 'count staged, emptied: Delete is gone in the same change');
  d.dom.window.close();
}
/* Staged, the adversarial case: the composed value is
 * SPENT (wrong-submitted before). It arms no check —
 * but it must still be deletable, or the child is
 * trapped with a number they cannot edit or submit. */
{
  const cur = stagedCur();
  const { SolveSubmitLedger } = (() => {
    const dom = new JSDOM('', { runScripts: 'dangerously' });
    dom.window.eval(read('solve-submit-ledger.js'));
    return dom.window;
  })();
  SolveSubmitLedger.forCur(cur).recordWrong(57);
  cur.entry = '57';
  const d = padDrive(cur);
  eq(d.act('ok'), null, 'count staged, spent value: no check (exclusion holds)');
  ok(d.act('back'), 'count staged, spent value: Delete still stands — editing is not submitting');
  d.act('back').click();
  eq(cur.entry, '5', 'count staged, spent value: Delete edits it digit by digit');
  d.dom.window.close();
}

/* ---- the arithmetic dialog, driven through the real
 * QuestKeypad factory with stub deps (the sheet carries
 * the static grid, as in both quest pages). ---- */
function dialogDom() {
  const dom = new JSDOM('<!DOCTYPE html><body>' +
    '<p class="equation keypad-equation" id="keypad-equation"></p>' +
    '<dialog class="keypad-sheet" id="keypad-sheet"><div class="keypad-grid">' +
    '<button type="button" class="keypad-key keypad-back" data-digit="back" hidden>Del</button>' +
    '<button type="button" class="keypad-key confirm" data-digit="ok" id="keypad-ok">OK</button>' +
    '</div></dialog></body>', { runScripts: 'dangerously' });
  dom.window.eval(read('quest-keypad.js'));
  return dom;
}
function dialogDeps(doc, st) {
  const attemptState = { value: '', voice: 'boy', wrong: 0, lastWrongValue: null };
  const P = { MAX_DIGITS: 3, parseGuess: (v) => (v === '' ? null : Number(v)),
    attemptsRemaining: () => 3, attemptAwaitingMove: () => false };
  return {
    prediction: P,
    attempt: { ensureAttemptState: () => attemptState,
      syncAttemptValue: () => {}, renderAttemptState: () => {} },
    predictionUI: { canPredict: () => true,
      updatePredictionControl: () => {}, submitGuess: () => {} },
    questAudio: { state: { speechToken: 0 } },
    playFragment: async () => ({}), stopSpeech: () => {},
    ensureAudioCtx: () => null, loadClip: () => {}, iconHtml: () => '',
    enteredNumberFrags: () => [], setCaption: () => {}, updateChoiceState: () => {},
    isSoundOn: () => false, getClipsReady: () => true,
    getAttemptState: () => attemptState,
    getKeypadValue: () => st.value, setKeypadValue: (v) => { st.value = v; },
    getKeypadOpen: () => true, setKeypadOpen: () => {},
    getEvaluatingGuess: () => st.evaluating, getConvergingGuess: () => st.converging,
    getAttemptView: () => null,
    getKeypadEquation: () => doc.getElementById('keypad-equation'),
    getKeypadSheet: () => doc.getElementById('keypad-sheet'),
    getKeypadOk: () => doc.getElementById('keypad-ok'),
    getIKnowBtn: () => null,
  };
}
function dialogDrive() {
  const dom = dialogDom();
  const doc = dom.window.document;
  const st = { value: '', converging: false, evaluating: false };
  const kp = dom.window.QuestKeypad.create(dialogDeps(doc, st));
  return { dom, kp,
    back: () => doc.querySelector('[data-digit="back"]'),
    okBtn: () => doc.getElementById('keypad-ok'),
    setConverging: (v) => { st.converging = v; },
    setEvaluating: (v) => { st.evaluating = v; } };
}
{
  const d = dialogDrive();
  d.kp.renderKeypad();
  eq(d.back().hidden, true, 'dialog, empty entry: Delete is hidden');
  eq(d.okBtn().hidden, true, 'dialog, empty entry: confirm is hidden (the #361 mirror)');
  d.kp.keypadPress('5');
  eq(d.back().hidden, false, 'dialog, first digit: Delete appears in the same render');
  eq(d.okBtn().hidden, false, 'dialog, first digit: confirm appears beside it');
  d.kp.keypadPress('7');
  d.kp.keypadPress('back');
  eq(d.back().hidden, false, 'dialog, a digit remains after Delete: Delete stays');
  d.kp.keypadPress('back');
  eq(d.back().hidden, true, 'dialog, last digit deleted: Delete is gone in the same change');
  /* The guarded beats: while a guess converges or is
   * evaluated, keypadPress swallows every press — a
   * standing Delete would be a dead control. */
  d.kp.keypadPress('5');
  d.setConverging(true);
  d.kp.renderKeypad();
  eq(d.back().hidden, true, 'dialog, converging: Delete hides with the confirm');
  eq(d.okBtn().hidden, true, 'dialog, converging: confirm hides (unchanged #361)');
  d.setConverging(false);
  d.setEvaluating(true);
  d.kp.renderKeypad();
  eq(d.back().hidden, true, 'dialog, evaluating: Delete hides — its press would be swallowed');
  d.dom.window.close();
}

/* ---- static pins: the audit itself, kept honest ---- */
{
  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    const html = read(page);
    ok(/data-digit="back" hidden/.test(html),
      page + ': the static Delete key starts hidden (the entry starts empty)');
    eq((html.match(/data-digit="back"/g) || []).length, 1,
      page + ': exactly one Delete key in the dialog grid');
  }
  /* Exactly three root sources name the delete icon —
   * the two dialog pages and the Count pad. Any new
   * Delete surface appearing elsewhere fails here until
   * it is audited against this rule. (The generated
   * little-treasures sprite files, which define the icon,
   * and test suites are out of scope for the scan.) */
  const consumers = fs.readdirSync(__dirname)
    .filter((f) => /\.(js|html)$/.test(f) && !f.startsWith('little-treasures'))
    .filter((f) => read(f).includes('controls-delete'))
    .sort();
  eq(JSON.stringify(consumers),
    JSON.stringify(['addition-quest.html', 'cancellation-quest.html', 'count-pad.js']),
    'audit: the only Delete-key surfaces are the dialog pages and the Count pad');
  for (const page of ['word-quest.html', 'shape-quest.html']) {
    ok(!read(page).includes('controls-delete') && !read(page).includes('data-digit="back"'),
      page + ': no Delete key (already complies — there is nothing to hide)');
  }
  /* The mermaid instance is this pad: one page, one pad
   * element, and a pad module that never branches on
   * theme or world. */
  const countHtml = read('count-quest.html');
  eq((countHtml.match(/id="digit-pad"/g) || []).length, 1,
    'count: exactly one digit pad on the page, for cars and mermaids alike');
  ok(!/mermaid|theme/i.test(read('count-pad.js')),
    'count: count-pad.js never branches on theme — the mermaid pad is the same pad');
  /* Geometry: the shared area map still seats Delete in
   * the bottom row's third column on both pads, so the
   * seat stands at full size whether the key is in it or
   * not (measured live in the browser drive, not here). */
  const css = read('number-pad.css');
  eq((css.match(/"zero zero del enter"/g) || []).length, 2,
    'geometry: both pads keep the "zero zero del enter" area map');
  /* The settled shrink is box AND glyph: the icon rides
   * the button's font size (1.15em), and this sheet loads
   * after count-quest.css, so without this combined rule
   * the action key's 34px would override the small face's
   * 17px and the settled Delete would keep a full-size
   * glyph inside its small box. */
  ok(/\.cq-key-small\.cq-key-act\s*\{\s*font-size:\s*17px/.test(css),
    'settled: a small action key takes the small glyph size (17px), not the live 34px');
  /* The dialog half of the rule is a hidden attribute, so
   * no display rule may defeat it: in keypad-modal.css
   * every rule that sets display on a .keypad-key must be
   * the [hidden] guard itself or :not([hidden])-scoped.
   * (The Super skin's three-class flex rule outranked the
   * guard until 2026-12-31, so the Super confirm stood
   * rendered at an empty entry despite hidden — the live
   * drive caught what the attribute-only pins could not.) */
  const modalCss = read('keypad-modal.css');
  ok(/\.keypad-key\[hidden\]\s*\{\s*display:\s*none/.test(modalCss),
    'dialog: the [hidden] guard rule stands in keypad-modal.css');
  const displayRules = modalCss.match(/[^{}]+\{[^}]*display\s*:[^}]*\}/g) || [];
  const defeats = displayRules.filter((rule) => {
    const selector = rule.split('{')[0];
    return selector.includes('.keypad-key') &&
      !selector.includes('[hidden]');
  });
  eq(defeats.length, 0,
    'dialog: no display rule on a keypad key can defeat [hidden] (each is the guard or :not([hidden])-scoped)');
}

console.log(`delete-visibility: ${checks} checks passed`);
