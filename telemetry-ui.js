'use strict';
/* Grown-ups / privacy-page statistics preference. The checkbox means
 * "share limited game statistics"; unchecking opts this browser out.
 * This is a preference, not parental consent. */
(function () {
  function init() {
    var box = document.querySelector('[data-analytics-sharing]');
    if (!box || !window.MathachooTelemetry) return;
    var note = document.querySelector('[data-analytics-note]');
    function render() {
      var optedOut = window.MathachooTelemetry.isOptedOut();
      var state = window.MathachooTelemetry.policyState
        ? window.MathachooTelemetry.policyState() : 'unknown';
      box.checked = !optedOut && state === 'on';
      box.disabled = state !== 'on' && !optedOut;
      if (!note) return;
      if (navigator.globalPrivacyControl === true) {
        note.textContent = 'Your browser sends a privacy signal, so game statistics are off.';
      } else if (optedOut) {
        note.textContent = 'Game statistics are off for this browser.';
      } else if (state === 'off') {
        note.textContent = 'Game statistics are unavailable here right now.';
      } else if (state === 'unknown') {
        note.textContent = 'Checking whether game statistics are available here…';
      }
    }
    box.addEventListener('change', function () {
      var persisted = window.MathachooTelemetry.setOptOut(!box.checked);
      if (!persisted && note) {
        note.textContent = 'This browser would not save the choice, so statistics stay off here.';
      } else if (note && navigator.globalPrivacyControl !== true) {
        note.textContent = box.checked
          ? 'Limited game statistics are on for this browser where policy allows.'
          : 'Game statistics are off for this browser.';
      }
      render();
    });
    window.addEventListener('storage', render);
    render();
    var polls = 0;
    var poll = setInterval(function () {
      render();
      if (++polls > 20 || window.MathachooTelemetry.policyState() !== 'unknown') {
        clearInterval(poll);
      }
    }, 500);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
