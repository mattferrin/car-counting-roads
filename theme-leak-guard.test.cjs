'use strict';
/* Theme-leak guard (Aliya's report, 2026-12-29; reshaped by the
 * theme-consistency redesign, 2027-01-01). The rule this suite
 * pins: Parental Settings is the ONLY source of truth for the
 * world. The one resolver (theme-resolver.js, inlined verbatim
 * by the assembler into every page's first-paint slot) reads
 * config.theme from the parent configuration
 * (quest-config:<env>:default) and nothing else:
 *   - ?theme= is DEAD as a theme input — quest pages ignore it,
 *     picker Play links and state links carry no theme;
 *   - the twins' stored session theme (aq-theme / cq-theme) is
 *     DELETED as a resolution input — a settings flip changes
 *     the twins on their next arrival, no link involved;
 *   - absent, corrupt or unknown-world config serves NO world:
 *     quest pages forward to the gate, where the adult chooses.
 *     "No answer" never means cars again.
 * Surfaces consume the world as a bundle by role
 * (theme-bundle-cars.js / theme-bundle-mermaids.js through
 * theme-runtime.js): render helpers take role keys, never
 * symbol ids, and world literals are confined to the bundle
 * files, the resolver, and the declared exceptions in
 * theme-exception-registry.cjs (shrink-not-grow, both
 * directions — §5 fails on an unclaimed hit AND a stale entry).
 *
 * Sections: 1 resolver verdicts (first paint, assembled exactly
 * as the deploy builds it); 2 the one rendered smoke check
 * (Count Solve encoding + decoding, both profiles — the
 * surviving §2 method); 3 the top-menu Back carries no world
 * artwork (Matt, 2026-12-30 — an absence pin); 4 the game list
 * (the configured world's Play only, no theme parameter);
 * 5 confinement scan; 6 the settings flip + begin() pins.
 * Run: NODE_PATH=<jsdom> node theme-leak-guard.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const assembler = require('./scripts/assemble-pages.cjs');
const { ENTRIES } = require('./theme-exception-registry.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

function read(f) { return fs.readFileSync(path.join(__dirname, f), 'utf8'); }

/* Source pages carry only the token; suites boot the ASSEMBLED
 * first paint, byte-identical to what the deploy serves. */
function assembled(file) {
  return assembler.themeResolverInline(read(file), __dirname);
}

const CONFIG_KEY = {
  '/test/': 'quest-config:/test/:default',
  '/': 'quest-config:/:default'
};

/* First paint only: the page's inline scripts run at parse; no
 * deferred script is loaded. Seeds land in beforeParse, before
 * any page script can read storage. */
function bootPaint(file, url, seed) {
  /* The no-answer boots (seed.quiet) exist to prove the gate
   * forward: jsdom cannot perform the navigation, so its
   * "not implemented" report would only be noise next to the
   * recorded decision — the environment.test.cjs idiom: give
   * those boots a VirtualConsole that swallows jsdomError and
   * assert on window.__themeForward, the resolver's record.
   * Configured boots keep the default console, fully trapped. */
  const vc = seed && seed.quiet ? new VirtualConsole() : undefined;
  if (vc) vc.on('jsdomError', () => {});
  const dom = new JSDOM(assembled(file), {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      if (seed && seed.config !== undefined) {
        const env = url.includes('/test/') ? '/test/' : '/';
        window.localStorage.setItem(CONFIG_KEY[env], seed.config);
      }
      if (seed && seed.storage) {
        for (const [k, v] of Object.entries(seed.storage)) {
          window.localStorage.setItem(k, v);
        }
      }
    }
  });
  return dom;
}

/* ---- 1. the resolver's verdicts: config, and only config ---- */
const PAINT_PAGES = ['count-quest.html', 'word-quest.html',
  'shape-quest.html', 'addition-quest.html', 'cancellation-quest.html',
  'free-play.html', 'games.html'];
for (const file of PAINT_PAGES) {
  let dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
    { config: JSON.stringify({ theme: 'mermaids' }) });
  eq(dom.window.document.body.dataset.theme, 'mermaids',
    file + ': a Mermaids profile paints mermaids at first paint');
  eq(dom.window.__theme, 'mermaids', file + ': the verdict is mermaids');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file,
    { config: JSON.stringify({ theme: 'cars' }) });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': a Cars profile paints cars at first paint');
  dom.window.close();

  // Acceptance 1, the crisp proof: a ?theme=mermaids link on a
  // Cars-settings device serves CARS.
  dom = bootPaint(file, 'https://mathachoo.com/test/' + file + '?theme=mermaids',
    { config: JSON.stringify({ theme: 'cars' }) });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': ?theme=mermaids is ignored — the Cars configuration serves cars');
  dom.window.close();

  dom = bootPaint(file, 'https://mathachoo.com/test/' + file + '?theme=cars',
    { config: JSON.stringify({ theme: 'mermaids' }) });
  eq(dom.window.document.body.dataset.theme, 'mermaids',
    file + ': ?theme=cars is ignored — the Mermaids configuration serves mermaids');
  dom.window.close();

  // The twins' stored session theme is dead as an input, on
  // every page (it never themed the others, and now it does
  // not theme the twins either).
  dom = bootPaint(file, 'https://mathachoo.com/test/' + file, {
    config: JSON.stringify({ theme: 'cars' }),
    storage: { 'aq-theme': 'mermaids', 'cq-theme': 'mermaids' }
  });
  eq(dom.window.document.body.dataset.theme, 'cars',
    file + ': a stored aq-theme/cq-theme never outranks the configuration');
  dom.window.close();

  // No answer serves no world: nothing painted, gate forward
  // recorded. (Acceptance 3's unit half.)
  for (const [label, seed] of [
    ['absent config', { quiet: true }],
    ['corrupt config', { config: '{corrupt', quiet: true }],
    ['unknown world', { config: JSON.stringify({ theme: 'purple' }), quiet: true }],
    ['unset theme (fresh setup)', { config: JSON.stringify({ theme: null }), quiet: true }]
  ]) {
    dom = bootPaint(file, 'https://mathachoo.com/test/' + file, seed);
    eq(dom.window.__theme, null,
      file + ': ' + label + ' resolves to no world');
    eq(dom.window.document.body.dataset.theme, undefined,
      file + ': ' + label + ' paints no world');
    eq(dom.window.__themeForward, 'index.html',
      file + ': ' + label + ' forwards to the gate');
    dom.window.close();
  }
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
  // The gate itself never forwards — it IS the destination.
  // With no world configured it paints no world (the adult is
  // asked there, in Parental Settings).
  let dom = bootPaint('index.html', 'https://mathachoo.com/test/index.html', {});
  eq(dom.window.__theme, null, 'gate: no config resolves to no world');
  eq(dom.window.__themeForward, undefined, 'gate: the gate never forwards');
  eq(dom.window.document.body.dataset.theme, undefined,
    'gate: no world is painted before a choice');
  dom.window.close();
  dom = bootPaint('index.html', 'https://mathachoo.com/test/index.html',
    { config: JSON.stringify({ theme: 'cars' }) });
  eq(dom.window.document.body.dataset.theme, 'cars',
    'gate: a Cars configuration paints cars');
  dom.window.close();
}

/* ---- 2. Count Solve rendered: objects follow the profile ---- */
const countHtml = assembled('count-quest.html');
const countScripts = ['theme-bundle-cars.js', 'theme-bundle-mermaids.js',
  'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'profiles.js', 'word-quest-settings.js',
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

function bootCount(url, theme, extraStorage) {
  const dom = new JSDOM(countHtml, {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(window) {
      const cfg = JSON.stringify({ theme });
      window.localStorage.setItem(CONFIG_KEY['/test/'], cfg);
      window.localStorage.setItem(CONFIG_KEY['/'], cfg);
      if (extraStorage) {
        for (const [k, v] of Object.entries(extraStorage)) {
          window.localStorage.setItem(k, v);
        }
      }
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
  // Matt, 2026-12-30: the car/mermaid on the top Back made it
  // the most prominent control on the page and invited kids to
  // tap out and hop between games. The top Back is a plain,
  // quiet control — arrow badge + the word "Back" — under
  // EITHER world. This section pins the absence.
  const navCss = read('adult-nav.css');
  ok(!navCss.includes('.themed-back-art'),
    'back: adult-nav.css carries no Back-artwork switching rules');
  for (const file of ['count-quest.html', 'word-quest.html',
      'shape-quest.html', 'addition-quest.html', 'cancellation-quest.html',
      'free-play.html']) {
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

/* ---- 4. the game list: the configured world's Play, no theme ---- */
{
  const gamesHtml = assembled('games.html');
  const cardScripts = ['theme-bundle-cars.js', 'theme-bundle-mermaids.js',
    'theme-bundle-shared.js', 'theme-runtime.js',
    'profiles.js', 'word-quest-settings.js',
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
  // First paint hides the non-configured world's Play link by
  // CSS, under the resolver's body stamp — no tappable window.
  const worldsCss = read('counting-worlds.css');
  ok(worldsCss.includes('body[data-theme="cars"] .choose-world.mermaids') &&
     worldsCss.includes('body[data-theme="mermaids"] .choose-world.cars'),
    'picker: first-paint CSS hides the non-configured world\'s Play link');
  for (const theme of ['mermaids', 'cars']) {
    const cfg = { version: 2, theme,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: true },
      wordQuest: JSON.parse(JSON.stringify(SETTINGS)) };
    /* The configuration lands in beforeParse, before the
     * resolver's first paint reads it — seeding after
     * construction would leave the resolver nothing to read
     * and the page would forward to the gate. */
    const dom = new JSDOM(gamesHtml, {
      url: 'https://mathachoo.com/test/games.html', runScripts: 'dangerously',
      beforeParse(window) {
        window.localStorage.setItem(CONFIG_KEY['/test/'], JSON.stringify(cfg));
        window.localStorage.setItem(CONFIG_KEY['/'], JSON.stringify(cfg));
      } });
    const w = dom.window;
    for (const src of cardScripts) w.eval(src);
    eq(w.document.querySelector('[data-card="count-quest"]'), null,
      'card (' + theme + '): no separate Count card stands — one Solve only');
    const solve = w.document.querySelector('[data-card="solve"]');
    ok(solve && !solve.hidden, 'card (' + theme + '): the Solve card stands');
    const visible = [...solve.querySelectorAll('a.choose-world')]
      .find((a) => !a.hidden);
    ok(visible && visible.classList.contains(theme),
      'card (' + theme + '): the world offered on Solve is the family\u2019s world');
    eq(visible.getAttribute('href'), 'addition-quest.html',
      'card (' + theme + '): Play carries NO theme parameter — the destination resolver reads the configuration');
    for (const a of w.document.querySelectorAll('a.choose-world')) {
      ok(!(a.getAttribute('href') || '').includes('theme='),
        'card (' + theme + '): no Play link carries a theme parameter');
    }
    dom.window.close();
  }
}

/* ---- 5. confinement: world literals live in the bundles ---- */
{
  const PATTERNS = {
    'use-ref': /#(car-blue|car-gold|mermaid-teal|mermaid-pink)\b/,
    'quoted-sym': /['"`](car-blue|car-gold|mermaid-teal|mermaid-pink)['"`]/,
    'constructed': /['"`](car|mermaid)-['"`]\s*\+|['"`](car|mermaid)-\$\{/,
    'world-label': /(Car World|Mermaid World)/,
    'mermaid-png': /classic-e-mermaid\.png/,
    'worlds-key': /worlds\/(car|mermaid)\b/,
    /* World NOUNS inside static HTML attribute values (aria-label,
     * alt, title, meta content, …): the blind spot that hid the
     * twins' static "Peek at the cars" placeholder — a world noun
     * asserted by shipped markup outside the bundles, invisible to
     * every symbol-id class above. HTML files only; a hit must be
     * claimed like any other (follow-up, 2027-01-02). */
    'html-noun-attr': /(?:aria-label|aria-description|alt|title|content|placeholder|value)="[^"]*\b(?:cars?|mermaids?)\b[^"]*"/
  };
  const skipDirs = new Set(['node_modules', '.git', 'scripts']);
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!skipDirs.has(e.name)) walk(p); continue; }
      if (/\.(js|html|css|json)$/.test(e.name) && !e.name.endsWith('.cjs')) {
        files.push(path.relative(__dirname, p));
      }
    }
  })(__dirname);
  const claimed = new Map(); // entry id -> hit count
  for (const e of ENTRIES) claimed.set(e.id, 0);
  const unclaimed = [];
  for (const f of files) {
    const lines = read(f).split('\n');
    lines.forEach((line, i) => {
      for (const [cls, re] of Object.entries(PATTERNS)) {
        if (cls === 'html-noun-attr' && !f.endsWith('.html')) continue;
        if (!re.test(line)) continue;
        const entry = ENTRIES.find((e) =>
          e.files.includes(f) && e.classes.includes(cls));
        if (entry) claimed.set(entry.id, claimed.get(entry.id) + 1);
        else unclaimed.push(f + ':' + (i + 1) + ' [' + cls + ']');
      }
    });
  }
  eq(unclaimed.length, 0,
    'confinement: every world literal is claimed by the exception registry' +
    (unclaimed.length ? ' — unclaimed: ' + unclaimed.slice(0, 8).join('; ') : ''));
  for (const e of ENTRIES) {
    if (e.id === 'E9') {
      eq(claimed.get(e.id), 0,
        'confinement: E9 (startup-recovery Back) claims no hits, by design');
    } else {
      ok(claimed.get(e.id) > 0,
        'confinement: registry entry ' + e.id + ' (' + e.surface + ') still claims live hits — no stale entries');
    }
  }
}

/* ---- 6. the settings flip, and begin() takes the resolver ---- */
{
  // Acceptance 2's unit half: a Parental Settings write
  // (saveTheme — the field's only writer) changes the next
  // arrival's verdict with no link involved; a whole-record
  // saveConfig can never move the theme, even carrying a
  // different one.
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  const seedCfg = { version: 2, theme: 'cars',
    operations: { addition: true, cancellation: true },
    modes: { guided: true, free: true },
    range: { lower: 0, upper: 20 }, independentAnswers: true };
  w.localStorage.setItem(CONFIG_KEY['/test/'], JSON.stringify(seedCfg));
  w.eval(read('profiles.js'));
  const QP = w.QuestProfiles;
  QP.saveTheme('/test/count-quest.html', 'default', 'mermaids');
  const stored = JSON.parse(w.localStorage.getItem(CONFIG_KEY['/test/']));
  eq(stored.theme, 'mermaids', 'flip: saveTheme writes the stored world');
  const draft = JSON.parse(JSON.stringify(stored));
  draft.theme = 'cars'; draft.range = { lower: 0, upper: 50 };
  QP.saveConfig('/test/count-quest.html', 'default', draft);
  const after = JSON.parse(w.localStorage.getItem(CONFIG_KEY['/test/']));
  eq(after.theme, 'mermaids',
    'flip: a whole-record saveConfig preserves the stored theme by construction');
  eq(after.range.upper, 50, 'flip: the same saveConfig still writes its own fields');
  w.eval(read('theme-resolver.js'));
  eq(w.__theme, 'mermaids',
    'flip: the next arrival resolves the flipped world, no link involved');
  dom.window.close();

  // begin(): a Solve journey begun under mermaids keeps the
  // resolver's world even with a stray aq-theme in storage —
  // the stored key is dead, not merely outranked.
  for (const theme of ['mermaids', 'cars']) {
    const stray = theme === 'mermaids' ? 'cars' : 'mermaids';
    const cdom = bootCount(
      'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh',
      theme, { 'aq-theme': stray, 'cq-theme': stray });
    const plan = cdom.window.SolveSession.begin({
      subjects: { arithmetic: true } });
    ok(plan && plan.theme === theme,
      'begin (' + theme + '): the journey takes the resolver\u2019s world; the stray stored theme is ignored');
    cdom.window.close();
  }
}

console.log('theme-leak-guard: ' + checks + ' checks passed — ' +
  'Parental Settings is the only source of truth for the world');
