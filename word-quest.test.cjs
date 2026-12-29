'use strict';
/* Word Solve (word-quest.html, a first-class Solve page): word data,
 * keyboard windows, the decided rotation algorithm, stages/promotion/
 * retirement/park rules, the shared equation presentation and
 * celebration system, free case keys, and the test-only state links.
 * Run with NODE_PATH=<jsdom>. */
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
  eq(W.WORDS.length, 30, 'the grown bank: thirty words');
  for (const w of W.WORDS) {
    eq(typeof w.sounds, 'number',
      `${w.id} carries a sound count (the settings length measure)`);
  }
  ok(W.WORDS.slice(0, 6).every((w) => w.sounds === 3), 'the original starters are all 3 sounds — segmenting load, not letters');
  const cat = W.wordById('cat');
  deep(cat.units.map((u) => u.g), ['c', 'a', 't'], 'cat units');
  eq(cat.rival.pos, 0, 'cat rival is at the first sound');
  ok(cat.rival.text.includes('KITE'), 'cat rival names its word');

  const cw = W.windowsFor('c');
  eq(cw.length, 3, 'c has three windows (one per position)');
  deep(cw.map((w) => w.letters.join('')).sort(), ['cvb', 'xcv', 'zxc'], 'c windows are consecutive keyboard groups');
  deep(cw.map((w) => w.pos).sort(), [0, 1, 2], 'c can sit 1st, 2nd, 3rd');
  deep(W.windowsFor('a').map((w) => w.letters.join('')), ['asd'],
    'a is a row edge: only one window');
  deep(W.windowsFor('l').map((w) => w.letters.join('')), ['jkl'],
    'l is a row edge: only one window');
  for (const w of W.WORDS) {
    for (const u of w.units) {
      for (const g of u.g) { // units are spelled letter by letter
        ok(W.windowsFor(g).length >= 1, `window exists for ${g}`);
        for (const win of W.windowsFor(g)) {
          eq(win.row.indexOf(win.letters.join('')), win.start, 'window letters are consecutive in their row');
        }
      }
    }
  }
  deep(W.displayRows('c'), ['zxcvbnm', 'asdfghjkl'], 'c shows the Z-row and the A-row');
  eq(W.chantDisplay(cat, 0), 'CAT — kuh, kuh, at — CAT', 'first-letter chant: word, segmented (sound, sound, rest), word');
  eq(W.chantDisplay(cat, 2), 'CAT — cat, tuh, tuh — CAT', 'last-letter chant: the same pattern — word, segmented (word chunk, sound, sound), word');

  /* Window randomization: every valid window position occurs
   * for a mid-row letter — the target is NOT pinned to one spot. */
  for (const letter of ['c', 't']) {
    const posSeen = new Set();
    const rng = mulberry(42);
    for (let i = 0; i < 600; i++) posSeen.add(W.pickWindow(letter, rng).pos);
    deep([...posSeen].sort(), [0, 1, 2], `all three window positions occur for ${letter}`);
  }

  /* Rival trios: target + true rival + one same-row neighbour. */
  eq(cat.rival.letter, 'k', 'cat rival letter is k');
  eq(cat.rival.example, 'KITE', 'cat rival example word is KITE');
  eq(W.rivalTrio(cat, 0, mulberry(1)).rivalId, 'kite', 'the trio names the rival word (its tap chants it)');
  ok(cat.rival.line.includes('KITE'), 'cat rival tap line names KITE');
  const sun = W.wordById('sun');
  eq(sun.rival.letter, 'c', 'sun rival letter is c');
  eq(sun.rival.example, 'CITY', 'sun rival example word is CITY');
  const seenNear = new Set();
  for (let s = 1; s <= 40; s++) {
    const rt = W.rivalTrio(cat, 0, mulberry(s));
    eq(rt.items.length, 3, 'rival trio has exactly three keys');
    const kc = rt.items.find((i) => i.g === 'k');
    const cc = rt.items.find((i) => i.g === 'c');
    const nn = rt.items.find((i) => i.role === 'neighbour');
    ok(kc.row < cc.row, 'K sits above C (home row over bottom row)');    ok(kc.x > cc.x, 'K sits to the right of C');
    eq(nn.row, cc.row, 'the neighbour shares the target row');
    ok(Math.abs(nn.col - cc.col) === 1, 'the neighbour is immediately beside C');
    seenNear.add(rt.neighbour);
  }
  deep([...seenNear].sort(), ['v', 'x'], 'the neighbour side is random: both x and v occur across draws');
  const rtSun = W.rivalTrio(sun, 0, mulberry(2));
  const sIt = rtSun.items.find((i) => i.g === 's');
  const cIt = rtSun.items.find((i) => i.g === 'c');
  ok(cIt.row > sIt.row && cIt.x > sIt.x, 'for SUN, C sits below-right of S');
  eq(W.rivalTrio(W.wordById('dog'), 0, mulberry(1)), null, 'dog has no rival: no rival trio');
  eq(W.rivalTrio(cat, 1, mulberry(1)), null, 'the cat rival applies only at its own position');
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
  // Entry edge: cat was already at counter 3 when the new word entered,
  // so cat's rescue fires first and the debut follows immediately
  // after (the new word's counter is frozen at 3).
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
const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['product-flags.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-word-clips.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];

function boot(url, rngValue) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) {
  // No start gate: booting the page IS starting the game.
  return dom.window.document;
}

{
  ok(scripts[0].includes('wordQuest: false'), 'the wordQuest feature flag lives in product-flags.js and defaults OFF');
  ok(controllerSrc.includes('ProductFlags'), 'the page consults the shared product flag (single source of truth)');
  ok(controllerSrc.includes('flagOnForSession'), 'the page boots only through the flag gate (link = session override)');
  ok(html.includes('quest-shared.css') && html.includes('mathachoo-harmony.css'),
    'the page wears the shared quest sheets and the harmony token system');
  ok(html.includes('quest-celebration.js') && html.includes('word-quest-celebration.js'),
    'celebrations run on the shared QuestCelebration system via the page binding');
  ok(!/rq-/.test(html + controllerSrc), 'no silo rq- classes survive on the unified page');
  ok(!controllerSrc.includes('caseBudget') && !controllerSrc.includes('resetCaseBudget'),
    'no case-key budget survives: the case keys are free');
  ok(!controllerSrc.includes('top-home'),
    'the controller never touches the Back chip: it stays a plain JS-free anchor (E4)');
  ok(controllerSrc.includes('pagehide') && controllerSrc.includes('cancelAudio'),
    'exit stop-duties sit at the one pagehide choke point, celebration audio included');
}
{
  // Production path: the game never starts.
  const dom = boot('https://mathachoo.com/word-quest.html#v=1&kind=reading&scenario=fresh');
  eq(dom.window.document.querySelector('.page').hidden, true, 'production ignores the link: the page stays hidden');
  eq(dom.window.document.getElementById('test-only').hidden, false, 'production shows the test-only notice');
  dom.window.close();
}
{
  // Malformed link on /test/: no half-applied state.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=bogus');
  eq(dom.window.document.querySelector('.page').hidden, true, 'an unknown scenario never starts the game');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = dom.window.document;
  eq(doc.getElementById('start-btn'), null, 'entry: there is no start button — no start gate');
  eq(doc.getElementById('encounter').hidden, false, 'entry: the first exercise is already up');
  eq(doc.getElementById('chant-line'), null, 'fresh: there is no chant text element — the chant is spoken only');
  eq(doc.getElementById('route-step'), null, 'fresh: there is no chant line above the board');
  eq(doc.getElementById('grownup'), null, 'fresh: there is no grown-up corner on the page');
  ok(dom.window.ReadingQuest.chantText().includes('CAT'), 'fresh: the chant names CAT (as data; it is never displayed)');
  const slots = doc.querySelectorAll('#word-equation > span');
  eq(slots[0].textContent, '?', 'fresh: stage 1 blanks the first letter');
  ok(slots[0].classList.contains('q'), 'fresh: the blank is the equation\'s own dashed ? box');
  eq(slots[1].textContent, 'a', 'fresh: the rest of the word is given');
  // The keyboard IS the buttons: all 26 letters on one surface, three of them blown up live in their true places.
  const opts = [...doc.querySelectorAll('.wq-key-live')];
  eq(opts.length, 3, 'fresh: three live choices blown up on the keyboard');
  ok(opts.some((b) => b.dataset.letter === 'c'), 'fresh: c is live');
  ok(opts.some((b) => b.dataset.letter === 'k'), 'fresh: the rival k is live for CAT (both K and C can be chosen)');
  const third = opts.find((b) => !['c', 'k'].includes(b.dataset.letter));
  ok(['x', 'v'].includes(third.dataset.letter), 'fresh: the third live key is a same-row neighbour of c');
  const kBtn = opts.find((b) => b.dataset.letter === 'k');
  const cBtn = opts.find((b) => b.dataset.letter === 'c');
  eq(kBtn.dataset.row, 'asdfghjkl', 'fresh: K blows up in the home row, its true place');
  eq(cBtn.dataset.row, 'zxcvbnm', 'fresh: C blows up in the bottom row');
  ok(Number(kBtn.dataset.col) > Number(cBtn.dataset.col), 'fresh: K sits to the right of C on the surface');
  eq(doc.querySelectorAll('#keyboard [data-letter]').length, 26, 'fresh: all 26 letters are on the one keyboard surface');
  const smalls = [...doc.querySelectorAll('.wq-key-small')];
  eq(smalls.length, 23, 'fresh: the other 23 letters stay small');
  eq(doc.getElementById('caps-btn').closest('.wq-krow').dataset.row, 'asdfghjkl', 'fresh: Caps is a key at the left of the home row');
  eq(doc.getElementById('shift-btn').closest('.wq-krow').dataset.row, 'zxcvbnm', 'fresh: Shift is a key at the left of the bottom row');
  // A small key is exploration only: never a pick, never locks.
  const q = smalls.find((b) => b.dataset.letter === 'q');
  q.click();
  eq(q.disabled, false, 'a small key never locks');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'a small key is never a pick');
  // The rival tap locks like a wrong tap; the round continues.
  kBtn.click();
  eq(kBtn.disabled, true, 'the rival tap locks that letter');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'the rival tap does not complete the round');
  third.click();
  eq(third.disabled, true, 'a wrong neighbour tap locks too');
  // The right tap completes IN PLACE: same screen, banner over it.
  cBtn.click();
  eq(doc.getElementById('encounter').hidden, false, 'completion stays on the encounter screen (no cut away)');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'the celebration banner shows in context');
  ok(doc.getElementById('celebrate-banner').classList.contains('show'),
    'the banner presents through the shared celebration mechanics (.show)');
  eq(doc.getElementById('cheer').textContent, '', 'no visible celebratory words — the party is spoken only');
  eq(doc.getElementById('cheer').hidden, true, 'the cheer stays empty and hidden, as on the Solve pages');
  ok(!doc.body.textContent.includes('This would be a jingle'), 'no jingle-placeholder text anywhere on the page');
  dom.window.close();
}
{
  // The rival scenario drops straight onto the CAT rival trio.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  eq(doc.getElementById('trio-zone').hidden, false, 'rival: the keyboard is already up (chant skipped)');
  const live = [...doc.querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter);
  ok(live.includes('c') && live.includes('k'), 'rival: both c and k are live choices');
  dom.window.close();
}
{
  // Per-encounter randomness, pinned by stubbed draws: the rival neighbour side and the window position both follow the draw.
  const d1 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh', 0);
  const live1 = [...start(d1).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter);
  ok(live1.includes('x') && !live1.includes('v'), 'draw 0: the neighbour beside c is x');
  d1.window.close();
  const d2 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh', 0.999);
  const live2 = [...start(d2).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter);
  ok(live2.includes('v') && !live2.includes('x'), 'draw ~1: the neighbour beside c is v');
  d2.window.close();
  const d3 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation', 0);
  const win1 = [...start(d3).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter).sort().join('');
  eq(win1, 'ert', 'draw 0: the t window is ert (t sits 3rd)');
  d3.window.close();
  const d4 = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation', 0.999);
  const win2 = [...start(d4).querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter).sort().join('');
  eq(win2, 'tuy', 'draw ~1: the t window is tyu (t sits 1st)');
  d4.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=shift');
  const doc = start(dom);
  eq(doc.getElementById('shift-btn').getAttribute('aria-pressed'), 'true', 'shift link: Shift is armed');
  const opts = [...doc.querySelectorAll('.wq-key-live')];
  ok(opts.every((b) => b.textContent === b.dataset.letter.toUpperCase()), 'shift link: live keys show capitals');
  ok([...doc.querySelectorAll('.wq-key-small')].every((b) => b.textContent === b.dataset.letter.toUpperCase()),
    'shift link: every small key flips case too (iOS-style)');
  opts.find((b) => b.dataset.letter !== 'c').click();
  eq(doc.getElementById('shift-btn').getAttribute('aria-pressed'), 'false', 'any pick consumes Shift');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=caps');
  const doc = start(dom);
  eq(doc.getElementById('caps-btn').getAttribute('aria-pressed'), 'true', 'caps link: Caps is on');
  const opts = [...doc.querySelectorAll('.wq-key-live')];
  opts.find((b) => b.dataset.letter === 'c').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'caps link: a capital C still completes CAT (case never affects correctness)');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  const slots = [...doc.querySelectorAll('#word-equation > span')];
  ok(slots.every((s) => s.textContent === '?'), 'stage 4: the whole word is blank');
  const live4 = [...doc.querySelectorAll('.wq-key-live')].map((b) => b.dataset.letter).join('');
  ok('qwertyuiop'.includes(live4), 'stage 4: no rival for p — live keys are a consecutive window');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked');
  const doc = start(dom);
  eq(doc.getElementById('naked').hidden, false, 'naked: the naked screen shows');
  eq(doc.getElementById('word-equation').textContent, 'sun', 'naked: SUN alone, in the equation bar');
  ok(doc.body.classList.contains('wq-naked'), 'naked: the page wears the naked presentation');
  eq(doc.getElementById('scaffold-pic').hidden, true, 'naked: no picture yet');
  doc.getElementById('notyet-btn').click();
  eq(doc.getElementById('scaffold-pic').hidden, false, 'naked: Not yet fades in the picture scaffold');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked');
  const doc = start(dom);
  doc.getElementById('said-btn').click();
  eq(doc.getElementById('naked').hidden, false, 'naked: the celebration stays on the naked screen');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'naked: She said it celebrates in place');
  ok(dom.window.ReadingQuest.statText().includes('Naked reads: 1'), 'naked: the read is recorded in the session state');
  dom.window.close();
}
{
  // Placement: the view exists only behind its link and frames the REAL
  // main page with the flag switched on for that session; the real
  // games.html source carries no card and no link to the prototype (the
  // card is built by word-quest-card.js only when the flag is on).
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=placement');
  const doc = dom.window.document;
  eq(doc.getElementById('placement').hidden, false, 'placement: the view shows');
  eq(doc.getElementById('encounter').hidden, true, 'placement: the game itself does not start');
  const frame = doc.getElementById('placement-frame');
  ok(frame, 'placement: the frame exists');
  ok(frame.src.includes('/test/games.html'), 'placement: the frame loads the real main page');
  ok(frame.src.includes('wordQuest=session'), 'placement: the frame carries the session override');
  const games = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
  ok(!games.includes('Word Quest'), 'the real Pick-a-game screen has NO Word Quest card');
  ok(!games.includes('reading-quest'), 'the real Pick-a-game screen does not link to the prototype');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation');
  const doc = start(dom);
  ok(dom.window.ReadingQuest.chantText().includes('tuh, tuh'), 'rotation: the rescue word (CAT, stage 2) plays first');
  ok(dom.window.ReadingQuest.rotationText().includes('cat · stage 2'), 'rotation: the session state shows the mid-rotation state');
  dom.window.close();
}

/* ---- Parental Settings' Words block applies to the session ---- */
function bootWithSettings(url, record) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  if (record) w.WordQuestSettings.write(record);
  for (const src of scripts.slice(2)) w.eval(src);
  return dom;
}
{
  // The range shapes the ordinary rotation, and every word starts at stage 1 — the start is automatic, not configured.
  const dom = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 3, maxSounds: 3 }, false);
  const doc = start(dom);
  const state = dom.window.ReadingQuest.rotationText();
  ok(state.includes('cat · stage 1') && state.includes('dog · stage 1') && state.includes('sun · stage 1'),
    'settings: the 3-to-3 span runs the starter words, all at stage 1');
  dom.window.close();
}
{
  // The 4–5 span used to fall back to the full bank (no word
  // stood inside it); with the grown bank it stands on its own.
  const dom = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 4, maxSounds: 5 }, false);
  const doc = start(dom);
  const state = dom.window.ReadingQuest.rotationText();
  ok(state.includes('taco · stage 1') && !state.includes('cat · stage 1'), 'settings: the 4–5 span runs its own words — no fallback');
  dom.window.close();
}
{
  // A record left in the retired bank/stage shape is ignored:
  // the game boots on the clean defaults.
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  w.sessionStorage.setItem('word-quest:settings', JSON.stringify(
    { chant: false, startStage: 3, words: ['pig', 'cat', 'hen'] }));
  for (const src of scripts.slice(2)) w.eval(src);
  const state = w.ReadingQuest.rotationText();
  ok(state.includes('cat · stage 1') && !state.includes('stage 3'), 'settings: a retired-shape record is ignored — defaults, stage 1');
  dom.window.close();
}
{
  // The chant always plays — no autoplay setting, and no skip
  // (Matt, 2026-12-28): Next is the game's only way on, and it
  // belongs to the completed word; the letters wait it out.
  // The 4–5 span pins it on the canonical clips: a clip chant
  // in flight (sources started, never ended) holds the letters.
  const dom = new JSDOM(html, { url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.fetch = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) });
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = () => Promise.resolve();
  w.AudioContext.prototype.decodeAudioData = () => Promise.resolve({ duration: 30 });
  w.AudioContext.prototype.createBufferSource = () => ({ buffer: null, connect() {}, disconnect() {}, start() {}, stop() {} });
  w.eval(scripts[0]); w.eval(scripts[1]);
  w.WordQuestSettings.write({ minSounds: 4, maxSounds: 5 });
  for (const src of scripts.slice(2)) w.eval(src);
  const doc = start(dom);
  eq(doc.getElementById('trio-zone').hidden, true, 'chant: the letters wait while the chant plays');
  eq(doc.getElementById('chant-skip'), null, 'chant: no skip control exists on the page');
  ok(![...doc.querySelectorAll('button')].some((b) => /skip/i.test(b.textContent)), 'chant: no button offers to skip anything');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'chant: Next is not presented before the word is complete');
  ok(!html.includes('chant-skip') && !controllerSrc.includes('chant-skip'), 'chant: the skip control is gone from page and controller alike');
  dom.window.close();
}

/* ---- Shift/Caps are free (Matt, 2026-12-28) ----
 * The prototype's anti-mash budget is gone: the case keys can
 * be pressed as often as she likes — never dimmed, never
 * disabled — because playing with case is exploration. If
 * mashing ever becomes a real problem, the fix is a parent
 * off-switch, not a budget. */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const shift = doc.getElementById('shift-btn');
  eq(shift.disabled, false, 'free keys: Shift starts enabled');
  for (let i = 0; i < 12; i++) shift.click();
  eq(shift.disabled, false, 'free keys: Shift is never disabled, however often it is pressed');
  eq(shift.getAttribute('aria-pressed'), 'false', 'free keys: an even run of presses leaves Shift disarmed');
  ok(!shift.className.includes('dim') && !shift.className.includes('spent'),
    'free keys: no dimming or spent styling exists on the key');
  shift.click();
  eq(shift.getAttribute('aria-pressed'), 'true', 'free keys: the next press still arms Shift');
  [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'free keys: the word completes');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('shift-btn').disabled, false, 'free keys: the next encounter keeps Shift enabled');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const caps = doc.getElementById('caps-btn');
  caps.click(); caps.click(); caps.click(); caps.click(); caps.click();
  eq(caps.disabled, false, 'free keys: Caps is never spent');
  eq(caps.getAttribute('aria-pressed'), 'true', 'free keys: an odd run of presses leaves Caps on');
  ok([...doc.querySelectorAll('.wq-key-live')].every(
    (b) => b.textContent === b.dataset.letter.toUpperCase()),
    'free keys: labels stay capital while Caps is on');
  dom.window.close();
}

/* ---- Back: game selection, and the session survives it ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  eq(dom.window.document.querySelector('.top-home').getAttribute('href'),
    'games.html#wordQuest=session',
    'back: a state-link session carries the override to the picker ' +
    '(a plain arrival would bounce to the gate — no Play entry)');
  dom.window.close();
}
{
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(scripts[0]);
  w.ProductFlags.wordQuest = true;
  w.eval(scripts[1]);
  for (const src of scripts.slice(2)) w.eval(src);
  eq(dom.window.document.querySelector('.page').hidden, false, 'back: the product-flag path boots without a state link');
  eq(dom.window.document.querySelector('.top-home').getAttribute('href'),
    'games.html#wordQuest=session',
    'back: the anchor is static and JS-free (exit inventory E4) — ' +
    'the same href stands with the product flag on, where the ' +
    'session fragment is inert');
  dom.window.close();
}

/* ---- the catalog lists every reading link ---- */
{
  const catalog = JSON.parse(fs.readFileSync(
    path.join(__dirname, 'preview-catalog.json'), 'utf8'));
  const ids = catalog.preexisting.map((p) => p.id);
  for (const id of ['reading-fresh', 'reading-stage4', 'reading-naked',
    'reading-shift', 'reading-caps', 'reading-rotation', 'reading-rival',
    'reading-placement', 'reading-sounds4', 'reading-sounds5', 'reading-digraph', 'reading-decode',
    'reading-decode-rival', 'reading-decode-stage4', 'reading-decode-naked']) {
    ok(ids.includes(id), `catalog lists ${id}`);
    const link = catalog.preexisting.find((p) => p.id === id).link;
    ok(link.startsWith('https://mathachoo.com/test/word-quest.html#'),
      `${id} link targets the Word Solve page on /test/`);
  }
  const devConfig = fs.readFileSync(
    path.join(__dirname, 'scripts', 'seasonal', 'dev-config.html'), 'utf8');
  for (const p of catalog.preexisting) {
    ok(devConfig.includes(`data-scenario="${p.id}"`), `dev-config lists ${p.id}`);
  }
}

{
  // No device voice speaks on this page at all (Matt,
  // 2026-12-28): the chant's device channel retired with the
  // second clip increment, and the per-key speech — decoding's
  // letter sounds, encoding's letter names, the stage-4
  // blend — runs on the canonical letter clips. The static
  // shape: neither the controller nor the voices module nor
  // the decoding module can initiate device speech.
  const voicesSrc = fs.readFileSync(path.join(__dirname, 'reading-voices.js'), 'utf8');
  const decodeSrc = fs.readFileSync(path.join(__dirname, 'reading-decode.js'), 'utf8');
  const bindingSrc = fs.readFileSync(path.join(__dirname, 'word-quest-celebration.js'), 'utf8');
  const testMap = fs.readFileSync(path.join(__dirname, 'scripts', 'test-map.cjs'), 'utf8');
  ok(!controllerSrc.includes('speechSynthesis') &&
     !controllerSrc.includes('SpeechSynthesisUtterance') &&
     !/\.speak\(/.test(controllerSrc),
    'device voice: the controller initiates no device speech — its device-speak helper is deleted');
  ok(!voicesSrc.includes('SpeechSynthesisUtterance') &&
     !voicesSrc.includes('getVoices'),
    'device voice: the voices module has no device channel');
  ok(decodeSrc.includes('S.speakSound(') && decodeSrc.includes('S.speakBlend(') &&
     !decodeSrc.includes('S.speak('),
    'letter clips: decoding sounds its keys and its blend through the clip doors only');
  ok(!controllerSrc.includes('will rest and come back another day'),
    'device voice: the parked farewell is retired — the party speaks nothing');
  ok(voicesSrc.includes('ReadingLetterClips') &&
     voicesSrc.includes("'letter-' + kind + '-' + key") &&
     voicesSrc.includes('letter-sound-'),
    'letter clips: the voices module carries the letter channel on the letter manifest');
  ok(html.indexOf('reading-letter-clips.js') >= 0 &&
     html.indexOf('reading-letter-clips.js') < html.indexOf('reading-voices.js'),
    'letter clips: the page loads the letter manifest ahead of the voices module');
  ok(/'reading-letter-clips\.js'/.test(testMap) &&
     /'reading-word-clips\.js'/.test(testMap),
    'letter clips: the page-loads registry carries both clip manifests');
  // The tap-to-end fade (Matt, 2026-12-28): the binding
  // carries the math controllers' listener — capture-phase
  // click, any button, the transport's fadeFindOutWhy, the
  // sound toggle exempt only while the song is not sounding.
  ok(bindingSrc.includes("addEventListener('click'") &&
     bindingSrc.includes('fadeFindOutWhy()') &&
     bindingSrc.includes('findOutWhySounding'),
    'click-fade: the binding fades the opening song on a button tap, the shared way');
  ok(!bindingSrc.includes('beginMove'),
    'click-fade: the word binding never runs the move sweep — the fade is the song\'s own');
}
{
  // Heard, on a recording synthesiser whose utterances end
  // at once: a minor-key tap and a wrong live pick speak
  // NOTHING — there is no device speech on the page to hear;
  // the letter names are clips, silent in this harness.
  const spoken = [];
  const dom = new JSDOM(html, { url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  dom.window.speechSynthesis = {
    speak: function (u) {
      spoken.push(u.text);
      if (u.onstart) u.onstart();
      if (u.onend) u.onend();
    },
    cancel: function () {},
    getVoices: function () { return []; },
    addEventListener: function () {},
  };
  for (const src of scripts) dom.window.eval(src);
  const doc = dom.window.document;
  eq(doc.getElementById('trio-zone').hidden, false,
    'heard: the chant completes and the choices appear');
  doc.querySelector('.wq-key-small[data-letter="q"]').click();
  const wrong = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => !['c', 'k'].includes(b.dataset.letter));
  wrong.click();
  deep(spoken, [],
    'heard: no device speech at all for a minor key or a wrong pick');
  dom.window.close();
}
console.log(`word-quest: ${checks} checks passed`);
