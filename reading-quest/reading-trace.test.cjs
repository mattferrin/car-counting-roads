'use strict';
/* Word Quest decoding — the arrow trace, under a simulated REAL
 * layout. jsdom's own layout is all zeros (the main suite pins
 * the no-measurement fallback: choices simply appear), so this
 * suite stubs getBoundingClientRect with a plausible keyboard
 * geometry and pretendToBeVisual for requestAnimationFrame, and
 * pins what only a measured layout can show: the semi-transparent
 * SVG path drawn through the word's real key centres in spelling
 * order, the choices waiting for the trace, a keyboard tap
 * finishing the trace early, and the trace fading away entirely.
 * Run: NODE_PATH=<jsdom> node reading-quest/reading-trace.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const html = fs.readFileSync(path.join(__dirname, 'reading-quest.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'reading-quest.css'), 'utf8');
const scripts = [fs.readFileSync(path.join(__dirname, '..', 'product-flags.js'), 'utf8'),
  fs.readFileSync(path.join(__dirname, '..', 'word-quest-settings.js'), 'utf8')]
  .concat(['reading-words.js', 'reading-rotation.js', 'reading-session.js',
    'reading-decode.js', 'reading-quest.js']
    .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')));

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  // A plausible phone keyboard: rows 40px tall, keys 36px wide,
  // home row staggered half a key, bottom row a full key.
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const OFF = [0, 18, 36];
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.id === 'keyboard') {
      return { left: 0, top: 0, width: 396, height: 128, right: 396, bottom: 128, x: 0, y: 0 };
    }
    const g = this.dataset && this.dataset.letter;
    if (g) {
      for (let r = 0; r < ROWS.length; r++) {
        const c = ROWS[r].indexOf(g);
        if (c >= 0) {
          const left = OFF[r] + c * 36, top = r * 44;
          return { left, top, width: 32, height: 36, right: left + 32, bottom: top + 36, x: left, y: top };
        }
      }
    }
    return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 };
  };
  for (const src of scripts) w.eval(src);
  return dom;
}

(async () => {
  ok(css.includes('stroke: rgba(8, 100, 100, .5)'),
    'the trace stroke is semi-transparent in the stylesheet — keys read through it');
  ok(css.includes('.rq-trace-fade') && css.includes('opacity: 0'),
    'the trace has a fade-away state');

  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode');
  const doc = dom.window.document;
  await sleep(120); // rAF + first frame
  const svg = doc.getElementById('trace-svg');
  ok(svg, 'trace: the SVG overlay is drawn over the keyboard');
  const pathEl = svg && svg.querySelector('.rq-trace-path');
  ok(pathEl, 'trace: a path is drawn');
  const d = pathEl.getAttribute('d');
  // c (bottom row, x≈36+2*36+16=124, y≈88+18=106) → a (home row,
  // x≈18+16=34, y≈44+18=62) → t (top row, x≈4*36+16=160, y≈18):
  // the path must start at c's centre and land on a then t.
  ok(d.startsWith('M 124 106'), 'trace: the path starts at c, in its true place — ' + d);
  ok(d.includes('34 62'), 'trace: the path hops to a, in its true place');
  ok(d.includes('160 18'), 'trace: the path lands on t, in its true place');
  eq(pathEl.getAttribute('marker-end'), 'url(#rq-arrowhead)',
    'trace: the path ends in the hand-drawn-style arrowhead');
  ok(svg.querySelector('.rq-trace-dot'), 'trace: the glowing dot rides the path');
  eq(doc.getElementById('decode-zone').hidden, true,
    'trace: the choices wait while the trace draws');

  // A tap on the keyboard finishes the trace at once.
  doc.getElementById('keyboard').dispatchEvent(
    new dom.window.Event('pointerdown', { bubbles: true }));
  eq(doc.getElementById('trace-svg'), null, 'trace: a keyboard tap clears the trace');
  eq(doc.getElementById('decode-zone').hidden, false,
    'trace: a keyboard tap reveals the choices at once');
  dom.window.close();

  // Untouched, the trace reveals the choices and fades entirely.
  const dom2 = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode');
  const doc2 = dom2.window.document;
  await sleep(120);
  ok(doc2.getElementById('trace-svg'), 'trace (untouched): drawn');
  await sleep(1100); // draw (840ms) + hold begins
  eq(doc2.getElementById('decode-zone').hidden, false,
    'trace (untouched): the choices appear when the draw completes');
  await sleep(1900); // fade starts at draw+1100ms, removal 700ms after
  eq(doc2.getElementById('trace-svg'), null,
    'trace (untouched): after holding, it fades away entirely');
  dom2.window.close();

  console.log(`reading-trace: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
