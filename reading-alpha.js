/* Word Solve — the ALPHA EXPERIMENT (scenario=alpha only).
 *
 * One experiment rides the alpha state link: the alphabet
 * line. The controller (word-quest.js) creates this module
 * only for an alpha session; every other session never sees
 * it. Nothing here is stored, and there are no settings: the
 * experiment lives or dies by Matt's verdict on the link.
 * (Its original companion experiment, the alternating chant
 * voices, was promoted into the game itself on 2026-12-28 and
 * lives in reading-voices.js.)
 *
 * THE ALPHABET LINE: a faint a–z line runs diagonally through
 * the equation — lower-left to upper-right — crossing exactly
 * at the letter being asked for, so she can see that letter
 * inside the alphabet, with its two neighbours beside it. The
 * target letter stands at full strength, the neighbours a
 * step behind, the rest faint; the word remains the main
 * thing. Geometry is measured from the real target box, like
 * the decoding trace (reading-decode.js).
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its context (deps) to
 * create() once, at session setup. */
(function () {
  'use strict';

  function create(deps) {

    /* (Re)paint the alphabet line over the equation, crossing
     * at the current target letter. Called by the controller
     * after every equation render, and on resize. */
    var ALPHA_CELL = 16, ALPHA_TILT = -14;
    function renderLine() {
      var host = deps.$('word-equation');
      var old = host.querySelector('.wq-alpha');
      if (old) old.remove();
      var cur = deps.cur();
      if (!cur || deps.mode() !== 'encoding' || cur.stage === 5) return;
      var targetSpan = host.querySelector('.q');
      if (!targetSpan) return;
      var idx = deps.currentTarget().charCodeAt(0) - 97;
      if (idx < 0 || idx > 25) return;
      var wrap = deps.el('div', 'wq-alpha');
      wrap.setAttribute('aria-hidden', 'true');
      var strip = deps.el('div', 'wq-alpha-strip');
      'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (g, i) {
        strip.appendChild(deps.el('span',
          i === idx ? 'wq-alpha-target'
            : Math.abs(i - idx) === 1 ? 'wq-alpha-near' : null, g));
      });
      wrap.appendChild(strip);
      host.appendChild(wrap);
      var cx = targetSpan.offsetLeft + targetSpan.offsetWidth / 2;
      var cy = targetSpan.offsetTop + targetSpan.offsetHeight / 2;
      var ox = (idx + 0.5) * ALPHA_CELL;
      strip.style.transformOrigin = ox + 'px 50%';
      strip.style.transform = 'translate(' + (cx - ox) + 'px,' +
        (cy - strip.offsetHeight / 2) + 'px) rotate(' + ALPHA_TILT + 'deg)';
    }

    return { renderLine: renderLine };
  }

  window.ReadingAlpha = { create: create };
})();
