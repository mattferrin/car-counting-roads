/* NODE_PATH=/tmp/cq-test-deps/node_modules node environment.test.cjs
 * Environments: the canonical pages render Classic E everywhere except
 * under /aliya/, where a small runtime branch swaps in Aliya's Berry Star
 * (the SVG symbols and the theme button) before any game script runs.
 * /test/ is pure staging and renders exactly like production; /ayan/ is
 * Ayan's pinned environment and renders Classic E like production.
 * Titles carry no environment marker anywhere. Each page is booted with
 * only its inline scripts running (jsdom never loads the external scripts
 * without resources:'usable'), so this is the page exactly as it first
 * paints. The quest pages also resolve their profile at first paint
 * (window.__questProfile) from the serving path alone: 'ayan' under
 * /ayan/, 'aliya' under /aliya/, 'default' elsewhere — a stored /test/
 * profile choice is never honoured. When effective independent answers
 * are off (Aliya always; a new general setup by default) the mode
 * picker and guess invite are hidden before first paint.
 *
 * The landing gate is index.html and nothing else: Start button for
 * the General setup, themed splash on kid routes, and below them the
 * collapsed Grown-ups parent configuration — never the game cards,
 * no level cards, no profile picker or text links anywhere. The
 * config is deliberately not on games.html, where the kids are; the
 * game list only reads it and shows enabled modes/operations. The
 * game list lives on games.html, and the Addition Play board on
 * addition-play.html; no page the child can reach links back to the
 * gate. Start / splash tap forwards to games.html; the forward
 * decision is recorded as window.__gateForward, because jsdom cannot
 * perform the location.replace itself. The gate is themed from the
 * profile (cars for General and Ayan, mermaids for Aliya).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PAGES = ['index.html', 'games.html', 'addition-play.html', 'addition-quest.html', 'cancellation-quest.html', 'cancellation-garage.html'];
const ENVS = [
  { path: '', mermaid: 'classic-e-mermaid.png', label: 'production', profile: 'default' },
  { path: '/test', mermaid: 'classic-e-mermaid.png', label: 'test', profile: 'default' },
  { path: '/ayan', mermaid: 'classic-e-mermaid.png', label: 'ayan', profile: 'ayan' },
  { path: '/aliya', mermaid: 'berry-star.png', label: 'aliya', profile: 'aliya' },
];
const { installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null; // virtual time, installed in beforeParse below
const sleep = (ms) => activeVt.advance(ms);

function boot(page, envPath, query = '', storedProfile, storedLevel, seed) {
  const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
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
        const levelKey = envPath === '/test' ? 'quest-level:/test/'
          : envPath === '/ayan' ? 'quest-level:/ayan/'
          : envPath === '/aliya' ? 'quest-level:/aliya/' : 'quest-level:/';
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

  // The merged first-paint script still applies the visit's theme at /aliya/ —
  // but the aliya profile never sees the mode picker: it is hidden before
  // first paint, and the theme is forced to mermaids even over ?theme=cars.
  for (const game of ['addition', 'cancellation']) {
    const dom = boot(`${game}-quest.html`, '/aliya', '?theme=mermaids&a=47&b=26');
    const d = dom.window.document;
    assert.equal(d.body.dataset.theme, 'mermaids', `${game}: first-paint theme follows ?theme= at /aliya/`);
    assert.equal(d.querySelector('#mode-picker').hidden, true, `${game}: picker hidden on first paint at /aliya/`);
    assert(d.querySelector('#mode-normal-name').textContent.includes('See the mermaids'),
      `${game}: first-paint picker names the mermaids at /aliya/`);
    dom.window.close();
    const forced = boot(`${game}-quest.html`, '/aliya', '?theme=cars&a=47&b=26');
    const fd = forced.window.document;
    assert.equal(fd.body.dataset.theme, 'mermaids', `${game}: aliya forces the mermaid theme over ?theme=cars`);
    assert.equal(fd.querySelector('#mode-picker').hidden, true, `${game}: picker hidden at /aliya/ even with ?theme=cars`);
    assert(fd.querySelector('#mode-normal-name').textContent.includes('See the mermaids'),
      `${game}: no cars copy flashes at /aliya/ even with ?theme=cars`);
    forced.window.close();
    checks++;
  }

  // First-paint profile is environment-only: a stored /test/ choice
  // is never honoured, and the picker/guess invite follow effective
  // independent answers (off for a new general setup, on for Ayan
  // and for an existing general setup with a legacy level).
  for (const game of ['addition', 'cancellation']) {
    for (const storedProfile of ['aliya', 'ayan', 'mermaids']) {
      const stored = boot(`${game}-quest.html`, '/test', '?theme=cars', storedProfile);
      assert.equal(stored.window.__questProfile, 'default',
        `${game}: /test/ ignores stored ${storedProfile}`);
      assert.equal(stored.window.document.body.dataset.theme, 'cars',
        `${game}: /test/ stored ${storedProfile} does not force a theme`);
      assert.equal(stored.window.document.querySelector('#mode-picker').hidden, true,
        `${game}: new general setup hides the picker at first paint`);
      assert.equal(stored.window.document.querySelector('#guess-invite'), null,
        `${game}: no guess invite element (simplified gameplay)`);
      stored.window.close();
    }
    const ayan = boot(`${game}-quest.html`, '/ayan', '');
    assert.equal(ayan.window.__questProfile, 'ayan', `${game}: /ayan/ is ayan`);
    assert.equal(ayan.window.document.querySelector('#mode-picker').hidden, false,
      `${game}: Ayan keeps the picker (independent answers on)`);
    ayan.window.close();
    const legacy = boot(`${game}-quest.html`, '/test', '', undefined, 'big');
    assert.equal(legacy.window.document.querySelector('#mode-picker').hidden, false,
      `${game}: existing general setup keeps independent answers`);
    legacy.window.close();
    const unresolved = boot(`${game}-quest.html`, '/test', '', undefined, undefined, (w) => {
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
        { quest: { addition: true, cancellation: false },
          play: { addition: false, cancellation: true } }));
    });
    assert.equal(unresolved.window.document.querySelector('#mode-picker').hidden, true,
      `${game}: unresolved legacy config hides the picker at first paint`);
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
  // The game list lives on games.html; the board on addition-play.html.
  {
    const gateHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    assert(!gateHtml.includes('Pick a game'), 'gate: no game-list header');
    assert(!gateHtml.includes('Addition Quest') && !gateHtml.includes('Addition Play'),
      'gate: no game cards');
    assert(!gateHtml.includes('id="game"'), 'gate: no Addition Play board');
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
    const playHtml = fs.readFileSync(path.join(__dirname, 'addition-play.html'), 'utf8');
    assert(playHtml.includes('id="game"'), 'addition-play: the board lives here');
    assert(!playHtml.includes('Pick a game'), 'addition-play: no game list');
    assert(!playHtml.includes('level-picker') && !playHtml.includes('data-max='), 'addition-play: no level/capacity picker');
    checks++;
  }

  // The game-selection page: four game cards in markup (hidden
  // until games.js applies the parent configuration), theme-only
  // links, no picker, no switcher, no link back to the gate.
  {
    const dom = boot('games.html', '');
    const d = dom.window.document;
    const cards = [...d.querySelectorAll('article.choose-game')];
    assert.deepEqual(cards.map((c) => c.querySelector('h2').textContent),
      ['Solve', 'Addition Play', 'Solve', 'Subtraction Play'],
      'games: the four game cards in order');
    assert.equal(d.querySelector('#level-picker'), null, 'games: no level picker element');
    assert.equal(d.querySelector('#profile-picker'), null, 'games: no profile picker element');
    assert.equal(d.querySelector('#gate-splash'), null, 'games: no splash element');
    assert.equal(d.querySelectorAll('a[href*="index.html"]').length, 0, 'games: no link to index.html');
    assert(cards.every((c) => c.hidden),
      'games: cards hidden at first paint until games.js applies the parent configuration');
    const playCard = cards[1];
    const links = [...playCard.querySelectorAll('.choose-world')].map((a) => a.getAttribute('href'));
    assert.deepEqual(links, ['addition-play.html?theme=cars', 'addition-play.html?theme=mermaids'],
      'games: Addition Play links are theme-only');
    assert.equal(d.querySelectorAll('[data-max]').length, 0, 'games: no capacity pickers');
    dom.window.close();
    checks++;
  }

  // The Addition Play board page: the board markup is here, its
  // upper-nav home link points at games.html, and there is no gate
  // content on it.
  {
    const dom = boot('addition-play.html', '');
    const d = dom.window.document;
    assert(d.querySelector('#game'), 'addition-play: the board is present');
    assert(d.querySelector('#map'), 'addition-play: the road map is present');
    assert.equal(d.querySelector('.top-home').getAttribute('href'), 'games.html',
      'addition-play: home link points at the game list');
    assert.equal(d.querySelector('#level-picker'), null, 'addition-play: no level picker');
    assert.equal(d.querySelector('[data-max]'), null, 'addition-play: no capacity picker');
    assert.equal(d.querySelector('.choose-games'), null, 'addition-play: no game cards');
    assert(fs.readFileSync(path.join(__dirname, 'addition-play.html'), 'utf8').includes('<script src="profiles.js?v=1" defer></script>'),
      'addition-play: the board page loads profiles.js');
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
    // General Start gate shows, themed cars, no splash.
    const dom = boot('index.html', '/test', '', storedProfile);
    const d = dom.window.document;
    assert.equal(d.querySelector('#gate-start-wrap').hidden, false,
      `gate /test/ stale ${storedProfile}: Start still shown`);
    assert.equal(d.querySelector('#gate-splash').hidden, true,
      `gate /test/ stale ${storedProfile}: no kid splash`);
    assert.equal(d.body.dataset.theme, 'cars', `gate /test/ stale ${storedProfile}: gate is themed cars`);
    assert.equal(dom.window.__gateForward, undefined,
      `gate /test/ stale ${storedProfile}: nothing has moved forward yet`);
    dom.window.close();
    checks++;
  }

  // The General gate: Start button plus collapsed Grown-ups, themed
  // cars with car art. Start forwards to games.html at once. A
  // stored legacy level migrates to its range in the configuration
  // (parent-settings rendering is covered by level-picker.test.cjs);
  // ?level= never overrides anything.
  {
    const dom = boot('index.html', '', '?level=big');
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
    const dom = boot('index.html', envPath);
    const d = dom.window.document;
    assert.equal(d.querySelector('[data-level]'), null, `gate ${envPath}: no level cards`);
    assert.equal(d.querySelector('#gate-start-wrap').hidden, true, `gate ${envPath}: no Start button`);
    assert.equal(d.querySelector('#profile-picker'), null, `gate ${envPath}: no profile picker element`);
    assert.equal(d.querySelector('#gate-header').hidden, true, `gate ${envPath}: no chooser header — the splash is the whole gate`);
    const splash = d.querySelector('#gate-splash');
    assert(splash && splash.hidden === false, `gate ${envPath}: the splash shows`);
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), null, `gate ${envPath}: no level choice is written`);
    assert(d.querySelector('.parent-settings'), `gate ${envPath}: Grown-ups configuration present`);
    dom.window.close();
    checks++;
  }
  {
    // Ayan's splash: cars, themed cars, titled for his world. A tap
    // anywhere moves forward sooner than the timer.
    const dom = boot('index.html', '/ayan');
    const d = dom.window.document;
    assert.equal(d.body.dataset.theme, 'cars', 'gate /ayan/: splash is themed cars');
    assert.equal(d.querySelector('#splash-title').textContent, 'Mathachoo!', 'gate /ayan/: splash heading, no profile variation');
    assert.equal(d.querySelector('#splash-art-cars').hasAttribute('hidden'), false, 'gate /ayan/: car art shows');
    assert.equal(d.querySelector('#splash-art-mermaids').hasAttribute('hidden'), true, 'gate /ayan/: mermaid art hidden');
    assert.equal(dom.window.__gateForward, undefined, 'gate /ayan/: nothing has moved forward yet');
    d.body.click();
    assert.equal(dom.window.__gateForward, 'games.html', 'gate /ayan/: a tap anywhere moves forward at once');
    dom.window.close();
    checks++;
  }
  {
    // Aliya's splash: mermaids, themed mermaids, Berry Star art under
    // /aliya/. With no tap, the splash moves forward by itself after
    // about 1.5 seconds.
    const dom = boot('index.html', '/aliya');
    const d = dom.window.document;
    assert.equal(d.body.dataset.theme, 'mermaids', 'gate /aliya/: splash is themed mermaids');
    assert.equal(d.querySelector('#splash-title').textContent, 'Mathachoo!', 'gate /aliya/: splash heading, no profile variation');
    assert.equal(d.querySelector('#splash-art-cars').hasAttribute('hidden'), true, 'gate /aliya/: car art hidden');
    assert.equal(d.querySelector('#splash-art-mermaids').hasAttribute('hidden'), false, 'gate /aliya/: mermaid art shows');
    const mermaidImg = d.querySelector('#splash-art-mermaids img');
    assert(mermaidImg.getAttribute('src').includes('berry-star.png'), 'gate /aliya/: splash mermaid is Berry Star');
    assert.equal(dom.window.__gateForward, undefined, 'gate /aliya/: nothing has moved forward yet');
    await sleep(1700);
    assert.equal(dom.window.__gateForward, 'games.html', 'gate /aliya/: the splash moves forward by itself after ~1.5s');
    dom.window.close();
    checks++;
  }


  // Grown-ups disclosure on the gate (index.html, every
  // environment): collapsed by default below Start / the kid
  // splash, one shared configuration (operations, modes,
  // independent answers, dual-handle range). It is deliberately
  // NOT on games.html — the parent config lives on the first page,
  // not where the kids are; the game list only reads the stored
  // config and renders enabled modes/operations. Writing the
  // config touches only the env+profile localStorage key —
  // sessionStorage (the victory session) is never touched.
  {
    const gateHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    assert(gateHtml.includes('<details class="parent-settings"><summary>') &&
      gateHtml.includes('parent-settings-title">For grown-ups</span>'),
      'gate: collapsed Grown-ups disclosure in static HTML');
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
    assert(!gamesHtml.includes('parent-settings') && !gamesHtml.includes('Grown-ups'),
      'games: no Grown-ups disclosure where the kids are');
    assert(!gamesHtml.includes('data-operation') && !gamesHtml.includes('data-mode='),
      'games: no config checkboxes');
    assert(gamesHtml.indexOf('src="profiles.js') < gamesHtml.indexOf('src="games.js'),
      'games: profiles.js loads before games.js');
    for (const card of ['addition-quest', 'addition-play', 'cancellation-quest', 'cancellation-play']) {
      assert(gamesHtml.includes(`data-card="${card}"`), `games: card tagged ${card}`);
    }
    const loadGate = (envPath, seed) => {
      const dom = boot('index.html', envPath, '', undefined, undefined, seed);
      const w = dom.window;
      w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
      for (const f of ['profiles.js', 'quest-range.js', 'parent-settings.js']) {
        w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      }
      return dom;
    };
    const loadGames = (envPath, seed) => {
      const dom = boot('games.html', envPath, '', undefined, undefined, seed);
      const w = dom.window;
      w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
      for (const f of ['profiles.js', 'games.js']) {
        w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      }
      return dom;
    };
    const visibleCards = (d) => [...d.querySelectorAll('[data-card]')]
      .filter((c) => !c.hidden)
      .map((c) => [c.dataset.card, c.querySelector('h2').textContent]);
    const opBox = (d, op) => d.querySelector(`[data-operation="${op}"]`);
    const modeBox = (d, mode) => d.querySelector(`[data-mode="${mode}"]`);
    const storedCfg = (w, key) => JSON.parse(w.localStorage.getItem(key));
    // General gate (test env): new defaults, using Grown-ups never
    // forwards, Start still forwards afterwards.
    {
      const dom = loadGate('/test');
      const d = dom.window.document;
      assert.equal(d.querySelector('.parent-settings').open, false,
        'gate: Grown-ups collapsed on load');
      assert.ok(opBox(d, 'addition').checked && opBox(d, 'cancellation').checked,
        'gate: both operations on by default');
      assert.ok(modeBox(d, 'guided').checked && modeBox(d, 'free').checked,
        'gate: both modes on by default');
      assert.equal(d.querySelector('[data-independent-answers]').checked, false,
        'gate: new general independent answers off');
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
        'gate: using Grown-ups does not forward');
      opBox(d, 'addition').click();
      assert.equal(opBox(d, 'addition').checked, true,
        'gate: last operation checkbox reverts');
      assert(/at least one/i.test(d.querySelector('.parent-settings-note').textContent),
        'gate: revert explains itself in the aria-live note');
      modeBox(d, 'free').click();
      assert.deepEqual(storedCfg(dom.window, 'quest-config:/test/:default').modes,
        { guided: true, free: false }, 'gate: modes written to the shared config');
      d.querySelector('#gate-start').click();
      assert.equal(dom.window.__gateForward, 'games.html',
        'gate: Start still forwards after Grown-ups use');
      dom.window.close();
    }
    // Games defaults: one mixed Quest card + both Play cards, and
    // no settings surface at all.
    {
      const dom = loadGames('/test');
      const d = dom.window.document;
      assert.equal(d.querySelector('.parent-settings'), null,
        'games: no Grown-ups element on the game list');
      assert.deepEqual(visibleCards(d),
        [['addition-quest', 'Solve'], ['addition-play', 'Addition Play'],
         ['cancellation-play', 'Subtraction Play']],
        'games: defaults show one mixed Quest card and both Play cards');
      const questCard = d.querySelector('[data-card="addition-quest"]');
      assert.equal(questCard.querySelector('p').textContent,
        'Every move helps solve the problem.',
        'games: Solve copy, no independent-answer sentence by default');
      assert([...questCard.querySelectorAll('.choose-world')]
        .every((a) => a.textContent.trim() === 'Play' && a.querySelector('.choose-play')),
        'games: entry buttons are artwork + Play + triangle, no theme name');
      assert([...questCard.querySelectorAll('.choose-world')]
        .every((a) => a.getAttribute('href').startsWith('addition-quest.html?theme=')),
        'games: mixed Quest links enter addition-quest.html theme-only');
      dom.window.close();
    }
    // Games reflect the shared config: guided-only single operation,
    // free-only both operations, unresolved forwards to the gate.
    {
      const dom = loadGames('/test', (w) => {
        w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
          { version: 2, operations: { addition: true, cancellation: false },
            modes: { guided: true, free: false }, independentAnswers: false,
            range: { lower: 0, upper: 20 } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['addition-quest', 'Solve']],
        'games: guided-only single operation shows only its Quest');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'games: reading config never touches sessionStorage');
      dom.window.close();
    }
    {
      const dom = loadGames('/test', (w) => {
        w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
          { version: 2, operations: { addition: true, cancellation: true },
            modes: { guided: false, free: true }, independentAnswers: false,
            range: { lower: 0, upper: 20 } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['addition-play', 'Addition Play'], ['cancellation-play', 'Subtraction Play']],
        'games: free-only keeps both Play entries, hides Quest');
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
    // Kid splash: tapping Grown-ups pauses the splash (no forward,
    // timer cancelled past 1.5s), config writes Ayan's key only,
    // the done-hint shows, and tapping outside forwards.
    {
      const dom = loadGate('/ayan');
      const d = dom.window.document;
      assert.equal(d.querySelector('#gate-splash').hidden, false,
        'gate /ayan/: splash shows with Grown-ups below it');
      assert.equal(d.querySelector('.parent-settings-done').hidden, false,
        'gate /ayan/: done-hint shows on the kid route');
      assert.equal(d.querySelector('[data-range-output="lower"]').textContent, '10');
      assert.equal(d.querySelector('[data-range-output="upper"]').textContent, '50');
      d.querySelector('.parent-settings summary').click();
      assert.equal(dom.window.__gateForward, undefined,
        'gate /ayan/: opening Grown-ups does not forward');
      opBox(d, 'cancellation').click();
      assert.deepEqual(storedCfg(dom.window, 'quest-config:/ayan/:ayan').operations,
        { addition: true, cancellation: false }, 'gate /ayan/: writes Ayan config key');
      assert.equal(dom.window.localStorage.getItem('quest-config:/test/:default'), null,
        'gate /ayan/: never writes the test config key');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'gate /ayan/: sessionStorage untouched');
      await sleep(1700);
      assert.equal(dom.window.__gateForward, undefined,
        'gate /ayan/: Grown-ups cancelled the splash auto-forward');
      d.querySelector('#gate-splash').click();
      assert.equal(dom.window.__gateForward, 'games.html',
        'gate /ayan/: tapping outside Grown-ups forwards');
      dom.window.close();
    }
    // Config isolation on the game list: /ayan/ reads Ayan's key; a
    // stored subtraction-only config shows Subtraction Quest + Play.
    {
      const dom = loadGames('/ayan', (w) => {
        w.localStorage.setItem('quest-config:/ayan/:ayan', JSON.stringify(
          { version: 2, operations: { addition: false, cancellation: true },
            modes: { guided: true, free: true }, independentAnswers: true,
            range: { lower: 10, upper: 50 } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['cancellation-quest', 'Solve'],
         ['cancellation-play', 'Subtraction Play']],
        'games /ayan/: stored subtraction-only config shows its Solve and Play');
      assert.equal(dom.window.document.querySelector('[data-card="cancellation-quest"] p').textContent,
        'Every move helps solve the problem. Or enter your own answer.',
        'games /ayan/: independent answers append the enter-your-own sentence');
      dom.window.close();
    }
    // Corrupt stored config heals to profile defaults.
    {
      const dom = loadGames('/aliya', (w) => {
        w.localStorage.setItem('quest-config:/aliya/:aliya', '{corrupt');
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['addition-quest', 'Solve'], ['addition-play', 'Addition Play'],
         ['cancellation-play', 'Subtraction Play']],
        'games /aliya/: corrupt config heals to mixed Quest');
      dom.window.close();
    }
    checks++;
  }

  console.log(`Environments: ${checks} checks passed; Classic E at /, /test/ and /ayan/, Berry Star at /aliya/, no (Test) titles, environment-only profiles at first paint, independent-off picker/invite hidden, the gate is Start / kid splash plus Grown-ups parent configuration, the game list shows enabled modes/operations, the board is addition-play.html.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
