/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node place-value-highlight.test.cjs
 * P1: place-value highlights are a partition of the number. For 124 the
 * child must see one hundred (rows 0-9), two additional tens (rows
 * 10-11) and four ones — never the tens re-lighting the first rows of
 * the hundred. Regression for objectsForFrag slicing tens from index 0:
 * tens are the rows AFTER any complete hundreds. Also: one enclosing
 * hundred-band per complete hundred, tracking formation and removal.
 * Covers both quests, both themes, zero-valued places (no unrelated
 * objects glow), and the driven values 100, 101, 109, 110, 124, 199, 200.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const { seedQuest } = require('./quest-test-harness.cjs');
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
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (f, ms) => ms === 8000 ? (watchdogs.push(f), 0) : timer(f, ms);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'addition', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename)) w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // optional annotation/treasure layers omitted, as before
  }
  return { w, pending, watchdogs, anims, close: () => dom.window.close() };
}
async function aqSettle(t) {
  for (let i = 0; i < 40 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); const u = t.pending.shift(); if (u) u.onend();
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
async function aqSpeech(t) {
  for (let i = 0; i < 60; i++) { await flush(); if (t.pending[0]) return t.pending[0]; }
  throw new Error('no speech started (AQ)');
}
function aqFire(t) {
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
  for (let i = 0; i < 200; i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    if (['ready', 'complete'].includes(t.w.document.body.dataset.phase) && !t.pending[0]) return;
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
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (f, ms) => ms === 8000 ? (watchdogs.push(f), 0) : timer(f, ms);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; }, speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // guided harness: omit strategic + optional annotation/treasure layers
  }
  return { w, pending, watchdogs, anims, close: () => dom.window.close() };
}
function cqResolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) { t.anims[i].resolve(); t.anims.splice(i, 1); }
  }
}
async function cqSettle(t) {
  for (let i = 0; i < 80 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    cqResolveAnims(t);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
async function cqSpeech(t) {
  for (let i = 0; i < 30; i++) {
    await flush();
    if (t.pending[0]) return t.pending[0];
    cqResolveAnims(t);
  }
  return t.pending[0];
}
function cqFire(t) {
  const u = t.pending.shift();
  assert(u, 'expected a spoken fragment (CQ)');
  if (u.onend) u.onend();
  return u.text;
}
async function cqPlayMove(t) {
  t.w.document.querySelector('.choice-btn').click();
  for (let i = 0; i < 120 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    cqResolveAnims(t);
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}

(async () => {
  let checks = 0;

  // 1. AQ 100+24: the tens highlight is the rows AFTER the hundred.
  //    After the first ten-move the destination is 110: "one ten"
  //    glows row 10, not row 0; after the second it is 120: "two
  //    tens" glows rows 10-11. The other side's tens (no hundreds
  //    there) still glow from row 0.
  {
    const t = aqBoot(100, 24), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1, '100+24: one hundred-band on the 100 side at boot');
    assert.equal(bands(t, 'right'), 0, '100+24: no hundred-band on the 24 side at boot');
    aqClick(t, 10);
    assert.equal((await aqSpeech(t)).text, 'one ten', '110: left counts "one ten"');
    assertSpeaking(t, 'left', 10, [10], '110: "one ten" glows the ten AFTER the hundred');
    assert(d.querySelector('#left-num .d-tens.speaking'), '110: tens digit glows');
    assert.equal(aqFire(t), 'one ten');
    assert.equal((await aqSpeech(t)).text, 'one ten', '14: right counts "one ten"');
    assertSpeaking(t, 'right', 10, [0], '14: right tens glow from row 0 (no hundred there)');
    aqFire(t); await aqSettle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 110);
    assert.equal(+d.querySelector('#right-num').textContent, 14);
    assert.equal(bands(t, 'left'), 1, '110: still exactly one hundred-band');
    aqClick(t, 10);
    assert.equal((await aqSpeech(t)).text, 'two tens', '120: left counts "two tens"');
    assertSpeaking(t, 'left', 20, [10, 11], '120: "two tens" glows rows 10-11');
    assert.equal(aqFire(t), 'two tens');
    assert.equal((await aqSpeech(t)).text, 'zero tens', '4: right tens have run out');
    assertSpeaking(t, 'right', 0, [], 'zero tens names no objects');
    aqFire(t); await aqSettle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 120);
    // The four one-moves finish 124; the answer narration is the
    // full partition: hundred, tens, ones, mutually exclusive.
    for (let i = 0; i < 3; i++) await aqDrainMove(t, 1);
    aqClick(t, 1); // solving move: celebrate speaks the answer
    assert.equal((await aqSpeech(t)).text, 'The answer is', '124: answer spoken whole first');
    const whole = assertSpeaking(t, 'left', 124, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], '124: whole answer glows every object');
    assert.equal(aqFire(t), 'The answer is');
    assert.equal((await aqSpeech(t)).text, 'one hundred', '124: answer counts "one hundred"');
    const hun = assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '124: "one hundred" glows rows 0-9');
    assert.equal(aqFire(t), 'one hundred');
    assert.equal((await aqSpeech(t)).text, 'two tens', '124: answer counts "two tens"');
    const tens = assertSpeaking(t, 'left', 20, [10, 11], '124: "two tens" glows rows 10-11');
    assert.equal(aqFire(t), 'two tens');
    assert.equal((await aqSpeech(t)).text, 'four ones', '124: answer counts "four ones"');
    const ones = assertSpeaking(t, 'left', 4, [12], '124: "four ones" glows the bottom row');
    aqFire(t); await aqSettle(t);
    disjoint(hun, tens, '124: hundred and tens highlight disjoint sets');
    disjoint(tens, ones, '124: tens and ones highlight disjoint sets');
    disjoint(hun, ones, '124: hundred and ones highlight disjoint sets');
    assert.equal(new Set([...hun, ...tens, ...ones].map(o => o.id)).size, 124,
      '124: hundred + tens + ones cover every object exactly once');
    assert.equal(whole.length, 124);
    assert.equal(d.body.dataset.phase, 'complete');
    checks++;
    t.close();
  }

  // 2. AQ 100+99 = 199: nine tens after the hundred — the strongest
  //    discriminator, since the bug re-lit rows 0-8 as "nine tens".
  //    The 1-move is always offered, so drive the counting path.
  {
    const t = aqBoot(100, 99), d = t.w.document;
    await aqSettle(t);
    for (let i = 0; i < 89; i++) await aqDrainMove(t, 1);
    // The 90th one-move lands the destination on 190 — a regroup, so
    // the destination counts in full: "one hundred", "nine tens".
    aqClick(t, 1);
    assert.equal((await aqSpeech(t)).text, 'one hundred', '190: left counts "one hundred"');
    assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '190: "one hundred" glows rows 0-9');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'nine tens', '190: left counts "nine tens"');
    assertSpeaking(t, 'left', 90, [10, 11, 12, 13, 14, 15, 16, 17, 18], '190: "nine tens" glows rows 10-18');
    aqFire(t);
    await aqDrainSpeech(t); // remaining count fragment + regroup note
    assert.equal(+d.querySelector('#left-num').textContent, 190);
    for (let i = 0; i < 8; i++) await aqDrainMove(t, 1);
    aqClick(t, 1); // solving move
    assert.equal((await aqSpeech(t)).text, 'The answer is', '199: answer spoken whole first');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'one hundred', '199: answer counts "one hundred"');
    const hun = assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '199: "one hundred" glows rows 0-9');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'nine tens', '199: answer counts "nine tens"');
    const tens = assertSpeaking(t, 'left', 90, [10, 11, 12, 13, 14, 15, 16, 17, 18], '199: "nine tens" glows rows 10-18');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'nine ones', '199: answer counts "nine ones"');
    const ones = assertSpeaking(t, 'left', 9, [19], '199: "nine ones" glows the bottom row');
    aqFire(t); await aqSettle(t);
    disjoint(hun, tens, '199: hundred and tens highlight disjoint sets');
    disjoint(tens, ones, '199: tens and ones highlight disjoint sets');
    assert.equal(new Set([...hun, ...tens, ...ones].map(o => o.id)).size, 199,
      '199: hundred + tens + ones cover every object exactly once');
    checks++;
    t.close();
  }

  // 3. AQ 96+4 = 100: no band at boot; the hundred-band appears when
  //    the regroup completes, and the answer names only the hundred.
  {
    const t = aqBoot(96, 4), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 0, '96: no hundred-band before the regroup');
    for (let i = 0; i < 3; i++) await aqDrainMove(t, 1);
    aqClick(t, 1); // solving regroup move
    assert.equal((await aqSpeech(t)).text, 'The answer is', '100: answer spoken whole first');
    assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '100: whole answer is rows 0-9');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'one hundred', '100: answer counts "one hundred"');
    assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '100: "one hundred" glows rows 0-9');
    aqFire(t);
    // A multiple-of-ten answer names its zero ones aloud after the
    // count — that line, not a tens fragment, is what follows.
    assert.equal((await aqSpeech(t)).text, '100 is 1 hundred, 0 tens, 0 ones.',
      '100: answer names its zero ones aloud');
    aqFire(t);
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1, '100: one hundred-band once the hundred forms');
    const band = d.querySelector('#left-grid .hundred-band');
    assert.equal(parseFloat(band.style.top), -1, '100: band starts 1px above row 0');
    assert.equal(parseFloat(band.style.height), t.w.QuestGeometry.create(250, 'cars').rows(0, 10).height + 2,
      '100: band spans exactly ten rows and their fifty divider');
    checks++;
    t.close();
  }

  // 4. AQ 100+1 = 101 and 100+9 = 109: zero tens — the answer names
  //    the hundred and the ones, never a tens set.
  for (const [b, onesWord, onesN] of [[1, 'one one', 1], [9, 'nine ones', 9]]) {
    const t = aqBoot(100, b), d = t.w.document;
    await aqSettle(t);
    const total = 100 + b;
    for (let i = 0; i < b - 1; i++) await aqDrainMove(t, 1);
    aqClick(t, 1); // solving move
    assert.equal((await aqSpeech(t)).text, 'The answer is', `${total}: answer spoken whole first`);
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'one hundred', `${total}: answer counts "one hundred"`);
    assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], `${total}: "one hundred" glows rows 0-9`);
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, onesWord, `${total}: answer counts "${onesWord}"`);
    assertSpeaking(t, 'left', onesN, [10], `${total}: ones glow the bottom row only`);
    aqFire(t);
    await flush();
    assert.equal(t.pending.length, 0, `${total}: no tens fragment follows`);
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1, `${total}: one hundred-band`);
    checks++;
    t.close();
  }

  // 5. AQ 100+100 = 200: two hundreds, no tens or ones fragment.
  {
    const t = aqBoot(100, 100), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1, '200: one band per side at boot');
    assert.equal(bands(t, 'right'), 1, '200: one band per side at boot');
    aqClick(t, 100); // whole source at once: solving move
    assert.equal((await aqSpeech(t)).text, 'The answer is', '200: answer spoken whole first');
    assertSpeaking(t, 'left', 200, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
      '200: whole answer glows rows 0-19');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, 'two hundreds', '200: answer counts "two hundreds"');
    assertSpeaking(t, 'left', 200, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
      '200: "two hundreds" glows rows 0-19');
    aqFire(t);
    assert.equal((await aqSpeech(t)).text, '200 is 2 hundreds, 0 tens, 0 ones.',
      '200: answer names its zero ones aloud');
    aqFire(t);
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 2, '200: two hundred-bands once the second hundred forms');
    assert.equal(bands(t, 'right'), 0, '200: source side keeps no band once emptied');
    checks++;
    t.close();
  }

  // 6. CQ 124-30: tens after the hundred, then zero tens — a tens
  //    place running out names no objects at all.
  {
    const t = cqBoot(124, 30), d = t.w.document;
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 1, '124-30: one hundred-band at boot');
    assert.equal(bands(t, 'right'), 0, '124-30: no hundred-band on the 30 side');
    d.querySelector('.choice-btn').click();
    assert.equal((await cqSpeech(t)).text, 'one ten', '114: left counts "one ten"');
    assertSpeaking(t, 'left', 10, [10], '114: "one ten" glows the ten AFTER the hundred');
    assert(d.querySelector('#left-num .d-tens.speaking'), '114: tens digit glows');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'two tens', '20: right counts "two tens"');
    assertSpeaking(t, 'right', 20, [0, 1], '20: right tens glow rows 0-1');
    cqFire(t); await cqSettle(t);
    assert.equal(d.querySelector('#left-num').textContent, '114');
    d.querySelector('.choice-btn').click();
    assert.equal((await cqSpeech(t)).text, 'zero tens', '104: left tens have run out');
    assertSpeaking(t, 'left', 0, [], 'zero tens names no objects');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one ten', '10: right counts "one ten"');
    assertSpeaking(t, 'right', 10, [0], '10: right tens glow row 0');
    cqFire(t); await cqSettle(t);
    assert.equal(d.querySelector('#left-num').textContent, '104');
    // Third ten-move solves: 94 = nine tens + four ones.
    d.querySelector('.choice-btn').click();
    assert.equal((await cqSpeech(t)).text, 'The answer is', '94: answer spoken whole first');
    assertSpeaking(t, 'left', 94, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '94: whole answer glows rows 0-9');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'nine tens', '94: answer counts "nine tens"');
    assertSpeaking(t, 'left', 90, [0, 1, 2, 3, 4, 5, 6, 7, 8], '94: "nine tens" glows rows 0-8');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'four ones', '94: answer counts "four ones"');
    assertSpeaking(t, 'left', 4, [9], '94: "four ones" glows the bottom row');
    cqFire(t); await cqSettle(t);
    assert.equal(d.body.dataset.phase, 'complete');
    checks++;
    t.close();
  }

  // 7. CQ 129-5 = 124: the full partition in the ones phase (an
  //    opened ten lives in the tail) — hundred, tens, ones disjoint
  //    and covering every object exactly once.
  {
    const t = cqBoot(129, 5), d = t.w.document;
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 1, '129-5: one hundred-band at boot');
    for (let i = 0; i < 4; i++) await cqPlayMove(t);
    d.querySelector('.choice-btn').click(); // solving one-move
    assert.equal((await cqSpeech(t)).text, 'The answer is', '124: answer spoken whole first');
    const whole = assertSpeaking(t, 'left', 124, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      '124: whole answer glows every object');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one hundred', '124: answer counts "one hundred"');
    const hun = assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '124: "one hundred" glows rows 0-9');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'two tens', '124: answer counts "two tens"');
    const tens = assertSpeaking(t, 'left', 20, [10, 11], '124: "two tens" glows rows 10-11');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'four ones', '124: answer counts "four ones"');
    const ones = assertSpeaking(t, 'left', 4, [12], '124: "four ones" glows the tail row');
    cqFire(t); await cqSettle(t);
    disjoint(hun, tens, '124: hundred and tens highlight disjoint sets');
    disjoint(tens, ones, '124: tens and ones highlight disjoint sets');
    disjoint(hun, ones, '124: hundred and ones highlight disjoint sets');
    assert.equal(new Set([...hun, ...tens, ...ones].map(o => o.id)).size, 124,
      '124: hundred + tens + ones cover every object exactly once');
    assert.equal(whole.length, 124);
    assert.equal(d.body.dataset.phase, 'complete');
    checks++;
    t.close();
  }

  // 8. CQ 200-100: two bands at boot; the hundred-cancel leaves one.
  {
    const t = cqBoot(200, 100), d = t.w.document;
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 2, '200-100: two hundred-bands at boot');
    assert.equal(bands(t, 'right'), 1, '200-100: one hundred-band on the 100 side');
    d.querySelector('.choice-btn').click(); // the 100-move solves it
    assert.equal((await cqSpeech(t)).text, 'The answer is', '100: answer spoken whole first');
    assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '100: whole answer is rows 0-9');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one hundred', '100: answer counts "one hundred"');
    assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '100: "one hundred" glows rows 0-9');
    cqFire(t);
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 1, '100: one hundred-band left after the hundred-cancel');
    assert.equal(bands(t, 'right'), 0, '100: cancelled side keeps no band');
    checks++;
    t.close();
  }

  // 9. CQ 120-10 = 110: the answer names the hundred, then the one
  //    ten after it — never the first row of the hundred.
  {
    const t = cqBoot(120, 10), d = t.w.document;
    await cqSettle(t);
    d.querySelector('.choice-btn').click(); // solving ten-move
    assert.equal((await cqSpeech(t)).text, 'The answer is', '110: answer spoken whole first');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one hundred', '110: answer counts "one hundred"');
    const hun = assertSpeaking(t, 'left', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '110: "one hundred" glows rows 0-9');
    cqFire(t);
    assert.equal((await cqSpeech(t)).text, 'one ten', '110: answer counts "one ten"');
    const tens = assertSpeaking(t, 'left', 10, [10], '110: "one ten" glows row 10');
    cqFire(t); await cqSettle(t);
    disjoint(hun, tens, '110: hundred and tens highlight disjoint sets');
    assert.equal(d.body.dataset.phase, 'complete');
    checks++;
    t.close();
  }

  // 10. Mermaids: same partition, taller rows — both quests.
  {
    const t = aqBoot(100, 24, 'mermaids'), d = t.w.document;
    await aqSettle(t);
    assert.equal(bands(t, 'left'), 1, 'mermaids 100+24: one hundred-band at boot');
    aqClick(t, 10);
    assert.equal((await aqSpeech(t)).text, 'one ten', 'mermaids 110: left counts "one ten"');
    assertSpeaking(t, 'left', 10, [10], 'mermaids 110: "one ten" glows row 10');
    aqFire(t); await aqSpeech(t); aqFire(t); await aqSettle(t);
    checks++;
    t.close();
  }
  {
    const t = cqBoot(124, 30, 'mermaids'), d = t.w.document;
    await cqSettle(t);
    assert.equal(bands(t, 'left'), 1, 'mermaids 124-30: one hundred-band at boot');
    d.querySelector('.choice-btn').click();
    assert.equal((await cqSpeech(t)).text, 'one ten', 'mermaids 114: left counts "one ten"');
    assertSpeaking(t, 'left', 10, [10], 'mermaids 114: "one ten" glows row 10');
    cqFire(t); await cqSpeech(t); cqFire(t); await cqSettle(t);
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

  console.log(`Place-value highlight: ${checks} cases passed; tens glow after their hundred, hundreds are banded, zero places glow nothing.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
