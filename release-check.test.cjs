/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node release-check.test.cjs
 * Release freshness check (release-check.js): the stale-HTML self-heal,
 * rebuilt around page identity.
 * Pure-logic tests run against fakes (no network, no browser); wiring
 * tests read the canonical quest pages and boot the quest page in jsdom
 * for the version tag. Covers: the reload decision matrix (page identity
 * vs fresh release.json, legacy fallback when the page has no meta tag),
 * environment-scoped storage keys, first-visit stale HTML, environment
 * switching, stale HTML / mixed-version assets, no reload after
 * interaction (including a tap while the fetch is in flight on the
 * landing/game-list/privacy pages), fetch failures never reloading,
 * the no-loop guard, the identity-matches-fetched silence,
 * one-check-at-a-time, the version tag showing the short release SHA,
 * and that game pages load the checker before their game script while
 * navigation pages load it in <head> (the release-sha meta tag itself
 * is stamped in by the deploy assembler, not committed in repo HTML).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const ReleaseCheck = require('./release-check.js');

const root = __dirname;
const OLD_SHA = '1111111111111111111111111111111111111111';
const NEW_SHA = '2222222222222222222222222222222222222222';
// Page -> main script the checker must load before.
const PAGES = [
  { page: 'cancellation-quest.html', mainScript: 'cancellation-quest.js' },
  { page: 'addition-quest.html', mainScript: 'addition-quest.js' },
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
// A checker for one environment, wired like install() wires it.
function makeChecker({ pageSha, fetchedSha, storage, pathname, reloaded = 0, now = 1 }) {
  const checker = ReleaseCheck.createChecker({
    fetchFn: okFetch(fetchedSha),
    storage,
    reloadFn: () => { reloaded.count++; },
    nowFn: () => now,
    pageSha,
    environment: ReleaseCheck.environmentFromPath(pathname || '/'),
  });
  return { checker, reloaded };
}

(async () => {
  let checks = 0;

  // (1) The reload decision matrix, on page identity.
  const R = ReleaseCheck.shouldReload;
  // Identity known: the identity itself proves staleness or freshness.
  assert.equal(R({ pageSha: OLD_SHA, fetchedSha: NEW_SHA, storedSha: null, reloadedForSha: null }), true,
    '(a) stale cached HTML, first visit, no stored SHA: reload');
  assert.equal(R({ pageSha: OLD_SHA, fetchedSha: NEW_SHA, storedSha: OLD_SHA, reloadedForSha: null }), true,
    '(c) stale HTML, stored old SHA: reload');
  assert.equal(R({ pageSha: OLD_SHA, fetchedSha: NEW_SHA, storedSha: NEW_SHA, reloadedForSha: null }), true,
    '(c) stale HTML even when storage already saw the new deploy: reload (mixed-version assets)');
  assert.equal(R({ pageSha: OLD_SHA, fetchedSha: NEW_SHA, storedSha: OLD_SHA, reloadedForSha: NEW_SHA }), false,
    '(e) already reloaded for this fetched SHA: no loop');
  assert.equal(R({ pageSha: NEW_SHA, fetchedSha: NEW_SHA, storedSha: OLD_SHA, reloadedForSha: null }), false,
    '(f) page identity equals fetched SHA: never reload, stale stored SHA notwithstanding');
  assert.equal(R({ pageSha: NEW_SHA, fetchedSha: NEW_SHA, storedSha: null, reloadedForSha: null }), false,
    '(f) identity equals fetched, no stored SHA: never reload');
  assert.equal(R({ pageSha: NEW_SHA, fetchedSha: NEW_SHA, storedSha: NEW_SHA, reloadedForSha: NEW_SHA }), false,
    'identity, stored and reloaded all agree: no reload');
  // Identity unknown (legacy page): fall back to the stored comparison.
  assert.equal(R({ pageSha: null, fetchedSha: NEW_SHA, storedSha: null, reloadedForSha: null }), false,
    '(g) no meta tag, no stored SHA: do nothing');
  assert.equal(R({ pageSha: null, fetchedSha: NEW_SHA, storedSha: OLD_SHA, reloadedForSha: null }), true,
    '(g) no meta tag, stored old SHA vs new fetched: reload (legacy fallback)');
  assert.equal(R({ pageSha: null, fetchedSha: NEW_SHA, storedSha: NEW_SHA, reloadedForSha: null }), false,
    '(g) no meta tag, stored equals fetched: no reload');
  assert.equal(R({ pageSha: null, fetchedSha: NEW_SHA, storedSha: OLD_SHA, reloadedForSha: NEW_SHA }), false,
    '(g) no meta tag, already reloaded for this SHA: no loop');
  // Invalid inputs never reload.
  assert.equal(R({ pageSha: OLD_SHA, fetchedSha: null, storedSha: OLD_SHA, reloadedForSha: null }), false,
    'no fetched SHA: no reload');
  assert.equal(R({ pageSha: OLD_SHA, fetchedSha: 'not-a-sha', storedSha: OLD_SHA, reloadedForSha: null }), false,
    'invalid fetched SHA: no reload');
  assert.equal(R({ pageSha: 'not-a-sha', fetchedSha: NEW_SHA, storedSha: null, reloadedForSha: null }), false,
    'invalid page identity is treated as missing identity: no reload without a stored SHA');
  assert.equal(R({ pageSha: 'not-a-sha', fetchedSha: NEW_SHA, storedSha: OLD_SHA, reloadedForSha: null }), true,
    'invalid page identity falls back to the stored comparison');
  assert.equal(R({}), false, 'empty decision: no reload');
  checks++;

  // (2) environmentFromPath + namespaced storage keys: the shared-key bug.
  assert.equal(ReleaseCheck.environmentFromPath('/'), 'production');
  assert.equal(ReleaseCheck.environmentFromPath(''), 'production');
  assert.equal(ReleaseCheck.environmentFromPath('/cancellation-quest.html'), 'production');
  assert.equal(ReleaseCheck.environmentFromPath('/car-counting-roads/test/cancellation-quest.html'), 'test');
  assert.equal(ReleaseCheck.environmentFromPath('/test/cancellation-quest.html'), 'test');
  // The retired kid environments resolve to production now.
  assert.equal(ReleaseCheck.environmentFromPath('/car-counting-roads/aliya/cancellation-quest.html'), 'production');
  assert.equal(ReleaseCheck.environmentFromPath('/aliya/cancellation-quest.html'), 'production');
  assert.equal(ReleaseCheck.environmentFromPath('/ayan/cancellation-quest.html'), 'production');
  assert.deepEqual(ReleaseCheck.storageKeys('production'), { stored: 'cq-release-sha:production', reloadedFor: 'cq-reloaded-for-sha:production' });
  assert.deepEqual(ReleaseCheck.storageKeys('test'), { stored: 'cq-release-sha:test', reloadedFor: 'cq-reloaded-for-sha:test' });
  assert.deepEqual(ReleaseCheck.storageKeys(ReleaseCheck.environmentFromPath('/aliya/cancellation-quest.html')),
    ReleaseCheck.storageKeys('production'), 'legacy kid paths share the production keys');
  assert.notEqual(ReleaseCheck.storageKeys('test').stored, ReleaseCheck.storageKeys('production').stored,
    'test and production stored keys differ');
  assert.equal(ReleaseCheck.storageKeys('test', true).reloadedFor, 'cq-reloaded-for-sha:test:nav',
    'navigation reloaded-for guard is scoped separately from gameplay');
  assert.equal(ReleaseCheck.storageKeys('test', true).stored, 'cq-release-sha:test',
    'stored SHA key stays per-environment for both page classes');
  // isTestPath keeps its meaning (the /test/ reload-after-interaction
  // branch; the hash no longer consults it).
  assert.equal(ReleaseCheck.isTestPath('/car-counting-roads/test/cancellation-quest.html'), true);
  assert.equal(ReleaseCheck.isTestPath('/car-counting-roads/cancellation-quest.html'), false);
  assert.equal(ReleaseCheck.isTestPath('/car-counting-roads/aliya/cancellation-quest.html'), false);
  assert.equal(ReleaseCheck.isTestPath(''), false);
  for (const p of ['/', '/test/', '/ayan/', '/car-counting-roads/aliya/',
    '/test/index.html', '/games.html', '/aliya/privacy.html',
    '/install.html', '/test/install.html', '/test/install']) {
    assert.equal(ReleaseCheck.isNavigationPath(p), true, `navigation path: ${p}`);
  }
  for (const p of ['/test/cancellation-quest.html', '/addition-quest.html',
    '/free-play.html']) {
    assert.equal(ReleaseCheck.isNavigationPath(p), false, `gameplay path: ${p}`);
  }
  checks++;

  // (3) getPageSha / shortSha: the meta tag is the page's identity.
  function fakeDocWithMeta(content) {
    const meta = content === undefined ? null : { getAttribute: (n) => (n === 'content' ? content : null) };
    return { querySelector: (sel) => (sel === 'meta[name="release-sha"]' ? meta : null) };
  }
  assert.equal(ReleaseCheck.getPageSha(fakeDocWithMeta(NEW_SHA)), NEW_SHA, 'valid meta content is the identity');
  assert.equal(ReleaseCheck.getPageSha(fakeDocWithMeta(NEW_SHA.toUpperCase())), NEW_SHA, 'meta content is normalized to lowercase');
  assert.equal(ReleaseCheck.getPageSha(fakeDocWithMeta(undefined)), null, 'absent meta tag: no identity');
  assert.equal(ReleaseCheck.getPageSha(fakeDocWithMeta('')), null, 'empty meta content: no identity');
  assert.equal(ReleaseCheck.getPageSha(fakeDocWithMeta('v31')), null, 'non-SHA meta content: no identity');
  assert.equal(ReleaseCheck.getPageSha(null), null, 'no document: no identity');
  assert.equal(ReleaseCheck.getPageSha({}), null, 'document without querySelector: no identity');
  assert.equal(ReleaseCheck.shortSha(NEW_SHA), '2222222', 'short SHA is the first 7 chars');
  assert.equal(ReleaseCheck.shortSha(null), null, 'no identity: no short SHA');
  assert.equal(ReleaseCheck.shortSha('v31'), null, 'invalid identity: no short SHA');
  checks++;

  // (4) showVersionTags: every environment, filled with the short
  // embedded release SHA (pathname deliberately not consulted).
  function fakeTagDoc() {
    const tag = { hidden: true, textContent: '', removed: false, removeAttribute(n) { this.removed = n === 'hidden'; this.hidden = false; } };
    return { querySelectorAll: () => [tag], querySelector: () => null, _tag: tag };
  }
  {
    const doc = fakeTagDoc();
    assert.equal(ReleaseCheck.showVersionTags(doc, '/test/cancellation-quest.html', NEW_SHA), 1, 'one tag shown on /test/');
    assert.equal(doc._tag.textContent, '2222222', 'tag shows the short release SHA on /test/');
    assert.equal(doc._tag.removed, true, 'hidden removed on /test/');
  }
  for (const envPath of ['/cancellation-quest.html', '/ayan/cancellation-quest.html',
    '/aliya/cancellation-quest.html']) {
    const doc = fakeTagDoc();
    assert.equal(ReleaseCheck.showVersionTags(doc, envPath, NEW_SHA), 1,
      `one tag shown in ${envPath}`);
    assert.equal(doc._tag.textContent, '2222222', `short embedded SHA in ${envPath}`);
    assert.equal(doc._tag.removed, true, `hidden removed in ${envPath}`);
  }
  {
    // No page identity (legacy page): nothing to show, tag stays
    // hidden with its (empty) repo text in every environment.
    const doc = fakeTagDoc();
    assert.equal(ReleaseCheck.showVersionTags(doc, '/test/cancellation-quest.html', null), 0,
      'no identity: no tag shown');
    assert.equal(doc._tag.textContent, '', 'no identity: tag text stays empty');
    assert.equal(doc._tag.removed, false, 'no identity: hidden kept');
  }
  {
    // Identity read from the document's own meta tag when not passed in.
    const tag = { hidden: true, textContent: '', removeAttribute() { tag.hidden = false; } };
    const doc = {
      querySelectorAll: () => [tag],
      querySelector: () => ({ getAttribute: () => NEW_SHA }),
    };
    assert.equal(ReleaseCheck.showVersionTags(doc, '/test/cancellation-quest.html'), 1, 'tag shown reading meta from the document');
    assert.equal(tag.textContent, '2222222', 'tag text comes from the document meta tag');
  }
  checks++;

  // (5a) Scenario (a): first visit with stale cached HTML — page identity
  // is old, fetched SHA is new, no stored SHA yet → reload once, under
  // the test environment's namespaced keys; the next check never reloads.
  {
    const storage = fakeStorage();
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: OLD_SHA, fetchedSha: NEW_SHA, storage, pathname: '/test/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), true, '(a) stale first visit resolves true');
    assert.equal(reloaded.count, 1, '(a) stale first visit reloads exactly once');
    assert.equal(storage.getItem('cq-release-sha:test'), NEW_SHA, '(a) stored SHA advances under the test key');
    assert.equal(storage.getItem('cq-reloaded-for-sha:test'), NEW_SHA, '(a) reload recorded under the test key');
    assert.equal(storage.getItem('cq-release-sha:production'), null, '(a) production key untouched');
    assert.equal(await checker.check(), false, '(a) post-reload load resolves false');
    assert.equal(reloaded.count, 1, '(a) post-reload load does not reload again');
    checks++;
  }

  // (5b) Scenario (b): switching environments — stored keys from another
  // environment are ignored. A test slice's stale stored SHA must not
  // reload a current production page, and vice versa.
  {
    const storage = fakeStorage({ 'cq-release-sha:test': OLD_SHA, 'cq-reloaded-for-sha:test': NEW_SHA });
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: NEW_SHA, fetchedSha: NEW_SHA, storage, pathname: '/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), false, '(b) current production page ignores test stored SHA');
    assert.equal(reloaded.count, 0, '(b) no reload on the environment switch');
    assert.equal(storage.getItem('cq-release-sha:production'), NEW_SHA, '(b) production stored key set independently');
    assert.equal(storage.getItem('cq-release-sha:test'), OLD_SHA, '(b) test stored key left alone');
    checks++;
  }
  {
    // The mirror: production stored an old SHA, but the test page's
    // identity already matches the test deploy — no reload.
    const storage = fakeStorage({ 'cq-release-sha:production': OLD_SHA });
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: NEW_SHA, fetchedSha: NEW_SHA, storage, pathname: '/test/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), false, '(b) current test page ignores production stored SHA');
    assert.equal(reloaded.count, 0, '(b) mirror: no reload on the environment switch');
    checks++;
  }

  // (5c) Scenario (c): stale HTML / mixed-version assets after a deploy —
  // the page identity differs from the fetched SHA even though storage
  // already saw the new deploy (e.g. another tab loaded fresh) → reload
  // once. This is what the old stored-only comparison could not catch.
  {
    const storage = fakeStorage({ 'cq-release-sha:test': NEW_SHA });
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: OLD_SHA, fetchedSha: NEW_SHA, storage, pathname: '/test/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), true, '(c) stale identity with fresh stored SHA resolves true');
    assert.equal(reloaded.count, 1, '(c) stale identity reloads exactly once');
    assert.equal(await checker.check(), false, '(c) second check for the same fetched SHA never reloads again');
    assert.equal(reloaded.count, 1, '(c) loop guard holds after the reload');
    checks++;
  }

  // (5f) Scenario (f): page identity equals fetched SHA → never reload,
  // even with a stale stored SHA, and the stored key advances.
  {
    const storage = fakeStorage({ 'cq-release-sha:test': OLD_SHA });
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: NEW_SHA, fetchedSha: NEW_SHA, storage, pathname: '/test/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), false, '(f) identity equals fetched resolves false');
    assert.equal(reloaded.count, 0, '(f) never reloads');
    assert.equal(storage.getItem('cq-release-sha:test'), NEW_SHA, '(f) stored SHA advances to the current deploy');
    checks++;
  }

  // (5g) Scenario (g): page has no meta tag (older deployed page) — the
  // legacy fallback. No stored SHA: do nothing but store the fetched SHA.
  // Stored old SHA: reload once, then never again for that SHA.
  {
    const storage = fakeStorage();
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: null, fetchedSha: NEW_SHA, storage, pathname: '/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), false, '(g) legacy first visit resolves false');
    assert.equal(reloaded.count, 0, '(g) legacy first visit never reloads on missing identity alone');
    assert.equal(storage.getItem('cq-release-sha:production'), NEW_SHA, '(g) legacy first visit stores the fetched SHA');
    checks++;
  }
  {
    const storage = fakeStorage({ 'cq-release-sha:production': OLD_SHA });
    const reloaded = { count: 0 };
    const { checker } = makeChecker({ pageSha: null, fetchedSha: NEW_SHA, storage, pathname: '/cancellation-quest.html', reloaded });
    assert.equal(await checker.check(), true, '(g) legacy stale page resolves true');
    assert.equal(reloaded.count, 1, '(g) legacy stale page reloads exactly once');
    assert.equal(await checker.check(), false, '(g) legacy post-reload load resolves false');
    assert.equal(reloaded.count, 1, '(g) legacy loop guard holds');
    checks++;
  }

  // (5e) Scenario (e): every failure mode is silent even with a stale
  // page identity — no reload, no throw, resolves false, storage untouched.
  // A fetch failure must never trigger a reload.
  for (const [label, fetchFn] of [
    ['404', () => Promise.resolve({ ok: false, status: 404 })],
    ['network error', () => Promise.reject(new Error('offline'))],
    ['bad JSON', () => Promise.resolve({ ok: true, json: () => Promise.reject(new Error('bad json')) })],
    ['missing sha', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ environment: 'test' }) })],
    ['empty sha', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ sha: '' }) })],
    ['non-SHA sha', () => Promise.resolve({ ok: true, json: () => Promise.resolve({ sha: 'v31' }) })],
  ]) {
    const storage = fakeStorage({ 'cq-release-sha:test': OLD_SHA });
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn, storage, reloadFn: () => { reloaded++; }, nowFn: () => 1,
      pageSha: OLD_SHA, environment: 'test',
    });
    assert.equal(await checker.check(), false, `(e) ${label}: resolves false despite stale identity`);
    assert.equal(reloaded, 0, `(e) ${label}: never reloads`);
    assert.equal(storage.getItem('cq-release-sha:test'), OLD_SHA, `(e) ${label}: stored SHA untouched`);
    checks++;
  }
  {
    // Fetch failure with no page identity either: still silent.
    const storage = fakeStorage();
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn: () => Promise.reject(new Error('offline')), storage,
      reloadFn: () => { reloaded++; }, nowFn: () => 1, pageSha: null, environment: 'test',
    });
    assert.equal(await checker.check(), false, '(e) no identity + network error: resolves false');
    assert.equal(reloaded, 0, '(e) no identity + network error: never reloads');
    checks++;
  }

  // (6) One check at a time: a second call while the first is in flight
  // reuses the same promise and the same single fetch.
  {
    let fetches = 0;
    let resolveFetch;
    const fetchFn = () => {
      fetches++;
      return new Promise((resolve) => { resolveFetch = () => resolve({ ok: true, json: () => Promise.resolve({ sha: NEW_SHA }) }); });
    };
    const storage = fakeStorage();
    let reloaded = 0;
    const checker = ReleaseCheck.createChecker({
      fetchFn, storage, reloadFn: () => { reloaded++; }, nowFn: () => 2,
      pageSha: OLD_SHA, environment: 'test',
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

  // (7) install() wiring on fakes (scenario d): installs once, reads the
  // page identity from the document meta tag, shows the short-SHA tag on
  // /test/, runs the check on load, never reloads after interaction —
  // and the page self-corrects on its next load (a fresh install reloads).
  {
    const listeners = {};
    const tag = { textContent: '', removeAttribute() { tag.shown = true; }, shown: false };
    const doc = {
      querySelectorAll: () => [tag],
      querySelector: (sel) => (sel === 'meta[name="release-sha"]'
        ? { getAttribute: () => OLD_SHA } : null),
      addEventListener: (type, fn) => { listeners[type] = fn; },
      visibilityState: 'visible',
    };
    const storage = fakeStorage();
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
    assert.equal(tag.textContent, '1111111', 'install fills the tag with the short page SHA');
    assert.equal(tag.shown, true, 'install shows the version tag');
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 1, 'install triggers the stale check on load');
    // A fresh install on a new document where the user taps first:
    // the tap marks interaction, so later visibilitychange / pageshow
    // (persisted) must not reload — the page self-corrects on next load.
    const doc2 = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: (type, fn) => { listeners['doc2:' + type] = fn; },
      visibilityState: 'visible',
    };
    const storage2 = fakeStorage();
    let reloaded2 = 0;
    const win2 = {
      document: doc2,
      location: { pathname: '/test/cancellation-quest.html', reload: () => { reloaded2++; } },
      fetch: okFetch(NEW_SHA),
      sessionStorage: storage2,
      addEventListener: (type, fn) => { listeners['win2:' + type] = fn; },
    };
    assert.equal(ReleaseCheck.install(win2), true, 'second document installs');
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded2, 1, 'second document reloads once on load');
    listeners['doc2:pointerdown']();
    listeners['doc2:visibilitychange']();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded2, 1, '(d) no reload after the player has interacted (visibilitychange)');
    listeners['win2:pageshow']({ persisted: true });
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded2, 1, '(d) no reload after the player has interacted (pageshow persisted)');
    // The self-correction on next load: a fresh document (no interaction
    // yet) with the same stale identity reloads again.
    const doc3 = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: () => {},
      visibilityState: 'visible',
    };
    const storage3 = fakeStorage({ 'cq-release-sha:test': NEW_SHA, 'cq-reloaded-for-sha:test': NEW_SHA });
    let reloaded3 = 0;
    const win3 = {
      document: doc3,
      location: { pathname: '/test/cancellation-quest.html', reload: () => { reloaded3++; } },
      fetch: okFetch(NEW_SHA),
      sessionStorage: storage3,
      addEventListener: () => {},
    };
    assert.equal(ReleaseCheck.install(win3), true, 'third document installs');
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded3, 0, '(d) a reloaded-for SHA is not reloaded again even on a fresh load');
    checks++;
  }

  // (7b) Navigation interaction races: the guard is re-evaluated when
  // the fetch resolves. A parent who opens Parental settings / taps Play /
  // toggles a privacy choice while release.json is in flight is never
  // yanked, in any environment — and the suppressed reload does not
  // consume the reloaded-for guard, so the next fresh load heals.
  for (const pathname of ['/test/', '/test/index.html', '/games.html',
    '/aliya/privacy.html', '/test/install.html']) {
    const listeners = {};
    let resolveFetch;
    const storage = fakeStorage();
    let reloaded = 0;
    const doc = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: (type, fn) => { listeners[type] = fn; },
      visibilityState: 'visible',
    };
    const win = {
      document: doc,
      location: { pathname, reload: () => { reloaded++; } },
      fetch: () => new Promise((resolve) => {
        resolveFetch = () => resolve({ ok: true, json: () => Promise.resolve({ sha: NEW_SHA }) });
      }),
      sessionStorage: storage,
      addEventListener: (type, fn) => { listeners['win:' + type] = fn; },
    };
    assert.equal(ReleaseCheck.install(win), true, `${pathname}: installs`);
    await Promise.resolve(); await Promise.resolve(); // fetch in flight
    listeners.pointerdown(); // Parental settings / Play / privacy choice tap
    resolveFetch();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 0, `${pathname}: tap during fetch suppresses reload`);
    const env = ReleaseCheck.environmentFromPath(pathname);
    assert.equal(storage.getItem(`cq-reloaded-for-sha:${env}`), null,
      `${pathname}: suppressed reload leaves reloaded-for unset`);
    listeners.visibilitychange();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 0, `${pathname}: no later heal after interaction on this load`);
    // Next fresh load of the same stale page (no interaction) heals once.
    const doc2 = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: () => {},
      visibilityState: 'visible',
    };
    const win2 = {
      document: doc2,
      location: { pathname, reload: () => { reloaded++; } },
      fetch: okFetch(NEW_SHA),
      sessionStorage: storage,
      addEventListener: () => {},
    };
    assert.equal(ReleaseCheck.install(win2), true, `${pathname}: fresh load installs`);
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 1, `${pathname}: next fresh load heals exactly once`);
    assert.equal(storage.getItem(`cq-reloaded-for-sha:${env}:nav`), NEW_SHA,
      `${pathname}: heal recorded under the navigation guard`);
    checks++;
  }
  {
    // Cross-class: gameplay already healed to the new SHA in this
    // session (legacy guard set); a stale landing must still heal.
    const storage = fakeStorage({
      'cq-release-sha:test': NEW_SHA, 'cq-reloaded-for-sha:test': NEW_SHA,
    });
    let reloaded = 0;
    const doc = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: () => {},
      visibilityState: 'visible',
    };
    const win = {
      document: doc,
      location: { pathname: '/test/', reload: () => { reloaded++; } },
      fetch: okFetch(NEW_SHA),
      sessionStorage: storage,
      addEventListener: () => {},
    };
    ReleaseCheck.install(win);
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 1, 'gameplay heal does not block stale landing heal');
    checks++;
  }
  {
    // Splash auto-forward / navigation away: pagehide during the fetch
    // suppresses a late reload that could fight the forward.
    const listeners = {};
    let resolveFetch;
    let reloaded = 0;
    const doc = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: (type, fn) => { listeners[type] = fn; },
      visibilityState: 'visible',
    };
    const win = {
      document: doc,
      location: { pathname: '/ayan/', reload: () => { reloaded++; } },
      fetch: () => new Promise((resolve) => {
        resolveFetch = () => resolve({ ok: true, json: () => Promise.resolve({ sha: NEW_SHA }) });
      }),
      sessionStorage: fakeStorage(),
      addEventListener: (type, fn) => { listeners['win:' + type] = fn; },
    };
    ReleaseCheck.install(win);
    await Promise.resolve(); await Promise.resolve();
    listeners['win:pagehide']();
    resolveFetch();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 0, 'pagehide during fetch suppresses late reload');
    // Restored from the back-forward cache, the same page may heal.
    listeners['win:pageshow']({ persisted: true });
    await Promise.resolve(); await Promise.resolve();
    resolveFetch();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 1, 'BFCache restore after pagehide heals once');
    checks++;
  }
  {
    // Gameplay guards: a tap during the in-flight fetch suppresses
    // the reload in production, and /test/ gameplay no longer heals
    // on return to a stale tab after interaction either — that reload
    // restarted the exercise and lost the child's moves.
    const listeners = {};
    let resolveFetch;
    let reloaded = 0;
    const doc = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: (type, fn) => { listeners[type] = fn; },
      visibilityState: 'visible',
    };
    const win = {
      document: doc,
      location: { pathname: '/cancellation-quest.html', reload: () => { reloaded++; } },
      fetch: () => new Promise((resolve) => {
        resolveFetch = () => resolve({ ok: true, json: () => Promise.resolve({ sha: NEW_SHA }) });
      }),
      sessionStorage: fakeStorage(),
      addEventListener: (type, fn) => { listeners['win:' + type] = fn; },
    };
    ReleaseCheck.install(win);
    await Promise.resolve(); await Promise.resolve();
    listeners.pointerdown();
    resolveFetch();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 0, 'production gameplay: tap during fetch suppresses reload');
    checks++;
  }
  {
    const listeners = {};
    let fetchedSha = OLD_SHA; // first check: page is current
    let reloaded = 0;
    const doc = {
      querySelectorAll: () => [],
      querySelector: () => ({ getAttribute: () => OLD_SHA }),
      addEventListener: (type, fn) => { listeners[type] = fn; },
      visibilityState: 'visible',
    };
    const win = {
      document: doc,
      location: { pathname: '/test/cancellation-quest.html', reload: () => { reloaded++; } },
      fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ sha: fetchedSha }) }),
      sessionStorage: fakeStorage(),
      addEventListener: (type, fn) => { listeners['win:' + type] = fn; },
    };
    ReleaseCheck.install(win);
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 0, '/test/ gameplay: current page does not reload');
    listeners.pointerdown();
    fetchedSha = NEW_SHA; // a deploy lands while the tab sits stale
    listeners.visibilitychange();
    await new Promise((r) => setImmediate(r));
    assert.equal(reloaded, 0, '/test/ gameplay: return to stale tab does not reload after interaction');
    checks++;
  }

  // (8) Page wiring: every canonical page loads the checker before its
  // game script, carries exactly one version tag, and the tag is empty in
  // the repo — release-check.js fills it at runtime from the deployed
  // release-sha meta tag (stamped in by the assembler, not committed
  // here). storybook.css carries the tag rule and is pinned at v32
  // everywhere (v31 is gone).
  for (const { page, mainScript } of PAGES) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const checkerAt = html.indexOf('<script src="release-check.js?v=1"');
    assert(checkerAt !== -1, `${page}: loads release-check.js?v=1`);
    const mainAt = html.indexOf(mainScript + '?v=');
    assert(mainAt !== -1, `${page}: loads ${mainScript}`);
    assert(checkerAt < mainAt, `${page}: checker loads before the game script`);
    const tagMatches = [...html.matchAll(/<span class="version-tag" hidden>(.*?)<\/span>/g)];
    assert.equal(tagMatches.length, 1, `${page}: exactly one hidden version tag`);
    assert.equal(tagMatches[0][1], '', `${page}: version tag is empty in the repo (filled at runtime from the release-sha meta)`);
    assert(!html.includes('release-sha'), `${page}: no release-sha meta in the repo HTML (the assembler stamps it in at deploy time)`);
    assert(html.includes('storybook.css?v=32'), `${page}: storybook.css pinned at v32`);
    assert(!html.includes('storybook.css?v=31'), `${page}: no stale storybook v31 pin`);
    checks++;
  }
  // Navigation pages load the checker in <head> — before the body,
  // the splash timer, parent settings, or any tap target exists — so
  // a cached installed landing/game-list/privacy page heals itself
  // instead of reopening stale forever. The commit hash is still
  // filled by brand-footer.js once the tag is parsed. Games/privacy
  // carry zero static tags since the 2026-12-24 dedup: their tag
  // arrives with the footer brand-footer.js injects from its single
  // FOOTER_HTML source (runtime identity proven in
  // brand-footer.test.cjs); index/install keep their static hero tags.
  for (const [page, tags] of [['index.html', 2], ['games.html', 0], ['privacy.html', 0], ['install.html', 1]]) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const checkerAt = html.indexOf('<script src="release-check.js?v=1"></script>');
    assert(checkerAt !== -1, `${page}: loads release-check.js?v=1`);
    assert.equal(html.indexOf('release-check.js', checkerAt + 40), -1,
      `${page}: checker loaded exactly once`);
    assert(checkerAt < html.indexOf('</head>'), `${page}: checker in head, before body`);
    assert(checkerAt < html.indexOf('<script src="brand-footer.js"></script>'),
      `${page}: checker before brand script`);
    const tagMatches = [...html.matchAll(/<span class="version-tag" hidden>(.*?)<\/span>/g)];
    assert.equal(tagMatches.length, tags, `${page}: ${tags} hidden version tag(s)`);
    assert(tagMatches.every((m) => m[1] === ''), `${page}: version tag empty in repo`);
    assert(!html.includes('release-sha'), `${page}: no release-sha meta in repo HTML`);
    assert(html.includes('<script src="brand-footer.js"></script>'),
      `${page}: brand script fills the hash and owns the footer`);
    checks++;
  }
  const brandCss = fs.readFileSync(path.join(root, 'brand-footer.css'), 'utf8');
  assert(brandCss.includes('.version-tag'), 'brand-footer.css styles the version tag');
  assert(brandCss.includes('.version-tag[hidden]'), 'brand-footer.css keeps a hidden tag hidden');
  checks++;

  // (9) The real quest page in jsdom: the tag starts hidden and empty;
  // with the assembler's meta tag present (injected here to simulate a
  // deployed page), showVersionTags fills it with the short embedded
  // SHA and reveals it in every environment — /test/, production,
  // the retired /ayan/ and /aliya/ paths alike (production now).
  {
    const html = fs.readFileSync(path.join(root, 'cancellation-quest.html'), 'utf8');
    const testDom = new JSDOM(html, { url: 'https://example.test/test/cancellation-quest.html', runScripts: 'dangerously' });
    const testDoc = testDom.window.document;
    const tag = testDoc.querySelector('.version-tag');
    assert(tag, 'quest page has a version tag in the DOM');
    assert.equal(tag.hasAttribute('hidden'), true, 'tag starts hidden');
    assert.equal(tag.textContent, '', 'tag starts empty in the repo HTML');
    assert.equal(ReleaseCheck.getPageSha(testDoc), null, 'repo page carries no release-sha meta (assembler adds it)');
    const meta = testDoc.createElement('meta');
    meta.setAttribute('name', 'release-sha');
    meta.setAttribute('content', NEW_SHA);
    testDoc.head.appendChild(meta);
    assert.equal(ReleaseCheck.getPageSha(testDoc), NEW_SHA, 'injected meta tag is read as the page identity');
    assert.equal(ReleaseCheck.showVersionTags(testDoc, '/test/cancellation-quest.html'), 1);
    assert.equal(tag.textContent, '2222222', 'tag shows the short release SHA on /test/');
    assert.equal(tag.hasAttribute('hidden'), false, 'tag revealed on /test/');
    testDom.window.close();
    for (const envPath of ['/cancellation-quest.html', '/ayan/cancellation-quest.html',
      '/aliya/cancellation-quest.html']) {
      const dom = new JSDOM(html, { url: 'https://example.test' + envPath, runScripts: 'dangerously' });
      const doc = dom.window.document;
      const meta2 = doc.createElement('meta');
      meta2.setAttribute('name', 'release-sha');
      meta2.setAttribute('content', NEW_SHA);
      doc.head.appendChild(meta2);
      assert.equal(ReleaseCheck.showVersionTags(doc, envPath), 1,
        `tag shown in ${envPath}`);
      assert.equal(doc.querySelector('.version-tag').textContent, '2222222',
        `embedded short SHA in ${envPath}`);
      assert.equal(doc.querySelector('.version-tag').hasAttribute('hidden'), false,
        `tag revealed in ${envPath}`);
      dom.window.close();
    }
    // No valid identity: tag stays hidden everywhere.
    const bareDom = new JSDOM(html, { url: 'https://example.test/cancellation-quest.html', runScripts: 'dangerously' });
    assert.equal(ReleaseCheck.showVersionTags(bareDom.window.document, '/cancellation-quest.html'), 0,
      'no meta: nothing shown');
    assert.equal(bareDom.window.document.querySelector('.version-tag').hasAttribute('hidden'), true,
      'no meta: tag stays hidden');
    bareDom.window.close();
    checks++;
  }

  // (10) Option G offline keeper: kill switch, registration
  // bootstrap, and the fail-closed self-test, all on fakes.
  {
    const { webcrypto } = require('node:crypto');
    const assetBytes = Buffer.from('keeper asset bytes');
    const assetHash = require('node:crypto').createHash('sha256')
      .update(assetBytes).digest('hex').slice(0, 12);
    const assetUrl = 'release-check.js?h=' + assetHash;
    function keeperRig(over) {
      over = over || {};
      const state = { registered: 0, unregistered: 0, deleted: [], fetches: [] };
      const reg = { unregister: () => { state.unregistered++; return Promise.resolve(true); } };
      const swFake = {
        controller: over.controlled === false ? null : { scriptURL: 'sw.js' },
        register: over.register || (() => { state.registered++; return Promise.resolve(reg); }),
        getRegistration: () => Promise.resolve(reg),
      };
      const cachesFake = {
        keys: () => Promise.resolve(['mathachoo-shell:test:' + NEW_SHA, 'unrelated-cache']),
        delete: (k) => { state.deleted.push(k); return Promise.resolve(true); },
      };
      const docFake = {
        querySelectorAll: () => [{
          getAttribute: (n) => (n === 'src' ? (over.assetUrl || assetUrl) : null),
        }],
      };
      const fetchFn = over.fetchFn || ((url) => {
        state.fetches.push(url);
        if (url.startsWith('__offline_probe__')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(over.probe || { sha: NEW_SHA, sealed: true }) });
        }
        return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(assetBytes) });
      });
      const keeper = ReleaseCheck.createOfflineKeeper({
        fetchFn, serviceWorker: swFake, cachesObj: cachesFake,
        subtle: webcrypto.subtle, doc: docFake, nowFn: () => 7, timeoutMs: 500,
      });
      return { keeper, state };
    }
    // Verified: probe SHA matches release.json, asset bytes hash
    // to the page's ?h= — the keeper stays.
    {
      const { keeper, state } = keeperRig();
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'verified',
        'keeper: matching probe + asset hash verifies');
      assert.equal(state.registered, 1, 'keeper: registered sw.js once');
      assert.equal(state.unregistered, 0, 'keeper: verified keeper is not unregistered');
      checks++;
    }
    // Probe SHA mismatch: feature absent — unregister + delete
    // sealed caches only.
    {
      const { keeper, state } = keeperRig({ probe: { sha: OLD_SHA, sealed: true } });
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'absent',
        'keeper: probe SHA mismatch reads as feature absent');
      assert.equal(state.unregistered, 1, 'keeper: mismatch unregisters');
      assert.deepEqual(state.deleted, ['mathachoo-shell:test:' + NEW_SHA],
        'keeper: mismatch deletes only sealed caches');
      checks++;
    }
    // Asset hash mismatch: same fail-closed path.
    {
      const { keeper, state } = keeperRig({ assetUrl: 'release-check.js?h=000000000000' });
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'absent',
        'keeper: asset hash mismatch reads as feature absent');
      assert.equal(state.unregistered, 1, 'keeper: hash mismatch unregisters');
      checks++;
    }
    // Probe unreachable (offline / 404): absent, never a hang.
    {
      const { keeper, state } = keeperRig({
        fetchFn: () => Promise.reject(new Error('offline')),
      });
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'absent',
        'keeper: probe failure reads as feature absent');
      assert.equal(state.unregistered, 1, 'keeper: probe failure unregisters');
      checks++;
    }
    // Unsealed probe answer: absent.
    {
      const { keeper } = keeperRig({ probe: { sha: NEW_SHA, sealed: false } });
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'absent',
        'keeper: unsealed build reads as feature absent');
      checks++;
    }
    // Kill switch: consulted BEFORE registering — register is
    // never called, the worker is unregistered, caches deleted.
    {
      const { keeper, state } = keeperRig();
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA, kill: true }), 'killed',
        'keeper: kill payload applies the kill switch');
      assert.equal(state.registered, 0, 'keeper: kill state is consulted before registering');
      assert.equal(state.unregistered, 1, 'keeper: kill unregisters');
      assert.deepEqual(state.deleted, ['mathachoo-shell:test:' + NEW_SHA],
        'keeper: kill deletes the sealed caches');
      checks++;
    }
    // Not yet controlled (first load, worker still sealing):
    // deferred — neither verified nor torn down.
    {
      const { keeper, state } = keeperRig({ controlled: false });
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'deferred',
        'keeper: an uncontrolled page defers the verdict');
      assert.equal(state.unregistered, 0, 'keeper: deferral never unregisters');
      checks++;
    }
    // No serviceWorker support: unsupported, nothing happens.
    {
      const keeper = ReleaseCheck.createOfflineKeeper({ fetchFn: () => Promise.reject(new Error('x')) });
      assert.equal(await keeper.handleRelease({ sha: NEW_SHA }), 'unsupported',
        'keeper: no serviceWorker API is a silent no-op');
      checks++;
    }
  }

  console.log(`Release check passed: ${checks} cases — identity decision matrix, env-scoped keys, meta identity, short embedded-SHA tag in every environment, stale first visit / env switch / mixed assets / identity-match / legacy fallback, silent failures, single-flight, install + navigation interaction/pagehide races + gameplay guards, head wiring on navigation pages, jsdom tag, Option G keeper (kill switch, verified / mismatch / unsealed / probe-failure fail-closed, deferral).`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
