'use strict';
/* Count Solve (count-quest.html): a first-class Solve page —
 * numbers as the subject of the shared machinery. The page
 * boots straight onto the exercise: encoding shows a
 * quantity of cars and asks for its numeral on the digit pad
 * (live keys blown up in place, Word Solve's keyboard grammar);
 * decoding shows the numeral and asks which car group IS that
 * many. The chant is whole → counted → whole, spoken only.
 * Pattern is the shared session's strand, hosted exactly as
 * Word Solve hosts it (count-quest-pattern.test.cjs pins the
 * weave state-by-state against Numbers); the shared victory
 * chip is the page's counter.
 * The entry model is Word Solve's: no flag — the page boots on
 * any arrival; a well-formed /test/ state link seeds its
 * session, anything else plays the ordinary session. Run with
 * NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];

function boot(url, rngValue) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function chipLabel(doc) {
  const chip = doc.querySelector('.victory-chip');
  return chip ? chip.getAttribute('aria-label') : null;
}
function liveDigits(doc) {
  return [...doc.querySelectorAll('.cq-key-live')].map((b) => b.dataset.digit);
}
function key(doc, d) {
  return doc.querySelector(`#digit-pad [data-digit="${d}"]`);
}

{
  ok(!fs.existsSync(path.join(__dirname, 'product-flags.js')),
    'there is no product-flags.js: Count Solve has no flag, like Word Solve');
  ok(!controllerSrc.includes('ProductFlags'),
    'the page consults no product flag — it boots on any arrival');
  ok(!html.includes('test-only'),
    'the page carries no test-only notice: every arrival plays');
  ok(html.includes('quest-shared.css') && html.includes('mathachoo-harmony.css'),
    'the page wears the shared quest sheets and the harmony token system');
  ok(html.includes('little-treasures.css'),
    'the page links the icon sheet: its banner Next carries the shared ' +
    'sparkles lt-icon, whose size rule (.lt-icon, 1.15em) lives only in ' +
    'little-treasures.css — unlinked, the icon rendered at its intrinsic ' +
    'size and the Next button stood ~3x too tall (Matt, 2026-12-29)');
  ok(html.includes('quest-celebration.js') && html.includes('word-quest-celebration.js'),
    'celebrations run on the shared QuestCelebration system via the page binding');
  ok(!controllerSrc.includes('speechSynthesis'),
    'no device voice anywhere on the page: canonical clips or silence');
  ok(!controllerSrc.includes('top-home'),
    'the controller never touches the Back chip: it stays a plain JS-free anchor');
  ok(scripts.join('\n').includes('pagehide'),
    'exit stop-duties sit at the pagehide choke point (the shared solve-party.js)');
}
{
  // Production path: the fragment seeds nothing there, and the
  // page plays its ordinary session (encoding, from defaults).
  const dom = boot('https://mathachoo.com/count-quest.html#v=1&kind=counting&scenario=fresh');
  eq(dom.window.document.getElementById('encounter').hidden, false,
    'production: the ordinary session opens on the exercise');
  dom.window.close();
}
{
  // Malformed link on /test/: not a state link at all — the
  // arrival is an ordinary one and plays the ordinary session.
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=bogus');
  eq(dom.window.document.getElementById('encounter').hidden, false,
    'an unknown scenario is no state link: the ordinary session opens');
  dom.window.close();
  const dup = boot('https://mathachoo.com/test/count-quest.html#v=1&v=1&kind=counting&scenario=fresh');
  eq(dup.window.document.getElementById('encounter').hidden, false,
    'a duplicated key is not a state link: the ordinary session opens');
  dup.window.close();
}

/* ---- encoding, fresh: straight onto ONE car ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('start-btn'), null, 'entry: no start button — no start gate');
  eq(doc.getElementById('pattern-step'), null,
    'entry: no pattern-step section exists on this page — the step is the shared session\u2019s');
  eq(doc.getElementById('encounter').hidden, false,
    'entry: every session opens on the exercise, as in Solve');
  eq(chipLabel(doc), '0 victories this session',
    'entry: the shared victory chip renders at zero');
  ok(!!doc.getElementById('quest-pattern-strip'),
    'entry: the page carries the shared pattern strip element');
  eq(dom.window.CountingQuest.chantText(), 'One — one — one.',
    'the chant is whole → counted → whole (as data; spoken only, never displayed)');
  const cars = doc.querySelectorAll('#quantity-zone .cq-car');
  eq(cars.length, 1, 'one car for one');
  eq(cars[0].dataset.count, '1', 'the car carries its counting rank');
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    ['?'], 'the equation asks for the missing digit');
  deep(liveDigits(doc).sort(), ['1', '2', '3'],
    'live keys: the target, its rival (2), and one near digit');
  eq(doc.querySelectorAll('#digit-pad [data-digit]').length, 10,
    'all ten digits are on the one pad surface');
  eq(doc.querySelectorAll('.cq-key-small').length, 7,
    'the other seven digits stay small');
  // A small key is exploration only: it locks, never completes.
  const small = doc.querySelector('.cq-key-small');
  const smallDigit = small.dataset.digit;
  small.click();
  eq(key(doc, smallDigit).disabled, true, 'a wrong small tap locks that digit');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'a wrong tap never completes the round');
  // The rival tap locks like a wrong tap; the round continues.
  key(doc, '2').click();
  eq(key(doc, '2').disabled, true, 'the rival tap locks the rival digit');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'the rival tap does not complete the round');
  // The right tap completes IN PLACE and counts the exercise.
  key(doc, '1').click();
  eq(doc.getElementById('encounter').hidden, false,
    'completion stays on the encounter screen');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'the celebration banner shows in context');
  ok(doc.getElementById('celebrate-banner').classList.contains('show'),
    'the banner presents through the shared celebration mechanics');
  eq(chipLabel(doc), '1 victories this session',
    'the shared counter counts the completed exercise');
  ok(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
    'the encounter is recorded');
  eq(doc.getElementById('cheer').textContent, '',
    'no visible celebratory words — the party is spoken only');
  // Next presents the shared pattern step the win planned —
  // the encounter steps aside and the page is in the shared
  // pattern-entry state, exactly as after a Solve win.
  doc.getElementById('new-mystery').click();
  ok(doc.body.classList.contains('pattern-entry'),
    'Next opens the shared pattern step');
  eq(doc.getElementById('encounter').hidden, true,
    'the encounter steps aside for the pattern step');
  ok(doc.querySelectorAll('.pattern-play-choice').length >= 2,
    'the shared palette offers the pattern continuations');
  dom.window.close();
}

/* ---- decoding, fresh: the numeral asks, the cars answer ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('encounter').hidden, false, 'decode: the exercise is up');
  eq(doc.getElementById('digit-zone').hidden, true, 'decode: no digit pad');
  eq(doc.getElementById('quantity-zone').hidden, true,
    'decode: no given quantity — the quantity is the answer');
  eq(doc.getElementById('decode-zone').hidden, false, 'decode: the choices show');
  const eqEl = doc.getElementById('count-equation');
  eq(eqEl.textContent, '1', 'decode: the numeral stands in the bar');
  ok(eqEl.classList.contains('cq-eq-centred'),
    'decode: the numeral sits centred, one group');
  eq(dom.window.CountingQuest.chantText(), '',
    'decode: no chant exists before the answer');
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode: three car groups');
  deep(chips.map((c) => c.dataset.value).sort(), ['1', '2', '3'],
    'decode: target 1, rival 2, one other (3)');
  for (const chip of chips) {
    eq(chip.querySelectorAll('.cq-car').length, Number(chip.dataset.value),
      `the ${chip.dataset.value} group carries exactly that many cars`);
  }
  const rival = chips.find((c) => c.dataset.role === 'rival');
  const other = chips.find((c) => c.dataset.role === 'other');
  const target = chips.find((c) => c.dataset.role === 'target');
  rival.click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: the rival tap is answered, never a completion');
  eq(rival.disabled, false, 'decode: the rival choice stays live');
  eq(chipLabel(doc), '0 victories this session',
    'decode: nothing counted yet');
  other.click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: a plain-wrong tap is simply not accepted');
  eq(other.disabled, false, 'decode: the wrong choice is not locked or dimmed');
  target.click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode: the target group completes the exercise');
  eq(chipLabel(doc), '1 victories this session',
    'decode: the exercise counts');
  eq(dom.window.CountingQuest.chantText(), 'One — one — one.',
    'decode: the reward is the number\u2019s own chant, in full');
  dom.window.close();
}

/* ---- encoding by tens: 34, counted by tens then ones ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=tens', 0);
  const doc = dom.window.document;
  eq(dom.window.CountingQuest.chantText(),
    'Thirty-four — ten, twenty, thirty, thirty-one, thirty-two, ' +
    'thirty-three, thirty-four — thirty-four.',
    'tens: the chant counts by tens to the last full ten, then by ones');
  eq(doc.querySelectorAll('#quantity-zone .cq-car').length, 34,
    'tens: thirty-four individual cars, never a badge');
  eq(doc.querySelectorAll('#quantity-zone .cq-tenframe').length, 3,
    'tens: three frames of ten');
  eq(doc.querySelectorAll('#quantity-zone .cq-car use[href="#car-gold"]').length, 30,
    'tens: the tens are gold — hue is place value');
  eq(doc.querySelectorAll('#quantity-zone .cq-car use[href="#car-blue"]').length, 4,
    'tens: the ones are blue');
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    ['?', '?'], 'tens: two missing digits, place by place');
  /* A two-digit answer takes STAGED entry (Matt, 2026-12-29):
   * the digits compose, backspace edits, the check submits —
   * nothing is judged per digit. Every digit stands full-size
   * (any may be composed), and the check waits for a number. */
  const act = (a) => doc.querySelector(`#digit-pad [data-action="${a}"]`);
  deep([...doc.querySelectorAll('#digit-pad [data-digit]')]
    .map((b) => b.dataset.digit).join(''), '7894561230',
    'tens: the staged pad is the same calculator-order grid');
  ok(act('back') && act('ok'),
    'tens: staged entry carries backspace and the check');
  eq(act('ok').disabled, true,
    'tens: the check is disabled while nothing is composed');
  key(doc, '3').click();
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    ['3', '?'], 'tens: the composed digit fills its place and stays');
  eq(act('ok').disabled, false,
    'tens: the check lights once a number stands composed');
  key(doc, '5').click();
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    ['3', '5'], 'tens: the composition stands whole, unjudged');
  act('ok').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'tens: 35 is not 34 — the wrong submission does not complete');
  eq(key(doc, '5').disabled, false,
    'tens: a wrong submission locks nothing — the digit stays live');
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    ['3', '5'], 'tens: the wrong composition stands, ready to edit');
  act('back').click();
  deep([...doc.querySelectorAll('#count-equation > span')].map((s) => s.textContent),
    ['3', '?'], 'tens: backspace takes the last digit back');
  key(doc, '4').click();
  act('ok').click();
  eq(doc.getElementById('count-equation').textContent, '34',
    'tens: the numeral stands revealed whole');
  eq(chipLabel(doc), '1 victories this session',
    'tens: the exercise counts');
  dom.window.close();
}

/* ---- decoding by tens: find 34 cars ---- */
{
  const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode-tens', 0);
  const doc = dom.window.document;
  eq(doc.getElementById('count-equation').textContent, '34',
    'decode-tens: the numeral is 34');
  const chips = [...doc.querySelectorAll('.cq-chip')];
  eq(chips.length, 3, 'decode-tens: three groups');
  const target = chips.find((c) => c.dataset.role === 'target');
  eq(target.dataset.value, '34', 'decode-tens: the target group is 34');
  eq(target.querySelectorAll('.cq-car').length, 34,
    'decode-tens: the target group carries 34 cars');
  target.click();
  eq(chipLabel(doc), '1 victories this session',
    'decode-tens: the exercise counts');
  eq(dom.window.CountingQuest.chantText(),
    'Thirty-four — ten, twenty, thirty, thirty-one, thirty-two, ' +
    'thirty-three, thirty-four — thirty-four.',
    'decode-tens: the reward chant counts by tens then ones');
  dom.window.close();
}

/* ---- the game-list card (games.html) ---- */
{
  const gamesHtml = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
  const cardScripts = ['profiles.js', 'games.js', 'word-quest-settings.js',
    'count-quest-card.js']
    .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
  const SETTINGS = { minSounds: 3, maxSounds: 3,
    decoding: { minSounds: 3, maxSounds: 4 },
    categories: { numbers: true, words: false },
    operations: { decoding: true, encoding: true },
    sync: { numbers: false, words: false, counting: false },
    numbersRanges: null,
    counting: { encoding: { lower: 0, upper: 10 },
      decoding: { lower: 0, upper: 10 } },
    countOperations: { encoding: true, decoding: true } };
  function bootGames(url, opts) {
    opts = opts || {};
    const dom = new JSDOM(gamesHtml, { url, runScripts: 'dangerously' });
    const w = dom.window;
    if (opts.seedSettings) {
      const cfg = { version: 2,
        operations: { addition: true, cancellation: true },
        modes: { guided: true, free: true },
        wordQuest: JSON.parse(JSON.stringify(opts.seedSettings)) };
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(cfg));
      w.localStorage.setItem('quest-config:/:default', JSON.stringify(cfg));
    }
    for (const src of cardScripts) w.eval(src);
    return dom;
  }
  ok(!gamesHtml.includes('data-card="count-quest"'),
    'games.html source carries no Count Solve card markup');

  // Untouched defaults: both counting operations off, no card —
  // the list is exactly as it ships.
  let dom = bootGames('https://mathachoo.com/games.html');
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: defaults (operations off), no card');
  dom.window.close();

  // The fragment alone changes nothing about the card; its one
  // effect is the direct-entry marker.
  dom = bootGames('https://mathachoo.com/test/games.html#countQuest=session');
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: the placement fragment alone shows no card');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
    'card: the fragment arrival records the direct-entry marker');
  dom.window.close();

  dom = bootGames('https://mathachoo.com/test/games.html',
    { seedSettings: SETTINGS });
  const card = dom.window.document.querySelector('[data-card="count-quest"]');
  ok(card, 'card: a counting operation on, the card stands');
  ok(card.querySelector('.wq-exp-tag'),
    'card: the card carries the EXPERIMENTAL tag');
  eq(card.querySelector('a.choose-world').getAttribute('href'),
    'count-quest.html?theme=cars#v=1&kind=counting&scenario=fresh',
    'card: Play opens encoding\u2019s fresh state link, carrying the ' +
    'page\u2019s world (cars here) as the entry choice');
  const order = [...dom.window.document.querySelectorAll('article.choose-game')]
    .map((c) => c.dataset.card);
  ok(order.indexOf('count-quest') > order.indexOf('cancellation-quest') &&
     order.indexOf('count-quest') < order.indexOf('free-play'),
    'card: inside the Solve group, before Explore');
  dom.window.close();

  const decOnly = JSON.parse(JSON.stringify(SETTINGS));
  decOnly.countOperations = { encoding: false, decoding: true };
  dom = bootGames('https://mathachoo.com/test/games.html',
    { seedSettings: decOnly });
  eq(dom.window.document.querySelector('[data-card="count-quest"] a.choose-world')
    .getAttribute('href'), 'count-quest.html?theme=cars#v=1&kind=counting&scenario=decode',
    'card: encoding off, the card opens decoding');
  dom.window.close();

  const numbersOff = JSON.parse(JSON.stringify(SETTINGS));
  numbersOff.categories = { numbers: false, words: false };
  dom = bootGames('https://mathachoo.com/test/games.html',
    { seedSettings: numbersOff });
  eq(dom.window.document.querySelector('[data-card="count-quest"]'), null,
    'card: Numbers off, the card is absent — never greyed');
  dom.window.close();
}

console.log(`count-quest: ${checks} checks passed`);
