/* Word Solve session settings + its Parental Settings categories.
 * The store (window.WordQuestSettings): the Words ranges — SOUNDS
 * (phonemes) per word, encoding and decoding alike — plus the category
 * state (masters, switches, sync) and the Numbers per-operation ranges.
 * Every range runs on the shared slider (dual-range.js); defaults carry
 * the lag (decoding 3–4, encoding 3–3) and Words OFF (a parent turns it
 * on). The record lives in session storage under the registered
 * `word-quest:settings` key — session only, never persisted.
 * The categories (gate only): with the `wordQuest` flag on, Operations
 * groups into two sibling CARDS of identical grammar — Numbers and
 * Words — each crowned by a header band (medallion, subject badge,
 * master switch; off collapses it to its header plus one line), one
 * boxed section per operation (name, switch, slider, examples), and a
 * sync bridge on the seam between them. Words holds decoding first,
 * then encoding (both live on word-quest.html). Off categories are
 * absent from the game list, never greyed (word-quest-card.js). This
 * script also owns the one canonical Solve description and its
 * state-aware badge. Flag off, it changes nothing. On /test/,
 * #wordQuest=session opens the panel. */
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
    if (value == null) return { minSounds: fallback.minSounds, maxSounds: fallback.maxSounds };
    return validSpan(value);
  }

  function flagsOr(value, fallback) {
    if (value == null) value = {};
    if (typeof value !== 'object') return null;
    var out = {}, keys = Object.keys(fallback);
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
    out.categories = flagsOr(value.categories, { numbers: true, words: false });
    if (!out.categories) return null;
    out.operations = flagsOr(value.operations, { decoding: true, encoding: true });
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
    return { minSounds: ENCODING_DEFAULTS.minSounds, maxSounds: ENCODING_DEFAULTS.maxSounds,
      decoding: { minSounds: DECODING_DEFAULTS.minSounds, maxSounds: DECODING_DEFAULTS.maxSounds },
      categories: { numbers: true, words: false }, operations: { decoding: true, encoding: true },
      sync: { numbers: false, words: false }, numbersRanges: null };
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

  root.WordQuestSettings = { read: read, write: write, validSettings: validSettings,
    SOUND_MIN: SOUND_MIN, SOUND_MAX: SOUND_MAX };

  /* ---------- the Parental Settings categories (gate only) ---------- */
  var doc = root.document;
  if (!doc) return;
  var panel = doc.querySelector('.parent-settings');
  var fieldset = panel && panel.querySelector('.parent-operations');
  if (!fieldset) return; // not the gate: the store alone is the export

  function sessionOverride() {
    if (!/^\/test\//.test(root.location.pathname || '')) return false;
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return false;
    try { return new URLSearchParams(hash.slice(1)).get('wordQuest') === 'session'; }
    catch (e) { return false; }
  }

  var viaOverride = sessionOverride();
  var flags = root.ProductFlags;
  if (!viaOverride && !(flags && flags.wordQuest)) return;

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls; if (text != null) n.textContent = text;
    return n;
  }

  function liveConfigRange() {
    try {
      var cfg = root.QuestProfiles.loadConfig(root.location.pathname).config;
      return { lower: cfg.range.lower, upper: cfg.range.upper };
    } catch (e) { return { lower: 0, upper: 20 }; }
  }

  /* ----- shared pieces: one switch, one slider grammar ----- */

  /* Every switch is one control (.parent-switch-input) at three sizes: master enlarged, sync .parent-switch-sm, operations base. */
  function switchInput(attr, name, checked) {
    var input = el('input', 'parent-switch-input');
    input.type = 'checkbox';
    input.setAttribute(attr, name);
    input.checked = checked;
    input.setAttribute('aria-label', name);
    return input;
  }

  /* A subject badge (subject-badges.js) as a quiet inline cue. */
  function badgeEl(kind, onBand) {
    var s = el('span', 'wq-badge');
    s.setAttribute('aria-hidden', 'true');
    if (root.SubjectBadges) s.innerHTML = root.SubjectBadges.svg(kind, onBand);
    return s;
  }

  /* A sounds range in the numbers range's own grammar. */
  function buildSoundsRange(prefix, span) {
    var wrap = el('div');
    wrap.appendChild(el('p', 'parent-wq-label', 'Sounds in a word'));
    var values = el('div', 'range-values');
    [['lower', 'From'], ['upper', 'To']].forEach(function (pair) {
      var s = el('span', null, pair[1] + ' ');
      var out = el('output');
      out.setAttribute('data-' + prefix + '-output', pair[0]);
      out.textContent = String(pair[0] === 'lower' ? span.minSounds : span.maxSounds);
      s.appendChild(out); values.appendChild(s);
    });
    wrap.appendChild(values);
    var line = el('div', 'range-line');
    line.setAttribute('data-' + prefix + '-range-line', '');
    ['range-track', 'range-fill'].forEach(function (cls) {
      var s = el('span', cls);
      s.setAttribute('aria-hidden', 'true'); line.appendChild(s);
    });
    [['lower', 'Fewest sounds in a word'], ['upper', 'Most sounds in a word']].forEach(function (pair) {
      var h = el('button', 'range-handle');
      h.type = 'button'; h.setAttribute('data-' + prefix + '-handle', pair[0]);
      h.setAttribute('role', 'slider'); h.setAttribute('aria-label', pair[1]);
      h.setAttribute('aria-valuemin', String(SOUND_MIN));
      h.setAttribute('aria-valuemax', String(SOUND_MAX)); line.appendChild(h);
    });
    [[SOUND_MIN, 'range-tick-0'], [4, 'range-tick-50'], [SOUND_MAX, 'range-tick-100']].forEach(function (pair) {
      var tick = el('span', 'range-tick ' + pair[1], String(pair[0]));
      tick.setAttribute('aria-hidden', 'true'); line.appendChild(tick);
    });
    wrap.appendChild(line);
    var ex = el('p', 'parent-range-examples');
    ex.setAttribute('data-' + prefix + '-examples', '');
    ex.setAttribute('aria-live', 'polite'); wrap.appendChild(ex);
    return wrap;
  }

  function soundsRange(rangeEl, prefix, getSpan, setSpan) {
    if (!root.DualRange) return null;
    var handles = {}, outputs = {};
    Array.prototype.slice.call(rangeEl.querySelectorAll('[data-' + prefix + '-handle]'))
      .forEach(function (h) { handles[h.dataset[prefix + 'Handle']] = h; });
    Array.prototype.slice.call(rangeEl.querySelectorAll('[data-' + prefix + '-output]'))
      .forEach(function (o) { outputs[o.dataset[prefix + 'Output']] = o; });
    function span() { var s = getSpan(); return { lower: s.minSounds, upper: s.maxSounds }; }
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
        s[which === 'lower' ? 'minSounds' : 'maxSounds'] = value;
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
    var medallion = el('span', 'parent-choice-medallion parent-cat-medallion', glyphs);
    medallion.setAttribute('aria-hidden', 'true');
    head.appendChild(medallion);
    head.appendChild(badgeEl(cat === 'numbers' ? 'numbers' : 'letters', true));
    if (cat === 'words') {
      /* The header row is at capacity at phone width: the tag rides
       * under the name rather than forcing the row wider than the card. */
      var nameWrap = el('span', 'parent-cat-name-wrap');
      nameWrap.appendChild(el('span', 'parent-cat-name', name));
      var expTag = el('span', 'wq-exp-tag', 'Experimental');
      expTag.setAttribute('data-exp-tag', 'words');
      nameWrap.appendChild(expTag);
      head.appendChild(nameWrap);
    } else {
      head.appendChild(el('span', 'parent-cat-name', name));
    }
    var state = el('span', 'parent-cat-state', 'On');
    state.setAttribute('data-cat-state', cat); head.appendChild(state);
    var toggle = switchInput('data-cat-toggle', cat, read().categories[cat]);
    toggle.setAttribute('aria-label', name + ' on or off'); head.appendChild(toggle);
    card.appendChild(head);
    var off = el('p', 'parent-cat-off', name + ' off — hidden in play. Progress kept.');
    off.setAttribute('data-cat-off', cat); off.hidden = true; card.appendChild(off);
    var body = el('div', 'parent-cat-body');
    body.setAttribute('data-cat-body', cat); card.appendChild(body);
    return { card: card, body: body };
  }

  function opRow(name, sub) {
    var row = el('div', 'parent-op-row');
    var label = el('span', 'parent-op-name', name + ' ');
    if (sub) label.appendChild(el('span', 'parent-wq-sub', sub));
    row.appendChild(label); return row;
  }

  function opSection(row, rangeEl) {
    var s = el('section', 'parent-op-section');
    s.appendChild(row); if (rangeEl) s.appendChild(rangeEl);
    return s;
  }

  /* The sync bridge: a centred pill straddling the seam between the
   * sections — small switch, link icon, label; not a third row. */
  var LINK_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  function syncBridge(cat) {
    var row = el('label', 'parent-sync-bridge');
    var input = switchInput('data-sync-for', cat, read().sync[cat]);
    input.classList.add('parent-switch-sm');
    input.setAttribute('aria-label', 'Use the same range for both');
    row.appendChild(input);
    var icon = el('span', 'parent-sync-icon'); icon.innerHTML = LINK_SVG;
    row.appendChild(icon);
    row.appendChild(el('span', 'parent-sync-label', 'Use the same range for both'));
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
    /* The pill face stays with the .parent-choice classes; the row grammar is its own class. */
    label.classList.remove('parent-choice', 'parent-choice-addition', 'parent-choice-subtraction');
    label.classList.add('parent-op-row');
    return label;
  }

  /* The Subtraction slider clones the Addition range fieldset, re-keyed, examples included. */
  function buildSubtractionRange() {
    if (!rangeFieldset) return el('div');
    var clone = rangeFieldset.cloneNode(true);
    clone.removeAttribute('data-range-fieldset');
    var line = clone.querySelector('[data-range-line]');
    line.setAttribute('data-sub-range-line', ''); line.removeAttribute('data-range-line');
    Array.prototype.slice.call(clone.querySelectorAll('[data-range-handle]'))
      .forEach(function (h) { h.setAttribute('data-sub-handle', h.dataset.rangeHandle);
        h.removeAttribute('data-range-handle'); });
    Array.prototype.slice.call(clone.querySelectorAll('[data-range-output]'))
      .forEach(function (o) { o.setAttribute('data-sub-output', o.dataset.rangeOutput);
        o.removeAttribute('data-range-output'); });
    var examples = clone.querySelector('.parent-range-examples');
    if (examples) examples.setAttribute('data-sub-examples', '');
    return clone;
  }

  function subtractionSpan() {
    var r = read();
    return r.numbersRanges ? r.numbersRanges.subtraction : liveConfigRange();
  }

  function writeSubtraction(span) {
    var r = read();
    r.numbersRanges = { addition: liveConfigRange(), subtraction: span }; write(r);
  }

  /* Sync bridge, Subtraction → Addition: a synced move drives Addition's slider by pointer. */
  function driveAddition(which, value) {
    var line = panel.querySelector('[data-range-line]');
    var handle = panel.querySelector('[data-range-handle="' + which + '"]');
    if (!line || !handle || !root.PointerEvent) return;
    var rect = line.getBoundingClientRect(); if (!rect.width) return;
    var x = rect.left + (rect.width * value) / 100;
    function mk(type, cx) { return new root.PointerEvent(type, { pointerId: 91, clientX: cx, bubbles: true }); }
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
        renderExamples();
        if (read().sync.numbers) driveAddition(which, value);
      }
    });
    if (subRange) subRange.sync(subtractionSpan());
  }

  /* Addition outputs observer: on parent-settings.js re-renders, sync Subtraction, re-scope examples. */
  function watchAddition() {
    if (!root.MutationObserver) return;
    var observer = new root.MutationObserver(function () {
      if (read().sync.numbers && subRange) {
        var span = liveConfigRange();
        var sub = subtractionSpan();
        if (span.lower !== sub.lower || span.upper !== sub.upper) {
          writeSubtraction(span);
          subRange.sync(span);
        }
      }
      renderExamples();
    });
    Array.prototype.slice.call(panel.querySelectorAll('[data-range-output]'))
      .forEach(function (out) { observer.observe(out, { childList: true }); });
  }

  /* ----- per-operation examples ----- */
  var addExamples = null;
  var subExamples = null;
  /* Two deterministic picks from the operation's legal pool in its own range. */
  function exampleLine(op, span) {
    var QR = root.QuestRange;
    if (!QR || !QR.legalProblems) return '';
    var pool = QR.legalProblems(op, span), picks;
    if (!pool.length || span.upper < 1) picks = [{ a: 0, b: 0 }];
    else { var i = Math.floor(pool.length / 3), j = Math.floor(2 * pool.length / 3);
      picks = i === j ? [pool[i]] : [pool[i], pool[j]]; }
    var sign = op === 'addition' ? ' + ' : ' \u2212 ';
    return 'Examples: ' + picks.map(function (p) { return p.a + sign + p.b; }).join(' \u00b7 ');
  }
  /* Each line shows only its own operation, from its own range. */
  function renderExamples() {
    var cfg;
    try { cfg = root.QuestProfiles.loadConfig(root.location.pathname).config; }
    catch (e) { return; }
    if (addExamples && cfg.modes.guided) {
      var t = exampleLine('addition', liveConfigRange());
      if (t && addExamples.textContent !== t) addExamples.textContent = t;
    }
    if (subExamples) {
      var s = cfg.modes.guided ? exampleLine('cancellation', subtractionSpan()) : '';
      if (subExamples.textContent !== s) subExamples.textContent = s;
    }
  }

  var decExamples = null;
  var encExamples = null;
  /* Words examples: the Numbers pattern, from the bank (reading-words.js
   * owns the picks). Decoding reads whole words; encoding blanks letter 1. */
  function renderWordExamples() {
    var RW = root.ReadingWords;
    if (!RW || !RW.examplesLine) return;
    var r = read();
    if (decExamples) decExamples.textContent = RW.examplesLine(r.decoding, false);
    if (encExamples) encExamples.textContent = RW.examplesLine(
      { minSounds: r.minSounds, maxSounds: r.maxSounds }, true);
  }

  /* ----- Words: decoding first, then encoding ----- */

  var wordsSyncRanges = {};
  function wireWords(encEl, decEl) {
    function copyTo(other, span) {
      var r = read();
      if (other === 'decoding') r.decoding = span;
      else { r.minSounds = span.minSounds; r.maxSounds = span.maxSounds; }
      write(r);
      if (wordsSyncRanges[other]) wordsSyncRanges[other]
        .sync({ lower: span.minSounds, upper: span.maxSounds });
    }
    wordsSyncRanges.encoding = soundsRange(encEl, 'wq',
      function () { var r = read(); return { minSounds: r.minSounds, maxSounds: r.maxSounds }; },
      function (span) {
        var r = read();
        r.minSounds = span.minSounds;
        r.maxSounds = span.maxSounds;
        write(r);
        if (read().sync.words) copyTo('decoding', span);
        renderWordExamples();
      });
    wordsSyncRanges.decoding = soundsRange(decEl, 'dec',
      function () { return read().decoding; },
      function (span) {
        var r = read();
        r.decoding = span;
        write(r);
        if (read().sync.words) copyTo('encoding', span);
        renderWordExamples();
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

  /* The one canonical Solve description: the modes fieldset's Solve line,
   * read live from the category masters on every flip (applyCategories
   * re-renders it); the row's subject badge rides the same render. */
  var modes = panel.querySelector('.parent-modes');
  var guidedInput = modes && modes.querySelector('[data-mode="guided"]');
  var guidedLabel = guidedInput && guidedInput.closest('label');
  var solveDesc = guidedLabel ? guidedLabel.querySelector('small') : null;
  var SOLVE_TEXT = {
    both: 'Numbers and Words, mixed in one game. Every tap helps reach the answer.',
    numbers: 'Every move helps solve the problem.',
    words: 'Words in one game. Every tap helps reach the answer.' };
  function renderSolveDescription() {
    if (!solveDesc) return;
    var cats = read().categories;
    solveDesc.hidden = !cats.numbers && !cats.words;
    if (solveBadge) {
      solveBadge.hidden = solveDesc.hidden;
      if (!solveBadge.hidden && root.SubjectBadges) solveBadge.innerHTML =
        root.SubjectBadges.svg(cats.numbers
          ? (cats.words ? 'mixed' : 'numbers') : 'letters', false);
    }
    if (solveDesc.hidden) return;
    solveDesc.textContent = cats.numbers
      ? (cats.words ? SOLVE_TEXT.both : SOLVE_TEXT.numbers) : SOLVE_TEXT.words;
  }
  /* Row badges trail the name (headers lead it): Solve's is state-aware. */
  var solveBadge = null;
  var gStrong = guidedLabel && guidedLabel.querySelector('strong');
  if (gStrong) { solveBadge = badgeEl('mixed', false); gStrong.appendChild(solveBadge); }
  var freeInput = modes && modes.querySelector('[data-mode="free"]');
  var fStrong = freeInput && freeInput.closest('label').querySelector('strong');
  if (fStrong) fStrong.appendChild(badgeEl('numbers', false));

  fieldset.classList.add('wq-on');
  var cards = el('div', 'parent-cat-cards');
  var numbers = categoryCard('numbers', '2 3', 'Numbers');
  var subClone = buildSubtractionRange();
  addExamples = rangeFieldset ? rangeFieldset.querySelector('.parent-range-examples') : null;
  subExamples = subClone.querySelector('[data-sub-examples]');
  numbers.body.appendChild(opSection(numbersOpRow('addition'), rangeFieldset));
  numbers.body.appendChild(syncBridge('numbers'));
  numbers.body.appendChild(opSection(numbersOpRow('cancellation'), subClone));
  cards.appendChild(numbers.card);

  var words = categoryCard('words', 'a c', 'Words');
  words.card.setAttribute('data-word-quest-settings', '');
  var encEl = buildSoundsRange('wq', { minSounds: read().minSounds, maxSounds: read().maxSounds });
  var decEl = buildSoundsRange('dec', read().decoding);
  decExamples = decEl.querySelector('[data-dec-examples]');
  encExamples = encEl.querySelector('[data-wq-examples]');
  words.body.appendChild(opSection(wordsOpRow('Letters → Sounds', '(decoding)', 'decoding'), decEl));
  words.body.appendChild(syncBridge('words'));
  words.body.appendChild(opSection(wordsOpRow('Sounds → Letters', '(encoding)', 'encoding'), encEl));
  words.body.appendChild(el('p', 'parent-wq-note',
    'Words with this many sounds take turns. The game counts the sounds.'));
  cards.appendChild(words.card);

  var bothOff = el('p', 'parent-cat-both-off', 'Only Explore will show.');
  bothOff.setAttribute('data-cat-both-off', ''); bothOff.hidden = true;
  fieldset.appendChild(cards);
  fieldset.appendChild(bothOff);
  if (grid) grid.remove();

  wireSubtraction(subClone); wireWords(encEl, decEl);
  watchAddition();

  /* ----- category and operation state ----- */

  function applyCategories() {
    var r = read();
    ['numbers', 'words'].forEach(function (cat) {
      var on = r.categories[cat];
      var body = fieldset.querySelector('[data-cat-body="' + cat + '"]');
      var off = fieldset.querySelector('[data-cat-off="' + cat + '"]');
      var state = fieldset.querySelector('[data-cat-state="' + cat + '"]');
      if (body) body.hidden = !on; if (off) off.hidden = on;
      if (state) state.textContent = on ? 'On' : 'Off';
    });
    bothOff.hidden = r.categories.numbers || r.categories.words;
    renderSolveDescription();
  }

  function bindAll(sel, fn) {
    Array.prototype.slice.call(fieldset.querySelectorAll(sel)).forEach(function (input) {
      input.addEventListener('change', function () { fn(input); });
    });
  }
  bindAll('[data-cat-toggle]', function (input) {
    var r = read();
    r.categories[input.dataset.catToggle] = input.checked;
    write(r); applyCategories();
  });
  bindAll('[data-op-toggle]', function (input) {
    var r = read();
    r.operations[input.dataset.opToggle] = input.checked;
    write(r);
  });
  bindAll('[data-sync-for]', function (input) {
    var cat = input.dataset.syncFor;
    var r = read();
    r.sync[cat] = input.checked;
    write(r);
    if (input.checked && cat === 'numbers' && subRange) {
      var span = liveConfigRange();
      writeSubtraction(span); subRange.sync(span); renderExamples();
    }
    if (input.checked && cat === 'words') {
      var enc = read();
      if (wordsSyncRanges.decoding) wordsSyncRanges.decoding.sync({ lower: enc.minSounds, upper: enc.maxSounds });
      enc.decoding = { minSounds: enc.minSounds, maxSounds: enc.maxSounds };
      write(enc);
      renderWordExamples();
    }
  });
  applyCategories();
  renderExamples(); renderWordExamples();

  /* The state link drops straight into the state it shows. */
  if (viaOverride) panel.open = true;
})(typeof window === 'undefined' ? globalThis : window);
