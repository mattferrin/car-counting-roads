/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node release-check.test.cjs
 * Release freshness check (release-check.js): the stale-HTML self-heal.
 * Pure-logic tests run against fakes (no network, no browser); wiring
 * tests read the four canonical pages and boot the quest page in jsdom
 * for the version tag. Covers: the reload decision matrix, the no-loop
 * guard, first-visit / same-SHA / fetch-failure silence, one-check-at-a-
 * time, the /test/-only version tag, and that every page loads the
 * checker before its game script with a version tag matching its main
 * script's ?v=N.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ReleaseCheck = require('./release-check.js');

const root = __dirname;
const OLD_SHA = '1111111111111111111111111111111111111111';
const NEW_SHA = '2222222222222222222222222222222222222222';
// Page -> main script whose ?v=N the footer version tag must match.
const PAGES = [
  { page: 'cancellation-quest.html', mainScript: 'cancellation-quest.js' },
  { page: 'addition-quest.html', mainScript: 'addition-quest.js' },
  { page: 'cancellation-garage.html', mainScript: 'cancellation-garage.js' },
  { page: 'index.html', mainScript: 'game.js' },
];

function fakeStorage(initial) {
  const data = Object.assign({}, initial || {});
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    _data: data,
  };
}
function okFetch(sha) {
  return (url, opts) => {
    assert.ok(url.startsWith('release.json?_='), `fetch URL is cache-busted release.json, got ${url}`);
    assert.equal(opts && opts.cache, 'no-store', 'fetch bypasses the browser cache');
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ sha }) });
  };
}

(async () => {
  let checks = 0;

  // (1) The reload decision matrix.
  assert.equal(ReleaseCheck.shouldReload(null, NEW_SHA, null), false, 'first visit: no stored SHA, no reload');
  assert.equal(ReleaseCheck.shouldReload('', NEW_SHA, null), false, 'empty stored SHA, no reload');
  assert.equal(ReleaseCheck.shouldReload(OLD_SHA, null, null), false, 'no fetched SHA, no reload');
  assert.equal(ReleaseCheck.shouldReload(OLD_SHA, OLD_SHA, null), false, 'same SHA, no reload');
  assert.equal(ReleaseCheck.shouldReload(OLD_SHA, NEW_SHA, null), true, 'different SHA, reload');
  assert.equal(ReleaseCheck.shouldReload(OLD_SHA, NEW_SHA, NEW_SHA), false, 'already reloaded for this SHA, no loop');
  assert.equal(ReleaseCheck.shouldReload(NEW_SHA, NEW_SHA, NEW_SHA), false, 'stored and reloaded agree, no reload');
  checks++;

  // (2) isTestPath: the /test/ branch, same pattern as the /aliya/ branch.
  assert.equal(ReleaseCheck.isTestPath('/car-counting-roads/test/cancellation-quest.html'), true);
  assert.equal(ReleaseCheck.isTestPath('/car-counting-roads/cancellation-quest.html'), false);
  assert.equal(ReleaseCheck.isTestPath('/car-counting-roads/aliya/cancellation-quest.html'), false);
  assert.equal(ReleaseCheck.isTestPath(''), false);
  checks++;

  // (3) showVersionTags: /test/ only, counted.
  function fakeDoc(hidden) {
    const tag = { hidden, removed: false, removeAttribute(n) { this.removed = n === 'hidden'; this.hidden = false; } };
    return { querySelectorAll: () => [tag], _tag: tag };
  }
  const testDoc = fakeDoc(true);
  assert.equal(ReleaseCheck.showVersionTags(testDoc, '/test/cancellation-quest.html'), 1, 'one tag shown on /test/');
  assert.equal(testDoc._tag.removed, true, 'hidden removed on /test/');
  const prodDoc = fakeDoc(true);
  assert.equal(ReleaseCheck.showVersionTags(prodDoc, '/cancellation-quest.html'), 0, 'no tag shown on production');
  assert.equal(prodDoc._tag.removed, false, 'hidden kept on production');
  checks++;

  // (4) First visit: store the SHA, no reload.
  {
    const storage = fakeStorage();
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn: okFetch(NEW_SHA), storage, reloadFn: () => { reloaded++; }, nowFn: () => 123,
    });
    assert.equal(await checker.check(), false, 'first visit resolves false');
    assert.equal(reloaded, 0, 'first visit never reloads');
    assert.equal(storage.getItem('cq-release-sha'), NEW_SHA, 'first visit stores the SHA');
    checks++;
  }

  // (5) Stale page: stored old SHA, server names new — exactly one
  // reload, then the same checker with the same server SHA never reloads
  // again (the loop guard, end to end across two loads).
  {
    const storage = fakeStorage({ 'cq-release-sha': OLD_SHA });
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn: okFetch(NEW_SHA), storage, reloadFn: () => { reloaded++; }, nowFn: () => 456,
    });
    assert.equal(await checker.check(), true, 'stale page resolves true');
    assert.equal(reloaded, 1, 'stale page reloads exactly once');
    assert.equal(storage.getItem('cq-release-sha'), NEW_SHA, 'stored SHA advances to the new deploy');
    assert.equal(storage.getItem('cq-reloaded-for-sha'), NEW_SHA, 'reload recorded for the new SHA');
    assert.equal(await checker.check(), false, 'post-reload load resolves false');
    assert.equal(reloaded, 1, 'post-reload load does not reload again');
    checks++;
  }

  // (6) Same SHA on a return visit: no reload.
  {
    const storage = fakeStorage({ 'cq-release-sha': NEW_SHA });
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn: okFetch(NEW_SHA), storage, reloadFn: () => { reloaded++; }, nowFn: () => 789,
    });
    assert.equal(await checker.check(), false, 'same SHA resolves false');
    assert.equal(reloaded, 0, 'same SHA never reloads');
    checks++;
  }

  // (7) Every failure mode is silent: no reload, no throw, resolves false.
  for (const [label, fetchFn] of [
    ['404', () => Promise.resolve({ ok: false, status: 404 })],
    ['network error', () => Promise.reject(new Error('offline'))],
    ['bad JSON', () => Promise.resolve({ ok: true, json: () => Promise.reject(new Error('bad json')) })],
    ['missing sha', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ environment: 'test' }) })],
    ['empty sha', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ sha: '' }) })],
  ]) {
    const storage = fakeStorage({ 'cq-release-sha': OLD_SHA });
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn, storage, reloadFn: () => { reloaded++; }, nowFn: () => 1,
    });
    assert.equal(await checker.check(), false, `${label}: resolves false`);
    assert.equal(reloaded, 0, `${label}: never reloads`);
    assert.equal(storage.getItem('cq-release-sha'), OLD_SHA, `${label}: stored SHA untouched`);
    checks++;
  }

  // (8) One check at a time: a second call while the first is in flight
  // reuses the same promise and the same single fetch.
  {
    let fetches = 0;
    let resolveFetch;
    const fetchFn = () => {
      fetches++;
      return new Promise((resolve) => { resolveFetch = () => resolve({ ok: true, json: () => Promise.resolve({ sha: NEW_SHA }) }); });
    };
    const storage = fakeStorage({ 'cq-release-sha': OLD_SHA });
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn, storage, reloadFn: () => { reloaded++; }, nowFn: () => 2,
    });
    const first = checker.check();
    const second = checker.check();
    assert.equal(first, second, 'concurrent check returns the same promise');
    await Promise.resolve();
    await Promise.resolve(); // the fetch fires on a microtask, not synchronously
    assert.equal(fetches, 1, 'concurrent check fetches once');
    resolveFetch();
    assert.equal(await first, true, 'in-flight check still resolves true');
    assert.equal(reloaded, 1, 'in-flight check reloads once');
    checks++;
  }

  // (9) install() wiring on fakes: installs once, shows the tag on
  // /test/, runs the check on load, never reloads after interaction.
  {
    const listeners = {};
    const tag = { removeAttribute() { tag.shown = true; }, shown: false };
    const doc = {
      querySelectorAll: () => [tag],
      addEventListener: (type, fn) => { listeners[type] = fn; },
      visibilityState: 'visible',
    };
    const storage = fakeStorage({ 'cq-release-sha': OLD_SHA });
    let reloaded = 0;
    const win = {
      document: doc,
      location: { pathname: '/car-counting-roads/test/cancellation-quest.html', reload: () => { reloaded++; } },
      fetch: okFetch(NEW_SHA),
      sessionStorage: storage,
      addEventListener: (type, fn) => { listeners['win:' + type] = fn; },
    };
    assert.equal(ReleaseCheck.install(win), true, 'first install runs');
    assert.equal(ReleaseCheck.install(win), false, 'second install is a no-op');
    assert.equal(tag.shown, true, 'install shows the version tag on /test/');
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 1, 'install triggers the stale check on load');
    // A fresh install on a new document where the user taps first:
    // the tap marks interaction, so a later visibilitychange must not reload.
    const doc2 = {
      querySelectorAll: () => [],
      addEventListener: (type, fn) => { listeners['doc2:' + type] = fn; },
      visibilityState: 'visible',
    };
    const storage2 = fakeStorage({ 'cq-release-sha': OLD_SHA });
    let reloaded2 = 0;
    const win2 = {
      document: doc2,
      location: { pathname: '/test/cancellation-quest.html', reload: () => { reloaded2++; } },
      fetch: okFetch(NEW_SHA),
      sessionStorage: storage2,
      addEventListener: () => {},
    };
    assert.equal(ReleaseCheck.install(win2), true, 'second document installs');
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded2, 1, 'second document reloads once on load');
    listeners['doc2:pointerdown']();
    listeners['doc2:visibilitychange']();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded2, 1, 'no reload after the player has interacted');
    checks++;
  }

  // (10) Page wiring: every canonical page loads the checker before its
  // game script, carries exactly one version tag, and the tag matches
  // that page's main script ?v=N. storybook.css carries the tag rule and
  // is pinned at v32 everywhere (v31 is gone).
  for (const { page, mainScript } of PAGES) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const checkerAt = html.indexOf('<script src="release-check.js?v=1"');
    assert(checkerAt !== -1, `${page}: loads release-check.js?v=1`);
    const mainAt = html.indexOf(mainScript + '?v=');
    assert(mainAt !== -1, `${page}: loads ${mainScript}`);
    assert(checkerAt < mainAt, `${page}: checker loads before the game script`);
    const tagMatches = [...html.matchAll(/<span class="version-tag" hidden>(v\d+)<\/span>/g)];
    assert.equal(tagMatches.length, 1, `${page}: exactly one hidden version tag`);
    const mainVersion = html.match(new RegExp(mainScript.replace('.', '\\.') + '\\?v=(\\d+)'))[1];
    assert.equal(tagMatches[0][1], 'v' + mainVersion,
      `${page}: version tag v${mainVersion} matches ${mainScript}`);
    assert(html.includes('storybook.css?v=32'), `${page}: storybook.css pinned at v32`);
    assert(!html.includes('storybook.css?v=31'), `${page}: no stale storybook v31 pin`);
    checks++;
  }
  const storybook = fs.readFileSync(path.join(root, 'storybook.css'), 'utf8');
  assert(storybook.includes('.version-tag'), 'storybook.css styles the version tag');
  assert(storybook.includes('.version-tag[hidden]'), 'storybook.css keeps a hidden tag hidden');
  checks++;

  // (11) The real quest page in jsdom: the tag starts hidden and
  // showVersionTags reveals it under /test/ but not under /.
  {
    const html = fs.readFileSync(path.join(root, 'cancellation-quest.html'), 'utf8');
    const testDom = new JSDOM(html, { url: 'https://example.test/test/cancellation-quest.html', runScripts: 'dangerously' });
    const testDoc = testDom.window.document;
    const tag = testDoc.querySelector('.version-tag');
    assert(tag, 'quest page has a version tag in the DOM');
    assert.equal(tag.hasAttribute('hidden'), true, 'tag starts hidden');
    assert.equal(tag.textContent, 'v31', 'quest tag reads v31');
    assert.equal(ReleaseCheck.showVersionTags(testDoc, '/test/cancellation-quest.html'), 1);
    assert.equal(tag.hasAttribute('hidden'), false, 'tag revealed on /test/');
    testDom.window.close();
    const prodDom = new JSDOM(html, { url: 'https://example.test/cancellation-quest.html', runScripts: 'dangerously' });
    const prodDoc = prodDom.window.document;
    assert.equal(ReleaseCheck.showVersionTags(prodDoc, '/cancellation-quest.html'), 0);
    assert.equal(prodDoc.querySelector('.version-tag').hasAttribute('hidden'), true, 'tag stays hidden on /');
    prodDom.window.close();
    checks++;
  }

  console.log(`Release check passed: ${checks} cases — reload decision, /test/ tag, first-visit / stale / same-SHA, silent failures, single-flight, install + no-reload-after-interaction, page wiring, jsdom tag.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
