/* Word Solve settings + its Parental Settings categories.
 * The store (window.WordQuestSettings): the Words ranges — SOUNDS
 * (phonemes) per word, encoding and decoding alike — plus the category
 * state (masters, switches, sync) and the Numbers per-operation
 * ranges, all on the shared slider (dual-range.js). Defaults carry the
 * lag (decoding 3–4, encoding 3–3) and Words OFF (a parent turns it
 * on). The record lives in the parent configuration (profiles.js) as
 * its `wordQuest` section — persisted; an absent section reads as the
 * defaults. Every read is a fresh config load and every write a
 * load → set section → save, so this store and parent-settings.js,
 * the config's other writer, cannot clobber each other's fields
 * (parent-settings takes the section from storage at save time).
 * The categories (gate only): Operations groups into two sibling
 * CARDS — Numbers and Words — each crowned by a header band (master
 * switch; off collapses it to its header plus one line), one boxed
 * section per operation, and a sync bridge on the seam. Words holds
 * decoding first, then encoding (both live on word-quest.html); this
 * script also owns the one canonical Solve description and its
 * state-aware badge. There is no flag: the cards are part of Parental
 * Settings for everyone; on /test/, a state link carrying the legacy
 * #wordQuest=session fragment — a harmless no-op now — still opens
 * the panel it lands on.
 *
 * Count Solve's pair lives in this same record: its two spans
 * (numbers per encounter, 0–10 by default) and its operation
 * switches, under `counting` / `countOperations` — one record,
 * one store, the counting sections inside the Numbers card (Cars
 * → Number, then Number → Cars, with their sync bridge). The
 * counting operations default OFF: a parent turns them on
 * deliberately; the EXPERIMENTAL tag rides the pair's state
 * links and its picker card (the settings panel's one tag
 * stays the Words header's, per the harmony rule). The legacy
 * #countQuest=session fragment opens the panel the same way. */
(function (root) {
  'use strict';
  /* ---------- the settings store ---------- */
  var SOUND_MIN = 3; // the span's floor: the starter words' sound count
  var SOUND_MAX = 5; // the span's ceiling
  var ENCODING_DEFAULTS = { minSounds: 3, maxSounds: 3 };
  var DECODING_DEFAULTS = { minSounds: 3, maxSounds: 4 };

  /* Category keys are the registry's declared subjects: founders
   * keep their defaults; a later declaration joins, default off. */
  function categoryDefaults() {
    var d = { numbers: true, words: false };
    if (root.SolveSession && root.SolveSession.subjectMeta) {
      root.SolveSession.subjectMeta().forEach(function (m) {
        if (!(m.id in d)) d[m.id] = false;
      });
    }
    return d;
  }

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

  /* Count Solve's spans (the counting pair inside Numbers):
   * a number range like the operations' own, defaulting to
   * the four-year-old's 0–10. A record from before counting
   * existed carries no counting fields at all — absence is
   * the default, never an invalid record. */
  var COUNT_SPAN_DEFAULT = { lower: 0, upper: 10 };
  function rangeOr(value, fallback) {
    if (value == null) return { lower: fallback.lower, upper: fallback.upper };
    return validNumberRange(value);
  }

  function foldCounting(value) {
    var enc = rangeOr(value && value.encoding, COUNT_SPAN_DEFAULT);
    var dec = rangeOr(value && value.decoding, COUNT_SPAN_DEFAULT);
    if (!enc || !dec) return null;
    return { encoding: enc, decoding: dec };
  }

  function validSettings(value) {
    if (!value || typeof value !== 'object') return null;
    var enc = validSpan(value);
    if (!enc) return null;
    var out = { minSounds: enc.minSounds, maxSounds: enc.maxSounds };
    out.decoding = spanOr(value.decoding, DECODING_DEFAULTS);
    if (!out.decoding) return null;
    out.categories = flagsOr(value.categories, categoryDefaults());
    out.operations = flagsOr(value.operations, { decoding: true, encoding: true });
    out.sync = flagsOr(value.sync, { numbers: false, words: false, counting: false });
    if (!out.categories || !out.operations || !out.sync) return null;
    out.numbersRanges = null;
    if (value.numbersRanges != null) {
      var add = validNumberRange(value.numbersRanges.addition);
      var sub = validNumberRange(value.numbersRanges.subtraction);
      if (!add || !sub) return null;
      out.numbersRanges = { addition: add, subtraction: sub };
    }
    out.counting = foldCounting(value.counting);
    if (!out.counting) return null;
    out.countOperations = flagsOr(value.countOperations, { encoding: false, decoding: false });
    if (!out.countOperations) return null;
    return out;
  }

  function defaults() {
    return { minSounds: ENCODING_DEFAULTS.minSounds, maxSounds: ENCODING_DEFAULTS.maxSounds,
      decoding: { minSounds: DECODING_DEFAULTS.minSounds, maxSounds: DECODING_DEFAULTS.maxSounds },
      categories: categoryDefaults(), operations: { decoding: true, encoding: true },
      sync: { numbers: false, words: false, counting: false }, numbersRanges: null,
      counting: { encoding: { lower: 0, upper: 10 }, decoding: { lower: 0, upper: 10 } },
      countOperations: { encoding: false, decoding: false } };
  }

  function read() {
    try {
      var QP = root.QuestProfiles;
      var parsed = QP && QP.loadConfig ? QP.loadConfig(root.location.pathname).config.wordQuest : null;
      return validSettings(parsed) || defaults();
    } catch (e) { return defaults(); }
  }

  function write(next) {
    var valid = validSettings(next);
    if (!valid) return false;
    try {
      var QP = root.QuestProfiles;
      if (!QP || !QP.loadConfig || !QP.saveConfig) return false;
      var loaded = QP.loadConfig(root.location.pathname);
      loaded.config.wordQuest = valid;
      QP.saveConfig(root.location.pathname, loaded.profileName, loaded.config);
      return true;
    } catch (e) { return false; }
  }

  root.WordQuestSettings = { read: read, write: write, validSettings: validSettings, SOUND_MIN: SOUND_MIN, SOUND_MAX: SOUND_MAX };

  /* ---------- the Parental Settings categories (gate only) ---------- */
  var doc = root.document;
  if (!doc) return;
  var panel = doc.querySelector('.parent-settings');
  var fieldset = panel && panel.querySelector('.parent-operations');
  if (!fieldset) return; // not the gate: the store alone is the export

  var viaOverride = (function () {
    if (!/^\/test\//.test(root.location.pathname || '')) return false;
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return false;
    try { return new URLSearchParams(hash.slice(1)).get('wordQuest') === 'session'; }
    catch (e) { return false; }
  })();

  /* The panel's shared pieces live in the UI kit
   * (settings-ui-kit.js): one switch, one slider grammar,
   * one card grammar for every category. */
  var uiKit = window.SettingsUIKit.create({ document: doc, read: read });
  var el = uiKit.el;
  var switchInput = uiKit.switchInput;
  var badgeEl = uiKit.badgeEl;
  var categoryCard = uiKit.categoryCard;
  var opRow = uiKit.opRow;
  var opSection = uiKit.opSection;
  var syncBridge = uiKit.syncBridge;

  function liveConfigRange() {
    try {
      var cfg = root.QuestProfiles.loadConfig(root.location.pathname).config;
      return { lower: cfg.range.lower, upper: cfg.range.upper };
    } catch (e) { return { lower: 0, upper: 20 }; }
  }

  /* ----- shared pieces: one switch, one slider grammar ----- */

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
  /* Words examples: the Numbers pattern, from the bank's own picks. */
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

  fieldset.classList.add('wq-on');
  var cards = el('div', 'parent-cat-cards');
  var numbers = categoryCard('numbers', '2 3', 'Numbers');
  var subClone = buildSubtractionRange();
  addExamples = rangeFieldset ? rangeFieldset.querySelector('.parent-range-examples') : null;
  subExamples = subClone.querySelector('[data-sub-examples]');
  numbers.body.appendChild(opSection(numbersOpRow('addition'), rangeFieldset));
  numbers.body.appendChild(syncBridge('numbers'));
  numbers.body.appendChild(opSection(numbersOpRow('cancellation'), subClone));
  var countUI = window.CountingSettingsUI.create({
    el: el, opRow: opRow, opSection: opSection,
    switchInput: switchInput, syncBridge: syncBridge,
    rangeFieldset: rangeFieldset, read: read, write: write });
  countUI.nodes.forEach(function (n) { numbers.body.appendChild(n); });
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

  /* Subjects row (parent-games.js): each chip writes its category. */
  var subjectMetas = root.SolveSession && root.SolveSession.subjectMeta
    ? root.SolveSession.subjectMeta() : [];
  var chipsRow = root.ParentGames ? root.ParentGames.buildChips(subjectMetas,
    function (id) {
      var r = read();
      if (r.categories[id]) {
        /* Turning a subject OFF is refused at the chip, with
         * the reason beside it, when either guard holds: it is
         * the last subject on, or — the cross-layer guard —
         * it is the subject keeping the only on game in play
         * (the games' own toggles are the parents'; a subject
         * change never silently empties play over them). */
        if (root.ParentGames.isLast(r.categories, id)) {
          root.ParentGames.refuseAt(
            fieldset.querySelector('[data-chip-note]'),
            'One subject stays on.');
          return;
        }
        if (root.ParentGames.emptiesPlay(r.categories, id)) {
          root.ParentGames.refuseAt(
            fieldset.querySelector('[data-chip-note]'),
            'One game stays on.');
          return;
        }
      }
      r.categories[id] = !r.categories[id];
      write(r); applyCategories();
    }) : null;

  var bothOff = el('p', 'parent-cat-both-off', '');
  bothOff.setAttribute('data-cat-both-off', ''); bothOff.hidden = true;
  if (chipsRow) fieldset.appendChild(chipsRow);
  fieldset.appendChild(cards);
  fieldset.appendChild(bothOff);
  if (grid) grid.remove();

  wireSubtraction(subClone); wireWords(encEl, decEl);
  watchAddition();

  /* ----- category and operation state ----- */

  function applyCategories() {
    var r = read();
    if (root.ParentGames) root.ParentGames.hideRefusals(fieldset);
    ['numbers', 'words'].forEach(function (cat) {
      var on = r.categories[cat];
      var body = fieldset.querySelector('[data-cat-body="' + cat + '"]');
      var off = fieldset.querySelector('[data-cat-off="' + cat + '"]');
      var state = fieldset.querySelector('[data-cat-state="' + cat + '"]');
      var toggle = fieldset.querySelector('[data-cat-toggle="' + cat + '"]');
      if (body) body.hidden = !on; if (off) off.hidden = on;
      if (state) state.textContent = on ? 'On' : 'Off';
      if (toggle) toggle.checked = on;
    });
    if (root.ParentGames) root.ParentGames.renderChips(r.categories);
    bothOff.hidden = r.categories.numbers || r.categories.words;
    if (!bothOff.hidden && root.SolveSession) bothOff.textContent =
      root.SolveSession.pickerSummary(r.categories,
        root.ParentGames ? root.ParentGames.gameToggles() : null);
    if (root.ParentGames) root.ParentGames.render(r.categories);
    /* Refresh the parent-settings draft too: its range floor
     * reads Solve's effective on-ness, which a subject flip
     * can change. */
    if (root.ParentSettings && root.ParentSettings.refresh) root.ParentSettings.refresh();
  }

  function bindAll(sel, fn) {
    Array.prototype.slice.call(fieldset.querySelectorAll(sel)).forEach(function (input) {
      input.addEventListener('change', function () { fn(input); });
    });
  }
  bindAll('[data-cat-toggle]', function (input) {
    var cat = input.dataset.catToggle;
    var r = read();
    if (!input.checked && root.ParentGames &&
        root.ParentGames.isLast(r.categories, cat)) {
      input.checked = true;
      root.ParentGames.refuseAt(
        fieldset.querySelector('[data-cat-note="' + cat + '"]'),
        'One subject stays on.');
      return;
    }
    if (!input.checked && root.ParentGames &&
        root.ParentGames.emptiesPlay(r.categories, cat)) {
      /* The cross-layer guard, at the card master as at the
       * chip: this subject keeps the only on game in play. */
      input.checked = true;
      root.ParentGames.refuseAt(
        fieldset.querySelector('[data-cat-note="' + cat + '"]'),
        'One game stays on.');
      return;
    }
    r.categories[cat] = input.checked;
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
    if (input.checked && cat === 'counting') countUI.syncNow();
  });
  applyCategories();
  renderExamples(); renderWordExamples(); countUI.renderExamples();

  /* The state link drops straight into the state it shows. */
  if (viaOverride || countUI.sessionOverride) panel.open = true;
})(typeof window === 'undefined' ? globalThis : window);
