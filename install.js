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
 *     platform hint (iPhone/iPad Safari, Mac Safari, or any other
 *     browser). The hint only picks wording; it is never treated as
 *     proof of installability, and absence of a native offer is not
 *     a failure.
 *   - If the page is already running standalone (installed app, or a
 *     manual shortcut that launched this URL), it says so warmly and
 *     puts Play first. Not running standalone is never presented as
 *     "not installed".
 * No service worker is registered to manufacture installability:
 * the release-check design deliberately avoids stale service-worker
 * caching, and installation and offline support are separate.
 * Every link on the page is relative, so each environment slice
 * (production, /test/, /ayan/, /aliya/, GitHub Pages base path)
 * stays inside itself. */
(function (root) {
  'use strict';

  /* Which manual steps to show. Desktop-mode iPads report a Mac
   * platform with touch points; they follow the iOS Safari flow.
   * Mac Safari gets Add to Dock; every other browser (Android,
   * desktop Chrome/Edge/Firefox, embedded web views) gets the
   * generic browser-menu wording. */
  function platformHint(nav) {
    nav = nav || {};
    var ua = nav.userAgent || '';
    var platform = nav.platform || '';
    if (/iPhone|iPad|iPod/i.test(ua)
        || (/Mac/i.test(platform) && nav.maxTouchPoints > 1)) return 'ios';
    if (/Mac/i.test(ua) && /Safari/i.test(ua)
        && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua)) return 'mac';
    return 'other';
  }

  /* Manual steps per hint: [lead, detail] pairs. The lead carries
   * the action; the detail is the one clarification a first-time
   * parent actually needs. Wording stays minimal — the page is a
   * first impression, not a manual. */
  var STEPS = {
    ios: [
      ['Tap Share',
        'If this page opened inside another app, open it in Safari first. Share may be under More (···).'],
      ['Choose Add to Home Screen', ''],
      ['Turn on Open as Web App', 'If that switch is offered.'],
      ['Tap Add', 'Then open Mathachoo! from your home screen.'],
    ],
    mac: [
      ['Open the File menu in Safari', 'Or use the Share menu, if you see it.'],
      ['Choose Add to Dock', ''],
      ['Open Mathachoo! from your Dock', 'It runs in its own window, without browser bars.'],
    ],
    other: [
      ['Open your browser menu', ''],
      ['Choose Install app or Add to Home Screen', 'The wording varies by browser.'],
      ['Open Mathachoo! from your apps or home screen',
        'No install option? Try your regular browser instead of an in-app one.'],
    ],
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
        status = 'Mathachoo! was added. Open it from your home screen, Dock, or apps.';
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
              status = 'Installation accepted — look for Mathachoo! on your device.';
            } else {
              status = 'No problem — you can add it with the steps below, or just play.';
            }
            return true;
          })
          .catch(function () {
            if (!installed) {
              status = 'The install prompt was unavailable. Try the steps below, or just play.';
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

  var COPY = {
    invite: {
      heading: 'Play without browser distractions',
      intro: 'Add Mathachoo! to your home screen for a calm, full-screen app — no browser bars, just the game.',
    },
    active: {
      heading: 'You’re in app mode!',
      intro: 'Mathachoo! is running as an app, without browser bars. Enjoy!',
    },
    installed: {
      heading: 'Mathachoo! was added',
      intro: 'Open it from your home screen, Dock, or apps whenever you like — or play right here.',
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
    if (!button || !manual || !heading || !intro || !status || !steps) return false;

    buildSteps(doc, steps, platformHint(win.navigator));

    var controller = createController(function (state) {
      var copy = state.active ? COPY.active
        : state.installed ? COPY.installed : COPY.invite;
      heading.textContent = copy.heading;
      intro.textContent = copy.intro;
      button.hidden = !(state.native || state.busy);
      button.disabled = state.busy;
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
    COPY: COPY,
    wire: wire,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MathachooInstall = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    try { wire(window); } catch (e) { /* Play must survive any failure here */ }
  }
})(typeof window === 'undefined' ? globalThis : window);
