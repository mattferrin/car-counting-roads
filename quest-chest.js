/* Quest Chest — the shared treasure chest of the two Solve
 * quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 7).
 *
 * What lives here, single-source: the chest itself (mountChest,
 * openTreasureChest, hideTreasureChest, chestBurst), the
 * correct-Super-guess cheer (showGuessCheer, hideGuessCheer),
 * and the two chest data constants that were byte-identical in
 * both controllers (TREASURE_CHARS and the CHEST_SVG artwork
 * string; TREASURE_CHARS is re-exported because one controller
 * call site — the falling-wave call in the win path — still
 * reads it through the controller's alias). These functions
 * were byte-identical in both controllers.
 *
 * Celebration furniture (the slice's adversarial fact): the
 * chest IS part of the celebration surface — celebratePrediction
 * (mirrored, stays in the controllers) calls showGuessCheer and
 * openTreasureChest, and the finish path calls hideGuessCheer /
 * hideTreasureChest(true) so the chest never outlives the win.
 * The extraction changes none of that: the controllers bind the
 * shared functions to the same local names, every timer delay
 * and staged beat (450ms second burst, 750ms spill, 2400ms
 * cheer, 300/2100ms fade) is verbatim, and the full celebration
 * suite set (quest-celebration, celebration-reliability,
 * celebration-next-at-start, pattern-single-celebration) plus
 * quest-super-mystery and the attempt suites are the evidence.
 * The one risk no suite can close is the on-device feel of the
 * staged beats — that stays a device verdict, as it was before
 * the extraction (do-later per project convention, not a
 * blocker: the extraction moves code, it does not retime it).
 *
 * Timer state: guessCheerTimer, chestTimer, chestFadeTimer,
 * chestBurstTimer and chestSpillTimer were read and written
 * ONLY by the functions below, so they are factory instance
 * state now, one instance per quest page (the resizeFrame /
 * attemptAudioToken precedent, slices 3 and 6). flashTimer is
 * the exception: showSuperFlash — which stays in the
 * controllers as a mirrored function — also writes it, so it
 * remains a controller var slot and hideTreasureChest reaches
 * it through a get/set deps accessor pair, one slot shared by
 * both sides. The chest DOM elements (superChestEl,
 * superChestMiniEl, superFlashEl, guessCheerEl) likewise
 * arrive through deps accessors over each controller's own
 * var slots; the QuestDom helpers (el, iconHtml, iconSpan,
 * reducedMotion) are passed as the same function objects the
 * controllers held, and showSuperFlash arrives apply-wrapped
 * in the WinSequence pattern.
 *
 * Slice 12 (declared-differences parameterization, group (ii)
 * one-flag): starBurst now lives here too. Its two bodies
 * differed ONLY by one flag — cancellation set
 * aria-hidden='true' on the burst host, addition did not —
 * now the ONE declared parameter deps.markAriaHidden
 * (addition false, cancellation true): addition's host still
 * carries no aria-hidden attribute, cancellation's still
 * does. The difference is preserved as the parameter, never
 * flattened.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * staged beats, same bursts, same fade. A change here lands in
 * both quests at once; the twin-parity registry declares
 * these functions shared (hash-pinned in quest-chest.js) and
 * its suite fails if a controller re-introduces a private
 * copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestChest(deps) {
    var guessCheerTimer = null; // v2: the instant cheer steps aside on its own
    var chestTimer = null, chestFadeTimer = null; // the treasure chest opens once, then fades
    var chestBurstTimer = null, chestSpillTimer = null; // the staged beats of the super win

    var TREASURE_CHARS = ['celebrations/money-bag', 'celebrations/star',
      'celebrations/party', 'celebrations/sparkles', 'celebrations/gem'];

    /* The treasure chest — one SVG string, used small and locked in the
     * peek banner while the child thinks, and big in the overlay when
     * the guess opens it. No treasure-chest emoji exists, so this is
     * drawn: wood body, gold bands and lock, domed lid on a hinge, and
     * gold light that only shows once the lid is open. The coins at
     * the rim sit half under the closed lid, so a little treasure
     * already peeks out while the chest is locked. */
    var CHEST_SVG =
      '<svg viewBox="0 0 200 150" aria-hidden="true">' +
      '<defs><radialGradient id="chestGlow" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="#fff3b0" stop-opacity=".95"/>' +
      '<stop offset="55%" stop-color="#ffd94d" stop-opacity=".55"/>' +
      '<stop offset="100%" stop-color="#ffd94d" stop-opacity="0"/></radialGradient></defs>' +
      '<rect x="24" y="66" width="152" height="64" rx="10" fill="#7a4a21" stroke="#5d3413" stroke-width="3"/>' +
      '<rect x="54" y="66" width="10" height="64" fill="#f2b705"/>' +
      '<rect x="136" y="66" width="10" height="64" fill="#f2b705"/>' +
      '<rect x="86" y="80" width="28" height="30" rx="7" fill="#f2b705" stroke="#b8860b" stroke-width="2"/>' +
      '<circle cx="100" cy="90" r="5.5" fill="#5d3413"/><rect x="97.5" y="92" width="5" height="11" fill="#5d3413"/>' +
      '<circle cx="82" cy="64" r="7" fill="#ffd94d" stroke="#c98a04" stroke-width="2"/>' +
      '<circle cx="118" cy="64" r="7" fill="#ffd94d" stroke="#c98a04" stroke-width="2"/>' +
      '<ellipse class="chest-glow" cx="100" cy="58" rx="44" ry="16" fill="url(#chestGlow)" opacity="0"/>' +
      '<g class="chest-lid"><path d="M24,66 Q24,16 100,16 Q176,16 176,66 Z" fill="#a06a2c" stroke="#5d3413" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="94" y="18" width="12" height="48" fill="#f2b705"/>' +
      '<rect x="24" y="60" width="152" height="8" fill="#7a4a21"/></g>' +
      '</svg>';

    /* The big on-screen cheer for a correct Super guess: a fixed
     * nonverbal pop of glowing stars over the game (pointer-events
     * none, so it can never block a tap) that stays up while the
     * moves check the guess. The word lives only in a
     * screen-reader-only span for the aria-live announcement.
     * Hidden by the final celebration. */
    function showGuessCheer(proportion, remaining, isSuper) {
      var guessCheerEl = deps.getGuessCheerEl();
      if (!guessCheerEl) return;
      guessCheerEl.innerHTML =
        '<span class="guess-cheer-big" aria-hidden="true">' +
          deps.iconHtml('celebrations/glowing-star', 'lt-inline') +
          deps.iconHtml('celebrations/glowing-star', 'lt-after') +
          '</span><span class="guess-cheer-sr">SUPER!</span>';
      guessCheerEl.hidden = false;
      guessCheerEl.classList.toggle('super', !!isSuper);
      guessCheerEl.classList.remove('show');
      void guessCheerEl.offsetWidth; // restart the pop animation
      guessCheerEl.classList.add('show');
      if (guessCheerTimer) clearTimeout(guessCheerTimer);
      // The super cheer stays up through the chest's whole beat, so
      // the star pop is still there while the treasure spills.
      guessCheerTimer = setTimeout(hideGuessCheer, 2400);
    }
    function hideGuessCheer() {
      if (guessCheerTimer) { clearTimeout(guessCheerTimer); guessCheerTimer = null; }
      var guessCheerEl = deps.getGuessCheerEl();
      if (!guessCheerEl) return;
      guessCheerEl.hidden = true;
      guessCheerEl.classList.remove('show');
    }

    function mountChest() {
      /* Locked mini chests use the supplied closed-chest asset; the
       * big chest keeps its animated lid/glow choreography below. */
      var superChestMiniEl = deps.getSuperChestMiniEl();
      var superChestEl = deps.getSuperChestEl();
      if (superChestMiniEl) superChestMiniEl.innerHTML =
        deps.iconHtml('celebrations/treasure-chest-closed', 'chest-mini-icon');
      // The big chest carries its spilled pile with it: hidden until the
      // 'spill' beat, and it fades with the chest because it lives inside
      // the overlay.
      if (superChestEl) superChestEl.innerHTML = CHEST_SVG +
        '<div class="chest-pile" aria-hidden="true">' +
        ['celebrations/money-bag', 'celebrations/star', 'celebrations/gem',
         'celebrations/coin', 'celebrations/money-bag', 'celebrations/star',
         'celebrations/gem'].map(function (n) { return deps.iconHtml(n); }).join('') +
        '</div>';
    }

    /* The payoff, and the one moment in the game that looks and sounds
     * like nothing else — now a staged moment, not a single pop. Beat 1:
     * the whole screen flashes gold and the chest pops in big. Beat 2
     * (lid, delayed so the pop settles first): the lid swings open,
     * gold light spills out, and treasure bursts OUT of the chest.
     * Beat 3: a second, bigger burst, then treasure spilling at the
     * chest's feet — something that STAYS while the flying pieces are
     * gone. One falling wave still follows. The first burst and the wave
     * are exactly as they were, so reduced motion still sees the same
     * 30 + 26; the extra beats are skipped there. The chest fades on
     * its own before the maths checks the guess, so the reward and the
     * verification get separate beats. */
    function openTreasureChest() {
      var superChestEl = deps.getSuperChestEl();
      if (!superChestEl) return;
      hideTreasureChest(true);
      superChestEl.hidden = false;
      superChestEl.classList.remove('show', 'spill');
      void superChestEl.offsetWidth; // restart the pop animation
      superChestEl.classList.add('show');
      superChestEl.classList.add('open');
      chestBurst(30);
      starBurst(26, TREASURE_CHARS);
      if (!deps.reducedMotion()) {
        deps.showSuperFlash();
        chestBurstTimer = setTimeout(function () { chestBurst(24, 38); }, 450);
        chestSpillTimer = setTimeout(function () { superChestEl.classList.add('spill'); }, 750);
      }
      if (chestTimer) clearTimeout(chestTimer);
      chestTimer = setTimeout(function () { hideTreasureChest(); }, deps.reducedMotion() ? 300 : 2100);
    }

    function hideTreasureChest(now) {
      if (chestTimer) { clearTimeout(chestTimer); chestTimer = null; }
      if (chestFadeTimer) { clearTimeout(chestFadeTimer); chestFadeTimer = null; }
      if (chestBurstTimer) { clearTimeout(chestBurstTimer); chestBurstTimer = null; }
      if (chestSpillTimer) { clearTimeout(chestSpillTimer); chestSpillTimer = null; }
      var flashTimer = deps.getFlashTimer();
      if (flashTimer) { clearTimeout(flashTimer); deps.setFlashTimer(null); }
      var superFlashEl = deps.getSuperFlashEl();
      if (superFlashEl) { superFlashEl.hidden = true; superFlashEl.classList.remove('go'); }
      var superChestEl = deps.getSuperChestEl();
      if (!superChestEl || superChestEl.hidden) return;
      if (now) {
        superChestEl.hidden = true;
        superChestEl.classList.remove('open', 'show', 'fade', 'spill');
        return;
      }
      superChestEl.classList.add('fade');
      chestFadeTimer = setTimeout(function () {
        superChestEl.hidden = true;
        superChestEl.classList.remove('open', 'show', 'fade', 'spill');
      }, 350);
    }

    /* The falling star burst. Verbatim pre-extraction body
     * with the aria-hidden difference as the declared
     * deps.markAriaHidden flag (slice 12), at the exact
     * position cancellation's setAttribute occupied. */
    function starBurst(count, chars) {
      var host = deps.el('div', 'stars');
      if (deps.markAriaHidden) host.setAttribute('aria-hidden', 'true');
      chars = chars || ['celebrations/star', 'celebrations/sparkles',
        'celebrations/party', 'celebrations/heart'];
      var n = count || 26;
      for (var i = 0; i < n; i++) {
        var s = deps.iconSpan(chars[i % chars.length]);
        s.style.left = (4 + Math.random() * 92) + 'vw';
        s.style.top = (-4 - Math.random() * 10) + 'vh';
        s.style.animationDelay = (Math.random() * 0.5) + 's';
        host.appendChild(s);
      }
      document.body.appendChild(host);
      setTimeout(function () { host.remove(); }, 2600);
    }

    function chestBurst(count, size) {
      var superChestEl = deps.getSuperChestEl();
      if (!superChestEl) return;
      var r = superChestEl.getBoundingClientRect();
      var cx = r.left + r.width / 2 + window.scrollX, cy = r.top + r.height * 0.45 + window.scrollY;
      var host = deps.el('div', 'chest-burst');
      var n = count || 30;
      for (var i = 0; i < n; i++) {
        var s = deps.iconSpan(TREASURE_CHARS[i % TREASURE_CHARS.length]);
        s.style.left = cx + 'px';
        s.style.top = cy + 'px';
        if (size) s.style.fontSize = size + 'px';
        s.style.setProperty('--dx', (Math.random() * 280 - 140) + 'px');
        s.style.setProperty('--dy', (-40 - Math.random() * 130) + 'px');
        s.style.animationDelay = (Math.random() * 0.15) + 's';
        host.appendChild(s);
      }
      document.body.appendChild(host);
      setTimeout(function () { host.remove(); }, 1400);
    }

    return {
      mountChest: mountChest,
      openTreasureChest: openTreasureChest,
      hideTreasureChest: hideTreasureChest,
      chestBurst: chestBurst,
      starBurst: starBurst,
      showGuessCheer: showGuessCheer,
      hideGuessCheer: hideGuessCheer,
      TREASURE_CHARS: TREASURE_CHARS,
      CHEST_SVG: CHEST_SVG
    };
  }

  var api = { create: createQuestChest };
  root.QuestChest = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
