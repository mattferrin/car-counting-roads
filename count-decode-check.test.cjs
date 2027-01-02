'use strict';
/* Count Solve decoding — the check STAYS (Matt's
 * check-stays principle, 2027-01-01, applied to Count
 * 2027-01-02; Word Solve's reading-decode-check.test.cjs
 * is the pattern suite). In Count decoding the ✓ button
 * is the live mark: it seats itself in the previewed
 * chip's submit slot while the choice is standing. When
 * a submit settles the pick, the button goes home — but
 * the check does not vanish with it: the same check, in
 * its flat form, stands on in the picked chip's slot in
 * a softened, settled dress (counting-decode.js's
 * paintSettledMarks derives it from the encounter state
 * at every syncSubmit). PAST TENSE: the mark shows what
 * WAS selected — rendered as chosen, not clickable
 * (pure paint: aria-hidden, pointer-events none).
 *
 * Both outcomes are pinned here, on the real page:
 *   wrong — the spent chip wears its mark quieted, and
 *     hearing it again (its hearing is never revoked)
 *     moves nothing; a new preview on another chip
 *     leaves the settled mark standing beside the live ✓.
 *   correct — the target's settled mark stands through
 *     the party, not only for the result sequence.
 *
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const { bootSpan } = require('./test-helpers/count-span-boot.cjs');

{
  const dom = bootSpan({ lower: 0, upper: 10 }, 'decode');
  const doc = dom.window.document;
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode check: three choices stand');
  const wrong = chips.find((c) => c.dataset.role !== 'target');
  const target = chips.find((c) => c.dataset.role === 'target');
  const other = chips.find((c) => c !== wrong && c !== target);
  const submit = () => doc.getElementById('cq-submit');
  const markUnder = (chip) => chip.parentNode.querySelector('.cq-chip-mark');
  const allMarks = () => doc.querySelectorAll('.cq-chip-mark');

  /* At the deal: no mark anywhere; the ✓ is parked. */
  eq(allMarks().length, 0, 'check: no settled mark stands at the deal');
  eq(submit().parentNode.id, 'cq-submit-home',
    'check: the live \u2713 starts parked at home');

  /* A preview wears the live ✓ in its slot — never the
   * settled mark: the mark is past tense only. */
  wrong.click();
  ok(wrong.classList.contains('cq-preview'), 'check: the tap previews the chip');
  eq(submit().closest('.cq-submit-slot'), wrong.parentNode.querySelector('.cq-submit-slot'),
    'check: the live \u2713 seats under the previewed chip');
  eq(markUnder(wrong), null,
    'check: a standing preview wears the live \u2713, not the settled mark');

  /* The wrong submit: the chip is spent, the ✓ goes
   * home — and the settled mark stands in its place. */
  submit().click();
  ok(wrong.classList.contains('cq-spent') && !wrong.classList.contains('cq-preview'),
    'check: the wrong submit spends the chip and clears its preview');
  eq(submit().parentNode.id, 'cq-submit-home',
    'check: the live \u2713 goes home at the submit');
  ok(markUnder(wrong) && markUnder(wrong).classList.contains('cq-chip-mark-settled'),
    'check: the spent chip keeps its check — settled and softened');
  eq(markUnder(target), null, 'check: no mark under the unsubmitted target');
  eq(markUnder(other), null, 'check: no mark under the unsubmitted third chip');

  /* Hearing the spent chip (its taps still count it
   * aloud) moves nothing: the mark stands, alone. */
  wrong.click();
  wrong.click();
  eq(allMarks().length, 1,
    'check: hearing the spent chip paints no second mark');
  eq(markUnder(wrong), allMarks()[0],
    'check: the settled mark still stands under the spent pick');

  /* A new preview elsewhere: the live ✓ moves; the
   * settled mark stays beside it. */
  target.click();
  eq(submit().closest('.cq-submit-slot'), target.parentNode.querySelector('.cq-submit-slot'),
    'check: the live \u2713 seats under the new preview');
  eq(markUnder(target), null,
    'check: the new preview wears the live \u2713, not a settled mark');
  ok(markUnder(wrong),
    'check: the spent pick keeps its settled mark under the new preview');

  /* The correct submit: the target's settled mark
   * stands through the party — the banner has presented
   * and the mark is still there — beside the spent
   * chip's. Both outcomes keep the pick's check. */
  submit().click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'check: the target completes — the party presents');
  ok(markUnder(target) && markUnder(target).classList.contains('cq-chip-mark-settled'),
    'check: the target keeps its check, settled, through the party');
  ok(markUnder(wrong), 'check: the spent chip\u2019s mark stands beside the target\u2019s');
  eq(allMarks().length, 2,
    'check: both submitted picks stand marked — the spent one and the target');
  eq(markUnder(other), null,
    'check: the never-submitted chip was never marked');
  dom.window.close();
}

/* ---- the settled mark's dress (static) ----
 * The kept check is the flat glyph at the \u2713 icon's own
 * measure in the neutral control line, softened in its
 * settled form — pure paint, never a control. */
{
  const cqCss = fs.readFileSync(path.join(__dirname, 'count-quest.css'), 'utf8');
  ok(/\.cq-chip-mark \{[^}]*width: 36px; height: 36px;[^}]*pointer-events: none/.test(cqCss),
    'check dress: the mark stands at the check icon\u2019s measure, pointer-transparent');
  ok(/\.cq-chip-mark\.cq-chip-mark-settled \{ opacity: \.45; \}/.test(cqCss),
    'check dress: the settled form softens to the spent mute (.45)');
  const decodeSrc = fs.readFileSync(path.join(__dirname, 'counting-decode.js'), 'utf8');
  ok(decodeSrc.includes('#lt-controls-check-flat'),
    'check dress: the mark is the registry check\u2019s flat twin — the same glyph Word\u2019s settled mark uses');
}

console.log(`count-decode-check: ${checks} checks passed`);
