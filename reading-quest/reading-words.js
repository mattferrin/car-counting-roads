/* Word Quest (prototype) — word data and keyboard-window logic.
 *
 * Data model: each word is a list of spelling units (graphemes),
 * one per letter position for the starter CVC set, each carrying
 * the sound it makes AT THAT POSITION. A rival note exists only
 * where it is true: another spelling that makes the same sound in
 * some other word (taught at the party, never used as a choice).
 *
 * Pure logic, no DOM, no storage. Loaded by reading-quest.html;
 * required by reading-quest.test.cjs in Node.
 */
(function (root) {
  'use strict';

  var ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

  var WORDS = [
    { id: 'cat', word: 'cat', pic: 'pic-cat',
      units: [{ g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ah' }, { g: 't', sound: 'tuh' }],
      rival: { pos: 0, text: 'K says kuh too — KITE! CAT takes C.' } },
    { id: 'dog', word: 'dog', pic: 'pic-dog',
      units: [{ g: 'd', sound: 'duh' }, { g: 'o', sound: 'aw' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'sun', word: 'sun', pic: 'pic-sun',
      units: [{ g: 's', sound: 'sss' }, { g: 'u', sound: 'uh' }, { g: 'n', sound: 'nnn' }],
      rival: { pos: 0, text: 'C says sss too — CITY! SUN takes S.' } },
    { id: 'pig', word: 'pig', pic: 'pic-pig',
      units: [{ g: 'p', sound: 'puh' }, { g: 'i', sound: 'ih' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'bus', word: 'bus', pic: 'pic-bus',
      units: [{ g: 'b', sound: 'buh' }, { g: 'u', sound: 'uh' }, { g: 's', sound: 'sss' }],
      rival: null },
    { id: 'hen', word: 'hen', pic: 'pic-hen',
      units: [{ g: 'h', sound: 'huh' }, { g: 'e', sound: 'eh' }, { g: 'n', sound: 'nnn' }],
      rival: null },
  ];

  function wordById(id) {
    for (var i = 0; i < WORDS.length; i++) if (WORDS[i].id === id) return WORDS[i];
    return null;
  }

  /* Every window of 3 consecutive keys in the letter's QWERTY row
   * that contains the letter — one per possible position of the
   * letter in the window (1st, 2nd, 3rd), where the row allows. */
  function windowsFor(letter) {
    var out = [];
    for (var r = 0; r < ROWS.length; r++) {
      var row = ROWS[r];
      var idx = row.indexOf(letter);
      if (idx < 0) continue;
      for (var start = idx - 2; start <= idx; start++) {
        if (start < 0 || start + 2 >= row.length) continue;
        out.push({ letters: row.slice(start, start + 3).split(''),
          row: row, start: start, pos: idx - start });
      }
    }
    return out;
  }

  function pickWindow(letter, rng) {
    var wins = windowsFor(letter);
    return wins[Math.floor((rng || Math.random)() * wins.length)];
  }

  /* The two keyboard rows shown under the trio: the target's own
   * row, plus the A-row (or the Z-row when the target is in the
   * A-row) — its place on the real keyboard. */
  function displayRows(letter) {
    for (var r = 0; r < ROWS.length; r++) {
      if (ROWS[r].indexOf(letter) >= 0) {
        var second = ROWS[r] === ROWS[1] ? ROWS[2] : ROWS[1];
        return [ROWS[r], second];
      }
    }
    return [];
  }

  /* Chant text for the unit at `pos`. First letter (and middle):
   * WORD — sound sound WORD — WORD. Last letter flips, per Matt's
   * examples ("cat — c c cat — cat"; "cat — cat t t cat"). */
  function chantParts(wordObj, pos) {
    var w = wordObj.word.toUpperCase();
    var s = wordObj.units[pos].sound;
    if (pos === wordObj.units.length - 1 && pos !== 0) {
      return [w, w + ' ' + s + ' ' + s + ' ' + w];
    }
    return [w, s + ' ' + s + ' ' + w, w];
  }

  function chantDisplay(wordObj, pos) {
    return chantParts(wordObj, pos).join(' — ');
  }

  /* Spoken form: short sentences so device speech pauses between
   * the parts instead of running them together. */
  function chantSpoken(wordObj, pos) {
    return chantParts(wordObj, pos).join('. ') + '.';
  }

  var api = { ROWS: ROWS, WORDS: WORDS, wordById: wordById,
    windowsFor: windowsFor, pickWindow: pickWindow,
    displayRows: displayRows, chantParts: chantParts,
    chantDisplay: chantDisplay, chantSpoken: chantSpoken };
  root.ReadingWords = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
