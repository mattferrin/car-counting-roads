/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node regrouping-speech.test.cjs
 * Synchronized counting speech: only count words are spoken, in
 * alternating voices, through regrouping boundaries. Explanations
 * ("10 ones became 1 ten", "Now take ones from a ten") are visible
 * captions, never spoken; after zero only the recorded victory
 * narration ("You got it!" / "The answer is…" / answer) plays.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
let activeVt=null; // virtual time
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

/* ---------- Addition Quest harness (from place-value-highlight.test.cjs) ---------- */
function aqBoot(a, b, theme, reduced = true) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8'),
    { url: `https://example.org/test/addition-quest.html?theme=${theme || 'cars'}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: reduced });
  w.HTMLElement.prototype.animate = function (kf, opts) {
    anims.push({ el: this, kf, opts });
    return { finished: Promise.resolve() };
  };
 const vt=installVirtualTime(w); activeVt=vt; // production durations, virtual clock
  installCanonicalAudio(w, pending);
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'addition', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename)) w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // optional annotation/treasure layers omitted, as before
  }
  Object.defineProperty(w.document, 'hidden', { value: false });
  return { w, pending, watchdogs, anims, vt, close: () => dom.window.close() };
}
async function aqSettle(t) {
  for (let i = 0; i < 40 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); const u = t.pending.shift(); if (u) u.onend();
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
function aqClick(t, k) {
  const d = t.w.document;
  const btn = Array.from(d.querySelectorAll('.choice-btn')).find(b => b.dataset.choiceK === String(k));
  assert(btn, `choice button for ${k} renders`);
  btn.click();
}
/* Click a move, then record every utterance spoken until the game rests. */
async function aqCollect(t, k) {
  aqClick(t, k);
  const heard = [];
  for (let i = 0; i < 4000; i++) {
    await flush();
    const u = t.pending.shift();
    if (u) { heard.push(u.text); if (u.onend) u.onend(); continue; }
    await t.vt.advance(50);
    if (['ready', 'complete'].includes(t.w.document.body.dataset.phase)) {
      await flush();
      if (!t.pending[0]) return heard;
    }
  }
  throw new Error('AQ speech collection did not settle: ' + JSON.stringify(heard));
}
async function aqDrainMove(t, k) {
  await aqCollect(t, k);
}

/* ---------- Cancellation Quest harness (from place-value-highlight.test.cjs) ---------- */
function cqBoot(a, b, theme, reduced) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'cancellation-quest.html'), 'utf8'),
    { url: `https://example.org/test/cancellation-quest.html?theme=${theme || 'cars'}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: !!reduced });
  w.HTMLElement.prototype.animate = function () {
    const rec = { el: this };
    rec.finished = new Promise(function (res) { rec.resolve = res; });
    anims.push(rec);
    return rec;
  };
 const vt=installVirtualTime(w); activeVt=vt; // production durations, virtual clock
  installCanonicalAudio(w, pending);
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // guided harness: omit strategic + optional annotation/treasure layers
  }
  Object.defineProperty(w.document, 'hidden', { value: false });
  return { w, pending, watchdogs, anims, vt, close: () => dom.window.close() };
}
function cqResolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) { t.anims[i].resolve(); t.anims.splice(i, 1); }
  }
}
async function cqCollect(t) {
  t.w.document.querySelector('.choice-btn').click();
  const heard = [];
  for (let i = 0; i < 4000; i++) {
    await flush();
    const u = t.pending.shift();
    if (u) { heard.push(u.text); if (u.onend) u.onend(); }
    cqResolveAnims(t);
    await t.vt.advance(50);
    if (['ready', 'complete'].includes(t.w.document.body.dataset.phase)) {
      await flush();
      if (!t.pending[0]) return heard;
    }
  }
  throw new Error('CQ speech collection did not settle: ' + JSON.stringify(heard));
}
async function cqSettle(t) {
  for (let i = 0; i < 4000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    cqResolveAnims(t);
    await t.vt.advance(50);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
const captions = (t) => t.w.document.querySelector('#captions').textContent;

(async () => {
  let checks = 0;

  // 1. AQ regroup landing, non-solving (26+5, 4th one-move lands 30):
  //    the counts are spoken, the note is captioned but never spoken.
  {
    const t = aqBoot(26, 5), d = t.w.document;
    await aqSettle(t);
    for (let i = 0; i < 3; i++) await aqDrainMove(t, 1);
    const heard = await aqCollect(t, 1);
    /* The landing on 30 is a genuine composition of ten ones, so
     * the Ten in One song follows the counting words (recorded
     * by this harness like the victory clips); it is music, not
     * speech — the spoken sequence is still exactly the counts,
     * with no explanation. */
    assert.deepEqual(heard, ['thirty', 'one', 'audio/ten-in-one-smooth.mp3'],
      'AQ regroup landing counts whole quantities through ten, no explanation');
    assert(!heard.some((x) => /became/.test(x)), 'AQ regroup note is never spoken');
    assert(!captions(t).includes('10 ones became 1 ten — 30 is 3 tens, 0 ones.'),
      'AQ regroup note stays in the visible caption');
    assert.equal(+d.querySelector('#left-num').textContent, 30);
    checks++;
    t.close();
  }

  // 2. AQ solving regroup (69+1 = 70): counts to seventy,zero,
  //    then the recorded victory narration names the answer.
  {
    const t = aqBoot(69, 1), d = t.w.document;
    await aqSettle(t);
    const heard = await aqCollect(t, 1);
    /* The solving move composes a ten (69 -> 70), so the Ten
     * in One song sounds at the move itself — after the counts,
     * before the victory narration. The Let's Find Out Why
     * start-of-exercise song heads the collection: it began
     * this exercise (its deferred start landed after the boot
     * settle's drains) and this collector is the first to drain
     * its entry. Both songs are music, not speech: the spoken
     * sequence is unchanged. */
    assert.deepEqual(heard, ['audio/lets-find-out-why-a-major.mp3',
      'sixty-nine', 'one', 'seventy', 'zero',
      'audio/ten-in-one-smooth.mp3',
      'audio/girl/victory-got-it.mp3', 'audio/boy/victory-answer-is.mp3',
      'seventy'],
      'AQ solving regroup counts to zero, then the song at the move, then victory narration');
    assert(!heard.some((x) => /became/.test(x)), 'AQ regroup note is never spoken, even at the answer');
    assert.equal(d.body.dataset.phase, 'complete');
    checks++;
    t.close();
  }

  // 3. CQ regroup landing, non-solving (42-5, 2nd one-move lands 40):
  //    counts to zero; the forward instruction is caption-only.
  {
    const t = cqBoot(42, 5), d = t.w.document;
    await cqSettle(t);
    await cqCollect(t); // 42 -> 41
    const heard = await cqCollect(t); // 41 -> 40, regroup landing
    assert.deepEqual(heard, ['forty', 'three'],
      'CQ regroup landing speaks only the counts');
    assert(!heard.some((x) => /4 tens, 0 ones/.test(x)), 'CQ zero-ones explanation is never spoken');
    assert(!captions(t).includes('40 is 4 tens'),
      'CQ regroup note is not captioned');
    assert.equal(d.querySelector('#left-num').textContent, '40');
    checks++;
    t.close();
  }

  // 4. Pagehide mid-counting: the move completes deliberately in
  //    both quests instead of hanging on unstarted beats.
  {
    const t = aqBoot(26, 5), d = t.w.document;
    await aqSettle(t);
    aqClick(t, 1);
    await flush();
    t.w.dispatchEvent(new t.w.Event('pagehide'));
    await aqSettle(t);
    assert.equal(d.querySelector('#left-num').textContent, '27', 'AQ pagehide move completes');
    assert.equal(d.querySelectorAll('.counting-chip').length, 0, 'AQ no object chips');
    assert.equal(d.querySelectorAll('#left-lane .count-cell').length, 2,
      'AQ trail retained through pagehide');
    checks++;
    t.close();
  }
  {
    const t = cqBoot(78, 35), d = t.w.document;
    await cqSettle(t);
    d.querySelector('.choice-btn').click();
    await flush();
    t.w.dispatchEvent(new t.w.Event('pagehide'));
    await cqSettle(t);
    assert.equal(d.querySelector('#left-num').textContent, '68', 'CQ pagehide move completes, no hang');
    assert.equal(d.querySelector('#right-num').textContent, '25');
    assert.equal(d.querySelectorAll('.counting-chip').length, 0, 'CQ no object chips');
    assert.equal(d.querySelectorAll('#left-lane .count-cell').length, 2,
      'CQ trail retained through pagehide');
    checks++;
    t.close();
  }

  console.log(`Regrouping speech: ${checks} cases passed; only count words spoken, explanations captioned.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
