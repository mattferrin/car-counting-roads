/* Word Quest (prototype) — word data and keyboard-window logic.
 *
 * Data model: each word is a list of spelling units (graphemes),
 * one per letter position for the starter CVC set, each carrying
 * the sound it makes AT THAT POSITION. A rival exists only where
 * it is true: another spelling that makes the same sound in some
 * other word. Where a rival exists it JOINS the choices (target +
 * rival + one keyboard neighbour, in true keyboard positions);
 * everywhere else the choices are a consecutive keyboard window.
 *
 * Each word also carries `sounds`: its phoneme count, counted
 * the way the game loads it (CAT = /k/+/a/+/t/ = 3). Sound-count
 * is the Parental Settings length measure — the game's load is
 * segmenting and mapping sound-units — and it is deliberately
 * NOT the letter count (a silent-e word is 4 letters, 3 sounds).
 * Spelling-pattern difficulty at the same sound-count (a silent
 * e is a harder job than a plain CVC) is gated HERE, in the
 * data's ordering, never by a parent control.
 *
 * Pure logic, no DOM, no storage. Loaded by reading-quest.html;
 * required by reading-quest.test.cjs in Node.
 */
(function (root) {
  'use strict';

  var ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

  var WORDS = [
    { id: 'cat', word: 'cat', pic: 'pic-cat', sounds: 3,
      units: [{ g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ah' }, { g: 't', sound: 'tuh' }],
      rival: { pos: 0, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! CAT takes C.' } },
    { id: 'dog', word: 'dog', pic: 'pic-dog', sounds: 3,
      units: [{ g: 'd', sound: 'duh' }, { g: 'o', sound: 'aw' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'sun', word: 'sun', pic: 'pic-sun', sounds: 3,
      units: [{ g: 's', sound: 'sss' }, { g: 'u', sound: 'uh' }, { g: 'n', sound: 'nnn' }],
      rival: { pos: 0, letter: 'c', example: 'CITY',
        line: 'C says sss too — CITY!',
        text: 'C says sss too — CITY! SUN takes S.' } },
    { id: 'pig', word: 'pig', pic: 'pic-pig', sounds: 3,
      units: [{ g: 'p', sound: 'puh' }, { g: 'i', sound: 'ih' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'bus', word: 'bus', pic: 'pic-bus', sounds: 3,
      units: [{ g: 'b', sound: 'buh' }, { g: 'u', sound: 'uh' }, { g: 's', sound: 'sss' }],
      rival: null },
    { id: 'hen', word: 'hen', pic: 'pic-hen', sounds: 3,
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

  /* A letter's place on the real keyboard: its row index and its
   * column within that row. Rows carry their physical stagger as
   * an x offset (home row half a key, bottom row a full key). */
  var ROW_OFFSETS = [0, 0.5, 1];
  function keyCoord(letter) {
    for (var r = 0; r < ROWS.length; r++) {
      var idx = ROWS[r].indexOf(letter);
      if (idx >= 0) return { row: r, col: idx, x: ROW_OFFSETS[r] + idx };
    }
    return null;
  }

  /* The letters immediately beside `letter` in its own row —
   * the candidates for the third key of a rival trio. */
  function rowNeighbours(letter) {
    var c = keyCoord(letter);
    if (!c) return [];
    var row = ROWS[c.row];
    var out = [];
    if (c.col > 0) out.push(row[c.col - 1]);
    if (c.col < row.length - 1) out.push(row[c.col + 1]);
    return out;
  }

  /* Rival trio for a word position with a TRUE rival spelling:
   * {target, rival, one same-row neighbour of the target, the
   * side chosen by rng}. Returns null when the position has no
   * rival. Each item carries its keyboard coordinates so the
   * page can lay the three keys out in their true relative
   * positions (the rival sits where it really lives). */
  function rivalTrio(wordObj, pos, rng) {
    var rival = wordObj.rival;
    if (!rival || rival.pos !== pos) return null;
    var target = wordObj.units[pos].g;
    var beside = rowNeighbours(target).filter(function (g) {
      return g !== rival.letter;
    });
    if (!beside.length) return null;
    var near = beside[Math.floor((rng || Math.random)() * beside.length)];
    function item(g, role) {
      var c = keyCoord(g);
      return { g: g, role: role, row: c.row, col: c.col, x: c.x };
    }
    return { target: target, rivalLetter: rival.letter,
      line: rival.line, neighbour: near,
      items: [item(target, 'target'), item(rival.letter, 'rival'),
        item(near, 'neighbour')] };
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
    keyCoord: keyCoord, rowNeighbours: rowNeighbours,
    rivalTrio: rivalTrio,
    displayRows: displayRows, chantParts: chantParts,
    chantDisplay: chantDisplay, chantSpoken: chantSpoken };
  root.ReadingWords = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
