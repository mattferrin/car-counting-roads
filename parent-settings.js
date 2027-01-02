/* Parent configuration wiring (index.html landing page only).
 *
 * One normalized, versioned configuration (profiles.js) is shared
 * by Quest and Free Play and isolated by environment + profile.
 * Changes save automatically, except a legacy per-mode setup that
 * cannot be represented without broadening access or eliminating
 * an operation: that draft is not saved as effective until the
 * parent explicitly confirms the shared choices.
 *
 * Writing the configuration touches localStorage only, never the
 * sessionStorage victory session. Already-committed Quest work is
 * therefore honoured; new settings apply to subsequent ordinary
 * opportunities. The game list and game pages only read it.
 */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;
  var QP = root.QuestProfiles;
  var QR = root.QuestRange;
  var settings = doc.querySelector('.parent-settings');
  if (!QP || !settings) return;

  /* First visit means this environment has never had a setup:
   * loadConfig reports the load's provenance — no stored
   * configuration, no legacy level choice, and no configuration
   * adopted from a retired kid environment. A stored
   * configuration from before this behaviour existed therefore
   * never counts as a first visit. */
  var loaded = QP.loadConfig(root.location.pathname);
  var profileName = loaded.profileName;
  var profile = loaded.profile;
  var config = loaded.config;
  var resolving = !!config.needsResolution;
  var firstVisit = !loaded.hadStoredConfig && !loaded.hadLegacyLevel &&
    !loaded.adoptedLegacyConfig && !resolving;

  var note = settings.querySelector('.parent-settings-note');
  var firstVisitNote = settings.querySelector('.parent-first-visit-note');
  var firstVisitConfirmation = doc.querySelector('.parent-first-visit-confirmation');
  var resolution = settings.querySelector('.parent-resolution');
  var resolutionCopy = settings.querySelector('.parent-resolution-copy');
  var resolutionConfirm = settings.querySelector('.parent-resolution-confirm');
  var worldToggle = settings.querySelector('.world-toggle');
  var worldControl = null;
  var independentWrap = settings.querySelector('.parent-independent');
  var independentBox = settings.querySelector('[data-independent-answers]');
  var soundBox = settings.querySelector('[data-sound-allowed]');
  var independentNote = settings.querySelector('.parent-independent-note');
  var examples = settings.querySelector('.parent-range-examples');
  var rangeLine = settings.querySelector('[data-range-line]');
  var rangeFill = settings.querySelector('.range-fill');
  var operationBoxes = Array.prototype.slice.call(settings.querySelectorAll('[data-operation]'));
  var modeBoxes = Array.prototype.slice.call(settings.querySelectorAll('[data-mode]'));
  var handles = {};
  Array.prototype.slice.call(settings.querySelectorAll('[data-range-handle]')).forEach(function (handle) {
    handles[handle.dataset.rangeHandle] = handle;
  });
  var outputs = {};
  Array.prototype.slice.call(settings.querySelectorAll('[data-range-output]')).forEach(function (output) {
    outputs[output.dataset.rangeOutput] = output;
  });

  /* Already running as the installed app? The install footer at
   * the foot of the panel has nothing left to offer. (CSS hides it
   * under display-mode standalone/fullscreen; this covers Apple's
   * navigator flag.) */
  var installFooter = settings.querySelector('.parent-install-footer');
  if (installFooter) {
    try {
      if (root.navigator && root.navigator.standalone === true) installFooter.hidden = true;
    } catch (e) { /* footer simply stays visible */ }
  }


  /* The settings copy that names the world's objects (the
   * counting pair) follows the world in the same render —
   * no reload, no stale noun left behind the toggle. The
   * Words settings module owns that copy; it loads after
   * this panel, so the call is guarded and that module's own
   * build reads the stored world directly. */
  function applyWorldCopy(theme) {
    if (root.WordQuestSettings && root.WordQuestSettings.applyWorld) {
      root.WordQuestSettings.applyWorld(theme);
    }
  }
  function operationNames(row) {
    var names = [];
    if (row.addition) names.push('Addition');
    if (row.cancellation) names.push('Subtraction');
    return names.join(' and ') || 'nothing';
  }
  function setNote(text) { if (note) note.textContent = text || ''; }

  /* Solve is on when the parents' own Solve toggle is on
   * (the config's modes.guided, parent-games.js's write) and
   * a subject it serves is enabled — the live check reads the
   * category record when the settings store is present, so
   * this panel never works from a stale subject state. */
  function solveOn() {
    var store = root.WordQuestSettings;
    if (store && store.read) {
      var cats = store.read().categories;
      return config.modes.guided !== false &&
        !!(cats.arithmetic || cats.counting || cats.words);
    }
    return !!config.modes.guided;
  }

  /* The world toggle is the theme field's ONLY writer
   * (theme-consistency redesign): it goes through
   * QuestProfiles.saveTheme, never through the panel's
   * whole-record update — saveConfig preserves the stored
   * theme by construction, so a draft mutation of the
   * field would silently do nothing. */
  function createWorldControl() {
    if (worldToggle && root.SegmentedToggle) {
      worldControl = root.SegmentedToggle.create(worldToggle, {
        values: QP.THEMES,
        value: config.theme,
        onChange: function (theme) {
          setNote('');
          config = QP.saveTheme(root.location.pathname, profileName, theme);
          render();
        }
      });
    }
  }

  function render() {
    /* The world choice previews immediately on the gate (background,
   * header art, splash, Start button) and is the default world the
   * game list emphasises; the in-game toggle can still switch. */
  function applyTheme(theme) {
    var mermaids = theme === 'mermaids';
    /* No world chosen yet (fresh setup): paint NEITHER world —
     * the gate asks instead of dressing the page in cars. */
    if (theme !== 'cars' && theme !== 'mermaids') {
      delete doc.body.dataset.theme;
      var artCars0 = doc.getElementById('gate-art-cars');
      var artMermaids0 = doc.getElementById('gate-art-mermaids');
      if (artCars0) artCars0.toggleAttribute('hidden', true);
      if (artMermaids0) artMermaids0.toggleAttribute('hidden', true);
      var splashCars0 = doc.getElementById('splash-art-cars');
      var splashMermaids0 = doc.getElementById('splash-art-mermaids');
      if (splashCars0) splashCars0.hidden = true;
      if (splashMermaids0) splashMermaids0.hidden = true;
      return;
    }
    doc.body.dataset.theme = mermaids ? 'mermaids' : 'cars';
    var artCars = doc.getElementById('gate-art-cars');
    var artMermaids = doc.getElementById('gate-art-mermaids');
    /* toggleAttribute, not .hidden: the cars art is an SVG, whose
     * hidden property does not reflect to the attribute. */
    if (artCars) artCars.toggleAttribute('hidden', mermaids);
    if (artMermaids) artMermaids.toggleAttribute('hidden', !mermaids);
    var splashCars = doc.getElementById('splash-art-cars');
    var splashMermaids = doc.getElementById('splash-art-mermaids');
    if (splashCars) splashCars.hidden = mermaids;
    if (splashMermaids) splashMermaids.hidden = !mermaids;
  }
  createWorldControl();

    operationBoxes.forEach(function (box) {
      box.checked = !!config.operations[box.dataset.operation];
    });
    if (worldControl) worldControl.sync(config.theme);
    applyTheme(config.theme);
    applyWorldCopy(config.theme);
    if (independentWrap) independentWrap.hidden = !solveOn();
    if (independentBox) {
      independentBox.checked = !!config.independentAnswers;
      independentBox.disabled = !profile.mentalAnswer;
    }
    if (soundBox) soundBox.checked = config.soundAllowed !== false;
    if (independentNote) {
      independentNote.hidden = !!profile.mentalAnswer;
      independentNote.textContent = profile.mentalAnswer ? '' :
        'Aliya’s guided-only setup does not offer independent answers.';
    }
    if (dualRange) dualRange.sync(config.range);
    if (examples) {
      if (!solveOn()) {
        examples.textContent = 'Explore numbers: 0 to ' + config.range.upper + ' on each side.';
      } else {
        var ops = QP.enabledOperations(config);
        var problems = QR ? QR.illustrativeProblems(config.range, ops) : [];
        var rendered = problems.map(function (p) {
          return p.a + (p.operation === 'addition' ? ' + ' : ' \u2212 ') + p.b;
        }).join(' \u00b7 ');
        examples.textContent = rendered ? 'Examples: ' + rendered : '';
      }
    }
    if (resolution) resolution.hidden = !resolving;
    if (resolving && resolutionCopy) {
      resolutionCopy.textContent =
        'Before: Solve offered ' + operationNames(config.needsResolution.quest) +
        '; Explore offered ' + operationNames(config.needsResolution.play) + '.';
    }
    settings.dataset.resolutionPending = resolving ? 'true' : 'false';
    var start = doc.getElementById('gate-start');
    /* Play stays disabled while no world is chosen: the gate
     * asks first, and a world is never served by default. */
    if (start) start.disabled = resolving || !config.theme;
  }

  function save() {
    if (resolving) {
      render();
      return;
    }
    /* The config's wordQuest section belongs to the Word Solve
     * settings store (word-quest-settings.js), which writes it
     * through its own load/save during this same visit; this
     * page's copy is boot-time state and may predate a Words
     * change made moments ago. Take the section from storage,
     * never from the draft, so neither writer of the record can
     * clobber the other's fields. */
    var stored = QP.loadConfig(root.location.pathname).config;
    if (stored.wordQuest) config.wordQuest = stored.wordQuest;
    else delete config.wordQuest;
    /* The modes are the parents' game toggles, written by
     * parent-games.js; take them from storage too, so this
     * panel's boot-time draft can never resurrect a stale
     * toggle. */
    if (stored.modes) config.modes = stored.modes;
    config = QP.saveConfig(root.location.pathname, profileName, config);
    render();
  }
  function update(mutator) {
    var next = JSON.parse(JSON.stringify(config));
    mutator(next);
    /* The modes are the parents' game toggles (parent-games.js
     * writes them); the draft's copy can predate a game flip
     * made moments ago, and normalizeConfig's range floor reads
     * modes.guided — take the modes from storage, as save does. */
    var storedNow = QP.loadConfig(root.location.pathname).config;
    if (storedNow.modes) next.modes = storedNow.modes;
    config = QP.normalizeConfig(next, profileName);
    /* normalizeConfig preserves needsResolution from the draft, so a
     * parent can adjust every field before explicit confirmation. */
    if (resolving && !config.needsResolution) {
      config.needsResolution = JSON.parse(JSON.stringify(next.needsResolution));
    }
    save();
  }

  /* The world choice previews immediately on the gate (background,
   * header art, splash, Start button) and is the default world the
   * game list emphasises; the in-game toggle can still switch. */
  function applyTheme(theme) {
    var mermaids = theme === 'mermaids';
    /* No world chosen yet (fresh setup): paint NEITHER world —
     * the gate asks instead of dressing the page in cars. */
    if (theme !== 'cars' && theme !== 'mermaids') {
      delete doc.body.dataset.theme;
      var artCars0 = doc.getElementById('gate-art-cars');
      var artMermaids0 = doc.getElementById('gate-art-mermaids');
      if (artCars0) artCars0.toggleAttribute('hidden', true);
      if (artMermaids0) artMermaids0.toggleAttribute('hidden', true);
      var splashCars0 = doc.getElementById('splash-art-cars');
      var splashMermaids0 = doc.getElementById('splash-art-mermaids');
      if (splashCars0) splashCars0.hidden = true;
      if (splashMermaids0) splashMermaids0.hidden = true;
      return;
    }
    doc.body.dataset.theme = mermaids ? 'mermaids' : 'cars';
    var artCars = doc.getElementById('gate-art-cars');
    var artMermaids = doc.getElementById('gate-art-mermaids');
    /* toggleAttribute, not .hidden: the cars art is an SVG, whose
     * hidden property does not reflect to the attribute. */
    if (artCars) artCars.toggleAttribute('hidden', mermaids);
    if (artMermaids) artMermaids.toggleAttribute('hidden', !mermaids);
    var splashCars = doc.getElementById('splash-art-cars');
    var splashMermaids = doc.getElementById('splash-art-mermaids');
    if (splashCars) splashCars.hidden = mermaids;
    if (splashMermaids) splashMermaids.hidden = !mermaids;
  }
  if (worldToggle && root.SegmentedToggle) {
    worldControl = root.SegmentedToggle.create(worldToggle, {
      values: QP.THEMES,
      value: config.theme,
      onChange: function (theme) {
        setNote('');
        /* The world toggle is the theme field's ONLY writer
         * (theme-consistency redesign): it goes through
         * QuestProfiles.saveTheme, never through the panel's
         * whole-record update — saveConfig preserves the stored
         * theme by construction, so a draft mutation of the
         * field would silently do nothing. */
        config = QP.saveTheme(root.location.pathname, profileName, theme);
        render();
      }
    });
  }

  /* The operation switches themselves are NOT wired here:
   * they are items of the Arithmetic toggle group
   * (settings-ui-kit.js's one group contract, declared in
   * word-quest-settings.js, which owns the Numbers card they
   * are re-presented into) — the group's at-least-one rule,
   * off-state line and at-the-toggle refusal note come from
   * that mechanism, not from a handler of this panel's own.
   * This panel only renders their stored state (above). */
  if (independentBox) {
    independentBox.addEventListener('change', function () {
      setNote('');
      update(function (next) { next.independentAnswers = independentBox.checked; });
    });
  }
  if (soundBox) {
    soundBox.addEventListener('change', function () {
      setNote('');
      update(function (next) { next.soundAllowed = soundBox.checked; });
    });
  }
  if (resolutionConfirm) {
    resolutionConfirm.addEventListener('click', function () {
      resolving = false;
      delete config.needsResolution;
      setNote('Saved. These choices now apply to Solve and Explore.');
      save();
    });
  }

  /* The numbers range runs on the shared DualRange mechanism
   * (dual-range.js) — the same component the Word Quest sounds
   * range uses, so the two sliders share one arithmetic: integer
   * values only (a drag latches point to point), the span never
   * inverts, and the guided-mode floor of 1 for the upper end is
   * this slider's upperFloor. */
  var dualRange = null;
  if (rangeLine && root.DualRange) {
    dualRange = root.DualRange.create({
      line: rangeLine, fill: rangeFill, handles: handles, outputs: outputs
    }, {
      min: 0, max: 100, pageStep: 10,
      upperFloor: function () { return solveOn() ? 1 : 0; },
      get: function () { return config.range; },
      onChange: function (which, value) {
        update(function (next) { next.range[which] = value; });
      }
    });
  }

  /* First visit only: direct the parent here once. The panel opens
   * on its own and says why; when the parent closes it, the
   * configuration as shown is saved — the stored configuration
   * under the existing key is the first-visit marker, so no new
   * storage key exists — and a confirmation outside the panel
   * (the panel's own note is hidden once it closes) says where
   * the settings live from now on. A parent who changed nothing
   * still counts as directed here once. Later visits never
   * auto-open and never show either first-visit line. */
  if (firstVisit) {
    settings.open = true;
    settings.dataset.firstVisit = 'true';
    if (firstVisitNote) firstVisitNote.hidden = false;
    var firstVisitClosed = false;
    settings.addEventListener('toggle', function () {
      if (settings.open || firstVisitClosed) return;
      firstVisitClosed = true;
      save();
      if (firstVisitNote) firstVisitNote.hidden = true;
      if (firstVisitConfirmation) {
        firstVisitConfirmation.textContent =
          "Saved. This won't open on its own again. Next time, find this under Parental settings in the top menu.";
        firstVisitConfirmation.hidden = false;
      }
    });
  }

  if (resolving) {
    settings.open = true;
  }
  render();
  /* The subjects and the game toggles live in the sibling
   * settings modules; when they flip, the modes under this
   * panel's draft can change (the range floor reads them).
   * Those modules call refresh() after their writes so this
   * panel re-reads the stored record and re-renders — one
   * stored record, both panels current. */
  root.ParentSettings = {
    refresh: function () {
      config = QP.loadConfig(root.location.pathname).config;
      render();
    },
    /* The live config — the resolution draft while one is
     * pending, the stored record otherwise. The Arithmetic
     * toggle group reads and writes operations through here,
     * so a draft edit is never saved as effective before its
     * confirmation, exactly like every other field's. */
    config: function () { return config; },
    updateOperation: function (operation, on) {
      update(function (next) { next.operations[operation] = on; });
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
