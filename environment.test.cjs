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
 * even over ?theme=cars. The home page
 * carries a profile picker that renders only under /test/. The home
 * page also carries a level picker — a parent landing gate on / and
 * /test/ for the General setup only, with the current level marked
 * and the choice persisted per environment. On /test/ a kid profile
 * hides the picker and shows its level as fixed text; on /ayan/ and
 * /aliya/ there is nothing at all.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const PAGES = ['index.html', 'addition-quest.html', 'cancellation-quest.html', 'cancellation-garage.html'];
const ENVS = [
  { path: '', mermaid: 'classic-e-mermaid.png', label: 'production', profile: 'default' },
  { path: '/test', mermaid: 'classic-e-mermaid.png', label: 'test', profile: 'default' },
  { path: '/ayan', mermaid: 'classic-e-mermaid.png', label: 'ayan', profile: 'ayan' },
  { path: '/aliya', mermaid: 'berry-star.png', label: 'aliya', profile: 'aliya' },
];

function boot(page, envPath, query = '', storedProfile, storedLevel) {
  const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
  const dom = new JSDOM(html, {
    url: `https://example.test${envPath}/${page}${query}`,
    runScripts: 'dangerously',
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

  // The home-page profile picker renders only under /test/, persists
  // the choice under the namespaced key, and stays hidden elsewhere.
  {
    const dom = boot('index.html', '/test');
    const d = dom.window.document;
    const picker = d.querySelector('#profile-picker');
    assert(picker && picker.hidden === false, 'index /test/: profile picker is shown');
    const labels = [...picker.querySelectorAll('button[data-profile]')].map((b) => b.getAttribute('data-profile'));
    assert.deepEqual(labels, ['ayan', 'aliya', 'default'], 'index /test/: picker offers Ayan / Aliya / Everyone');
    const everyone = picker.querySelector('button[data-profile="default"]');
    assert.equal(everyone.getAttribute('aria-pressed'), 'true', 'index /test/: Everyone is current with no stored choice');
    assert.equal(everyone.textContent, 'Everyone', 'index /test/: third button is labelled Everyone');
    const ayanBtn = picker.querySelector('button[data-profile="ayan"]');
    ayanBtn.click();
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), 'ayan',
      'index /test/: picking Ayan persists the namespaced choice');
    assert.equal(ayanBtn.getAttribute('aria-pressed'), 'true', 'index /test/: picked button is pressed');
    assert.equal(everyone.getAttribute('aria-pressed'), 'false', 'index /test/: previous choice is unpressed');
    assert(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').includes('<script src="profiles.js?v=1" defer></script>'),
      'index: home page loads profiles.js');
    checks++;
    dom.window.close();
  }
  for (const envPath of ['', '/ayan', '/aliya']) {
    const dom = boot('index.html', envPath);
    const picker = dom.window.document.querySelector('#profile-picker');
    assert(picker && picker.hidden === true, `index ${envPath || '/'}: profile picker stays hidden`);
    assert.equal(dom.window.localStorage.getItem('quest-profile:/test/'), null,
      `index ${envPath || '/'}: no profile choice is written outside /test/`);
    dom.window.close();
    checks++;
  }

  // The home-page level picker: a parent landing gate on / and /test/
  // for the General setup only. Three buttons (Easy / Medium / Big),
  // each carrying its number range and a grade hint, so a child who
  // knows their grade can self-select; the current level is marked
  // and the choice persists under the namespaced key. On /test/ a kid
  // profile hides the picker and shows its level as fixed text; on
  // /ayan/ and /aliya/ there is nothing at all.
  {
    const dom = boot('index.html', '');
    const d = dom.window.document;
    const picker = d.querySelector('#level-picker');
    assert(picker && picker.hidden === false, 'index /: level picker is shown');
    const btns = [...picker.querySelectorAll('button[data-level]')];
    assert.deepEqual(btns.map((b) => b.getAttribute('data-level')), ['easy', 'medium', 'big'],
      'index /: picker offers Easy / Medium / Big');
    const text = picker.textContent;
    assert(text.includes('Numbers 2–20') && text.includes('Preschool'), 'index /: Easy carries its range and grade hint');
    assert(text.includes('Numbers 10–50') && text.includes('1st grade'), 'index /: Medium carries its range and grade hint');
    assert(text.includes('Numbers 20–100') && text.includes('2nd grade and up'), 'index /: Big carries its range and grade hint');
    const medium = picker.querySelector('button[data-level="medium"]');
    assert.equal(medium.getAttribute('aria-pressed'), 'true', 'index /: Medium is current with no stored choice');
    const big = picker.querySelector('button[data-level="big"]');
    big.click();
    assert.equal(dom.window.localStorage.getItem('quest-level:/'), 'big', 'index /: picking Big persists the namespaced choice');
    assert.equal(big.getAttribute('aria-pressed'), 'true', 'index /: picked button is pressed');
    assert.equal(medium.getAttribute('aria-pressed'), 'false', 'index /: previous choice is unpressed');
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), null, 'index /: no level choice leaks into /test/');
    assert.equal(d.querySelector('#level-locked').hidden, true, 'index /: no locked text for the General setup');
    checks++;
    dom.window.close();
  }
  {
    // /test/ with a stored Big level marks Big; the picker still shows for General.
    const dom = boot('index.html', '/test', '', undefined, 'big');
    const d = dom.window.document;
    const picker = d.querySelector('#level-picker');
    assert(picker && picker.hidden === false, 'index /test/: level picker is shown for General');
    assert.equal(picker.querySelector('button[data-level="big"]').getAttribute('aria-pressed'), 'true',
      'index /test/: stored Big is marked');
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), 'big', 'index /test/: stored Big stays stored');
    dom.window.close();
    checks++;
  }
  for (const [storedProfile, label, levelLabel] of [['ayan', 'Ayan', 'Medium'], ['aliya', 'Aliya', 'Easy']]) {
    const dom = boot('index.html', '/test', '', storedProfile);
    const d = dom.window.document;
    assert.equal(d.querySelector('#level-picker').hidden, true, `index /test/ ${label}: no level picker`);
    const locked = d.querySelector('#level-locked');
    assert(locked && locked.hidden === false, `index /test/ ${label}: locked level text is shown`);
    assert.equal(locked.textContent, `Level: ${levelLabel} — set for ${label}`, `index /test/ ${label}: locked text names the level`);
    dom.window.close();
    checks++;
  }
  {
    // Switching profiles on /test/ re-renders the level area: picking
    // Aliya hides the picker and shows the locked text; picking
    // Everyone brings the picker back with the stored level marked.
    const dom = boot('index.html', '/test');
    const d = dom.window.document;
    const picker = d.querySelector('#level-picker');
    assert(picker.hidden === false, 'index /test/: picker starts shown for General');
    d.querySelector('#profile-picker button[data-profile="aliya"]').click();
    assert.equal(picker.hidden, true, 'index /test/: picking Aliya hides the level picker');
    assert.equal(d.querySelector('#level-locked').textContent, 'Level: Easy — set for Aliya',
      'index /test/: picking Aliya shows the locked Easy text');
    d.querySelector('#profile-picker button[data-profile="default"]').click();
    assert.equal(picker.hidden, false, 'index /test/: picking Everyone brings the picker back');
    assert.equal(picker.querySelector('button[data-level="medium"]').getAttribute('aria-pressed'), 'true',
      'index /test/: picker marks Medium again after switching back');
    dom.window.close();
    checks++;
  }
  for (const envPath of ['/ayan', '/aliya']) {
    const dom = boot('index.html', envPath);
    const d = dom.window.document;
    assert.equal(d.querySelector('#level-picker').hidden, true, `index ${envPath}: no level picker`);
    assert.equal(d.querySelector('#level-locked').hidden, true, `index ${envPath}: no locked level text either`);
    assert.equal(dom.window.localStorage.getItem('quest-level:/test/'), null, `index ${envPath}: no level choice is written`);
    dom.window.close();
    checks++;
  }

  console.log(`Environments: ${checks} checks passed; Classic E at /, /test/ and /ayan/, Berry Star at /aliya/, no (Test) titles, profiles resolve at first paint, aliya never sees the mode picker, level picker is a parent gate on / and /test/.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
