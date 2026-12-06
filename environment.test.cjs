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
 * /test/-only profile picker, and the kid-route splash — never the game
 * cards. The game list lives on games.html, and the Addition Play board
 * on addition-play.html; no page the child can reach links back to the
 * gate. A level tap (or a kid-profile tap on /test/) stores the choice
 * and moves forward to games.html at once; the forward decision is
 * recorded as window.__gateForward, because jsdom cannot perform the
 * location.replace itself. The gate is themed from the profile (cars
 * for General and Ayan, mermaids for Aliya) using the body[data-theme]
 * backgrounds and the profile's own art.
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
    assert(html.includes('<script src="profiles.js?v=1"></script>'),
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

  // The gate profile picker lives on the gate under /test/ only,
  // persists the choice under the namespaced key, and stays hidden
  // elsewhere. Tapping a kid profile stores it and moves forward to
  // games.html at once; tapping Everyone brings the level cards back.
  {
    const dom = boot('index.html', '/test');
    const d = dom.window.document;
    const picker = d.querySelector('#profile-picker');
    assert(picker && picker.hidden === false, 'gate /test/: profile picker is shown');
    const labels = [...picker.querySelectorAll('button[data-profile]')].map((b) => b.getAttribute('data-profile'));
    assert.deepEqual(labels, ['ayan', 'aliya', 'default'], 'gate /test/: picker offers Ayan / Aliya / Everyone');
    const everyone = picker.querySelector('button[data-profile="default"]');
    assert.equal(everyone.getAttribute('aria-pressed'), 'true', 'gate /test/: Everyone is current with no stored choice');
    assert.equal(everyone.textContent, 'Everyone', 'gate /test/: third button is labelled Everyone');
    const ayanBtn = picker.querySelector('button[data-profile="ayan"]');
    ayanBtn.click();
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), 'ayan',
      'gate /test/: picking Ayan persists the namespaced choice');
    assert.equal(ayanBtn.getAttribute('aria-pressed'), 'true', 'gate /test/: picked button is pressed');
    assert.equal(everyone.getAttribute('aria-pressed'), 'false', 'gate /test/: previous choice is unpressed');
    assert.equal(dom.window.__gateForward, 'games.html', 'gate /test/: picking Ayan moves forward to games.html');
    assert.equal(d.querySelector('#level-locked').textContent, 'Level: Medium — set for Ayan',
      'gate /test/: picking Ayan shows the fixed level text');
    everyone.click();
    assert.equal(d.querySelector('#level-picker').hidden, false, 'gate /test/: picking Everyone brings the level cards back');
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), 'default',
      'gate /test/: picking Everyone persists the default choice');
    checks++;
    dom.window.close();
  }
  for (const envPath of ['', '/ayan', '/aliya']) {
    const dom = boot('index.html', envPath);
    const picker = dom.window.document.querySelector('#profile-picker');
    assert(picker && picker.hidden === true, `gate ${envPath || '/'}: profile picker stays hidden`);
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), null,
      `gate ${envPath || '/'}: no profile choice is written outside /test/`);
    dom.window.close();
    checks++;
  }

  // The gate level picker: big game-card-style level cards on / and
  // /test/ for the General setup only. Three cards (Easy / Medium /
  // Big), each carrying its number range and a grade hint; the current
  // level is marked and the choice persists under the namespaced key.
  // Tapping a card stores the level and moves forward to games.html
  // at once. The gate is themed from the profile (cars here) and
  // shows the car's art. On /test/ a kid profile hides the cards and
  // shows its level as fixed text; on /ayan/ and /aliya/ there is
  // a splash instead.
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
    assert.equal(d.querySelector('#level-locked').hidden, true, 'gate /: no locked text for the General setup');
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
  for (const [storedProfile, label, levelLabel, theme] of [['ayan', 'Ayan', 'Medium', 'cars'], ['aliya', 'Aliya', 'Easy', 'mermaids']]) {
    const dom = boot('index.html', '/test', '', storedProfile);
    const d = dom.window.document;
    assert.equal(d.querySelector('#level-picker').hidden, true, `gate /test/ ${label}: no level cards`);
    const locked = d.querySelector('#level-locked');
    assert(locked && locked.hidden === false, `gate /test/ ${label}: locked level text is shown`);
    assert.equal(locked.textContent, `Level: ${levelLabel} — set for ${label}`, `gate /test/ ${label}: locked text names the level`);
    assert.equal(d.body.dataset.theme, theme, `gate /test/ ${label}: gate is themed ${theme}`);
    assert.equal(d.querySelector('#gate-splash').hidden, true, `gate /test/ ${label}: no splash on /test/`);
    dom.window.close();
    checks++;
  }
  {
    // Switching profiles on /test/ re-renders the level area: picking
    // Aliya hides the cards and shows the locked text; picking
    // Everyone brings the cards back with the stored level marked.
    const dom = boot('index.html', '/test');
    const d = dom.window.document;
    const picker = d.querySelector('#level-picker');
    assert(picker.hidden === false, 'gate /test/: cards start shown for General');
    d.querySelector('#profile-picker button[data-profile="aliya"]').click();
    assert.equal(picker.hidden, true, 'gate /test/: picking Aliya hides the level cards');
    assert.equal(d.querySelector('#level-locked').textContent, 'Level: Easy — set for Aliya',
      'gate /test/: picking Aliya shows the locked Easy text');
    assert.equal(d.body.dataset.theme, 'mermaids', 'gate /test/: picking Aliya themes the gate mermaids');
    assert.equal(d.querySelector('#gate-art-mermaids').hidden, false, 'gate /test/: picking Aliya shows the mermaid art');
    d.querySelector('#profile-picker button[data-profile="default"]').click();
    assert.equal(picker.hidden, false, 'gate /test/: picking Everyone brings the cards back');
    assert.equal(picker.querySelector('button[data-level="medium"]').getAttribute('aria-pressed'), 'true',
      'gate /test/: cards mark Medium again after switching back');
    assert.equal(d.body.dataset.theme, 'cars', 'gate /test/: back to General themes the gate cars again');
    dom.window.close();
    checks++;
  }
  for (const envPath of ['/ayan', '/aliya']) {
    const dom = boot('index.html', envPath);
    const d = dom.window.document;
    assert.equal(d.querySelector('#level-picker').hidden, true, `gate ${envPath}: no level cards`);
    assert.equal(d.querySelector('#level-locked').hidden, true, `gate ${envPath}: no locked level text either`);
    assert.equal(d.querySelector('#profile-picker').hidden, true, `gate ${envPath}: no profile picker either`);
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

  console.log(`Environments: ${checks} checks passed; Classic E at /, /test/ and /ayan/, Berry Star at /aliya/, no (Test) titles, profiles resolve at first paint, aliya never sees the mode picker, the gate is the level-card picker / kid splash, the game list is games.html, the board is addition-play.html.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
