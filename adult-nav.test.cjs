'use strict';
/* Adult navigation: Privacy | Parental settings as one quiet family,
 * actual settings only on the opening screen before Play, guidance
 * everywhere after, nondestructive privacy overlay from the single
 * privacy.html source, and one inviting themed Back. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { installVirtualTime } = require('./quest-test-harness.cjs');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const tick = () => new Promise((resolve) => setImmediate(resolve));

const GUIDANCE_PAGES = ['games.html', 'addition-quest.html',
  'cancellation-quest.html', 'free-play.html'];

/* Static family: same grouped markup, same order, everywhere. */
for (const page of ['index.html', ...GUIDANCE_PAGES]) {
  const html = read(page);
  const family = html.match(/<span class="adult-links">([\s\S]*?)<\/span><\/span>/);
  ok(family, page + ': adult-links group present');
  ok(family[1].indexOf('>Privacy</a>') !== -1 &&
     family[1].indexOf('adult-divider') > family[1].indexOf('>Privacy</a>') &&
     family[1].indexOf('>Parental settings</button>') >
       family[1].indexOf('adult-divider'),
     page + ': Privacy | Parental settings, in that order');
  ok(!html.includes('Privacy notice'), page + ': Privacy label, not notice');
  ok(!html.includes('For grown-ups'), page + ': no For grown-ups label');
  ok(html.includes('adult-nav.css') && html.includes('adult-nav.js'),
     page + ': shared adult-nav assets');
  ok(html.includes('telemetry-ui.js'),
     page + ': statistics choice can bind in the overlay');
}
ok(read('index.html').includes('data-adult-settings="actual"'),
   'index: Parental settings is the actual configuration');
for (const page of GUIDANCE_PAGES)
  ok(read(page).includes('data-adult-settings="guidance"'),
     page + ': Parental settings is guidance only');
ok(read('index.html').includes(
  '<span class="parent-settings-title">Parental settings</span>'),
  'index: disclosure renamed Parental settings');
/* Install is a parent-facing utility, deliberately outside the pair:
 * it keeps its standalone Privacy link and loads no telemetry, so an
 * overlay there could not offer a working statistics choice. */
ok(!read('install.html').includes('adult-links') &&
   read('install.html').includes('href="privacy.html?return=install.html">Privacy</a>'),
   'install: standalone Privacy link retained, no adult pair');

/* CSS contract: one class styles both links identically; the Back
 * control is dimensional, breathing and shine are bounded and
 * reduced-motion safe, and the shine travels right-to-left. */
const css = read('adult-nav.css');
ok(/\.adult-link \{[^}]*min-height: 44px/.test(css),
   'css: adult links have 44px touch targets');
ok(/\.adult-divider \{[^}]*width: 1px/.test(css),
   'css: subtle vertical divider');
ok(css.includes('#gate .parent-settings:not([open]) { display: none; }'),
   'css: no redundant settings entry below Play');
ok(/\.adult-back \{[^}]*min-height: 76px[^}]*border: 3px solid #315f88[^}]*background: #fff[^}]*box-shadow: 0 5px 0 #66777d/.test(css),
   'css: Back reuses Play dimensional treatment, inverted (white face, world-colour border)');
ok(css.includes('animation: adult-back-breathe 2.2s ease-in-out 3'),
   'css: Back breathing is bounded');
ok(css.includes('animation: adult-back-shine 3.4s ease-in-out 2') &&
   /@keyframes adult-back-shine \{\s*0%, 55% \{ transform: translateX\(120%\); \}\s*85%, 100% \{ transform: translateX\(-120%\); \}/.test(css),
   'css: Back shine is bounded and reversed');
ok(/@media \(prefers-reduced-motion: reduce\) \{\s*\.adult-back, \.adult-back::after \{ animation: none; \}/.test(css),
   'css: Back respects reduced motion');
ok(/\.adult-back:focus-visible,\s*\.adult-overlay-content \.adult-back:focus-visible,\s*body:has\(> main:not\(\.page\)\) \.privacy-return\.adult-back:focus-visible \{\s*outline: 3px solid #294b58; outline-offset: 3px;\s*\}/.test(css) &&
   !css.includes('outline-offset: -10px'),
   'css: Back keyboard focus matches Play focus style, no inset second ring');
ok(/\.adult-overlay-loading \{ min-height: calc\(100dvh - 174px\); \}/.test(css),
   'css: privacy loading card opens at final height, no jump');
/* Backdrop consistency with the answer keypad (keypad-modal.css):
 * the same navy veil and 10px blur on the shared overlay backdrop,
 * which serves both Privacy and Parental settings guidance; the
 * card itself is never blurred. */
ok(/\.adult-overlay::backdrop \{\s*background: rgba\(20, 40, 70, 0\.47\);\s*-webkit-backdrop-filter: blur\(10px\);\s*backdrop-filter: blur\(10px\);\s*\}/.test(css),
   'css: overlay backdrop matches keypad veil + 10px blur with iOS prefix');
ok(!css.includes('rgba(35, 63, 84, .48)'),
   'css: old unblurred overlay backdrop retired');
ok(!/(^|[^-])\bfilter:\s*blur/.test(css),
   'css: overlay card itself never blurred');
/* Card edge: no drop shadow at all — ledge, offset soft and
 * symmetric soft shadows all rendered as sharp square tabs
 * behind the rounded corners over the blurred backdrop (device
 * + headless bisect). Only a 1px outline ring in the universal
 * tap-edge ink, which follows the radius exactly. */
const cardShadow = (/\.adult-overlay-card \{[^}]*box-shadow: ([^;]+);/
  .exec(css) || [])[1];
ok(cardShadow === '0 0 0 1px rgba(35, 63, 84, .28)',
   'css: overlay card shadow is only the outline ring');
ok(read('adult-nav.js').includes("dialog.setAttribute('tabindex', '-1')") &&
   read('adult-nav.js').includes('dialog.focus();') && !read('adult-nav.js').includes('back.focus()'),
   'js: overlay focuses dialog on open, Back rests like Play with no ring');

function boot(page, urlPath, seed) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  let vt = null;
  const dom = new JSDOM(
    require('./scripts/assemble-pages.cjs').themeResolverInline(
      read(page), __dirname), {
    url: 'https://example.test' + urlPath,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(window) {
      vt = installVirtualTime(window);
      window.HTMLElement.prototype.scrollIntoView = function () {};
      if (seed) seed(window);
    },
  });
  dom.window.__vt = vt;
  return dom;
}
function stubTelemetry(window) {
  const calls = [];
  let optedOut = false;
  const subscribers = [];
  window.MathachooTelemetry = {
    snapshot: () => ({
      preferenceOptedOut: optedOut, storageReadable: true,
      sessionOnly: false, privacySignalBlocks: false,
      collectionHeldForNotice: false, policyState: 'on',
      privacySignal: false, storedPreference: optedOut ? '1' : '0',
    }),
    setOptOut: (value) => {
      calls.push(value); optedOut = value;
      subscribers.forEach((fn) => fn());
      return true;
    },
    subscribe: (fn) => subscribers.push(fn),
  };
  return calls;
}
function loadAdultNav(dom, fetchImpl) {
  const { window } = dom;
  window.fetch = fetchImpl || (() => Promise.resolve({
    ok: true, text: () => Promise.resolve(read('privacy.html')),
  }));
  window.eval(read('telemetry-ui.js'));
  window.eval(read('theme-bundle-cars.js'));
  window.eval(read('theme-bundle-mermaids.js'));
  window.eval(read('theme-bundle-shared.js'));
  window.eval(read('theme-runtime.js'));
  window.eval(read('adult-nav.js'));
}

async function main() {
  /* Guidance on game selection: exact wording, no route onward,
   * Back restores focus. */
  {
    const dom = boot('games.html', '/games.html', (window) => {
      window.localStorage.setItem('quest-config:/:default',
        JSON.stringify({ theme: 'cars' }));
    });
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom);
    const button = d.querySelector('[data-adult-settings]');
    button.focus();
    button.click();
    const dialog = d.querySelector('.adult-overlay');
    ok(dialog && dialog.hasAttribute('open'), 'games: guidance opens');
    ok(d.querySelector('#adult-overlay-heading').textContent ===
       'Parental settings', 'games: exact guidance heading');
    ok(d.querySelector('.adult-guidance-body').textContent ===
       'Close Mathachoo! completely, then reopen it. ' +
       'Select Parental settings before pressing Play.',
       'games: exact guidance body');
    ok(!dialog.querySelector('a[href]'),
       'games: guidance has no clickable route to settings');
    const back = dialog.querySelector('.adult-back');
    ok(back.textContent.includes('Back') &&
       back.querySelector('.adult-back-arrow') &&
       back.querySelector('.adult-back-art svg use'),
       'games: Back has arrow, label and car artwork');
    ok(d.activeElement === dialog && dialog.getAttribute('tabindex') === '-1',
       'games: dialog focused on open, Back rests ring-free like Play');
    ok(dialog.querySelector('.adult-back--bottom').hidden,
       'games: guidance shows a single Back');
    back.click();
    await tick(); await tick();
    ok(!dialog.hasAttribute('open'), 'games: Back closes guidance');
    ok(d.activeElement === button, 'games: focus restored to opener');
    /* Browser Back closes a reopened overlay without leaving. */
    button.click();
    ok(dialog.hasAttribute('open'), 'games: guidance reopens');
    window.history.back();
    await tick(); await tick();
    ok(!dialog.hasAttribute('open'),
       'games: browser Back closes guidance in place');
    ok(window.location.pathname === '/games.html',
       'games: browser Back did not leave the page');
    /* Pointer/touch activation (click detail >= 1): close must not
     * restore focus to the opener — iOS paints a persistent
     * :focus-visible outline on programmatic focus after a tap. */
    const tap = (el) => el.dispatchEvent(new window.MouseEvent(
      'click', { bubbles: true, detail: 1 }));
    tap(button);
    ok(dialog.hasAttribute('open'), 'games: tap reopens guidance');
    tap(back);
    await tick(); await tick();
    ok(!dialog.hasAttribute('open') && d.activeElement !== button,
       'games: tap-open + Back leaves no focus outline on opener');
    const privacy = d.querySelector('[data-adult-privacy]');
    tap(privacy);
    await tick(); await tick();
    ok(dialog.hasAttribute('open'), 'games: tap opens privacy');
    dialog.dispatchEvent(new window.Event('cancel'));
    await tick(); await tick();
    ok(!dialog.hasAttribute('open') && d.activeElement !== privacy,
       'games: tap-open + Escape leaves no focus outline on opener');
    dom.window.close();
  }

  /* Privacy overlay on Solve: single-source content, working
   * statistics choice, bottom Back, state behind untouched,
   * Escape closes. */
  {
    const dom = boot('addition-quest.html',
      '/addition-quest.html?theme=cars');
    const { window } = dom;
    const d = window.document;
    const calls = stubTelemetry(window);
    loadAdultNav(dom);
    const marker = d.createElement('div');
    marker.id = 'exercise-marker';
    marker.dataset.operands = '27+48';
    marker.textContent = 'unfinished exercise';
    d.body.appendChild(marker);
    d.querySelector('[data-adult-privacy]').click();
    await tick(); await tick();
    const dialog = d.querySelector('.adult-overlay');
    ok(dialog.hasAttribute('open'), 'solve: privacy overlay opens');
    ok(d.querySelector('#adult-overlay-heading').textContent ===
       'Mathachoo! Privacy', 'solve: privacy heading from source');
    ok(dialog.textContent.includes('What is counted') &&
       dialog.textContent.includes('Your choice'),
       'solve: complete notice in overlay');
    ok(!dialog.querySelector('[data-privacy-return]'),
       'solve: standalone return links stripped from overlay');
    ok(![...dialog.querySelectorAll('a[href]')].some((a) =>
       /index\.html|parental/i.test(a.getAttribute('href'))),
       'solve: no route from privacy to configuration');
    ok(!dialog.querySelector('a[href^="tel:"], a[href^="mailto:"]'),
       'solve: contact links render as text in the overlay');
    const box = dialog.querySelector('[data-analytics-sharing]');
    ok(box && box.checked, 'solve: statistics choice rendered on');
    box.checked = false;
    box.dispatchEvent(new window.Event('change'));
    assert.deepEqual(calls, [true], 'solve: opt-out reaches telemetry');
    checks++;
    ok(dialog.querySelector('[data-analytics-note]').textContent
       .includes('off'), 'solve: opt-out note updates');
    const backs = dialog.querySelectorAll('.adult-back');
    ok(backs.length === 2 && !backs[1].hidden,
       'solve: equally recognizable Back at the bottom');
    dialog.dispatchEvent(new window.Event('cancel'));
    await tick(); await tick();
    ok(!dialog.hasAttribute('open'), 'solve: Escape closes overlay');
    ok(d.querySelector('#exercise-marker').dataset.operands === '27+48',
       'solve: exercise behind overlay untouched');
    dom.window.close();
  }

  /* Fetch failure: safe fallback to the standalone notice with the
   * page's own allowlisted return destination. */
  {
    const dom = boot('free-play.html', '/free-play.html');
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom, () => Promise.reject(new Error('offline')));
    d.querySelector('[data-adult-privacy]').click();
    await tick(); await tick();
    const link = d.querySelector('.adult-overlay-content a[href]');
    ok(link && link.getAttribute('href') ===
       'privacy.html?return=games.html',
       'explore: fetch failure falls back to standalone privacy');
    ok(d.querySelector('.adult-back--bottom').hidden,
       'explore: short error card keeps the bottom Back hidden');
    dom.window.close();
  }

  /* Privacy loading state: exactly one Back while the notice is
   * in flight (the bottom Back used to show on the short loading
   * card, then jump below the fold), the bottom Back appears only
   * once the notice has rendered, and a repeat open paints the
   * cached notice synchronously with no loading state at all. */
  {
    const dom = boot('games.html', '/games.html');
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    let fetches = 0;
    let resolveFetch;
    loadAdultNav(dom, () => {
      fetches++;
      return new Promise((resolve) => { resolveFetch = resolve; });
    });
    const privacy = d.querySelector('[data-adult-privacy]');
    privacy.click();
    const dialog = d.querySelector('.adult-overlay');
    ok(dialog.hasAttribute('open') &&
       d.querySelector('.adult-overlay-loading'),
       'loading: overlay opens on the loading line');
    const backs = dialog.querySelectorAll('.adult-back');
    ok(backs.length === 2 && backs[1].hidden &&
       [...backs].filter((b) => !b.hidden).length === 1,
       'loading: exactly one Back while the notice loads');
    resolveFetch({
      ok: true, text: () => Promise.resolve(read('privacy.html')),
    });
    await tick(); await tick();
    ok(!d.querySelector('.adult-overlay-loading') &&
       d.querySelector('#adult-overlay-heading').textContent ===
         'Mathachoo! Privacy',
       'loading: notice replaces the loading line');
    ok(!backs[1].hidden,
       'loading: bottom Back appears after the notice renders');
    backs[0].click();
    await tick(); await tick();
    ok(!dialog.hasAttribute('open'), 'loading: Back closes');
    /* Repeat open: synchronous paint, no loading flash, no refetch,
     * and the per-render handling (return links stripped, contact
     * links as text, statistics choice bound) still applies. */
    privacy.click();
    ok(dialog.hasAttribute('open') &&
       !d.querySelector('.adult-overlay-loading') &&
       d.querySelector('#adult-overlay-heading').textContent ===
         'Mathachoo! Privacy',
       'repeat: cached notice paints synchronously, no loading state');
    ok(fetches === 1, 'repeat: no second fetch');
    ok(!backs[1].hidden, 'repeat: bottom Back shown with the notice');
    ok(!dialog.querySelector('[data-privacy-return]') &&
       !dialog.querySelector('a[href^="tel:"], a[href^="mailto:"]') &&
       dialog.querySelector('[data-analytics-sharing]'),
       'repeat: sanitize, contact text and choice binding re-applied');
    backs[1].click();
    await tick(); await tick();
    ok(!dialog.hasAttribute('open'), 'repeat: bottom Back closes');
    dom.window.close();
  }

  /* Opening screen before Play: actual settings; Privacy overlay
   * preserves the open disclosure. */
  {
    const dom = boot('index.html', '/index.html');
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom);
    const button = d.querySelector('[data-adult-settings]');
    button.click();
    const settings = d.querySelector('.parent-settings');
    ok(settings.open, 'gate: Parental settings opens actual settings');
    ok(button.getAttribute('aria-expanded') === 'true',
       'gate: aria-expanded reflects open settings');
    ok(!d.querySelector('.adult-overlay'),
       'gate: actual settings is not the guidance overlay');
    d.querySelector('[data-adult-privacy]').click();
    await tick(); await tick();
    ok(d.querySelector('.adult-overlay').hasAttribute('open'),
       'gate: privacy overlay opens over settings');
    d.querySelector('.adult-overlay .adult-back').click();
    await tick(); await tick();
    ok(settings.open, 'gate: settings still open after privacy Back');
    dom.window.close();
  }

  /* The entry marker never locks the opening screen: a parent who
   * reaches it (reopen, restore, install chain closed by replace)
   * always gets actual settings. */
  {
    const dom = boot('index.html', '/index.html', (window) => {
      window.sessionStorage.setItem('mathachoo:entered:/', '1');
    });
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom);
    d.querySelector('[data-adult-settings]').click();
    ok(d.querySelector('.parent-settings').open &&
       !d.querySelector('.adult-overlay'),
       'gate with entry marker: actual settings, never locked');
    dom.window.close();
  }

  /* Entry-marker bounce: a fresh navigation to a post-Play page
   * without the marker returns to the opening screen; reload,
   * history traversal and entered sessions never bounce. */
  {
    const dom = boot('games.html', '/games.html');
    const { window } = dom;
    stubTelemetry(window);
    loadAdultNav(dom);
    const nav = window.MathachooAdultNav;
    const setType = (type) => {
      window.performance.getEntriesByType = () => [{ type }];
    };
    setType('navigate');
    ok(nav.bounceIfNotEntered() === true,
       'bounce: fresh arrival without marker returns to opening');
    nav.markEntered();
    ok(nav.bounceIfNotEntered() === false,
       'bounce: entered session stays in gameplay');
    window.sessionStorage.removeItem('mathachoo:entered:/');
    setType('reload');
    ok(nav.bounceIfNotEntered() === false,
       'bounce: reload (release-check heal) never bounces');
    setType('back_forward');
    ok(nav.bounceIfNotEntered() === false,
       'bounce: history traversal never bounces');
    dom.window.close();
  }

  /* Quest Preview state links are direct entry, like the inverse
   * preview: quest-preview-early.js runs ahead of adult-nav on the
   * Solve pages and exposes a fully validated spec, and a fresh
   * arrival carrying one never bounces. An invalid fragment
   * validates to no spec and bounces exactly as before. */
  {
    const dom = boot('addition-quest.html',
      '/test/addition-quest.html#v=1&kind=power&op=add');
    const { window } = dom;
    stubTelemetry(window);
    window.eval(read('quest-preview-early.js'));
    ok(window.QuestPreviewEarly.spec &&
       window.QuestPreviewEarly.spec.kind === 'power',
       'preview bounce: early parser exposes the valid spec');
    loadAdultNav(dom);
    const nav = window.MathachooAdultNav;
    window.performance.getEntriesByType = () => [{ type: 'navigate' }];
    ok(nav.bounceIfNotEntered() === false,
       'preview bounce: fresh arrival with a valid preview link stays');
    dom.window.close();
  }
  {
    const dom = boot('addition-quest.html',
      '/test/addition-quest.html#v=1&kind=power&op=add&bogus=1');
    const { window } = dom;
    stubTelemetry(window);
    window.eval(read('quest-preview-early.js'));
    ok(window.QuestPreviewEarly.spec === null,
       'preview bounce: invalid fragment yields no spec');
    loadAdultNav(dom);
    const nav = window.MathachooAdultNav;
    window.performance.getEntriesByType = () => [{ type: 'navigate' }];
    ok(nav.bounceIfNotEntered() === true,
       'preview bounce: invalid fragment still bounces to the gate');
    dom.window.close();
  }

  /* The retired /aliya/ path renders the general gate: no splash,
   * no auto-forward race. A parent has unlimited time; adult
   * navigation never forwards; Play forwards and marks the session
   * under the production environment key. Back artwork is Classic E
   * (Berry Star is gone). */
  {
    const dom = boot('index.html', '/aliya/index.html');
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom);
    ok(d.querySelector('#gate-splash').hidden === true,
       'legacy /aliya/: splash never shows');
    ok(d.querySelector('#gate-header').hidden === false,
       'legacy /aliya/: gate header shows');
    ok(d.querySelector('#gate-start-wrap').hidden === false,
       'legacy /aliya/: Play button shows');
    await window.__vt.advance(10000);
    ok(window.__gateForward === undefined,
       'legacy /aliya/: gate does not auto-forward');
    d.querySelector('[data-adult-settings]').click();
    ok(window.__gateForward === undefined &&
       d.querySelector('.parent-settings').open,
       'legacy /aliya/: Parental settings opens actual settings, no forward');
    d.querySelector('[data-adult-settings]').click();
    d.querySelector('[data-adult-privacy]').click();
    await tick(); await tick();
    ok(window.__gateForward === undefined &&
       d.querySelector('.adult-overlay').hasAttribute('open'),
       'legacy /aliya/: Privacy overlay opens, no forward');
    d.querySelector('.adult-overlay .adult-back').click();
    await tick(); await tick();
    ok(window.__gateForward === undefined,
       'legacy /aliya/: Back from privacy does not forward');
    const backArt = d.querySelector('.adult-overlay .adult-back-art');
    ok(backArt && !backArt.querySelector('use') && !backArt.querySelector('img') &&
       !d.querySelector('.adult-overlay').innerHTML.includes('berry-star'),
       'legacy /aliya/: no configuration, so the Back carries no world artwork (no silent cars default), no Berry Star');
    /* No configuration: Play is disabled — the gate asks for a
     * world in Parental Settings first and never serves one by
     * default (theme-consistency redesign). */
    ok(d.querySelector('#gate-start').disabled,
       'legacy /aliya/: Play is disabled until a world is chosen');
    d.querySelector('#gate-start').click();
    ok(window.__gateForward === undefined,
       'legacy /aliya/: unconfigured Play does not forward');
    dom.window.close();
  }
  {
    /* Configured device at the retired path: Play forwards and
     * marks the session under the production environment key. */
    const dom = boot('index.html', '/aliya/index.html', (window) => {
      window.localStorage.setItem('quest-config:/:default',
        JSON.stringify({ theme: 'cars' }));
    });
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom);
    d.querySelector('#gate-start').click();
    ok(window.__gateForward === 'games.html',
       'legacy /aliya/: configured Play forwards to game selection');
    ok(window.sessionStorage.getItem(
       'mathachoo:entered:/') === '1',
       'legacy /aliya/: Play sets the production entry marker');
    dom.window.close();
  }

  /* Standalone privacy: same Back top and bottom, allowlisted
   * return preserved, themed artwork. */
  {
    const dom = boot('privacy.html', '/privacy.html?return=games.html',
      (window) => {
        window.localStorage.setItem('quest-config:/:default',
          JSON.stringify({ theme: 'mermaids' }));
      });
    const { window } = dom;
    const d = window.document;
    stubTelemetry(window);
    loadAdultNav(dom);
    const returns = d.querySelectorAll('[data-privacy-return]');
    ok(returns.length === 2, 'privacy: top and bottom returns');
    ok([...returns].every((a) =>
       a.classList.contains('adult-back') &&
       a.getAttribute('href') === 'games.html' &&
       a.textContent.includes('Back')),
       'privacy: both returns are the inviting Back to games');
    ok(returns[0].querySelector('.adult-back-art img')
       .getAttribute('src').includes('classic-e-mermaid.png'),
       'privacy: Back artwork follows the saved world');
    dom.window.close();
  }

  /* Install chain replaces, never pushes, so Back cannot walk
   * from gameplay to the opening screen. */
  ok(read('install.js').includes("win.location.replace(playLink"),
     'install: Play replaces the install page in history');
  ok(read('adult-nav.js').includes("'.parent-install-link a'"),
     'gate: settings install link replaces in history');
  ok(/\.top-nav-unit \{ flex-wrap: wrap/.test(read('adult-nav.css')) &&
     /\.adult-links \{[^}]*flex-wrap: wrap/.test(read('adult-nav.css')),
     'css: enlarged text wraps the adult family, never off-screen');

  /* Top-nav layout has ONE owner: adult-nav.css (the sheet every
   * top-nav page loads last). The base layout rules moved here from
   * storybook.css unchanged; storybook keeps only its landmark
   * rules scoped by :has(> .top-nav). In adult-nav.css the moved
   * base rules precede the wrap overrides above, so the overrides
   * keep winning exactly as the later sheet won before. */
  {
    const adult = read('adult-nav.css');
    const story = read('storybook.css');
    ok(/\.top-nav \{[^}]*justify-content: flex-start/.test(adult) &&
       /\.top-nav \{[^}]*env\(safe-area-inset-top\)/.test(adult),
       'adult-nav.css: owns the .top-nav layout bar');
    ok(/\.top-home \{[^}]*min-height: 40px/.test(adult) &&
       /\.top-home-badge \{/.test(adult) &&
       /\.top-privacy \{[^}]*text-decoration: underline/.test(adult) &&
       /\.top-nav \.sound-nav \{/.test(adult) &&
       /body\[data-theme="mermaids"\] \.top-home \{/.test(adult) &&
       /@media \(max-width: 360px\) \{\s*\.top-home \{ font-size: 13px; \}/.test(adult),
       'adult-nav.css: owns top-home / top-privacy / sound-nav / mermaids / 360px rules');
    ok(adult.indexOf('.top-nav {') !== -1 &&
       adult.indexOf('.top-nav {') < adult.indexOf('.top-nav { flex-wrap: wrap;'),
       'adult-nav.css: base .top-nav precedes the wrap override in the same sheet');
    ok(!/\.top-nav \{/.test(story) && !/\.top-home \{/.test(story) &&
       !/\.top-home-badge \{/.test(story) && !/\.top-privacy \{/.test(story) &&
       !/\.top-nav \.sound-nav/.test(story),
       'storybook.css: no top-nav layout rules left (single owner)');
    ok(story.includes('body:has(> .top-nav) .page .landmark'),
       'storybook.css: landmark rules scoped by the top nav stay put');
  }

  console.log('Adult navigation passed: quiet Privacy | Parental ' +
    'settings family, actual settings on the opening screen, exact ' +
    'guidance after, single-source privacy overlay with working ' +
    'choice, themed Back, gate without auto-forward (' +
    checks + ' checks).');
}

main().catch((error) => { console.error(error); process.exit(1); });
