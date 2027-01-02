/* Count Solve — the NUMBER BAND door (counting-alpha.js).
 *
 * This module is Count's door to the shared answer band
 * (answer-band.js, the one home of the answered state's
 * decoration — Matt's answered-boxes audition, rounds
 * 5–8, approved 2027-01-02). It owns WHEN Count paints
 * and WHAT the answer is; the band owns how it looks.
 *
 * When an exercise completes, the committed number stays
 * in place — in the question box for encoding, where its
 * question was asked; in the equation bar for decoding,
 * whose numeral stands there asking and answered alike —
 * and the band opens beneath the question's content: a
 * meandering line the full width of the card with the
 * number's neighbourhood scattered around it, three
 * neighbours either side, the answer's own station
 * beneath the answer wearing the subdued burst. Past
 * zero the window runs into the negatives, spun a
 * half-turn around zero, their minus riding inside the
 * box as normal notation ("-3") — never choices, never
 * answers (Matt, 2026-12-30).
 *
 * The band belongs to the completion moment ONLY: it is
 * never present while the question is open. The
 * controller (count-quest.js) re-renders the equation at
 * every state change and calls renderLine() after each
 * render; the band paints only when the answered surface
 * shows a committed number, and any other render clears
 * it. Both operations get it — a committed number is a
 * committed number — each in its own question's home: the
 * question box's band for encoding, the bar's band for
 * decoding.
 *
 * History: until this build the module painted the
 * number RIBBON itself — a stream running behind the
 * answered box across the whole card, on the mirrored
 * walk-and-nudge mechanism it shared with the alphabet
 * line. The audition moved the decoration into the band
 * (nothing behind the content, ever), and the layout
 * moved to the band's one home; the palette went with it
 * (answer-band.css). The mirrored pair is now two doors
 * to one room: this module and reading-alpha.js both
 * delegate to answer-band.js, and counting-alpha.test.cjs
 * pins the shared constants and palette there.
 *
 * Loaded before the controller; the controller hands its
 * context (deps) to create() once, at session setup. */
(function () {
  'use strict';

  function create(deps) {

    /* (Re)paint the number band beneath the committed
     * number; clear it whenever the answered surface is
     * not showing a committed number. Called by the
     * controller after every equation render, and on
     * resize. Each operation paints into its own seat and
     * clears the other's, so no band outlives its
     * encounter's surface. */
    function renderLine() {
      if (!window.AnswerBand) return;
      var cur = deps.cur();
      var encSeat = deps.$('cq-band');
      var decSeat = deps.$('cq-band-dec');
      var decoding = !!(cur && cur.decoding);
      var seat = decoding ? decSeat : encSeat;
      window.AnswerBand.clear(decoding ? encSeat : decSeat);
      if (!cur || !seat) { window.AnswerBand.clear(seat); return; }
      var targetSpan = null;
      if (decoding) {
        /* Decoding's station is its given numeral — but
         * only once the exercise is finished: while the
         * question is open the numeral stands alone,
         * bandless. */
        if (!(cur.done || cur.complete)) {
          window.AnswerBand.clear(seat); return;
        }
        targetSpan = deps.$('count-equation').querySelector('span');
      } else {
        targetSpan = deps.$('question-box').querySelector('.q.revealed');
      }
      if (!targetSpan) { window.AnswerBand.clear(seat); return; }
      window.AnswerBand.render({
        seat: seat, anchor: targetSpan,
        stations: window.AnswerBand.numberStations(cur.value),
        wrapCls: 'cq-num', pathCls: 'cq-num-path',
        u: window.AnswerBand.NUM_U });
    }

    return { renderLine: renderLine };
  }

  window.CountingAlpha = { create: create };
})();
