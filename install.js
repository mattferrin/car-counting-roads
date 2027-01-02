/* Mathachoo! install page (install.html): a parent-facing invitation
 * to add the game to the home screen / Dock so it opens as a
 * standalone app with no browser bars. Installation is always
 * optional and Play is always available; nothing here prompts a
 * child, writes a setting, or records consent.
 *
 * Capability first, platform hints second:
 *   - If the browser offers a native install prompt
 *     (beforeinstallprompt, nonstandard and not universal), the page
 *     holds that single-use event and offers one explicit
 *     "Install Mathachoo!" button. The prompt fires only on that tap,
 *     exactly once; dismissal or rejection falls back to the manual
 *     steps, and acceptance is reported as accepted — never as
 *     proof the app launched or is globally installed.
 *   - Otherwise the page shows short manual steps chosen by a
 *     platform hint (iPhone Safari, iPad Safari, Mac Safari,
 *     Amazon Silk on a Fire tablet, or any other browser). The
 *     hint only picks wording; it is never treated as
 *     proof of installability, and absence of a native offer is not
 *     a failure. Silk gets its own hint because it has no true
 *     install: its Add to Home Screen makes a shortcut that opens
 *     in an ordinary Silk window (toolbar and tabs — confirmed on
 *     the owner's Fire tablet), and the page says so instead of
 *     promising an app.
 *   - If the page is already running standalone (installed app, or a
 *     manual shortcut that launched this URL), it says so warmly and
 *     puts Play first. Not running standalone is never presented as
 *     "not installed".
 * No service worker is registered BY THIS PAGE to manufacture
 * installability — that deliberate no-worker stance is reversed
 * only in this one recorded respect (Option G, 2027-01-01): the
 * release-check bootstrap (release-check.js, loaded in this
 * page's <head> like every page's) may register the
 * assembler-generated, self-test-gated offline keeper, an
 * enhancement-only worker with a sealed per-build cache and
 * network-first HTML. It exists for offline support, never for
 * installability: this page's native-prompt logic neither knows
 * nor cares whether the keeper is present, and a device where
 * the keeper's self-test fails runs exactly as this page always
 * ran. Installation and offline support stay separate.
 * Every link on the page is relative, so each environment slice
 * (production or /test/)
 * stays inside itself. */
(function (root) {
  'use strict';

  /* Which manual steps to show. iPhone and iPad Safari differ by
   * one step (iPad has View More; iPhone's compact toolbar hides
   * Share under ...), so they are separate hints. Desktop-mode
   * iPads report a Mac platform with touch points and follow the
   * iPad flow, worded to cover the option being absent. Mac Safari
   * gets Add to Dock; Silk (Fire tablets) gets its shortcut flow;
   * every other browser (Android, desktop
   * Chrome/Edge/Firefox, embedded web views) gets the generic
   * browser-menu wording. */
  function platformHint(nav) {
    nav = nav || {};
    var ua = nav.userAgent || '';
    var platform = nav.platform || '';
    if (/iPad/i.test(ua)
        || (/Mac/i.test(platform) && nav.maxTouchPoints > 1)) return 'ipad';
    if (/iPhone|iPod/i.test(ua)) return 'iphone';
    if (/Mac/i.test(ua) && /Safari/i.test(ua)
        && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua)) return 'mac';
    if (/Silk/i.test(ua)) return 'silk';
    return 'other';
  }

  /* Manual steps per hint: [lead, detail] pairs, checked against
   * Apple/Chromium documentation. The lead is the exact menu label
   * to tap, readable at a glance; the detail is the one variation
   * a first-time parent may hit. Uncommon troubleshooting lives in
   * TROUBLE, small and secondary, never in the numbered flow. */
  var STEPS = {
    iphone: [
      ['Tap … then Share', 'Or tap Share if you see it.'],
      ['Tap Add to Home Screen', 'Scroll down if you don’t see it.'],
      ['Leave Open as Web App on, then tap Add', ''],
    ],
    ipad: [
      ['Tap Share', ''],
      ['Tap View More, then Add to Home Screen',
        'Skip View More if you already see it.'],
      ['Leave Open as Web App on, then tap Add', ''],
    ],
    mac: [
      ['In Safari, choose File → Add to Dock',
        'Or tap Share, then Add to Dock.'],
      ['Tap Add', ''],
      ['Open Mathachoo! from your Dock', ''],
    ],
    silk: [
      ['Tap the ⋮ menu', ''],
      ['Tap Add to Home Screen', ''],
      ['Tap Add', 'Then open Mathachoo! from your Home screen.'],
    ],
    other: [
      ['Open your browser menu', ''],
      ['Tap Install app or Add to Home screen', ''],
      ['Tap Install or Add', ''],
    ],
  };

  var TROUBLE = {
    iphone: 'Don’t see Add to Home Screen? Scroll to the bottom, tap Edit Actions, and add it. In another app? Open this page in Safari.',
    ipad: 'In another app? Open this page in Safari first.',
    mac: '',
    silk: 'On a Fire tablet this adds a shortcut, not an app. To keep a child in the game, open Mathachoo! and pin it (Settings → Security & Privacy → App Pinning, with a PIN to unpin) — or use an Amazon Kids profile that allows only mathachoo.com.',
    other: 'No install option? Open this page in your regular browser — not inside another app. On Samsung Internet: Add page to → Home screen.',
  };

  /* Running as an installed app right now? Apple exposes
   * navigator.standalone; other browsers report the display mode.
   * Missing APIs mean "not known to be standalone", never an error. */
  function isStandalone(win) {
    try {
      if (!win) return false;
      if (win.navigator && win.navigator.standalone === true) return true;
      if (typeof win.matchMedia !== 'function') return false;
      return win.matchMedia('(display-mode: standalone)').matches
        || win.matchMedia('(display-mode: fullscreen)').matches;
    } catch (e) {
      return false;
    }
  }

  /* Pure install state machine; render(state) paints it. States:
   * native (a held prompt is tappable), busy (prompt in flight),
   * active (already standalone), installed (appinstalled fired),
   * accepted (prompt accepted, install not confirmed), status (the
   * one line of feedback, '' when there is nothing to say). */
  function createController(render) {
    var pending = null;
    var busy = false;
    var active = false;
    var installed = false;
    var accepted = false;
    var status = '';

    function publish() {
      render({
        native: !!pending && !active && !installed && !accepted,
        busy: busy,
        active: active,
        installed: installed,
        accepted: accepted,
        status: status,
      });
    }

    return {
      /* A late native offer is welcome at any point before the app
       * is installed or already running standalone. preventDefault
       * keeps the browser's own mini-infobar from competing with
       * the page's single explicit button. */
      offer: function (event) {
        if (event && typeof event.preventDefault === 'function') {
          event.preventDefault();
        }
        if (active || installed || accepted) return;
        pending = event;
        status = '';
        publish();
      },
      setActive: function (value) {
        active = !!value;
        publish();
      },
      installed: function () {
        installed = true;
        pending = null;
        status = ''; /* heading/intro carry the installed copy */
        publish();
      },
      /* Explicit tap only, single use: the held event is consumed
       * before prompting, so double taps and re-entrant calls can
       * never prompt twice. Dismissal and rejection both return to
       * the manual steps with Play untouched. */
      prompt: function () {
        if (!pending || busy || active || installed || accepted) {
          return Promise.resolve(false);
        }
        var event = pending;
        pending = null;
        busy = true;
        status = '';
        publish();
        return Promise.resolve()
          .then(function () { return event.prompt(); })
          .then(function () { return event.userChoice; })
          .then(function (choice) {
            if (installed) return true;
            if (choice && choice.outcome === 'accepted') {
              accepted = true;
              status = 'Accepted — look for Mathachoo! on your device.';
            } else {
              status = 'No problem — use the steps below, or play in your browser.';
            }
            return true;
          })
          .catch(function () {
            if (!installed) {
              status = 'That prompt didn’t work — use the steps below, or play in your browser.';
            }
            return false;
          })
          .then(function (result) {
            busy = false;
            publish();
            return result;
          });
      },
      refresh: publish,
    };
  }

  function buildSteps(doc, list, hint) {
    var steps = STEPS[hint] || STEPS.other;
    while (list.firstChild) list.removeChild(list.firstChild);
    steps.forEach(function (step, index) {
      var item = doc.createElement('li');
      item.className = 'install-step';
      var number = doc.createElement('span');
      number.className = 'install-step-number';
      number.setAttribute('aria-hidden', 'true');
      number.textContent = String(index + 1);
      var copy = doc.createElement('span');
      copy.className = 'install-step-copy';
      var lead = doc.createElement('strong');
      lead.textContent = step[0];
      copy.appendChild(lead);
      if (step[1]) {
        var detail = doc.createElement('small');
        detail.textContent = step[1];
        copy.appendChild(detail);
      }
      item.appendChild(number);
      item.appendChild(copy);
      list.appendChild(item);
    });
  }

  /* Heading says where the icon lands; intro is the one benefit.
   * Mac gets Dock wording; everywhere else Home Screen (the native
   * prompt state keeps the same invite — the button does the work). */
  var COPY = {
    invite: {
      heading: 'Put Mathachoo! on your Home Screen',
      intro: 'Opens like an app — no browser bars.',
    },
    inviteMac: {
      heading: 'Put Mathachoo! in your Dock',
      intro: 'Opens like an app — no browser bars.',
    },
    inviteSilk: {
      heading: 'Put Mathachoo! on your Home Screen',
      intro: 'Adds a shortcut on Fire tablets — it opens in Silk like any page, toolbar and tabs included.',
    },
    active: {
      heading: 'You’re in app mode!',
      intro: 'No browser bars — just Mathachoo!',
    },
    installed: {
      heading: 'Mathachoo! is installed',
      intro: 'Open it from your Home Screen, Dock, or apps — or play here now.',
    },
  };

  function wire(win) {
    var doc = win.document;
    var button = doc.getElementById('install-button');
    var manual = doc.getElementById('install-manual');
    var heading = doc.getElementById('install-heading');
    var intro = doc.getElementById('install-intro');
    var status = doc.getElementById('install-status');
    var steps = doc.getElementById('install-steps');
    var trouble = doc.getElementById('install-trouble');
    var buttonLabel = doc.getElementById('install-button-label');
    var playLabel = doc.getElementById('install-play-label');
    if (!button || !manual || !heading || !intro || !status || !steps) return false;

    var hint = platformHint(win.navigator);
    buildSteps(doc, steps, hint);
    if (trouble) {
      trouble.textContent = TROUBLE[hint] || '';
      trouble.hidden = !trouble.textContent;
    }

    var controller = createController(function (state) {
      var copy = state.active ? COPY.active
        : state.installed ? COPY.installed
        : hint === 'mac' ? COPY.inviteMac
        : hint === 'silk' ? COPY.inviteSilk : COPY.invite;
      heading.textContent = copy.heading;
      intro.textContent = copy.intro;
      button.hidden = !(state.native || state.busy);
      button.disabled = state.busy;
      if (buttonLabel) {
        buttonLabel.textContent = state.busy ? 'Installing…' : 'Install Mathachoo!';
      }
      if (playLabel) {
        playLabel.textContent = state.active ? 'Play' : 'Play in browser';
      }
      manual.hidden = state.active || state.installed || state.accepted
        || (state.native && !state.busy);
      status.textContent = state.active ? '' : state.status;
      doc.body.dataset.installState = state.active ? 'standalone'
        : state.installed ? 'installed'
        : state.accepted ? 'accepted'
        : state.native || state.busy ? 'native' : 'manual';
    });

    /* Listeners attach immediately (this script is deferred, so the
     * DOM above exists): a beforeinstallprompt that fires late —
     * after the manual steps are already showing — still upgrades
     * the page to the native button. */
    win.addEventListener('beforeinstallprompt', function (event) {
      controller.offer(event);
    });
    win.addEventListener('appinstalled', function () {
      controller.installed();
    });
    button.addEventListener('click', function () { controller.prompt(); });
    /* Play replaces this page in history: after Play, browser Back
     * must never walk install -> opening screen, where Parental
     * settings is actual configuration (adult-nav boundary). */
    var playLink = doc.querySelector('.install-play');
    if (playLink) {
      playLink.addEventListener('click', function (event) {
        event.preventDefault();
        try { win.location.replace(playLink.getAttribute('href')); }
        catch (e) { win.location.href = playLink.href; }
      });
    }
    controller.setActive(isStandalone(win));

    try {
      ['standalone', 'fullscreen'].forEach(function (mode) {
        var media = win.matchMedia('(display-mode: ' + mode + ')');
        var onChange = function () { controller.setActive(isStandalone(win)); };
        if (media.addEventListener) media.addEventListener('change', onChange);
        else if (media.addListener) media.addListener(onChange);
      });
    } catch (e) { /* display-mode watching is best-effort */ }
    return true;
  }

  var api = {
    platformHint: platformHint,
    isStandalone: isStandalone,
    createController: createController,
    buildSteps: buildSteps,
    STEPS: STEPS,
    TROUBLE: TROUBLE,
    COPY: COPY,
    wire: wire,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MathachooInstall = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    try { wire(window); } catch (e) { /* Play must survive any failure here */ }
  }
})(typeof window === 'undefined' ? globalThis : window);
