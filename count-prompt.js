/* Count Solve — the DECODING question's voice: the spoken
 * prompt ("Tap" + the number's name, counting-voices'
 * speakPrompt) and the written prompt's glow, each part
 * lit in the shared .speaking style while its word
 * sounds: "Tap" on the prompt line first, then the
 * numeral as its name lands (the teaching beat of the
 * exercise: the printed numeral lit exactly as its
 * spoken name arrives). The glow is the door's own
 * report (onPart fires only when a beat really starts),
 * so a beat with no recording glows nothing — the
 * prompt today speaks the name alone, there being no
 * vouched "tap" clip yet (see speakPrompt in
 * counting-voices.js). The arrival's question and the
 * Hear again seat run this same path. Split from
 * count-quest.js at the size cap (2027-01-01); the
 * controller hands over its lookups at create. */
(function (root) {
  'use strict';

  function create(deps) {
    var byId = deps.byId;

    function clearGlow() {
      var p = byId('eq-prompt');
      if (p) p.classList.remove('speaking');
      var host = byId('count-equation');
      if (host) {
        var lit = host.querySelector('.speaking');
        if (lit) lit.classList.remove('speaking');
      }
    }

    function numeralEl() {
      var host = byId('count-equation');
      if (!host) return null;
      for (var i = 0; i < host.childNodes.length; i++) {
        if (host.childNodes[i].nodeName === 'SPAN') return host.childNodes[i];
      }
      return null;
    }

    /* The picked digit's own name, once (encoding's
     * feedback voice; speakName's contract at the door). */
    function speakDigitName(value, done) {
      var voices = deps.door();
      if (voices && voices.speakName) {
        voices.speakName(deps.token(), value, deps.voice(), done);
      } else if (done) done();
    }

    function speakPrompt(value, done) {
      clearGlow();
      var voices = deps.door();
      if (voices && voices.speakPrompt) {
        voices.speakPrompt(deps.token(), value, deps.voice(), {
          onPart: function (part) {
            var p = byId('eq-prompt');
            if (p) p.classList.toggle('speaking', part === 'tap');
            var num = numeralEl();
            if (num) num.classList.toggle('speaking', part === 'name');
          },
          done: function () { clearGlow(); if (done) done(); }
        });
      } else if (done) done();
    }

    return { speakPrompt: speakPrompt, clearGlow: clearGlow, speakDigitName: speakDigitName };
  }

  root.CountPrompt = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
