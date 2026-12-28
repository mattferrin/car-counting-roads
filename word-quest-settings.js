/* Word Quest session settings — and its Parental Settings block.
 *
 * Two halves, one file:
 *
 * 1. The session settings store (window.WordQuestSettings). The
 *    block's ONE control is a length range: how many SOUNDS
 *    (phonemes) a word has — the game's load is segmenting and
 *    mapping sound-units, so sound-count is the honest measure
 *    (letters lie: CAKE and SHIP are 4 letters but 3 sounds;
 *    syllables are too coarse: CAT, CAKE and SHIP are all one
 *    syllable but different jobs). The app counts the sounds;
 *    parents never do. The range mirrors the maths operations'
 *    min–max range pattern: difficulty is cumulative, so it is
 *    a span (3 to 5 sounds), never a pick-list with holes.
 *    Everything else about the game is automatic and NOT
 *    configured here: the chant always plays (the app's global
 *    sound on/off governs sound), and every new word starts at
 *    its first sound — the streak-driven per-word progression
 *    advances it from there. The settings live in session
 *    storage under the registered `word-quest:settings` key —
 *    this session only, never persisted: a new tab session
 *    starts from the clean defaults, exactly as a state link
 *    initializes a clean default state before setting the flag
 *    for the session. The one read path (read) validates the
 *    record with validSettings and falls back to the defaults
 *    on any defect — a record in the retired bank/stage shape
 *    is simply not this shape and is ignored the same way.
 *
 * 2. The Parental Settings block (gate only). Parental Settings'
 *    Operations area ("What they'll practise") gains categories
 *    while the `wordQuest` product flag (product-flags.js) is on:
 *    Numbers — the existing Addition/Subtraction choices,
 *    untouched — and Words, holding this game's block:
 *    "Sounds → Letters (encoding)". (Stages 1–4 turn sounds into
 *    letters; the game's naked-reading capstone is the inverse
 *    direction and is not claimed by this label.) With the flag
 *    off this script adds nothing and Parental Settings is
 *    exactly the panel as it ships today. On /test/, the state
 *    link fragment #wordQuest=session is the session override —
 *    the flag's initializer — and also opens the panel, so the
 *    link drops straight into the state it exists to show. The
 *    override is ignored on every non-/test/ path.
 */
(function (root) {
  'use strict';

  /* ---------- the session settings store ---------- */
  var SOUND_MIN = 3; // the span's floor: the starter words' sound count
  var SOUND_MAX = 5; // the span's ceiling
  var DEFAULTS = { minSounds: 3, maxSounds: 3 };

  function settingsKey() { return 'word-quest:settings'; }

  function validSettings(value) {
    if (!value || typeof value !== 'object') return null;
    var min = value.minSounds, max = value.maxSounds;
    if (typeof min !== 'number' || typeof max !== 'number') return null;
    if (min % 1 !== 0 || max % 1 !== 0) return null;
    if (min < SOUND_MIN || max > SOUND_MAX || min > max) return null;
    return { minSounds: min, maxSounds: max };
  }

  function defaults() {
    return { minSounds: DEFAULTS.minSounds, maxSounds: DEFAULTS.maxSounds };
  }

  function read() {
    try {
      var raw = root.sessionStorage.getItem(settingsKey());
      if (!raw) return defaults();
      var parsed = JSON.parse(raw);
      return validSettings(parsed) || defaults();
    } catch (e) { return defaults(); }
  }

  function write(next) {
    var valid = validSettings(next);
    if (!valid) return false;
    try {
      root.sessionStorage.setItem(settingsKey(), JSON.stringify(valid));
      return true;
    } catch (e) { return false; }
  }

  root.WordQuestSettings = {
    read: read, write: write, validSettings: validSettings,
    SOUND_MIN: SOUND_MIN, SOUND_MAX: SOUND_MAX
  };

  /* ---------- the Parental Settings block (gate only) ---------- */
  var doc = root.document;
  if (!doc) return;
  var panel = doc.querySelector('.parent-settings');
  var fieldset = panel && panel.querySelector('.parent-operations');
  if (!fieldset) return; // not the gate: the store alone is the export

  function sessionOverride() {
    var pathname = root.location.pathname || '';
    if (!/^\/test\//.test(pathname)) return false;
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return false;
    try {
      return new URLSearchParams(hash.slice(1)).get('wordQuest') === 'session';
    } catch (e) { return false; }
  }

  var viaOverride = sessionOverride();
  var flags = root.ProductFlags;
  if (!viaOverride && !(flags && flags.wordQuest)) return;

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function input(type, attrs) {
    var n = doc.createElement('input');
    n.type = type;
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function choice(ctrl, strong, small) {
    var label = el('label', 'parent-choice');
    label.appendChild(ctrl);
    var copy = el('span', 'parent-choice-copy');
    copy.appendChild(el('strong', null, strong));
    if (small) copy.appendChild(el('small', null, small));
    label.appendChild(copy);
    return label;
  }

  /* One row of the range: "From [3] [4] [5]" / "To [3] [4] [5]".
   * Radios in the panel's choice grammar; the pair of rows is a
   * min–max span — the maths range's shape at this scale. */
  function rangeRow(state, which, label) {
    var wrap = el('div', 'parent-wq-range-row');
    wrap.appendChild(el('span', 'parent-wq-range-word', label));
    var grid = el('div', 'parent-choice-grid parent-wq-range');
    for (var n = SOUND_MIN; n <= SOUND_MAX; n++) {
      var attrs = { name: 'wq-' + which + '-sounds' };
      attrs['data-wq-' + which] = String(n);
      var radio = input('radio', attrs);
      radio.checked = state[which + 'Sounds'] === n;
      grid.appendChild(choice(radio, String(n)));
    }
    wrap.appendChild(grid);
    return wrap;
  }

  function buildBlock(state) {
    var block = el('div');
    block.setAttribute('data-word-quest-settings', '');
    block.appendChild(el('p', 'parent-wq-category', 'Words'));
    var title = el('p', 'parent-wq-title', 'Sounds → Letters ');
    title.appendChild(el('span', 'parent-wq-sub', '(encoding)'));
    block.appendChild(title);
    block.appendChild(el('p', 'parent-wq-note',
      'Turning sounds into letters — the Word Quest game. ' +
      'These choices last for this session only.'));
    block.appendChild(el('p', 'parent-wq-label', 'Sounds in a word'));
    block.appendChild(rangeRow(state, 'min', 'From'));
    block.appendChild(rangeRow(state, 'max', 'To'));
    block.appendChild(el('p', 'parent-wq-note',
      'Words with this many sounds take turns. ' +
      'The game counts the sounds.'));
    return block;
  }

  /* Wiring: a change writes the whole session record. The span
   * cannot invert: pushing one end past the other carries the
   * other end with it, so the range never inverts and never
   * opens a hole at its heart. */
  function wireBlock(block) {
    function checked(which) {
      var n = block.querySelector('[data-wq-' + which + ']:checked');
      return n ? Number(n.getAttribute('data-wq-' + which)) : null;
    }
    function setChecked(which, value) {
      var n = block.querySelector(
        '[data-wq-' + which + '="' + value + '"]');
      if (n) n.checked = true;
    }
    block.addEventListener('change', function (event) {
      var min = checked('min'), max = checked('max');
      if (min === null || max === null) return;
      if (min > max) {
        if (event.target.hasAttribute('data-wq-min')) {
          max = min; setChecked('max', max);
        } else {
          min = max; setChecked('min', min);
        }
      }
      write({ minSounds: min, maxSounds: max });
    });
  }

  var state = read();
  /* Numbers: a category heading over the existing choices. The
   * choices themselves — markup, wiring, copy — are untouched. */
  var grid = fieldset.querySelector('.parent-choice-grid');
  fieldset.insertBefore(el('p', 'parent-wq-category', 'Numbers'), grid);
  var block = buildBlock(state);
  fieldset.appendChild(block);
  wireBlock(block);

  /* The state link drops straight into the state it shows. */
  if (viaOverride) panel.open = true;
})(typeof window === 'undefined' ? globalThis : window);
