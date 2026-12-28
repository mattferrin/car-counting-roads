/* Subject badges: the app's glyph circles shrunk to a cue for
 * Parental Settings (built and placed by word-quest-settings.js,
 * their only consumer). One circle per subject — a digit for
 * Numbers, a letter for Words; the mixed badge is the two
 * circles overlapped, never an operator between them: the
 * subjects coexist, they do not compute. Fill and ink are the
 * operation medallion's own tokens (--mh-op-tint #EAE6DA,
 * --mh-op-ink #2F3E50); on a category header band the circles
 * go white, as the band's medallion does. Glyph baselines use
 * the picker circles' measured lifts (digit 0.344, letter
 * 0.266 of font size), so each glyph centres on its ink, not
 * its box. Pure string builders: no DOM, no state. */
(function (root) {
  'use strict';
  function circle(cx, glyph, fill, front) {
    return '<circle cx="' + cx + '" cy="12" r="11" fill="' + fill + '"' +
      (front ? ' stroke="#fff" stroke-width="1.5"' : '') + '/>' +
      '<text x="' + cx + '" y="' + (glyph === 'a' ? '15.7' : '16.8') +
      '" font-size="14" font-weight="800" text-anchor="middle" ' +
      'fill="#2F3E50">' + glyph + '</text>';
  }
  function svg(kind, onBand) {
    var fill = onBand ? '#fff' : '#EAE6DA';
    if (kind === 'mixed') {
      return '<svg viewBox="0 0 37 24" aria-hidden="true">' +
        circle(11.5, '3', fill, false) + circle(25.5, 'a', fill, true) +
        '</svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      circle(12, kind === 'numbers' ? '3' : 'a', fill, false) + '</svg>';
  }
  root.SubjectBadges = { svg: svg };
})(typeof window === 'undefined' ? globalThis : window);
