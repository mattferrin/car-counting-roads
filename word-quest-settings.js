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
 *    parents never do. The range runs on the SAME two-ended
 *    slider mechanism as the maths operations' number range
 *    (dual-range.js): difficulty is cumulative, so it is a span
 *    (3 to 5 sounds), never a pick-list with holes, and the
 *    slider steps in integers, latching point to point.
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

  /* The range, in the numbers range's own grammar: a values row
   * (From n · To n) over a two-ended slider line — track, fill,
   * two handle buttons, end ticks. The slider itself is the
   * shared DualRange mechanism (dual-range.js), the very
   * component the numbers range runs on: integer values only,
   * latching point to point, bounded by SOUND_MIN/SOUND_MAX. */
  function buildRange(state) {
    var wrap = el('div');
    wrap.setAttribute('data-wq-range', '');
    var values = el('div', 'range-values');
    [['lower', 'From'], ['upper', 'To']].forEach(function (pair) {
      var span = el('span', null, pair[1] + ' ');
      var out = el('output');
      out.setAttribute('data-wq-output', pair[0]);
      out.textContent = String(pair[0] === 'lower'
        ? state.minSounds : state.maxSounds);
      span.appendChild(out);
      values.appendChild(span);
    });
    wrap.appendChild(values);
    var line = el('div', 'range-line');
    line.setAttribute('data-wq-range-line', '');
    var trackEl = el('span', 'range-track');
    trackEl.setAttribute('aria-hidden', 'true');
    line.appendChild(trackEl);
    var fill = el('span', 'range-fill');
    fill.setAttribute('aria-hidden', 'true');
    line.appendChild(fill);
    [['lower', 'Fewest sounds in a word'],
     ['upper', 'Most sounds in a word']].forEach(function (pair) {
      var h = el('button', 'range-handle');
      h.type = 'button';
      h.setAttribute('data-wq-handle', pair[0]);
      h.setAttribute('role', 'slider');
      h.setAttribute('aria-label', pair[1]);
      h.setAttribute('aria-valuemin', String(SOUND_MIN));
      h.setAttribute('aria-valuemax', String(SOUND_MAX));
      line.appendChild(h);
    });
    [[SOUND_MIN, 'range-tick-0'], [4, 'range-tick-50'],
     [SOUND_MAX, 'range-tick-100']].forEach(function (pair) {
      var tick = el('span', 'range-tick ' + pair[1], String(pair[0]));
      tick.setAttribute('aria-hidden', 'true');
      line.appendChild(tick);
    });
    wrap.appendChild(line);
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
    block.appendChild(buildRange(state));
    block.appendChild(el('p', 'parent-wq-note',
      'Words with this many sounds take turns. ' +
      'The game counts the sounds.'));
    return block;
  }

  /* Wiring: the shared DualRange mechanism over the session
   * record. The span cannot invert — the component carries the
   * numbers slider's clamp semantics (each thumb stops at the
   * other), not a carry — and every change writes the whole
   * session record, whose shape is unchanged. */
  function wireBlock(block) {
    var line = block.querySelector('[data-wq-range-line]');
    if (!line || !root.DualRange) return;
    var handles = {}, outputs = {};
    Array.prototype.slice.call(block.querySelectorAll('[data-wq-handle]'))
      .forEach(function (h) { handles[h.dataset.wqHandle] = h; });
    Array.prototype.slice.call(block.querySelectorAll('[data-wq-output]'))
      .forEach(function (o) { outputs[o.dataset.wqOutput] = o; });
    function span() {
      var s = read();
      return { lower: s.minSounds, upper: s.maxSounds };
    }
    var range = root.DualRange.create({
      line: line, fill: block.querySelector('.range-fill'),
      handles: handles, outputs: outputs
    }, {
      min: SOUND_MIN, max: SOUND_MAX, pageStep: 10,
      upperFloor: function () { return SOUND_MIN; },
      get: span,
      onChange: function (which, value) {
        var s = read();
        if (which === 'lower') s.minSounds = value;
        else s.maxSounds = value;
        write(s);
        range.sync(span());
      }
    });
    if (range) range.sync(span());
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
