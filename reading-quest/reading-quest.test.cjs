'use strict';
/* Word Quest prototype (reading-quest/): word data, keyboard
 * windows, the decided rotation algorithm (counters + coin-flip +
 * rescue at 3), stages/promotion/retirement/park rules, and the
 * test-only state links that seed the page.
 * Run: NODE_PATH=<jsdom> node reading-quest/reading-quest.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const W = require('./reading-words.js');
const R = require('./reading-rotation.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- word data + keyboard windows ---- */
{
  eq(W.WORDS.length, 6, 'six starter words');
  const cat = W.wordById('cat');
  deep(cat.units.map((u) => u.g), ['c', 'a', 't'], 'cat units');
  eq(cat.rival.pos, 0, 'cat rival is at the first sound');
  ok(cat.rival.text.includes('KITE'), 'cat rival names its word');

  const cw = W.windowsFor('c');
  eq(cw.length, 3, 'c has three windows (one per position)');
  deep(cw.map((w) => w.letters.join('')).sort(), ['cvb', 'xcv', 'zxc'],
    'c windows are consecutive keyboard groups');
  deep(cw.map((w) => w.pos).sort(), [0, 1, 2], 'c can sit 1st, 2nd, 3rd');
  deep(W.windowsFor('a').map((w) => w.letters.join('')), ['asd'],
    'a is a row edge: only one window');
  deep(W.windowsFor('l').map((w) => w.letters.join('')), ['jkl'],
    'l is a row edge: only one window');
  for (const w of W.WORDS) {
    for (const u of w.units) {
      ok(W.windowsFor(u.g).length >= 1, `window exists for ${u.g}`);
      for (const win of W.windowsFor(u.g)) {
        eq(win.row.indexOf(win.letters.join('')), win.start,
          'window letters are consecutive in their row');
      }
    }
  }
  deep(W.displayRows('c'), ['zxcvbnm', 'asdfghjkl'],
    'c shows the Z-row and the A-row');
  eq(W.chantDisplay(cat, 0), 'CAT — kuh kuh CAT — CAT',
    'first-letter chant: word, sound sound word, word');
  eq(W.chantDisplay(cat, 2), 'CAT — CAT tuh tuh CAT',
    'last-letter chant flips: word, word sound sound word');
}

/* ---- rotation: the decided algorithm ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(7) });
  rot.seed(['cat', 'dog', 'sun']);
  const lastSeen = {};
  let prev = null;
  let rescues = 0, flips = 0;
  for (let turn = 0; turn < 300; turn++) {
    const pick = rot.next();
    ok(pick.id !== prev, 'never back-to-back');
    if (prev !== null && lastSeen[pick.id] !== undefined) {
      const gap = turn - lastSeen[pick.id] - 1;
      ok(gap >= 1 && gap <= 3, `gap for ${pick.id} in {1,2,3}, got ${gap}`);
    }
    lastSeen[pick.id] = turn;
    prev = pick.id;
    if (pick.via === 'rescue') rescues++;
    if (pick.via === 'flip') flips++;
    const cs = Object.values(rot.counters);
    eq(new Set(cs).size, cs.length, 'counters all different after a turn');
    // Random outcomes: mostly eliminations, sometimes first-tap.
    rot.record(pick.id, { firstTap: turn % 5 === 0, naked: false });
    eq(rot.active.length, 3, 'rotation always holds three words');
  }
  ok(rescues > 0, 'rescues fire');
  ok(flips > 0, 'coin-flips fire');
}

/* ---- rotation: rescue is a deadline ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(1) });
  rot.restore({
    active: [
      { id: 'cat', stage: 2, streak: 1, encounters: 4, firstTaps: 2, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 3, firstTaps: 1, read: false },
      { id: 'sun', stage: 3, streak: 2, encounters: 6, firstTaps: 4, read: false }],
    counters: { cat: 3, dog: 1, sun: 2 }, retired: [], parked: [],
    lastPlayed: 'dog', debutId: null, log: [] });
  const pick = rot.next();
  eq(pick.id, 'cat', 'the word at counter 3 is rescued');
  eq(pick.via, 'rescue', 'rescue, not a flip');
}

/* ---- stages: promotion, retirement, park ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(3) });
  rot.seed(['cat', 'dog', 'sun']);
  for (let i = 0; i < 3; i++) {
    rot.forcePlay('cat');
    deep(rot.record('cat', { firstTap: true, naked: false }),
      i < 2 ? [] : ['promoted'], 'third first-tap in a row promotes');
  }
  eq(rot.entry('cat').stage, 2, 'cat promoted to stage 2');
  eq(rot.entry('cat').streak, 0, 'streak resets on promotion');
  rot.forcePlay('cat');
  rot.record('cat', { firstTap: false, naked: false });
  eq(rot.entry('cat').streak, 0, 'an elimination resets the streak');

  const rot2 = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(5) });
  rot2.restore({
    active: [
      { id: 'pig', stage: 4, streak: 2, encounters: 8, firstTaps: 7, read: false },
      { id: 'cat', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false }],
    counters: { pig: 0, cat: 2, dog: 1 }, retired: [], parked: [],
    lastPlayed: 'pig', debutId: null, log: [] });
  rot2.forcePlay('pig');
  deep(rot2.record('pig', { firstTap: true, naked: false }), ['retired'],
    'stage-4 streak of three retires the word');
  ok(rot2.retired.includes('pig'), 'pig is retired');
  eq(rot2.active.length, 3, 'the slot refilled');
  const entered = rot2.active.find((w) => w.id !== 'cat' && w.id !== 'dog');
  eq(rot2.counters[entered.id], 3, 'the new word enters at counter 3');
  // Entry edge: cat was already at counter 3 when the new word
  // entered, so cat's rescue fires first and the debut follows
  // immediately after (the new word's counter is frozen at 3).
  let debut = null;
  for (let i = 0; i < 3 && !debut; i++) {
    const p = rot2.next();
    if (p.id === entered.id) debut = p;
    else rot2.record(p.id, { firstTap: false, naked: false });
  }
  ok(debut, 'the new word debuts within three turns');
  eq(debut.via, 'debut', 'the debut arrives via the rescue');

  const rot3 = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(9) });
  rot3.seed(['cat', 'dog', 'sun']);
  let events = [];
  for (let i = 0; i < 10; i++) {
    rot3.forcePlay('dog');
    events = rot3.record('dog', { firstTap: false, naked: false });
  }
  deep(events, ['parked'], 'ten encounters, no first-tap: the word parks');
  ok(rot3.parked.includes('dog'), 'dog is parked');
  eq(rot3.active.length, 3, 'the parked slot refilled');
}

/* ---- naked words ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(11) });
  rot.restore({
    active: [
      { id: 'sun', stage: 5, streak: 0, encounters: 9, firstTaps: 6, read: false },
      { id: 'cat', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false }],
    counters: { sun: 0, cat: 2, dog: 1 }, retired: ['sun'], parked: [],
    lastPlayed: 'sun', debutId: null, log: [] });
  rot.forcePlay('sun');
  deep(rot.record('sun', { firstTap: true, naked: true }), ['naked-read'],
    'a naked success is recorded distinctly');
  ok(rot.retired.includes('sun'), 'a read word stays retired');
  eq(rot.active.length, 3, 'the naked slot refilled');

  const rot4 = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(13) });
  rot4.restore({
    active: [
      { id: 'sun', stage: 5, streak: 0, encounters: 9, firstTaps: 6, read: false },
      { id: 'cat', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false }],
    counters: { sun: 0, cat: 2, dog: 1 }, retired: ['sun'], parked: [],
    lastPlayed: 'sun', debutId: null, log: [] });
  rot4.forcePlay('sun');
  deep(rot4.record('sun', { firstTap: false, naked: false }), ['naked-missed'],
    'a scaffolded naked finish is a miss');
  eq(rot4.entry('sun').stage, 4, 'the word returns to stage-4 work');
  ok(!rot4.retired.includes('sun'), 'the word is no longer retired');
}

/* ---- the page and its state links ---- */
const html = fs.readFileSync(path.join(__dirname, 'reading-quest.html'), 'utf8');
const scripts = ['reading-words.js', 'reading-rotation.js', 'reading-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) {
  dom.window.document.getElementById('start-btn').click();
  return dom.window.document;
}

{
  // Production path: the game never starts.
  const dom = boot('https://mathachoo.com/reading-quest/reading-quest.html#v=1&kind=reading&scenario=fresh');
  eq(dom.window.document.getElementById('app').hidden, true,
    'production ignores the link: app stays hidden');
  eq(dom.window.document.getElementById('test-only').hidden, false,
    'production shows the test-only notice');
  dom.window.close();
}
{
  // Malformed link on /test/: no half-applied state.
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=bogus');
  eq(dom.window.document.getElementById('app').hidden, true,
    'an unknown scenario never starts the game');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  eq(doc.getElementById('encounter').hidden, false, 'fresh: encounter shows');
  ok(doc.getElementById('chant-line').textContent.includes('CAT'),
    'fresh: the chant names CAT');
  const slots = doc.querySelectorAll('.rq-slot');
  eq(slots[0].textContent, '?', 'fresh: stage 1 blanks the first letter');
  eq(slots[1].textContent, 'a', 'fresh: the rest of the word is given');
  const opts = [...doc.querySelectorAll('.rq-opt')];
  eq(opts.length, 3, 'fresh: three keyboard choices');
  ok(opts.some((b) => b.dataset.letter === 'c'), 'fresh: c is among them');
  const letters = opts.map((b) => b.dataset.letter).join('');
  ok('zxcvbnm'.includes(letters), 'fresh: choices are consecutive in the row');
  ok(doc.querySelectorAll('.rq-key.win').length === 3,
    'fresh: the window is highlighted on the shrunken keyboard');
  // A wrong tap locks; the right tap completes and parties.
  const wrong = opts.find((b) => b.dataset.letter !== 'c');
  wrong.click();
  eq(wrong.disabled, true, 'a wrong tap locks that letter');
  opts.find((b) => b.dataset.letter === 'c').click();
  eq(doc.getElementById('party').hidden, false, 'completion shows the party');
  ok(doc.getElementById('party-line').textContent.includes('This would be a jingle'),
    'the party speaks a labelled jingle placeholder');
  ok(doc.getElementById('party-line').textContent.includes('KITE'),
    'the rival note is in the party for CAT stage 1');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=shift');
  const doc = start(dom);
  eq(doc.getElementById('shift-btn').getAttribute('aria-pressed'), 'true',
    'shift link: Shift is armed');
  const opts = [...doc.querySelectorAll('.rq-opt')];
  ok(opts.every((b) => b.textContent === b.dataset.letter.toUpperCase()),
    'shift link: the trio shows capitals');
  opts.find((b) => b.dataset.letter !== 'c').click();
  eq(doc.getElementById('shift-btn').getAttribute('aria-pressed'), 'false',
    'any pick consumes Shift');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=caps');
  const doc = start(dom);
  eq(doc.getElementById('caps-btn').getAttribute('aria-pressed'), 'true',
    'caps link: Caps is on');
  const opts = [...doc.querySelectorAll('.rq-opt')];
  opts.find((b) => b.dataset.letter === 'c').click();
  eq(doc.getElementById('party').hidden, false,
    'caps link: a capital C still completes CAT (case never affects correctness)');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  const slots = [...doc.querySelectorAll('.rq-slot')];
  ok(slots.every((s) => s.textContent === '?'),
    'stage 4: the whole word is blank');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=naked');
  const doc = start(dom);
  eq(doc.getElementById('naked').hidden, false, 'naked: the naked screen shows');
  eq(doc.getElementById('naked-word').textContent, 'sun', 'naked: SUN alone');
  eq(doc.getElementById('scaffold-pic').hidden, true, 'naked: no picture yet');
  doc.getElementById('notyet-btn').click();
  eq(doc.getElementById('scaffold-pic').hidden, false,
    'naked: Not yet fades in the picture scaffold');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=naked');
  const doc = start(dom);
  doc.getElementById('said-btn').click();
  eq(doc.getElementById('party').hidden, false, 'naked: She said it parties');
  ok(doc.getElementById('stat-line').textContent.includes('Naked reads: 1'),
    'naked: the read is recorded in the grown-up corner');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=rotation');
  const doc = start(dom);
  ok(doc.getElementById('chant-line').textContent.includes('tuh tuh'),
    'rotation: the rescue word (CAT, stage 2) plays first');
  ok(doc.getElementById('rotation-state').textContent.includes('cat · stage 2'),
    'rotation: the grown-up corner shows the mid-rotation state');
  dom.window.close();
}

/* ---- the catalog lists every reading link ---- */
{
  const catalog = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'preview-catalog.json'), 'utf8'));
  const ids = catalog.preexisting.map((p) => p.id);
  for (const id of ['reading-fresh', 'reading-stage4', 'reading-naked',
    'reading-shift', 'reading-caps', 'reading-rotation']) {
    ok(ids.includes(id), `catalog lists ${id}`);
    const link = catalog.preexisting.find((p) => p.id === id).link;
    ok(link.startsWith('https://mathachoo.com/test/reading-quest/reading-quest.html#'),
      `${id} link targets the prototype page on /test/`);
  }
  const devConfig = fs.readFileSync(
    path.join(__dirname, '..', 'scripts', 'seasonal', 'dev-config.html'), 'utf8');
  for (const p of catalog.preexisting) {
    ok(devConfig.includes(`data-scenario="${p.id}"`), `dev-config lists ${p.id}`);
  }
}

console.log(`reading-quest: ${checks} checks passed`);
