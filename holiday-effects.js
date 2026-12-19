/* Holiday effects for Counting Worlds — test only.
 *
 * THE SWITCH (the whole toggle is this one line):
 *   'christmas'  Christmas effects on every test page.
 *   null         all holiday effects off — the script does nothing.
 *   'valentines' a future pack (add it to PACKS below + holiday-effects.css,
 *                then put its name here).
 *
 * How it works: this file only WATCHES the games. It never edits game
 * logic, art, buttons or icons, and it never replaces an existing
 * effect — it adds its own sparkle alongside. It hooks honest signals
 * the games already produce:
 *   - body[data-phase] becomes "celebrating"  -> the problem is solved.
 *   - a .burst / .arrival-burst span appears   -> a move just landed.
 *   - a second burst batch at the same host within a blink -> a whole
 *     row collided or a ten regrouped: the Christmas explosion.
 *   - #total changes to a round number         -> Play games only; Quests
 *     have their own solve moment, so Play celebrates landing on a
 *     multiple of 10 (or an exactly-equal 0 in the Subtraction garage).
 * With the switch off (or an unknown holiday name) it installs nothing:
 * no snow, no observers, no sound. See HOLIDAYS.md for the full pattern.
 *
 * Christmas vocabulary rule: every particle this layer adds comes from
 * Matt's Christmas list (snowman, tree, snowflake, reindeer, Santa,
 * sleigh, elf, present, bell, candy, cookie) — no generic stars or
 * sparkles anywhere. The games' own bursts keep their own characters;
 * this layer only ever adds Christmas ones.
 *
 * Deliberate silences kept: Subtraction Play has no sound by design, so
 * it never gets a jingle — visuals only. A jingle only ever plays when
 * the page itself says sound is on (its #sound-toggle, or its stored
 * sound setting). Reduced-motion devices get no snow, no bursts and no
 * glow animation at all.
 */
(function () {
  'use strict';

  var ACTIVE_HOLIDAY = 'christmas';

  /* Matt's full Christmas list, as supplied local SVG assets.
   * EVERY falling/riding pool draws from all eleven — ambient
   * snowfall, quest seasonal accent, move-burst riders and the
   * solve snowfall alike — shuffled in bags so the whole set
   * shows before any icon repeats. No generic stars or sparkles
   * anywhere in this layer: a five-pointed yellow star could
   * just be a star to a kid. The candy and cookie assets are
   * real artwork now, not emoji stand-ins. Christmas lights
   * are CSS dots, not emoji. */
  var CHRISTMAS_ICONS = ['holidays/christmas/snowflake',
    'holidays/christmas/tree', 'holidays/christmas/santa',
    'holidays/christmas/snowman', 'holidays/christmas/reindeer',
    'holidays/christmas/present', 'holidays/christmas/sleigh',
    'holidays/christmas/elf', 'holidays/christmas/bell',
    'holidays/christmas/candy', 'holidays/christmas/cookie'];

  var PACKS = {
    christmas: {
      /* Fallback single icon; the ambient layer uses the full set. */
      snowIcon: 'holidays/christmas/snowflake',
      ambientIcons: CHRISTMAS_ICONS.slice(),
      accentIcons: CHRISTMAS_ICONS.slice(),
      /* Extra Christmas art riding on each existing move burst. */
      moveIcons: CHRISTMAS_ICONS.slice(),
      /* Solve / regroup / round-number snowfall. */
      solveIcons: CHRISTMAS_ICONS.slice(),
      /* Jingle Bells opening: E E E, E E E, E G C D E. 0 is a rest. */
      jingle: [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659],
      jingleStep: 0.16,
      /* Two-note bell for the Christmas explosion. */
      chime: [1047, 784],
      chimeStep: 0.14
    }
  };

  var activePack = null;
  var activeHoliday = null;
  var reducedMotion = false;
  var observersInstalled = false;
  var audioCtx = null;
  var lastSolvedAt = 0;
  var lastBurstAt = 0;
  var lastBurstHost = null;
  var lastExplosionAt = 0;
  var lastTotal = null;
  var topperParked = false;
  var topperTimer = null;

  function $(sel) { return document.querySelector(sel); }

  function prefersReducedMotion() {
    try {
      return typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { return false; }
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* Particle spans carry a Little Treasures icon, never emoji. */
  function iconEl(cls, name) {
    var n = el('span', cls);
    var LT = window.LittleTreasures;
    if (LT && LT.has(name)) n.innerHTML = LT.html(name);
    n.setAttribute('aria-hidden', 'true');
    return n;
  }

  function removeAll(sel) {
    var nodes = document.querySelectorAll(sel);
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
    }
  }

  /* Shuffled-bag drawing: every icon in the pool appears once
   * (in random order) before any repeats, and a fresh bag never
   * starts with the icon the last bag ended on — so variety is
   * maximal and no icon ever doubles up back-to-back. */
  function shuffled(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function drawFromBag(queue, list, count) {
    var out = [];
    while (out.length < count) {
      if (!queue.length) {
        var bag = shuffled(list);
        if (out.length && bag.length > 1 && bag[0] === out[out.length - 1]) {
          var t = bag[0]; bag[0] = bag[1]; bag[1] = t;
        }
        for (var i = 0; i < bag.length; i++) queue.push(bag[i]);
      }
      out.push(queue.shift());
    }
    return out;
  }
  /* Persistent queues so rotation continues across bursts
   * instead of restarting from the same pair every time. */
  var moveQueue = [];
  var solveQueue = [];

  /* ---------- ambient: snowfall + twinkle lights ---------- */

  function buildAmbient(pack) {
    if (reducedMotion) return;
    var snow = el('div', 'holiday-snow');
    snow.setAttribute('aria-hidden', 'true');
    /* Enough flakes that even a narrow phone shows all eleven
     * icons falling at once (14 narrow / 18 wide). */
    var count = (typeof window.innerWidth === 'number' && window.innerWidth < 400) ? 14 : 18;
    var icons = drawFromBag([], pack.ambientIcons || [pack.snowIcon], count);
    for (var i = 0; i < count; i++) {
      var f = iconEl('holiday-flake', icons[i]);
      f.style.left = (Math.random() * 100).toFixed(1) + '%';
      f.style.fontSize = (15 + Math.random() * 9).toFixed(0) + 'px';
      f.style.opacity = (0.55 + Math.random() * 0.4).toFixed(2);
      f.style.setProperty('--fall', (9 + Math.random() * 7).toFixed(1) + 's');
      f.style.setProperty('--delay', (-Math.random() * 14).toFixed(1) + 's');
      f.style.setProperty('--sway', ((Math.random() * 70) - 35).toFixed(0) + 'px');
      snow.appendChild(f);
    }
    document.body.appendChild(snow);

    var garland = el('div', 'holiday-garland');
    garland.setAttribute('aria-hidden', 'true');
    for (var j = 0; j < 16; j++) garland.appendChild(el('span', 'holiday-light'));
    /* The lights get their own shallow strip above the navigation,
     * in flow, so they never overlap or crowd it; with decorations
     * inactive (or reduced motion) no strip is built at all. */
    var nav = document.querySelector('.top-nav');
    if (nav && nav.parentNode) nav.parentNode.insertBefore(garland, nav);
    else document.body.insertBefore(garland, document.body.firstChild);
  }

  /* ---------- falling-burst helper (solve / regroup / round number) ---------- */

  function snowBurst(count, chars) {
    if (!activePack || reducedMotion) return;
    var host = el('div', 'holiday-stars');
    host.setAttribute('aria-hidden', 'true');
    var icons = drawFromBag(solveQueue, chars, count);
    for (var i = 0; i < count; i++) {
      var s = iconEl(null, icons[i]);
      s.style.left = (4 + Math.random() * 92).toFixed(1) + 'vw';
      s.style.top = (-4 - Math.random() * 10).toFixed(1) + 'vh';
      s.style.fontSize = (18 + Math.random() * 10).toFixed(0) + 'px';
      s.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      host.appendChild(s);
    }
    document.body.appendChild(host);
    setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 2600);
  }

  /* ---------- jingle (only when the page says sound is on) ---------- */

  function soundOn() {
    var toggle = document.getElementById('sound-toggle');
    if (toggle) return toggle.getAttribute('aria-pressed') === 'true';
    var keys = ['aq-sound', 'cq-sound', 'cp-sound'];
    for (var i = 0; i < keys.length; i++) {
      try {
        var v = window.localStorage.getItem(keys[i]);
        if (v != null) return v !== 'off';
      } catch (e) { /* storage unavailable: treat as unknown below */ }
    }
    return false; /* no evidence sound is on (e.g. the silent garage) */
  }

  /* Play a short note sequence, only when the page says sound is on. */
  function playNotes(notes, step, vol) {
    if (!activePack || !soundOn()) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var t0 = audioCtx.currentTime + 0.02;
      for (var i = 0; i < notes.length; i++) {
        if (!notes[i]) continue;
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = notes[i];
        gain.gain.setValueAtTime(0.0001, t0 + i * step);
        gain.gain.exponentialRampToValueAtTime(vol || 0.07, t0 + i * step + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + i * step + 0.24);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0 + i * step);
        osc.stop(t0 + i * step + 0.26);
      }
    } catch (e) { /* sound is a bonus, never a breakage */ }
  }

  function jingle() {
    if (!activePack) return;
    playNotes(activePack.jingle, activePack.jingleStep || 0.16, 0.07);
  }

  function chime() {
    if (!activePack) return;
    playNotes(activePack.chime, activePack.chimeStep || 0.14, 0.06);
  }

  /* ---------- hooks ---------- */

  /* Quest pages run the shared celebration lifecycle
   * (quest-celebration.js): the season joins that performance
   * as an accent — stage particles and bell notes at the
   * landing — instead of independently starting a competing
   * jingle and snowfall over mathematical narration, pattern
   * completion or fusion. Play pages keep their own solve
   * moment exactly as before. */
  function isQuestPage() {
    /* Even if quest-celebration.js failed to load (stale cache),
     * a quest page never gets a competing independent jingle or
     * a second audio context from this layer. */
    return !!document.getElementById('celebrate-banner');
  }
  function registerSeasonalAccent() {
    if (!window.QuestCelebration) return;
    if (activePack && isQuestPage()) {
      /* The full holiday music, guaranteed its own sequenced
       * slot after the victory motif — on Christmas Day and
       * every day the pack is active. Stage particles draw
       * from the full eleven-icon set, shuffled per stage. */
      QuestCelebration.setSeasonalAccent({
        name: activeHoliday,
        icons: activePack.accentIcons || [activePack.snowIcon],
        notes: (activePack.jingle || []).slice(),
        stepMs: Math.round((activePack.jingleStep || 0.16) * 1000)
      });
    } else {
      QuestCelebration.setSeasonalAccent(null);
    }
  }

  function onSolved() {
    var now = Date.now();
    if (now - lastSolvedAt < 1000) return;
    lastSolvedAt = now;
    if (isQuestPage()) {
      /* The tree topper still marks the answer; music and
       * snowfall arrive inside the lifecycle performance. */
      showTopper();
      return;
    }
    snowBurst(36, activePack.solveIcons);
    jingle();
    showTopper();
  }

  /* A little Christmas tree circles the answer once, then parks
   * beside it while the celebration banner shows — the tree, not a
   * star, marks the goal. It leaves when the next problem starts
   * (phase -> ready).
   *
   * The tree is a CHILD of #eq-q, never a fixed box measured once
   * from the viewport: that was the old bug — the tree was placed
   * from getBoundingClientRect() at solve time, then the banner
   * showing hid the world-line, shrank the equation bar and moved
   * the answer up, leaving the tree stranded where the answer used
   * to be. Anchored inside the answer, it rides every shift with
   * it: the banner, the "?" becoming the digits, a scroll, a
   * resize. Its parked spot is calc(100% + ...) in CSS, so it sits
   * just right of a 1-, 2- or 3-digit answer alike.
   *
   * One wrinkle: the game rewrites #eq-q when the answer pops in
   * (the flyer lands, then renderEquation swaps "?" for the digits),
   * which wipes a child topper. The #eq-q observer below puts it
   * back; `parked` says whether it comes back already parked (its
   * orbit finished) or orbits again. */
  function showTopper(parked) {
    if (!activePack || reducedMotion) return;
    var q = document.getElementById('eq-q');
    if (!q) return;
    removeAll('.holiday-topper');
    var t = el('span', 'holiday-topper');
    t.setAttribute('aria-hidden', 'true');
    t.appendChild(iconEl('holiday-topper-tree',
      'holidays/christmas/tree'));
    if (parked) {
      t.classList.add('parked');
    } else {
      topperParked = false;
      if (topperTimer) clearTimeout(topperTimer);
      topperTimer = setTimeout(function () {
        topperParked = true;
        var cur = document.querySelector('.holiday-topper');
        if (cur) cur.classList.add('parked');
      }, 800);
    }
    q.appendChild(t);
  }

  function onMoveBurst(host, origin, count, chars) {
    if (!activePack || reducedMotion || !host || !origin) return;
    var n = count || 2;
    var list = chars || activePack.moveIcons;
    /* Riders rotate through the full set across bursts (the
     * queue persists), never the same pair every time. */
    var queue = (list === activePack.solveIcons) ? solveQueue : moveQueue;
    var icons = drawFromBag(queue, list, n);
    for (var i = 0; i < n; i++) {
      var s = iconEl('holiday-burst', icons[i]);
      s.style.left = origin.style.left || '0px';
      s.style.top = origin.style.top || '0px';
      var dx = origin.style.getPropertyValue('--dx');
      var dy = origin.style.getPropertyValue('--dy');
      if (dx) s.style.setProperty('--dx', dx);
      if (dy) s.style.setProperty('--dy', dy);
      host.appendChild(s);
      (function (m) {
        setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 950);
      })(s);
    }
  }

  /* The Christmas explosion: two burst batches landing within a blink
   * means a whole row collided (subtraction) or a ten regrouped
   * (addition) — the maths at its biggest. Extra Christmas flakes at
   * the burst point, a snowfall, and a two-note bell. Single bursts
   * stay small: they only get the two riders above. */
  function onExplosion(host, origin) {
    if (!activePack || reducedMotion) return;
    onMoveBurst(host, origin, 6, activePack.solveIcons);
    if (!isQuestPage()) snowBurst(10, activePack.solveIcons);
    /* On quest pages the bell waits for the performance accent;
     * mid-problem it would compete with narration. */
    if (!isQuestPage()) chime();
  }

  function onTotalChanged(text) {
    if (!activePack) return;
    var value = parseInt(text, 10);
    if (isNaN(value)) return;
    var prev = lastTotal;
    lastTotal = value;
    if (prev === null || prev === value) return;
    var delta = value - prev;
    if (Math.abs(delta) !== 1 && Math.abs(delta) !== 10) return; /* a real move, not a reset */
    var totalEl = document.getElementById('total');
    var isGarage = !!(totalEl && totalEl.classList.contains('garage-result'));
    var round = (value % 10 === 0) || (isGarage && value === 0);
    if (!round) return;
    snowBurst(16, activePack.solveIcons);
    jingle();
  }

  /* ---------- observers (installed once, gated on the active pack) ---------- */

  function installObservers() {
    if (observersInstalled || typeof MutationObserver === 'undefined') return;
    observersInstalled = true;

    /* Solved? body[data-phase] -> "celebrating" only ever means solved.
     * A new problem starts at "ready": the tree topper leaves with it,
     * and the next solve orbits fresh. */
    new MutationObserver(function (mutations) {
      if (!activePack) return;
      for (var i = 0; i < mutations.length; i++) {
        if (document.body.dataset.phase === 'celebrating') onSolved();
        else if (document.body.dataset.phase === 'ready') {
          removeAll('.holiday-topper');
          topperParked = false;
          if (topperTimer) { clearTimeout(topperTimer); topperTimer = null; }
        }
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['data-phase'] });

    /* Move landed? Watch for the games' own burst spans. One batch is a
     * small move (two Christmas flakes ride along). A second batch at
     * the same host within a blink is a double burst — a whole row
     * colliding or a ten regrouping — and that explodes. */
    new MutationObserver(function (mutations) {
      if (!activePack) return;
      var batches = [];
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type !== 'childList') continue;
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n.nodeType !== 1 || !n.classList) continue;
          if (n.classList.contains('burst') || n.classList.contains('arrival-burst')) {
            var seen = false;
            for (var k = 0; k < batches.length; k++) {
              if (batches[k].host === n.parentNode) { seen = true; break; }
            }
            if (!seen) batches.push({ host: n.parentNode, origin: n });
          }
        }
      }
      for (var b = 0; b < batches.length; b++) {
        onMoveBurst(batches[b].host, batches[b].origin, 2, activePack.moveIcons);
        var now = Date.now();
        if (batches[b].host === lastBurstHost && now - lastBurstAt < 300 &&
            now - lastExplosionAt > 800) {
          onExplosion(batches[b].host, batches[b].origin);
          lastExplosionAt = now;
        }
        lastBurstHost = batches[b].host;
        lastBurstAt = now;
      }
    }).observe(document.body, { childList: true, subtree: true });

    /* Play games: watch the total for round numbers. */
    var totalEl = document.getElementById('total');
    if (totalEl) {
      lastTotal = parseInt(totalEl.textContent, 10);
      if (isNaN(lastTotal)) lastTotal = null;
      new MutationObserver(function () {
        if (!activePack) return;
        onTotalChanged(totalEl.textContent);
      }).observe(totalEl, { childList: true, characterData: true, subtree: true });
    }

    /* Quests: #eq-q is rewritten when the answer pops in (see
     * showTopper), which wipes a topper living inside it. If the
     * tree disappears while the celebration is still showing, put
     * it back — already parked if its orbit finished, or orbiting
     * again if it had not. Guards on the phase, so a new problem's
     * own rewrite (phase already "ready") never resurrects it. */
    var eqQ = document.getElementById('eq-q');
    if (eqQ) {
      new MutationObserver(function () {
        if (!activePack || reducedMotion) return;
        var phase = document.body.dataset.phase;
        if (phase !== 'celebrating' && phase !== 'complete') return;
        if (eqQ.querySelector('.holiday-topper')) return;
        showTopper(topperParked);
      }).observe(eqQ, { childList: true });
    }
  }

  /* ---------- the switch ---------- */

  function init(holiday) {
    removeAll('.holiday-snow, .holiday-garland, .holiday-stars, .holiday-topper');
    if (document.body) delete document.body.dataset.holiday;
    activePack = null;
    activeHoliday = null;
    moveQueue = [];
    solveQueue = [];
    registerSeasonalAccent();
    if (!holiday || !PACKS[holiday]) return false; /* off, or unknown: do nothing */
    activeHoliday = holiday;
    activePack = PACKS[holiday];
    reducedMotion = prefersReducedMotion();
    if (document.body) {
      document.body.dataset.holiday = holiday;
      buildAmbient(activePack);
      installObservers();
      registerSeasonalAccent();
    }
    return true;
  }

  window.HolidayFX = { init: init, PACKS: PACKS, ACTIVE_HOLIDAY: ACTIVE_HOLIDAY };

  if (document.body) {
    init(ACTIVE_HOLIDAY);
  } else if (document.addEventListener) {
    document.addEventListener('DOMContentLoaded', function () { init(ACTIVE_HOLIDAY); });
  }
})();
