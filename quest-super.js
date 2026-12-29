/* Quest Super — the shared Super Mystery core of the two
 * Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 11, planners/routes/
 * presentation residue).
 *
 * What lives here, single-source: the super flash
 * (showSuperFlash), the super UI paint (updateSuperUI,
 * including the Super dialog variant painted by
 * paintSuperDialog), the Super Mystery entry
 * (startSuperMystery), turning the current problem super
 * (applySuperToCurrentProblem) and the wordless promise
 * screen that now opens every Super exercise
 * (showSuperPromise / dismissSuperPromise /
 * hideSuperPromise / superPromisePending). These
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

  /* The one inline-SVG right arrow, shared by the promise
   * screen's go button and the Super dialog's confirm key:
   * stroke currentColor, the plus-badge pattern, so the way
   * forward reads the same in both places. */
  function arrowSvg(cls) {
    return '<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M4 12h13M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.5" ' +
      'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function createQuestSuper(deps) {
    /* Promise-screen state is factory instance state (the
     * quest-chest timer precedent): only the promise functions
     * below read or write it. promisePending is true while the
     * wordless promise covers the screen ahead of the keypad —
     * the controllers' onClipsReady consults it so a Super that
     * started before the voices landed still waits on the
     * promise, never auto-opening past it. promiseWired latches
     * the go button's single click listener. */
    var promisePending = false;
    var promiseWired = false;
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
      var superHidden = deps.getSuperHidden();
      var superPeekEl = deps.getSuperPeekEl();
      if (superPeekEl) superPeekEl.hidden = !superHidden;
      var superPeekBtn = deps.getSuperPeekBtn();
      if (superPeekBtn) {
        superPeekBtn.innerHTML =
          deps.iconHtml('controls/eyes', 'lt-inline') + 'Peek.';
        superPeekBtn.setAttribute('aria-label', 'Peek at the ' + T.things);
      }
      var keypadCloseBtn = deps.getKeypadCloseBtn();
      if (keypadCloseBtn) {
        keypadCloseBtn.innerHTML =
          deps.iconHtml('controls/back', 'keypad-back-arrow') +
          '<span class="keypad-back-label">Back</span>' +
          '<svg class="keypad-return-art" viewBox="0 0 44 26" aria-hidden="true" focusable="false"><use href="#' +
          (deps.getTheme() === 'mermaids' ? 'mermaid-teal' : 'car-gold') + '"></use></svg>';
        keypadCloseBtn.setAttribute('aria-label', superHidden
          ? 'Peek at the ' + T.things : 'Back to the ' + T.things);
      }
      /* Leaving Super (a peek, a new problem) takes the promise
       * screen down with it; entering or staying in Super is
       * painted by paintSuperDialog below. */
      if (!superHidden) hideSuperPromise();
      paintSuperDialog(superHidden, T);
      document.body.classList.toggle('super-hidden', superHidden);
      deps.updateChoiceState();
      deps.updatePredictionControl();
    }

    /* The Super dialog variant (2026-12-28): while the objects
     * hide, the keypad dialog itself carries the promise — the
     * locked chest sits at the top of the card, the ordinary
     * Back button is GONE (a hidden Back that peeked was the
     * old flaw: Ayan hit it by ordinary-dialog habit and
     * forfeited the chest), looking is its own obvious button
     * under the keys (peeking eyes, the word Peek, a faded
     * chest showing what looking costs, the world return art),
     * and the confirm key promises the chest: check, arrow,
     * chest. Outside Super every trace is removed again: Back
     * restored, Peek and the card chest hidden, the confirm key
     * back to its plain check. The elements live in both quest
     * pages' dialog markup; updateSuperUI repaints them on
     * every call, exactly as it already repainted keypadClose. */
    function paintSuperDialog(superHidden, T) {
      var dialogChest = document.getElementById('keypad-super-chest');
      if (dialogChest) {
        dialogChest.hidden = !superHidden;
        if (superHidden) {
          dialogChest.innerHTML =
            deps.iconHtml('celebrations/treasure-chest-closed', 'keypad-super-chest-icon');
        }
      }
      var keypadCloseBtn = deps.getKeypadCloseBtn();
      if (keypadCloseBtn) keypadCloseBtn.hidden = superHidden;
      var peekBtn = document.getElementById('keypad-peek');
      if (peekBtn) {
        peekBtn.hidden = !superHidden;
        if (superHidden) {
          peekBtn.innerHTML =
            deps.iconHtml('controls/eyes', 'lt-inline') + '<span>Peek.</span>' +
            '<span class="keypad-peek-chest-faded">' +
            deps.iconHtml('celebrations/treasure-chest-closed', 'lt-inline') + '</span>' +
            '<svg class="keypad-peek-art" viewBox="0 0 44 26" aria-hidden="true" focusable="false"><use href="#' +
            (deps.getTheme() === 'mermaids' ? 'mermaid-teal' : 'car-gold') + '"></use></svg>';
          peekBtn.setAttribute('aria-label', 'Peek at the ' + T.things);
        }
      }
      var keypadOk = document.getElementById('keypad-ok');
      if (keypadOk) {
        keypadOk.classList.toggle('super-confirm', superHidden);
        keypadOk.innerHTML = superHidden
          ? deps.iconHtml('controls/check', 'keypad-check-icon') + arrowSvg('keypad-ok-arrow') +
            deps.iconHtml('celebrations/treasure-chest-closed', 'keypad-ok-chest-icon')
          : deps.iconHtml('controls/check', 'keypad-check-icon');
        keypadOk.setAttribute('aria-label', superHidden
          ? 'Guess this answer to open the treasure chest' : 'Guess this answer');
      }
    }

    /* The promise screen (2026-12-28): a Super exercise no
     * longer drops the child straight into the keypad — first
     * this wordless full-screen promise announces the chest:
     * the big locked chest, the no-looking sign, and one white
     * go button (chest + arrow). No Back, no other button, no
     * words, no sound. Tapping go dismisses it into the keypad;
     * there is no other way past it and nothing behind it to
     * hit by habit. */
    function showSuperPromise() {
      var promiseEl = document.getElementById('super-promise');
      if (!promiseEl) { deps.openKeypad(true); return; }
      var chestEl = document.getElementById('super-promise-chest');
      if (chestEl) {
        chestEl.innerHTML =
          deps.iconHtml('celebrations/treasure-chest-closed', 'super-promise-chest-icon');
      }
      var goBtn = document.getElementById('super-promise-go');
      if (goBtn) {
        goBtn.innerHTML =
          deps.iconHtml('celebrations/treasure-chest-closed', 'super-promise-go-icon') +
          arrowSvg('super-promise-arrow');
        if (!promiseWired) {
          promiseWired = true;
          goBtn.addEventListener('click', dismissSuperPromise);
        }
      }
      promisePending = true;
      promiseEl.hidden = false;
    }

    function dismissSuperPromise() {
      promisePending = false;
      var promiseEl = document.getElementById('super-promise');
      if (promiseEl) promiseEl.hidden = true;
      deps.openKeypad(true);
    }

    /* Take the promise down WITHOUT opening the keypad (a peek
     * or a new problem already moved the child on). */
    function hideSuperPromise() {
      promisePending = false;
      var promiseEl = document.getElementById('super-promise');
      if (promiseEl) promiseEl.hidden = true;
    }

    function superPromisePending() { return promisePending; }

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
      /* Real play always lands on the promise screen first;
       * the one shortcut is a /test/ preview state link that
       * names the dialog stage itself (kind=super&stage=dialog),
       * which exists to sanity-check the dialog and so opens
       * the keypad directly. */
      var preview = root.QuestPreview;
      if (preview && preview.active && preview.spec &&
          preview.spec.kind === 'super' && preview.spec.stage === 'dialog') {
        deps.openKeypad(true);
      } else {
        showSuperPromise();
      }
    }

    return {
      showSuperFlash: showSuperFlash,
      updateSuperUI: updateSuperUI,
      startSuperMystery: startSuperMystery,
      applySuperToCurrentProblem: applySuperToCurrentProblem,
      showSuperPromise: showSuperPromise,
      hideSuperPromise: hideSuperPromise,
      superPromisePending: superPromisePending
    };
  }

  var api = { create: createQuestSuper };
  root.QuestSuper = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
