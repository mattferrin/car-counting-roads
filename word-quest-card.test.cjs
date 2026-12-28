'use strict';
/* Word Quest's card on the game list (games.html + product-flags.js
 * + word-quest-card.js): the game is part of Solve, so with the
 * `wordQuest` product flag on, its card joins the Solve group.
 * The flag defaults OFF — these boots pin that the flag-off page
 * is exactly the page as it ships today (no card, no link to the
 * prototype), that the /test/ session override (#wordQuest=session)
 * is honoured on /test/ paths only, and that with the flag on the
 * card appears as a Solve card inside the Solve group.
 * Run: NODE_PATH=<jsdom> node word-quest-card.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
const scripts = ['product-flags.js', 'profiles.js', 'games.js',
  'word-quest-card.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url, opts) {
  opts = opts || {};
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  const w = dom.window;
  if (opts.storedConfig) {
    w.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify(opts.storedConfig));
  }
  w.eval(scripts[0]); // product-flags.js
  if (opts.flagOn) w.ProductFlags.wordQuest = true;
  w.eval(scripts[1]); // profiles.js
  w.eval(scripts[2]); // games.js
  if (opts.seedSettings) {
    w.sessionStorage.setItem('word-quest:settings',
      JSON.stringify(opts.seedSettings));
  }
  w.eval(scripts[3]); // word-quest-card.js
  return dom;
}

function cards(doc) {
  return [...doc.querySelectorAll('article.choose-game')]
    .map((c) => c.dataset.card);
}
function wordCard(doc) {
  return doc.querySelector('[data-card="word-quest"]');
}

/* ---- the flag itself ---- */
{
  const flags = fs.readFileSync(path.join(__dirname, 'product-flags.js'), 'utf8');
  ok(flags.includes('wordQuest: false'),
    'product-flags.js: wordQuest exists and defaults OFF');
  ok(!html.includes('data-card="word-quest"'),
    'games.html source carries no Word Quest card markup');
  ok(!html.includes('reading-quest'),
    'games.html source carries no link to the prototype');
}

/* ---- flag OFF: the rendered page is exactly today's page ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html');
  const doc = dom.window.document;
  eq(wordCard(doc), null, 'flag off: no Word Quest card is rendered');
  deep(cards(doc), ['addition-quest', 'cancellation-quest', 'free-play'],
    'flag off: the card set is unchanged');
  eq(doc.querySelectorAll('a[href*="reading-quest"]').length, 0,
    'flag off: no link to the prototype anywhere on the page');
  eq(doc.querySelector('[data-card="addition-quest"]').hidden, false,
    'flag off: the mixed Solve card shows as today');
  eq(doc.querySelector('[data-card="free-play"]').hidden, false,
    'flag off: Explore shows as today');
  eq(doc.querySelectorAll('.card-art-glyph').length, 0,
    'flag off: no circle glyphs are added to any card — the maths ' +
    'cards keep exactly the art they ship today');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), null,
    'flag off: nothing is written to any storage');
  dom.window.close();
}

/* ---- the session override is /test/-only ---- */
{
  const dom = boot('https://mathachoo.com/games.html#wordQuest=session');
  eq(wordCard(dom.window.document), null,
    'production path: #wordQuest=session is ignored — the flag is the only gate');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/games.html');
  eq(wordCard(dom.window.document), null,
    '/test/ without the override marker: still no card');
  dom.window.close();
}

/* ---- session override on /test/: the card joins the Solve group ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html#wordQuest=session');
  const doc = dom.window.document;
  const card = wordCard(doc);
  ok(card, 'session on: the Word Quest card is rendered');
  deep(cards(doc),
    ['addition-quest', 'cancellation-quest', 'word-quest', 'free-play'],
    'session on: the card sits inside the Solve group — after the ' +
    'cancellation Solve card, before Explore');
  eq(card.hidden, false, 'session on: the card is visible');
  eq(card.querySelector('h2').childNodes[0].textContent.trim(), 'Solve',
    'session on: it is a Solve card (Solve is the mode, words a subject)');
  var expTag = card.querySelector('h2 .wq-exp-tag');
  ok(expTag && expTag.textContent === 'Experimental',
    'session on: the card carries the EXPERIMENTAL tag on its title');
  ok(card.querySelector('p').textContent.includes('find the letter'),
    'session on: its line names the word subject');
  const links = [...card.querySelectorAll('.choose-world')];
  eq(links.length, 2, 'session on: both world entries, like the Solve cards');
  ok(links.every((a) => a.getAttribute('href')
      .includes('word-quest.html')),
    'session on: its entries lead to the game');
  const visible = links.filter((a) => !a.hidden);
  eq(visible.length, 1, 'session on: only the Grown-ups world is offered');
  ok(visible[0].classList.contains('cars'),
    'session on: the default world (cars) is the offered one');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
    'session on: direct entry is recorded for the session, as Play records it');
  /* One circle-glyph treatment for every Solve card: the word
   * card's letters come with numbers in the maths circles. */
  const glyphsOf = (sel) => [...doc.querySelectorAll(sel)]
    .map((t) => t.textContent);
  deep(glyphsOf('[data-card="addition-quest"] .card-art-glyph'),
    ['2', '3'],
    'session on: the addition Solve card shows numbers in its circles');
  deep(glyphsOf('[data-card="cancellation-quest"] .card-art-glyph'),
    ['5', '2'],
    'session on: the cancellation Solve card shows numbers in its circles');
  deep(glyphsOf('[data-card="word-quest"] svg.card-art text'),
    ['a', 'c'],
    'session on: the word card shows its letters in its circles');
  /* The letters sit on their rendered INK centres, not their
   * text-box centres (getBBox overstates the lowercase box and
   * left them ~10 units low). These coordinates are measured
   * values — canvas-rasterised ink bounding boxes, ink centre
   * on circle centre; re-measure the ink if they ever move. */
  deep([...doc.querySelectorAll('[data-card="word-quest"] svg.card-art text')]
    .map((t) => [t.getAttribute('x'), t.getAttribute('y')]),
    [['97.8', '144'], ['259.5', '144']],
    'session on: the letters are placed on their ink centres');
  dom.window.close();
}

/* ---- the product flag, no override: Words defaults OFF ---- */
{
  const dom = boot('https://mathachoo.com/games.html', { flagOn: true });
  const doc = dom.window.document;
  eq(wordCard(doc), null,
    'flag on, no settings record: Words defaults OFF — no card until ' +
    'a parent turns Words on in Parental Settings');
  deep(cards(doc), ['addition-quest', 'cancellation-quest', 'free-play'],
    'flag on, no record: Solve presents as numbers only');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), null,
    'flag on: no entry marker is written — entry stays Play\u2019s own business');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/games.html',
    { flagOn: true, seedSettings: { categories: { words: true } } });
  const doc = dom.window.document;
  ok(wordCard(doc), 'flag on, Words turned on: the card renders');
  deep(cards(doc),
    ['addition-quest', 'cancellation-quest', 'word-quest', 'free-play'],
    'flag on, Words on: same place in the Solve group');
  dom.window.close();
}


/* ---- a Solve card follows the Solve visibility rule ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html#wordQuest=session',
    { storedConfig: { version: 2, modes: { guided: false, free: true } } });
  eq(wordCard(dom.window.document), null,
    'guided challenges off: no Solve card for words either');
  dom.window.close();
}

/* ---- category switches reflect here: absent, never greyed ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html#wordQuest=session',
    { seedSettings: { categories: { words: false } } });
  const doc = dom.window.document;
  eq(wordCard(doc), null, 'words off: no Word Quest card is rendered');
  deep(cards(doc), ['addition-quest', 'cancellation-quest', 'free-play'],
    'words off: the maths cards and Explore remain');
  eq(doc.querySelectorAll('.card-art-glyph').length, 4,
    'words off: the maths circle glyphs still render (Numbers is on)');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/games.html#wordQuest=session',
    { seedSettings: { categories: { numbers: false, words: true } } });
  const doc = dom.window.document;
  ok(wordCard(doc), 'numbers off: the Word Quest card still renders');
  ok(doc.querySelector('.choose-games').classList.contains('wq-numbers-off'),
    'numbers off: the game list carries the numbers-off class ' +
    '(the stylesheet hides the maths Solve cards)');
  eq(doc.querySelectorAll('.card-art-glyph').length, 0,
    'numbers off: no glyphs are injected into the hidden maths cards');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/games.html#wordQuest=session',
    { seedSettings: { categories: { numbers: false, words: false } } });
  const doc = dom.window.document;
  eq(wordCard(doc), null, 'both off: no Word Quest card');
  ok(doc.querySelector('.choose-games').classList.contains('wq-numbers-off'),
    'both off: the maths cards are hidden too — only Explore remains');
  dom.window.close();
}

console.log(`word-quest-card: ${checks} checks passed`);
