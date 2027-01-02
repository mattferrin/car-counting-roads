/* Word Solve — THE EQUATION (word-equation.js).
 *
 * The question, as an equation: one renderer for every
 * encounter kind — known letters are plain spans, the
 * asked-for unit is the dashed ? box (.q), a completed word
 * reveals its answer in the box (.q.revealed); boxed spans
 * come from the centring module (reading-glyph-centre.js).
 *
 * Split from word-quest.js at the size cap (2027-01-02), in
 * the word-stage.js / reading-chant.js shape: the controller
 * passes its live state through deps — the encounter through
 * a getter, the element builder, the target rule and the
 * alphabet line as values — and binds the returned render
 * to the same local name, so no call site changed. Loaded
 * by word-quest.html immediately before the controller. */
(function () {
  'use strict';

  function create(deps) {
    var el = deps.el;

    function boxedSpan(cls, text) { return window.ReadingGlyphCentre ? window.ReadingGlyphCentre.boxed(cls, text) : el('span', cls, text); }
    function revealedSpan(host, u, text) { return window.ReadingGlyphCentre ? window.ReadingGlyphCentre.revealedInto(host, el, boxedSpan, u, text, deps.cur()) : boxedSpan('q revealed', text); }
    function renderEquation(revealed) {
      var cur = deps.cur();
      var host = deps.$('word-equation');
      host.textContent = '';
      if (!cur) return;
      var target = cur.stage === 5 ? -1 : cur.stage === 4 ? cur.pos
        : deps.targetPos({ id: cur.id, stage: cur.stage });
      cur.word.units.forEach(function (u, i) {
        appendUnitSpan(host, u, i, target, revealed);
      });
    /* One unit of the equation: the asked multi-letter unit
     * renders as per-letter seats (the submit door's
     * renderer); the asked single letter is the ? box with
     * the standing preview painted in; a completed word
     * reveals its answer in the box (a two-letter unit's
     * reveal boxes its letters separately — revealedSpan,
     * the FISH ruling); a stage-4 unit still to
     * come is a box of ?s; anything else stands plain. */
    function appendUnitSpan(host, u, i, target, revealed) {
      var filled = cur['filled' + i] || '';
      if (i === target && !revealed && u.g.length > 1) {
        window.ReadingSubmit.appendUnitSeats(el, boxedSpan, host, cur, u, filled);
        return;
      }
      var span;
      if (i === target && !revealed) {
        span = boxedSpan('q', filled + '?'.repeat(u.g.length - filled.length));
        if (cur.preview) window.ReadingSubmit.paintPreview(el, span, cur.preview);
      } else if (i === target && revealed) {
        span = revealedSpan(host, u, filled || u.g);
      } else if (cur.stage === 4 && i > cur.pos) {
        span = boxedSpan('q', '?'.repeat(u.g.length));
      } else {
        span = el('span', null, filled || u.g);
      }
      host.appendChild(span);
    }

      host.setAttribute('aria-label', 'Word: ' + cur.word.word +
        (target >= 0 && !revealed ? ' — find the missing letter' : ''));
      if (window.ReadingGlyphCentre) window.ReadingGlyphCentre.centreAll(host);
      if (deps.alpha) deps.alpha.renderLine();
    }

    return { render: renderEquation };
  }

  window.WordEquation = { create: create };
})();
