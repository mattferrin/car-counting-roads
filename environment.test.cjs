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
 * (window.__questProfile): 'ayan' under /ayan/, 'aliya' under /aliya/,
 * the stored choice under /test/, 'default' elsewhere. For the aliya
 * profile the mode picker is hidden before first paint (Aliya never
 * sees the Treasure Chest choice) and the theme is forced to mermaids,
 * even over ?theme=cars.
 *
 * The landing gate is index.html and nothing else: it holds the level
 * picker (big game-card-style level cards for the General setup), the
 * kid-route splash, and below them the collapsed Grown-ups parent
 * config — never the game cards, and no profile picker or text links
 * anywhere. The config is deliberately not on games.html, where the
 * kids are; the game list only reads it. The game list lives on games.html, and the
 * Addition Play board on addition-play.html; no page the child can
 * reach links back to the gate. A level tap stores the choice and
 * moves forward to games.html at once; the forward decision is
 * recorded as window.__gateForward, because jsdom cannot perform the
 * location.replace itself. A stale stored /test/ profile choice is
 * cleared on the gate, so /test/ always plays the General setup.
 * The gate is themed from the profile (cars for General and Ayan,
 * mermaids for Aliya) using the body[data-theme] backgrounds and
 * the profile's own art.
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function boot(page, envPath, query = '', storedProfile, storedLevel) {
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
      if (storedProfile !== undefined) {
        window.localStorage.setItem('quest-profile:/test/', storedProfile);
      }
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
      assert(refs.length >= 3, `${page} ${env.label}: expected mermaid refs, found ${refs.length}`);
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

  // First-paint profile under /test/: the stored choice wins when it
  // names a known profile, an invalid stored value falls back to
  // default, and a pinned environment ignores the stored choice.
  for (const game of ['addition', 'cancellation']) {
    const stored = boot(`${game}-quest.html`, '/test', '', 'aliya');
    assert.equal(stored.window.__questProfile, 'aliya', `${game}: /test/ honours a stored aliya choice`);
    assert.equal(stored.window.document.querySelector('#mode-picker').hidden, true,
      `${game}: /test/ stored aliya hides the picker at first paint`);
    assert(stored.window.document.querySelector('#mode-normal-name').textContent.includes('See the mermaids'),
      `${game}: /test/ stored aliya names the mermaids`);
    stored.window.close();
    const forced = boot(`${game}-quest.html`, '/test', '?theme=cars', 'aliya');
    assert.equal(forced.window.document.body.dataset.theme, 'mermaids',
      `${game}: /test/ stored aliya forces the mermaid theme over ?theme=cars`);
    assert.equal(forced.window.document.querySelector('#mode-picker').hidden, true,
      `${game}: /test/ stored aliya hides the picker even with ?theme=cars`);
    forced.window.close();
    const storedAyan = boot(`${game}-quest.html`, '/test', '', 'ayan');
    assert.equal(storedAyan.window.__questProfile, 'ayan', `${game}: /test/ honours a stored ayan choice`);
    assert.equal(storedAyan.window.document.querySelector('#mode-picker').hidden, false,
      `${game}: /test/ stored ayan keeps the picker`);
    storedAyan.window.close();
    const invalid = boot(`${game}-quest.html`, '/test', '', 'mermaids');
    assert.equal(invalid.window.__questProfile, 'default', `${game}: /test/ invalid stored choice falls back to default`);
    invalid.window.close();
    const pinned = boot(`${game}-quest.html`, '/ayan', '', 'aliya');
    assert.equal(pinned.window.__questProfile, 'ayan', `${game}: /ayan/ ignores a stored aliya choice`);
    pinned.window.close();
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
    assert(!gateHtml.includes('Choose an adventure'), 'gate: no game-list header');
    assert(!gateHtml.includes('Addition Quest') && !gateHtml.includes('Addition Play'),
      'gate: no game cards');
    assert(!gateHtml.includes('id="game"'), 'gate: no Addition Play board');
    assert(!gateHtml.includes('game.js'), 'gate: no play scripts (the gate is inline-only plus the holiday layer)');
    const gamesHtml = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
    assert(gamesHtml.includes('Choose an adventure'), 'games: the game list lives here');
    assert(!gamesHtml.includes('level-picker') && !gamesHtml.includes('profile-picker'),
      'games: no picker and no profile switcher');
    assert(!gamesHtml.includes('index.html'), 'games: no link back to the gate');
    const playHtml = fs.readFileSync(path.join(__dirname, 'addition-play.html'), 'utf8');
    assert(playHtml.includes('id="game"'), 'addition-play: the board lives here');
    assert(!playHtml.includes('Choose an adventure'), 'addition-play: no game list');
    assert(!playHtml.includes('level-picker'), 'addition-play: no level picker');
    checks++;
  }

  // The game-selection page: the four game cards, the Addition Play
  // card linking at the board page, no picker, no switcher, and no
  // link back to the index / level gate.
  {
    const dom = boot('games.html', '');
    const d = dom.window.document;
    const cards = [...d.querySelectorAll('article.choose-game')];
    assert.deepEqual(cards.map((c) => c.querySelector('h2').textContent),
      ['Addition Quest', 'Addition Play', 'Subtraction Quest', 'Subtraction Play'],
      'games: the four game cards in order');
    assert.equal(d.querySelector('#level-picker'), null, 'games: no level picker element');
    assert.equal(d.querySelector('#profile-picker'), null, 'games: no profile picker element');
    assert.equal(d.querySelector('#gate-splash'), null, 'games: no splash element');
    assert.equal(d.querySelectorAll('a[href*="index.html"]').length, 0, 'games: no link to index.html');
    const playCard = cards[1];
    const links = [...playCard.querySelectorAll('.choose-world')].map((a) => a.getAttribute('href'));
    assert.deepEqual(links, ['addition-play.html?theme=cars&max=20', 'addition-play.html?theme=mermaids&max=20'],
      'games: Addition Play links point at the board page');
    assert.equal(d.querySelectorAll('.home-capacity').length, 2, 'games: the two Play cards keep their capacity pickers');
    dom.window.close();
    checks++;
  }

  // The Addition Play board page: the board markup is here, its
  // footer home link points at games.html, and there is no gate
  // content on it.
  {
    const dom = boot('addition-play.html', '');
    const d = dom.window.document;
    assert(d.querySelector('#game'), 'addition-play: the board is present');
    assert(d.querySelector('#map'), 'addition-play: the road map is present');
    assert.equal(d.querySelector('.footer-home').getAttribute('href'), 'games.html',
      'addition-play: home link points at the game list');
    assert.equal(d.querySelector('#level-picker'), null, 'addition-play: no level picker');
    assert.equal(d.querySelector('.choose-games'), null, 'addition-play: no game cards');
    assert(fs.readFileSync(path.join(__dirname, 'addition-play.html'), 'utf8').includes('<script src="profiles.js?v=1" defer></script>'),
      'addition-play: the board page loads profiles.js');
    dom.window.close();
    checks++;
  }

  // There is no profile picker on the gate anywhere: no element, no
  // text links. A stale stored /test/ profile choice (from the
  // removed picker) is cleared on the gate, so /test/ always shows
  // the level cards for the General setup.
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
    // A stale stored kid profile on /test/ changes nothing: the gate
    // clears it and still shows the level cards, themed cars.
    const dom = boot('index.html', '/test', '', storedProfile);
    const d = dom.window.document;
    assert.equal(d.querySelector('#level-picker').hidden, false,
      `gate /test/ stale ${storedProfile}: level cards still shown`);
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), null,
      `gate /test/ stale ${storedProfile}: stored profile choice is cleared`);
    assert.equal(d.body.dataset.theme, 'cars', `gate /test/ stale ${storedProfile}: gate is themed cars`);
    assert.equal(dom.window.__gateForward, undefined,
      `gate /test/ stale ${storedProfile}: nothing has moved forward yet`);
    dom.window.close();
    checks++;
  }

  // The gate level picker: big game-card-style level cards on / and
  // /test/ for the General setup only. Three cards (Easy / Medium /
  // Big), each carrying its number range and a grade hint; the current
  // level is marked and the choice persists under the namespaced key.
  // Tapping a card stores the level and moves forward to games.html
  // at once. The gate is themed from the profile (cars here) and
  // shows the car's art. On /ayan/ and /aliya/ there is a splash
  // instead; on /test/ the cards always show.
  {
    const dom = boot('index.html', '');
    const d = dom.window.document;
    assert.equal(d.querySelector('#gate-title').textContent, 'Choose a level', 'gate /: heading names the choice');
    assert.equal(d.body.dataset.theme, 'cars', 'gate /: General gate is themed cars');
    assert.equal(d.querySelector('#gate-art-cars').hidden, false, 'gate /: car art shows');
    assert.equal(d.querySelector('#gate-art-mermaids').hidden, true, 'gate /: mermaid art hidden');
    const picker = d.querySelector('#level-picker');
    assert(picker && picker.hidden === false, 'gate /: level picker is shown');
    const btns = [...picker.querySelectorAll('button[data-level]')];
    assert.deepEqual(btns.map((b) => b.getAttribute('data-level')), ['easy', 'medium', 'big'],
      'gate /: picker offers Easy / Medium / Big');
    assert(btns.every((b) => b.classList.contains('choose-game') && b.classList.contains('level-card')),
      'gate /: each level is a big game-card-style card');
    const text = picker.textContent;
    assert(text.includes('Numbers 2–20') && text.includes('Preschool'), 'gate /: Easy carries its range and grade hint');
    assert(text.includes('Numbers 10–50') && text.includes('1st grade'), 'gate /: Medium carries its range and grade hint');
    assert(text.includes('Numbers 20–100') && text.includes('2nd grade and up'), 'gate /: Big carries its range and grade hint');
    const medium = picker.querySelector('button[data-level="medium"]');
    assert.equal(medium.getAttribute('aria-pressed'), 'true', 'gate /: Medium is current with no stored choice');
    assert.equal(dom.window.__gateForward, undefined, 'gate /: nothing has moved forward yet');
    const big = picker.querySelector('button[data-level="big"]');
    big.click();
    assert.equal(dom.window.localStorage.getItem('quest-level:/'), 'big', 'gate /: picking Big persists the namespaced choice');
    assert.equal(big.getAttribute('aria-pressed'), 'true', 'gate /: picked card is pressed');
    assert.equal(medium.getAttribute('aria-pressed'), 'false', 'gate /: previous choice is unpressed');
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), null, 'gate /: no level choice leaks into /test/');
    assert.equal(dom.window.__gateForward, 'games.html', 'gate /: picking Big moves forward to games.html');
    assert.equal(d.querySelector('#level-locked'), null, 'gate /: no locked text element for the General setup');
    checks++;
    dom.window.close();
  }
  {
    // /test/ with a stored Big level marks Big; the picker still shows for General.
    const dom = boot('index.html', '/test', '', undefined, 'big');
    const d = dom.window.document;
    const picker = d.querySelector('#level-picker');
    assert(picker && picker.hidden === false, 'gate /test/: level picker is shown for General');
    assert.equal(picker.querySelector('button[data-level="big"]').getAttribute('aria-pressed'), 'true',
      'gate /test/: stored Big is marked');
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), 'big', 'gate /test/: stored Big stays stored');
    dom.window.close();
    checks++;
  }
  for (const envPath of ['/ayan', '/aliya']) {
    const dom = boot('index.html', envPath);
    const d = dom.window.document;
    assert.equal(d.querySelector('#level-picker').hidden, true, `gate ${envPath}: no level cards`);
    assert.equal(d.querySelector('#level-locked'), null, `gate ${envPath}: no locked level text element`);
    assert.equal(d.querySelector('#profile-picker'), null, `gate ${envPath}: no profile picker element`);
    assert.equal(d.querySelector('#gate-header').hidden, true, `gate ${envPath}: no chooser header — the splash is the whole gate`);
    const splash = d.querySelector('#gate-splash');
    assert(splash && splash.hidden === false, `gate ${envPath}: the splash shows`);
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), null, `gate ${envPath}: no level choice is written`);
    dom.window.close();
    checks++;
  }
  {
    // Ayan's splash: cars, themed cars, titled for his world. A tap
    // anywhere moves forward sooner than the timer.
    const dom = boot('index.html', '/ayan');
    const d = dom.window.document;
    assert.equal(d.body.dataset.theme, 'cars', 'gate /ayan/: splash is themed cars');
    assert.equal(d.querySelector('#splash-title').textContent, "Ayan's Car World", 'gate /ayan/: splash names his world');
    assert.equal(d.querySelector('#splash-art-cars').hidden, false, 'gate /ayan/: car art shows');
    assert.equal(d.querySelector('#splash-art-mermaids').hidden, true, 'gate /ayan/: mermaid art hidden');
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
    assert.equal(d.querySelector('#splash-title').textContent, "Aliya's Mermaid World", 'gate /aliya/: splash names her world');
    assert.equal(d.querySelector('#splash-art-cars').hidden, true, 'gate /aliya/: car art hidden');
    assert.equal(d.querySelector('#splash-art-mermaids').hidden, false, 'gate /aliya/: mermaid art shows');
    const mermaidImg = d.querySelector('#splash-art-mermaids img');
    assert(mermaidImg.getAttribute('src').includes('berry-star.png'), 'gate /aliya/: splash mermaid is Berry Star');
    assert.equal(dom.window.__gateForward, undefined, 'gate /aliya/: nothing has moved forward yet');
    await sleep(1700);
    assert.equal(dom.window.__gateForward, 'games.html', 'gate /aliya/: the splash moves forward by itself after ~1.5s');
    dom.window.close();
    checks++;
  }


  // Grown-ups disclosure on the gate (index.html, every
  // environment): collapsed by default below the level cards / kid
  // splash, four checkboxes, defaults all-on. It is deliberately
  // NOT on games.html — the parent config lives on the first page,
  // not where the kids are; the game list only reads the stored
  // config and renders cards (one mixed Quest card and both Play
  // cards by default). Narrowing the config on the gate writes only
  // the env+profile localStorage key — sessionStorage (the victory
  // session) is never touched.
  {
    const gateHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    assert(gateHtml.includes('<details class="parent-settings"><summary>Grown-ups</summary>'),
      'gate: collapsed Grown-ups disclosure in static HTML');
    assert(!gateHtml.includes('<details class="parent-settings" open'),
      'gate: disclosure starts collapsed');
    assert(gateHtml.indexOf('id="gate-splash"') < gateHtml.indexOf('parent-settings'),
      'gate: disclosure sits after the level picker / splash inside #gate');
    assert(gateHtml.indexOf('profiles.js') < gateHtml.indexOf('parent-settings.js'),
      'gate: profiles.js loads before parent-settings.js');
    assert(gateHtml.indexOf('parent-settings.js') < gateHtml.indexOf('holiday-effects.js'),
      'gate: parent-settings.js loads before the holiday layer');
    const gamesHtml = fs.readFileSync(path.join(__dirname, 'games.html'), 'utf8');
    assert(!gamesHtml.includes('parent-settings') && !gamesHtml.includes('Grown-ups'),
      'games: no Grown-ups disclosure where the kids are');
    assert(!gamesHtml.includes('data-config-group'),
      'games: no config checkboxes');
    assert(gamesHtml.indexOf('profiles.js') < gamesHtml.indexOf('games.js'),
      'games: profiles.js loads before games.js');
    for (const card of ['addition-quest', 'addition-play', 'cancellation-quest', 'cancellation-play']) {
      assert(gamesHtml.includes(`data-card="${card}"`), `games: card tagged ${card}`);
    }
    const loadGate = (envPath, seed) => {
      const dom = boot('index.html', envPath);
      const w = dom.window;
      if (seed) seed(w);
      w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
      for (const f of ['profiles.js', 'parent-settings.js']) {
        w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      }
      return dom;
    };
    const loadGames = (envPath, seed) => {
      const dom = boot('games.html', envPath);
      const w = dom.window;
      if (seed) seed(w);
      w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
      for (const f of ['profiles.js', 'play-capacity.js', 'games.js']) {
        w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      }
      return dom;
    };
    const visibleCards = (d) => [...d.querySelectorAll('[data-card]')]
      .filter((c) => !c.hidden)
      .map((c) => [c.dataset.card, c.querySelector('h2').textContent]);
    const box = (d, group, op) => d.querySelector(
      `input[data-config-group="${group}"][data-config-operation="${op}"]`);
    // General gate (test env): defaults all-on, using Grown-ups
    // never forwards, a level tap still stores + forwards.
    {
      const dom = loadGate('/test');
      const d = dom.window.document;
      assert.equal(d.querySelector('.parent-settings').open, false,
        'gate: Grown-ups collapsed on load');
      const boxes = [...d.querySelectorAll('input[data-config-group]')];
      assert.equal(boxes.length, 4, 'gate: four config checkboxes');
      assert(boxes.every((b) => b.checked), 'gate: all checkboxes on by default');
      assert.equal(d.querySelector('.parent-settings-done').hidden, true,
        'gate: done-hint hidden on the general route');
      // Uncheck Quest Subtraction -> config written, no forward.
      box(d, 'quest', 'cancellation').click();
      assert.equal(box(d, 'quest', 'cancellation').checked, false,
        'gate: quest subtraction unchecked');
      assert.equal(dom.window.localStorage.getItem('quest-config:/test/:default'),
        JSON.stringify({ quest: { addition: true, cancellation: false },
          play: { addition: true, cancellation: true } }),
        'gate: config written to env+profile key');
      assert.equal(dom.window.localStorage.getItem('quest-config:/ayan/:ayan'), null,
        'gate: config never leaks into the ayan key');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'gate: config write never touches sessionStorage');
      assert.equal(dom.window.__gateForward, undefined,
        'gate: using Grown-ups does not forward');
      // Unchecking the last quest operation reverts with a note.
      box(d, 'quest', 'addition').click();
      assert.equal(box(d, 'quest', 'addition').checked, true,
        'gate: last quest checkbox reverts');
      assert(/at least one/i.test(d.querySelector('.parent-settings-note').textContent),
        'gate: revert explains itself in the aria-live note');
      assert.equal(dom.window.__gateForward, undefined,
        'gate: revert does not forward either');
      // Play config writes independently.
      box(d, 'play', 'addition').click();
      assert.equal(dom.window.localStorage.getItem('quest-config:/test/:default'),
        JSON.stringify({ quest: { addition: true, cancellation: false },
          play: { addition: false, cancellation: true } }),
        'gate: play config written independently');
      // A level tap still stores the level and forwards at once.
      d.querySelector('button[data-level="easy"]').click();
      assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), 'easy',
        'gate: level tap still stores the level after Grown-ups use');
      assert.equal(dom.window.__gateForward, 'games.html',
        'gate: level tap still forwards after Grown-ups use');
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
        [['addition-quest', 'Quest'], ['addition-play', 'Addition Play'],
         ['cancellation-play', 'Subtraction Play']],
        'games: defaults show one mixed Quest card and both Play cards');
      const questCard = d.querySelector('[data-card="addition-quest"]');
      assert(/adding and taking away/i.test(questCard.querySelector('p').textContent),
        'games: mixed Quest copy names adding and taking away');
      assert([...questCard.querySelectorAll('.choose-world')]
        .every((a) => a.getAttribute('href').startsWith('addition-quest.html')),
        'games: mixed Quest links enter addition-quest.html');
      dom.window.close();
    }
    // Games reflect the config stored from the gate: quest
    // addition-only + play subtraction-only.
    {
      const dom = loadGames('/test', (w) => {
        w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
          { quest: { addition: true, cancellation: false },
            play: { addition: false, cancellation: true } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['addition-quest', 'Addition Quest'],
         ['cancellation-play', 'Subtraction Play']],
        'games: stored config renders single-op Quest and hides Play cards');
      assert.equal(dom.window.sessionStorage.getItem('victory-session-sentinel'),
        'untouched', 'games: reading config never touches sessionStorage');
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
      d.querySelector('.parent-settings summary').click();
      assert.equal(dom.window.__gateForward, undefined,
        'gate /ayan/: opening Grown-ups does not forward');
      box(d, 'play', 'cancellation').click();
      assert.equal(dom.window.localStorage.getItem('quest-config:/ayan/:ayan'),
        JSON.stringify({ quest: { addition: true, cancellation: true },
          play: { addition: true, cancellation: false } }),
        'gate /ayan/: writes Ayan config key');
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
    // stored subtraction-only quest shows the Subtraction Quest
    // card alone.
    {
      const dom = loadGames('/ayan', (w) => {
        w.localStorage.setItem('quest-config:/ayan/:ayan', JSON.stringify(
          { quest: { addition: false, cancellation: true },
            play: { addition: true, cancellation: true } }));
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['addition-play', 'Addition Play'],
         ['cancellation-quest', 'Subtraction Quest'],
         ['cancellation-play', 'Subtraction Play']],
        'games /ayan/: stored subtraction-only quest shows that card alone');
      dom.window.close();
    }
    // Corrupt stored config heals to all-on mixed Quest.
    {
      const dom = loadGames('/aliya', (w) => {
        w.localStorage.setItem('quest-config:/aliya/:aliya', '{corrupt');
      });
      assert.deepEqual(visibleCards(dom.window.document),
        [['addition-quest', 'Quest'], ['addition-play', 'Addition Play'],
         ['cancellation-play', 'Subtraction Play']],
        'games /aliya/: corrupt config heals to mixed Quest');
      dom.window.close();
    }
    checks++;
  }

  console.log(`Environments: ${checks} checks passed; Classic E at /, /test/ and /ayan/, Berry Star at /aliya/, no (Test) titles, profiles resolve at first paint, aliya never sees the mode picker, the gate is the level-card picker / kid splash plus Grown-ups, the game list is games.html, the board is addition-play.html.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
