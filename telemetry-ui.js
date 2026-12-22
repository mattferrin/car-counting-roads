'use strict';
/* Parental settings / privacy-page statistics preference. The checkbox shows
 * the saved sharing preference for this browser and is always
 * changeable, including while statistics are unavailable here, so a
 * choice can be made ahead of time. The note under it describes the
 * effective state right now. This is a preference, not parental
 * consent. Rendering is driven by the client's change subscription;
 * there is no polling. */
(function () {
  function noteFor(state) {
    if (!state.storageReadable && !state.sessionOnly) {
      return 'We can’t read your saved choice in this browser, so ' +
        'game statistics are off here. You can still try the choice above.';
    }
    if (state.preferenceOptedOut) {
      return 'Game statistics are off for this browser.';
    }
    if (state.privacySignalBlocks) {
      return 'Your browser sends a privacy signal, so game statistics ' +
        'are off now. We don’t sell or share your information or use ' +
        'it for ads. ' + (state.gpcEffectiveLabel
          ? 'From ' + state.gpcEffectiveLabel + ', anonymous game ' +
            'totals will be on where available unless you turn ' +
            'sharing off above.'
          : 'Anonymous game totals will stay off until a future ' +
            'date announced at least 30 days ahead, and will turn ' +
            'on then where available unless you turn sharing off above.');
    }
    if (state.collectionHeldForNotice) {
      return 'Your browser sends a privacy signal, and we honor it: ' +
        'nothing is sold or shared, and there are no ads. ' +
        'Anonymous game totals are off until you answer the ' +
        'privacy-signal notice on this page.';
    }
    if (state.policyState === 'on') {
      return state.privacySignal
        ? 'Your browser sends a privacy signal, and we honor it: ' +
          'nothing is sold or shared, and there are no ads. ' +
          'Anonymous game totals are on unless you turn sharing off above.'
        : 'Limited game statistics are on for this browser.';
    }
    if (state.policyState === 'off') {
      var unavailable = 'Game statistics are unavailable here right now.';
      if (state.privacySignal) {
        unavailable = 'Your browser sends a privacy signal, and we ' +
          'honor it: nothing is sold or shared, and there are no ' +
          'ads. ' + unavailable;
      }
      return unavailable + (state.storedPreference === '0'
        ? ' Your choice above is saved.'
        : ' You can still set your choice above, and it will be saved.');
    }
    return 'Checking whether game statistics are available here…';
  }

  /* Bind every statistics choice under a root: the Parental
   * settings disclosure, the standalone privacy page, and the
   * privacy overlay (whose content is fetched after load, so
   * adult-nav.js calls bind() again for the injected copy). All
   * bound choices stay in sync through the client's subscription. */
  function bind(root) {
    if (!window.MathachooTelemetry) return;
    var client = window.MathachooTelemetry;
    var scopeRoot = root || document;
    var boxes = scopeRoot.querySelectorAll
      ? Array.from(scopeRoot.querySelectorAll(
          '[data-analytics-sharing]'))
      : [scopeRoot.querySelector('[data-analytics-sharing]')]
          .filter(Boolean);
    boxes.forEach(function (box) {
        if (box.dataset && box.dataset.analyticsBound) return;
        if (box.dataset) box.dataset.analyticsBound = 'true';
        var scope = (box.closest && (box.closest('fieldset') ||
          box.closest('.adult-overlay-content') ||
          box.closest('main'))) || document;
        var note = scope.querySelector('[data-analytics-note]');
        /* A save failure is held here, in UI state, so later renders
         * (a delayed policy answer, another tab) cannot clobber it.
         * It clears on the next choice that saves successfully. */
        var saveFailed = false;
        function render(state) {
          state = state || client.snapshot();
          box.checked = !state.preferenceOptedOut;
          box.disabled = false;
          if (!note) return;
          note.textContent = saveFailed
            ? 'This browser would not save your choice, so game ' +
              'statistics stay off here for now. You can try again.'
            : noteFor(state);
        }
        box.addEventListener('change', function () {
          var persisted = client.setOptOut(!box.checked);
          saveFailed = !persisted;
          render();
        });
        if (client.subscribe) client.subscribe(render);
        render();
      });
  }
  window.MathachooTelemetryUI = { bind: bind };
  function init() { bind(document); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
