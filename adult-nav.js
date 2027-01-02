'use strict';
/* Adult navigation: Privacy | Parental settings.
 *
 * Quiet entrances for adults, inviting exits for children, and no
 * accidental loss of gameplay or parental restrictions.
 *
 * - On the opening screen (index.html), Parental settings always
 *   opens the actual parent configuration disclosure. The opening
 *   screen waits for Play on every route (no auto-forward), so a
 *   parent who reopens Mathachoo! can always select Parental
 *   settings before pressing Play, exactly as the guidance says.
 * - On game selection, Solve, Explore and the legacy Explore pages,
 *   Parental settings opens guidance only. There is deliberately no
 *   route from guidance (or Privacy, or history) into configuration:
 *   Play forwards with location.replace, so the opening screen is
 *   not in history after Play, and the install-page chain replaces
 *   rather than pushes for the same reason.
 * - Entry marker: Play records a per-environment session marker
 *   before forwarding. A fresh navigation straight to a post-Play
 *   page without that marker — a restored session or relaunched
 *   installed app landing back in gameplay after session storage
 *   was cleared, or a direct bookmark — replaces to the opening
 *   screen instead of stranding the parent in guidance. Reloads,
 *   back/forward and BFCache restores never bounce, storage failure
 *   fails open (playable, guidance only), and the marker's presence
 *   never locks the opening screen. One repair: an arrival that
 *   carries a Solve journey in progress (a restored session whose
 *   marker is absent) is a continuation, not a fresh arrival —
 *   the marker is restored and nothing bounces, so the game's own
 *   Back to the picker and cross-operation forwards cannot eject
 *   a live game to the gate; the picker likewise accepts an
 *   established session. See bounceIfNotEntered.
 * - Privacy opens a nondestructive overlay whose content is fetched
 *   from this slice's own privacy.html, so the notice has exactly
 *   one source and the standalone URL keeps working. If the fetch
 *   fails, the overlay offers the standalone page instead.
 * - Both overlays are one native modal dialog: the page behind is
 *   inert and untouched, so exercise, object positions, progress,
 *   rewards, theme, sound, scroll and restrictions are preserved.
 *   An animation or counting sequence already under way finishes to
 *   its natural resting state behind the overlay (nothing new can be
 *   triggered there, and completion still waits for its button), so
 *   nothing advances unexpectedly and no audio overlaps.
 * - Back, Escape, backdrop tap and browser Back all close the
 *   overlay and restore the exact originating screen and focus.
 *
 * This is an intentional child-facing navigation boundary, not a
 * security authentication system: no PINs, passwords or accounts.
 */
(function () {
  var GUIDANCE_HEADING = 'Parental settings';
  var GUIDANCE_BODY = 'Close Mathachoo! completely, then reopen it. ' +
    'Select Parental settings before pressing Play.';

  function environment() {
    var p = location.pathname;
    if (p.indexOf('/test/') !== -1) return '/test/';
    return '/';
  }
  function profile() {
    return 'default';
  }
  function enteredKey() {
    return 'mathachoo:entered:' + environment();
  }
  /* null when session storage cannot be read at all: callers fail
   * open rather than bounce into a Play loop. */
  function hasEntered() {
    try { return sessionStorage.getItem(enteredKey()) === '1'; }
    catch (e) { return null; }
  }
  function markEntered() {
    try { sessionStorage.setItem(enteredKey(), '1'); } catch (e) {}
  }
  /* The persisted Solve session for this environment, if any.
   * The quests keep it in session storage under a profile-scoped
   * key (profiles.js storageKeyFor); the profile is always the
   * default profile. Inverse pairs keep their own session under
   * the ':inverse' scope. While a journey has work in progress
   * the quests also mirror the session durably (localStorage,
   * 'mathachoo:durable:' + the session key — see power-of-ten.js):
   * iOS discards backgrounded tabs wholesale, session storage
   * included, so the durable mirror is the only evidence a
   * returning arrival ever passed Play. The live session wins
   * when both exist. Read-only here: this module never writes
   * any of these records — entry is derived from the journey,
   * never from a persisted marker of its own. */
  function questSession() {
    var base = 'counting-worlds:quest-profile:' + environment() + ':default';
    var keys = [base, base + ':inverse'];
    try {
      for (var i = 0; i < keys.length; i++) {
        var raw = sessionStorage.getItem(keys[i]);
        if (!raw) continue;
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    try {
      for (var j = 0; j < keys.length; j++) {
        var durable = localStorage.getItem('mathachoo:durable:' + keys[j]);
        if (!durable) continue;
        var restored = JSON.parse(durable);
        if (restored && typeof restored === 'object') return restored;
      }
    } catch (e) {}
    return null;
  }
  /* A journey with work in progress: an exercise underway, a win
   * presentation not yet settled, or a Power/transfer obligation
   * or reservation still owed. */
  function journeyInProgress(session) {
    var journey = session && session.journey;
    return !!(journey && (journey.active || journey.presentation ||
      journey.obligation || journey.reservation));
  }
  /* An established session: a journey in progress, or a finished
   * one with wins on record — evidence this browser session
   * already passed Play and played, even if nothing is in
   * progress right now. Explore state counts too: the picker is
   * its Back destination as much as Solve's. */
  function sessionEstablished(session) {
    if (journeyInProgress(session)) return true;
    if (session && (session.lastCompleted || session.wins > 0 ||
        (Array.isArray(session.collection) &&
         session.collection.length))) return true;
    try {
      var exploreKey = 'mathachoo:explore:' +
        'quest-profile:' + environment() + ':default';
      var explore = sessionStorage.getItem(exploreKey);
      if (explore && JSON.parse(explore)) return true;
      var durableExplore = localStorage.getItem(
        'mathachoo:durable:' + exploreKey);
      if (durableExplore && JSON.parse(durableExplore)) return true;
    } catch (e) {}
    return false;
  }
  function isPicker() {
    return (location.pathname || '').split('/').pop() === 'games.html';
  }

  /* Rescue a fresh arrival on a post-Play page that never passed
   * Play in this session (see header). Only a plain navigation
   * bounces: reload (including release-check self-heal), history
   * traversal and BFCache restore keep the exact screen.
   *
   * One divergence is repaired, not rescued: the entry marker is
   * written exactly once, by the gate's Play forward, while a
   * restored session (reload / BFCache / relaunched app landing
   * back in gameplay — all bounce-exempt) can carry a live
   * journey in a session where the marker is absent. That
   * session's first fresh navigation — Back to the picker, or a
   * cross-operation forward — then bounced to the gate in the
   * middle of the child's game. The same arrival happens when
   * iOS discards a backgrounded tab outright: the return is a
   * plain fresh navigation with no session at all, and only the
   * journey's durable mirror (power-of-ten.js) survives to tell
   * it apart from a first-ever visit. So: an arrival that carries
   * a journey in progress — in the live session or in its durable
   * mirror — is a continuation, not a fresh arrival —
   * the marker is restored and nothing bounces, on any post-Play
   * page. The picker additionally accepts an established session
   * (nothing in progress): it is the Back destination the game
   * itself promises, it holds no gameplay and no configuration,
   * and bouncing a returning player from it to the gate serves
   * nothing. A fresh arrival with no journey at all still
   * bounces exactly as before, and the marker still never locks
   * the opening screen. */
  function bounceIfNotEntered() {
    var type = null;
    try {
      var entries = performance.getEntriesByType('navigation');
      if (entries && entries[0]) type = entries[0].type;
    } catch (e) {}
    if (type !== 'navigate') {
      if (hasEntered() === false &&
          journeyInProgress(questSession())) {
        markEntered();
      }
      return false;
    }
    if (hasEntered() !== false) return false;
    var session = questSession();
    if (journeyInProgress(session) ||
        (isPicker() && sessionEstablished(session))) {
      markEntered();
      return false;
    }
    if (window.InverseQuest && window.InverseQuest.preview &&
        window.InverseQuest.allowed(window.QuestProfiles.loadConfig(location.pathname).config)) return false;
    /* Quest Preview state links are direct entry too: quest-preview-early.js, loaded ahead of this module on the Solve pages (the only pages that load it), has fully validated the fragment, and its spec — possible only on /test/ Solve pages — never bounces. */
    if (window.QuestPreviewEarly && window.QuestPreviewEarly.spec) return false;
    /* If the marker cannot be written, Play could never set it and
     * bouncing would loop the gate: fail open instead. */
    try {
      sessionStorage.setItem('mathachoo:entered-probe', '1');
      sessionStorage.removeItem('mathachoo:entered-probe');
    } catch (e) { return false; }
    try { location.replace('index.html'); return true; }
    catch (e) { return false; }
  }

  /* The current world, for the Back control's face and artwork.
   * The theme resolver's verdict (window.__theme, mirrored on
   * <body data-theme>) is the authority on pages that play. The
   * standalone privacy page carries no resolver, so it reads the
   * parent configuration — the same single source — directly.
   * No configured world means NO artwork: the control never
   * defaults to a world the family did not choose
   * (theme-consistency redesign, 2027-01-01). */
  function currentTheme() {
    if (typeof window !== 'undefined' &&
        (window.__theme === 'cars' || window.__theme === 'mermaids')) {
      return window.__theme;
    }
    var theme = document.body && document.body.dataset.theme;
    if (theme === 'cars' || theme === 'mermaids') return theme;
    try {
      var config = JSON.parse(localStorage.getItem(
        'quest-config:' + environment() + ':' + profile()) || 'null');
      if (config && (config.theme === 'cars' ||
          config.theme === 'mermaids')) return config.theme;
    } catch (e) {}
    return null;
  }

  /* The themed artwork, from the current world's bundle navArt
   * role (kind + ref): the two worlds' art are different element
   * kinds, and the bundle — never this file — says which. */
  function artwork() {
    var span = document.createElement('span');
    span.className = 'adult-back-art';
    span.setAttribute('aria-hidden', 'true');
    var art = null;
    if (window.ThemeRuntime && window.ThemeBundles) {
      var b = window.ThemeRuntime.bundleFor(currentTheme());
      art = b ? b.navArt : null;
    }
    if (art && art.kind === 'img') {
      var img = document.createElement('img');
      img.alt = '';
      img.src = art.ref;
      span.appendChild(img);
    } else if (art && art.kind === 'use') {
      span.innerHTML = '<svg viewBox="' + (art.viewBox || '') +
        '" aria-hidden="true"><use href="' + art.ref + '"/></svg>';
    }
    return span;
  }

  function fillBackControl(control) {
    control.textContent = '';
    var arrow = document.createElement('span');
    arrow.className = 'adult-back-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    var label = document.createElement('span');
    label.className = 'adult-back-label';
    label.textContent = 'Back';
    control.appendChild(arrow);
    control.appendChild(label);
    control.appendChild(artwork());
  }
  function makeBackButton(bottom) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'adult-back' + (bottom ? ' adult-back--bottom' : '');
    fillBackControl(button);
    button.addEventListener('click', function (event) { closeOverlay(); });
    return button;
  }

  /* ---- overlay dialog ---- */
  var dialog = null;
  var contentEl = null;
  var bottomBack = null;
  var openKind = null;
  var opener = null;
  var openerKeyboard = false;
  var savedScrollY = 0;
  var pushedHistory = false;
  var suppressPopstate = false;

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'adult-overlay';
    dialog.setAttribute('aria-labelledby', 'adult-overlay-heading');
    dialog.setAttribute('tabindex', '-1');
    var card = document.createElement('div');
    card.className = 'adult-overlay-card';
    contentEl = document.createElement('div');
    contentEl.className = 'adult-overlay-content';
    bottomBack = makeBackButton(true);
    bottomBack.hidden = true;
    card.appendChild(makeBackButton(false));
    card.appendChild(contentEl);
    card.appendChild(bottomBack);
    dialog.appendChild(card);
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel', function (event) {
      /* Escape: close through the same path as Back so history and
       * focus stay predictable. */
      event.preventDefault();
      closeOverlay();
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeOverlay();
    });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !dialog.open) return;
      if (event.key !== 'Tab' || typeof dialog.showModal === 'function') {
        return;
      }
      /* Fallback (no showModal): keep Tab inside the overlay. */
      var focusable = dialog.querySelectorAll(
        'button, a[href], input, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    });
    window.addEventListener('popstate', function () {
      if (suppressPopstate) { suppressPopstate = false; return; }
      if (openKind) closeOverlay({ fromPopstate: true });
    });
    return dialog;
  }

  function forwarding() {
    return !!(window.__gateForward || window.__questForward ||
      window.__playForward || window.__gamesForward);
  }

  function openOverlay(kind, from, keyboard) {
    if (openKind || forwarding()) return;
    ensureDialog();
    openKind = kind;
    opener = from || null;
    openerKeyboard = !!keyboard;
    savedScrollY = window.scrollY || 0;
    /* Rebuild the Back artwork each open: the world may have been
     * previewed or switched since the dialog was created. */
    dialog.querySelectorAll('.adult-back').forEach(fillBackControl);
    /* The bottom Back stays hidden until the privacy notice has
     * actually rendered (renderPrivacy unhides it below the fold).
     * Showing it during the fetch put two big Back buttons on the
     * short loading card, then the card jumped to full height when
     * the notice landed. Guidance and the fetch-error card are
     * short, so their single top Back suffices. */
    bottomBack.hidden = true;
    if (kind === 'guidance') renderGuidance();
    else renderPrivacy(from);
    try {
      history.pushState({ mathachooAdultOverlay: kind }, '',
        location.href);
      pushedHistory = true;
    } catch (e) { pushedHistory = false; }
    if (typeof dialog.showModal === 'function') {
      try { dialog.showModal(); } catch (e) { dialog.setAttribute('open', ''); }
    } else {
      dialog.setAttribute('open', '');
    }
    /* Focus the dialog, not Back: Back must rest exactly like Play
     * (no focus ring on open); first Tab reaches it with Play's
     * focus style. aria-labelledby announces the heading. */
    dialog.focus();
  }

  function closeOverlay(options) {
    if (!openKind || !dialog) return;
    var fromPopstate = !!(options && options.fromPopstate);
    openKind = null;
    if (dialog.open) {
      try { dialog.close(); } catch (e) { dialog.removeAttribute('open'); }
    } else {
      dialog.removeAttribute('open');
    }
    /* Pop the entry we pushed, unless browser Back already did, or
     * the page replaced that entry's state while the overlay was
     * open (theme/power URL updates) — then Back must not leave the
     * game. */
    if (pushedHistory && !fromPopstate) {
      var state = null;
      try { state = history.state; } catch (e) {}
      if (state && state.mathachooAdultOverlay) {
        suppressPopstate = true;
        try { history.back(); } catch (e) { suppressPopstate = false; }
      }
    }
    pushedHistory = false;
    if (window.scrollY !== savedScrollY) {
      try { window.scrollTo(0, savedScrollY); } catch (e) {}
    }
    /* Restore focus only for keyboard activation: iOS Safari paints
     * the :focus-visible ring on programmatic focus, so restoring
     * after a tap leaves a persistent outline on the opener. */
    if (openerKeyboard && opener && document.contains(opener)) {
      opener.focus();
    } else if (document.activeElement === opener ||
               document.activeElement === dialog) {
      document.activeElement.blur();
    }
    opener = null;
    openerKeyboard = false;
  }

  function renderGuidance() {
    contentEl.textContent = '';
    var heading = document.createElement('h1');
    heading.id = 'adult-overlay-heading';
    heading.textContent = GUIDANCE_HEADING;
    var body = document.createElement('p');
    body.className = 'adult-guidance-body';
    body.textContent = GUIDANCE_BODY;
    contentEl.appendChild(heading);
    contentEl.appendChild(body);
  }

  /* Privacy: one source. Fetch this slice's privacy.html, lift its
   * <main>, drop its return links (the overlay's Back replaces
   * them), and bind the statistics choice so it really works here. */
  var privacyPromise = null;
  /* The resolved parsed <main>, cached so repeat opens render
   * synchronously with no loading state at all (painting the
   * loading line first flashed the card height for a frame).
   * paintPrivacy clones it via importNode and mutates only the
   * clone, so the cached node is reusable as-is. */
  var privacyMain = null;
  function fetchPrivacy() {
    if (!privacyPromise) {
      privacyPromise = fetch('privacy.html', { cache: 'no-cache' })
        .then(function (response) {
          if (!response.ok) throw new Error('privacy fetch failed');
          return response.text();
        })
        .then(function (html) {
          var parsed = new DOMParser().parseFromString(html, 'text/html');
          var main = parsed.querySelector('main');
          if (!main) throw new Error('privacy main missing');
          privacyMain = main;
          return main;
        })
        .catch(function (error) {
          privacyPromise = null;
          throw error;
        });
    }
    return privacyPromise;
  }
  function sanitize(root) {
    root.querySelectorAll(
      'script, style, iframe, object, embed, form, link, meta, base'
    ).forEach(function (node) { node.remove(); });
    root.querySelectorAll('*').forEach(function (node) {
      Array.from(node.attributes || []).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        if (name.indexOf('on') === 0 ||
            ((name === 'href' || name === 'src') &&
             /^\s*(javascript|data|vbscript):/i.test(attr.value))) {
          node.removeAttribute(attr.name);
        }
      });
    });
  }
  function paintPrivacy(main) {
    var copy = document.importNode(main, true);
    copy.removeAttribute('style');
    copy.querySelectorAll('[data-privacy-return]').forEach(
      function (link) {
        var holder = link.closest('nav, p') || link;
        holder.remove();
      });
    sanitize(copy);
    /* Contact details stay readable in the overlay, but a child
     * who opened Privacy cannot tap through to the dialer or
     * mail app; the standalone page keeps live links. */
    copy.querySelectorAll('a[href^="tel:"], a[href^="mailto:"]')
      .forEach(function (link) {
        link.replaceWith(document.createTextNode(link.textContent));
      });
    var heading = copy.querySelector('h1');
    if (heading) heading.id = 'adult-overlay-heading';
    contentEl.textContent = '';
    while (copy.firstChild) contentEl.appendChild(copy.firstChild);
    /* Only now: the long notice pushes this below the scroll
     * fold, so unhiding changes nothing at the top. */
    bottomBack.hidden = false;
    if (window.MathachooTelemetryUI) {
      window.MathachooTelemetryUI.bind(contentEl);
    }
  }
  function renderPrivacy(from) {
    if (privacyMain) { paintPrivacy(privacyMain); return; }
    contentEl.textContent = '';
    var loading = document.createElement('p');
    loading.className = 'adult-overlay-loading';
    loading.id = 'adult-overlay-heading';
    loading.textContent = 'Loading the privacy notice…';
    contentEl.appendChild(loading);
    fetchPrivacy().then(function (main) {
      if (openKind !== 'privacy') return;
      paintPrivacy(main);
    }).catch(function () {
      if (openKind !== 'privacy') return;
      /* Short error card: the bottom Back stays hidden. */
      bottomBack.hidden = true;
      contentEl.textContent = '';
      var heading = document.createElement('h1');
      heading.id = 'adult-overlay-heading';
      heading.textContent = 'Mathachoo! Privacy';
      var message = document.createElement('p');
      message.className = 'adult-overlay-error';
      message.textContent =
        'The privacy notice could not be loaded here. ';
      var link = document.createElement('a');
      link.href = (from && from.getAttribute('href')) ||
        'privacy.html?return=games.html';
      link.textContent = 'Open the privacy notice';
      message.appendChild(link);
      message.appendChild(document.createTextNode('.'));
      contentEl.appendChild(heading);
      contentEl.appendChild(message);
    });
  }

  /* ---- opening screen: actual settings ---- */
  function openActualSettings(button, keyboard) {
    var settings = document.querySelector('.parent-settings');
    if (!settings) { openOverlay('guidance', button, keyboard); return; }
    var willOpen = !settings.open;
    settings.open = willOpen;
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen) {
      settings.scrollIntoView({ block: 'start' });
      var summary = settings.querySelector('summary');
      if (summary && keyboard) summary.focus();
    }
  }

  function init() {
    var privacyLinks = document.querySelectorAll('[data-adult-privacy]');
    var settingsButtons =
      document.querySelectorAll('[data-adult-settings]');
    var standaloneReturns =
      document.querySelectorAll('[data-privacy-return]');

    if (settingsButtons.length &&
        settingsButtons[0].dataset.adultSettings === 'guidance' &&
        bounceIfNotEntered()) {
      return;
    }
    /* The settings -> install link replaces, so browser Back from
     * inside gameplay can never walk install -> opening screen. */
    document.querySelectorAll('.parent-install-link a').forEach(
      function (link) {
        link.addEventListener('click', function (event) {
          event.preventDefault();
          location.replace(link.getAttribute('href'));
        });
      });

    privacyLinks.forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        openOverlay('privacy', link, !event.detail);
      });
    });
    settingsButtons.forEach(function (button) {
      button.addEventListener('click', function (event) {
        if (button.dataset.adultSettings === 'actual') {
          openActualSettings(button, !event.detail);
        } else {
          openOverlay('guidance', button, !event.detail);
        }
      });
    });

    /* Standalone privacy page: the same inviting Back, top and
     * bottom, keeping the allowlisted return hrefs exactly as the
     * page's own routing set them. */
    if (standaloneReturns.length && !privacyLinks.length) {
      if (!document.body.dataset.theme) {
        document.body.dataset.theme = currentTheme();
      }
      standaloneReturns.forEach(function (link) {
        link.classList.add('adult-back');
        if (link.closest('main') &&
            link !== standaloneReturns[0]) {
          link.classList.add('adult-back--bottom');
        }
        fillBackControl(link);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.MathachooAdultNav = {
    openOverlay: openOverlay,
    closeOverlay: closeOverlay,
    hasEntered: hasEntered,
    markEntered: markEntered,
    bounceIfNotEntered: bounceIfNotEntered
  };
})();
