/* Word Quest session settings — and its Parental Settings block.
 *
 * Two halves, one file:
 *
 * 1. The session settings store (window.WordQuestSettings). The
 *    settings are the prototype's own: whether the chant plays
 *    automatically, which stage a new word starts at, and which
 *    words are in the bank. They live in session storage under
 *    the registered `word-quest:settings` key — this session
 *    only, never persisted: a new tab session starts from the
 *    clean defaults, exactly as a state link initializes a clean
 *    default state before setting the flag for the session. The
 *    one read path (read) validates the record with
 *    validSettings and falls back to the defaults on any defect.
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
  var WORD_IDS = ['cat', 'dog', 'sun', 'pig', 'bus', 'hen'];
  var MIN_BANK = 3; // the rotation runs on three active words
  var DEFAULTS = { chant: true, startStage: 1, words: WORD_IDS.slice() };

  function settingsKey() { return 'word-quest:settings'; }

  function validSettings(value) {
    if (!value || typeof value !== 'object') return null;
    if (typeof value.chant !== 'boolean') return null;
    if ([1, 2, 3].indexOf(value.startStage) < 0) return null;
    if (!Array.isArray(value.words) || value.words.length < MIN_BANK) {
      return null;
    }
    var words = [];
    for (var i = 0; i < value.words.length; i++) {
      var id = value.words[i];
      if (WORD_IDS.indexOf(id) < 0 || words.indexOf(id) >= 0) return null;
      words.push(id);
    }
    // Canonical order: the bank reads as the word list reads.
    words.sort(function (a, b) {
      return WORD_IDS.indexOf(a) - WORD_IDS.indexOf(b);
    });
    return { chant: value.chant, startStage: value.startStage, words: words };
  }

  function defaults() {
    return { chant: DEFAULTS.chant, startStage: DEFAULTS.startStage,
      words: DEFAULTS.words.slice() };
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
    WORD_IDS: WORD_IDS, MIN_BANK: MIN_BANK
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

  function stageGrid(state) {
    var grid = el('div', 'parent-choice-grid parent-wq-stage');
    [['1', 'First sound'], ['2', 'Last sound'], ['3', 'Middle sound']]
      .forEach(function (pair) {
        var radio = input('radio',
          { name: 'wq-start-stage', 'data-wq-stage': pair[0] });
        radio.checked = state.startStage === Number(pair[0]);
        grid.appendChild(choice(radio, pair[1]));
      });
    return grid;
  }

  function bankGrid(state) {
    var grid = el('div', 'parent-choice-grid');
    WORD_IDS.forEach(function (id) {
      var box = input('checkbox', { 'data-wq-word': id });
      box.checked = state.words.indexOf(id) >= 0;
      grid.appendChild(choice(box, id.toUpperCase()));
    });
    return grid;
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
    var chantBox = input('checkbox', { 'data-wq-chant': '' });
    chantBox.checked = state.chant;
    block.appendChild(choice(chantBox, 'Play the chant automatically',
      'Off: the letters appear straight away; ' +
      '“Hear the chant again” still plays it.'));
    block.appendChild(el('p', 'parent-wq-label', 'New words start at'));
    block.appendChild(stageGrid(state));
    block.appendChild(el('p', 'parent-wq-label', 'Words in the game'));
    block.appendChild(bankGrid(state));
    var bankNote = el('p', 'parent-wq-note',
      'At least three words stay in the game.');
    bankNote.setAttribute('data-wq-bank-note', '');
    bankNote.hidden = true;
    block.appendChild(bankNote);
    return { block: block, chantBox: chantBox, bankNote: bankNote };
  }

  /* Wiring: every control writes the whole session record, and
   * the bank keeps its floor — unchecking the third-from-last
   * word is refused and the box restored. */
  function wireBlock(parts) {
    function currentFromUi() {
      var words = [];
      parts.block.querySelectorAll('[data-wq-word]').forEach(function (box) {
        if (box.checked) words.push(box.getAttribute('data-wq-word'));
      });
      var stage = parts.block.querySelector('[data-wq-stage]:checked');
      return { chant: parts.chantBox.checked,
        startStage: stage ? Number(stage.getAttribute('data-wq-stage')) : 1,
        words: words };
    }
    parts.block.addEventListener('change', function (event) {
      var next = currentFromUi();
      if (next.words.length < MIN_BANK) {
        if (event.target.hasAttribute('data-wq-word')) {
          event.target.checked = true;
        }
        parts.bankNote.hidden = false;
        return;
      }
      parts.bankNote.hidden = true;
      write(next);
    });
  }

  var state = read();
  /* Numbers: a category heading over the existing choices. The
   * choices themselves — markup, wiring, copy — are untouched. */
  var grid = fieldset.querySelector('.parent-choice-grid');
  fieldset.insertBefore(el('p', 'parent-wq-category', 'Numbers'), grid);
  var parts = buildBlock(state);
  fieldset.appendChild(parts.block);
  wireBlock(parts);

  /* The state link drops straight into the state it shows. */
  if (viaOverride) panel.open = true;
})(typeof window === 'undefined' ? globalThis : window);
