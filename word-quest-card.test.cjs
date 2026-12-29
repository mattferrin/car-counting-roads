'use strict';
/* Word Solve's card on the game list (games.html + profiles.js +
 * word-quest-settings.js + word-quest-card.js): the game is part
 * of Solve, so when a parent has turned Words on in Parental
 * Settings (the persisted wordQuest section of the parent
 * config), its card joins the Solve group. Words defaults OFF —
 * these boots pin that the default page is exactly the page as
 * it ships without Words (no card, no glyph treatment, no
 * class), that the persisted category switches reflect here
 * (absent, never greyed), and that the legacy #wordQuest=
 * session fragment — the word page's Back chip target — only
 * records direct entry and switches nothing on.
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
const scripts = ['profiles.js', 'word-quest-settings.js', 'games.js',
  'word-quest-card.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url, opts) {
  opts = opts || {};
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  const w = dom.window;
  let stored = opts.storedConfig
    ? JSON.parse(JSON.stringify(opts.storedConfig)) : null;
  if (opts.seedSettings) {
    if (!stored) stored = { version: 2 };
    stored.wordQuest = JSON.parse(JSON.stringify(opts.seedSettings));
  }
  if (stored) {
    const env = url.includes('/test/') ? '/test/' : '/';
    w.localStorage.setItem(`quest-config:${env}:default`,
      JSON.stringify(stored));
  }
  for (const src of scripts) w.eval(src);
  return dom;
}

function cards(doc) {
  return [...doc.querySelectorAll('article.choose-game')]
    .map((c) => c.dataset.card);
}
function wordCard(doc) {
  return doc.querySelector('[data-card="word-quest"]');
}

/* A complete settings record with the given category switches —
 * the only shape the store ever writes (it validates whole
 * records), so it is the only shape worth seeding. */
const RECORD = (cats) => ({
  minSounds: 3, maxSounds: 3,
  decoding: { minSounds: 3, maxSounds: 4 },
  categories: cats,
  operations: { decoding: true, encoding: true },
  sync: { numbers: false, words: false },
  numbersRanges: null
});

/* ---- the integration: there is no flag left to consult ---- */
{
  eq(fs.existsSync(path.join(__dirname, 'product-flags.js')), false,
    'product-flags.js is gone — no flag gates the card');
  ok(!html.includes('data-card="word-quest"'),
    'games.html source carries no Word Solve card markup');
  ok(!html.includes('reading-quest'),
    'games.html source carries no link to the prototype');
}

/* ---- defaults (Words off): the rendered page is today's page ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html');
  const doc = dom.window.document;
  eq(wordCard(doc), null, 'defaults: no Word Solve card is rendered');
  deep(cards(doc), ['addition-quest', 'cancellation-quest', 'free-play'],
    'defaults: the card set is unchanged');
  eq(doc.querySelectorAll('a[href*="reading-quest"]').length, 0,
    'defaults: no link to the prototype anywhere on the page');
  eq(doc.querySelector('[data-card="addition-quest"]').hidden, false,
    'defaults: the mixed Solve card shows as today');
  eq(doc.querySelector('[data-card="free-play"]').hidden, false,
    'defaults: Explore shows as today');
  eq(doc.querySelectorAll('.card-art-glyph').length, 0,
    'defaults: no circle glyphs are added to any card — the unified ' +
    'Solve-card glyph treatment is part of the Words-on presentation, ' +
    'so the maths cards keep exactly the art they ship today');
  ok(!doc.querySelector('.choose-games').classList.contains('wq-numbers-off'),
    'defaults: no numbers-off class is added');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), null,
    'defaults: nothing is written to any storage');
  dom.window.close();
}

/* ---- the legacy fragment switches nothing on, on any path ---- */
{
  const dom = boot('https://mathachoo.com/games.html#wordQuest=session');
  const doc = dom.window.document;
  eq(wordCard(doc), null,
    'production path + fragment: still no card — Words is a persisted ' +
    'parent setting, not something a link turns on');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/'), '1',
    'production path + fragment: the arrival is recorded as direct ' +
    'entry (state links are direct entry), and that is all it does');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/games.html');
  eq(wordCard(dom.window.document), null,
    '/test/ without the fragment: no card');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), null,
    '/test/ without the fragment: no entry marker either');
  dom.window.close();
}

/* ---- Words on (persisted): the card joins the Solve group ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html',
    { seedSettings: RECORD({ numbers: true, words: true }) });
  const doc = dom.window.document;
  const card = wordCard(doc);
  ok(card, 'words on: the Word Solve card is rendered');
  deep(cards(doc),
    ['addition-quest', 'cancellation-quest', 'word-quest', 'free-play'],
    'words on: the card sits inside the Solve group — after the ' +
    'cancellation Solve card, before Explore');
  eq(card.hidden, false, 'words on: the card is visible');
  eq(card.querySelector('h2').childNodes[0].textContent.trim(), 'Solve',
    'words on: it is a Solve card (Solve is the mode, words a subject)');
  var expTag = card.querySelector('h2 .wq-exp-tag');
  ok(expTag && expTag.textContent === 'Experimental',
    'words on: the card carries the EXPERIMENTAL tag on its title');
  ok(card.querySelector('p').textContent.includes('find the letter'),
    'words on: its line names the word subject');
  const links = [...card.querySelectorAll('.choose-world')];
  eq(links.length, 2, 'words on: both world entries, like the Solve cards');
  ok(links.every((a) => a.getAttribute('href')
      .includes('word-quest.html')),
    'words on: its entries lead to the game');
  const visible = links.filter((a) => !a.hidden);
  eq(visible.length, 1, 'words on: only the Grown-ups world is offered');
  ok(visible[0].classList.contains('cars'),
    'words on: the default world (cars) is the offered one');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), null,
    'words on: no entry marker is written — entry stays Play\u2019s own business');
  /* One circle-glyph treatment for every Solve card: the word
   * card's letters come with numbers in the maths circles. */
  const glyphsOf = (sel) => [...doc.querySelectorAll(sel)]
    .map((t) => t.textContent);
  deep(glyphsOf('[data-card="addition-quest"] .card-art-glyph'),
    ['2', '3'],
    'words on: the addition Solve card shows numbers in its circles');
  deep(glyphsOf('[data-card="cancellation-quest"] .card-art-glyph'),
    ['5', '2'],
    'words on: the cancellation Solve card shows numbers in its circles');
  deep(glyphsOf('[data-card="word-quest"] svg.card-art text'),
    ['a', 'c'],
    'words on: the word card shows its letters in its circles');
  /* The letters sit on their rendered INK centres, not their
   * text-box centres (getBBox overstates the lowercase box and
   * left them ~10 units low). These coordinates are measured
   * values — canvas-rasterised ink bounding boxes, ink centre
   * on circle centre; re-measure the ink if they ever move. */
  deep([...doc.querySelectorAll('[data-card="word-quest"] svg.card-art text')]
    .map((t) => [t.getAttribute('x'), t.getAttribute('y')]),
    [['97.8', '144'], ['259.5', '144']],
    'words on: the letters are placed on their ink centres');
  dom.window.close();
}

/* ---- a state-link arrival with Words on: marker, nothing more ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html#wordQuest=session',
    { seedSettings: RECORD({ numbers: true, words: true }) });
  ok(wordCard(dom.window.document),
    'state link: the card renders from the persisted setting');
  eq(dom.window.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
    'state link: direct entry is recorded for the session, as Play records it');
  dom.window.close();
}

/* ---- a Solve card follows the Solve visibility rule ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html',
    { storedConfig: { version: 2, modes: { guided: false, free: true } },
      seedSettings: { categories: { numbers: true, words: true } } });
  eq(wordCard(dom.window.document), null,
    'guided challenges off: no Solve card for words either');
  dom.window.close();
}

/* ---- category switches reflect here: absent, never greyed ---- */
{
  const dom = boot('https://mathachoo.com/test/games.html',
    { seedSettings: RECORD({ numbers: true, words: false }) });
  const doc = dom.window.document;
  eq(wordCard(doc), null, 'words off: no Word Solve card is rendered');
  deep(cards(doc), ['addition-quest', 'cancellation-quest', 'free-play'],
    'words off: the maths cards and Explore remain');
  eq(doc.querySelectorAll('.card-art-glyph').length, 0,
    'words off: no glyphs — the page is exactly the default page above');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/games.html',
    { seedSettings: RECORD({ numbers: false, words: true }) });
  const doc = dom.window.document;
  ok(wordCard(doc), 'numbers off: the Word Solve card still renders');
  ok(doc.querySelector('.choose-games').classList.contains('wq-numbers-off'),
    'numbers off: the game list carries the numbers-off class ' +
    '(the stylesheet hides the maths Solve cards)');
  eq(doc.querySelectorAll('.card-art-glyph').length, 0,
    'numbers off: no glyphs are injected into the hidden maths cards');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/games.html',
    { seedSettings: RECORD({ numbers: false, words: false }) });
  const doc = dom.window.document;
  eq(wordCard(doc), null, 'both off: no Word Solve card');
  ok(doc.querySelector('.choose-games').classList.contains('wq-numbers-off'),
    'both off: the maths cards are hidden too — only Explore remains');
  dom.window.close();
}

console.log(`word-quest-card: ${checks} checks passed`);
