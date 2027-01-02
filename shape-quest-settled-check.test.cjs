'use strict';
/* Shape Solve — CHECK-STAYS, whole, as corrected (Matt's ruling, 2027-01-01 17:18; his
 * device photo the same evening: the submitted pentagon wore its outline but NO check
 * under it — the submit had consumed the \u2713; corrected by his ruling of 2027-01-02,
 * watching the landed build: a check had stayed on a previously selected item that was
 * no longer selected — "there should be no check mark" there). The subdued settled check
 * stays on the CORRECT ANSWER after its submit, and nowhere else: the check stays, it
 * doesn't vanish at submit — and a wrong pick keeps NO settled check, not at its submit
 * and not later; its spent, faded face is its record, as it was before check-stays.
 *
 * This suite is the topic's own home, split out of shape-quest-hearing.test.cjs when the
 * three stacked hearing branches (the echo direction rule, check-stays, one voice) carried
 * that suite past the file cap combined: the per-submit pins ride the hearing suite's
 * wrongSubmit/completes, and this drive pins the rest — no check before a submit and never
 * an empty settled row, no check on a wrong pick ever, the correct answer's mark alone:
 * its inertness, its seat (stubbed rects, the colocation discipline: the mark's centre
 * under its pick's, re-seats idempotent). Pentagon, both directions — his screenshot's
 * page.
 *
 * Speech is counted the hearing suite's way, at the door, over the shared harness's
 * heard kit (shape-quest-harness.cjs's makeHeardKit — the one boot both suites count
 * with, never a copy in either).
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const { scripts, SHAPES_VOICES_IDX, bootDom } =
  require('./shape-quest-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const { bootHeard, settle, until, choices, chips, stat, seat, wrongSubmit } =
  require('./shape-quest-harness.cjs').makeHeardKit({ eq, ok });


/* Check-stays, whole, as corrected (Matt, 2027-01-02): the subdued settled check stays on
 * the correct answer after its submit — alone. The per-submit pins ride wrongSubmit/
 * completes in the hearing suite; this drive pins the rest: no check before a submit and
 * never an empty settled row, no check on the wrong pick at its submit or under a later
 * preview, the correct answer's mark: its inertness, its pure-paint dress, its seat
 * (stubbed rects, the colocation discipline — the mark's centre under its pick's,
 * re-seats idempotent). Pentagon, both directions — his screenshot's page. */
function stubRect(el, left, width) {
  el.getBoundingClientRect = () => ({ left, width, right: left + width, top: 0, bottom: 64, height: 64 });
}
function markDx(mark) { const m = /translateX\((-?[\d.]+)px\)/.exec(mark.style.transform || ''); return m ? Number(m[1]) : 0; }
async function checkStaysDrive(url, listFn, label) {
  const rec = bootHeard(url);
  const doc = rec.dom.window.document;
  await settle();
  const list = listFn(doc);
  const target = list.find((b) => b.dataset.shapeId === 'pentagon');
  const wrong = list.find((b) => b.dataset.shapeId !== 'pentagon');
  const third = list.find((b) => b !== target && b !== wrong);
  const marks = () => [...doc.querySelectorAll('.sq-settled-mark')];
  eq(doc.getElementById('settled-row').hidden, true, label + ': arrival: the settled row stands hidden — never an empty shell');
  eq(marks().length, 0, label + ': arrival: no settled check stands');
  wrong.click(); await settle();
  eq(doc.getElementById('submit-row').hidden, false, label + ': the preview arms the ✓ as before');
  eq(marks().length, 0, label + ': a preview alone settles no check — only a submit does');
  await wrongSubmit(rec, wrong, label);
  eq(marks().length, 0, label + ': the wrong pick keeps no settled check — its spent face is its record');
  eq(doc.getElementById('settled-row').hidden, true, label + ': the settled row still stands hidden after the wrong submit');
  target.click(); await settle();
  eq(doc.getElementById('submit-row').hidden, false, label + ': a fresh preview re-arms the ✓');
  eq(marks().length, 0, label + ': previewing the target settles no check either — only its submit does');
  doc.getElementById('sq-submit').click(); await settle(); await settle();
  eq(marks().length, 1, label + ': exactly one settled check stands after the correct submit');
  eq(marks()[0].dataset.shapeId, 'pentagon', label + ': the settled check stands on the correct answer');
  ok(!marks().some((m) => m.dataset.shapeId === wrong.dataset.shapeId),
    label + ': no settled check stands under the wrong pick, even now');
  ok(!marks().some((m) => m.dataset.shapeId === third.dataset.shapeId),
    label + ': no settled check stands under an unsubmitted pick');
  marks()[0].click(); await settle();
  ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden && marks().length === 1,
    label + ': tapping the settled check changes nothing — no preview, no ✓, no second mark');
  ok(marks()[0].tagName === 'SPAN' && marks()[0].getAttribute('aria-hidden') === 'true',
    label + ': the settled check is pure paint — a span, aria-hidden, never a control');
  stubRect(target, 100, 128);
  const mark = marks()[0];
  let rendered = 0;
  mark.getBoundingClientRect = () => ({ left: 300 + rendered, width: 84, right: 384 + rendered, top: 0, bottom: 64, height: 64 });
  const realCS = rec.dom.window.getComputedStyle.bind(rec.dom.window);
  rec.dom.window.getComputedStyle = (elm, pseudo) => (elm === mark
    ? { transform: !rendered ? 'none' : 'matrix(1, 0, 0, 1, ' + rendered + ', 0)' } : realCS(elm, pseudo));
  rec.dom.window.dispatchEvent(new rec.dom.window.Event('resize'));
  eq(300 + markDx(mark) + 42, 164, label + ': the settled check seats centred under its pick (dx ' + markDx(mark) + ')');
  rendered = markDx(mark);
  rec.dom.window.dispatchEvent(new rec.dom.window.Event('resize'));
  eq(markDx(mark), rendered, label + ': re-seating the settled check does not drift');
  rec.dom.window.getComputedStyle = realCS;
  eq(doc.getElementById('submit-row').hidden, true, label + ': the settled board holds no live ✓ — the check is the record');
  rec.dom.window.close();
}
async function checkStays() {
  await checkStaysDrive('https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=pentagon&dir=find-shape', choices, 'check-stays find-shape');
  await checkStaysDrive('https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=pentagon&dir=find-name', chips, 'check-stays find-name');
}


(async () => { await checkStays();
  console.log(`shape-quest-settled-check.test.cjs: ${checks} checks passed`); })().catch((e) => { console.error(e); process.exit(1); });
