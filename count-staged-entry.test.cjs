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
 * judged per digit. One-digit answers keep direct
 * tap-commit exactly as before.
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
 * one set of fractions — digit 1 unit, zero 1.5, backspace
 * and check 0.75 each, calculator order everywhere.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const files = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'count-pad.js', 'count-arrival.js', 'count-quest.js'];
const scripts = files.map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

/* Boot with a parent-set counting span, the settings the
 * Parental Settings UI can write (dual-range 0–100). */
function bootSpan(span, scenario) {
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' +
      (scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  files.forEach((f, i) => {
    dom.window.eval(scripts[i]);
    if (f === 'word-quest-settings.js') {
      const d = { minSounds: 3, maxSounds: 3,
        decoding: { minSounds: 3, maxSounds: 3 },
        categories: { arithmetic: true, words: false, counting: true },
        operations: { decoding: true, encoding: true },
        sync: { arithmetic: false, words: false, counting: false },
        numbersRanges: null,
        counting: { encoding: span, decoding: span },
        countOperations: { encoding: true, decoding: false } };
      dom.window.WordQuestSettings.read = () => d;
    }
  });
  return dom;
}
function key(doc, d) { return doc.querySelector(`#digit-pad [data-digit="${d}"]`); }
function act(doc, a) { return doc.querySelector(`#digit-pad [data-action="${a}"]`); }
function eqSpans(doc) {
  return [...doc.querySelectorAll('#count-equation > span')]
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
   * backspace and check in the bottom row after the zero. */
  deep([...doc.querySelectorAll('#digit-pad [data-digit]')]
    .map((b) => b.dataset.digit).join(''), '7894561230',
    'staged pad: calculator order, zero last of the digits');
  deep([...doc.querySelectorAll('#digit-pad [data-action]')]
    .map((b) => b.dataset.action), ['back', 'ok'],
    'staged pad: backspace then check complete the bottom row');
  eq(act(doc, 'ok').disabled, true,
    'staged: the check is disabled while the composition is empty');
  const statsBefore = dom.window.CountingQuest.statText();
  /* The old brick path first: a tap on 0 before anything
   * else. Under per-digit commit this locked 0 for the
   * whole exercise; staged, it merely composes a 0. */
  key(doc, '0').click();
  deep(eqSpans(doc), ['0', '?'], 'staged: the leading tap composes, unjudged');
  eq(key(doc, '0').disabled, false, 'staged: the zero key is NOT locked');
  key(doc, '6').click();
  deep(eqSpans(doc), ['6', '?'],
    'staged: a leading zero is replaced, not kept (the keypad rule)');
  key(doc, '1').click();
  deep(eqSpans(doc), ['6', '1'], 'staged: 61 stands composed');
  key(doc, '7').click();
  deep(eqSpans(doc), ['6', '1'],
    'staged: a full composition ignores further digits');
  /* Wrong submission: the composed number's name, no lock,
   * the composition stands for editing. */
  act(doc, 'ok').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'staged: 61 is not 60 — no completion');
  deep(eqSpans(doc), ['6', '1'], 'staged: the wrong composition stands');
  eq(key(doc, '1').disabled, false, 'staged: nothing locked by the wrong submission');
  eq(act(doc, 'ok').disabled, false, 'staged: the check stays live for the retry');
  /* Fix it by editing, then submit the answer. */
  act(doc, 'back').click();
  deep(eqSpans(doc), ['6', '?'], 'staged: backspace edits the composition');
  key(doc, '0').click();
  deep(eqSpans(doc), ['6', '0'], 'staged: 60 stands composed');
  act(doc, 'ok').click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'staged: the corrected submission completes the exercise');
  eq(doc.getElementById('count-equation').textContent, '60',
    'staged: the numeral stands revealed whole');
  eq(act(doc, 'ok').disabled, true,
    'staged: the finished board is inert under its party, check included');
  eq(key(doc, '6').disabled, true,
    'staged: the finished board\u2019s digits are inert too');
  const statsAfter = dom.window.CountingQuest.statText();
  const count = (s) => Number(/Encounters completed: (\d+)/.exec(s)[1]);
  const firsts = (s) => Number(/First-tap completions: (\d+)/.exec(s)[1]);
  eq(count(statsAfter), count(statsBefore) + 1, 'staged: the exercise counts once');
  eq(firsts(statsAfter), firsts(statsBefore),
    'staged: the wrong submission spent the first-try credit, as a wrong tap does');
  dom.window.close();
}

/* ---- keypad parity: one geometry source, one set of fractions ---- */
{
  const np = fs.readFileSync(path.join(__dirname, 'number-pad.css'), 'utf8');
  const cq = fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8');
  const modal = fs.readFileSync(path.join(__dirname, 'keypad-modal.css'), 'utf8');
  /* Count: digit rows of three 86px units; the bottom row
   * is 1.5 + 0.75 + 0.75 of the same unit. */
  ok(/\.cq-drow \{[^}]*grid-template-columns: repeat\(3, 86px\)/.test(np),
    'parity: Count digit rows are three units in the shared sheet');
  const bottom = /\.cq-drow-bottom \{([^}]*)\}/.exec(np)[1];
  const cols = [...bottom.matchAll(/calc\(86px \* ([\d.]+)\)/g)]
    .map((m) => Number(m[1]));
  deep(cols, [1.5, 0.75, 0.75],
    'parity: Count bottom row is zero 1.5, backspace 0.75, check 0.75');
  eq(cols.reduce((a, b) => a + b, 0), 3,
    'parity: the bottom row spans the same 3 units as a digit row');
  /* Keypad: a twelve-unit grid — digit 4, zero 6, actions
   * 3 each — the same fractions (1, 1.5, 0.75). */
  ok(/\.keypad-grid \{[^}]*grid-template-columns: repeat\(12, 1fr\)/.test(np),
    'parity: the keypad grid is twelve units in the shared sheet');
  const spanOf = (sel) => Number(
    new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      ' \\{[^}]*grid-column: span (\\d+)').exec(np)[1]);
  const digit = spanOf('.keypad-grid .keypad-key');
  const zero = spanOf('.keypad-grid .keypad-key.keypad-zero');
  eq(zero / digit, 1.5, 'parity: the keypad zero is 1.5x its digit key');
  const backRule = /\.keypad-grid \.keypad-key\.keypad-back,\s*\.keypad-grid \.keypad-key\.confirm \{[^}]*grid-column: span (\d+)/.exec(np);
  ok(!!backRule, 'parity: backspace and check share one seat rule');
  eq(Number(backRule[1]) / digit, 0.75,
    'parity: the keypad backspace and check are 0.75x their digit key');
  /* Heights: one key height per pad, the zero included —
   * Count's from its live-key rule, the keypad's from its
   * single key rule (no per-key height override exists). */
  const liveH = Number(/\.cq-key-live \{[^}]*height: (\d+)px/.exec(cq)[1]);
  const wideH = Number(/\.cq-key-wide \{[^}]*height: (\d+)px/.exec(np)[1]);
  eq(wideH, liveH, 'parity: Count\u2019s zero stands at the standard key height');
  ok(/\.keypad-key \{[^}]*min-height: 56px/.test(modal),
    'parity: the keypad\u2019s one key rule sets every key\u2019s height');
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
