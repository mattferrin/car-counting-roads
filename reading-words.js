/* Word Solve — word data and keyboard-window logic.
 *
 * Data model: each word is a list of spelling units (graphemes),
 * one per sound, each carrying the sound it makes AT THAT
 * POSITION (a digraph is ONE unit with two letters; a unit is
 * spelled letter by letter, its letters always adjacent and in
 * word order). A rival exists only where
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

  /* The bank, ordered for growing through: by sound count, then
   * by tier (pattern difficulty WITHIN the count):
   *   tier 1 plain    — one letter per sound, short vowels (CVC
   *                     at 3 sounds; plain two-syllable words at
   *                     4–5, where no one-syllable plain word
   *                     exists);
   *   tier 2 digraph  — two letters, one sound (sh, ck, oo, ff,
   *                     mm, ai, ay);
   *   tier 3 blend    — consonants sounded one by one, together
   *                     (fr-, cr-, -lk, -st, pl-…);
   *   tier 4 silent e — the final e is the vowel's marker; it
   *                     rides with the last unit (cake = c + a +
   *                     ke) so every unit's letters stay adjacent,
   *                     in order, and typeable left to right.
   * Every unit's letters are adjacent and in word order, so a
   * multi-letter unit is spelled letter by letter on the same
   * keyboard. A word is here only if it is ONE concrete object a
   * 4-year-old knows, drawable as a single clean icon (the
   * holiday-icon test): no scenes, no actions, no abstracts, no
   * picture-ambiguous words (bat is out — animal or sports?).
   * The bank is kept reviewable: thirty words.
   * Pictures: each word's `emoji` records its Microsoft Fluent
   * Emoji (Flat style, MIT-licensed) mapping — codepoint(s) and
   * asset name, verified against the Fluent catalogue — so the
   * art round is a lookup, not a search. A word stays in the
   * bank only if that pictogram is unambiguous for a 4-year-old
   * (sofa is out: its only pictogram is Couch and lamp, which a
   * child names "couch"; muffin is out: its only candidate is a
   * cupcake). The pics in the page are still placeholders until
   * the art round lands the Fluent files. */
  var TIER_NAMES = { 1: 'plain', 2: 'digraphs', 3: 'blends', 4: 'silent e' };

  var WORDS = [
    /* ---- 3 sounds, tier 1: plain CVC ---- */
    { id: 'cat', word: 'cat', pic: 'pic-cat', sounds: 3, tier: 1,
      emoji: { cp: '1F431', name: 'Cat face' },
      units: [{ g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ah' }, { g: 't', sound: 'tuh' }],
      rival: { pos: 0, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! CAT takes C.' },
      decodeRival: { id: 'kite', word: 'kite', pic: 'pic-kite',
        letter: 'k', sound: 'kuh',
        line: 'Kite says kuh too! Kite takes K. This word takes C.' } },
    { id: 'dog', word: 'dog', pic: 'pic-dog', sounds: 3, tier: 1,
      emoji: { cp: '1F436', name: 'Dog face' },
      units: [{ g: 'd', sound: 'duh' }, { g: 'o', sound: 'aw' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'sun', word: 'sun', pic: 'pic-sun', sounds: 3, tier: 1,
      emoji: { cp: '2600 FE0F', name: 'Sun' },
      units: [{ g: 's', sound: 'sss' }, { g: 'u', sound: 'uh' }, { g: 'n', sound: 'nnn' }],
      rival: { pos: 0, letter: 'c', example: 'CITY',
        line: 'C says sss too — CITY!',
        text: 'C says sss too — CITY! SUN takes S.' },
      decodeRival: { id: 'city', word: 'city', pic: 'pic-city',
        letter: 'c', sound: 'sss',
        line: 'City says sss too! City takes C. This word takes S.' } },
    { id: 'pig', word: 'pig', pic: 'pic-pig', sounds: 3, tier: 1,
      emoji: { cp: '1F437', name: 'Pig face' },
      units: [{ g: 'p', sound: 'puh' }, { g: 'i', sound: 'ih' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'bus', word: 'bus', pic: 'pic-bus', sounds: 3, tier: 1,
      emoji: { cp: '1F68C', name: 'Bus' },
      units: [{ g: 'b', sound: 'buh' }, { g: 'u', sound: 'uh' }, { g: 's', sound: 'sss' }],
      rival: null },
    { id: 'hen', word: 'hen', pic: 'pic-hen', sounds: 3, tier: 1,
      emoji: { cp: '1F414', name: 'Chicken' },
      units: [{ g: 'h', sound: 'huh' }, { g: 'e', sound: 'eh' }, { g: 'n', sound: 'nnn' }],
      rival: null },
    { id: 'cup', word: 'cup', pic: 'pic-cup', sounds: 3, tier: 1,
      emoji: { cp: '1F964', name: 'Cup with straw' },
      units: [{ g: 'c', sound: 'kuh' }, { g: 'u', sound: 'uh' }, { g: 'p', sound: 'puh' }],
      rival: { pos: 0, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! CUP takes C.' } },
    { id: 'bed', word: 'bed', pic: 'pic-bed', sounds: 3, tier: 1,
      emoji: { cp: '1F6CF FE0F', name: 'Bed' },
      units: [{ g: 'b', sound: 'buh' }, { g: 'e', sound: 'eh' }, { g: 'd', sound: 'duh' }],
      rival: null },
    /* ---- 3 sounds, tier 2: digraphs ---- */
    { id: 'fish', word: 'fish', pic: 'pic-fish', sounds: 3, tier: 2,
      emoji: { cp: '1F41F', name: 'Fish' },
      units: [{ g: 'f', sound: 'fff' }, { g: 'i', sound: 'ih' }, { g: 'sh', sound: 'shh' }],
      rival: null },
    { id: 'duck', word: 'duck', pic: 'pic-duck', sounds: 3, tier: 2,
      emoji: { cp: '1F986', name: 'Duck' },
      units: [{ g: 'd', sound: 'duh' }, { g: 'u', sound: 'uh' }, { g: 'ck', sound: 'kuh' }],
      rival: null },
    { id: 'moon', word: 'moon', pic: 'pic-moon', sounds: 3, tier: 2,
      emoji: { cp: '1F319', name: 'Crescent moon' },
      units: [{ g: 'm', sound: 'mmm' }, { g: 'oo', sound: 'ooo' }, { g: 'n', sound: 'nnn' }],
      rival: null },
    /* ---- 3 sounds, tier 4: silent e ---- */
    { id: 'cake', word: 'cake', pic: 'pic-cake', sounds: 3, tier: 4,
      emoji: { cp: '1F382', name: 'Birthday cake' },
      units: [{ g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ay' }, { g: 'ke', sound: 'kuh' }],
      rival: { pos: 0, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! CAKE takes C.' } },
    { id: 'kite', word: 'kite', pic: 'pic-kite', sounds: 3, tier: 4,
      emoji: { cp: '1FA81', name: 'Kite' },
      units: [{ g: 'k', sound: 'kuh' }, { g: 'i', sound: 'eye' }, { g: 'te', sound: 'tuh' }],
      rival: { pos: 0, letter: 'c', example: 'CAT',
        line: 'C says kuh too — CAT!',
        text: 'C says kuh too — CAT! KITE takes K.' } },
    /* ---- 4 sounds, tier 1: plain ---- */
    { id: 'taco', word: 'taco', pic: 'pic-taco', sounds: 4, tier: 1,
      emoji: { cp: '1F32E', name: 'Taco' },
      units: [{ g: 't', sound: 'tuh' }, { g: 'a', sound: 'ah' }, { g: 'c', sound: 'kuh' }, { g: 'o', sound: 'oh' }],
      rival: { pos: 2, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! TACO takes C.' } },
    /* ---- 4 sounds, tier 2: digraphs ---- */
    { id: 'hammer', word: 'hammer', pic: 'pic-hammer', sounds: 4, tier: 2,
      emoji: { cp: '1F528', name: 'Hammer' },
      units: [{ g: 'h', sound: 'huh' }, { g: 'a', sound: 'ah' }, { g: 'mm', sound: 'mmm' }, { g: 'er', sound: 'er' }],
      rival: null },
    { id: 'train', word: 'train', pic: 'pic-train', sounds: 4, tier: 2,
      emoji: { cp: '1F682', name: 'Locomotive' },
      units: [{ g: 't', sound: 'tuh' }, { g: 'r', sound: 'rrr' }, { g: 'ai', sound: 'ay' }, { g: 'n', sound: 'nnn' }],
      rival: null },
    /* ---- 4 sounds, tier 3: blends ---- */
    { id: 'frog', word: 'frog', pic: 'pic-frog', sounds: 4, tier: 3,
      emoji: { cp: '1F438', name: 'Frog' },
      units: [{ g: 'f', sound: 'fff' }, { g: 'r', sound: 'rrr' }, { g: 'o', sound: 'aw' }, { g: 'g', sound: 'guh' }],
      rival: null },
    { id: 'crab', word: 'crab', pic: 'pic-crab', sounds: 4, tier: 3,
      emoji: { cp: '1F980', name: 'Crab' },
      units: [{ g: 'c', sound: 'kuh' }, { g: 'r', sound: 'rrr' }, { g: 'a', sound: 'ah' }, { g: 'b', sound: 'buh' }],
      rival: { pos: 0, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! CRAB takes C.' } },
    { id: 'drum', word: 'drum', pic: 'pic-drum', sounds: 4, tier: 3,
      emoji: { cp: '1F941', name: 'Drum' },
      units: [{ g: 'd', sound: 'duh' }, { g: 'r', sound: 'rrr' }, { g: 'u', sound: 'uh' }, { g: 'm', sound: 'mmm' }],
      rival: null },
    { id: 'milk', word: 'milk', pic: 'pic-milk', sounds: 4, tier: 3,
      emoji: { cp: '1F95B', name: 'Glass of milk' },
      units: [{ g: 'm', sound: 'mmm' }, { g: 'i', sound: 'ih' }, { g: 'l', sound: 'lll' }, { g: 'k', sound: 'kuh' }],
      rival: null },
    { id: 'nest', word: 'nest', pic: 'pic-nest', sounds: 4, tier: 3,
      emoji: { cp: '1FABA', name: 'Nest with eggs' },
      units: [{ g: 'n', sound: 'nnn' }, { g: 'e', sound: 'eh' }, { g: 's', sound: 'sss' }, { g: 't', sound: 'tuh' }],
      rival: null },
    /* ---- 4 sounds, tier 4: silent e ---- */
    { id: 'snake', word: 'snake', pic: 'pic-snake', sounds: 4, tier: 4,
      emoji: { cp: '1F40D', name: 'Snake' },
      units: [{ g: 's', sound: 'sss' }, { g: 'n', sound: 'nnn' }, { g: 'a', sound: 'ay' }, { g: 'ke', sound: 'kuh' }],
      rival: { pos: 0, letter: 'c', example: 'CITY',
        line: 'C says sss too — CITY!',
        text: 'C says sss too — CITY! SNAKE takes S.' } },
    { id: 'plane', word: 'plane', pic: 'pic-plane', sounds: 4, tier: 4,
      emoji: { cp: '2708 FE0F', name: 'Airplane' },
      units: [{ g: 'p', sound: 'puh' }, { g: 'l', sound: 'lll' }, { g: 'a', sound: 'ay' }, { g: 'ne', sound: 'nnn' }],
      rival: null },
    /* ---- 5 sounds, tier 1: plain ---- */
    { id: 'melon', word: 'melon', pic: 'pic-melon', sounds: 5, tier: 1,
      emoji: { cp: '1F348', name: 'Melon' },
      units: [{ g: 'm', sound: 'mmm' }, { g: 'e', sound: 'eh' }, { g: 'l', sound: 'lll' }, { g: 'o', sound: 'uh' }, { g: 'n', sound: 'nnn' }],
      rival: null },
    { id: 'lemon', word: 'lemon', pic: 'pic-lemon', sounds: 5, tier: 1,
      emoji: { cp: '1F34B', name: 'Lemon' },
      units: [{ g: 'l', sound: 'lll' }, { g: 'e', sound: 'eh' }, { g: 'm', sound: 'mmm' }, { g: 'o', sound: 'uh' }, { g: 'n', sound: 'nnn' }],
      rival: null },
    { id: 'robot', word: 'robot', pic: 'pic-robot', sounds: 5, tier: 1,
      emoji: { cp: '1F916', name: 'Robot' },
      units: [{ g: 'r', sound: 'rrr' }, { g: 'o', sound: 'oh' }, { g: 'b', sound: 'buh' }, { g: 'o', sound: 'aw' }, { g: 't', sound: 'tuh' }],
      rival: null },
    { id: 'mango', word: 'mango', pic: 'pic-mango', sounds: 5, tier: 1,
      emoji: { cp: '1F96D', name: 'Mango' },
      units: [{ g: 'm', sound: 'mmm' }, { g: 'a', sound: 'ah' }, { g: 'n', sound: 'ng' }, { g: 'g', sound: 'guh' }, { g: 'o', sound: 'oh' }],
      rival: null },
    /* ---- 5 sounds, tier 2: digraphs ---- */
    { id: 'rabbit', word: 'rabbit', pic: 'pic-rabbit', sounds: 5, tier: 2,
      emoji: { cp: '1F430', name: 'Rabbit face' },
      units: [{ g: 'r', sound: 'rrr' }, { g: 'a', sound: 'ah' }, { g: 'bb', sound: 'bbb' }, { g: 'i', sound: 'ih' }, { g: 't', sound: 'tuh' }],
      rival: null },
    /* ---- 5 sounds, tier 3: blends ---- */
    { id: 'plant', word: 'plant', pic: 'pic-plant', sounds: 5, tier: 3,
      emoji: { cp: '1FAB4', name: 'Potted plant' },
      units: [{ g: 'p', sound: 'puh' }, { g: 'l', sound: 'lll' }, { g: 'a', sound: 'ah' }, { g: 'n', sound: 'nnn' }, { g: 't', sound: 'tuh' }],
      rival: null },
    { id: 'crayon', word: 'crayon', pic: 'pic-crayon', sounds: 5, tier: 3,
      emoji: { cp: '1F58D FE0F', name: 'Crayon' },
      units: [{ g: 'c', sound: 'kuh' }, { g: 'r', sound: 'rrr' }, { g: 'ay', sound: 'ay' }, { g: 'o', sound: 'aw' }, { g: 'n', sound: 'nnn' }],
      rival: { pos: 0, letter: 'k', example: 'KITE',
        line: 'K says kuh too — KITE!',
        text: 'K says kuh too — KITE! CRAYON takes C.' } },
  ];

  /* The bank for the grown-up corner: grouped by sound count,
   * tiers in order inside each count, words in bank order. */
  function bankListText() {
    var lines = [];
    [3, 4, 5].forEach(function (count) {
      var inCount = WORDS.filter(function (w) { return w.sounds === count; });
      if (!inCount.length) return;
      lines.push(count + ' sounds');
      [1, 2, 3, 4].forEach(function (tier) {
        var inTier = inCount.filter(function (w) { return w.tier === tier; });
        if (!inTier.length) return;
        lines.push('  ' + TIER_NAMES[tier] + ': ' +
          inTier.map(function (w) { return w.word; }).join(' · '));
      });
    });
    return lines.join('\n');
  }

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
      rivalId: rival.example.toLowerCase(),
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

  /* The chant's middle (Matt's corrected pattern,
   * 2026-12-28): the target sound ALONE, repeated — never a
   * word fragment, because the synthesizer is fed only full
   * words plus the isolated sound (fragments like "at" or
   * "ger" are not words and get mispronounced). The sound
   * repeats twice at the word's edges (first or last sound)
   * and three times in the middle, where it is easier to
   * lose: CAT at C is "kuh, kuh"; TACO at its middle C is
   * "kuh, kuh, kuh". */
  function soundRepeatText(wordObj, pos) {
    var units = wordObj.units;
    var reps = (pos === 0 || pos === units.length - 1) ? 2 : 3;
    var parts = [];
    for (var i = 0; i < reps; i++) parts.push(units[pos].sound);
    return parts.join(', ');
  }

  /* Chant text for the unit at `pos` (Matt, 2026-12-28): the
   * whole word, the target sound repeated, the whole word
   * again — one pattern at every position. */
  function chantParts(wordObj, pos) {
    var w = wordObj.word.toUpperCase();
    return [w, soundRepeatText(wordObj, pos), w];
  }

  function chantDisplay(wordObj, pos) {
    return chantParts(wordObj, pos).join(' — ');
  }

  /* Spoken form: short sentences so device speech pauses between
   * the parts instead of running them together. */
  function chantSpoken(wordObj, pos) {
    return chantParts(wordObj, pos).join('. ') + '.';
  }

  /* ---------- decoding (Letters → Sounds): the exact inverse ----------
   * A letter's default sound, for keys that are not part of the
   * word on screen (a word letter always plays the sound it makes
   * IN that word — see the page). One letter → one sound here is a
   * starter-bank simplification, not a rule of English: key-teams
   * (sh, ch…) and second sounds (c in CITY) arrive as data on the
   * words that carry them (the decodeRival entries), never as a
   * second entry in this map. */
  var LETTER_SOUNDS = { a: 'ah', b: 'buh', c: 'kuh', d: 'duh', e: 'eh',
    f: 'fff', g: 'guh', h: 'huh', i: 'ih', j: 'juh', k: 'kuh', l: 'lll',
    m: 'mmm', n: 'nnn', o: 'aw', p: 'puh', q: 'kwuh', r: 'rrr', s: 'sss',
    t: 'tuh', u: 'uh', v: 'vvv', w: 'wuh', x: 'ks', y: 'yuh', z: 'zzz' };

  function letterSound(letter) { return LETTER_SOUNDS[letter] || letter; }

  /* Decoding choices for a word at a stage position: three SOUNDS
   * carried by pictures — the target word, the TRUE RIVAL's word
   * where the lit position has one (KITE for CAT: right sound,
   * wrong letter and wrong word — never KITTEN, whose picture
   * collides with a cat), and other bank words for the remaining
   * slots. No rival is ever faked: a position without one simply
   * gets two other-sound pictures. Items come back shuffled by
   * rng so the target's place among the pictures varies. */
  function decodeTrio(wordObj, pos, rng, eligibleIds) {
    var rand = rng || Math.random;
    var items = [{ id: wordObj.id, word: wordObj.word, pic: wordObj.pic,
      role: 'target' }];
    /* Visibility and servability share one eligibility source
     * (the 2026-12-30 premise): the random "others" pool —
     * the accidental-visibility channel, where a word could
     * be shown that the rotation can never serve as a target
     * at the current span — is drawn from the caller's
     * servable set alone. The declared rival is not part of
     * that channel: it is the target's own designed content
     * (the tie-break the encounter exists to teach), declared
     * per target word, and its shown debt is recorded like
     * any other shown item's. Without a set (unit callers),
     * the whole bank is eligible, as before. */
    var eligible = eligibleIds ? function (id) {
      return eligibleIds.indexOf(id) !== -1;
    } : function () { return true; };
    var rival = (wordObj.decodeRival && wordObj.rival && wordObj.rival.pos === pos)
      ? wordObj.decodeRival : null;
    if (rival) {
      items.push({ id: rival.id, word: rival.word, pic: rival.pic,
        role: 'rival' });
    }
    /* The others pool excludes the rival too: a rival left in
     * it could be drawn again as a plain "other", putting the
     * same picture on the board twice with two roles (found
     * 2026-12-29 — a ~1-in-29 shuffle flake in the suite, and
     * on a child's screen a duplicated rival that answers
     * differently per copy). */
    var others = WORDS.filter(function (w) {
      return w.id !== wordObj.id && (!rival || w.id !== rival.id) &&
        eligible(w.id);
    });
    for (var i = others.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = others[i]; others[i] = others[j]; others[j] = t;
    }
    while (items.length < 3 && others.length) {
      var o = others.shift();
      items.push({ id: o.id, word: o.word, pic: o.pic, role: 'other' });
    }
    for (var k = items.length - 1; k > 0; k--) {
      var m = Math.floor(rand() * (k + 1));
      var tmp = items[k]; items[k] = items[m]; items[m] = tmp;
    }
    return { target: wordObj, rival: rival, items: items };
  }

  /* The stage-4 blend: each sound in order, then the whole word. */
  function blendText(wordObj) {
    return wordObj.units.map(function (u) { return u.sound; }).join('-') +
      '… ' + wordObj.word + '!';
  }
  function blendSpoken(wordObj) {
    return wordObj.units.map(function (u) { return u.sound; }).join('. ') +
      '… ' + wordObj.word + '!';
  }

  /* Two deterministic example words inside a sounds span, in
   * bank order — the Parental Settings examples line for a Words
   * operation (the same thirds the Numbers examples pick by).
   * With `blank`, each word takes the encoding exercise's form,
   * its first letter blanked (Stage 1's blank); without, the
   * whole word — decoding's form, a word to read. */
  function examplesLine(span, blank) {
    var pool = WORDS.filter(function (w) {
      return w.sounds >= span.minSounds && w.sounds <= span.maxSounds; });
    if (!pool.length) return '';
    var i = Math.floor(pool.length / 3), j = Math.floor(2 * pool.length / 3);
    var picks = i === j ? [pool[i]] : [pool[i], pool[j]];
    return 'Examples: ' + picks.map(function (w) {
      return blank ? '_' + w.word.slice(1) : w.word; }).join(' \u00b7 ');
  }

  /* The difficulty ladder, declared once, in this subject's
   * own terms: (sound-count × pattern-tier) bands. The age
   * presets (age-presets.js) pick a band of rungs per
   * operation; the band is the WORKING SET — where in the
   * eligible span the child's words live — while the span
   * itself stays the eligibility ceiling. Reading (decoding)
   * runs about one band ahead of building (encoding) at
   * every age, the presets' own picks; the ladder is the
   * shared staircase both climb. w7 (6 sounds) is declared
   * ahead of its content: no word carries 6 sounds yet, so
   * the rung stands empty until the word-bank build lands —
   * an empty rung is a destination, not an error. */
  var LADDER_RUNGS = {
    w1: { sounds: [3], tiers: [1] },
    w2: { sounds: [3], tiers: [2] },
    w3: { sounds: [3], tiers: [3, 4] },
    w4: { sounds: [4], tiers: [1, 2] },
    w5: { sounds: [4], tiers: [3, 4] },
    w6: { sounds: [5], tiers: [1, 2, 3, 4] },
    w7: { sounds: [6], tiers: [1, 2, 3, 4] }
  };
  var LADDER_ORDER = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'];
  function ladderItems(rungIds) {
    var wanted = {};
    (rungIds || []).forEach(function (id) {
      var rung = LADDER_RUNGS[id];
      if (rung) wanted[id] = rung;
    });
    return WORDS.filter(function (w) {
      return Object.keys(wanted).some(function (id) {
        var rung = wanted[id];
        return rung.sounds.indexOf(w.sounds) !== -1 &&
          rung.tiers.indexOf(w.tier) !== -1;
      });
    }).map(function (w) { return w.id; });
  }
  var LADDER = { rungs: LADDER_RUNGS, order: LADDER_ORDER,
    itemsFor: ladderItems };

  var api = { ROWS: ROWS, WORDS: WORDS, TIER_NAMES: TIER_NAMES,
    LADDER: LADDER,
    bankListText: bankListText, wordById: wordById,
    windowsFor: windowsFor, pickWindow: pickWindow,
    keyCoord: keyCoord, rowNeighbours: rowNeighbours,
    rivalTrio: rivalTrio,
    displayRows: displayRows, chantParts: chantParts,
    soundRepeatText: soundRepeatText,
    chantDisplay: chantDisplay, chantSpoken: chantSpoken,
    LETTER_SOUNDS: LETTER_SOUNDS, letterSound: letterSound,
    decodeTrio: decodeTrio,
    blendText: blendText, blendSpoken: blendSpoken,
    examplesLine: examplesLine };
  root.ReadingWords = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
