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
 * (applySuperToCurrentProblem) and the promise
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
 * Entry (2026-12-25 rotation, UX 2026-12-28): a Super
 * exercise arrives through the scheduler's rotation, a
 * pattern-fork chest choice, or a committed/reserved Super
 * exercise (startSuperMystery's guards are unchanged,
 * Power/transfer obligations still cannot be skipped), and
 * applySuperToCurrentProblem is still idempotent for an
 * exercise whose own authorized mode is 'super'. Before the
 * keypad, the promise screen announces the chest: the big
 * locked chest, the hide-eyes character's speech bubble
 * ("Don't look!"), and one white go button ("Win a prize!" +
 * arrow) — no Back, no other button, no sound; tapping go
 * dismisses it into the keypad, and there is nothing behind
 * it to hit by habit. (Shipped wordless 2026-12-28; the words
 * and the deepened purple behind them are Matt's 2026-12-29
 * device-verdict revision: the button did not read as raised
 * and the screen never said the one rule that matters.) In the
 * dialog the promise persists: the locked chest sits
 * centred in the card below the Peek row (Peek above the
 * chest, in the corner — Matt, 2026-12-29), the ordinary
 * Back button is GONE (a Back
 * that peeked was the flaw Matt reported 2026-12-28: Ayan
 * hit it by ordinary-dialog habit and forfeited the chest),
 * and looking is the button in Back's own seat at the top
 * of the card (Matt, 2026-12-28 revision): peeking eyes and
 * the word Peek, nothing else — in that seat the function
 * always WAS peek in Super, now honestly labelled as such,
 * instead of a Back-labelled trap or a pill under the keys.
 * The confirm key promises the chest: check, arrow, chest.
 * A change here lands in both quests at once; the
 * twin-parity registry declares
 * these functions shared (hash-pinned in quest-super.js) and
 * its suite fails if a controller re-introduces a private
 * copy of any of them.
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
     * promise covers the screen ahead of the keypad —
     * the controllers' onClipsReady consults it so a Super that
     * started before the voices landed still waits on the
     * promise, never auto-opening past it. promiseWired latches
     * the go button's single click listener. */
    var promisePending = false;
    var promiseWired = false;
    /* The staged payoff flash (see the header note in
     * quest-chest.js for the beat-by-beat account). */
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
          deps.iconHtml('controls/eyes', 'lt-inline') + 'Peek';
        superPeekBtn.setAttribute('aria-label', 'Peek at the ' + T.things);
      }
      var keypadCloseBtn = deps.getKeypadCloseBtn();
      if (keypadCloseBtn) {
        keypadCloseBtn.innerHTML =
          deps.iconHtml('controls/back', 'keypad-back-arrow') +
          '<span class="keypad-back-label">Back</span>' +
          /* The keypad return art is the bundle's ACCENT role
           * (theme-consistency redesign): gold for cars, teal
           * for mermaids — a pairing that matches neither the
           * ones nor the tens role, which is why it is its own
           * role in the bundle. */
          '<svg class="keypad-return-art" viewBox="' +
          ((root.ThemeRuntime && root.ThemeRuntime.symFor(deps.getTheme(), 'accent') || {}).viewBox || '') +
          '" aria-hidden="true" focusable="false"><use href="#' +
          ((root.ThemeRuntime && root.ThemeRuntime.symFor(deps.getTheme(), 'accent') || {}).id || '') + '"></use></svg>';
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

    /* The Super dialog variant (2026-12-28; full rationale in
     * the file header): Back gone, Peek in Back's seat at the
     * top of the card wearing Back's own geometry (eyes +
     * "Peek" only), card chest centred below Peek (seat
     * corrected 2026-12-29: Peek above the chest, in the
     * corner), confirm = check → chest.
     * Outside Super every trace is removed again. */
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
          /* Just the eyes and the word — the Back label's own
           * span and conventions, with Peek's child text
           * ("Peek" — no period, like "Back"; Matt, 2026-12-29).
           * No faded chest (the card's big locked chest below
           * already carries the prize) and no world return art. */
          peekBtn.innerHTML =
            deps.iconHtml('controls/eyes', 'keypad-peek-icon') +
            '<span class="keypad-back-label">Peek</span>';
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

    /* The promise screen (2026-12-28; rationale in the file
     * header): one go button, no way past it but go. The
     * bubble ("Don't look!") is static markup; the go button
     * is painted here with its words ("Win a prize!") and the
     * shared arrow (2026-12-29 revision). */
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
          '<span class="super-promise-go-label">Win a prize!</span>' +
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
