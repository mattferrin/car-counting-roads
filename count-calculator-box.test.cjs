'use strict';
/* Count Solve — the calculator box (Matt, 2026-12-30).
 *
 * His main concern, from playing the arrival build: when
 * the keypad appears, the child can't see the box she is
 * typing into — the composed digits and ?? placeholders
 * live up in the equation, far from the pad. So the pad
 * now sits inside a BOX in the math answer keypad's card
 * language, and the entry display is REPEATED at the top
 * of the box: the same slots, rendered from the same
 * encounter state by the same render pass, so the two
 * strips can never drift. The strip also carries the
 * question's Hear again in a second seat of the same
 * control (one handler, one replay through the speech
 * door) — and NO speaker for the typed number, which he
 * considered and rejected: digit taps already speak
 * their names.
 *
 * Superseded in part (Matt, 2026-12-31): the equation
 * bar's own copy of the slots is gone — stacked over the
 * real question ("How many?" over the counted things),
 * the bar showed a "?"-only box that asked nothing. The
 * strip is the entry display's only host while the
 * question is open, and the reveal lives in the
 * QUESTION BOX (PR #400): the committed answer stands
 * there with the number ribbon behind it, and the bar's
 * shell renders no box in any encoding state (PR #405).
 * What this suite pinned as strip == equation at every
 * step is now pinned as the hosts' contract: while
 * asking, the strip carries the slots and the bar's
 * equation is hidden and empty; at the reveal, the
 * strip and the question box's reveal host carry the
 * answer.
 *
 * Refined (Matt, 2026-12-31): the reveal COMPLETES the
 * question, never replaces it — everywhere else in the
 * app the question stays standing and the answer fills
 * it (the arithmetic equation keeps its operands and
 * the answer fills its slot; the gapped word stays and
 * becomes whole). So at the reveal "How many?" STAYS
 * in the box, small above, and her number joins it big
 * beneath: hierarchy by size, not by eviction. The box
 * wears its answered state (cq-answered) for exactly
 * the states where the reveal stands.
 *
 * Two of his constraints ride along, pinned here:
 *  - the box is a FRAME, not a shrink: the keys keep
 *    their kids-game scale (86×96, the zero spanning
 *    its two bottom columns, the check tall as Enter)
 *    and the box grows to fit them;
 *  - exploratory taps stay free: a digit tap speaks its
 *    name and previews it — no penalty, no lock, no
 *    emphasis — the #294 wrong-pick behaviour, generalised
 *    by the separate-submit model (2026-12-30): no tap is
 *    wrong any more, because no tap is an answer; the
 *    pad's check is.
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
 * in count-staged-entry.test.cjs alike. */
const { bootSpan, key, act, html, scripts } =
  require('./test-helpers/count-span-boot.cjs');

function slotsOf(sel, doc) {
  return [...doc.querySelectorAll(sel + ' > span')]
    .map((s) => ({ text: s.textContent, cls: s.getAttribute('class') || '' }));
}
const eqSlots = (doc) => slotsOf('#count-equation', doc);
const stripSlots = (doc) => slotsOf('#entry-slots', doc);
const revealSlots = (doc) => slotsOf('#question-reveal', doc);
/* The hosts' contract (2026-12-31): while the question
 * is open the strip alone carries the slots — the bar's
 * equation is hidden and empty, so the page carries
 * exactly one "?" (the strip's). At the reveal the
 * answer stands in the QUESTION BOX's reveal host, under
 * the prompt — which stays standing, small above it —
 * and the strip carries it too; the bar stays hidden
 * and empty in EVERY state. And the
 * bar's SHELL renders no box in any of these states
 * either (Matt's device verdict on the reveal build:
 * the emptied card still stood over the question; with
 * Start retired the shell has no tenant left in any
 * encoding state): count-arrival.js drives the shell's
 * hidden flag, set at every arrival render. */
function syncEq(doc, step, revealed) {
  deep(eqSlots(doc), [],
    'the bar carries no slots in any state: ' + step);
  eq(doc.getElementById('count-equation').hidden, true,
    'the bar equation stays hidden in every state: ' + step);
  eq(doc.querySelector('.eqbar').hidden, true,
    'the bar SHELL renders no box in this state: ' + step);
  if (revealed) {
    deep(stripSlots(doc), revealSlots(doc),
      'strip == question reveal at the reveal: ' + step + ' (text and slot class, in order)');
    eq(doc.getElementById('question-reveal').hidden, false,
      'the question box stands the answer at the reveal: ' + step);
    eq(doc.getElementById('question-prompt').hidden, false,
      'the question STAYS standing at the reveal — the answer completes it, nothing is evicted: ' + step);
    eq(doc.getElementById('question-prompt').textContent, 'How many?',
      'the standing line is the question itself: ' + step);
    ok(doc.getElementById('question-box').classList.contains('cq-answered'),
      'the box wears its answered state at the reveal — the question small above, the number dominant: ' + step);
  } else {
    deep(revealSlots(doc), [],
      'the question reveal carries no slots while asking: ' + step);
    eq(doc.getElementById('question-reveal').hidden, true,
      'the question reveal is hidden while asking: ' + step);
    eq(doc.getElementById('question-prompt').hidden, false,
      'the prompt stands while asking: ' + step);
    ok(!doc.getElementById('question-box').classList.contains('cq-answered'),
      'the box wears no answered state while asking — the question stands at its asking size: ' + step);
  }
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
  next.click();
  next.click();
}

/* ---- structure: the pad lives in the box, the strip on top ---- */
{
  const dom = bootSpan({ lower: 0, upper: 10 });
  const doc = dom.window.document;
  const box = doc.getElementById('calculator-box');
  ok(box, 'structure: the calculator box exists');
  eq(box.parentElement.id, 'digit-zone',
    'structure: the box sits in the digit zone (the page is unchanged around it)');
  eq(box.querySelector('#digit-pad'), doc.getElementById('digit-pad'),
    'structure: the pad is inside the box');
  const strip = box.querySelector('.cq-entry-strip');
  ok(strip, 'structure: the entry strip is in the box');
  eq(box.firstElementChild, strip,
    'structure: the strip stands at the TOP of the box, above the pad');
  ok(strip.querySelector('#entry-slots'),
    'structure: the strip carries the entry slots');
  const replay = strip.querySelector('#entry-replay');
  ok(replay, 'structure: the strip carries the Hear again seat');
  eq(replay.textContent.trim(), 'Hear again',
    'structure: the strip seat is the Hear again control, same words');
  ok(replay.querySelector('use').getAttribute('href').includes('speak'),
    'structure: the strip seat wears the speaker artwork');
  eq(box.querySelectorAll('button').length,
    doc.querySelectorAll('#digit-pad button').length + 1,
    'structure: the box adds exactly one control — no speaker for the typed number, no extra buttons');
  dom.window.close();
}

/* ---- the staged drive: the hosts' contract at every step ---- */
{
  const dom = bootSpan({ lower: 58, upper: 62 });
  const doc = dom.window.document;
  let guard = 0;
  while (served(doc) !== 60 && guard++ < 12) { completeCurrent(dom); advance(dom); }
  eq(served(doc), 60, 'drive: a served 60 (the #298 drive, at the strip)');
  syncEq(doc, 'the empty composition');
  deep(stripSlots(doc).map((s) => s.text), ['?', '?'],
    'strip: both ?? stand in the box before typing — what she is typing into is visible at the pad');
  key(doc, '0').click();
  syncEq(doc, 'a leading 0 composes');
  key(doc, '6').click();
  syncEq(doc, 'the leading zero is replaced');
  key(doc, '1').click();
  syncEq(doc, '61 composed');
  deep(stripSlots(doc).map((s) => s.text), ['6', '1'],
    'strip: 61 stands in the box as it is typed');
  key(doc, '7').click();
  syncEq(doc, 'a full composition ignores further digits — the strip does not grow');
  eq(stripSlots(doc).length, 2, 'strip: still exactly two slots when full');
  act(doc, 'ok').click();
  /* CLEAR (the entry package, 2026-12-30): the wrong
   * submission clears the entry — the strip is the
   * display's one host while asking, so the clear is
   * one clear; then a fresh composition starts fresh. */
  syncEq(doc, 'the wrong submission clears');
  deep(stripSlots(doc).map((s) => s.text), ['?', '?'],
    'strip: the cleared entry stands empty in the box — nothing resurrects 61');
  key(doc, '6').click();
  syncEq(doc, 'a fresh composition starts fresh');
  key(doc, '0').click();
  syncEq(doc, '60 composed');
  act(doc, 'ok').click();
  syncEq(doc, 'the reveal', true);
  deep(stripSlots(doc), [{ text: '60', cls: 'q revealed' }],
    'strip: the revealed answer stands in the box too');
  dom.window.close();
}

/* ---- direct mode: one slot, taps preview, the check answers ---- */
{
  const dom = bootSpan({ lower: 0, upper: 10 });
  const doc = dom.window.document;
  eq(served(doc), 1, 'direct: the fresh session opens on 1');
  syncEq(doc, 'the direct exercise opens');
  deep(stripSlots(doc), [{ text: '?', cls: 'q' }],
    'direct: the strip shows its single slot');
  key(doc, '3').click(); // exploration: not the answer
  syncEq(doc, 'an exploratory tap previews in the strip alone');
  deep(stripSlots(doc), [{ text: '3', cls: 'q cq-preview' }],
    'direct: the explored digit stands faint in the strip — a preview, not an answer');
  eq(key(doc, '3').disabled, false,
    'direct: the explored key does NOT retire — taps are exploration, nothing locks');
  eq(key(doc, '1').disabled, false,
    'direct: the pad stays live after exploration — no lock');
  eq(doc.querySelectorAll('#digit-pad .cq-result').length, 0,
    'direct: no emphasis wears on an exploratory tap');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'direct: an exploratory tap completes nothing');
  key(doc, '5').click(); // a SMALL key: listen-only (the entry package)
  deep(stripSlots(doc), [{ text: '3', cls: 'q cq-preview' }],
    'direct: a small key composes nothing — the standing preview is untouched, costing nothing');
  key(doc, '2').click(); // another CHOICE tap: auto-replace
  deep(stripSlots(doc), [{ text: '2', cls: 'q cq-preview' }],
    'direct: a second choice tap swaps the preview, costing nothing');
  key(doc, '1').click();
  deep(stripSlots(doc), [{ text: '1', cls: 'q cq-preview' }],
    'direct: even the answer digit stands as a preview until the check');
  act(doc, 'ok').click();
  syncEq(doc, 'the check reveals the direct answer in the strip and the question box', true);
  deep(stripSlots(doc), [{ text: '1', cls: 'q revealed' }],
    'direct: the revealed slot stands in the box');
  dom.window.close();
}

/* ---- the box's chrome and the keys' scale (CSS, pinned) ---- */
{
  const np = fs.readFileSync(path.join(__dirname, 'number-pad.css'), 'utf8');
  const cq = fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8');
  const modal = fs.readFileSync(path.join(__dirname, 'keypad-modal.css'), 'utf8');
  const boxRule = /\.cq-calculator \{([^}]*)\}/.exec(np);
  ok(boxRule, 'box: its chrome is declared in the shared number-pad sheet');
  const cardRule = /\.keypad-card \{([^}]*)\}/.exec(modal);
  for (const decl of ['background: #fff', 'border: 1px solid rgba(35, 63, 84, .28)',
      'border-radius: 22px', 'box-shadow: 0 1px 0 rgba(35, 63, 84, .08)']) {
    ok(boxRule[1].includes(decl), 'box: the calculator box carries the keypad card\u2019s ' + decl);
    ok(cardRule[1].includes(decl), 'box: the keypad card itself carries ' + decl + ' (the same family, checked both ways)');
  }
  /* The frame never shrinks the keys: the pad's geometry
   * is the shared numpad's — the --np-* measures (86px
   * units, 96px key height), the wide zero, the tall
   * Enter — and no rule inside the box restyles a key.
   * The choice (live) class declares no size of its own:
   * a choice key's 86×96 is the grid area it fills. The
   * non-choice class's inset box (count-staged-entry
   * pins it smaller than the cell, centred) lives inside
   * the grid and never reaches this arithmetic. */
  ok(/\.cq-digit-pad \{[^}]*grid-template-columns: var\(--np-key-w\)/.test(np),
    'keys: the pad is one grid — its tracks are the shared measures');
  const live = /\.cq-key-live \{([^}]*)\}/.exec(cq)[1];
  ok(!/(^|;)\s*(width|height)\s*:/.test(live),
    'keys: the live key declares no size of its own — its 86×96 is the grid area it fills, so the box did not shrink it');
  ok(!/\.cq-calculator[^{]*\.cq-key/.test(np + cq),
    'keys: no rule inside the calculator box restyles a key');
  ok(!/\.cq-calculator \{[^}]*height/.test(np),
    'keys: the box declares no height of its own — it grows to fit the pad');
  /* The shell's hidden flag carries its own display
   * rule in the page's sheet (the discipline the
   * equation's flag already follows): without it, any
   * sheet's display on the element would defeat the
   * flag and the empty card would stand again. */
  ok(/\.eqbar\[hidden\] \{ display: none; \}/.test(cq),
    'shell: the bar\u2019s hidden flag has its display rule in count-quest.css');

  /* The reveal's hierarchy, as the sheets express it
   * (Matt, 2026-12-31): the question shrinks, the number
   * dominates — by SIZE, never by eviction. The asking
   * prompt stands at its declared size; in the box's
   * answered state the same line stands smaller; the
   * revealed number wears the equation's own revealed
   * size, 1.8em over the base sheet's equation clamp —
   * at the clamp's floor that is 1.8 × 28px, more than
   * three times the standing question line, so the
   * number is dominant at every viewport in the range. */
  const baseSheet = fs.readFileSync(path.join(__dirname, 'counting-base.css'), 'utf8');
  const askPrompt = /\.cq-question-prompt \{[^}]*font-size: (\d+)px/.exec(cq);
  ok(askPrompt, 'sizes: the asking question line declares its size');
  const answeredPrompt =
    /\.cq-question\.cq-answered \.cq-question-prompt \{[^}]*font-size: (\d+)px/.exec(cq);
  ok(answeredPrompt, 'sizes: the answered state declares the standing question small');
  ok(Number(answeredPrompt[1]) < Number(askPrompt[1]),
    'sizes: the answered question line (' + answeredPrompt[1] +
    'px) stands smaller than the asking one (' + askPrompt[1] + 'px)');
  const revealedRule = /\.equation \.q\.revealed \{[^}]*font-size: ([\d.]+)em/.exec(cq);
  ok(revealedRule, 'sizes: the revealed number declares its size in the equation\u2019s ems');
  const eqBase = /\.equation \{\s*font-size: clamp\((\d+)px,/.exec(baseSheet);
  ok(eqBase, 'sizes: the equation base declares its clamp floor');
  const revealedMin = Number(revealedRule[1]) * Number(eqBase[1]);
  ok(revealedMin >= 3 * Number(answeredPrompt[1]),
    'sizes: the number dominates — at its narrowest it renders ' + revealedMin +
    'px against the standing question\u2019s ' + answeredPrompt[1] + 'px, three times over');

  /* ---- containment arithmetic (Matt's device verdict,
   * 2026-12-30; the full-width Enter and the restored
   * choice enlargement are Matt's corrections of the
   * same day): recompute the box from the declared
   * measures and check it against the page column
   * across the phone design range. The keyboard is
   * inside the box and the box inside the column BY
   * CONSTRUCTION: the arithmetic reads the grid tracks
   * alone — never a key's own size — so which keys a
   * deal makes choices cannot move the box. If any
   * measure grows — a bigger gap, a wider padding, a
   * narrower Enter sneaking back — this arithmetic,
   * not a lucky width, is what fails.
   *
   * What gave for the full-width Enter, exactly: the
   * Enter column widened 58 → 86px; the column gap
   * narrowed 2 → 1px and the box's horizontal padding
   * 5 → 1px to pay for it; the digit keys kept their
   * full 86×96. The range floor moved 360 → 375px:
   * four full 86px columns are 344px before any gap,
   * padding or border, and the page column at 360px
   * is 336px — no gap arithmetic can fit them there. ---- */
  const base = fs.readFileSync(path.join(__dirname, 'counting-base.css'), 'utf8');
  const pageRule = /\.page \{([^}]*)\}/.exec(base)[1];
  const pagePad = Number(/padding: \d+px (\d+)px/.exec(pageRule)[1]);
  const pageMax = Number(/max-width: (\d+)px/.exec(pageRule)[1]);
  const boxDecl = boxRule[1];
  const measure = (name) =>
    Number(new RegExp('--' + name + ': (\\d+)px').exec(boxDecl)[1]);
  const keyW = measure('np-key-w'), keyH = measure('np-key-h');
  const gapX = measure('np-gap-x');
  const padX = measure('np-pad-x');
  eq(keyW, 86, 'containment: the digit key keeps its full 86px width — containment is not funded by shrinking keys');
  eq(keyH, 96, 'containment: the digit key keeps its full 96px height');
  ok(!/--np-enter-w\s*:|var\(--np-enter-w\)/.test(np),
    'containment: no narrower Enter measure is declared or used in the shared sheet — the Enter column is a digit column, full width like the real numpad\u2019s');
  const borderW = Number(/border: (\d+)px solid/.exec(boxDecl)[1]);
  const widthCalc = /width: calc\(4 \* var\(--np-key-w\) \+ 3 \* var\(--np-gap-x\) \+ 2 \* var\(--np-pad-x\) \+ (\d+)px\)/
    .exec(boxDecl);
  ok(!!widthCalc, 'containment: the box width is declared as the grid arithmetic itself');
  eq(Number(widthCalc[1]), 2 * borderW,
    'containment: the width arithmetic closes with the box\u2019s own two borders');
  ok(boxDecl.includes('margin: 0 auto'),
    'containment: the box centres itself in the page column — equal left and right margins');
  ok(padX >= 1,
    'containment: the box keeps visible padding between the keyboard and its border — 1px is what the full-width Enter left at the range floor');
  const gridW = 4 * keyW + 3 * gapX;
  const boxW = gridW + 2 * padX + 2 * borderW;
  eq(gridW, 347, 'containment: the grid is 347px — four full columns and their three gaps');
  eq(boxW, 351, 'containment: the box is 351px — the grid, its padding and its borders, nothing else');
  for (const vw of [375, 390, 412, 430]) {
    const column = Math.min(vw, pageMax) - 2 * pagePad;
    ok(boxW <= column,
      'containment: at ' + vw + 'px wide the ' + boxW + 'px box fits the ' +
      column + 'px page column — the keyboard is inside the box, the box inside the page');
  }
}

/* ---- the strip's Hear again: the same replay, through the door ---- */
const { FakeAudioContext, fakeFetch, flush, until,
  makeEndAllSpeech } = require('./test-helpers/count-fake-audio.cjs');
function speechSources(from) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(from || 0)) {
    if (!ctx.voicesCtx) continue;
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const liveSpeech = (from) => speechSources(from).filter((s) => s.live);
const endAllSpeech = makeEndAllSpeech(liveSpeech);
const fakeScripts = scripts; // the shared boot's list, evaluated with the fake audio in place
function bootFake(scenario) {
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' + scenario,
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  for (const src of fakeScripts) dom.window.eval(src);
  return dom;
}

async function replaySection() {
  const from = FakeAudioContext.instances.length;
  const dom = bootFake('fresh');
  const doc = dom.window.document;
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'replay: sprites ready');
  /* Arrival Phases: no Start handoff — the dealt question
   * sounds on its own once the voices are ready. */
  await until(() => liveSpeech(from).length === 1, 'replay: the question sounds');
  await endAllSpeech(from);
  await flush();
  eq(dom.window.CountingQuest.arrivalState(), 'open', 'replay: the exercise is open');

  const stripBtn = doc.getElementById('entry-replay');
  const mainBtn = doc.getElementById('chant-replay');
  eq(stripBtn.disabled, false, 'replay: the strip seat is live when the exercise is');
  stripBtn.click();
  await until(() => liveSpeech(from).length >= 1,
    'replay: the strip seat replays the question through the speech door');
  eq(stripBtn.disabled, true,
    'replay: the strip seat locks for its own replay (the one replay lock)');
  eq(mainBtn.hidden, true,
    'replay: the top seat is simply away — the Start seat never carries the replay');
  const started = speechSources(from).length;
  stripBtn.click(); // disabled: a mash press starts nothing
  await flush();
  eq(speechSources(from).length, started,
    'replay: a press during the replay starts nothing new');
  await endAllSpeech(from);
  await flush();
  eq(stripBtn.disabled, false, 'replay: the strip seat frees with the replay');
  eq(mainBtn.hidden, true, 'replay: the top seat stays away');

  /* Exploratory taps stay free beside the box: a digit's
   * name sounds, nothing locks, nothing is emphasised,
   * and the next tap cuts the name and swaps the preview.
   * The check — pressed after the exploration — is what
   * completes the exercise. */
  key(doc, '7').click();
  await until(() => liveSpeech(from).length === 1, 'explore: the name sounds');
  const nameSrc = liveSpeech(from)[0];
  eq(key(doc, '1').disabled, false,
    'explore: the correct key stays live while the name sounds');
  eq(doc.querySelectorAll('#digit-pad .cq-result').length, 0,
    'explore: no emphasis for an exploratory tap');
  key(doc, '1').click();
  await flush();
  eq(nameSrc.stopped, true, 'explore: the next tap cuts the name and lands');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'explore: the correct tap is still only a preview — nothing completes');
  act(doc, 'ok').click();
  await endAllSpeech(from);
  await flush();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'explore: the check completes the exercise after free exploration');
  dom.window.close();
}

async function main() {
  await replaySection();
  console.log(`count-calculator-box: ${checks} checks passed`);
}
const watchdog = setTimeout(() => {
  console.error('count-calculator-box: timed out');
  process.exit(1);
}, 60000);
main().then(() => clearTimeout(watchdog))
  .catch((e) => { console.error(e); process.exit(1); });
