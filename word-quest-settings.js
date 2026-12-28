/* Word Quest session settings — and its Parental Settings
 * categories.
 *
 * Two halves, one file:
 *
 * 1. The session settings store (window.WordQuestSettings).
 *    The record holds the Words operation ranges — how many
 *    SOUNDS (phonemes) a word has, for Sounds → Letters
 *    (encoding) and Letters → Sounds (decoding) alike: the
 *    game's load is segmenting and mapping sound-units, so
 *    sound-count is the honest measure (letters lie: CAKE and
 *    SHIP are 4 letters but 3 sounds; syllables are too coarse:
 *    CAT, CAKE and SHIP are all one syllable but different
 *    jobs). The app counts the sounds; parents never do. Every
 *    range runs on the SAME two-ended slider mechanism as the
 *    maths operations' number range (dual-range.js): difficulty
 *    is cumulative, so each is a span (3 to 5 sounds), never a
 *    pick-list with holes, and the slider steps in integers,
 *    latching point to point. The record also carries the
 *    Operations category state (below): each category's master
 *    on/off, each Words operation's on/off, the per-category
 *    range-sync preferences, and the Numbers card's
 *    per-operation ranges (the Subtraction slider's span; the
 *    Addition span is the parent config's own range). Defaults
 *    carry the developmental lag: decoding's span sits one step
 *    ahead of encoding's (3–4 against 3–3). Everything else
 *    about the game is automatic and NOT configured here: the
 *    chant always plays (the app's global sound on/off governs
 *    sound), and every new word starts at its first sound — the
 *    streak-driven per-word progression advances it from there.
 *    The settings live in session storage under the registered
 *    `word-quest:settings` key — this session only, never
 *    persisted: a new tab session starts from the clean
 *    defaults, exactly as a state link initializes a clean
 *    default state before setting the flag for the session. The
 *    one read path (read) validates the record with
 *    validSettings and falls back to the defaults on any
 *    defect — a record holding only the encoding span (the
 *    earlier shape) validates, with the rest defaulted.
 *
 * 2. The Parental Settings categories (gate only). While the
 *    `wordQuest` product flag (product-flags.js) is on, the
 *    Operations area ("What they'll practise") groups its
 *    operations into two sibling CARDS of identical grammar —
 *    Numbers and Words — each with a glyph-circle header, a
 *    master on/off switch (off collapses the card to its
 *    header plus one line: hidden in play, progress kept), and
 *    operation rows of one format: name, the operation's own
 *    switch, its own range slider. Numbers' switches are the
 *    existing operation selections themselves, re-presented;
 *    its Addition slider is the existing numbers range. Words
 *    holds Letters → Sounds (decoding) first, then Sounds →
 *    Letters (encoding) — settings only: no decoding game or
 *    picker card exists yet, and these are real preferences
 *    that will govern it when it is built. Each category with
 *    two operations also gets "Use the same range for both".
 *    The game list reflects the category switches (an off
 *    category is absent there, never greyed) through
 *    word-quest-card.js, which reads this same record. With
 *    the flag off this script changes nothing and Parental
 *    Settings is exactly the panel as it ships today. On
 *    /test/, the state link fragment #wordQuest=session is the
 *    session override — the flag's initializer — and also
 *    opens the panel, so the link drops straight into the
 *    state it exists to show. The override is ignored on every
 *    non-/test/ path.
 */
(function (root) {
  'use strict';

  /* ---------- the session settings store ---------- */
  var SOUND_MIN = 3; // the span's floor: the starter words' sound count
  var SOUND_MAX = 5; // the span's ceiling
  var ENCODING_DEFAULTS = { minSounds: 3, maxSounds: 3 };
  var DECODING_DEFAULTS = { minSounds: 3, maxSounds: 4 };

  function settingsKey() { return 'word-quest:settings'; }

  function validSpan(value) {
    if (!value || typeof value !== 'object') return null;
    var min = value.minSounds, max = value.maxSounds;
    if (typeof min !== 'number' || typeof max !== 'number') return null;
    if (min % 1 !== 0 || max % 1 !== 0) return null;
    if (min < SOUND_MIN || max > SOUND_MAX || min > max) return null;
    return { minSounds: min, maxSounds: max };
  }

  function spanOr(value, fallback) {
    if (value == null) {
      return { minSounds: fallback.minSounds, maxSounds: fallback.maxSounds };
    }
    return validSpan(value);
  }

  function flagsOr(value, fallback) {
    if (value == null) {
      var copy = {};
      Object.keys(fallback).forEach(function (k) { copy[k] = fallback[k]; });
      return copy;
    }
    if (typeof value !== 'object') return null;
    var out = {};
    var keys = Object.keys(fallback);
    for (var i = 0; i < keys.length; i++) {
      var v = value[keys[i]];
      if (v != null && typeof v !== 'boolean') return null;
      out[keys[i]] = v == null ? fallback[keys[i]] : v;
    }
    return out;
  }

  function validNumberRange(value) {
    if (!value || typeof value !== 'object') return null;
    var lo = value.lower, hi = value.upper;
    if (typeof lo !== 'number' || typeof hi !== 'number') return null;
    if (lo % 1 !== 0 || hi % 1 !== 0) return null;
    if (lo < 0 || hi > 100 || lo > hi) return null;
    return { lower: lo, upper: hi };
  }

  function validSettings(value) {
    if (!value || typeof value !== 'object') return null;
    var enc = validSpan(value);
    if (!enc) return null;
    var out = { minSounds: enc.minSounds, maxSounds: enc.maxSounds };
    out.decoding = spanOr(value.decoding, DECODING_DEFAULTS);
    if (!out.decoding) return null;
    out.categories = flagsOr(value.categories,
      { numbers: true, words: true });
    if (!out.categories) return null;
    out.operations = flagsOr(value.operations,
      { decoding: true, encoding: true });
    if (!out.operations) return null;
    out.sync = flagsOr(value.sync, { numbers: false, words: false });
    if (!out.sync) return null;
    out.numbersRanges = null;
    if (value.numbersRanges != null) {
      var add = validNumberRange(value.numbersRanges.addition);
      var sub = validNumberRange(value.numbersRanges.subtraction);
      if (!add || !sub) return null;
      out.numbersRanges = { addition: add, subtraction: sub };
    }
    return out;
  }

  function defaults() {
    return {
      minSounds: ENCODING_DEFAULTS.minSounds,
      maxSounds: ENCODING_DEFAULTS.maxSounds,
      decoding: { minSounds: DECODING_DEFAULTS.minSounds,
        maxSounds: DECODING_DEFAULTS.maxSounds },
      categories: { numbers: true, words: true },
      operations: { decoding: true, encoding: true },
      sync: { numbers: false, words: false },
      numbersRanges: null
    };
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

  /* ---------- the Parental Settings categories (gate only) ---------- */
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

  function liveConfigRange() {
    try {
      var cfg = root.QuestProfiles.loadConfig(root.location.pathname).config;
      return { lower: cfg.range.lower, upper: cfg.range.upper };
    } catch (e) { return { lower: 0, upper: 20 }; }
  }

  /* ----- shared pieces: one switch, one slider grammar ----- */

  /* Every switch in the categories is the same control: a
   * checkbox input rendered as a switch (counting-worlds.css,
   * .parent-switch-input). Numbers' operation switches are the
   * existing operation checkbox inputs themselves, given this
   * class — same state, same listeners, new presentation. */
  function switchInput(attr, name, checked) {
    var input = el('input', 'parent-switch-input');
    input.type = 'checkbox';
    input.setAttribute(attr, name);
    input.checked = checked;
    input.setAttribute('aria-label', name);
    return input;
  }

  /* A sounds range in the numbers range's own grammar: a
   * caption, a values row (From n · To n) over a two-ended
   * slider line — track, fill, two handle buttons, end ticks.
   * The slider itself is the shared DualRange mechanism. */
  function buildSoundsRange(prefix, span) {
    var wrap = el('div');
    wrap.appendChild(el('p', 'parent-wq-label', 'Sounds in a word'));
    var values = el('div', 'range-values');
    [['lower', 'From'], ['upper', 'To']].forEach(function (pair) {
      var s = el('span', null, pair[1] + ' ');
      var out = el('output');
      out.setAttribute('data-' + prefix + '-output', pair[0]);
      out.textContent = String(pair[0] === 'lower'
        ? span.minSounds : span.maxSounds);
      s.appendChild(out);
      values.appendChild(s);
    });
    wrap.appendChild(values);
    var line = el('div', 'range-line');
    line.setAttribute('data-' + prefix + '-range-line', '');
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
      h.setAttribute('data-' + prefix + '-handle', pair[0]);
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

  function soundsRange(rangeEl, prefix, getSpan, setSpan) {
    if (!root.DualRange) return null;
    var handles = {}, outputs = {};
    Array.prototype.slice.call(
      rangeEl.querySelectorAll('[data-' + prefix + '-handle]'))
      .forEach(function (h) { handles[h.dataset[prefix + 'Handle']] = h; });
    Array.prototype.slice.call(
      rangeEl.querySelectorAll('[data-' + prefix + '-output]'))
      .forEach(function (o) { outputs[o.dataset[prefix + 'Output']] = o; });
    function span() {
      var s = getSpan();
      return { lower: s.minSounds, upper: s.maxSounds };
    }
    var range = root.DualRange.create({
      line: rangeEl.querySelector('[data-' + prefix + '-range-line]'),
      fill: rangeEl.querySelector('.range-fill'),
      handles: handles, outputs: outputs
    }, {
      min: SOUND_MIN, max: SOUND_MAX, pageStep: 10,
      upperFloor: function () { return SOUND_MIN; },
      get: span,
      onChange: function (which, value) {
        var s = getSpan();
        if (which === 'lower') s.minSounds = value;
        else s.maxSounds = value;
        setSpan(s);
        range.sync(span());
      }
    });
    if (range) range.sync(span());
    return range;
  }

  /* ----- the category cards ----- */

  function categoryCard(cat, glyphs, name) {
    var card = el('section', 'parent-cat-card');
    card.setAttribute('data-cat-card', cat);
    var head = el('div', 'parent-cat-head');
    var medallion = el('span', 'parent-choice-medallion parent-cat-medallion',
      glyphs);
    medallion.setAttribute('aria-hidden', 'true');
    head.appendChild(medallion);
    head.appendChild(el('span', 'parent-cat-name', name));
    var state = el('span', 'parent-cat-state', 'On');
    state.setAttribute('data-cat-state', cat);
    head.appendChild(state);
    var toggle = switchInput('data-cat-toggle', cat,
      read().categories[cat]);
    toggle.setAttribute('aria-label', name + ' on or off');
    head.appendChild(toggle);
    card.appendChild(head);
    var off = el('p', 'parent-cat-off',
      name + ' off — hidden in play. Progress kept.');
    off.setAttribute('data-cat-off', cat);
    off.hidden = true;
    card.appendChild(off);
    var body = el('div', 'parent-cat-body');
    body.setAttribute('data-cat-body', cat);
    card.appendChild(body);
    return { card: card, body: body };
  }

  function opRow(name, sub) {
    var row = el('div', 'parent-op-row');
    var label = el('span', 'parent-op-name', name + ' ');
    if (sub) label.appendChild(el('span', 'parent-wq-sub', sub));
    row.appendChild(label);
    return row;
  }

  function syncRow(cat) {
    var row = el('label', 'parent-sync-row');
    row.appendChild(el('span', 'parent-sync-label',
      'Use the same range for both'));
    var input = switchInput('data-sync-for', cat, read().sync[cat]);
    input.setAttribute('aria-label', 'Use the same range for both');
    row.appendChild(input);
    return row;
  }

  /* ----- Numbers: the existing choices, re-presented ----- */

  var rangeFieldset = panel.querySelector('.parent-range');
  var grid = fieldset.querySelector('.parent-choice-grid');
  var opLabels = {};
  Array.prototype.slice.call(fieldset.querySelectorAll('[data-operation]'))
    .forEach(function (input) {
      opLabels[input.dataset.operation] = input.closest('.parent-choice');
    });

  function numbersOpRow(op) {
    var label = opLabels[op];
    var input = label.querySelector('[data-operation]');
    input.classList.add('parent-switch-input');
    var medallion = label.querySelector('.parent-choice-medallion');
    if (medallion) medallion.remove();
    /* The pill face stays with the .parent-choice classes; the
     * card's row grammar is its own class, so no face override
     * is ever declared for the choice labels. */
    label.classList.remove('parent-choice', 'parent-choice-addition',
      'parent-choice-subtraction');
    label.classList.add('parent-op-row');
    return label;
  }

  /* The Subtraction slider is a clone of the Addition range
   * fieldset, re-keyed to its own data attributes so the two
   * never collide; the live examples line stays Addition's
   * alone (parent-settings.js owns it). */
  function buildSubtractionRange() {
    if (!rangeFieldset) return el('div');
    var clone = rangeFieldset.cloneNode(true);
    clone.removeAttribute('data-range-fieldset');
    clone.querySelector('[data-range-line]')
      .setAttribute('data-sub-range-line', '');
    clone.querySelector('[data-range-line]').removeAttribute('data-range-line');
    Array.prototype.slice.call(clone.querySelectorAll('[data-range-handle]'))
      .forEach(function (h) {
        h.setAttribute('data-sub-handle', h.dataset.rangeHandle);
        h.removeAttribute('data-range-handle');
      });
    Array.prototype.slice.call(clone.querySelectorAll('[data-range-output]'))
      .forEach(function (o) {
        o.setAttribute('data-sub-output', o.dataset.rangeOutput);
        o.removeAttribute('data-range-output');
      });
    var examples = clone.querySelector('.parent-range-examples');
    if (examples) examples.remove();
    return clone;
  }

  function subtractionSpan() {
    var r = read();
    return r.numbersRanges ? r.numbersRanges.subtraction
      : liveConfigRange();
  }

  function writeSubtraction(span) {
    var r = read();
    r.numbersRanges = { addition: liveConfigRange(), subtraction: span };
    write(r);
  }

  /* Sync bridge, Subtraction → Addition: Addition's slider is
   * the parent config's own (parent-settings.js owns it), so a
   * synced Subtraction move drives it through its public
   * pointer contract, exactly as a parent's drag would. */
  function driveAddition(which, value) {
    var line = panel.querySelector('[data-range-line]');
    var handle = panel.querySelector('[data-range-handle="' + which + '"]');
    if (!line || !handle || !root.PointerEvent) return;
    var rect = line.getBoundingClientRect();
    if (!rect.width) return;
    var x = rect.left + (rect.width * value) / 100;
    function mk(type, cx) {
      return new root.PointerEvent(type,
        { pointerId: 91, clientX: cx, bubbles: true });
    }
    handle.dispatchEvent(mk('pointerdown', x));
    handle.dispatchEvent(mk('pointermove', x));
    handle.dispatchEvent(mk('pointerup', x));
  }

  var subRange = null;
  function wireSubtraction(clone) {
    if (!root.DualRange) return;
    var handles = {}, outputs = {};
    Array.prototype.slice.call(clone.querySelectorAll('[data-sub-handle]'))
      .forEach(function (h) { handles[h.dataset.subHandle] = h; });
    Array.prototype.slice.call(clone.querySelectorAll('[data-sub-output]'))
      .forEach(function (o) { outputs[o.dataset.subOutput] = o; });
    subRange = root.DualRange.create({
      line: clone.querySelector('[data-sub-range-line]'),
      fill: clone.querySelector('.range-fill'),
      handles: handles, outputs: outputs
    }, {
      min: 0, max: 100, pageStep: 10,
      upperFloor: function () { return 0; },
      get: subtractionSpan,
      onChange: function (which, value) {
        var span = subtractionSpan();
        span[which] = value;
        writeSubtraction(span);
        subRange.sync(span);
        if (read().sync.numbers) driveAddition(which, value);
      }
    });
    if (subRange) subRange.sync(subtractionSpan());
  }

  /* Sync bridge, Addition → Subtraction: parent-settings.js
   * re-renders the Addition outputs on every change; while
   * Numbers sync is on, the Subtraction span follows them. */
  function watchAddition() {
    if (!root.MutationObserver) return;
    var observer = new root.MutationObserver(function () {
      if (!read().sync.numbers || !subRange) return;
      var span = liveConfigRange();
      var sub = subtractionSpan();
      if (span.lower === sub.lower && span.upper === sub.upper) return;
      writeSubtraction(span);
      subRange.sync(span);
    });
    Array.prototype.slice.call(panel.querySelectorAll('[data-range-output]'))
      .forEach(function (out) { observer.observe(out, { childList: true }); });
  }

  /* ----- Words: decoding first, then encoding ----- */

  function wordsRanges() {
    var encEl = buildSoundsRange('wq',
      { minSounds: read().minSounds, maxSounds: read().maxSounds });
    var decEl = buildSoundsRange('dec', read().decoding);
    return { encEl: encEl, decEl: decEl };
  }

  var wordsSyncRanges = {};
  function wireWords(encEl, decEl) {
    function copyTo(other, span) {
      var r = read();
      if (other === 'decoding') r.decoding = span;
      else { r.minSounds = span.minSounds; r.maxSounds = span.maxSounds; }
      write(r);
      var target = other === 'decoding'
        ? wordsSyncRanges.decoding : wordsSyncRanges.encoding;
      if (target) target.sync({ lower: span.minSounds, upper: span.maxSounds });
    }
    wordsSyncRanges.encoding = soundsRange(encEl, 'wq',
      function () {
        var r = read();
        return { minSounds: r.minSounds, maxSounds: r.maxSounds };
      },
      function (span) {
        var r = read();
        r.minSounds = span.minSounds;
        r.maxSounds = span.maxSounds;
        write(r);
        if (read().sync.words) copyTo('decoding', span);
      });
    wordsSyncRanges.decoding = soundsRange(decEl, 'dec',
      function () { return read().decoding; },
      function (span) {
        var r = read();
        r.decoding = span;
        write(r);
        if (read().sync.words) copyTo('encoding', span);
      });
  }

  function wordsOpRow(name, sub, op) {
    var row = opRow(name, sub);
    var input = switchInput('data-op-toggle', op, read().operations[op]);
    input.setAttribute('aria-label', name + ' on or off');
    row.appendChild(input);
    return row;
  }

  /* ----- assembly ----- */

  fieldset.classList.add('wq-on');
  var cards = el('div', 'parent-cat-cards');
  var numbers = categoryCard('numbers', '2 3', 'Numbers');
  numbers.body.appendChild(numbersOpRow('addition'));
  if (rangeFieldset) numbers.body.appendChild(rangeFieldset);
  numbers.body.appendChild(numbersOpRow('cancellation'));
  var subClone = buildSubtractionRange();
  numbers.body.appendChild(subClone);
  numbers.body.appendChild(syncRow('numbers'));
  cards.appendChild(numbers.card);

  var words = categoryCard('words', 'a c', 'Words');
  words.card.setAttribute('data-word-quest-settings', '');
  words.body.appendChild(el('p', 'parent-wq-note',
    'Turning sounds into letters — and back — with the Word ' +
    'Quest games. These choices last for this session only.'));
  var ranges = wordsRanges();
  words.body.appendChild(wordsOpRow('Letters → Sounds', '(decoding)',
    'decoding'));
  words.body.appendChild(ranges.decEl);
  words.body.appendChild(wordsOpRow('Sounds → Letters', '(encoding)',
    'encoding'));
  words.body.appendChild(ranges.encEl);
  words.body.appendChild(el('p', 'parent-wq-note',
    'Words with this many sounds take turns. ' +
    'The game counts the sounds.'));
  words.body.appendChild(syncRow('words'));
  cards.appendChild(words.card);

  var bothOff = el('p', 'parent-cat-both-off', 'Only Explore will show.');
  bothOff.setAttribute('data-cat-both-off', '');
  bothOff.hidden = true;
  fieldset.appendChild(cards);
  fieldset.appendChild(bothOff);
  if (grid) grid.remove();

  wireSubtraction(subClone);
  wireWords(ranges.encEl, ranges.decEl);
  watchAddition();

  /* ----- category and operation state ----- */

  function applyCategories() {
    var r = read();
    ['numbers', 'words'].forEach(function (cat) {
      var on = r.categories[cat];
      var body = fieldset.querySelector('[data-cat-body="' + cat + '"]');
      var off = fieldset.querySelector('[data-cat-off="' + cat + '"]');
      var state = fieldset.querySelector('[data-cat-state="' + cat + '"]');
      if (body) body.hidden = !on;
      if (off) off.hidden = on;
      if (state) state.textContent = on ? 'On' : 'Off';
    });
    bothOff.hidden = r.categories.numbers || r.categories.words;
  }

  Array.prototype.slice.call(fieldset.querySelectorAll('[data-cat-toggle]'))
    .forEach(function (input) {
      input.addEventListener('change', function () {
        var r = read();
        r.categories[input.dataset.catToggle] = input.checked;
        write(r);
        applyCategories();
      });
    });
  Array.prototype.slice.call(fieldset.querySelectorAll('[data-op-toggle]'))
    .forEach(function (input) {
      input.addEventListener('change', function () {
        var r = read();
        r.operations[input.dataset.opToggle] = input.checked;
        write(r);
      });
    });
  Array.prototype.slice.call(fieldset.querySelectorAll('[data-sync-for]'))
    .forEach(function (input) {
      input.addEventListener('change', function () {
        var cat = input.dataset.syncFor;
        var r = read();
        r.sync[cat] = input.checked;
        write(r);
        if (input.checked && cat === 'numbers' && subRange) {
          var span = liveConfigRange();
          writeSubtraction(span);
          subRange.sync(span);
        }
        if (input.checked && cat === 'words') {
          var enc = read();
          var target = wordsSyncRanges.decoding;
          if (target) {
            target.sync({ lower: enc.minSounds, upper: enc.maxSounds });
          }
          var after = read();
          after.decoding = { minSounds: enc.minSounds,
            maxSounds: enc.maxSounds };
          write(after);
        }
      });
    });
  applyCategories();

  /* The state link drops straight into the state it shows. */
  if (viaOverride) panel.open = true;
})(typeof window === 'undefined' ? globalThis : window);
