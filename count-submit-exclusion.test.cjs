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
 *     to empty at once, the check leaves the pad, and
 *     the cleared state persists (no re-render resurrects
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
 *     composes nothing and is never submittable. And
 *     decoding's spent chip likewise: in its spent,
 *     non-choice role it hears on EVERY tap, forever —
 *     what it hears is its group counted aloud, never
 *     its bare number name (the count-aloud rule
 *     below) — while never previewing or submitting
 *     again. (#347 rationed small-key
 *     hearing to once per exercise — the ledger's
 *     hear-once book — and Matt retired the rationing
 *     the same day: a key that sounds once and then
 *     goes quiet feels broken. The pad stopped
 *     consulting the book first (#353); the book's one
 *     remaining consumer was decoding's spent chip,
 *     and when the principle extended there too the
 *     book had no consumers left, so it is RETIRED
 *     from the ledger — the ledger is exclusion-only
 *     now, and the ledger block below pins the book's
 *     absence alongside the exclusion's contract.)
 *   DELETE — manual clearing of an unsubmitted entry
 *     works exactly as before, beside the auto-clear.
 *   SCORING — the first SUBMIT still carries the
 *     credit: a wrong submit spends it, taps never do.
 *   COUNT-ALOUD (Matt, 2026-12-30, the answer-giveaway
 *     ruling) — in decoding NO tap or feedback states
 *     a bare total: a chip tap counts its group aloud
 *     (the counted steps in order, each object
 *     lighting in turn), a wrong submit counts the
 *     submitted group, and the spent chip counts on
 *     every tap. The prompt numeral's name — Hear
 *     again included — is the GIVEN and still speaks.
 *     The bare-name door is gone from
 *     counting-decode.js entirely: pinned by source
 *     scan below, not just by behaviour.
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
 * The exclusion is the ledger's WHOLE contract now.
 * The hear-once book that shared this module is
 * retired: its last consumer (decoding's spent chip)
 * converted to hearing-never-ends, leaving it no
 * callers. The absence is pinned, not just the
 * behaviour — a hear() door reappearing here would
 * re-ration hearing somewhere, against the principle. */
{
  delete globalThis.SolveSubmitLedger;
  require('./solve-submit-ledger.js');
  const L = globalThis.SolveSubmitLedger;
  const a = L.create();
  eq(a.excluded(7), false, 'ledger: nothing is excluded before any submit');
  a.recordWrong(7);
  eq(a.excluded(7), true, 'ledger: a wrong-submitted value is excluded');
  eq(a.excluded(8), false, 'ledger: other values stay submittable');
  eq(a.hear, undefined, 'ledger: the hear-once book is retired — no hear() door remains');
  deep(Object.keys(a).sort(), ['excluded', 'recordWrong'],
    'ledger: exclusion is the whole contract — recordWrong and excluded, nothing else');
  const b = L.create();
  eq(b.excluded(7), false, 'ledger: a fresh ledger (the next exercise) excludes nothing');
  const cur = {};
  eq(L.forCur(cur), L.forCur(cur), 'ledger: one ledger per encounter state');
  ok(L.forCur({}) !== L.forCur(cur), 'ledger: distinct encounters, distinct ledgers');
}

/* ---- the pad, driven as a factory over stub state ----
 * Speech is counted at the pad's own door (deps), so
 * hearing is pinned on the calls themselves. */
function padDrive(cur, lock) {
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
    getResultLock: () => lock || null,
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
  eq(d.act('ok'), null, 'listen-only: a small key never arms the check — no check stands while no preview stands');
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
  eq(d.act('ok'), null, 'delete: the check leaves the pad with the preview');
  eq(cur.clean, true, 'delete: manual clearing spends nothing');

  /* WRONG SUBMIT: the name once, CLEAR, EXCLUSION. */
  d.key('7').click();
  eq(cur.preview, '7', 'wrong submit: the wrong choice stands previewed');
  d.act('ok').click();
  eq(d.spoken[d.spoken.length - 1], 7, 'wrong submit: the submitted number speaks its name once');
  eq(cur.preview, null, 'CLEAR: the wrong preview clears to empty at once');
  eq(d.act('ok'), null, 'CLEAR: the check leaves the pad on the clear');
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
  eq(d.act('ok'), null,
    'exclusion: the spent key\u2019s hearing never re-arms the check — no check stands');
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

/* ---- presence: the settled and result-locked pad ----
 * Submit-visibility (Matt, 2026-12-30 19:41): the check exists only while
 * a submit is possible — the settled board excepted (layout identity, 2027-01-02). */
{
  const base = { staged: false, value: 5, digits: ['5'], pos: 0, filled: '',
    rival: null, entry: '', preview: '5', clean: true, complete: false };
  /* SETTLED: complete, with a preview-shaped state standing. */
  const d1 = padDrive({ ...base, complete: true });
  ok(d1.act('ok') && d1.act('ok').disabled && !d1.act('ok').classList.contains('cq-armed'),
    'settled: the check stands inert beside the committed entry');
  d1.dom.window.close();
  /* RESULT LOCK: a no-submit state even while a preview stands. */
  const d2 = padDrive(base, { digit: '5', ok: true });
  eq(d2.act('ok'), null, 'result lock: no check stands during the result beat of an unfinished exercise');
  d2.dom.window.close();
}

/* ---- staged (composed-value) deals ---- */
{
  const cur = { staged: true, value: 60, digits: ['6', '0'], pos: 0, filled: '',
    rival: null, entry: '', preview: null, clean: true, complete: false };
  const d = padDrive(cur);
  /* Staged taps SPEAK their digits (Matt, 2027-01-02, retiring
   * the old silence), counted at the pad's spoken-name door:
   * composing 11 taps 1 twice, unjudged, hears "one" twice. */
  d.key('6').click();
  d.key('1').click();
  eq(cur.entry, '61', 'staged: digits compose');
  deep(d.spoken, [6, 1], 'staged: each composition tap speaks its digit');
  ok(d.act('ok').classList.contains('cq-armed'), 'staged: a composed entry arms the check');
  d.act('ok').click();
  deep(d.spoken, [6, 1, 61], 'staged wrong submit: the taps\u2019 digits, then the whole number\u2019s name once');
  eq(cur.entry, '', 'CLEAR (staged): the wrong composition clears to empty at once');
  eq(d.act('ok'), null, 'CLEAR (staged): the check leaves the pad');
  eq(cur.clean, false, 'scoring (staged): the wrong submit spends the first-submit credit');
  /* EXCLUSION on the value: re-composing 61 never
   * re-arms; the unarmed check submits nothing. */
  d.key('6').click();
  eq(cur.entry, '6', 'auto-replace (staged): after the clear, a tap starts the entry fresh');
  d.key('1').click();
  eq(cur.entry, '61', 'staged: the spent value may be composed again — composition is exploration');
  eq(d.act('ok'), null,
    'exclusion (staged): the spent value does not re-arm the check — no check stands');
  d.pad.submitPreview();
  eq(d.completed(), 0, 'exclusion (staged): the spent value cannot be submitted twice');
  deep(d.spoken, [6, 1, 61, 6, 1], 'exclusion (staged): no whole number from the blocked re-submit');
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
/* The preview stands in the entry strip — the display's
 * only host while asking (2026-12-31); the bar's
 * equation is hidden and empty until the reveal. */
function eqSpans(doc) {
  return [...doc.querySelectorAll('#entry-slots > span')]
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
  eq(doc.getElementById('count-equation').hidden, true,
    'page: the bar equation is hidden while the question is open — the strip\u2019s "?" is the only one');
  eq(okKey(), null, 'page: a small key tap never arms the check — no check stands');
  /* A wrong choice: preview, submit, CLEAR + spent key. */
  const wrong = [...doc.querySelectorAll('#digit-pad [data-digit]')]
    .find((b) => b.classList.contains('cq-key-live') &&
      Number(b.dataset.digit) !== target);
  ok(!!wrong, 'page: the deal has a wrong choice to submit');
  wrong.click();
  deep(eqSpans(doc), [wrong.dataset.digit], 'page: the choice stands as the preview');
  okKey().click();
  deep(eqSpans(doc), ['?'], 'page CLEAR: the wrong preview clears to empty on submit');
  eq(okKey(), null, 'page CLEAR: the check leaves the pad');
  const spent = key(wrong.dataset.digit);
  ok(spent.classList.contains('cq-key-small') && !spent.disabled,
    'page exclusion: the spent choice key is small on the page — shrunk, not silenced');
  spent.click();
  deep(eqSpans(doc), ['?'], 'page exclusion: the spent key\u2019s hearing composes nothing');
  eq(okKey(), null,
    'page exclusion: the spent key never re-arms the check — no check stands');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'page: the wrong submit completes nothing');
  /* The answer still completes the exercise. */
  key(String(target)).click();
  okKey().click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'page: the correct submit completes after the wrong one');
  ok(okKey() && okKey().disabled, 'page settled: the check stands inert once the exercise completes');
  dom.window.close();
}

/* ---- decoding, driven as a module over stub state ----
 * Speech is counted at decoding's own door
 * (S.countAloud), so a chip's hearing is pinned on the
 * calls themselves — the page drive below cannot count
 * speech (its voices are WebAudio), this one can, the
 * way the pad drive counts at its deps. The stub door
 * speaks the bank's counted steps for the requested
 * value, firing the module's own onStep per step, and
 * records the lit-object count after each step — so
 * the spoken sequence AND the per-step light are
 * pinned on what the module asked the door to do. (The
 * lone zero step the real door adds to an empty count
 * is the voices module's own rule, pinned where that
 * door is real, in count-quest-speech.test.cjs; the
 * empty chip here pins the request and the darkness.)
 * The bare-name door is not stubbed at all: a call to
 * it would throw, which is itself a pin. The trio is
 * stubbed: 5 the target, 6 its rival, 3 the other. */
function decodeDom() {
  const dom = new JSDOM('<!DOCTYPE html><body>' +
    '<button id="cq-submit" type="button"></button>' +
    '<div id="cq-submit-home"></div>' +
    '<button id="decode-replay" type="button"></button>' +
    '<div id="digit-zone"></div><div id="quantity-zone"></div>' +
    '<div id="question-box"></div><div id="eq-prompt"></div>' +
    '<div id="count-equation"></div><div id="decode-choices"></div>' +
    '<div id="decode-zone"></div></body>',
    { runScripts: 'dangerously' });
  const doc = dom.window.document;
  for (const f of ['solve-submit-ledger.js', 'counting-bank.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js'])
    dom.window.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'counting-decode.js'), 'utf8'));
  const Ledger = dom.window.SolveSubmitLedger;
  const Bank = dom.window.CountingBank;
  return { dom, doc, Ledger, Bank };
}

function decodeStub(doc, Bank, Ledger, opts, rec) {
  let state = null;
  let parties = 0;
  const S = {
    $: (id) => doc.getElementById(id),
    el: (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    },
    Bank: {
      trioFor: () => opts.trio || [
        { value: 6, role: 'rival' },
        { value: 5, role: 'target' },
        { value: 3, role: 'other' }],
      chantText: () => '',
    },
    span: () => 10,
    theme: () => 'cars',
    carGroup: (value) => {
      const g = doc.createElement('span');
      for (let r = 1; r <= value; r++) {
        const c = doc.createElement('span');
        c.className = 'cq-car';
        c.dataset.count = String(r);
        g.appendChild(c);
      }
      return g;
    },
    cur: () => state,
    setCur: (c) => { state = c; },
    ledger: () => Ledger.forCur(state),
    resultLocked: () => false,
    questionDeferred: () => false,
    speakPromptName: (v) => rec.promptNames.push(v),
    countAloud: (v, onStep) => {
      rec.counts.push(v);
      Bank.countSteps(v).forEach((s) => {
        rec.spoken.push(s);
        if (onStep) onStep(s);
        rec.litSteps.push(doc.querySelectorAll('#decode-choices .cq-car-lit').length);
      });
    },
    show: () => {}, hideCelebration: () => {}, noteChant: () => {},
    rotation: { record: () => [] },
    stats: { encounters: 0, firstTaps: 0 },
    beginResult: () => {}, endResult: () => {},
    playCorrectFor: (v, done) => done(),
    showParty: () => { parties++; },
  };
  return { S, cur: () => state, parties: () => parties };
}

function decodeDrive(opts) {
  opts = opts || {};
  const env = decodeDom();
  const rec = { counts: [], spoken: [], litSteps: [], promptNames: [] };
  const stub = decodeStub(env.doc, env.Bank, env.Ledger, opts, rec);
  env.dom.window.CountingDecode.start(stub.S,
    { id: opts.id || '5', stage: opts.stage || 3 });
  const chip = (v) => env.doc.querySelector(`.cq-chip[data-value="${v}"]`);
  const submit = () => env.doc.getElementById('cq-submit');
  return { dom: env.dom, chip, submit, counts: rec.counts,
    spoken: rec.spoken, litSteps: rec.litSteps,
    promptNames: rec.promptNames,
    litOn: (v) => chip(v).querySelectorAll('.cq-car-lit').length,
    cur: stub.cur, parties: stub.parties };
}

{
  const d = decodeDrive();
  const rival = d.chip(6), target = d.chip(5);
  ok(rival && target, 'decode drive: the trio stands');
  rival.click();
  deep(d.counts, [6], 'decode drive: a chip tap asks the door to count its group');
  deep(d.spoken, [1, 2, 3, 4, 5, 6],
    'count-aloud: the tap speaks the counted steps in order — never the bare total');
  deep(d.litSteps, [1, 2, 3, 4, 5, 6],
    'count-aloud: each step lights one more of the tapped chip\u2019s objects, in turn');
  eq(d.litOn(6), 6, 'count-aloud: the tapped chip\u2019s objects stand lit at the count\u2019s end');
  eq(d.litOn(5), 0, 'count-aloud: no other chip lights for the count');
  ok(rival.classList.contains('cq-preview'), 'decode drive: the tap previews the chip');
  d.submit().click();
  deep(d.counts, [6, 6],
    'count-aloud: the wrong submit counts the submitted group aloud');
  deep(d.spoken, [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6],
    'count-aloud: the wrong submit speaks steps — not the submitted total\u2019s name');
  ok(rival.classList.contains('cq-spent') && !rival.disabled,
    'decode drive: the wrong-submitted chip stands spent — not disabled, its hearing survives');
  eq(d.cur().preview, null, 'decode drive CLEAR: the preview clears off the spent chip');
  eq(d.cur().clean, false, 'decode drive scoring: the wrong submit spends the first-submit credit');
  /* HEARING NEVER ENDS for the spent chip: every tap
   * in its non-choice role counts aloud, forever — and
   * no tap previews, seats the check, or submits. */
  rival.click();
  rival.click();
  rival.click();
  deep(d.counts, [6, 6, 6, 6, 6],
    'decode hearing never ends: the spent chip counts aloud on every tap');
  eq(d.spoken.length, 30,
    'decode hearing never ends: five full counts of six steps each');
  eq(d.cur().preview, null, 'decode exclusion: the spent chip never previews again');
  ok(!rival.classList.contains('cq-preview'),
    'decode exclusion: the spent chip never wears the preview ring again');
  eq(d.submit().parentNode.id, 'cq-submit-home',
    'decode exclusion: the ✓ stays parked at home — a spent chip\u2019s tap seats nothing');
  d.submit().click();
  deep(d.counts, [6, 6, 6, 6, 6],
    'decode exclusion: the parked ✓ submits nothing — the spent value cannot be submitted twice');
  eq(d.parties(), 0, 'decode exclusion: nothing completes off a spent chip');
  /* The exclusion is the chip's alone: the target
   * still previews, submits, and completes — and its
   * tap counts too, clearing the spent chip's light. */
  target.click();
  deep(d.counts, [6, 6, 6, 6, 6, 5],
    'decode drive: the target tap counts its own group');
  eq(d.litOn(6), 0, 'count-aloud: a new count clears the previous chip\u2019s light');
  eq(d.litOn(5), 5, 'count-aloud: the target\u2019s objects light for its count');
  d.submit().click();
  eq(d.parties(), 1, 'decode drive: the target still completes after the wrong submit');
  eq(d.cur().done, true, 'decode drive: the encounter is done');
  /* No bare-name door is consulted anywhere in
   * decoding — the giveaway's door is gone from the
   * module, and the retired hear-once book has no
   * callers either. */
  const decodeSrc = fs.readFileSync(path.join(__dirname, 'counting-decode.js'), 'utf8');
  ok(!decodeSrc.includes('speakWrongName'),
    'decode: no speakWrongName call remains in counting-decode.js — no tap states a bare total');
  ok(!decodeSrc.includes('.hear('),
    'decode: no hear() call remains in counting-decode.js — the retired book has no consumers');
  d.dom.window.close();
}

/* ---- decoding: the empty chip ----
 * The zero chip's count at the real door is the lone
 * zero step (pinned in count-quest-speech.test.cjs,
 * where the voices door is real); here the request
 * and the darkness are pinned: the module asks the
 * door to count zero, no counted step lights an
 * object, and the empty chip previews and submits
 * like any other. */
{
  const d = decodeDrive({ id: '0', trio: [
    { value: 1, role: 'rival' },
    { value: 0, role: 'target' },
    { value: 2, role: 'other' }] });
  const zero = d.chip(0);
  ok(zero, 'zero drive: the empty chip stands');
  zero.click();
  deep(d.counts, [0], 'zero drive: the empty chip asks the door to count zero');
  deep(d.spoken, [],
    'zero drive: the bank\u2019s counted steps for zero are empty — the lone zero step is the voices door\u2019s own, pinned there');
  eq(d.litOn(0), 0, 'zero drive: the empty chip lights nothing');
  ok(zero.classList.contains('cq-preview'), 'zero drive: the empty chip previews');
  d.submit().click();
  eq(d.parties(), 1, 'zero drive: the empty chip completes as the target');
  d.dom.window.close();
}

/* ---- decoding: Hear again is the given ----
 * The replay re-speaks the prompt numeral's name —
 * the question itself, the one bare name decoding
 * still speaks — and counts nothing. */
{
  const d = decodeDrive({ stage: 2 });
  deep(d.promptNames, [5],
    'replay drive: the scaffolded stage speaks the prompt name as the encounter opens');
  d.dom.window.document.getElementById('decode-replay').click();
  deep(d.promptNames, [5, 5],
    'replay drive: Hear again re-speaks the prompt numeral\u2019s name — the given');
  deep(d.counts, [], 'replay drive: Hear again counts nothing and names no choice');
  d.dom.window.close();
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
