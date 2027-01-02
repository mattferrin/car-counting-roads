/* Word Solve — the ALPHABET BAND door (reading-alpha.js).
 *
 * This module is Word's door to the shared answer band
 * (answer-band.js, the one home of the answered state's
 * decoration — Matt's answered-boxes audition, rounds
 * 5–8, approved 2027-01-02). It owns WHEN Word paints
 * and WHAT the answer is — the completed word's letter
 * (renderLine, encoding) and the completed decoding
 * word's picture scatter (renderScatter); the band
 * owns how they look.
 *
 * When a word is completed, the completed word stays in
 * place in the equation bar and the band opens beneath
 * the bar's content: a meandering line the full width of
 * the card with the alphabet scattered around it, three
 * neighbours either side of the answered letter, the
 * letter's own station beneath its box wearing the
 * subdued burst — so she can see that letter inside the
 * alphabet. The answered letter is read off the revealed
 * box itself: for a two-letter unit the reveal boxes ONE
 * of its letters (word-quest.js, chosen at random for
 * the encounter), and the band keys to the letter that
 * was actually boxed.
 *
 * The band belongs to the completion moment ONLY: it is
 * never present while the question is open. The
 * controller (word-quest.js) re-renders the equation at
 * every state change and calls renderLine() after each
 * render; the band paints only when the equation shows
 * the completed word (a .q.revealed box), in encoding
 * mode, at any stage but the naked one — and any other
 * render clears it.
 *
 * History: until this build the module painted the
 * ALPHABET LINE itself — a stream running behind the
 * word across the whole card, on the walk-and-nudge
 * mechanism it shared with the number ribbon (the look
 * Matt iterated to approval in mock-ups, 2026-12-30).
 * The audition moved the decoration into the band
 * (nothing behind the content, ever), and the layout
 * moved to the band's one home; the letter stations'
 * palette stays in word-quest.css, where it always
 * lived. The mirrored pair is now two doors to one
 * room: this module and counting-alpha.js both delegate
 * to answer-band.js.
 *
 * Loaded before the controller, like reading-decode.js
 * and reading-naked.js; the controller hands its context
 * (deps) to create() once, at session setup. */
(function () {
  'use strict';

  function create(deps) {

    /* (Re)paint the alphabet band beneath the completed
     * word; clear it whenever the equation is not showing
     * a completed word. Called by the controller after
     * every equation render, and on resize. */
    function renderLine() {
      if (!window.AnswerBand) return;
      var seat = deps.$('wq-band');
      if (!seat) return;
      var cur = deps.cur();
      if (!cur || deps.mode() !== 'encoding' || cur.stage === 5) {
        window.AnswerBand.clear(seat); return;
      }
      var host = deps.$('word-equation');
      var targetSpan = host.querySelector('.q.revealed');
      if (!targetSpan) { window.AnswerBand.clear(seat); return; }
      var unit = cur.word.units[cur.pos];
      if (!unit) { window.AnswerBand.clear(seat); return; }
      /* The band keys to the letter the reveal actually
       * boxed: the revealed box's own glyph when it is a
       * single letter (always true for one-letter units,
       * and for a two-letter unit once word-quest.js has
       * split its reveal), else the unit's first letter. */
      var glyph = targetSpan.textContent.trim();
      var letter = glyph.length === 1 ? glyph : unit.g.charAt(0);
      if (letter < 'a' || letter > 'z') {
        window.AnswerBand.clear(seat); return;
      }
      window.AnswerBand.render({
        seat: seat, anchor: targetSpan,
        stations: window.AnswerBand.letterStations(letter),
        wrapCls: 'wq-alpha', pathCls: 'wq-alpha-path',
        u: window.AnswerBand.ALPHA_U });
    }

    /* The decoding picture scatter (Matt, 2027-01-01 for
     * the stage-4 page; extended to every decoding
     * completion 2027-01-02 — his DOG screenshot: 'It's
     * not on this one though. This one should do the
     * same thing.'): when a decoding encounter completes
     * and the correct picture stands as the answer, the
     * answered word's picture scatters across the band —
     * the shapes landing flourish's Word twin, through
     * the band's own pic stations, in the band's standard
     * neutral dress (answer-band.css). Any other state
     * clears it; outside decoding this door never touches
     * the seat (the letter band owns it there).
     * Post-answer only, like every band painting: the
     * scatter never precedes the answer it echoes. */
    function renderScatter() {
      if (!window.AnswerBand) return;
      if (deps.mode() !== 'decoding') return;
      var seat = deps.$('wq-band');
      if (!seat) return;
      var cur = deps.cur();
      if (!cur || !cur.done || !cur.word.pic) {
        window.AnswerBand.clear(seat); return;
      }
      var svg = '<svg class="wq-pic-svg" aria-hidden="true"><use href="#' +
        cur.word.pic + '"></use></svg>';
      window.AnswerBand.render({
        seat: seat,
        stations: window.AnswerBand.picStations(svg),
        wrapCls: 'ab-shapes ab-pic-scatter', pathCls: 'ab-line' });
    }

    return { renderLine: renderLine, renderScatter: renderScatter };
  }

  window.ReadingAlpha = { create: create };
})();
