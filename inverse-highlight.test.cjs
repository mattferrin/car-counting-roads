'use strict';
/* Dual speaking highlight on the inverse-pair board.
 *
 * Matt's device report (2026-12-24, /test/ pair 10+3 / 13−3):
 * while the pair counts, the number being spoken lit up in the
 * pattern of equation rows, but the SAME number in the counting
 * box at the end of the trail did not — so the two displays read
 * as different numbers. In pair mode emphasize() had REPLACED
 * the boxed counting number (leftNum/rightNum, the count-trail
 * current box) with the live equation-row term as its target.
 * The fix lights BOTH at the same time, in the same side colour,
 * each with its own voice wave; clearEmphasis strips every
 * .speaking element, so both clear together. This suite drives
 * a real inverse stage-1 page through a counting move with
 * canonical audio and pins the pair of highlights at the moment
 * a fragment is actually sounding. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

function boot() {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8'),
    { url: 'https://example.org/test/addition-quest.html?inverse=add&theme=cars',
      runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: false });
  w.HTMLElement.prototype.animate = function () {
    const rec = { el: this };
    rec.finished = new Promise(function (res) { rec.resolve = res; });
    anims.push(rec);
    return rec;
  };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedQuest(w, { path: '/test/', range: { lower: 0, upper: 20 },
    operations: { addition: true, cancellation: true } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js', 'quest-clip-preload.js', 'little-treasures-registry.js',
      'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-holiday.js',
      'holiday-effects.js', 'quantity-annotations.js', 'grouping.js', 'quest-grouping.js']
      .includes(filename) && filename !== 'strategic-moves.js') {
      w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
    }
  }
  return { w, pending, anims, vt, close: () => dom.window.close() };
}
function resolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) { t.anims[i].resolve(); t.anims.splice(i, 1); }
  }
}
async function settle(t) {
  for (let i = 0; i < 4000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    resolveAnims(t);
    await t.vt.advance(50);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase),
    'page settles to ready, got ' + t.w.document.body.dataset.phase);
}

(async () => {
  const t = boot();
  const d = t.w.document;
  await settle(t);
  ok(d.body.classList.contains('iv-playing'), 'the inverse pair board is mounted');
  ok(d.querySelector('.iv-live'), 'a live equation row is staged');

  /* Play the first move (move 1) and stop at the first spoken
   * fragment of the counting: emphasis is applied on real clip
   * start, so a pending fragment means the highlight is live.
   * The stage's direction-phrase cue sounds first (inverse
   * stage cues, 2026-12-26): a song clip in the queue — its
   * text is its audio/ path — is not a counting fragment, so
   * end it, as a listener hears it finish, and keep waiting
   * for the count it cues. */
  const one = d.querySelector('[data-choice-k="1"]') ||
    [...d.querySelectorAll('.choice-btn')][0];
  ok(one, 'a move choice is offered');
  one.click();
  let fragment = null;
  for (let i = 0; i < 600 && !fragment; i++) {
    await flush();
    const head = t.pending[0];
    if (head && typeof head.text === 'string' && head.text.indexOf('audio/') === 0) {
      t.pending.shift();
      if (head.onend) head.onend();
    } else if (head) fragment = head;
    else { resolveAnims(t); await t.vt.advance(25); }
  }
  ok(fragment, 'a counting fragment is sounding');

  const litTerms = [...d.querySelectorAll('.iv-live .speaking')];
  ok(litTerms.length >= 1, 'the live equation-row term carries the speaking highlight');
  const term = litTerms.find((n) => n.classList.contains('iv-left') ||
    n.classList.contains('iv-right'));
  ok(term, 'the speaking term is a number term of the live row');
  const side = term.classList.contains('iv-left') ? 'left' : 'right';
  const boxed = d.querySelector('#' + side + '-num');
  ok(boxed && boxed.classList.contains('speaking'),
    'the SAME number in the counting box (#' + side + '-num) lights at the same time');
  ok(boxed && boxed.classList.contains('speak-' + side),
    'the boxed number carries the same side colour (speak-' + side + ')');
  ok(term.classList.contains('speak-' + side),
    'the equation term carries the same side colour');
  ok(term.querySelector('.voice-wave'), 'the equation term carries its voice wave');
  ok(boxed && boxed.querySelector('.voice-wave'),
    'the boxed number carries its own voice wave');
  const other = d.querySelector('#' + (side === 'left' ? 'right' : 'left') + '-num');
  ok(!other || !other.classList.contains('speaking'),
    'the other side\u2019s box stays dark — only the spoken side lights');

  /* Ending the fragment clears BOTH highlights together. */
  if (fragment.onend) fragment.onend();
  for (let i = 0; i < 200 && d.querySelector('.iv-live .speaking'); i++) {
    await flush();
    resolveAnims(t);
    await t.vt.advance(25);
    const u = t.pending.shift(); if (u && u.onend) u.onend();
  }
  ok(!boxed.classList.contains('speaking'),
    'the boxed number\u2019s highlight clears with the speech, together with the term\u2019s');
  t.close();
  console.log('Inverse dual highlight passed: ' + checks + ' checks.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
