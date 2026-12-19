/* Mathachoo! install page: capability-first native prompt with a
 * single-use held event, manual device steps as the always-useful
 * fallback, standalone arrival state, in-slice relative links, and
 * the landing Grown-ups invitation. The page must stay a beautiful
 * sibling of the gate (brand hero, world artwork, harmony tokens,
 * raised tap grammar) and must never manufacture installability:
 * no service worker, no tracking, no settings writes. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Install = require('./install.js');
const ReleaseCheck = require('./release-check.js');

const root = __dirname;
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

function fixture(outcome = 'accepted', fail = false) {
  let state;
  let calls = 0;
  let prevented = 0;
  const controller = Install.createController((s) => { state = s; });
  return {
    controller,
    state: () => state,
    calls: () => calls,
    prevented: () => prevented,
    event: {
      preventDefault() { prevented++; },
      async prompt() { calls++; if (fail) throw new Error('unavailable'); },
      userChoice: Promise.resolve({ outcome }),
    },
  };
}

async function main() {
  /* Native offer: may arrive late, prompts only on explicit tap,
   * exactly once even under double taps, and acceptance is never
   * reported as installed/launched. */
  {
    const f = fixture();
    f.controller.refresh();
    assert.equal(f.state().native, false, 'no offer yet: manual fallback state');
    f.controller.offer(f.event);
    assert.equal(f.prevented(), 1, 'offer suppresses the browser mini-infobar');
    assert.equal(f.state().native, true, 'late offer upgrades to the native button');
    await Promise.all([f.controller.prompt(), f.controller.prompt()]);
    assert.equal(f.calls(), 1, 'held event is single-use under double taps');
    assert.equal(f.state().native, false, 'consumed offer leaves no tappable prompt');
    assert.equal(f.state().accepted, true, 'acceptance is recorded as accepted');
    assert.equal(f.state().installed, false, 'acceptance never claims installed');
    assert.match(f.state().status, /accepted/, 'acceptance copy says accepted');
    await f.controller.prompt();
    assert.equal(f.calls(), 1, 'no second prompt after acceptance');
    checks++;
  }

  /* Dismissal and rejection both return to the manual fallback with
   * Play untouched; busy is visible while the prompt is in flight. */
  {
    const dismissed = fixture('dismissed');
    dismissed.controller.offer(dismissed.event);
    await dismissed.controller.prompt();
    assert.equal(dismissed.state().busy, false, 'dismissal clears busy');
    assert.equal(dismissed.state().accepted, false, 'dismissal is not acceptance');
    assert.match(dismissed.state().status, /steps below/, 'dismissal points at manual steps');

    const rejected = fixture('accepted', true);
    rejected.controller.offer(rejected.event);
    await rejected.controller.prompt();
    assert.equal(rejected.state().busy, false, 'rejection clears busy');
    assert.match(rejected.state().status, /unavailable/, 'rejection explains unavailability');
    checks++;
  }

  /* Standalone suppresses the native button entirely; an offer that
   * arrives while standalone/installed is not held. */
  {
    const f = fixture();
    f.controller.setActive(true);
    f.controller.offer(f.event);
    assert.equal(f.state().native, false, 'standalone: no native button');
    await f.controller.prompt();
    assert.equal(f.calls(), 0, 'standalone: prompt never fires');
    assert.equal(f.state().active, true, 'standalone arrival state');
    checks++;
  }

  /* appinstalled wins over a still-pending prompt outcome. */
  {
    const f = fixture();
    f.controller.offer(f.event);
    const pending = f.controller.prompt();
    f.controller.installed();
    await pending;
    assert.equal(f.state().installed, true, 'appinstalled is authoritative');
    assert.match(f.state().status, /was added/, 'installed copy');
    checks++;
  }

  /* Platform hints pick wording only: iPhone, desktop-mode iPad,
   * Mac Safari, and everything else (incl. Mac Chrome). */
  {
    assert.equal(Install.platformHint({ userAgent: 'iPhone Safari' }), 'ios');
    assert.equal(Install.platformHint({ platform: 'MacIntel', maxTouchPoints: 5 }), 'ios',
      'desktop-mode iPad follows the iOS flow');
    assert.equal(Install.platformHint({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit Safari/605',
    }), 'mac');
    assert.equal(Install.platformHint({
      userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit Chrome/126 Safari/537',
    }), 'other', 'Mac Chrome is not Mac Safari');
    assert.equal(Install.platformHint({ userAgent: 'Android Chrome' }), 'other');
    assert.equal(Install.platformHint({}), 'other');
    assert.equal(Install.platformHint(null), 'other');
    checks++;
  }

  /* Manual step copy covers each platform's real route. */
  {
    const text = (hint) => Install.STEPS[hint].flat().join(' ');
    assert.match(text('ios'), /Share/);
    assert.match(text('ios'), /Add to Home Screen/);
    assert.match(text('ios'), /Open as Web App/);
    assert.match(text('ios'), /Safari first/);
    assert.match(text('mac'), /Add to Dock/);
    assert.match(text('other'), /Install app or Add to Home Screen/);
    assert.match(text('other'), /regular browser/);
    checks++;
  }

  /* Standalone detection: Apple flag, display modes, missing and
   * throwing APIs all fail safe to "not known standalone". */
  {
    assert.equal(Install.isStandalone({ navigator: { standalone: true } }), true);
    assert.equal(Install.isStandalone({
      navigator: {}, matchMedia: (q) => ({ matches: q.includes('standalone') }),
    }), true);
    assert.equal(Install.isStandalone({
      navigator: {}, matchMedia: (q) => ({ matches: q.includes('fullscreen') }),
    }), true);
    assert.equal(Install.isStandalone({ navigator: {} }), false);
    assert.equal(Install.isStandalone({
      navigator: {}, matchMedia: () => { throw new Error('nope'); },
    }), false);
    assert.equal(Install.isStandalone(null), false);
    checks++;
  }

  /* Page wiring: branded first impression in the gate's language,
   * same manifest/icons/Apple metadata as the landing, harmony
   * final in the cascade, checker in head, Play always present,
   * and none of the forbidden machinery. */
  {
    const html = read('install.html');
    ok(html.includes('<title>Install Mathachoo!</title>'), 'install: title');
    ok(html.includes('<link rel="manifest" href="./site.webmanifest?v=2">'),
      'install: same manifest as landing');
    ok(html.includes('<link rel="apple-touch-icon" href="./apple-touch-icon.png" sizes="180x180">'),
      'install: Apple touch icon preserved');
    ok(html.includes('<link rel="icon" href="./favicon.ico"'), 'install: favicon preserved');
    ok(html.includes('<meta name="apple-mobile-web-app-title" content="Mathachoo!">'),
      'install: installed-app title');
    ok(html.includes('<span class="brand-sr-only">Mathachoo!</span>')
      && html.includes('class="brand-mark brand-mark--hero" src="mathachoo-brand.svg"'),
      'install: brand hero with accessible name, like the gate');
    assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 1,
      'install: one mark per screen (hero, no footer repeat)');
    ok(html.includes('<span class="version-tag" hidden></span>'),
      'install: commit hash beneath the hero mark');
    ok(!html.includes('<footer class="brand-footer">'), 'install: no duplicated footer');
    ok(html.includes('id="install-art-cars"') && html.includes('id="install-art-mermaids"'),
      'install: gate artwork for both worlds');
    ok(html.includes('<button type="button" class="install-primary" id="install-button" hidden>'),
      'install: native button starts hidden until a real offer exists');
    ok(html.includes('<a class="install-play" href="./">'),
      'install: Play routes to the same-slice landing');
    ok(html.includes('href="privacy.html"'), 'install: privacy notice in top nav');
    ok(html.includes('Installation is optional'), 'install: optional-install reassurance');
    const head = html.slice(0, html.indexOf('</head>'));
    ok(head.indexOf('release-check.js?v=1') !== -1, 'install: release checker in head');
    ok(head.lastIndexOf('rel="stylesheet"') === head.indexOf('mathachoo-harmony.css') - 23,
      'install: harmony is the final stylesheet');
    ok(head.indexOf('install.css') < head.indexOf('mathachoo-harmony.css'),
      'install: page sheet loads before harmony tokens');
    ok(!html.includes('serviceWorker'), 'install: no service worker manufactured');
    ok(!html.includes('telemetry'), 'install: no tracking added');
    ok(!html.includes('mathachoo.com'), 'install: no absolute domain links (slice-relative)');
    ok(!html.includes('release-sha'), 'install: no committed release identity meta');
    ok(html.includes('<script src="install.js" defer></script>'), 'install: controller script');
    ok(html.includes('<script src="brand-footer.js"></script>'), 'install: hash filler');
    checks++;
  }

  /* Manifest identity is untouched: installing from any slice keeps
   * the established name, relative start URL/scope and +1s icons. */
  {
    const manifest = JSON.parse(read('site.webmanifest'));
    assert.equal(manifest.name, 'Mathachoo!');
    assert.equal(manifest.short_name, 'Mathachoo!');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
    assert.deepEqual(manifest.icons.map((i) => i.src),
      ['./app-icon-192.png', './app-icon-512.png', './app-icon-maskable-512.png']);
    ok(!('id' in manifest), 'manifest: no id override (identity preserved)');
    checks++;
  }

  /* Every relative destination stays inside its own slice,
   * including the GitHub Pages base path. */
  for (const slice of ['/', '/test/', '/ayan/', '/aliya/', '/car-counting-roads/test/']) {
    const page = new URL(slice + 'install.html', 'https://example.invalid');
    assert.equal(new URL('./', page).pathname, slice, `Play stays in ${slice}`);
    assert.equal(new URL('./site.webmanifest', page).pathname,
      slice + 'site.webmanifest', `manifest stays in ${slice}`);
    assert.equal(new URL('privacy.html', page).pathname,
      slice + 'privacy.html', `privacy stays in ${slice}`);
  }
  checks++;

  /* Release freshness: install is a navigation page (strict
   * interaction guard) in both spellings; gameplay is not. */
  {
    for (const p of ['/install.html', '/test/install.html', '/aliya/install.html',
      '/car-counting-roads/test/install.html', '/test/install']) {
      assert.equal(ReleaseCheck.isNavigationPath(p), true, `navigation path: ${p}`);
    }
    assert.equal(ReleaseCheck.isNavigationPath('/test/free-play.html'), false);
    checks++;
  }

  /* Landing invitation: one quiet link inside the Grown-ups
   * disclosure only (so the kid splash timer/click-forward, which
   * ignores clicks inside Grown-ups, can never fight it), hidden
   * once running as the installed app. */
  {
    const index = read('index.html');
    const detailsAt = index.indexOf('<details class="parent-settings">');
    const linkAt = index.indexOf('<p class="parent-install-link"><a href="install.html">Install Mathachoo!</a>');
    const detailsEnd = index.indexOf('</details>');
    ok(detailsAt !== -1 && linkAt > detailsAt && linkAt < detailsEnd,
      'index: install link lives inside Grown-ups');
    assert.equal((index.match(/href="install\.html"/g) || []).length, 1,
      'index: exactly one install link, none child-facing');
    ok(index.includes('settings.contains(event.target)'),
      'index: splash click-forward ignores Grown-ups clicks (link navigation safe)');
    const worlds = read('counting-worlds.css');
    ok(worlds.includes('@media (display-mode:standalone),(display-mode:fullscreen){.parent-install-link{display:none}}'),
      'index: install link hidden in standalone display modes');
    ok(read('parent-settings.js').includes("root.navigator.standalone === true"),
      'index: install link hidden under Apple standalone');
    for (const page of ['games.html', 'addition-quest.html', 'cancellation-quest.html',
      'free-play.html']) {
      ok(!read(page).includes('install.html'), `${page}: no install prompt in gameplay/chooser`);
    }
    checks++;
  }

  /* Harmony scope covers the install page in both worlds, so the
   * page wears the unified colours rather than its own palette. */
  {
    const harmony = read('mathachoo-harmony.css');
    ok(harmony.includes('body:has(> :is(#gate,#games,#install), > .page .stacked-garages)'),
      'harmony: install shares the token scope');
    ok(harmony.includes('body[data-theme="mermaids"]:has(> :is(#gate,#games,#install)'),
      'harmony: mermaids berry applies on install');
    const css = read('install.css');
    ok(css.includes('var(--mh-action') && css.includes('var(--mh-paper')
      && css.includes('var(--tap-shadow)'),
      'install.css: paints from harmony tokens + shared tap grammar');
    ok(!/#245c49|#243247|#f8fafc/i.test(css),
      'install.css: reference generic slate/green palette discarded');
    ok(css.includes('@media (prefers-reduced-motion: reduce)'),
      'install.css: reduced motion respected');
    ok(css.includes(':focus-visible'), 'install.css: visible focus');
    checks++;
  }

  console.log(`Install passed: ${checks} cases — native single-use prompt (late offer, acceptance, dismissal, rejection, appinstalled), standalone arrival, platform hints and manual steps, branded in-slice page wiring, manifest identity, navigation classification, quiet Grown-ups link.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
