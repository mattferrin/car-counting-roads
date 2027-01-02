'use strict';
/* Word Quest decoding — the arrow trace, under a simulated REAL
 * layout. jsdom's own layout is all zeros (the main suite pins
 * the no-measurement fallback: choices simply appear), so this
 * suite stubs getBoundingClientRect with a plausible keyboard
 * geometry and pretendToBeVisual for requestAnimationFrame, and
 * pins what only a measured layout can show: the semi-transparent
 * SVG path hopping between the word's real glyphs in spelling
 * order — anchored at the glyphs' EDGES, never over their ink —
 * ONE PATH PER HOP, each hop wearing its OWN arrowhead once its
 * draw completes (Matt, 2026-12-29), the hops drawing with
 * STAGGERED starts (the second hop has not begun while the
 * first is under way), the choices waiting for the trace, a
 * keyboard tap finishing the drawing early, the drawing dot
 * coming off when the draw finishes (every hop's arrowhead
 * left fully visible), and the arrows then STAYING up —
 * through the answer and the completion.
 * Run: NODE_PATH=<jsdom> node reading-trace.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const near = (a, b, m) => { assert.ok(Math.abs(a - b) <= 0.35, `${m} — got ${a}, want ~${b}`); checks++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

// The stub keyboard's glyph boxes (the letter span inside each
// key: a centred 16x22 box in the 32x36 key) — the trace must
// never paint inside any of these.
const GLYPH = {
  c: { l: 116, t: 95, r: 132, b: 117 },
  a: { l: 26, t: 51, r: 42, b: 73 },
  t: { l: 152, t: 7, r: 168, b: 29 },
};

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  // A plausible phone keyboard: rows 40px tall, keys 36px wide,
  // home row staggered half a key, bottom row a full key.
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const OFF = [0, 18, 36];
  function keyRect(g) {
    for (let r = 0; r < ROWS.length; r++) {
      const c = ROWS[r].indexOf(g);
      if (c >= 0) {
        const left = OFF[r] + c * 36, top = r * 44;
        return { left, top, width: 32, height: 36, right: left + 32, bottom: top + 36, x: left, y: top };
      }
    }
    return null;
  }
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.id === 'keyboard') {
      return { left: 0, top: 0, width: 396, height: 128, right: 396, bottom: 128, x: 0, y: 0 };
    }
    if (this.classList && this.classList.contains('wq-key-glyph')) {
      const kr = keyRect(this.parentElement && this.parentElement.dataset.letter);
      if (kr) {
        const left = kr.left + 8, top = kr.top + 7;
        return { left, top, width: 16, height: 22, right: left + 16, bottom: top + 22, x: left, y: top };
      }
    }
    const g = this.dataset && this.dataset.letter;
    if (g) {
      const kr = keyRect(g);
      if (kr) return kr;
    }
    return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 };
  };
  for (const src of scripts) w.eval(src);
  return dom;
}

// The path's anchor points: every M point and every Q end
// point, in order (control points excluded).
function anchorsOf(d) {
  /* The shaft's own anchors only: the M and the first Q's
   * endpoint. The path continues past the tip with the
   * ArrowRender head's three strokes (which end on the
   * same tip) — those are the head's business, not the
   * shaft's anchors. */
  const toks = d.trim().split(/\s+/);
  const pts = [];
  for (let i = 0; i < toks.length && pts.length < 2; i++) {
    if (toks[i] === 'M') { pts.push({ x: +toks[i + 1], y: +toks[i + 2] }); i += 2; }
    else if (toks[i] === 'Q') { pts.push({ x: +toks[i + 3], y: +toks[i + 4] }); i += 4; }
  }
  return pts;
}
function clearsInk(p, m) {
  for (const g of Object.keys(GLYPH)) {
    const b = GLYPH[g];
    const inside = p.x > b.l - 3 && p.x < b.r + 3 && p.y > b.t - 3 && p.y < b.b + 3;
    ok(!inside, `${m} — anchor ${p.x},${p.y} clears the ${g} glyph's ink`);
  }
}

(async () => {
  ok(css.includes('stroke: var(--mh-op-ink); opacity: .5'),
    'the trace stroke is the harmony ink at half opacity — keys read through it');
  ok(!css.includes('.wq-trace-fade'),
    'the trace has no fade-away state — once drawn, the arrows stay');

  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = dom.window.document;
  // Poll for the mid-draw moment itself — hop 1 measurably
  // under way (its dash offset has left the full length)
  // while hop 2 has not begun. A fixed sleep cannot land
  // inside the 210ms stagger window reliably (script eval
  // alone can take longer), so sample until the state
  // appears, bounded; the assertions below then judge it.
  let svg = null, hopEls = [];
  for (let tries = 0; tries < 160; tries++) {
    await sleep(25);
    svg = doc.getElementById('trace-svg');
    if (svg) hopEls = [...svg.querySelectorAll('.wq-trace-path')];
    if (hopEls.length === 2 &&
      +hopEls[0].style.strokeDashoffset < +hopEls[0].style.strokeDasharray) break;
  }
  ok(svg, 'trace: the SVG overlay is drawn over the keyboard');
  eq(hopEls.length, 2, 'trace: one path per hop — two hops for cat');
  // Glyph centres are c (124,106), a (34,62), t (160,18); the
  // hops must NOT pass through them. The first starts just
  // off c's edge and hops to just off a's near edge; the pen
  // lifts across a's ink; the second hop starts just off
  // a's far edge and lands just off t's edge. Each hop ends
  // where its own arrowhead will sit — fully visible, short
  // of the glyph it points to.
  const anchors = [];
  hopEls.forEach((p) => anchors.push(...anchorsOf(p.getAttribute('d'))));
  eq(anchors.length, 4, 'trace: four anchors — off c, into a, out of a, into t');
  hopEls.forEach((p, i) => eq((p.getAttribute('d').match(/M/g) || []).length, 1,
    `trace: hop ${i + 1} is a single subpath — the pen lift lives between the hop paths`));
  near(anchors[0].x, 110.6, 'trace: the path starts off the c glyph, at its edge');
  near(anchors[0].y, 99.5, 'trace: the path starts off the c glyph, at its edge');
  near(anchors[1].x, 47.4, 'trace: the first hop ends at the a glyph\'s near edge');
  near(anchors[1].y, 68.5, 'trace: the first hop ends at the a glyph\'s near edge');
  near(anchors[2].x, 47.7, 'trace: the second hop starts at the a glyph\'s far edge');
  near(anchors[2].y, 57.2, 'trace: the second hop starts at the a glyph\'s far edge');
  near(anchors[3].x, 146.3, 'trace: the path lands at the t glyph\'s edge');
  near(anchors[3].y, 22.8, 'trace: the path lands at the t glyph\'s edge');
  anchors.forEach((p) => clearsInk(p, 'trace: no anchor covers a letter'));
  // The stagger, pinned mid-draw: hop 1 is under way (its
  // dash offset has left the full length), hop 2 has NOT
  // begun — its offset still hides the whole hop. The
  // head is part of each hop's path from the start (the
  // ArrowRender construction): it draws in as the dash
  // completes the shaft, never as a separate marker.
  ok(+hopEls[0].style.strokeDashoffset < +hopEls[0].style.strokeDasharray,
    'trace: the first hop is drawing');
  eq(hopEls[1].style.strokeDashoffset, hopEls[1].style.strokeDasharray,
    'trace: the second hop has not begun — the starts are staggered');
  eq(svg.querySelector('marker'), null,
    'trace: no SVG marker anywhere — the head is drawn in the hop\'s own path');
  hopEls.forEach((p, i) => eq((p.getAttribute('d').match(/Q/g) || []).length, 4,
    `trace: hop ${i + 1} carries its head in its own path (one shaft curve, three head strokes)`));
  hopEls.forEach((p, i) => eq(p.getAttribute('marker-end'), null,
    `trace: hop ${i + 1} wears no marker — tip and line are one stroke`));
  const dot = svg.querySelector('.wq-trace-dot');
  ok(dot, 'trace: the glowing dot rides the path while it draws');
  ok(Math.hypot(+dot.getAttribute('cx') - 124, +dot.getAttribute('cy') - 106) > 10,
    'trace: the dot starts off the c glyph, not centred on it');
  eq(doc.getElementById('decode-zone').hidden, true,
    'trace: the choices wait while the trace draws');

  // A tap on the keyboard finishes the drawing at once —
  // the dot comes off, and the arrows stay up.
  doc.getElementById('keyboard').dispatchEvent(
    new dom.window.Event('pointerdown', { bubbles: true }));
  ok(doc.getElementById('trace-svg'),
    'trace: a keyboard tap finishes the draw, and the arrows stay');
  hopEls.forEach((p, i) => {
    eq(p.style.strokeDashoffset, '0',
      `trace: the tap snaps hop ${i + 1} to its finished state — head and all, in the one stroke`);
    eq(p.getAttribute('marker-end'), null,
      `trace: the finished hop ${i + 1} still wears no marker`);
  });
  eq(svg.querySelector('.wq-trace-dot'), null,
    'trace: the finished trace has no dot — the arrowheads are unobscured');
  eq(doc.getElementById('decode-zone').hidden, false,
    'trace: a keyboard tap reveals the choices at once');
  dom.window.close();

  // Untouched, the trace reveals the choices and then stays —
  // through the answer and the completion moment.
  const dom2 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc2 = dom2.window.document;
  await sleep(120);
  ok(doc2.getElementById('trace-svg'), 'trace (untouched): drawn');
  await sleep(1100); // the staggered draw (420 + 210ms) + the finish beat
  eq(doc2.getElementById('decode-zone').hidden, false,
    'trace (untouched): the choices appear when the draw completes');
  eq(doc2.querySelector('.wq-trace-dot'), null,
    'trace (untouched): the dot comes off when the draw finishes');
  const hopEls2 = [...doc2.querySelectorAll('.wq-trace-path')];
  eq(hopEls2.length, 2, 'trace (untouched): one path per hop');
  hopEls2.forEach((p, i) => eq(p.getAttribute('marker-end'), null,
    `trace (untouched): the finished trace keeps hop ${i + 1}'s head in its own path — no marker`));
  await sleep(1900); // long past where the trace once faded away
  ok(doc2.getElementById('trace-svg'),
    'trace (untouched): the arrows stay — no fade, no removal');
  const target2 = [...doc2.querySelectorAll('.wq-chip')]
    .find((b) => b.dataset.role === 'target');
  target2.click();
  eq(doc2.getElementById('celebrate-banner').hidden, true,
    'trace: the target tap only previews — nothing completes yet');
  doc2.getElementById('wq-submit').click();
  eq(doc2.getElementById('celebrate-banner').hidden, false,
    'trace: the target submit completes the word');
  ok(doc2.getElementById('trace-svg'),
    'trace: the arrows remain through the completion moment');
  eq(doc2.getElementById('cheer').hidden, true,
    'trace: the completion banner carries no visible cheer text');
  eq(doc2.getElementById('cheer').textContent, '',
    'trace: the cheer stays empty — the party line is spoken only');
  dom2.window.close();

  console.log(`reading-trace: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
