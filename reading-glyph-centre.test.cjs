'use strict';
/* Word Solve GLYPH CENTRING (reading-glyph-centre.js): the
 * measured corrections that centre a boxed letter on its ink
 * and pin a lit letter to its word's shared baseline. The
 * suites' jsdom has no canvas, so the module is a no-op
 * there; this suite gives it a stubbed measurement world
 * (a fake 2d context with fixed ink, Range rects that follow
 * a movable layout line, a controllable animation) and pins
 * the one contract the device defect turned on: a correction
 * deferred by a running animation must RE-MEASURE when the
 * animation ends, never replay the page coordinate captured
 * before it — at the stage-4 completion the celebration
 * arriving above the word moves the whole layout, and the
 * stale coordinate translated the final letter out of its
 * pill (Matt's device, 2027-01-02: the T vanished as the
 * completion began, its plate and ring standing empty).
 * Run: NODE_PATH=<jsdom> node reading-glyph-centre.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const pending = [];
pending.push((async () => {
  const dom = new JSDOM('<!DOCTYPE html><body></body>',
    { url: 'https://mathachoo.com/test/word-quest.html', runScripts: 'dangerously' });
  const w = dom.window;
  const doc = w.document;
  /* A movable layout: every rect's Y rides shiftY, so a test
   * can move the whole word the way the completion's
   * celebration moves it. */
  let shiftY = 0;
  w.CanvasRenderingContext2D = function () {};
  w.HTMLCanvasElement.prototype.getContext = function () {
    return {
      font: '',
      measureText: () => ({ width: 18, fontBoundingBoxAscent: 28, fontBoundingBoxDescent: 7 }),
      setTransform: () => {}, clearRect: () => {}, fillText: () => {},
      fillStyle: '',
      getImageData: (x, y, iw, ih) => {
        const data = new w.Uint8ClampedArray(iw * ih * 4);
        for (let yy = Math.floor(ih * 0.35); yy < ih * 0.6; yy++) {
          for (let xx = Math.floor(iw * 0.3); xx < iw * 0.7; xx++) {
            data[(yy * iw + xx) * 4 + 3] = 255;
          }
        }
        return { data };
      },
    };
  };
  w.Range.prototype.getClientRects = function () {
    return [{ width: 18, height: 35, top: shiftY + 100, left: 50, right: 68, bottom: shiftY + 135 }];
  };
  w.eval(fs.readFileSync(path.join(__dirname, 'reading-glyph-centre.js'), 'utf8'));
  const GC = w.ReadingGlyphCentre;
  ok(GC && typeof GC.centreAll === 'function', 'glyph centre: the module loads in the stubbed world');

  /* The word CAT at its completion: c and a plain, the t
   * slot lit and wrapped, as renderDecodeSlots builds it. */
  const host = doc.createElement('div');
  const mk = (g) => { const s = doc.createElement('span'); s.textContent = g; host.appendChild(s); return s; };
  mk('c'); mk('a');
  const slot = doc.createElement('span');
  slot.className = 'wq-lit';
  host.appendChild(slot);
  GC.wrap(slot, 't');
  doc.body.appendChild(host);
  const glyph = slot.querySelector('.wq-glyph');
  slot.getBoundingClientRect = () => ({ width: 40, height: 52, left: 40, right: 80, top: shiftY + 96, bottom: shiftY + 148 });

  /* The completion's won-pop is running when the centring
   * pass arrives, so the correction defers. */
  let release = null;
  const gate = new Promise((res) => { release = res; });
  let animating = true;
  slot.getAnimations = () => (animating
    ? [{ playState: 'running', finished: gate }] : []);
  GC.centreAll(host);
  eq(glyph.style.transform, '',
    'glyph centre: while the pop runs, the correction defers — no shift is applied yet');

  /* The celebration arrives above the word: the layout
   * moves down 200px before the pop ends. */
  shiftY = 200;
  animating = false;
  release();
  await gate;
  await new Promise((r) => setTimeout(r, 30));
  /* jsdom serialises a zero second component away
   * (translate(1px) for translate(1px, 0px)): read both
   * components with the second defaulting to 0. */
  const m = /translate\((-?[\d.]+)px(?:, (-?[\d.]+)px)?\)/.exec(glyph.style.transform || '');
  ok(m, 'glyph centre: the deferred correction lands once the pop ends');
  ok(Math.abs(parseFloat(m[2] || '0')) < 1,
    'glyph centre: the deferred correction re-measures the moved layout — its vertical shift is ~0, not the stale baseline’s −200 (the vanishing-T defect)');
  ok(Math.abs(parseFloat(m[1])) < 3,
    'glyph centre: the horizontal centring still applies, measured fresh');
  dom.window.close();
})());

Promise.all(pending).then(() => {
  console.log(`reading-glyph-centre: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
