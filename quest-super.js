/* Quest Super — the shared Super Mystery core of the two
 * Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 11, planners/routes/
 * presentation residue).
 *
 * What lives here, single-source: the super flash
 * (showSuperFlash), the super UI paint (updateSuperUI), the
 * Super Mystery entry (startSuperMystery) and turning the
 * current problem super (applySuperToCurrentProblem). These
 * functions were byte-identical in both controllers.
 *
 * State: superMode / superHidden / flashTimer and the super
 * DOM slots stay controller slots — other controller code
 * (and quest-chest.js, slice 7, for flashTimer) reads and
 * writes them directly — so the factory reaches them through
 * get/set deps accessor pairs over the hosting controller's
 * own var slots: one slot per variable, never a copy, direct
 * slot reads and writes in the same call order and on the
 * same synchronous paths as the mirrored bodies, so no call
 * timing changes by construction. profile / solved /
 * animating / solution / powerTen / theme arrive through
 * plain getters; THEMES is the hosting page's own theme table
 * passed as a value. refreshProfile (quest-boot.js, slice 11)
 * is apply-wrapped; hideTreasureChest (quest-chest.js),
 * openKeypad (quest-keypad.js), setIntroCaption and iconHtml
 * (quest-dom.js) and updatePredictionControl
 * (quest-prediction.js) are the same function objects the
 * controllers held; updateChoiceState — a declared twin
 * difference in the controllers — is apply-wrapped.
 *
 * Behaviour is the verbatim pre-extraction behaviour: the
 * ONLY way into a Super Mystery is still the pattern fork's
 * chest stamp choice (startSuperMystery's guards are
 * unchanged, Power/transfer obligations still cannot be
 * skipped), and applySuperToCurrentProblem is still
 * idempotent for an exercise whose own authorized mode is
 * 'super'. A change here lands in both quests at once; the
 * twin-parity registry declares these functions shared
 * (hash-pinned in quest-super.js) and its suite fails if a
 * controller re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestSuper(deps) {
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
    function showSuperFlash() {
      var superFlashEl = deps.getSuperFlashEl();
      if (!superFlashEl) return;
      superFlashEl.hidden = false;
      superFlashEl.classList.remove('go');
      void superFlashEl.offsetWidth; // restart the wash animation
      superFlashEl.classList.add('go');
      if (deps.getFlashTimer()) clearTimeout(deps.getFlashTimer());
      deps.setFlashTimer(setTimeout(function () {
        var elNow = deps.getSuperFlashEl();
        if (elNow) { elNow.hidden = true; elNow.classList.remove('go'); }
      }, 900));
    }

    function updateSuperUI() {
      deps.refreshProfile();
      var T = deps.themes[deps.getTheme()];
      var superPeekEl = deps.getSuperPeekEl();
      if (superPeekEl) superPeekEl.hidden = !deps.getSuperHidden();
      var superPeekBtn = deps.getSuperPeekBtn();
      if (superPeekBtn) {
        superPeekBtn.innerHTML =
          deps.iconHtml('controls/eyes', 'lt-inline') + 'Peek.';
        superPeekBtn.setAttribute('aria-label', 'Peek at the ' + T.things);
      }
      var keypadCloseBtn = deps.getKeypadCloseBtn();
      if (keypadCloseBtn) {
        keypadCloseBtn.innerHTML = '<span class="keypad-back-arrow" aria-hidden="true">\u2190</span>' +
          '<span class="keypad-back-label">Back</span>' +
          '<svg class="keypad-return-art" viewBox="0 0 44 26" aria-hidden="true" focusable="false"><use href="#' +
          (deps.getTheme() === 'mermaids' ? 'mermaid-teal' : 'car-gold') + '"></use></svg>';
        keypadCloseBtn.setAttribute('aria-label', deps.getSuperHidden()
          ? 'Peek at the ' + T.things : 'Back to the ' + T.things);
      }
      document.body.classList.toggle('super-hidden', deps.getSuperHidden());
      deps.updateChoiceState();
      deps.updatePredictionControl();
    }

    function startSuperMystery() {
      deps.refreshProfile();
      if (!deps.getSolved() || deps.getAnimating() || !deps.getProfile().mentalAnswer ||
          (deps.getPowerTen() && deps.getPowerTen().reviewPending())) return;
      /* The ONLY way into a Super Mystery: the pattern fork's chest
       * stamp choice, starting the exact pre-drawn problem behind
       * it. There is no standalone banner entry — when no genuine
       * chest choice is on offer this does nothing. Power + transfer
       * obligations are non-optional: startChoice honours a pending
       * Power lesson by reserving the choice across it, and with no
       * choice started there is nothing here that may skip them. */
      if (deps.getPowerTen() && deps.getPowerTen().startChoice('chest')) return;
      if (deps.getPowerTen() && (deps.getPowerTen().powerPending() ||
          (deps.getPowerTen().transferNext && deps.getPowerTen().transferNext()))) return;
    }

    /* Turn the CURRENT problem super — same numbers, objects hidden,
     * keypad open. Idempotent: newProblem's tail funnels through
     * here for an exercise whose own authorized mode is 'super'
     * (a pattern chest choice, a reservation, a committed resume) —
     * the mode belongs to that exercise, never to the visit. */
    function applySuperToCurrentProblem() {
      deps.refreshProfile();
      if (!deps.getSolution() || deps.getSolved() || deps.getSuperHidden() || !deps.getProfile().mentalAnswer) return;
      if (deps.getSolution().moves.length === 0) return;
      deps.setSuperMode(true);
      deps.setSuperHidden(true);
      deps.hideTreasureChest(true);
      updateSuperUI();
      deps.setIntroCaption();
      deps.openKeypad(true);
    }

    return {
      showSuperFlash: showSuperFlash,
      updateSuperUI: updateSuperUI,
      startSuperMystery: startSuperMystery,
      applySuperToCurrentProblem: applySuperToCurrentProblem
    };
  }

  var api = { create: createQuestSuper };
  root.QuestSuper = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
