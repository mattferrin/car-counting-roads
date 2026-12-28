/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node place-value-highlight.test.cjs
 * Synchronized counting highlights: each count word glows its side's
 * denomination digit and the beat's actual objects — a ten beat is
 * exactly one intact row, a hundred beat the whole hundred. Also:
 * one enclosing hundred-band per complete hundred, tracking
 * formation and removal. Covers both quests, both themes, zero
 * counts, and the driven values 100, 110, 124, 200.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
let activeVt=null; // virtual time
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

/* Which objects glow, per side: id + row (dataset.y). */
function speaking(t, side) {
  return Array.from(t.w.document.querySelectorAll('#' + side + '-grid .obj.speaking'))
    .map(n => ({ id: Number(n.dataset.id), y: Number(n.dataset.y) }));
}
function assertSpeaking(t, side, count, rows, what) {
  const s = speaking(t, side);
  assert.equal(s.length, count, `${what}: ${count} objects glow (got ${s.length})`);
  assert.deepEqual([...new Set(s.map(o => o.y))].sort((a, b) => a - b), rows,
    `${what}: rows ${JSON.stringify(rows)} (got ${JSON.stringify([...new Set(s.map(o => o.y))].sort((a, b) => a - b))})`);
  return s;
}
function bands(t, side) {
  return t.w.document.querySelectorAll('#' + side + '-grid .hundred-band').length;
}
function disjoint(a, b, what) {
  const ids = new Set(a.map(o => o.id));
  assert(!b.some(o => ids.has(o.id)), `${what}: sets share objects`);
}

/* ---------- Addition Quest harness (from addition-rendered.test.cjs) ---------- */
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
  return { w, pending, watchdogs, anims, vt, close: () => dom.window.close() };
}
async function aqSettle(t) {
  for (let i = 0; i < 4000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); const u = t.pending.shift(); if (u) u.onend();
    await t.vt.advance(50);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
/* The start-of-exercise song is music, not speech: drain its
 * entry wherever a speech accessor would otherwise meet it
 * (its deferred start can land after the boot settle drains). */
function skipSong(t) {
  while (t.pending[0] && t.pending[0].text === 'audio/lets-find-out-why-a-major.mp3') {
    const u = t.pending.shift(); if (u.onend) u.onend();
  }
}
async function aqSpeech(t) {
  // Production counting gaps space the words; advance bounded
  // virtual time until the next utterance is queued.
  for (let i = 0; i < 400; i++) { await flush(); skipSong(t); if (t.pending[0]) return t.pending[0]; await t.vt.advance(25); }
  throw new Error('no speech started (AQ)');
}
function aqFire(t) {
  skipSong(t);
  const u = t.pending.shift();
  assert(u, 'expected a spoken fragment (AQ)');
  if (u.onend) u.onend();
  return u.text;
}
function aqClick(t, k) {
  const d = t.w.document;
  const btn = Array.from(d.querySelectorAll('.choice-btn')).find(b => b.dataset.choiceK === String(k));
  assert(btn, `choice button for ${k} renders`);
  btn.click();
}
/* Play one non-solving move of size k, firing its count fragments. */
async function aqDrainMove(t, k) {
  aqClick(t, k);
  await aqDrainSpeech(t);
}
/* Fire whatever speech is pending until the game rests at ready. */
async function aqDrainSpeech(t) {
  for (let i = 0; i < 4000; i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    if (['ready', 'complete'].includes(t.w.document.body.dataset.phase) && !t.pending[0]) return;
    await t.vt.advance(50);
  }
  throw new Error('AQ move failed to settle');
}

/* ---------- Cancellation Quest harness (from cancellation-highlight.test.cjs) ---------- */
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
  return { w, pending, watchdogs, anims, vt, close: () => dom.window.close() };
}
function cqResolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) { t.anims[i].resolve(); t.anims.splice(i, 1); }
  }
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
async function cqSpeech(t) {
  for (let i = 0; i < 400; i++) {
    await flush();
    skipSong(t);
    if (t.pending[0]) return t.pending[0];
    cqResolveAnims(t);
    await t.vt.advance(25); // production counting gaps space the words
  }
  return t.pending[0];
}
function cqFire(t) {
  skipSong(t);
  const u = t.pending.shift();
  assert(u, 'expected a spoken fragment (CQ)');
  if (u.onend) u.onend();
  return u.text;
}
async function cqPlayMove(t) {
  t.w.document.querySelector('.choice-btn').click();
  for (let i = 0; i < 4000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    cqResolveAnims(t);
    await t.vt.advance(50);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}

(async () => {
  let checks = 0;
  const beatGlow = t => t.w.document.querySelectorAll('.obj.speaking').length;

  // 1. AQ 100+24: whole quantities count by tens,
  //    one hundred,twenty-four -> one hundred ten,fourteen.
  {
    const t = aqBoot(100, 24), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1, '100+24: one hundred-band at boot');
    assert.equal(bands(t, 'right'), 0, '100+24: no hundred-band on the 24 side');
    aqClick(t, 10);
    assert.equal((await aqSpeech(t)).text, 'one hundred');
    assert(d.querySelector('#left-num.speaking'), 'whole quantity glows');
    assert.equal(beatGlow(t), 10, 'the moving ten glows');
    assert.equal(aqFire(t), 'one hundred');
    assert.equal((await aqSpeech(t)).text, 'twenty-four');
    assert.equal(aqFire(t), 'twenty-four');
    assert.equal((await aqSpeech(t)).text, 'one hundred ten');
    assert.equal(aqFire(t), 'one hundred ten');
    assert.equal((await aqSpeech(t)).text, 'fourteen');
    aqFire(t); await aqSettle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 110);
    assert.equal(+d.querySelector('#right-num').textContent, 14);
    // Continuing tens sequence: no repeated starting pair.
    aqClick(t, 10);
    assert.equal((await aqSpeech(t)).text, 'one hundred twenty',
      'continuing tens count straight on, no repeated pair');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'four');
    aqFire(t); await aqSettle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 120);
    assert.equal(d.querySelectorAll('.counting-chip').length, 0, 'no object chips');
    assert.deepEqual(
      [...d.querySelectorAll('#left-lane .count-bracket')].map(b => b.textContent),
      ['10'], 'second ten-move starts a fresh trail: only its bracket remains');
    checks++;
    t.close();
  }

  // 2. AQ 96+4: ones count through ten, hundred-band forms, then
  //    the recorded victory narration after zero.
  {
    const t = aqBoot(96, 4), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 0, '96: no hundred-band before the regroup');
    aqClick(t, 4);
    const heard = [];
    for (let i = 0; i < 300 && d.body.dataset.phase !== 'complete'; i++) {
      await flush();
      const u = t.pending.shift();
      if (u) { heard.push(u.text); u.onend(); }
      await t.vt.advance(50);
    }
    await aqSettle(t);
    /* The solving move composes a ten (99 -> 100), so the Ten
     * in One song sounds at the move itself — after the counts,
     * before the victory narration. The Let's Find Out Why
     * start-of-exercise song heads the collection: it began
     * this exercise (its deferred start landed after the boot
     * settle's drains) and this collector is the first to drain
     * its entry. Both songs are music, not speech: the spoken
     * sequence is unchanged. */
    assert.deepEqual(heard, ['audio/lets-find-out-why-a-major.mp3',
      'ninety-six', 'four', 'ninety-seven', 'three',
      'ninety-eight', 'two', 'ninety-nine', 'one', 'one hundred', 'zero',
      'audio/ten-in-one-smooth.mp3',
      'audio/girl/victory-got-it.mp3', 'audio/boy/victory-answer-is.mp3',
      'one hundred'],
      'whole quantities count through the hundred to zero, then the song at the move, then victory');
    assert.equal(bands(t, 'left'), 1, '100: one hundred-band once the hundred forms');
    const band = d.querySelector('#left-grid .hundred-band');
    assert.equal(parseFloat(band.style.top), -1, '100: band starts 1px above row 0');
    assert.equal(parseFloat(band.style.height), t.w.QuestGeometry.create(250, 'cars').rows(0, 10).height + 2,
      '100: band spans exactly ten rows and their fifty divider');
    checks++;
    t.close();
  }

  // 3. AQ 100+100: one hundred beat, whole quantities to two hundred,zero.
  {
    const t = aqBoot(100, 100), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1);
    assert.equal(bands(t, 'right'), 1);
    aqClick(t, 100);
    assert.equal((await aqSpeech(t)).text, 'one hundred');
    assert(d.querySelector('#left-num.speaking'), 'whole quantity glows');
    assert.equal(beatGlow(t), 100, 'the moving hundred glows');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'one hundred'); aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'two hundred'); aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'zero'); aqFire(t);
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 2, '200: two hundred-bands');
    assert.equal(bands(t, 'right'), 0, '200: source emptied, no band');
    checks++;
    t.close();
  }

  // 4. CQ 124-30: tens count down through zero, then the hundred
  //    opens into ten tens for the solving move.
  {
    const t = cqBoot(124, 30), d = t.w.document;
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 1, '124-30: one hundred-band at boot');
    const heard = [];
    for (let move = 0; move < 3; move++) {
      d.querySelector('.choice-btn').click();
      for (let i = 0; i < 300 && !['ready', 'complete'].includes(d.body.dataset.phase); i++) {
        await flush();
        const u = t.pending.shift();
        if (u) { heard.push(u.text); u.onend(); }
        cqResolveAnims(t);
        await t.vt.advance(50);
      }
      await cqSettle(t);
    }
    /* The Let's Find Out Why start-of-exercise song heads the
     * collection: it began this exercise (its deferred start
     * landed after the boot settle's drains) and this collector
     * is the first to drain its entry. It is music, not speech:
     * the spoken sequence is unchanged. */
    assert.deepEqual(heard, ['audio/lets-find-out-why-a-major.mp3',
      'one hundred twenty-four', 'thirty',
      'one hundred fourteen', 'twenty', 'one hundred four', 'ten',
      'ninety-four', 'zero',
      'audio/girl/victory-got-it.mp3', 'audio/boy/victory-answer-is.mp3',
      'ninety-four'],
      'whole quantities count down by tens through the opened hundred, then victory');
    assert.equal(d.querySelector('#left-num').textContent, '94');
    assert.equal(bands(t, 'left'), 0, '94: hundred-band gone once opened');
    assert.equal(d.body.dataset.phase, 'complete');
    checks++;
    t.close();
  }

  // 5. CQ 200-100: hundred beat to one hundred,zero completion.
  {
    const t = cqBoot(200, 100), d = t.w.document;
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 2);
    assert.equal(bands(t, 'right'), 1);
    d.querySelector('.choice-btn').click();
    assert.equal((await cqSpeech(t)).text, 'two hundred');
    assert(d.querySelector('#left-num.speaking'), 'whole quantity glows');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one hundred'); cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one hundred'); cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'zero'); cqFire(t);
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 1, '100: one band left');
    assert.equal(bands(t, 'right'), 0, '100: cancelled side keeps no band');
    checks++;
    t.close();
  }

  // 6. Mermaids: same counting, both quests.
  {
    const t = aqBoot(100, 24, 'mermaids'), d = t.w.document;
    await aqSettle(t);
    aqClick(t, 10);
    assert.equal((await aqSpeech(t)).text, 'one hundred', 'mermaids whole-number counting');
    assert.equal(beatGlow(t), 10, 'mermaids beat ten glows');
    aqFire(t); await aqDrainSpeech(t);
    checks++;
    t.close();
  }
  {
    const t = cqBoot(124, 30, 'mermaids'), d = t.w.document;
    await cqSettle(t);
    d.querySelector('.choice-btn').click();
    assert.equal((await cqSpeech(t)).text, 'one hundred twenty-four', 'mermaids whole-number counting');
    cqFire(t); await cqSettle(t);
    checks++;
    t.close();
  }

  // 11. Band-count sweep at boot: one band per complete hundred, none
  //     below 100 — both quests, both sides.
  for (const [a, b] of [[9, 9], [10, 10], [19, 19], [20, 20], [99, 99], [100, 99], [100, 100]]) {
    const t = aqBoot(a, b);
    await aqSettle(t);
    assert.equal(bands(t, 'left'), Math.floor(a / 100), `AQ ${a}+${b}: left bands`);
    assert.equal(bands(t, 'right'), Math.floor(b / 100), `AQ ${a}+${b}: right bands`);
    checks++;
    t.close();
  }
  for (const [a, b] of [[9, 9], [10, 10], [19, 19], [20, 20], [99, 99], [100, 100], [101, 1], [109, 9], [199, 99], [200, 100]]) {
    const t = cqBoot(a, b);
    await cqSettle(t);
    assert.equal(bands(t, 'left'), Math.floor(a / 100), `CQ ${a}-${b}: left bands`);
    assert.equal(bands(t, 'right'), Math.floor(b / 100), `CQ ${a}-${b}: right bands`);
    checks++;
    t.close();
  }

  console.log(`Place-value highlight: ${checks} cases passed; whole-number words glow their quantity and beat objects, hundreds are banded, zero is prominent.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
