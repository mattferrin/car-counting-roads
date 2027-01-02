/* NODE_PATH=/tmp/jsdom-deps/node_modules node environment.test.cjs
 * Environments: two remain — production at / and staging at /test/ —
 * and the canonical pages render Classic E everywhere (Berry Star and
 * the /aliya/ runtime swap are gone; the old /ayan/ and /aliya/ paths
 * resolve to the production environment and the default profile).
 * /test/ is pure staging and renders exactly like production.
 * Titles carry no environment marker anywhere. Each page is booted with
 * only its inline scripts running (jsdom never loads the external scripts
 * without resources:'usable'), so this is the page exactly as it first
 * paints. The quest pages also resolve their profile at first paint
 * (window.__questProfile) from the serving path alone: always
 * 'default' — a stored profile choice is never honoured. Quest pages
 * start behind the static initial-presentation gate with no mode
 * picker.
 *
 * The landing gate is index.html and nothing else: the header and the
 * Start button (the splash is never shown), and below them the
 * collapsed Parental settings parent configuration — never the game cards,
 * no level cards, no profile picker or text links anywhere. The
 * config is deliberately not on games.html, where the kids are; the
 * game list only reads it and shows enabled modes/operations. The
 * game list lives on games.html, and the Explore board on
 * free-play.html; no page the child can reach links back to the
 * gate. Start forwards to games.html; the forward decision is
 * recorded as window.__gateForward, because jsdom cannot perform the
 * location.replace itself. The gate is themed from the stored parent
 * configuration — and with none stored it paints no world at all:
 * there is no default world (theme-consistency redesign).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PAGES = ['index.html', 'games.html', 'addition-quest.html', 'cancellation-quest.html'];
const ENVS = [
  { path: '', mermaid: 'classic-e-mermaid.png', label: 'production', profile: 'default' },
  { path: '/test', mermaid: 'classic-e-mermaid.png', label: 'test', profile: 'default' },
  // The retired kid environments: their old paths now resolve to the
  // production environment, the default profile and Classic E.
  { path: '/ayan', mermaid: 'classic-e-mermaid.png', label: 'legacy /ayan/', profile: 'default' },
  { path: '/aliya', mermaid: 'classic-e-mermaid.png', label: 'legacy /aliya/', profile: 'default' },
];
const { installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null; // virtual time, installed in beforeParse below
const sleep = (ms) => activeVt.advance(ms);

function boot(page, envPath, query = '', storedProfile, storedLevel, seed) {
  /* Boot the ASSEMBLED first paint (the assembler's resolver
   * inline applied to the source), exactly as the deploy
   * serves it: since the theme-consistency redesign the source
   * page carries only the resolver token, and its first-paint
   * profile/world resolution lives in that inlined script. */
  const html = require('./scripts/assemble-pages.cjs').themeResolverInline(
    fs.readFileSync(path.join(__dirname, page), 'utf8'), __dirname);
  // The kid-route splash calls location.replace after ~1.5s; jsdom
  // cannot navigate, so that surfaces as a jsdomError. The gate
  // records the decision as window.__gateForward instead — swallow
  // the noise here and assert on the record.
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  const dom = new JSDOM(html, {
    url: `https://example.test${envPath}/${page}${query}`,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(window) {
      // Inline first-paint scripts (kid splash ~1.5s) run on the
      // virtual clock; sleep() advances it explicitly.
      activeVt = installVirtualTime(window);
      if (storedProfile !== undefined) {
        window.localStorage.setItem('quest-profile:/test/', storedProfile);
      }
      if (seed) seed(window);
      if (storedLevel !== undefined) {
        const levelKey = envPath === '/test' ? 'quest-level:/test/' : 'quest-level:/';
        window.localStorage.setItem(levelKey, storedLevel);
      }
    },
  });
  return dom;
}

function mermaidRefs(d) {
  const hrefs = [...d.querySelectorAll('image')].map((el) => el.getAttribute('href'));
  const srcs = [...d.querySelectorAll('img')].map((el) => el.getAttribute('src'));
  return [...hrefs, ...srcs].filter((ref) => ref && (ref.includes('mermaid.png') || ref.includes('berry-star.png')));
}

(async () => {
  let checks = 0;
  {
    const assembler = require('./scripts/assemble-pages.cjs');
    const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const key = 'mathachoo:/test/:seasonalOffsetMs';
    for (const prod of [true, false]) {
      const html = assembler.transformHtml(read('index.html'), 'index.html', __dirname,
        'd'.repeat(40), 'unattributed', prod).text;
      const w = new JSDOM(html, { runScripts: 'outside-only',
        url: 'https://example.test/' + (prod ? '' : 'test/') }).window;
      const vt = installVirtualTime(w, { now: new Date(2026, 11, 26, 12).getTime() });
      w.localStorage.setItem(key, '-86400000');
      for (const script of w.document.querySelectorAll('script[src]')) {
        const file = script.getAttribute('src').split('?')[0];
        if (file === 'seasonal-clock.js') w.eval(read('scripts/seasonal/' + file));
        if (['seasonal-calendar.js', 'holiday-effects.js'].includes(file)) w.eval(read(file));
      }
      assert.equal(w.HolidayFX.refresh().id, prod ? 'new-year' : 'christmas');
      assert.equal(w.Date.now(), new Date(2026, 11, 26, 12).getTime());
      for (const invalid of ['Infinity', 'NaN', '1e8', '0xff', '8640000000000000']) {
        w.localStorage.setItem(key, invalid);
        assert.equal(w.HolidayFX.refresh().id, 'new-year');
      }
      Object.defineProperty(w, 'localStorage', { get() { throw new Error('unavailable'); } });
      assert.equal(w.HolidayFX.refresh().id, 'new-year');
      vt.uninstall();
      w.close();
      checks++;
    }
  }
  for (const page of PAGES) {
    for (const env of ENVS) {
      const dom = boot(page, env.path);
      const d = dom.window.document;
      const refs = mermaidRefs(d);
      assert(refs.length >= 2, `${page} ${env.label}: expected mermaid refs, found ${refs.length}`);
      assert(refs.every((ref) => ref.includes(env.mermaid)),
        `${page} ${env.label}: every mermaid ref is ${env.mermaid}, got ${refs.join(', ')}`);
      assert(!d.title.includes('(Test)'), `${page} ${env.label}: title carries no (Test) marker`);
      if (page === 'addition-quest.html' || page === 'cancellation-quest.html') {
        assert.equal(dom.window.__questProfile, env.profile,
          `${page} ${env.label}: first-paint profile is ${env.profile}`);
      }
      checks++;
      dom.window.close();
    }
  }

  // The merged first-paint script applies the visit's theme from
  // the parent configuration alone, behind the initial gate;
  // ?theme= is dead as a theme input (theme-consistency
  // redesign) — a link naming the other world changes nothing —
  // and no path forces a theme any more (the /aliya/ mermaids
  // force is gone with the kid environments).
  const seedConfig = (key, theme) => (w) => {
    w.localStorage.setItem(key, JSON.stringify({ version: 2, theme }));
  };
  for (const game of ['addition', 'cancellation']) {
    const dom = boot(`${game}-quest.html`, '/test', '?theme=cars&a=47&b=26',
      undefined, undefined, seedConfig('quest-config:/test/:default', 'mermaids'));
    const d = dom.window.document;
    assert.equal(d.body.dataset.theme, 'mermaids', `${game}: first-paint theme follows the configuration, not ?theme=`);
    assert.equal(d.querySelector('#mode-picker'), null, `${game}: no mode picker`);
    assert(d.body.classList.contains('quest-initializing'), `${game}: initial gate closed at first paint`);
    assert(d.querySelector('.page').hasAttribute('inert'), `${game}: speculative page inert at first paint`);
    dom.window.close();
    const cars = boot(`${game}-quest.html`, '/aliya', '?theme=mermaids&a=47&b=26',
      undefined, undefined, seedConfig('quest-config:/:default', 'cars'));
    const cd = cars.window.document;
    assert.equal(cd.body.dataset.theme, 'cars', `${game}: legacy /aliya/ serves the configured cars — no mermaid force, and ?theme=mermaids is ignored`);
    assert.equal(cd.querySelector('#mode-picker'), null, `${game}: no mode picker at legacy /aliya/ either`);
    cars.window.close();
    checks++;
  }

  // First-paint profile is environment-only: a stored /test/ choice
  // is never honoured, and every profile starts behind the same
  // initial gate with no mode picker.
  for (const game of ['addition', 'cancellation']) {
    for (const storedProfile of ['aliya', 'ayan', 'mermaids']) {
      const stored = boot(`${game}-quest.html`, '/test', '', storedProfile, undefined,
        seedConfig('quest-config:/test/:default', 'cars'));
      assert.equal(stored.window.__questProfile, 'default',
        `${game}: /test/ ignores stored ${storedProfile}`);
      assert.equal(stored.window.document.body.dataset.theme, 'cars',
        `${game}: /test/ stored ${storedProfile} does not force a theme — the configuration serves cars`);
      assert.equal(stored.window.document.querySelector('#mode-picker'), null,
        `${game}: new general setup has no picker at first paint`);
      assert(stored.window.document.body.classList.contains('quest-initializing'),
        `${game}: new general setup starts behind initial gate`);
      assert.equal(stored.window.document.querySelector('#guess-invite'), null,
        `${game}: no guess invite element (simplified gameplay)`);
      stored.window.close();
    }
    const legacyKid = boot(`${game}-quest.html`, '/ayan', '');
    assert.equal(legacyKid.window.__questProfile, 'default', `${game}: legacy /ayan/ resolves to default`);
    assert.equal(legacyKid.window.document.querySelector('#mode-picker'), null,
      `${game}: legacy /ayan/ direct entry has no picker`);
    legacyKid.window.close();
    const legacy = boot(`${game}-quest.html`, '/test', '', undefined, 'big');
    assert.equal(legacy.window.document.querySelector('#mode-picker'), null,
      `${game}: existing general setup direct entry has no picker`);
    legacy.window.close();
    const unresolved = boot(`${game}-quest.html`, '/test', '', undefined, undefined, (w) => {
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
        { quest: { addition: true, cancellation: false },
          play: { addition: false, cancellation: true } }));
    });
    assert.equal(unresolved.window.document.querySelector('#mode-picker'), null,
      `${game}: unresolved legacy config has no picker at first paint`);
    assert.equal(unresolved.window.document.querySelector('#guess-invite'), null,
      `${game}: unresolved legacy config shows no guess invite`);
    unresolved.window.close();
    checks++;
  }

  // The quest pages load profiles.js so game code can call
  // QuestProfiles.getProfile(window.__questProfile).
  for (const game of ['addition', 'cancellation']) {
    const html = fs.readFileSync(path.join(__dirname, `${game}-quest.html`), 'utf8');
    assert(html.includes('<script src="profiles.js?v=1" defer></script>'),
      `${game}: quest page loads profiles.js`);
    const questScript = html.indexOf(`${game === 'addition' ? 'addition' : 'cancellation'}-quest.js`);
    assert(html.indexOf('profiles.js') < questScript,
      `${game}: profiles.js loads before the quest script`);
    checks++;
  }

  // The gate is index.html only: it holds no game cards and no board.
  // The game list lives on games.html; the board on free-play.html.
  {
    const gateHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    assert(!gateHtml.includes('Pick a game'), 'gate: no game-list header');
    assert(!gateHtml.includes('Addition Quest') && !gateHtml.includes('Addition Play'),
      'gate: no game cards');
    assert(!gateHtml.includes('id="game"'), 'gate: no game board');
    assert(!gateHtml.includes('game.js'), 'gate: no play scripts (the gate is inline-only plus the holiday layer)');
    const gamesHtml = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
    assert(gamesHtml.includes('<h1>Pick a game</h1>'), 'games: simplified heading');
    assert(!gamesHtml.includes('Counting Worlds</p>') && !gamesHtml.includes('Guided challenges follow steps'), 'games: no eyebrow or subtitle');
    assert(!gamesHtml.includes('level-picker') && !gamesHtml.includes('profile-picker'),
      'games: no picker and no profile switcher');
    assert(!gamesHtml.includes('data-max=') && !gamesHtml.includes('play-capacity'),
      'games: no capacity picker');
    assert(!gateHtml.includes('data-level='),
      'gate: no level cards');
    assert(!gamesHtml.includes('index.html'), 'games: no link back to the gate');
    checks++;
  }

  // The game-selection page: two game cards in markup (hidden
  // until games.js applies the parent configuration) — ONE
  // unified Solve (Matt, 2026-12-29: never two Solve cards)
  // and Explore — theme-only links, no picker, no switcher,
  // no link back to the gate.
  {
    const dom = boot('games.html', '');
    const d = dom.window.document;
    const cards = [...d.querySelectorAll('article.choose-game')];
    assert.deepEqual(cards.map((c) => c.querySelector('h2').textContent),
      ['Solve', 'Explore'],
      'games: the two game cards in order — one Solve, one Explore');
    assert.equal(d.querySelector('#level-picker'), null, 'games: no level picker element');
    assert.equal(d.querySelector('#profile-picker'), null, 'games: no profile picker element');
    assert.equal(d.querySelector('#gate-splash'), null, 'games: no splash element');
    assert.equal(d.querySelectorAll('a[href*="index.html"]').length, 0, 'games: no link to index.html');
    assert(cards.every((c) => c.hidden),
      'games: cards hidden at first paint until games.js applies the parent configuration');
    const playCard = cards[1];
    const links = [...playCard.querySelectorAll('.choose-world')].map((a) => a.getAttribute('href'));
    assert.deepEqual(links, ['free-play.html', 'free-play.html'],
      'games: Explore links enter the unified free-play page');
    assert.equal(d.querySelectorAll('[data-max]').length, 0, 'games: no capacity pickers');
    dom.window.close();
    checks++;
  }

  // There is no profile picker on the gate anywhere: no element, no
  // text links, and nothing writes a profile choice.
  for (const envPath of ['', '/test', '/ayan', '/aliya']) {
    const dom = boot('index.html', envPath);
    const d = dom.window.document;
    assert.equal(d.querySelector('#profile-picker'), null, `gate ${envPath || '/'}: no profile picker element`);
    assert.equal(d.querySelector('#level-locked'), null, `gate ${envPath || '/'}: no locked level text element`);
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), null,
      `gate ${envPath || '/'}: no profile choice is stored`);
    dom.window.close();
    checks++;
  }
  for (const storedProfile of ['ayan', 'aliya']) {
    // A stale stored kid profile on /test/ changes nothing: the
    // General Start gate shows, no splash — and no world is
    // painted, because no world is configured and a stale
    // profile neither forces one nor conjures a default
    // (theme-consistency redesign: no answer never means cars).
    const dom = boot('index.html', '/test', '', storedProfile);
    const d = dom.window.document;
    assert.equal(d.querySelector('#gate-start-wrap').hidden, false,
      `gate /test/ stale ${storedProfile}: Start still shown`);
    assert.equal(d.querySelector('#gate-splash').hidden, true,
      `gate /test/ stale ${storedProfile}: no kid splash`);
    assert.equal(d.body.dataset.theme, undefined, `gate /test/ stale ${storedProfile}: gate paints no world before a parent chooses one`);
    assert.equal(dom.window.__gateForward, undefined,
      `gate /test/ stale ${storedProfile}: nothing has moved forward yet`);
    dom.window.close();
    checks++;
  }

  // The General gate: Start button plus collapsed Parental settings, themed
  // by the stored configuration (cars here) with that world's art.
  // Start forwards to games.html at once. A
  // stored legacy level migrates to its range in the configuration
  // (parent-settings rendering is covered by level-picker.test.cjs);
  // ?level= never overrides anything.
  {
    const dom = boot('index.html', '', '?level=big', undefined, undefined,
      seedConfig('quest-config:/:default', 'cars'));
    const d = dom.window.document;
    assert.equal(d.querySelector('#gate-title').textContent, 'Mathachoo!', 'gate /: heading');
    assert.equal(d.querySelector('#gate-header p:not(.version-tag-wrap), #gate-sub'), null,
      'gate /: no eyebrow or subtitle (only the commit hash under the mark)');
    assert.ok(d.querySelector('#gate-header .version-tag-wrap .version-tag'),
      'gate /: commit hash beneath the hero mark');
    assert.equal(d.querySelector('.gate-start-label').textContent, 'Play', 'gate /: Play button');
    assert.equal(d.querySelector('#gate-start .gate-start-art'), null, 'gate /: no artwork repeated inside Play');
    assert.ok(d.querySelector('#gate-start .gate-start-play'), 'gate /: Play keeps its medallion');
    assert.equal(d.querySelector('#gate-art-cars').getAttribute('width'), '144', 'gate /: prominent car artwork');
    assert.equal(d.querySelector('#gate-art-mermaids').getAttribute('width'), '144', 'gate /: prominent mermaid artwork');
    assert.equal(d.body.dataset.theme, 'cars', 'gate /: General gate is themed cars');
    assert.equal(d.querySelector('#gate-art-cars').hasAttribute('hidden'), false, 'gate /: car art shows');
    assert.equal(d.querySelector('#gate-art-mermaids').hasAttribute('hidden'), true, 'gate /: mermaid art hidden');
    assert.equal(d.querySelector('#gate-start-wrap').hidden, false, 'gate /: Start shows');
    assert.equal(d.querySelector('#gate-splash').hidden, true, 'gate /: no splash');
    assert.equal(d.querySelector('[data-level]'), null, 'gate /: no level cards');
    assert.equal(dom.window.__gateForward, undefined, 'gate /: nothing has moved forward yet');
    d.querySelector('#gate-start').click();
    assert.equal(dom.window.__gateForward, 'games.html', 'gate /: Start moves forward to games.html');
    checks++;
    dom.window.close();
  }
  {
    // /test/ is the General setup too, splash-free.
    const dom = boot('index.html', '/test', '', undefined, 'big');
    const d = dom.window.document;
    assert.equal(d.querySelector('#gate-start-wrap').hidden, false, 'gate /test/: Start shows for General');
    assert.equal(d.querySelector('#gate-splash').hidden, true, 'gate /test/: no splash');
    dom.window.close();
    checks++;
  }
  for (const envPath of ['/ayan', '/aliya']) {
    // The retired kid paths render the general gate: header and Play
    // shown, splash never shown, Classic E gate art. They resolve
    // to the production environment, so the production
    // configuration themes them — the path itself chooses no
    // world (no mermaid force at /aliya).
    const dom = boot('index.html', envPath, '', undefined, undefined,
      seedConfig('quest-config:/:default', 'cars'));
    const d = dom.window.document;
    assert.equal(d.querySelector('[data-level]'), null, `gate ${envPath}: no level cards`);
    assert.equal(d.querySelector('#gate-start-wrap').hidden, false, `gate ${envPath}: Play button shows`);
    assert.equal(d.querySelector('#profile-picker'), null, `gate ${envPath}: no profile picker element`);
    assert.equal(d.querySelector('#gate-header').hidden, false, `gate ${envPath}: the chooser header shows`);
    const splash = d.querySelector('#gate-splash');
    assert(splash && splash.hidden === true, `gate ${envPath}: the splash never shows`);
    assert.equal(d.body.dataset.theme, 'cars', `gate ${envPath}: themed by the production configuration, like production — the path forces no world of its own`);
    assert.equal(d.querySelector('#gate-art-mermaids').hasAttribute('hidden'), true, `gate ${envPath}: mermaid art not forced on`);
    assert.equal(d.querySelector('#splash-title').textContent, 'Mathachoo!', `gate ${envPath}: splash heading carries no profile variation`);
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), null, `gate ${envPath}: no level choice is written`);
    assert(d.querySelector('.parent-settings'), `gate ${envPath}: Parental settings configuration present`);
    assert.equal(dom.window.__gateForward, undefined, `gate ${envPath}: nothing has moved forward yet`);
    await sleep(10000);
    assert.equal(dom.window.__gateForward, undefined, `gate ${envPath}: the gate never moves forward by itself`);
    d.querySelector('#gate-start').click();
    assert.equal(dom.window.__gateForward, 'games.html', `gate ${envPath}: Play moves forward`);
    dom.window.close();
    checks++;
  }


  // Parental settings disclosure on the gate (index.html, every
  // environment): below Start — a first-ever visit (no stored
  // setup) opens it once on its own — one shared
  // configuration (operations, modes, independent answers,
  // dual-handle range). It is deliberately NOT on games.html — the
  // parent config lives on the first page, not where the kids are;
  // the game list only reads the stored config and renders enabled
  // modes/operations. Writing the config touches only the
  // env+profile localStorage key — sessionStorage (the victory
  // session) is never touched.
  {
    const gateHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    assert(gateHtml.includes('<details class="parent-settings" id="parental-settings"><summary>') &&
      gateHtml.includes('parent-settings-title">Parental settings</span>'),
      'gate: collapsed Parental settings disclosure in static HTML');
    assert(!gateHtml.includes('<details class="parent-settings" open'),
      'gate: disclosure starts collapsed');
    assert(gateHtml.indexOf('id="gate-splash"') < gateHtml.indexOf('parent-settings'),
      'gate: disclosure sits after Start / splash inside #gate');
    assert(gateHtml.indexOf('src="profiles.js') < gateHtml.indexOf('src="quest-range.js') &&
           gateHtml.indexOf('src="quest-range.js') < gateHtml.indexOf('src="parent-settings.js') &&
      gateHtml.indexOf('src="theme-switch.js') < gateHtml.indexOf('src="parent-settings.js'),
      'gate: profiles.js, quest-range.js and theme-switch.js load before parent-settings.js');
    assert(gateHtml.indexOf('src="parent-settings.js') < gateHtml.indexOf('src="holiday-effects.js'),
      'gate: parent-settings.js loads before the holiday layer');
    const gamesHtml = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
    assert(!gamesHtml.includes('<details class="parent-settings"') &&
      gamesHtml.includes('data-adult-settings="guidance"'),
      'games: guidance only, no settings disclosure where the kids are');
    assert(!gamesHtml.includes('data-operation') && !gamesHtml.includes('data-mode='),
      'games: no config checkboxes');
    assert(gamesHtml.indexOf('src="profiles.js') < gamesHtml.indexOf('src="games.js'),
      'games: profiles.js loads before games.js');
    for (const card of ['solve', 'free-play']) {
      assert(gamesHtml.includes(`data-card="${card}"`), `games: card tagged ${card}`);
    }
    const loadGate = (envPath, seed) => {
      const dom = boot('index.html', envPath, '', undefined, undefined, seed);
      const w = dom.window;
      w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
      for (const f of ['profiles.js', 'quest-range.js', 'theme-switch.js', 'dual-range.js', 'parent-settings.js',
        'subject-badges.js', 'reading-words.js', 'counting-bank.js',
        'settings-ui-kit.js', 'theme-vocab.js', 'counting-settings-ui.js', 'settings-op-sections.js', 'shapes-settings-ui.js', 'solve-session.js', 'parent-games.js',
        'word-quest-settings.js']) {
        w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      }
      return dom;
    };
    const loadGames = (envPath, seed) => {
      const dom = boot('games.html', envPath, '', undefined, undefined, seed);
      const w = dom.window;
      w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
      for (const f of ['profiles.js', 'word-quest-settings.js',
        'solve-session.js', 'games.js']) {
        w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      }
      return dom;
    };
    const visibleCards = (d) => [...d.querySelectorAll('[data-card]')]
      .filter((c) => !c.hidden)
      .map((c) => [c.dataset.card, c.querySelector('h2').textContent]);
    const opBox = (d, op) => d.querySelector(`[data-operation="${op}"]`);
    const storedCfg = (w, key) => JSON.parse(w.localStorage.getItem(key));
    // General gate (test env): new defaults, using Parental settings never
    // forwards, Start still forwards afterwards.
    {
      const dom = loadGate('/test');
      const d = dom.window.document;
      assert.equal(d.querySelector('.parent-settings').open, true,
        'gate: a first visit (no stored setup) opens Parental settings on its own');
      assert.ok(opBox(d, 'addition').checked && opBox(d, 'cancellation').checked,
        'gate: both operations on by default');
      assert.equal(d.querySelector('[data-game-row="solve"] [data-game-state]').textContent, 'On', 'gate: Solve on by default');
      assert.equal(d.querySelector('[data-game-row="explore"] [data-game-state]').textContent, 'On', 'gate: Explore on by default');
      assert.equal(d.querySelector('[data-game-toggle="solve"]').checked, true,
        'gate: the per-game toggles are back — Solve\u2019s stands on');
      assert.equal(d.querySelector('[data-game-toggle="explore"]').checked, true, 'gate: Explore\u2019s toggle stands on too');
      assert.equal(d.querySelector('[data-independent-answers]').checked, true,
        'gate: new general independent answers on');
      assert.equal(d.querySelector('[data-range-output="lower"]').textContent, '0');
      assert.equal(d.querySelector('[data-range-output="upper"]').textContent, '20');
      assert.equal(d.querySelector('.parent-settings-done').hidden, true,
        'gate: done-hint hidden on the general route');
      opBox(d, 'cancellation').click();
      assert.equal(opBox(d, 'cancellation').checked, false);
      assert.deepEqual(storedCfg(dom.window, 'quest-config:/test/:default').operations,
        { addition: true, cancellation: false }, 'gate: config written to env+profile key');
      assert.equal(dom.window.localStorage.getItem('quest-config:/ayan/:ayan'), null,
        'gate: config never leaks into the ayan key');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'gate: config write never touches sessionStorage');
      assert.equal(dom.window.__gateForward, undefined,
        'gate: using Parental settings does not forward');
      opBox(d, 'addition').click();
      assert.equal(opBox(d, 'addition').checked, true,
        'gate: last operation checkbox reverts');
      assert.equal(d.querySelector('[data-group-note="addition"]').hidden, false,
        'gate: the refusal shows at the Addition toggle');
      assert.equal(d.querySelector('[data-group-note="addition"]').textContent,
        'One part stays on.', 'gate: the operations group note wording');
      d.querySelector('[data-cat-toggle="arithmetic"]').click();
      d.querySelector('[data-cat-toggle="counting"]').click();
      assert.deepEqual(storedCfg(dom.window, 'quest-config:/test/:default').modes,
        { guided: true, free: true },
        'gate: subject changes never rewrite the game toggles — and the ' +
        'last subject (Counting) refuses to turn off');
      assert.equal(d.querySelector('[data-cat-note="counting"]').hidden, false,
        'gate: the refusal shows at the Counting toggle');
      d.querySelector('[data-cat-toggle="words"]').click();
      d.querySelector('[data-cat-toggle="counting"]').click();
      assert.equal(d.querySelector('[data-game-row="explore"] [data-game-state]').textContent,
        'Needs Arithmetic', 'gate: Explore names its missing subject in settings');
      assert.equal(d.querySelector('[data-game-toggle="explore"]').disabled, true,
        'gate: an unavailable game cannot be turned on');
      assert.equal(d.querySelector('[data-game-toggle="explore"]').checked, true, 'gate: its stored toggle is kept under the unavailability');
      d.querySelector('[data-cat-toggle="arithmetic"]').click();
      assert.equal(d.querySelector('[data-game-toggle="explore"]').disabled, false, 'gate: Explore\u2019s toggle is live again with Arithmetic back');
      /* No world has been chosen yet in this drive, and every
       * settings write above was a whole-record save — which
       * never writes the theme — so Play still cannot forward:
       * the gate asks first (theme-consistency redesign). */
      assert.equal(storedCfg(dom.window, 'quest-config:/test/:default').theme, null,
        'gate: whole-record settings saves never write the theme');
      d.querySelector('#gate-start').click();
      assert.equal(dom.window.__gateForward, undefined,
        'gate: Start does not forward while no world is chosen');
      /* The parent chooses a world on the toggle — the theme
       * field's only writer — and only then does Start move. */
      d.querySelector('.world-choice[data-theme="cars"]').click();
      assert.equal(storedCfg(dom.window, 'quest-config:/test/:default').theme, 'cars',
        'gate: the world toggle writes the theme (saveTheme)');
      d.querySelector('#gate-start').click();
      assert.equal(dom.window.__gateForward, 'games.html',
        'gate: Start forwards once a world is chosen');
      dom.window.close();
    }
    // Games defaults: one mixed Quest card + both Play cards, no settings surface.
    {
      const dom = loadGames('/test');
      const d = dom.window.document;
      assert.equal(d.querySelector('.parent-settings'), null,
        'games: no Parental settings element on the game list');
      assert.deepEqual(visibleCards(d),
        [['solve', 'Solve'], ['free-play', 'Explore']],
        'games: defaults show the one unified Solve card and the Explore card');
      const questCard = d.querySelector('[data-card="solve"]');
      assert.equal(questCard.querySelector('[data-solve-subtitle]').textContent, 'Puzzles with numbers.',
        'games: the Solve card carries the subtitle composed from the default enabled subjects — the fuller description lives in Parental Settings');
      assert([...questCard.querySelectorAll('.choose-world')]
        .every((a) => a.textContent.trim() === 'Play' && a.querySelector('.choose-play')),
        'games: entry buttons are artwork + Play + triangle, no theme name');
      assert([...questCard.querySelectorAll('.choose-world')]
        .every((a) => a.getAttribute('href') === 'addition-quest.html'),
        'games: mixed Quest links enter addition-quest.html carrying no theme — the world resolves from the configuration at the target');
      dom.window.close();
    }
    // Games reflect the shared config: the subjects derive the
    // list (Words only → Solve alone; no subjects → no games),
    // and an unresolved config forwards to the gate.
    {
      const dom = loadGames('/test', (w) => {
        w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
          { version: 2, operations: { addition: true, cancellation: false },
            modes: { guided: true, free: true }, independentAnswers: false,
            range: { lower: 0, upper: 20 },
            wordQuest: { minSounds: 3, maxSounds: 3,
              decoding: { minSounds: 3, maxSounds: 4 },
              categories: { arithmetic: false, counting: false, words: true },
              operations: { decoding: true, encoding: true },
              sync: { arithmetic: false, words: false, counting: false }, numbersRanges: null } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['solve', 'Solve']],
        'games: Words only shows only the unified Solve');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'games: reading config never touches sessionStorage');
      dom.window.close();
    }
    {
      const dom = loadGames('/test', (w) => {
        w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
          { version: 2, operations: { addition: true, cancellation: true },
            modes: { guided: true, free: true }, independentAnswers: false,
            range: { lower: 0, upper: 20 },
            wordQuest: { minSounds: 3, maxSounds: 3,
              decoding: { minSounds: 3, maxSounds: 4 },
              categories: { arithmetic: false, counting: false, words: false },
              operations: { decoding: true, encoding: true },
              sync: { arithmetic: false, words: false, counting: false }, numbersRanges: null } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [],
        'games: no subjects enabled, no games show');
      dom.window.close();
    }
    {
      const dom = loadGames('/test', (w) => {
        w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
          { quest: { addition: true, cancellation: false },
            play: { addition: false, cancellation: true } }));
      });
      assert.equal(dom.window.__gamesForward, 'index.html',
        'games: unresolved legacy config forwards to the landing page');
      dom.window.close();
    }
    // Production gate: the splash never shows, the done-hint stays
    // hidden on the general route, opening Parental settings never
    // forwards, and config writes the production key only.
    {
      const dom = loadGate('');
      const d = dom.window.document;
      assert.equal(d.querySelector('#gate-splash').hidden, true,
        'gate /: splash never shows');
      assert.equal(d.querySelector('.parent-settings-done').hidden, true,
        'gate /: done-hint hidden on the general route');
      assert.equal(d.querySelector('[data-range-output="lower"]').textContent, '0');
      assert.equal(d.querySelector('[data-range-output="upper"]').textContent, '20');
      assert.equal(d.querySelector('.parent-settings').open, true,
        'gate /: a first visit opens Parental settings on its own');
      d.querySelector('.parent-settings summary').click();
      assert.equal(dom.window.__gateForward, undefined,
        'gate /: closing Parental settings does not forward');
      opBox(d, 'cancellation').click();
      assert.deepEqual(storedCfg(dom.window, 'quest-config:/:default').operations,
        { addition: true, cancellation: false }, 'gate /: writes the production config key');
      assert.equal(dom.window.localStorage.getItem('quest-config:/test/:default'), null,
        'gate /: never writes the test config key');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'gate /: sessionStorage untouched');
      await sleep(1700);
      assert.equal(dom.window.__gateForward, undefined,
        'gate /: no auto-forward');
      d.querySelector('#gate-start').click();
      assert.equal(dom.window.__gateForward, undefined,
        'gate /: Play does not forward while no world is chosen');
      d.querySelector('.world-choice[data-theme="cars"]').click();
      d.querySelector('#gate-start').click();
      assert.equal(dom.window.__gateForward, 'games.html',
        'gate /: Play forwards after the parent chooses a world');
      dom.window.close();
    }
    // Config isolation on the game list: production reads the
    // production key; a stored subtraction-only config shows
    // Subtraction Quest + Play.
    {
      const dom = loadGames('', (w) => {
        w.localStorage.setItem('quest-config:/:default', JSON.stringify(
          { version: 2, operations: { addition: false, cancellation: true },
            modes: { guided: true, free: true }, independentAnswers: true,
            range: { lower: 10, upper: 50 } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['solve', 'Solve'], ['free-play', 'Explore']],
        'games /: stored subtraction-only config shows its Solve and Explore');
      assert.equal(dom.window.document.querySelector('[data-card="solve"] [data-solve-subtitle]').textContent, 'Puzzles with numbers.',
        'games /: the Solve card carries the subtitle composed from its enabled subjects');
      dom.window.close();
    }
    // Corrupt stored config heals to profile defaults.
    {
      const dom = loadGames('', (w) => {
        w.localStorage.setItem('quest-config:/:default', '{corrupt');
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['solve', 'Solve'], ['free-play', 'Explore']],
        'games /: corrupt config heals to the unified Solve');
      dom.window.close();
    }
    checks++;
  }

  console.log(`Environments: ${checks} checks passed; Classic E at / and /test/ (and at the retired /ayan/ and /aliya/ paths), no Berry Star anywhere, no (Test) titles, default profile and initial gate at first paint, the gate is Start plus Parental settings parent configuration, the game list shows enabled modes/operations, the board is the unified Explore on free-play.html.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
