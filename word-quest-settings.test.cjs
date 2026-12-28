'use strict';
/* Word Quest in Parental Settings (index.html + product-flags.js +
 * word-quest-settings.js): while the `wordQuest` flag is on, the
 * Operations area ("What they'll practise") gains categories —
 * Numbers (the existing Addition/Subtraction choices, untouched)
 * and Words, holding the game's block, "Sounds → Letters
 * (encoding)". The block's controls write the session settings
 * record (session storage only) that the reading page reads.
 * Flag off, Parental Settings is exactly the panel as it ships
 * today — pinned here. The /test/ session override
 * (#wordQuest=session) is the flag's initializer and opens the
 * panel; it is ignored on every non-/test/ path.
 * Run: NODE_PATH=<jsdom> node word-quest-settings.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
/* Objects returned by the page live in the jsdom realm; the JSON
 * round-trip brings them into this realm for deep comparison. */
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const indexHtml = read('index.html');
const FILES = ['product-flags.js', 'theme-switch.js', 'profiles.js',
  'quest-range.js', 'parent-settings.js', 'word-quest-settings.js'];

function boot(url, opts) {
  opts = opts || {};
  const dom = new JSDOM(indexHtml, {
    url, runScripts: 'dangerously',
    beforeParse(window) {
      if (opts.seedConfig) {
        // Both environments: a stored setup means no first-visit
        // auto-open, in whichever environment the boot lands.
        window.localStorage.setItem('quest-config:/test/:default',
          JSON.stringify(opts.seedConfig));
        window.localStorage.setItem('quest-config:/:default',
          JSON.stringify(opts.seedConfig));
      }
    }
  });
  const w = dom.window;
  for (const f of FILES) {
    w.eval(read(f));
    if (f === 'product-flags.js' && opts.flagOn) {
      w.ProductFlags.wordQuest = true;
    }
  }
  return dom;
}
const CONFIG = { version: 2, operations: { addition: true, cancellation: true },
  modes: { guided: true, free: true } };
function block(doc) {
  return doc.querySelector('[data-word-quest-settings]');
}

/* ---- the store: validation, defaults, round-trip ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const S = dom.window.WordQuestSettings;
  eq(S.WORD_IDS.join(','), require('./reading-quest/reading-words.js').WORDS
    .map((w) => w.id).join(','),
    'the bank ids are the game\u2019s word ids, in order');
  deep(S.read(), { chant: true, startStage: 1,
    words: ['cat', 'dog', 'sun', 'pig', 'bus', 'hen'] },
    'no record: the clean defaults');
  eq(S.validSettings(null), null, 'validator: non-object rejected');
  eq(S.validSettings({ chant: 'yes', startStage: 1, words: S.WORD_IDS }),
    null, 'validator: non-boolean chant rejected');
  eq(S.validSettings({ chant: true, startStage: 4, words: S.WORD_IDS }),
    null, 'validator: a stage beyond the middle sound rejected');
  eq(S.validSettings({ chant: true, startStage: 1, words: ['cat', 'dog'] }),
    null, 'validator: a bank under three words rejected');
  eq(S.validSettings({ chant: true, startStage: 1,
    words: ['cat', 'dog', 'eel'] }), null, 'validator: unknown word rejected');
  eq(S.validSettings({ chant: true, startStage: 1,
    words: ['cat', 'dog', 'dog'] }), null, 'validator: duplicate word rejected');
  deep(S.validSettings({ chant: false, startStage: 2,
    words: ['hen', 'cat', 'pig'] }),
    { chant: false, startStage: 2, words: ['cat', 'pig', 'hen'] },
    'validator: a sound record passes, bank in canonical order');
  eq(S.write({ chant: false, startStage: 3, words: ['sun', 'bus', 'cat'] }),
    true, 'write: a sound record is stored');
  deep(S.read(), { chant: false, startStage: 3, words: ['cat', 'sun', 'bus'] },
    'read: the stored record comes back validated');
  eq(S.write({ chant: true, startStage: 9, words: S.WORD_IDS }), false,
    'write: an unsound record is refused, nothing stored');
  deep(S.read(), { chant: false, startStage: 3, words: ['cat', 'sun', 'bus'] },
    'read: the refused write left the record untouched');
  dom.window.close();
}

/* ---- flag OFF: Parental Settings is exactly today's panel ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  eq(block(doc), null, 'flag off: no Words block is added');
  eq(doc.querySelectorAll('.parent-wq-category').length, 0,
    'flag off: no category headings are added');
  const choices = doc.querySelectorAll('.parent-operations [data-operation]');
  eq(choices.length, 2, 'flag off: the two operation choices, as today');
  eq(doc.querySelector('.parent-settings').open, false,
    'flag off: the panel is not opened by this script');
  eq(dom.window.sessionStorage.getItem('word-quest:settings'), null,
    'flag off: nothing is written to any storage');
  dom.window.close();
}

/* ---- the session override is /test/-only ---- */
{
  const dom = boot('https://mathachoo.com/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  eq(block(dom.window.document), null,
    'production path: #wordQuest=session is ignored');
  dom.window.close();
}

/* ---- session override on /test/: the Words category in place ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const blk = block(doc);
  ok(blk, 'session on: the Words block is rendered');
  const fieldset = doc.querySelector('.parent-operations');
  ok(fieldset.contains(blk), 'session on: the block lives in Operations');
  const cats = [...fieldset.querySelectorAll('.parent-wq-category')]
    .map((n) => n.textContent);
  deep(cats, ['Numbers', 'Words'],
    'session on: Operations gains Numbers and Words categories');
  const grid = fieldset.querySelector('.parent-choice-grid');
  eq(grid.previousElementSibling.textContent, 'Numbers',
    'session on: Numbers heads the existing choices');
  ok(blk.querySelector('.parent-wq-title').textContent
      .includes('Sounds → Letters'),
    'session on: the block is Sounds → Letters');
  ok(blk.querySelector('.parent-wq-sub').textContent === '(encoding)',
    'session on: the parenthetical is exactly (encoding), quieter');
  ok(!blk.textContent.includes('decoding'),
    'session on: the block never claims the game is decoding, ' +
    'and no coming-later placeholder is shown');
  eq(doc.querySelector('.parent-settings').open, true,
    'session on: the state link opens the panel it shows');
  eq(blk.querySelector('[data-wq-chant]').checked, true,
    'session on: the chant starts on (the clean default)');
  eq(blk.querySelector('[data-wq-stage]:checked')
    .getAttribute('data-wq-stage'), '1',
    'session on: new words start at the first sound (the clean default)');
  eq(blk.querySelectorAll('[data-wq-word]:checked').length, 6,
    'session on: the whole bank starts in the game');
  dom.window.close();
}

/* ---- the controls work, in the session ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const blk = block(doc);
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  blk.querySelector('[data-wq-chant]').click();
  eq(stored().chant, false, 'controls: chant off is written to the session');
  blk.querySelector('[data-wq-stage="3"]').click();
  eq(stored().startStage, 3, 'controls: the starting stage is written');
  for (const id of ['hen', 'bus', 'sun']) {
    blk.querySelector(`[data-wq-word="${id}"]`).click();
  }
  deep(stored().words, ['cat', 'dog', 'pig'],
    'controls: the bank narrows to three words');
  const pig = blk.querySelector('[data-wq-word="pig"]');
  pig.click();
  eq(pig.checked, true, 'controls: the third-from-last word cannot leave');
  deep(stored().words, ['cat', 'dog', 'pig'],
    'controls: the refused uncheck wrote nothing');
  eq(blk.querySelector('[data-wq-bank-note]').hidden, false,
    'controls: the floor explains itself');
  dom.window.close();
}

/* ---- the product flag itself turns the block on (no override) ---- */
{
  const dom = boot('https://mathachoo.com/index.html',
    { seedConfig: CONFIG, flagOn: true });
  const doc = dom.window.document;
  ok(block(doc), 'flag on: the block renders on the production path too');
  eq(doc.querySelector('.parent-settings').open, false,
    'flag on: the panel is not force-opened — only the link opens it');
  dom.window.close();
}

console.log(`word-quest-settings: ${checks} checks passed`);
