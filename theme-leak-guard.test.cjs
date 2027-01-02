'use strict';
/* Theme-leak guard (Aliya's report, 2026-12-29): she chose
 * Mermaids and still got cars — the top links, the Back button
 * and the Count Solve encoding/decoding exercise all stayed
 * Cars. The rule this suite pins: the family's chosen world
 * (the parent configuration, quest-config:<env>:default) is
 * the one source of truth for theme on every page a child can
 * reach; the picker's ?theme= entry choice is the only
 * override; and under a Mermaids profile no kid-visible car
 * artwork or car wording renders (and vice versa under Cars).
 *
 * Legitimate exceptions, declared here and shrink-not-grow —
 * a new exception needs its reason written in this list:
 *   - the theme picker / world toggle itself (games.html's
 *     per-world Play links, the Parental Settings toggle):
 *     choosing between worlds necessarily shows both;
 *   - the pattern palette's 'worlds/car' unit (pattern-units.js):
 *     a fixed Little Treasures palette, decoupled from the
 *     exercise theme by design;
 *   - install.html's brand hero: van and mermaid side by side,
 *     deliberately, on a page for grown-ups installing the app;
 *   - the hidden SVG <symbol> definitions each quest page
 *     carries for BOTH worlds (nothing renders until a <use>
 *     references one — this suite pins the uses, not the defs);
 *   - the startup-recovery Back: a plain link by contract
 *     (startup-resilience.test.cjs pins its exact markup — it
 *     is the surface for when nothing else ran, and it carries
 *     no artwork of either world: its badge is the standard
 *     Back arrow, the same on every page).
 * Run: NODE_PATH=<jsdom> node theme-leak-guard.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

function read(f) { return fs.readFileSync(path.join(__dirname, f), 'utf8'); }

const CONFIG_KEY = {
  '/test/': 'quest-config:/test/:default',
  '/': 'quest-config:/:default'
};

/* First paint only: the page's inline script runs at parse;
 * no deferred script is loaded. Seeds land in beforeParse,
 * before any page script can read storage. */
function bootPaint(file, url, seed) {
  const dom = new JSDOM(read(file), {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(window) {
      if (seed && seed.config !== undefined) {
        const env = url.includes('/test/') ? '/test/' : '/';
        window.localStorage.setItem(CONFIG_KEY[env], seed.config);
      }
      if (seed && seed.sessionKey) {
        window.localStorage.setItem(seed.sessionKey, seed.sessionValue);
      }
    }
  });
  return dom;
}

/* ---- 1. first-paint resolution: config is the source ---- */
const PAINT_PAGES = ['count-quest.html', 'word-quest.html',
  'addition-quest.html', 'cancellation-quest.html'];
for (const file of PAINT_PAGES) {
  let dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
    { config: JSON.stringify({ theme: 'mermaids' }) });
  eq(dom.window.document.body.dataset.theme, 'mermaids',
    file + ': a Mermaids profile paints mermaids at first paint');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
    { config: JSON.stringify({ theme: 'cars' }) });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': a Cars profile paints cars at first paint');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
    { config: '{corrupt' });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': a corrupt config falls back to cars — the gate is never stranded');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
    { config: JSON.stringify({ theme: 'purple' }) });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': an unknown world in the config falls back to cars');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file + '?theme=cars',
    { config: JSON.stringify({ theme: 'mermaids' }) });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': the picker entry choice (?theme=cars) wins over the profile');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file + '?theme=mermaids',
    { config: JSON.stringify({ theme: 'cars' }) });
  eq(dom.window.document.body.dataset.theme, 'mermaids',
    file + ': the picker entry choice (?theme=mermaids) wins over the profile');
  dom.window.close();
}
{
  // The production environment key, not just /test/'s.
  const dom = bootPaint('count-quest.html',
    'https://mathachoo.com/count-quest.html',
    { config: JSON.stringify({ theme: 'mermaids' }) });
  eq(dom.window.document.body.dataset.theme, 'mermaids',
    'count-quest: the production config key themes first paint too');
  dom.window.close();
}
{
  // Precedence, pinned deliberately. The Solve twins carry a
  // stored session theme (their journey's world): it stands
  // ahead of the config, which themes only a fresh arrival.
  for (const [file, key] of [['addition-quest.html', 'aq-theme'],
      ['cancellation-quest.html', 'cq-theme']]) {
    const dom = bootPaint(file, 'https://mathachoo.com/test/' + file, {
      config: JSON.stringify({ theme: 'cars' }),
      sessionKey: key, sessionValue: 'mermaids'
    });
    eq(dom.window.document.body.dataset.theme, 'mermaids',
      file + ': the journey\u2019s stored world stands ahead of the config');
    dom.window.close();
  }
  // Count/Word Solve have no session theme of their own: the
  // Addition Quest's key must never theme them (that borrowed
  // key, defaulting to cars, was the original leak's shape).
  for (const file of ['count-quest.html', 'word-quest.html']) {
    const dom = bootPaint(file, 'https://mathachoo.com/test/' + file, {
      config: JSON.stringify({ theme: 'cars' }),
      sessionKey: 'aq-theme', sessionValue: 'mermaids'
    });
    eq(dom.window.document.body.dataset.theme, 'cars',
      file + ': aq-theme is not a theme source here — the config decides');
    dom.window.close();
  }
}

/* ---- 2. Count Solve rendered: objects follow the profile ---- */
const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
  .map(read);

function bootCount(url, theme) {
  const dom = new JSDOM(countHtml, {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(window) {
      const cfg = JSON.stringify({ theme });
      window.localStorage.setItem(CONFIG_KEY['/test/'], cfg);
      window.localStorage.setItem(CONFIG_KEY['/'], cfg);
    }
  });
  dom.window.Math.random = () => 0;
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
function usesIn(root, sel) {
  return [...root.querySelectorAll(sel + ' use')].map((u) =>
    u.getAttribute('href') || u.getAttribute('xlink:href') || '');
}
for (const theme of ['mermaids', 'cars']) {
  const other = theme === 'mermaids' ? 'car' : 'mermaid';
  const own = theme === 'mermaids' ? 'mermaid' : 'car';

  let dom = bootCount(
    'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh',
    theme);
  let doc = dom.window.document;
  eq(doc.body.dataset.theme, theme,
    'count encoding (' + theme + '): the page wears the profile world');
  const encUses = usesIn(doc, '#quantity-zone');
  ok(encUses.length > 0 && encUses.every((h) => h.startsWith('#' + own + '-')),
    'count encoding (' + theme + '): the counted quantity is ' + own + ' artwork');
  ok(!usesIn(doc, '#encounter').some((h) => h.startsWith('#' + other + '-')),
    'count encoding (' + theme + '): no ' + other + ' artwork anywhere in the encounter');
  dom.window.close();

  dom = bootCount(
    'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode',
    theme);
  doc = dom.window.document;
  const chips = [...doc.querySelectorAll('#decode-choices .cq-chip')];
  eq(chips.length, 3, 'count decoding (' + theme + '): three choice groups stand');
  for (const chip of chips) {
    const hrefs = [...chip.querySelectorAll('use')].map((u) => u.getAttribute('href'));
    ok(hrefs.length > 0 && hrefs.every((h) => h.startsWith('#' + own + '-')),
      'count decoding (' + theme + '): every choice group is ' + own + ' artwork');
    ok((chip.getAttribute('aria-label') || '').endsWith(' ' + theme),
      'count decoding (' + theme + '): the choice is labelled in ' + theme);
  }
  dom.window.close();
}

/* ---- 3. the top-menu Back carries NO world artwork ---- */
{
  // Matt, 2026-12-30 (reversing the artwork piece of the
  // 2026-12-29 alignment above): the car/mermaid on the top
  // Back made it the most prominent control on the page and
  // invited kids to tap out and hop between games instead of
  // staying and playing. The top Back is now a plain, quiet
  // control — arrow badge + the word "Back" — under EITHER
  // world. This section pins the absence: no artwork markup
  // in any game page's top Back, no artwork-switching rules
  // left in adult-nav.css, and a rendered top Back (under
  // both profiles) holding no <use> and no <img> at all.
  // (The hidden <symbol> defs each page carries are untouched
  // — see the exception list in the header.)
  const navCss = read('adult-nav.css');
  ok(!navCss.includes('.themed-back-art'),
    'back: adult-nav.css carries no Back-artwork switching rules');
  for (const file of ['count-quest.html', 'word-quest.html',
      'addition-quest.html', 'cancellation-quest.html', 'free-play.html']) {
    const pageSrc = read(file);
    ok(!pageSrc.includes('themed-back-art'),
      file + ': the top Back markup carries no world artwork');
    for (const theme of ['mermaids', 'cars']) {
      const dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
        { config: JSON.stringify({ theme }) });
      const back = dom.window.document.querySelector('.top-home');
      ok(back && !back.querySelector('use') && !back.querySelector('img') &&
        back.textContent.includes('Back'),
        file + ': the rendered top Back (' + theme + ') is a plain ' +
          'arrow + "Back", with no car or mermaid on it');
      dom.window.close();
    }
  }
}

/* ---- 4. the game list carries the world, one Solve card ---- */
{
  const gamesHtml = read('games.html');
  const cardScripts = ['profiles.js', 'word-quest-settings.js',
    'solve-session.js', 'games.js'].map(read);
  const SETTINGS = { minSounds: 3, maxSounds: 3,
    decoding: { minSounds: 3, maxSounds: 4 },
    categories: { numbers: true, words: false },
    operations: { decoding: true, encoding: true },
    sync: { numbers: false, words: false, counting: false },
    numbersRanges: null,
    counting: { encoding: { lower: 0, upper: 10 },
      decoding: { lower: 0, upper: 10 } },
    countOperations: { encoding: true, decoding: true } };
  for (const theme of ['mermaids', 'cars']) {
    const dom = new JSDOM(gamesHtml, {
      url: 'https://mathachoo.com/test/games.html', runScripts: 'dangerously' });
    const w = dom.window;
    const cfg = { version: 2, theme,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: true },
      wordQuest: JSON.parse(JSON.stringify(SETTINGS)) };
    w.localStorage.setItem(CONFIG_KEY['/test/'], JSON.stringify(cfg));
    w.localStorage.setItem(CONFIG_KEY['/'], JSON.stringify(cfg));
    for (const src of cardScripts) w.eval(src);
    eq(w.document.querySelector('[data-card="count-quest"]'), null,
      'card (' + theme + '): no separate Count card stands — one Solve only');
    const solve = w.document.querySelector('[data-card="solve"]');
    ok(solve && !solve.hidden, 'card (' + theme + '): the Solve card stands');
    const visible = [...solve.querySelectorAll('a.choose-world')]
      .find((a) => !a.hidden);
    ok(visible && visible.classList.contains(theme),
      'card (' + theme + '): the world offered on Solve is the family\u2019s world');
    eq(visible.getAttribute('href'), 'addition-quest.html?theme=' + theme,
      'card (' + theme + '): Play carries the world as the entry choice');
    dom.window.close();
  }
}

console.log('theme-leak-guard: ' + checks + ' checks passed — ' +
  'the chosen world reaches every kid-visible surface');
