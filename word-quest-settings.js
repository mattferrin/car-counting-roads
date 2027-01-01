/* Word Solve settings + the Parental Settings categories.
 * The store (window.WordQuestSettings): the Words ranges — SOUNDS
 * (phonemes) per word, encoding and decoding alike — plus the
 * category state (masters, switches, sync), the Arithmetic
 * per-operation ranges, Count Solve's pair (its two spans, 0–10
 * by default, and its operation switches, under `counting` /
 * `countOperations`; the counting operations default OFF — a
 * parent turns them on deliberately), and the age presets'
 * working bands (under `bands`), all on the shared slider
 * (dual-range.js). Defaults carry the lag (decoding 3–4,
 * encoding 3–3) and Words OFF (a parent turns it on). The record
 * lives in the parent configuration (profiles.js) as its
 * `wordQuest` section — persisted; an absent section reads as
 * the defaults. Every read is a fresh config load and every
 * write a load → set section → save, so this store and
 * parent-settings.js, the config's other writer, cannot clobber
 * each other's fields (parent-settings takes the section from
 * storage at save time).
 * The categories (gate only): sibling CARDS — Arithmetic, Counting
 * and Words (the registry's subjects; Counting split out of Numbers
 * on the early-education call, Matt, 2026-12-29) — each crowned by
 * a header band (master switch; off collapses it to its header plus
 * one line), one boxed section per operation, a sync bridge on the
 * seam, and every operation switch an item of the kit's one
 * toggle-group contract. Words holds decoding first, then encoding;
 * this script also owns the one canonical Solve description and its
 * state-aware badge. There is no flag: the cards are part of
 * Parental Settings for everyone; the legacy session fragments are
 * harmless no-ops that still open the panel. The panel's one
 * EXPERIMENTAL tag stays the Words header's, per the harmony rule. */
(function (root) {
  'use strict';
  /* ---------- the settings store ---------- */
  var SOUND_MIN = 3; // the span's floor: the starter words' sound count
  var SOUND_MAX = 5; // the span's ceiling
  var ENCODING_DEFAULTS = { minSounds: 3, maxSounds: 3 };
  var DECODING_DEFAULTS = { minSounds: 3, maxSounds: 4 };

  /* Category keys are the registry's declared subjects: founders
   * keep their defaults; a later declaration joins, default off.
   * Counting defaults ON (operations still off), as before. */
  function categoryDefaults() {
    var d = { arithmetic: true, counting: true, words: false };
    if (root.SolveSession && root.SolveSession.subjectMeta) {
      root.SolveSession.subjectMeta().forEach(function (m) {
        if (!(m.id in d)) d[m.id] = false;
      });
    }
    return d;
  }

  /* The four-subject split's migration (Matt, 2026-12-29):
   * records written while Counting lived inside Numbers carry
   * a `numbers` category (and sync key); a stored Numbers state
   * maps onto BOTH successors, so no setup changes silently. */
  function foldLegacySubjects(map, legacyKey, targetKeys) {
    if (!map || typeof map !== 'object') return map;
    if (!(legacyKey in map) || targetKeys[0] in map) return map;
    var out = {}, k;
    for (k in map) { if (k !== legacyKey) out[k] = map[k]; }
    targetKeys.forEach(function (t) { out[t] = map[legacyKey]; });
    return out;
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

  var SHAPES_OPERATIONS = { 'find-shape': true, 'find-name': true };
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

  /* Count Solve's spans, defaulting to 0–10: a pre-counting
   * record carries no counting fields — absence is the default. */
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

  /* The presets' working bands (age-presets.js), validated structurally —
   * a rung's existence is its bank ladder's fact. Bands steer, not gate:
   * a defective field reads as absent, never invalid. */
  function bandsOr(value) {
    if (!value || typeof value !== 'object') return null;
    var w = value.words || {}, c = value.counting || {};
    function list(v) { return Array.isArray(v) && v.every(function (x) {
      return typeof x === 'string'; }) ? v.slice() : null; }
    function str(v) { return typeof v === 'string' ? v : null; }
    return { words: { encoding: list(w.encoding), decoding: list(w.decoding) },
      counting: { encoding: str(c.encoding), decoding: str(c.decoding) },
      shapes: list(value.shapes) };
  }

  function validSettings(value) {
    if (!value || typeof value !== 'object') return null;
    var enc = validSpan(value);
    if (!enc) return null;
    var out = { minSounds: enc.minSounds, maxSounds: enc.maxSounds };
    out.decoding = spanOr(value.decoding, DECODING_DEFAULTS);
    if (!out.decoding) return null;
    out.categories = flagsOr(
      foldLegacySubjects(value.categories, 'numbers', ['arithmetic', 'counting']),
      categoryDefaults());
    out.operations = flagsOr(value.operations, { decoding: true, encoding: true });
    out.sync = flagsOr(
      foldLegacySubjects(value.sync, 'numbers', ['arithmetic']),
      { arithmetic: false, words: false, counting: false });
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
    /* Shapes' two directions (default in shapes-settings-ui.js). */
    out.shapesOperations = flagsOr(value.shapesOperations, SHAPES_OPERATIONS);
    if (!out.shapesOperations) return null;
    out.bands = bandsOr(value.bands);
    return out;
  }

  function defaults() {
    return { minSounds: ENCODING_DEFAULTS.minSounds, maxSounds: ENCODING_DEFAULTS.maxSounds,
      decoding: { minSounds: DECODING_DEFAULTS.minSounds, maxSounds: DECODING_DEFAULTS.maxSounds }, categories: categoryDefaults(),
      operations: { decoding: true, encoding: true }, sync: { arithmetic: false, words: false, counting: false }, numbersRanges: null,
      counting: { encoding: { lower: 0, upper: 10 }, decoding: { lower: 0, upper: 10 } },
      countOperations: { encoding: false, decoding: false }, shapesOperations: SHAPES_OPERATIONS, bands: null };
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

  /* The panel's shared pieces live in the UI kit (settings-ui-kit.js). */
  var uiKit = window.SettingsUIKit.create({ document: doc, read: read });
  var el = uiKit.el, switchInput = uiKit.switchInput, badgeEl = uiKit.badgeEl,
    categoryCard = uiKit.categoryCard, opRow = uiKit.opRow,
    opSection = uiKit.opSection, syncBridge = uiKit.syncBridge;

  function liveConfigRange() {
    try {
      var cfg = root.QuestProfiles.loadConfig(root.location.pathname).config;
      return { lower: cfg.range.lower, upper: cfg.range.upper };
    } catch (e) { return { lower: 0, upper: 20 }; }
  }

  /* ----- shared pieces: one switch, one slider grammar ----- */
  /* The sounds range lives in the kit; these two keep this
   * module's call sites speaking in its own span terms. */
  function buildSoundsRange(prefix, span) {
    return uiKit.buildSoundsRange(prefix, span, SOUND_MIN, SOUND_MAX);
  }
  function soundsRange(rangeEl, prefix, getSpan, setSpan) {
    return uiKit.soundsRange(rangeEl, prefix, getSpan, setSpan, SOUND_MIN, SOUND_MAX);
  }

  /* ----- the category cards ----- */

  /* ----- Arithmetic: the existing choices, re-presented ----- */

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

  /* The Subtraction slider: the kit clone builder, its explanation
   * read from Addition's template. */
  function buildSubtractionRange() {
    var note = rangeFieldset.querySelector('[data-range-explanation]');
    return uiKit.cloneRange(rangeFieldset, 'sub', { explanation: note ? note.textContent : null });
  }

  function subtractionSpan() {
    var r = read();
    return r.numbersRanges ? r.numbersRanges.subtraction : liveConfigRange();
  }

  function writeSubtraction(span) {
    var r = read();
    r.numbersRanges = { addition: liveConfigRange(), subtraction: span }; write(r);
  }

  /* Sync bridge, Subtraction → Addition, through the kit's driver. */
  function driveAddition(which, value) {
    uiKit.driveHandle(panel.querySelector('[data-range-line]'),
      panel.querySelector('[data-range-handle="' + which + '"]'), value, 100);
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
        if (read().sync.arithmetic) driveAddition(which, value);
      }
    });
    if (subRange) subRange.sync(subtractionSpan());
  }

  /* Addition outputs observer: on parent-settings.js re-renders, sync Subtraction, re-scope examples. */
  function watchAddition() {
    if (!root.MutationObserver) return;
    var observer = new root.MutationObserver(function () {
      if (read().sync.arithmetic && subRange) {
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

  /* ----- the operations groups -----
   * Each subject's operations are items of one toggle group
   * (the kit's contract): the guard, the off lines and the
   * refusal notes are the mechanism's. Arithmetic's items live
   * in the config's operations; Words' in this store; Counting's
   * group is declared in counting-settings-ui.js. */
  /* The panel's live config (resolution draft included); writes
   * go through its update path — no early save. */
  function questOperations() {
    try {
      if (root.ParentSettings && root.ParentSettings.config) {
        return root.ParentSettings.config().operations;
      }
      return root.QuestProfiles.loadConfig(root.location.pathname).config.operations;
    } catch (e) { return { addition: true, cancellation: true }; }
  }
  function writeQuestOperation(op, on) {
    if (root.ParentSettings && root.ParentSettings.updateOperation) {
      root.ParentSettings.updateOperation(op, on);
      return;
    }
    var QP = root.QuestProfiles;
    if (!QP) return;
    try {
      var loaded = QP.loadConfig(root.location.pathname);
      loaded.config.operations[op] = on;
      QP.saveConfig(root.location.pathname, loaded.profileName, loaded.config);
    } catch (e) { /* the group re-renders from the record, as saved */ }
    if (root.ParentSettings && root.ParentSettings.refresh) {
      root.ParentSettings.refresh();
    }
  }
  var sections = window.SettingsOpSections.create({
    numbersOpRow: numbersOpRow, opRow: opRow, opSection: opSection,
    switchInput: switchInput, createToggleGroup: uiKit.createToggleGroup,
    read: read, write: write, questOperations: questOperations,
    writeQuestOperation: writeQuestOperation });
  var arithmeticSection = sections.arithmeticSection;
  var wordsOpSection = sections.wordsOpSection;

  /* ----- assembly ----- */

  fieldset.classList.add('wq-on');
  var cards = el('div', 'parent-cat-cards');
  var arithmetic = categoryCard('arithmetic', '2 3', 'Arithmetic');
  var subClone = buildSubtractionRange();
  addExamples = rangeFieldset ? rangeFieldset.querySelector('.parent-range-examples') : null;
  subExamples = subClone.querySelector('[data-sub-examples]');
  arithmetic.body.appendChild(arithmeticSection('addition', 'Addition', rangeFieldset));
  arithmetic.body.appendChild(syncBridge('arithmetic'));
  arithmetic.body.appendChild(arithmeticSection('cancellation', 'Subtraction', subClone));
  cards.appendChild(arithmetic.card);

  var countingCard = categoryCard('counting', '• ••', 'Counting');
  var countUI = window.CountingSettingsUI.create({
    el: el, opRow: opRow, opSection: opSection,
    switchInput: switchInput, syncBridge: syncBridge,
    createToggleGroup: uiKit.createToggleGroup, cloneRange: uiKit.cloneRange,
    rangeFieldset: rangeFieldset, read: read, write: write });
  countUI.nodes.forEach(function (n) { countingCard.body.appendChild(n); });
  cards.appendChild(countingCard.card);
  /* The counting pair's names follow the world toggle in the same paint. */
  root.WordQuestSettings.applyWorld = function (theme) { countUI.applyWorld(theme); };

  var words = categoryCard('words', 'a c', 'Words');
  words.card.setAttribute('data-word-quest-settings', '');
  var encEl = buildSoundsRange('wq', { minSounds: read().minSounds, maxSounds: read().maxSounds });
  var decEl = buildSoundsRange('dec', read().decoding);
  decExamples = decEl.querySelector('[data-dec-examples]');
  encExamples = encEl.querySelector('[data-wq-examples]');
  words.body.appendChild(wordsOpSection('Letters → Sounds', '(decoding)', 'decoding', decEl));
  words.body.appendChild(syncBridge('words'));
  words.body.appendChild(wordsOpSection('Sounds → Letters', '(encoding)', 'encoding', encEl));
  words.body.appendChild(el('p', 'parent-wq-note',
    'Words with this many sounds take turns. The game counts the sounds.'));
  cards.appendChild(words.card);

  /* Shapes: find the shape, then find the name — the card
   * is built by shapes-settings-ui.js. */
  cards.appendChild(window.ShapesSettingsUI.createCard({
    el: el, opRow: opRow, opSection: opSection, switchInput: switchInput,
    categoryCard: categoryCard, createToggleGroup: uiKit.createToggleGroup,
    read: read, write: write }));

  var subjectMetas = root.SolveSession && root.SolveSession.subjectMeta
    ? root.SolveSession.subjectMeta() : [];
  var chipsRow = root.ParentGames ? root.ParentGames.buildChips(subjectMetas,
    function (id) {
      var r = read();
      if (r.categories[id]) {
        /* Turning a subject OFF is refused at the chip when either
         * guard holds: the last subject on, or the only on game. */
        var note = fieldset.querySelector('[data-chip-note]');
        if (root.ParentGames.isLast(r.categories, id)) {
          root.ParentGames.refuseAt(note, 'One subject stays on.');
          return;
        }
        if (root.ParentGames.emptiesPlay(r.categories, id)) {
          root.ParentGames.refuseAt(note, 'One game stays on.');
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
    /* Every declared subject with a card here, from the registry. */
    subjectMetas.forEach(function (m) {
      var cat = m.id;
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
    bothOff.hidden = subjectMetas.some(function (m) { return r.categories[m.id]; });
    if (!bothOff.hidden && root.SolveSession) bothOff.textContent =
      root.SolveSession.pickerSummary(r.categories, root.ParentGames ? root.ParentGames.gameToggles() : null);
    if (root.ParentGames) root.ParentGames.render(r.categories);
    /* Refresh the parent-settings draft too (its range floor
     * reads Solve's effective on-ness). */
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
    /* Both guards refuse a turn-off at the card master as at the chip. */
    var refuse = !input.checked && root.ParentGames &&
      (root.ParentGames.isLast(r.categories, cat) ||
        root.ParentGames.emptiesPlay(r.categories, cat));
    if (refuse) {
      input.checked = true;
      root.ParentGames.refuseAt(
        fieldset.querySelector('[data-cat-note="' + cat + '"]'),
        root.ParentGames.isLast(r.categories, cat)
          ? 'One subject stays on.' : 'One game stays on.');
      return;
    }
    r.categories[cat] = input.checked;
    write(r); applyCategories();
  });
  /* The Words operation switches bind in wordsOpSection. */
  bindAll('[data-sync-for]', function (input) {
    var cat = input.dataset.syncFor;
    var r = read();
    r.sync[cat] = input.checked;
    write(r);
    if (input.checked && cat === 'arithmetic' && subRange) {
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

  /* The panel-wide refresh an outside writer (the age presets) calls. */
  root.WordQuestSettings.refreshPanel = function () {
    var r = read(); applyCategories();
    if (subRange) subRange.sync(subtractionSpan());
    [['encoding', r.minSounds, r.maxSounds], ['decoding', r.decoding.minSounds, r.decoding.maxSounds]].forEach(function (t) { if (wordsSyncRanges[t[0]]) wordsSyncRanges[t[0]].sync({ lower: t[1], upper: t[2] }); });
    Array.prototype.slice.call(panel.querySelectorAll('[data-sync-for]')).forEach(function (input) { input.checked = !!r.sync[input.dataset.syncFor]; });
    sections.renderGroups(); countUI.renderOps(); countUI.syncRanges(); countUI.renderExamples();
    if (root.ShapesSettingsUI && root.ShapesSettingsUI.refresh) root.ShapesSettingsUI.refresh();
    renderExamples(); renderWordExamples();
  };

  /* The state link drops straight into the state it shows. */
  if (viaOverride || countUI.sessionOverride) panel.open = true;
})(typeof window === 'undefined' ? globalThis : window);
