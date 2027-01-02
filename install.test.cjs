/* Mathachoo! install page: capability-first native prompt with a
 * single-use held event, manual device steps as the always-useful
 * fallback, standalone arrival state, in-slice relative links, and
 * the landing Parental settings invitation. The page must stay a beautiful
 * sibling of the gate (brand hero, van + mermaid together,
 * neutral whole-app harmony tokens,
 * raised tap grammar) and must never manufacture installability:
 * no service worker registered by the page itself (the Option G
 * offline keeper is the release-check bootstrap's, recorded in
 * install.js), no tracking, no settings writes. */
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
    assert.match(f.state().status, /Accepted/, 'acceptance copy says accepted');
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
    assert.match(rejected.state().status, /didn’t work/, 'rejection explains failure plainly');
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
    assert.equal(f.state().status, '', 'installed copy lives in heading/intro, not status');
    checks++;
  }

  /* Platform hints pick wording only: iPhone and iPad Safari are
   * separate flows (only iPad has View More), desktop-mode iPad,
   * Mac Safari, Amazon Silk (Fire tablets), and everything else
   * (incl. Mac Chrome). */
  {
    assert.equal(Install.platformHint({ userAgent: 'iPhone Safari' }), 'iphone');
    assert.equal(Install.platformHint({ userAgent: 'iPod touch Safari' }), 'iphone');
    assert.equal(Install.platformHint({ userAgent: 'iPad Safari' }), 'ipad');
    assert.equal(Install.platformHint({ platform: 'MacIntel', maxTouchPoints: 5 }), 'ipad',
      'desktop-mode iPad follows the iPad flow');
    assert.equal(Install.platformHint({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit Safari/605',
    }), 'mac');
    assert.equal(Install.platformHint({
      userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit Chrome/126 Safari/537',
    }), 'other', 'Mac Chrome is not Mac Safari');
    assert.equal(Install.platformHint({ userAgent: 'Android Chrome' }), 'other');
    assert.equal(Install.platformHint({
      userAgent: 'Mozilla/5.0 (Linux; Android 11; KFTRWI) AppleWebKit/537.36 '
        + '(KHTML, like Gecko) Silk/113.3.1 like Chrome/113.0.5672.76 Safari/537.36',
    }), 'silk', 'Amazon Silk on a Fire tablet gets its own shortcut flow');
    assert.equal(Install.platformHint({}), 'other');
    assert.equal(Install.platformHint(null), 'other');
    checks++;
  }

  /* Manual step copy covers each platform's real route with exact
   * menu labels; troubleshooting stays out of the numbered flow. */
  {
    const text = (hint) => Install.STEPS[hint].flat().join(' ');
    assert.match(text('iphone'), /… then Share/);
    assert.match(text('iphone'), /Add to Home Screen/);
    assert.match(text('iphone'), /Leave Open as Web App on, then tap Add/);
    assert.ok(!text('iphone').includes('View More'),
      'iPhone steps never mention View More (that is iPad)');
    assert.match(text('ipad'), /View More, then Add to Home Screen/);
    assert.match(text('ipad'), /Open as Web App/);
    assert.match(Install.TROUBLE.iphone, /Edit Actions/);
    assert.match(Install.TROUBLE.iphone, /in Safari/);
    assert.match(text('mac'), /File → Add to Dock/);
    assert.match(text('silk'), /Add to Home Screen/);
    assert.equal(Install.STEPS.silk[1][0], 'Tap Add to Home Screen',
      'silk step 2 is the exact label confirmed on the Fire tablet menu');
    assert.equal(Install.STEPS.silk[1][1], '',
      'silk step 2 carries no alternate label (the menu offers only this one)');
    assert.ok(!text('silk').includes('Install app'),
      'silk steps never say Install app — Silk does not offer it');
    assert.match(Install.TROUBLE.silk, /shortcut, not an app/);
    assert.match(Install.TROUBLE.silk, /App Pinning/);
    assert.match(Install.TROUBLE.silk, /Amazon Kids profile/);
    assert.match(Install.COPY.inviteSilk.intro, /shortcut on Fire tablets/);
    assert.match(Install.COPY.inviteSilk.intro, /like any page, toolbar and tabs included/,
      'silk intro states the confirmed launch: an ordinary Silk window');
    assert.ok(!Install.COPY.inviteSilk.intro.includes('no browser bars'),
      'silk invite never promises no browser bars');
    assert.match(text('other'), /Install app or Add to Home screen/);
    assert.match(Install.TROUBLE.other, /regular browser/);
    assert.match(Install.TROUBLE.other, /Samsung Internet: Add page to/);
    assert.equal(Install.TROUBLE.mac, '', 'mac needs no troubleshooting line');
    for (const hint of Object.keys(Install.STEPS)) {
      assert.equal(Install.STEPS[hint].length, 3, `${hint}: three glanceable steps`);
    }
    assert.match(Install.COPY.invite.heading, /Home Screen/);
    assert.match(Install.COPY.inviteMac.heading, /Dock/);
    assert.match(Install.COPY.inviteSilk.heading, /Home Screen/);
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
    ok(html.includes('id="install-art-van"') && html.includes('id="install-art-mermaid"'),
      'install: van and mermaid artwork together');
    ok(!/install-art-(van|mermaid)"[^>]*\shidden[\s>]/.test(html),
      'install: neither artwork is hidden behind a theme');
    ok(!html.includes('localStorage') && !html.includes('data-theme'),
      'install: whole-app page, no saved-world theme dependence');
    ok(!html.includes('berry-star'),
      'install: no Berry Star anywhere — Classic E is the only mermaid');
    ok(html.includes('classic-e-mermaid.png'),
      'install: Classic E mermaid artwork');
    ok(html.includes('<button type="button" class="install-primary" id="install-button" hidden>'),
      'install: native button starts hidden until a real offer exists');
    ok(html.includes('<a class="install-play" href="./">'),
      'install: Play routes to the same-slice landing');
    ok(html.includes('href="privacy.html?return=install.html"'), 'install: privacy notice in top nav, returns to install');
    ok(html.includes('>Play in browser</span>'),
      'install: Play clearly labelled as continuing in the browser');
    ok(html.includes('Put Mathachoo! on your Home Screen'),
      'install: heading names where the icon lands');
    ok(html.includes('id="install-trouble"'),
      'install: secondary troubleshooting line present');
    const head = html.slice(0, html.indexOf('</head>'));
    ok(head.indexOf('release-check.js?v=1') !== -1, 'install: release checker in head');
    ok(head.lastIndexOf('rel="stylesheet"') === head.indexOf('adult-nav.css') - 23 &&
      head.indexOf('mathachoo-harmony.css') < head.indexOf('adult-nav.css'),
      'install: adult-nav (Privacy link family) is the final stylesheet');
    ok(head.indexOf('install.css') < head.indexOf('mathachoo-harmony.css'),
      'install: page sheet loads before harmony tokens');
    ok(!html.includes('serviceWorker'), 'install: the page itself registers no service worker');
    ok(read('install.js').includes('self-test-gated offline keeper'),
      'install: install.js records the Option G reversal and its reason (enhancement-only worker, self-test gated)');
    ok(!read('install.js').includes('serviceWorker.register'),
      'install: install.js never registers a worker itself — registration is the release-check bootstrap\u2019s, for offline support, never for installability');
    ok(!html.includes('telemetry'), 'install: no tracking added');
    ok(!html.includes('mathachoo.com'), 'install: no absolute domain links (slice-relative)');
    ok(!html.includes('release-sha'), 'install: no committed release identity meta');
    ok(html.includes('<script src="install.js" defer></script>'), 'install: controller script');
    ok(html.includes('<script src="brand-footer.js"></script>'), 'install: hash filler');
    checks++;
  }

  /* Manifest identity is preserved: installing from any slice keeps
   * the established name, relative start URL/scope and +1s icons.
   * The id is now spelled out — './' resolves against the manifest
   * URL to exactly the start_url identity the browser already used
   * by default, so existing installs and saved settings carry over.
   * Description, display_override and real gameplay screenshots are
   * presentation only (Chrome's richer install dialog). */
  {
    const manifest = JSON.parse(read('site.webmanifest'));
    assert.equal(manifest.name, 'Mathachoo!');
    assert.equal(manifest.short_name, 'Mathachoo!');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
    assert.deepEqual(manifest.icons.map((i) => i.src),
      ['./app-icon-192.png', './app-icon-512.png', './app-icon-maskable-512.png']);
    assert.equal(manifest.id, './',
      'manifest: id spells out the identity start_url already resolved to');
    assert.deepEqual(manifest.display_override, ['standalone', 'minimal-ui'],
      'manifest: standalone first, minimal-ui the only fallback');
    assert.equal(manifest.description,
      'Free math games for kids. Learn addition and subtraction by moving cars or mermaids. No ads or accounts.',
      'manifest: description is the landing search description');
    assert.deepEqual(manifest.screenshots.map((s) => s.form_factor).sort(),
      ['narrow', 'wide'], 'manifest: one wide and one narrow screenshot');
    for (const shot of manifest.screenshots) {
      assert.equal(shot.type, 'image/png', 'manifest: screenshot is a PNG');
      const png = fs.readFileSync(path.join(root, shot.src.replace(/^\.\//, '')));
      assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG',
        `manifest: ${shot.src} is a real file of PNG bytes`);
      const [w, h] = shot.sizes.split('x').map(Number);
      assert.equal(png.readUInt32BE(16), w, `manifest: ${shot.src} width matches sizes`);
      assert.equal(png.readUInt32BE(20), h, `manifest: ${shot.src} height matches sizes`);
    }
    checks++;
  }

  /* Every relative destination stays inside its own slice,
   * including the GitHub Pages base path. */
  for (const slice of ['/', '/test/', '/car-counting-roads/test/']) {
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
    for (const p of ['/install.html', '/test/install.html',
      '/car-counting-roads/test/install.html', '/test/install']) {
      assert.equal(ReleaseCheck.isNavigationPath(p), true, `navigation path: ${p}`);
    }
    assert.equal(ReleaseCheck.isNavigationPath('/test/free-play.html'), false);
    checks++;
  }

  /* Landing invitation: one quiet link inside the Parental settings
   * disclosure only, hidden once running as the installed app. */
  {
    const index = read('index.html');
    const detailsAt = index.indexOf('<details class="parent-settings" id="parental-settings">');
    const linkAt = index.indexOf('<p class="parent-install-link"><a href="install.html">Install Mathachoo!</a>');
    const detailsEnd = index.lastIndexOf('</details>');
    ok(detailsAt !== -1 && linkAt > detailsAt && linkAt < detailsEnd,
      'index: install link lives inside Parental settings');
    assert.equal((index.match(/href="install\.html"/g) || []).length, 1,
      'index: exactly one install link, none child-facing');
    ok(!index.includes("'.top-nav, .parent-settings, .adult-overlay, '"),
      'index: no splash tap-forward remains (the kid splash is gone)');
    ok(index.includes("start.addEventListener('click', forward)"),
      'index: Play is the gate forward');
    const worlds = read('counting-worlds.css');
    ok(worlds.includes('@media (display-mode:standalone),(display-mode:fullscreen){.parent-install-link,.parent-install-footer{display:none}}'),
      'index: install link hidden in standalone display modes');
    ok(read('parent-settings.js').includes("root.navigator.standalone === true"),
      'index: install link hidden under Apple standalone');
    for (const page of ['games.html', 'addition-quest.html', 'cancellation-quest.html',
      'free-play.html']) {
      ok(!read(page).includes('install.html'), `${page}: no install prompt in gameplay/chooser`);
    }
    checks++;
  }

  /* Harmony scope covers the install page with a neutral whole-app
   * token set: brand-teal action, blue/berry accents, and no
   * data-theme recolouring into either world. */
  {
    const harmony = read('mathachoo-harmony.css');
    ok(harmony.includes('body:has(> :is(#gate,#games,#install), > .page .stacked-garages)'),
      'harmony: install shares the token scope');
    ok(harmony.includes('body:has(> #install)') && harmony.includes('--mh-action: #00687F'),
      'harmony: install action is neutral brand teal');
    ok(!harmony.includes('body[data-theme="mermaids"]:has(> :is(#gate,#games,#install)'),
      'harmony: mermaids theme never recolours install');
    const css = read('install.css');
    ok(css.includes('var(--mh-action') && css.includes('var(--mh-paper')
      && css.includes('var(--tap-shadow)'),
      'install.css: paints from harmony tokens + shared tap grammar');
    ok(!/#245c49|#243247|#f8fafc/i.test(css),
      'install.css: reference generic slate/green palette discarded');
    const taglineBlock = (css.match(/\.install-tagline \{([^}]*)\}/) || [])[1] || '';
    const taglineGap = Number((taglineBlock.match(/margin: 0 auto (\d+)px/) || [])[1]);
    ok(taglineGap >= 20,
      'install.css: tagline stands clear of the heading (whitespace separation, >= 20px)');
    ok(css.includes('@media (prefers-reduced-motion: reduce)'),
      'install.css: reduced motion respected');
    ok(css.includes(':focus-visible'), 'install.css: visible focus');
    checks++;
  }

  console.log(`Install passed: ${checks} cases — native single-use prompt (late offer, acceptance, dismissal, rejection, appinstalled), standalone arrival, platform hints and manual steps, branded in-slice page wiring, manifest identity, navigation classification, quiet Parental settings link.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
