'use strict';
/* Count Solve × Pattern — the pattern strand in counting
 * sessions, unified (Matt, 2026-12-29 device verdict on
 * PR #251: Count Solve's own forked pattern step was NOT
 * unified enough — Undo in the wrong place, a different
 * forward button, no undo-back within the build, the pattern
 * not visible during the exercise the way Numbers
 * incorporates it, pattern elements mid-page and rendering
 * over other states after other buttons).
 *
 * This suite pins the fix at the level Matt set: pattern
 * behaviour on this page is state-by-state IDENTICAL to
 * Numbers, because it is the same code — the shared
 * PowerTen host over the shared session, presented through
 * the shared pattern entry (solve-pattern-host.js, the same
 * binding Word Solve wraps). Blocks:
 *   1. the weave on this page (win → visit → pick → landing
 *      → completion), mirroring word-quest-pattern.test.cjs;
 *   1b. the empty slot (2026-12-30): the visit left without
 *      a pick — the strip's Redo return on this host page,
 *      the pick made on the return visit, the same exercise
 *      resumed, the pick landing at its win;
 *   2. the state matrix: the same capture taken on
 *      addition-quest (booted through the pattern-rework
 *      helpers) and on this page at the same journey beats,
 *      asserted field-by-field equal;
 *   3. the fork is gone: no cq-pattern markup, classes or
 *      controller code remains, and the page's script list
 *      carries the shared host stack.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const suiteHelpers = require('./test-helpers/solve-pattern-suite-helpers.cjs');
const { sessionState, ledgerTotal, chipLabel } = suiteHelpers;
const helpers = require('./test-helpers/pattern-rework-helpers.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const controllerSrc = fs.readFileSync(path.join(__dirname, 'count-quest.js'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js',
  /* The page's seasonal stack, in its page order (2026-12-31):
   * the pattern palette's atomic-reveal gate settles on the
   * loader's marker, so a boot without the loader would leave
   * the palette waiting on a season that can never settle. */
  'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

const boot = suiteHelpers.makeBoot(html, scripts, { pretendToBeVisual: true });
function currentValue(dom) {
  const lines = dom.window.CountingQuest.rotationText().split('\n');
  const last = lines.find((l) => l.startsWith('last played: '));
  return last ? last.split(': ')[1] : null;
}
/* Complete the current encoding encounter: tap the current
 * value's digits in order on the pad. */
function completeCurrentCount(dom) {
  const doc = dom.window.document;
  const value = currentValue(dom);
  ok(value && value !== '—', 'an encounter is in play');
  for (const d of String(value)) {
    const key = doc.querySelector(`#digit-pad [data-digit="${d}"]:not(:disabled)`);
    ok(!!key, 'the digit ' + d + ' is tappable for ' + value);
    key.click();
  }
  /* A multi-digit value stages its entry: the composition
   * completes only at the check key. */
  const okKey = doc.querySelector('#digit-pad [data-action="ok"]:not(:disabled)');
  if (okKey) okKey.click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'the completion presents its party (' + value + ')');
  return value;
}
function expectedNext(dom) {
  return dom.window.PatternPlay
    .analyze(sessionState(dom).patternPlay).expectedNext;
}
function pickExpected(dom) {
  const doc = dom.window.document;
  const icon = expectedNext(dom);
  const btn = [...doc.querySelectorAll('.pattern-play-choice')]
    .find((b) => b.dataset.icon === icon);
  ok(!!btn, 'the palette offers the pattern continuation (' + icon + ')');
  btn.click();
  return icon;
}
function nextBtn(dom) { return dom.window.document.getElementById('new-mystery'); }

/* ---- 3 (first, it is cheap): the fork is gone ---- */
{
  ok(!html.includes('cq-pattern'), 'fork: no cq-pattern markup remains in the page');
  ok(!html.includes('pattern-step'), 'fork: no pattern-step section remains');
  ok(!html.includes('pattern-undo') && !html.includes('pattern-redo'),
    'fork: no page-owned pattern Undo/Redo buttons remain');
  ok(!controllerSrc.includes('cq-pattern') && !controllerSrc.includes('renderPattern'),
    'fork: the controller renders no pattern surface of its own');
  ok(!fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8').includes('cq-pattern'),
    'fork: the page sheet styles no pattern surface');
  for (const f of ['power-of-ten.js', 'quest-pattern-entry.js',
    'solve-pattern-host.js', 'count-quest-pattern.js', 'power-of-ten.css']) {
    ok(html.includes(f), 'host: the page loads ' + f);
  }
  /* Number entry (Matt, 2026-12-29; unified 2026-12-30;
   * numpad layout 2026-12-30): one layout everywhere — a
   * real numpad in calculator order with a wide zero and
   * the check tall as Enter; no format toggle on the page
   * or in settings. ONE pad serves every encoding
   * exercise: taps preview (single-digit answers) or
   * compose (multi-digit), and the pad's two action keys
   * — the Enter check and the backspace, each seated
   * only while it can act — serve every digit count
   * (the separate-submit model; count-staged-entry and
   * count-quest pin the behaviour). */
  const padSrc = fs.readFileSync(path.join(__dirname, 'count-pad.js'), 'utf8');
  ok(padSrc.includes("'7894561230'") && !padSrc.includes('cq-drow'),
    'pad: the digit pad is built as one flat grid in calculator order');
  ok(padSrc.includes("actionKey('back'") &&
    padSrc.includes("dataset.action = 'ok'") &&
    padSrc.includes('pad.appendChild(checkKey());') &&
    controllerSrc.includes('CountPad.create'),
    'pad: one pad module builds every key (wide zero, backspace, Enter check) for every encoding exercise');
  ok(!/(pad|layout|format)-?(toggle|switch|select)/i.test(html + controllerSrc),
    'pad: no number-format toggle exists on the page');
  ok(!!fs.existsSync(path.join(__dirname, 'solve-pattern-host.js')),
    'host: the shared binding exists as one source');
  const wordWrapper = fs.readFileSync(path.join(__dirname, 'word-quest-pattern.js'), 'utf8');
  ok(wordWrapper.includes('SolvePatternHost.create'),
    'host: Word Solve wraps the same shared binding — no second copy');
}

/* ---- 1: the weave, mirroring the word suite ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const w = dom.window;
  const doc = w.document;

  eq(chipLabel(dom), '0 victories this session',
    'counter: the shared victory chip renders on this page at zero');
  /* The pad, as rendered: one flat grid, calculator order,
   * the zero wide on the bottom row, and the Enter check
   * ABSENT until a preview stands (submit-visibility),
   * the backspace likewise ABSENT until an entry stands
   * (delete-visibility) — ten keys at rest, both action
   * seats standing empty in the area map below. */
  const padOrder = [...doc.querySelectorAll('#digit-pad [data-digit]')]
    .map((b) => b.dataset.digit).join('');
  eq(padOrder, '7894561230',
    'pad: rendered key order is the calculator-order numpad grid');
  const zeroKey = doc.querySelector('#digit-pad [data-digit="0"]');
  ok(zeroKey.classList.contains('cq-key-wide'),
    'pad: the zero is the wide bottom key');
  eq(doc.querySelectorAll('#digit-pad button').length, 10,
    'pad: the ten digits alone — no backspace while nothing stands to delete, no Enter check while nothing stands to submit, no toggle, no extra keys');
  eq(doc.querySelectorAll('#digit-pad .cq-drow').length, 0,
    'pad: one flat grid — the old row wrappers are gone');
  /* The layout itself, pinned on the shared sheet (jsdom
   * lays nothing out; the real-browser drive measures the
   * same seats): the numpad area map — the check standing
   * tall as Enter in the right column across the bottom
   * two rows (NEVER a bottom-row seat of its own), the
   * zero spanning the bottom row's first two columns
   * (never a single column wide), Delete under the 3,
   * and the side column starting only at the 1-2-3 row.
   * The full cell-by-cell parse, and the arithmetic
   * keypad's identical map, are pinned in
   * count-staged-entry's parity section. */
  const npCss = fs.readFileSync(path.join(__dirname, 'number-pad.css'), 'utf8');
  const padRule = /\.cq-digit-pad \{([^}]*)\}/.exec(npCss)[1];
  const areas = /grid-template-areas:\s*([^;]*);/.exec(padRule)[1]
    .replace(/\s+/g, ' ');
  eq(areas, '"k7 k8 k9 ." "k4 k5 k6 ." "k1 k2 k3 enter" "zero zero del enter"',
    'pad geometry: the pad grid is the numpad area map — tall Enter, wide zero, Delete under the 3');
  ok(!npCss.includes('.cq-drow'),
    'pad geometry: no trace of the retired row geometry remains in the shared sheet');
  const wideRule = /\.cq-key-wide \{([^}]*)\}/.exec(npCss)[1];
  ok(wideRule.includes('width: 100%'),
    'pad geometry: the wide zero fills its two-column seat');
  eq(/height:/.test(wideRule), false,
    'pad geometry: the wide rule declares NO height of its own — the zero stands at its key class\u2019s height in every state (the class heights are pinned in count-staged-entry)');
  const enterRule = /\.cq-digit-pad \[data-action="ok"\] \{([^}]*)\}/.exec(npCss)[1];
  ok(enterRule.includes('grid-area: enter') && enterRule.includes('height: auto'),
    'pad geometry: the Enter seat releases the key height — the key is as tall as its two rows');
  eq(doc.querySelector('#digit-pad [data-action="back"]'), null,
    'pad: no backspace stands at rest in an encoding exercise (delete-visibility) — it seats when an entry stands');
  /* The Enter check at rest (submit-visibility): it is
   * ABSENT — its seat stands empty in the area map — and
   * with nothing on the pad to press, nothing can be
   * submitted at all. (On the pre-convergence code the
   * check stood here plain and enabled; this block is
   * that behaviour's negative control.) */
  const restCheck = doc.querySelector('#digit-pad [data-action="ok"]');
  eq(restCheck, null, 'pad: no Enter check stands while no preview stands');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'pad: nothing completes at rest');
  eq(ledgerTotal(dom), 0,
    'pad: nothing counts at rest — there is nothing to submit');
  eq(ledgerTotal(dom), 0, 'counter: the shared ledger starts empty');
  ok(!!doc.getElementById('quest-pattern-strip'),
    'the page carries the shared pattern strip element');
  eq(doc.body.classList.contains('pattern-entry'), false,
    'entry: the session opens on the exercise, not a pattern step');

  /* Win 1: the counting win counts, identically to a Solve win. */
  const first = completeCurrentCount(dom);
  eq(ledgerTotal(dom), 1, 'win 1: the counting win counts in the shared ledger');
  eq(chipLabel(dom), '1 victories this session',
    'win 1: the counter increments on this page');
  const rotationAtParty = w.CountingQuest.rotationText();
  ok(!!sessionState(dom).patternPlay.proposal,
    'win 1: the win planned the visit (a proposal is waiting)');

  /* Next presents the pattern step — the cadence from Solve. */
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'cadence: the pattern step follows the counted win');
  ok(doc.querySelectorAll('.pattern-play-choice').length >= 2,
    'cadence: the visit offers the shared palette');
  const firstUse = doc.querySelector('.pattern-play-choice use');
  ok(!!firstUse && !!doc.querySelector(firstUse.getAttribute('href')),
    'cadence: the palette icons are the real shared artwork (quest sprite loaded)');
  ok(doc.querySelector('#celebrate-banner .victory-shelf'),
    'cadence: the shared shelf presents inside the banner');
  eq(w.CountingQuest.rotationText(), rotationAtParty,
    'interlude: the counting rotation state is identical inside the visit');
  eq(doc.getElementById('encounter').hidden, true,
    'isolation: the encounter steps aside for the visit');

  /* The pick is a stash: chosen, held, NOT counted. */
  const pick1 = pickExpected(dom);
  eq(sessionState(dom).patternPlay.stash, pick1,
    'stash: the pick is held for the next exercise');
  eq(ledgerTotal(dom), 1, 'stash: a pick alone never counts');

  /* Undo inside the visit takes the pick back (the button is
   * the shared combined Undo/Redo in the pattern area), and
   * Redo restores it — the undo-back Matt found missing. */
  const undoBtn = doc.querySelector('.pattern-play-undo');
  ok(!!undoBtn, 'undo: the visit carries the shared Undo button in the pattern area');
  undoBtn.click();
  eq(sessionState(dom).patternPlay.stash, null,
    'undo: the pick is taken back inside the visit');
  const redoBtn = doc.querySelector('.pattern-play-undo');
  ok(!!redoBtn, 'redo: the same button now offers the put-back');
  redoBtn.click();
  eq(sessionState(dom).patternPlay.stash, pick1,
    'redo: the pick is restored');

  /* Leaving the visit resumes the rotation exactly where it
   * left off. */
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'resume: the visit is left behind');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'resume: the banner closes for the next exercise');
  eq(doc.getElementById('encounter').hidden, false,
    'resume: the next exercise is up');
  const second = currentValue(dom);
  ok(second !== first, 'resume: a different counting exercise follows');

  /* The pattern being built rides the exercise at the top —
   * visible on the strip, with the strip Undo beside the
   * pending pick, exactly as on a Solve exercise (Matt's
   * defects 3 and 4: no undo-back, pattern not visible). */
  const stripUndo = doc.querySelector('#quest-pattern-strip .pattern-play-undo');
  ok(!!stripUndo, 'strip: the strip Undo rides the exercise beside the pending pick');
  eq(stripUndo.dataset.surface, 'strip', 'strip: the Undo is the strip surface');
  ok(!!doc.querySelector('#quest-pattern-strip .pattern-play-pending-icon'),
    'strip: the pending pick rides its circle on the strip during the exercise');
  stripUndo.click();
  ok(doc.body.classList.contains('pattern-entry'),
    'return visit: the strip Undo re-opens the pattern step');
  eq(doc.getElementById('encounter').hidden, true,
    'return visit: the exercise steps aside');
  eq(sessionState(dom).patternPlay.stash, null,
    'return visit: the pick is set aside, held for Redo');
  const redoBtn2 = doc.querySelector('.pattern-play-undo');
  ok(!!redoBtn2, 'return visit: the visit offers the put-back');
  redoBtn2.click();
  eq(sessionState(dom).patternPlay.stash, pick1,
    'return visit: Redo restores the pick');
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'return visit: leaving returns to the exercise');
  eq(currentValue(dom), second,
    'return visit: the SAME exercise resumes — nothing was re-dealt');
  eq(doc.getElementById('encounter').hidden, false,
    'return visit: the exercise is back up');

  /* No leakage: pressing the exercise's own buttons after the
   * visit must not conjure pattern elements over the page —
   * the palette exists only inside a visit, and pattern
   * nodes live only in the strip / banner shelf areas. */
  eq(doc.querySelectorAll('.pattern-play-choice').length, 0,
    'leakage: no palette choices exist outside a visit');
  eq(doc.querySelectorAll('main .pattern-play, main .pattern-play-choice, ' +
    'main .pattern-play-undo').length, 0,
    'leakage: no pattern controls render inside the exercise region');
  doc.querySelector('#chant-replay') &&
    doc.getElementById('chant-replay').hidden === false &&
    doc.getElementById('chant-replay').click();
  eq(doc.querySelectorAll('.pattern-play-choice').length, 0,
    'leakage: other buttons after the visit conjure no palette');

  /* Win 2: the stash lands on it. */
  completeCurrentCount(dom);
  eq(ledgerTotal(dom), 2, 'win 2: the second win counts');
  eq(sessionState(dom).patternPlay.icons.length, 1,
    'landing: the stashed pick landed on the win');
  eq(sessionState(dom).patternPlay.icons[0], pick1,
    'landing: the landed icon is the pick');
  eq(sessionState(dom).patternPlay.stash, null,
    'landing: the stash is spent');

  /* Visit 2 + win 3: the completing landing counts the
   * pattern bonus with the win, and the party is the shared
   * pattern celebration. */
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'cadence: the pattern step follows the second win too');
  const pick2 = pickExpected(dom);
  ok(pick2 !== pick1, 'the continuation differs from the first pick');
  nextBtn(dom).click();
  const before = ledgerTotal(dom);
  completeCurrentCount(dom);
  eq(ledgerTotal(dom), before + 2,
    'completion: the completing win counts the win AND the pattern bonus');
  eq(chipLabel(dom), (before + 2) + ' victories this session',
    'completion: the counter shows win + bonus');
  eq(sessionState(dom).patternPlay.completedCycles, 1,
    'completion: the pattern cycle completed');
  ok(!!doc.querySelector('#celebrate-banner .qc-pattern-stage'),
    'completion: the party is the shared pattern celebration');

  /* Counting play never touches the arithmetic journey. */
  const journey = sessionState(dom).journey;
  eq(journey.active, null, 'isolation: no arithmetic exercise was started');
  eq(journey.obligation, null, 'isolation: no obligation was planned');
  eq(journey.reservation, null, 'isolation: no reservation was made');
  dom.window.close();
}

/* ---- 1b: the empty slot — the visit left without a pick ----
 * The symmetric return on a host page (Matt, 2026-12-30):
 * win 1 plans the visit; she leaves it WITHOUT picking, so
 * the next exercise's slot stands unresolved — and the
 * strip carries the Redo face of the return, through the
 * host's own availability declaration (no journey stands
 * on this page). The return visit opens with nothing
 * held, the pick is made there, the SAME exercise resumes,
 * and the pick lands at its win. */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
  const w = dom.window;
  const doc = w.document;

  completeCurrentCount(dom);
  eq(ledgerTotal(dom), 1, 'empty slot: win 1 counts');
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'empty slot: the pattern step follows the win');
  /* Leave without picking: the visit's pick was never made. */
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'empty slot: the visit is left behind, unpicked');
  eq(doc.getElementById('encounter').hidden, false,
    'empty slot: the next exercise is up');
  eq(sessionState(dom).patternPlay.stash, null,
    'empty slot: no stash stands for the exercise');
  eq(sessionState(dom).patternPlay.stashHeld, null,
    'empty slot: nothing is held either');
  const second = currentValue(dom);

  const stripRedo = doc.querySelector('#quest-pattern-strip .pattern-play-undo');
  ok(!!stripRedo, 'empty slot: the strip carries the return');
  eq(stripRedo.dataset.mode, 'redo',
    'empty slot: the return wears the Redo face');
  eq(stripRedo.dataset.surface, 'strip',
    'empty slot: the Redo is the strip surface');
  eq(stripRedo.querySelector('.pattern-play-undo-label').textContent, 'Redo',
    'empty slot: the button says Redo');
  ok(!!doc.querySelector('#quest-pattern-strip .pattern-play-slot'),
    'empty slot: the empty circle rides the strip');
  eq(doc.querySelector('#quest-pattern-strip .pattern-play-pending-icon'), null,
    'empty slot: no pending piece rides the circle');

  /* The return: the visit re-opens exactly as it first
   * opened — nothing held, the palette live. */
  stripRedo.click();
  ok(doc.body.classList.contains('pattern-entry'),
    'redo return: the pattern step re-opens');
  eq(doc.getElementById('encounter').hidden, true,
    'redo return: the exercise steps aside');
  eq(sessionState(dom).patternPlay.stash, null,
    'redo return: still no stash — the pick is yet to be made');
  eq(sessionState(dom).patternPlay.stashHeld, null,
    'redo return: nothing held for a put-back');
  eq(sessionState(dom).patternPlay.redoIcon, null,
    'redo return: no redo held either');
  const pick = pickExpected(dom);
  eq(sessionState(dom).patternPlay.stash, pick,
    'redo return: the pick is made on the return visit');

  /* Leaving resumes the SAME exercise, and the strip now
   * wears the return's other face. */
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'redo return: leaving returns to the exercise');
  eq(currentValue(dom), second,
    'redo return: the SAME exercise resumes — nothing was re-dealt');
  const stripUndo2 = doc.querySelector('#quest-pattern-strip .pattern-play-undo');
  ok(!!stripUndo2 && stripUndo2.dataset.mode === 'undo',
    'redo return: with the pick made, the seat carries the Undo face');
  ok(!!doc.querySelector('#quest-pattern-strip .pattern-play-pending-icon'),
    'redo return: the made pick rides its circle');

  /* The win lands the made pick, once. */
  completeCurrentCount(dom);
  eq(ledgerTotal(dom), 2, 'redo return: the exercise\u2019s win counts');
  eq(sessionState(dom).patternPlay.icons.length, 1,
    'redo return: the made pick landed on the win');
  eq(sessionState(dom).patternPlay.icons[0], pick,
    'redo return: the landed icon is the made pick');
  dom.window.close();
}

/* ---- decoding counts and visits the same way ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
  const doc = dom.window.document;
  eq(ledgerTotal(dom), 0, 'decode: the shared ledger starts empty');
  const target = [...doc.querySelectorAll('.cq-chip')]
    .find((b) => b.dataset.role === 'target');
  ok(!!target, 'decode: the target choice is up');
  target.click();
  eq(ledgerTotal(dom), 0, 'decode: the chip tap alone is a preview — nothing counts');
  doc.getElementById('cq-submit').click();
  eq(ledgerTotal(dom), 1, 'decode: the decoding win counts identically — at the ✓');
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'decode: the pattern step follows the decoding win');
  dom.window.close();
}

/* ---- 2: the state matrix — this page vs Numbers, beat by beat ----
 * The same capture on both pages at the same journey beats:
 * inside the pattern visit after a counted win, and back on
 * the exercise after leaving it. Every field must be equal:
 * that is what "identical, not similar" means in a test. */
function matrix(doc) {
  const strip = doc.getElementById('quest-pattern-strip');
  const banner = doc.getElementById('celebrate-banner');
  const undo = doc.querySelector('.pattern-play-undo');
  const prompt = doc.querySelector('.pattern-prompt');
  const next = doc.getElementById('new-mystery');
  return {
    stripAtTop: !!strip && !!strip.closest('.journey-region') &&
      !!(strip.compareDocumentPosition(banner) &
        doc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING),
    inVisit: doc.body.classList.contains('pattern-entry'),
    paletteCount: doc.querySelectorAll('.pattern-play-choice').length,
    paletteInArea: [...doc.querySelectorAll('.pattern-play-choice')]
      .every((b) => !!b.closest('.pattern-play')),
    undoInArea: !!undo && !!undo.closest('.pattern-play'),
    undoLabel: undo ? undo.textContent.trim().replace(/\s+/g, ' ') : null,
    promptText: prompt ? prompt.textContent : null,
    promptShown: prompt ? !prompt.hidden : null,
    nextShown: !!next && !next.hidden,
    nextEnabled: !!next && !next.disabled,
    shelfInBanner: !!doc.querySelector('#celebrate-banner .victory-shelf'),
    paletteOutsideVisit: doc.querySelectorAll(
      'main .pattern-play-choice, main .pattern-play-undo').length
  };
}

(async () => {
  /* Numbers: addition, one solved problem, into its visit. */
  const game = helpers.boot('addition', { range: helpers.RANGES.easy,
    problem: { a: 5, b: 5 } });
  /* jsdom scrollTo stub, as in the suite helpers: the quest
   * framing calls it on this drive's viewport. */
  game.w.scrollTo = () => {};
  try {
    await helpers.solveByGuess(game);
    await helpers.toPatternScreen(game);
    const mathVisit = matrix(game.d);
    /* Pick the expected continuation, then leave. */
    const icon = game.w.PatternPlay.analyze(
      helpers.sessionOf(game).patternPlay).expectedNext;
    helpers.pickIcon(game, icon);
    helpers.clickNext(game);
    await helpers.waitFor(() =>
      !game.d.body.classList.contains('pattern-entry'),
      'addition leaves the visit');
    const mathAfter = matrix(game.d);

    /* Counting: one completed exercise, into its visit. */
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
    const doc = dom.window.document;
    completeCurrentCount(dom);
    nextBtn(dom).click();
    ok(doc.body.classList.contains('pattern-entry'),
      'matrix: the counting visit opens');
    const countVisit = matrix(doc);
    pickExpected(dom);
    nextBtn(dom).click();
    ok(!doc.body.classList.contains('pattern-entry'),
      'matrix: the counting visit is left');
    const countAfter = matrix(doc);

    deep(countVisit, mathVisit,
      'matrix: inside the visit, Count Solve is state-by-state identical to Numbers');
    eq(countAfter.inVisit, mathAfter.inVisit,
      'matrix: both pages leave the visit behind');
    eq(countAfter.paletteCount, mathAfter.paletteCount,
      'matrix: no palette survives leaving, on either page');
    eq(countAfter.paletteOutsideVisit, mathAfter.paletteOutsideVisit,
      'matrix: no pattern controls inside the exercise region, on either page');
    eq(countAfter.stripAtTop, mathAfter.stripAtTop,
      'matrix: the strip stays at the top on both pages');
    const stripUndoCount = doc.querySelector(
      '#quest-pattern-strip .pattern-play-undo');
    const stripUndoMath = game.d.querySelector(
      '#quest-pattern-strip .pattern-play-undo');
    /* (the strip Undo rides the strip's own sequence row,
     * beside the pending pick — scoped to the strip here,
     * unlike the visit Undo above, which lives in the
     * pattern area the shelf presents.) */
    eq(!!stripUndoCount, !!stripUndoMath,
      'matrix: the strip Undo beside the pending pick matches Numbers');
    if (stripUndoCount && stripUndoMath) {
      eq(stripUndoCount.dataset.surface, stripUndoMath.dataset.surface,
        'matrix: the strip Undo is the same surface on both pages');
      eq(stripUndoCount.dataset.mode, stripUndoMath.dataset.mode,
        'matrix: the strip Undo is in the same mode on both pages');
    }
    dom.window.close();
  } finally {
    game.close();
  }
  console.log(`count-quest-pattern: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
