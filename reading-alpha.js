/* Word Solve — the ALPHABET LINE (reading-alpha.js).
 *
 * Part of the game (promoted from the scenario=alpha
 * experiment on 2026-12-28): when a word is completed, the
 * completed word stays in place in the equation bar and a
 * faint a–z line fades in across it — diagonally, lower-left
 * to upper-right — crossing exactly at the letter that was
 * just answered, so she can see that letter inside the
 * alphabet, with its two neighbours beside it. The answered
 * letter stands at full strength, the neighbours a step
 * behind, the rest faint; the word remains the main thing.
 * The line runs BEHIND the word's letters and every control
 * (the z-order and the card clip live in word-quest.css), and
 * the answered letter's box is much larger than the word's
 * other letters — the box is the station the line streams
 * through, its solid face standing in for the strip's own
 * target glyph.
 *
 * The line belongs to the completion moment ONLY: it is
 * never present while the question is open. The controller
 * (word-quest.js) re-renders the equation at every state
 * change and calls renderLine() after each render; the line
 * paints only when the equation shows the completed word
 * (a .q.revealed box), and any other render clears it.
 * Geometry is measured from the real revealed box, like the
 * decoding trace (reading-decode.js).
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its context (deps)
 * to create() once, at session setup. */
(function () {
  'use strict';

  function create(deps) {

    /* (Re)paint the alphabet line over the completed word,
     * crossing at the just-answered letter; clear it whenever
     * the equation is not showing a completed word. Called by
     * the controller after every equation render, and on
     * resize. */
    var ALPHA_CELL = 16, ALPHA_TILT = -18;
    function renderLine() {
      var host = deps.$('word-equation');
      var old = host.querySelector('.wq-alpha');
      if (old) old.remove();
      var cur = deps.cur();
      if (!cur || deps.mode() !== 'encoding' || cur.stage === 5) return;
      var targetSpan = host.querySelector('.q.revealed');
      if (!targetSpan) return; // the question is still open
      var unit = cur.word.units[cur.pos];
      if (!unit) return;
      var idx = unit.g.charCodeAt(0) - 97;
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
