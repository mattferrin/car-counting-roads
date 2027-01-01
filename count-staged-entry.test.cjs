'use strict';
/* Count Solve — staged big-number entry + serving legality
 * + the one keypad language (Matt, 2026-12-29).
 *
 * The bug this suite exists because of: an exercise served
 * 60; tapping 6 "took it", tapping 0 refused — permanently.
 * Per-digit commit judged each digit the moment it landed
 * and retired a "wrong" digit for the whole exercise
 * (cur.locked), so a digit the answer still needed at a
 * later position — the 0 of 60 after any earlier tap on 0 —
 * was disabled and the exercise could not be completed.
 * Multi-digit answers now STAGE: digits compose in the
 * equation, backspace edits, the check submits, nothing is
 * judged per digit. One-digit answers preview the tapped
 * digit and submit by the same check (the separate-submit
 * model, 2026-12-30 — this suite's completeCurrent drives
 * both modes through it).
 *
 * Serving legality: the page deals only what the parent's
 * configured span holds — the bank IS the span, the
 * rotation draws only the bank, rivals stay in the span,
 * and decoding's third quantity never exceeds the span's
 * ceiling. (60 was servable only because a parent-set span
 * may legitimately reach 100; no code path deals outside
 * the configured span, and the pinned tens link's 11–40 is
 * a span too.)
 *
 * Keypad parity: Count's pad and the arithmetic answer
 * keypad share one geometry source (number-pad.css) and
 * one layout — a real numpad's area map in calculator
 * order: the check tall as Enter at the right across the
 * bottom two rows, the zero wide across the bottom row's
 * first two columns, backspace under the 3.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* The span boot is the Count suites' shared harness
 * (test-helpers/count-span-boot.cjs) — one copy, here and
 * in count-calculator-box.test.cjs alike. */
const { bootSpan, key, act, html } =
  require('./test-helpers/count-span-boot.cjs');

/* The composition stands in the entry strip — the
 * display's only host while the question is open
 * (2026-12-31: the bar's "?"-only copy is gone); the
 * bar's equation is hidden and empty until the reveal,
 * which this suite reads directly off the bar. */
function eqSpans(doc) {
  return [...doc.querySelectorAll('#entry-slots > span')]
    .map((s) => s.textContent);
}
function served(doc) { return doc.querySelectorAll('#quantity-zone .cq-car').length; }
function completeCurrent(dom) {
  const doc = dom.window.document;
  const v = served(doc);
  for (const d of String(v)) key(doc, d).click();
  const okKey = act(doc, 'ok');
  if (okKey) okKey.click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'the served ' + v + ' completes');
  return v;
}
function advance(dom) {
  const next = dom.window.document.getElementById('new-mystery');
  next.click(); // the pattern step the win planned
  next.click(); // leaving it deals the next exercise
}

/* ---- serving legality, at the bank ---- */
{
  const Bank = require('./counting-bank.js');
  const rng = () => 0;
  for (const span of [{ lower: 0, upper: 10 }, { lower: 11, upper: 40 },
      { lower: 58, upper: 62 }, { lower: 95, upper: 100 },
      { lower: 0, upper: 100 }]) {
    for (let t = span.lower; t <= span.upper; t++) {
      const rival = Bank.rivalFor(t, span, rng);
      ok(rival === null || (rival >= span.lower && rival <= span.upper),
        `legality: the rival of ${t} stays in ${span.lower}–${span.upper}`);
      const trio = Bank.trioFor(t, span, rng);
      eq(trio[0].value, t, 'legality: the trio leads with the target');
      for (const item of trio) {
        ok(item.value >= 0 && item.value <= span.upper,
          `legality: a trio quantity (${item.value}) never exceeds the span ceiling ${span.upper}`);
        if (item.role !== 'other') {
          ok(item.value >= span.lower && item.value <= span.upper,
            `legality: the trio's ${item.role} (${item.value}) stays in the span`);
        }
      }
    }
  }
}

/* ---- serving legality, on the page: only the span is dealt ---- */
for (const span of [{ lower: 58, upper: 62 }, { lower: 0, upper: 10 }]) {
  const dom = bootSpan(span);
  const doc = dom.window.document;
  for (let i = 0; i < 12; i++) {
    const v = served(doc);
    ok(v >= span.lower && v <= span.upper,
      `legality: served ${v} is inside the configured span ${span.lower}–${span.upper}`);
    completeCurrent(dom);
    advance(dom);
  }
  dom.window.close();
}
{
  // The pinned tens link is a span too (11–40), never above it.
  const dom = bootSpan({ lower: 0, upper: 10 }, 'tens');
  const doc = dom.window.document;
  eq(served(doc), 34, 'legality: the tens link opens on its pinned 34');
  for (let i = 0; i < 6; i++) {
    const v = served(doc);
    ok(v >= 11 && v <= 40, `legality: tens serves ${v}, inside 11–40`);
    completeCurrent(dom);
    advance(dom);
  }
  dom.window.close();
}

/* ---- the 60 drive: the bug's own path, end to end ---- */
{
  const dom = bootSpan({ lower: 58, upper: 62 });
  const doc = dom.window.document;
  let guard = 0;
  while (served(doc) !== 60 && guard++ < 12) { completeCurrent(dom); advance(dom); }
  eq(served(doc), 60, 'the drive reaches a served 60');
  eq(doc.querySelectorAll('#quantity-zone .cq-tenframe').length, 6,
    '60 stands as six frames of ten');
  /* The pad: the one layout, staged — calculator order,
   * the Enter check absent until a composition stands. */
  deep([...doc.querySelectorAll('#digit-pad [data-digit]')]
    .map((b) => b.dataset.digit).join(''), '7894561230',
    'staged pad: calculator order, zero last of the digits');
  deep([...doc.querySelectorAll('#digit-pad [data-action]')]
    .map((b) => b.dataset.action), [],
    'staged pad: no action key is seated from the start — the Enter check is absent while no submit is possible, and the backspace is absent while there is nothing to delete (Delete-visibility, Matt, 2026-12-31: its seat stands empty at full size, like the check\u2019s)');
  /* Absence is the unarmed state (submit-visibility,
   * Matt, 2026-12-30 19:41): while the composition is
   * empty there is no check on the pad at all — nothing
   * to press, so nothing can be submitted: no judgement,
   * no completion, no spent credit. (On the pre-change
   * code the check stood here, plain and live — this
   * pin is its negative control.) */
  const statsBefore = dom.window.CountingQuest.statText();
  eq(act(doc, 'ok'), null,
    'staged: no check stands while the composition is empty');
  deep(eqSpans(doc), ['?', '?'],
    'staged: the question stands untouched');
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    [], 'staged: the bar carries no copy of the composition');
  eq(doc.getElementById('count-equation').hidden, true,
    'staged: the bar equation is hidden while the question is open');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'staged: nothing completes');
  eq(dom.window.CountingQuest.statText(), statsBefore,
    'staged: nothing is spent');
  /* The old brick path first: a tap on 0 before anything
   * else. Under per-digit commit this locked 0 for the
   * whole exercise; staged, it merely composes a 0. */
  key(doc, '0').click();
  deep(eqSpans(doc), ['0', '?'], 'staged: the leading tap composes, unjudged');
  eq(key(doc, '0').disabled, false, 'staged: the zero key is NOT locked');
  deep([...doc.querySelectorAll('#digit-pad [data-action]')]
    .map((b) => b.dataset.action), ['back', 'ok'],
    'staged pad: both action keys once a composition stands — the check appeared, armed');
  ok(act(doc, 'ok').classList.contains('cq-armed'),
    'staged: the check stands armed — green, inviting — while a preview stands');
  key(doc, '6').click();
  deep(eqSpans(doc), ['6', '?'],
    'staged: a leading zero is replaced, not kept (the keypad rule)');
  key(doc, '1').click();
  deep(eqSpans(doc), ['6', '1'], 'staged: 61 stands composed');
  key(doc, '7').click();
  deep(eqSpans(doc), ['6', '1'],
    'staged: a full composition ignores further digits');
  /* Wrong submission (the entry package, 2026-12-30):
   * the composed number's name, no lock — and the entry
   * CLEARS to empty (the clear is its own requirement,
   * superseding #320's stands-for-editing), while the
   * digits themselves are never locked: staged exclusion
   * rides the composed VALUE, not its digits. */
  act(doc, 'ok').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'staged: 61 is not 60 — no completion');
  deep(eqSpans(doc), ['?', '?'],
    'staged: CLEAR — the wrong composition clears to empty at once');
  eq(act(doc, 'ok'), null,
    'staged: the check leaves the pad on the cleared entry');
  eq(key(doc, '1').disabled, false, 'staged: no digit locked by the wrong submission');
  eq(act(doc, 'back'), null,
    'staged: the backspace leaves with the cleared entry — nothing stands to delete');
  /* AUTO-REPLACE, separately: the next tap starts the
   * entry fresh — it does not resurrect or append to
   * the cleared wrong value. */
  key(doc, '6').click();
  deep(eqSpans(doc), ['6', '?'], 'staged: a fresh tap starts a fresh entry');
  /* EXCLUSION: re-composing the spent value composes
   * visibly but never re-arms the check — no check
   * stands over it, so it cannot be submitted at all. */
  key(doc, '1').click();
  deep(eqSpans(doc), ['6', '1'], 'staged: the spent value may be composed again');
  eq(act(doc, 'ok'), null,
    'staged: the spent value does NOT re-arm the check — no check stands');
  const statsSpent = dom.window.CountingQuest.statText();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'staged: the spent value completes nothing');
  eq(dom.window.CountingQuest.statText(), statsSpent,
    'staged: the spent value cannot be submitted twice — nothing spent, nothing scored');
  /* Delete's manual clearing is unchanged: it edits a
   * standing entry one digit at a time, submit or no. */
  act(doc, 'back').click();
  deep(eqSpans(doc), ['6', '?'], 'staged: backspace edits the composition');
  act(doc, 'back').click();
  deep(eqSpans(doc), ['?', '?'], 'staged: backspace clears the composition by hand');
  key(doc, '6').click();
  key(doc, '0').click();
  deep(eqSpans(doc), ['6', '0'], 'staged: 60 stands composed');
  act(doc, 'ok').click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'staged: the corrected submission completes the exercise');
  eq(act(doc, 'ok'), null,
    'staged settled: no check stands once the exercise completes');
  /* The revealed span is the read (the word page's own for
   * completed states): the number ribbon shares the
   * question box behind it as aria-hidden decoration. */
  eq(doc.querySelector('#question-box .q.revealed').textContent, '60',
    'staged: the numeral stands revealed whole — in the question box');
  eq(doc.getElementById('count-equation').hidden, true,
    'staged: the bar stays hidden at the reveal — the answer lives in the question box');
  eq(act(doc, 'ok'), null,
    'staged: the finished board carries no check at all — absence, not inertness');
  eq(key(doc, '6').disabled, false,
    'staged settled: the finished board\u2019s digits are NOT inert \u2014 a settled board is never disabled (Matt, 2026-12-31, AFTER THE ANSWER)');
  key(doc, '6').click();
  eq(doc.querySelector('#question-box .q.revealed').textContent, '60',
    'staged settled: a settled tap moves nothing \u2014 the revealed answer stands');
  const statsAfter = dom.window.CountingQuest.statText();
  const count = (s) => Number(/Encounters completed: (\d+)/.exec(s)[1]);
  const firsts = (s) => Number(/First-tap completions: (\d+)/.exec(s)[1]);
  eq(count(statsAfter), count(statsBefore) + 1, 'staged: the exercise counts once');
  eq(firsts(statsAfter), firsts(statsBefore),
    'staged: the wrong submission spent the first-try credit — scoring keys off the first submit');
  dom.window.close();
}

/* ---- keypad parity: one geometry source, one numpad map ---- */
{
  const np = fs.readFileSync(path.join(__dirname, 'number-pad.css'), 'utf8');
  const cq = fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8');
  const modal = fs.readFileSync(path.join(__dirname, 'keypad-modal.css'), 'utf8');
  /* Both pads declare the SAME area map in the shared
   * sheet — the numpad layout (Matt, 2026-12-30):
   * four equal columns; the check tall as Enter in the
   * right column across the bottom two rows; the zero
   * wide across the bottom row's first two columns;
   * Delete under the 3; the side column starting only
   * at the 1-2-3 row. The parse below is the negative
   * control set: a check back in a bottom-row seat, a
   * single-width zero, or a missing Enter cell anywhere
   * in either map fails here. */
  const areasOf = (ruleRe) => {
    const rule = ruleRe.exec(np);
    ok(!!rule, 'parity: the grid rule is in the shared sheet');
    const rows = [...rule[1].matchAll(/"([^"]*)"/g)]
      .map((m) => m[1].split(/\s+/));
    const cells = {};
    rows.forEach((row, r) => row.forEach((name, c) => {
      if (name !== '.') (cells[name] = cells[name] || []).push([r, c]);
    }));
    return cells;
  };
  const cqCells = areasOf(/\.cq-digit-pad \{([^}]*)\}/);
  const kpCells = areasOf(/\.keypad-grid \{([^}]*)\}/);
  deep(kpCells, cqCells,
    'parity: the keypad\u2019s area map is Count\u2019s, cell for cell');
  for (const [name, cells] of [['Count', cqCells], ['keypad', kpCells]]) {
    deep(cells.enter, [[2, 3], [3, 3]],
      `parity: ${name} check is the tall Enter — right column, rows 3–4, never a bottom-row seat`);
    deep(cells.zero, [[3, 0], [3, 1]],
      `parity: ${name} zero is wide — the bottom row\u2019s first two columns, never single width`);
    deep(cells.del, [[3, 2]],
      `parity: ${name} Delete sits under the 3 — bottom row, third column`);
    for (const d of ['7', '8', '9', '4', '5', '6', '1', '2', '3']) {
      eq(cells['k' + d].length, 1,
        `parity: ${name} digit ${d} takes exactly one cell`);
    }
    eq(Object.keys(cells).length, 12,
      `parity: ${name} map names twelve seats — nine digits, zero, Delete, Enter`);
  }
  ok(/\.cq-digit-pad \{[^}]*grid-template-columns: var\(--np-key-w\) var\(--np-key-w\) var\(--np-key-w\) var\(--np-key-w\)/.test(np),
    'parity: Count\u2019s pad columns are the one shared measure four times — three digit columns and an Enter column of exactly the same width, in the shared sheet');
  ok(!/--np-enter-w\s*:|var\(--np-enter-w\)/.test(np),
    'parity: no narrower Enter measure is declared or used in the shared sheet — a 58px Enter column cannot come back');
  ok(/\.cq-digit-pad \{[^}]*grid-template-rows: repeat\(4, var\(--np-key-h\)\)/.test(np),
    'parity: Count\u2019s pad rows are the one key height four times — every row the same, so no row can render taller or shorter than another');
  ok(/\.keypad-grid \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/.test(np),
    'parity: the keypad grid is four equal fluid columns in the shared sheet — minmax(0, 1fr), so no key\u2019s content floor can widen a column');
  ok(!/\.keypad-grid \{[^}]*grid-template-columns: repeat\(4, 1fr\)/.test(np),
    'parity: the keypad grid never declares bare 1fr tracks — a bare 1fr is minmax(auto, 1fr), floored at the widest key\u2019s min-content, which is how the Super confirm\u2019s icon row widened the dialog\u2019s Enter column');
  ok(!/\.cq-drow|keypad-zero \{[^}]*grid-column|\.keypad-back[^{]*\{[^}]*grid-column/.test(np),
    'parity: the retired row/span geometry is gone from the shared sheet');
  /* Choice enlargement inside the contained grid
   * (Matt's correction, 2026-12-30, superseding the
   * containment build's uniform fill): the live key
   * declares no box of its own — it FILLS its grid
   * area, at the pad's large glyph. The small key
   * carries the inset box: a width cap and a height,
   * both strictly smaller than the cell measures,
   * centred in the cell — so the enlargement is real
   * (box AND glyph: it is how the pad says "these are
   * the ones you can submit"), yet no key size reaches
   * the tracks, and the grid's outer rectangle is the
   * same on every deal. A small key swollen to its
   * cell, or one glyph size shared across the classes,
   * fails here. The wide zero still carries no height
   * of its own in the shared sheet — width is its only
   * difference (Matt's key-state rule). */
  const npVar = (name) =>
    Number(new RegExp('--' + name + ': (\\d+)px').exec(np)[1]);
  const cellW = npVar('np-key-w'), cellH = npVar('np-key-h');
  const liveRule = /\.cq-key-live \{([^}]*)\}/.exec(cq)[1];
  const smallRule = /\.cq-key-small \{([^}]*)\}/.exec(cq)[1];
  ok(!/(^|;)\s*(width|height|max-width|min-width|max-height|min-height|justify-self|align-self)\s*:/.test(liveRule),
    'key states: the live key declares no box of its own — it fills its grid area');
  const smallCap = Number(/max-width: (\d+)px/.exec(smallRule)[1]);
  const smallH = Number(/height: (\d+)px/.exec(smallRule)[1]);
  ok(smallCap < cellW,
    'key states: the small key\u2019s box is narrower than its ' + cellW + 'px cell — the choice keys stand enlarged beside it');
  ok(smallH < cellH,
    'key states: the small key\u2019s box is shorter than its ' + cellH + 'px cell');
  ok(/justify-self: center/.test(smallRule) && /align-self: center/.test(smallRule),
    'key states: the small key sits centred in its cell — inset on all four sides, never reaching a track');
  eq(Number(/font-size: (\d+)px/.exec(liveRule)[1]), 54,
    'key states: the choice glyph is the pad\u2019s large 54px');
  eq(Number(/font-size: (\d+)px/.exec(smallRule)[1]), 17,
    'key states: the small glyph is 17px — the enlargement is glyph as well as box');
  ok(!/\.cq-key-wide\s*\{[^}]*height/.test(np),
    'parity: the wide zero carries no height of its own — width is its only difference');
  ok(/\.cq-key-small\.cq-key-wide \{[^}]*max-width: none/.test(cq),
    'key states: the small zero escapes its class\u2019s width cap — as wide as its seat, at the small height and glyph');
  ok(/\.cq-key-small \{[^}]*border: 2px solid var\(--pc-rim\)/.test(cq),
    'key states: the small key wears its rim border — its Button Whites face has a visible boundary');
  const keypadKeyBody = /\.keypad-key \{([^}]*)\}/.exec(modal)[1];
  ok(!/(^|;)\s*width\s*:/.test(keypadKeyBody),
    'parity: no keypad key declares a width — the fluid grid contains every key in the card');
  ok(/(^|;)\s*min-width: 0;/.test(keypadKeyBody),
    'parity: every keypad key carries min-width: 0 — a key\u2019s content can never force its column wider or paint the key outside it');
  ok(/\.keypad-key \{[^}]*min-height: 56px/.test(modal),
    'parity: the keypad\u2019s one key rule sets every key\u2019s height');
  ok(/\.keypad-key\.confirm\.super-confirm > \* \{[^}]*flex-shrink: 1; min-width: 0;/.test(modal),
    'parity: the Super confirm\u2019s icons can shrink inside the one-column key — the row fits the Enter column instead of widening it or spilling past its border');
  /* The dialog's equal columns, recomputed from the
   * declared values (the count-calculator-box method):
   * the card's content width at its cap, the grid's
   * gap, and the Super confirm row's min-content —
   * check at the confirm key's font, arrow, chest,
   * the row's two gaps, the key's border. The row is
   * WIDER than one equal share: that is the load the
   * zero floor carries. Under a bare 1fr template the
   * same arithmetic puts the Enter column at the row's
   * width and the digit columns at what remains — the
   * measured a139439 defect — so this block fails if
   * the template's floor ever comes back. */
  const lt = fs.readFileSync(path.join(__dirname, 'little-treasures.css'), 'utf8');
  const cardBody = /\.keypad-card \{([^}]*)\}/.exec(modal)[1];
  const contentW = Number(/max-width: (\d+)px/.exec(cardBody)[1])
    - 2 * Number(/border: (\d+)px/.exec(cardBody)[1])
    - 2 * Number(/padding: \d+px (\d+)px/.exec(cardBody)[1]);
  const gridBody = /\.keypad-grid \{([^}]*)\}/.exec(np)[1];
  const gridGap = Number(/gap: (\d+)px/.exec(gridBody)[1]);
  const share = (contentW - 3 * gridGap) / 4;
  const superRow = Number(/\.keypad-key\.confirm \{[^}]*font-size: (\d+)px/.exec(modal)[1])
      * Number(/\.lt-icon \{\s*display: inline-block;\s*width: ([\d.]+)em/.exec(lt)[1])
    + Number(/\.keypad-ok-arrow \{ width: (\d+)px/.exec(modal)[1])
    + Number(/\.keypad-ok-chest-icon \{ width: (\d+)px/.exec(modal)[1])
    + 2 * Number(/\.keypad-key\.confirm\.super-confirm:not\(\[hidden\]\) \{[^}]*gap: (\d+)px/.exec(modal)[1])
    + 2 * Number(/border: (\d+)px/.exec(keypadKeyBody)[1]);
  ok(superRow > share,
    'parity: the Super confirm row (' + superRow + 'px) is wider than one equal dialog column (' + share + 'px) — the zero floor is load-bearing, not decorative');
  const zeroFloored = /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/.test(gridBody);
  const enterW = zeroFloored ? share : superRow;
  const digitW = zeroFloored ? share : (contentW - 3 * gridGap - superRow) / 3;
  eq(enterW, digitW,
    'parity: the dialog\u2019s Enter is exactly one digit column wide (' + enterW + 'px) at the card\u2019s widest — equal by construction');
  ok(!/\.keypad-key\.(keypad-zero|keypad-back)[^{]*\{[^}]*height/.test(modal + np),
    'parity: no keypad key carries a height of its own');
  /* Both quest pages link the shared sheet. */
  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    ok(fs.readFileSync(path.join(__dirname, page), 'utf8')
      .includes('href="number-pad.css"'),
      'parity: ' + page + ' links the shared keypad geometry');
  }
  ok(html.includes('href="number-pad.css"'),
    'parity: count-quest.html links the shared keypad geometry');
}

console.log(`count-staged-entry: ${checks} checks passed`);
