'use strict';
/* The entry gate on the Solve subject pages (2027-01-01):
 * the startup gate releases ONLY at the Solve Stage's
 * first commit, and a page whose entry visit stands
 * deals nothing — so the visit itself must be committed
 * as the Stage's entry spec, or the gate never releases
 * and the inline watchdog cycles "Still loading…"
 * forever over an inert page (the Count arrival hang,
 * live build f065bbd: the canonical Count arrival link
 * and every visit-standing Count/Shapes entry stalled;
 * Word was spared by its arrival commit). These drives
 * boot the real pages in document order and pin the
 * gate state while the visit stands, plus the visit's
 * exit dealing the first exercise behind the released
 * gate.
 * Run: NODE_PATH=<jsdom> node solve-entry-gate.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = __dirname;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const { FakeAudioContext, fakeFetch } =
  require(path.join(ROOT, 'test-helpers/count-fake-audio.cjs'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function eq(a, b, msg) { try { assert.equal(a, b); } catch (e) { failures++; console.log('FAIL', msg, '— got', a); } }
function ok(v, msg) { try { assert.ok(v); } catch (e) { failures++; console.log('FAIL', msg); } }

function planSeed(subject) {
  return JSON.stringify({ v: 1, subjects: [subject], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: subject === 'shapes' });
}

/* Boot a Solve page the way the browser loads it: the
 * real HTML, its inline guard live, then every script
 * in document order (release-check.js skipped — the
 * freshness checker is not gameplay startup). */
function bootPage(file, url, plan) {
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', (e) => errs.push(String(e.detail && e.detail.message || e.message)));
  const dom = new JSDOM(read(file), { url: url,
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.Math.random = () => 0;
  w.AudioContext = FakeAudioContext;
  w.fetch = fakeFetch;
  if (plan) w.sessionStorage.setItem('solve-session:/test/', plan);
  for (const el of w.document.querySelectorAll('script[src]')) {
    const name = new URL(el.src).pathname.split('/').pop();
    if (name === 'release-check.js') continue;
    try { w.eval(read(name)); } catch (e) { errs.push(name + ': ' + e.message); }
  }
  return { w: w, doc: w.document, errs: errs, close: () => w.close() };
}

function gatePins(label, b, visitStands) {
  eq(b.w.__mathachooStartup.state(), 'ready',
    label + ': the startup guard is told ready while the entry stands');
  eq(b.doc.body.classList.contains('quest-initializing'), false,
    label + ': the initial-presentation gate is released');
  eq(b.doc.querySelector('.page').hasAttribute('inert'), false,
    label + ': the page is not inert');
  eq(b.doc.body.classList.contains('pattern-entry'), visitStands,
    label + ': the entry visit stands');
  deepEq(b.errs, [], label + ': no boot errors');
}
function deepEq(a, b, msg) {
  try { assert.deepEqual(a, b); } catch (e) { failures++; console.log('FAIL', msg, '—', a); }
}

(async () => {
  /* Count, the canonical arrival link (the VCR hang). */
  {
    const b = bootPage('count-quest.html',
      'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=arrival', null);
    await sleep(2500);
    gatePins('count arrival link', b, true);
    eq(b.doc.getElementById('encounter').hidden, true,
      'count arrival link: the encounter waits behind the visit');
    /* The visit's exit deals the first exercise behind
     * the released gate. */
    b.doc.getElementById('new-mystery').click();
    await sleep(2000);
    eq(b.w.__mathachooStartup.state(), 'ready',
      'count arrival link: still ready after the visit exit');
    eq(b.doc.body.classList.contains('pattern-entry'), false,
      'count arrival link: the visit is left');
    eq(b.doc.getElementById('encounter').hidden, false,
      'count arrival link: the first exercise stands after the exit');
    b.close();
  }
  /* Count, natural entry (the unified plan in session). */
  {
    const b = bootPage('count-quest.html',
      'https://mathachoo.com/test/count-quest.html', planSeed('counting'));
    await sleep(2500);
    gatePins('count natural entry', b, true);
    b.close();
  }
  /* Count, the zero link that stalled the same way: an
   * unrecognised scenario resolves to a visit-standing
   * entry, and the gate must release there too. */
  {
    const b = bootPage('count-quest.html',
      'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=encode-zero', null);
    await sleep(2500);
    gatePins('count encode-zero link', b, true);
    b.close();
  }
  /* Shapes, natural entry — the same visit-first boot. */
  {
    const b = bootPage('shape-quest.html',
      'https://mathachoo.com/test/shape-quest.html', planSeed('shapes'));
    await sleep(2500);
    gatePins('shapes natural entry', b, true);
    b.close();
  }
  /* Word, the arrival link — the control: its arrival
   * commit already released the gate; unharmed. */
  {
    const b = bootPage('word-quest.html',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=arrival', null);
    await sleep(2500);
    eq(b.w.__mathachooStartup.state(), 'ready',
      'word arrival link: the startup guard is told ready (control)');
    eq(b.doc.body.classList.contains('quest-initializing'), false,
      'word arrival link: the gate is released (control)');
    b.close();
  }
  console.log(failures === 0 ? 'solve-entry-gate: all pins pass'
    : 'solve-entry-gate: ' + failures + ' FAILURES');
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
