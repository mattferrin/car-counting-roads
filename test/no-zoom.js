/* No-zoom guard (test only): keep the whole math demonstration visible.
 * Pinch-to-zoom and double-tap zoom are off on every game page.
 * The viewport tag alone is not enough — iPhone Safari has ignored
 * user-scalable=no since iOS 10 — so this is the layer that actually
 * stops a pinch: a two-finger move is a pinch, never a game move, so it
 * is cancelled before the browser can start zooming. Single-finger
 * moves are never touched, so scrolling and dragging still work, and
 * there is deliberately no double-tap timing guard here: swallowing a
 * fast second tap would eat a real game move. Double-tap zoom itself is
 * handled by touch-action: manipulation in storybook.css. */
(function (root) {
  'use strict';
  function prevent(event) { event.preventDefault(); }
  function onTouchMove(event) {
    if (event.touches && event.touches.length > 1) event.preventDefault();
  }
  function install(doc) {
    if (!doc || !doc.addEventListener || doc.__countingNoZoom) return false;
    doc.__countingNoZoom = true;
    // Old iOS Safari pinch-gesture events.
    doc.addEventListener('gesturestart', prevent, { passive: false });
    doc.addEventListener('gesturechange', prevent, { passive: false });
    doc.addEventListener('gestureend', prevent, { passive: false });
    // Two fingers moving = a pinch, never a game move.
    doc.addEventListener('touchmove', onTouchMove, { passive: false });
    // Double-tap zoom fallback (desktop browsers).
    doc.addEventListener('dblclick', prevent, { passive: false });
    return true;
  }
  if (typeof document !== 'undefined') install(document);
  var api = { install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NoZoom = api;
})(typeof window === 'undefined' ? globalThis : window);
