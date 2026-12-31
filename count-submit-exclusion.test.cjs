'use strict';
/* Count Solve — the entry package (Matt, 2026-12-30):
 * the universal submit rule on Count's own surfaces,
 * declared once in the shared ledger
 * (solve-submit-ledger.js) and consumed by the pad
 * (count-pad.js) and decoding (counting-decode.js).
 *
 * The matrix pinned here, each rule its own pin:
 *
 *   CLEAR — a wrong submit clears the entered number
 *     to empty at once, the check disarms, and the
 *     cleared state persists (no re-render resurrects
 *     it). Separate from:
 *   AUTO-REPLACE — a tap replaces the standing entry
 *     / starts the entry fresh, before a submit and
 *     after one. (#320 let the entry STAND after a
 *     wrong submit on the reasoning that free
 *     replacement made clearing unnecessary; Matt
 *     rejected the reasoning — the clear teaches, the
 *     replace is a convenience, neither substitutes
 *     for the other. Both are pinned, separately.)
 *   EXCLUSION — a wrong-submitted value can never be
 *     submitted twice in the same exercise: a choice
 *     key shrinks to the small presentation and can
 *     never preview, submit, or re-arm the check; a
 *     staged value re-composed never re-arms the
 *     check; a decoding chip can never be previewed
 *     or submitted again. SUBMITTING IS ONCE; HEARING
 *     IS NEVER REVOKED BY A SUBMIT (Matt's correction,
 *     2026-12-30, superseding the brief's "goes inert /
 *     hearing spent" reading) — and, since Matt's
 *     supersession later the same day, HEARING NEVER
 *     ENDS on the pad: the spent choice speaks in its
 *     new non-choice role on EVERY tap.
 *   HEARING NEVER ENDS — every pad key in a choice
 *     deal, choice or non-choice (small), speaks its
 *     digit's name on EVERY tap; a small key still
 *     composes nothing and is never submittable.
 *     (#347 rationed small-key hearing to once per
 *     exercise — the ledger's hear-once book — and
 *     Matt retired the rationing the same day: a key
 *     that sounds once and then goes quiet feels
 *     broken. The book itself survives in the ledger
 *     for its one remaining consumer, Count decoding's
 *     spent chip, and its contract stays pinned at the
 *     ledger block below.)
 *   DELETE — manual clearing of an unsubmitted entry
 *     works exactly as before, beside the auto-clear.
 *   SCORING — the first SUBMIT still carries the
 *     credit: a wrong submit spends it, taps never do.
 *
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- the ledger itself: the one declaration ----
 * Both halves pinned: the exclusion, and the hear-once
 * book — which the pad no longer consults (hearing
 * never ends there) but Count decoding's spent chip
 * still spends, so its contract must not drift. */
{
  delete globalThis.SolveSubmitLedger;
  require('./solve-submit-ledger.js');
  const L = globalThis.SolveSubmitLedger;
  const a = L.create();
  eq(a.excluded(7), false, 'ledger: nothing is excluded before any submit');
  a.recordWrong(7);
  eq(a.excluded(7), true, 'ledger: a wrong-submitted value is excluded');
  eq(a.excluded(8), false, 'ledger: other values stay submittable');
  eq(a.hear('3'), true, 'ledger: the first hearing of a key is allowed');
  eq(a.hear('3'), false, 'ledger: the second hearing of the same key is not');
  eq(a.hear('4'), true, 'ledger: hear-once is per key, not per exercise');
  const b = L.create();
  eq(b.excluded(7), false, 'ledger: a fresh ledger (the next exercise) excludes nothing');
  eq(b.hear('3'), true, 'ledger: a fresh ledger hears every key again');
  const cur = {};
  eq(L.forCur(cur), L.forCur(cur), 'ledger: one ledger per encounter state');
  ok(L.forCur({}) !== L.forCur(cur), 'ledger: distinct encounters, distinct ledgers');
}

/* ---- the pad, driven as a factory over stub state ----
 * Speech is counted at the pad's own door (deps), so
 * hearing is pinned on the calls themselves. */
function padDrive(cur) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="digit-pad"></div></body>',
    { runScripts: 'dangerously' });
  const doc = dom.window.document;
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'solve-submit-ledger.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'count-pad.js'), 'utf8'));
  const spoken = [];
  let completed = 0;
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
    getResultLock: () => null,
    cutFeedback: () => {},
    speakWrongName: (v) => spoken.push(v),
    renderEquation: () => {},
    completeEncounter: () => { completed++; },
  });
  pad.buildPad();
  const key = (d) => doc.querySelector(`#digit-pad [data-digit="${d}"]`);
  const act = (a) => doc.querySelector(`#digit-pad [data-action="${a}"]`);
  return { dom, pad, key, act, spoken,
    completed: () => completed };
}

/* ---- direct (choice) deals ---- */
{
  // Answer 5; the live set is {5 (target), 7 (near)}.
  const cur = { staged: false, value: 5, digits: ['5'], pos: 0, filled: '',
    rival: null, entry: '', preview: null, clean: true, complete: false };
  const d = padDrive(cur);
  eq(d.key('5').className.includes('cq-key-live'), true, 'direct: the target key stands enlarged');
  eq(d.key('3').className.includes('cq-key-small'), true, 'direct: a non-choice key stands small');

  /* HEARING NEVER ENDS + listen-only: the small key
   * speaks on its first tap and on every tap after;
   * it never previews, never arms. */
  d.key('3').click();
  deep(d.spoken, [3], 'hearing: a small key\u2019s first tap speaks its name');
  eq(cur.preview, null, 'listen-only: a small key composes nothing — no preview stands');
  ok(!d.act('ok').classList.contains('cq-armed'), 'listen-only: a small key never arms the check');
  d.key('3').click();
  d.key('3').click();
  deep(d.spoken, [3, 3, 3], 'hearing never ends: later taps on the same small key speak again');
  d.key('4').click();
  deep(d.spoken, [3, 3, 3, 4], 'hearing never ends: a different small key speaks on its taps too');

  /* Choice keys: unlimited hearing and preview, and
   * AUTO-REPLACE — each tap replaces the standing one. */
  d.key('7').click();
  d.key('7').click();
  eq(cur.preview, '7', 'choice: a choice tap previews');
  d.key('5').click();
  eq(cur.preview, '5', 'auto-replace: a new choice tap replaces the standing preview');
  deep(d.spoken, [3, 3, 3, 4, 7, 7, 5], 'choice: choice keys hear without limit before any submit');
  ok(d.act('ok').classList.contains('cq-armed'), 'choice: a standing preview arms the check');

  /* DELETE: manual clearing of an unsubmitted preview,
   * unchanged — the preview goes, nothing is scored
   * or spent. */
  d.act('back').click();
  eq(cur.preview, null, 'delete: backspace clears an unsubmitted preview by hand');
  ok(!d.act('ok').classList.contains('cq-armed'), 'delete: the check disarms with the preview');
  eq(cur.clean, true, 'delete: manual clearing spends nothing');

  /* WRONG SUBMIT: the name once, CLEAR, EXCLUSION. */
  d.key('7').click();
  eq(cur.preview, '7', 'wrong submit: the wrong choice stands previewed');
  d.act('ok').click();
  eq(d.spoken[d.spoken.length - 1], 7, 'wrong submit: the submitted number speaks its name once');
  eq(cur.preview, null, 'CLEAR: the wrong preview clears to empty at once');
  ok(!d.act('ok').classList.contains('cq-armed'), 'CLEAR: the check disarms on the clear');
  eq(cur.clean, false, 'scoring: the wrong submit spends the first-submit credit');
  eq(d.completed(), 0, 'wrong submit: nothing completes');
  const spentKey = d.key('7');
  ok(spentKey.classList.contains('cq-key-small'),
    'exclusion: the spent choice key shrinks to the small presentation');
  eq(spentKey.disabled, false,
    'exclusion: the spent key is NOT disabled — hearing is never revoked by a submit');
  /* The spent key's small-role hearing: hearing never
   * ends, so EVERY tap as a small key speaks — its
   * choice-life hearings before are beside the point,
   * nothing rations any of them — and no tap previews
   * or arms. */
  const sevensBefore = d.spoken.filter((v) => v === 7).length;
  spentKey.click();
  eq(d.spoken.filter((v) => v === 7).length, sevensBefore + 1,
    'hearing survives: the spent key speaks in its small role');
  eq(cur.preview, null, 'exclusion: the spent key\u2019s hearing sets no preview');
  ok(!d.act('ok').classList.contains('cq-armed'),
    'exclusion: the spent key\u2019s hearing never re-arms the check');
  spentKey.click();
  spentKey.click();
  eq(d.spoken.filter((v) => v === 7).length, sevensBefore + 3,
    'hearing never ends: the spent key speaks on every small-role tap');

  /* PERSISTENCE: a re-render (the pad rebuilds on every
   * state change) cannot resurrect the cleared entry
   * or the spent key\u2019s standing. */
  d.pad.buildPad();
  eq(cur.preview, null, 'persistence: a re-render does not resurrect the wrong answer');
  ok(d.key('7').classList.contains('cq-key-small') && !d.key('7').disabled,
    'persistence: a re-render keeps the spent key small, tappable, and unsubmittable');

  /* AUTO-REPLACE after a wrong submit: the next choice
   * tap starts the entry fresh. */
  d.key('5').click();
  eq(cur.preview, '5', 'auto-replace: after the clear, a fresh tap stands fresh');
  d.act('ok').click();
  eq(d.completed(), 1, 'direct: the correct submit completes');
  eq(cur.clean, false, 'scoring: completion after a wrong submit is not a first-submit completion');
  d.dom.window.close();
}

/* ---- direct: exclusion resets with the exercise ---- */
{
  const cur = { staged: false, value: 7, digits: ['7'], pos: 0, filled: '',
    rival: null, entry: '', preview: null, clean: true, complete: false };
  const d = padDrive(cur);
  ok(d.key('7').classList.contains('cq-key-live') && !d.key('7').disabled,
    'reset: in the next exercise the same digit is a live choice again');
  d.key('7').click();
  d.act('ok').click();
  eq(d.completed(), 1, 'reset: the once-spent value submits cleanly in a new exercise');
  eq(cur.clean, true, 'reset: the new exercise\u2019s first-submit credit is intact');
  d.dom.window.close();
}

/* ---- staged (composed-value) deals ---- */
{
  const cur = { staged: true, value: 60, digits: ['6', '0'], pos: 0, filled: '',
    rival: null, entry: '', preview: null, clean: true, complete: false };
  const d = padDrive(cur);
  /* No hearing at all in staged entry — never a
   * rationing; composition is seen, not heard: digits
   * are composition keys — composing 11 taps 1 twice,
   * unjudged. */
  d.key('6').click();
  d.key('1').click();
  eq(cur.entry, '61', 'staged: digits compose');
  deep(d.spoken, [], 'staged: composition taps stay silent, as they always were');
  ok(d.act('ok').classList.contains('cq-armed'), 'staged: a composed entry arms the check');
  d.act('ok').click();
  deep(d.spoken, [61], 'staged wrong submit: the composed number speaks its name once');
  eq(cur.entry, '', 'CLEAR (staged): the wrong composition clears to empty at once');
  ok(!d.act('ok').classList.contains('cq-armed'), 'CLEAR (staged): the check disarms');
  eq(cur.clean, false, 'scoring (staged): the wrong submit spends the first-submit credit');
  /* EXCLUSION on the value: re-composing 61 never
   * re-arms; the unarmed check submits nothing. */
  d.key('6').click();
  eq(cur.entry, '6', 'auto-replace (staged): after the clear, a tap starts the entry fresh');
  d.key('1').click();
  eq(cur.entry, '61', 'staged: the spent value may be composed again — composition is exploration');
  ok(!d.act('ok').classList.contains('cq-armed'),
    'exclusion (staged): the spent value does not re-arm the check');
  d.pad.submitPreview();
  eq(d.completed(), 0, 'exclusion (staged): the spent value cannot be submitted twice');
  deep(d.spoken, [61], 'exclusion (staged): the blocked re-submit speaks nothing, spends nothing');
  /* DELETE still edits by hand; a different value arms
   * and submits normally. */
  d.act('back').click();
  eq(cur.entry, '6', 'delete (staged): backspace edits the standing composition');
  d.key('0').click();
  ok(d.act('ok').classList.contains('cq-armed'), 'staged: a fresh value arms the check');
  d.act('ok').click();
  eq(d.completed(), 1, 'staged: the corrected value completes');
  d.dom.window.close();
}

/* ---- the page: a direct deal end to end ---- */
const { bootSpan } = require('./test-helpers/count-span-boot.cjs');
function eqSpans(doc) {
  return [...doc.querySelectorAll('#count-equation > span')]
    .map((s) => s.textContent);
}
{
  const dom = bootSpan({ lower: 0, upper: 10 });
  const doc = dom.window.document;
  const target = doc.querySelectorAll('#quantity-zone .cq-car').length;
  const key = (dgt) => doc.querySelector(`#digit-pad [data-digit="${dgt}"]`);
  const okKey = () => doc.querySelector('#digit-pad [data-action="ok"]');
  /* A small key on the real page: composes nothing. */
  const small = [...doc.querySelectorAll('#digit-pad [data-digit]')]
    .find((b) => b.classList.contains('cq-key-small'));
  small.click();
  deep(eqSpans(doc), ['?'], 'page: a small key tap leaves the question standing — it composes nothing');
  ok(!okKey().classList.contains('cq-armed'), 'page: a small key tap never arms the check');
  /* A wrong choice: preview, submit, CLEAR + spent key. */
  const wrong = [...doc.querySelectorAll('#digit-pad [data-digit]')]
    .find((b) => b.classList.contains('cq-key-live') &&
      Number(b.dataset.digit) !== target);
  ok(!!wrong, 'page: the deal has a wrong choice to submit');
  wrong.click();
  deep(eqSpans(doc), [wrong.dataset.digit], 'page: the choice stands as the preview');
  okKey().click();
  deep(eqSpans(doc), ['?'], 'page CLEAR: the wrong preview clears to empty on submit');
  ok(!okKey().classList.contains('cq-armed'), 'page CLEAR: the check disarms');
  const spent = key(wrong.dataset.digit);
  ok(spent.classList.contains('cq-key-small') && !spent.disabled,
    'page exclusion: the spent choice key is small on the page — shrunk, not silenced');
  spent.click();
  deep(eqSpans(doc), ['?'], 'page exclusion: the spent key\u2019s hearing composes nothing');
  ok(!okKey().classList.contains('cq-armed'),
    'page exclusion: the spent key never re-arms the check');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'page: the wrong submit completes nothing');
  /* The answer still completes the exercise. */
  key(String(target)).click();
  okKey().click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'page: the correct submit completes after the wrong one');
  dom.window.close();
}

/* ---- the page: a decoding deal ---- */
{
  const dom = bootSpan({ lower: 0, upper: 10 }, 'decode');
  const doc = dom.window.document;
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode: three choices stand');
  const wrongChip = chips.find((c) => c.dataset.role !== 'target');
  const targetChip = chips.find((c) => c.dataset.role === 'target');
  const submit = () => doc.getElementById('cq-submit');
  wrongChip.click();
  ok(wrongChip.classList.contains('cq-preview'), 'decode: a tap previews the chip');
  eq(submit().closest('.cq-submit-slot') !== null ||
     submit().parentNode.classList.contains('cq-submit-slot'), true,
    'decode: the ✓ seats itself under the previewed chip');
  submit().click();
  ok(wrongChip.classList.contains('cq-spent') && !wrongChip.disabled,
    'decode exclusion: the wrong-submitted chip stands spent and muted — not disabled, its hearing survives');
  ok(!wrongChip.classList.contains('cq-preview'),
    'decode CLEAR: the preview clears off the spent chip');
  eq(doc.querySelectorAll('.cq-chip.cq-preview').length, 0,
    'decode CLEAR: no preview stands after a wrong submit');
  wrongChip.click();
  eq(doc.querySelectorAll('.cq-chip.cq-preview').length, 0,
    'decode exclusion: the spent chip cannot be previewed again');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: the wrong submit completes nothing');
  targetChip.click();
  submit().click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode: the target still completes after a wrong submit');
  dom.window.close();
}

console.log(`count-submit-exclusion: ${checks} checks passed`);
