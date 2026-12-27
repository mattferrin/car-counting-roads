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


  function operationNames(row) {
    var names = [];
    if (row.addition) names.push('Addition');
    if (row.cancellation) names.push('Subtraction');
    return names.join(' and ') || 'nothing';
  }
  function setNote(text) { if (note) note.textContent = text || ''; }

  function render() {
    /* The world choice previews immediately on the gate (background,
   * header art, splash, Start button) and is the default world the
   * game list emphasises; the in-game toggle can still switch. */
  function applyTheme(theme) {
    var mermaids = theme === 'mermaids';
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
        update(function (next) { next.theme = theme; });
      }
    });
  }

  operationBoxes.forEach(function (box) {
      box.checked = !!config.operations[box.dataset.operation];
    });
    modeBoxes.forEach(function (box) {
      box.checked = !!config.modes[box.dataset.mode];
    });
    if (worldControl) worldControl.sync(config.theme);
    applyTheme(config.theme);
    if (independentWrap) independentWrap.hidden = !config.modes.guided;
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
    ['lower', 'upper'].forEach(function (which) {
      var value = config.range[which];
      if (outputs[which]) outputs[which].textContent = String(value);
      var handle = handles[which];
      if (handle) {
        handle.style.left = value + '%';
        handle.setAttribute('aria-valuenow', String(value));
        handle.setAttribute('aria-valuetext', String(value));
        handle.setAttribute('aria-valuemin', which === 'upper'
          ? String(Math.max(config.range.lower, config.modes.guided ? 1 : 0)) : '0');
        handle.setAttribute('aria-valuemax', which === 'lower'
          ? String(config.range.upper) : '100');
      }
    });
    if (rangeFill) {
      rangeFill.style.left = config.range.lower + '%';
      rangeFill.style.width = (config.range.upper - config.range.lower) + '%';
    }
    if (examples) {
      if (!config.modes.guided) {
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
    if (start) start.disabled = resolving;
  }

  function save() {
    if (resolving) {
      render();
      return;
    }
    config = QP.saveConfig(root.location.pathname, profileName, config);
    render();
  }
  function update(mutator) {
    var next = JSON.parse(JSON.stringify(config));
    mutator(next);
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
        update(function (next) { next.theme = theme; });
      }
    });
  }

  operationBoxes.forEach(function (box) {
    box.addEventListener('change', function () {
      var op = box.dataset.operation;
      if (!box.checked && QP.enabledOperations(config).length === 1) {
        box.checked = true;
        setNote('Keep at least one thing to practice on.');
        return;
      }
      setNote('');
      update(function (next) { next.operations[op] = box.checked; });
    });
  });
  modeBoxes.forEach(function (box) {
    box.addEventListener('change', function () {
      var mode = box.dataset.mode;
      if (!box.checked && QP.enabledModes(config).length === 1) {
        box.checked = true;
        setNote('Keep at least one way to learn on.');
        return;
      }
      setNote('');
      update(function (next) {
        next.modes[mode] = box.checked;
        if (next.modes.guided && next.range.upper < 1) next.range.upper = 1;
      });
    });
  });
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

  function setRange(which, value) {
    value = Math.max(0, Math.min(100, Math.round(value)));
    update(function (next) {
      if (which === 'lower') {
        next.range.lower = Math.min(value, next.range.upper);
      } else {
        var minimum = Math.max(next.range.lower, next.modes.guided ? 1 : 0);
        next.range.upper = Math.max(value, minimum);
      }
    });
  }
  function valueAt(clientX) {
    var rect = rangeLine.getBoundingClientRect();
    if (!rect.width) return config.range.lower;
    return Math.max(0, Math.min(100, Math.round((clientX - rect.left) / rect.width * 100)));
  }
  Object.keys(handles).forEach(function (which) {
    var handle = handles[which];
    var drag = null;
    handle.addEventListener('pointerdown', function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      drag = event.pointerId;
      try { handle.setPointerCapture(event.pointerId); } catch (e) {}
      event.preventDefault();
    });
    handle.addEventListener('pointermove', function (event) {
      if (drag === null || event.pointerId !== drag) return;
      setRange(which, valueAt(event.clientX));
    });
    function endDrag(event) {
      if (drag === null || event.pointerId !== drag) return;
      drag = null;
    }
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    handle.addEventListener('keydown', function (event) {
      var current = config.range[which];
      var next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = current + 1;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = current - 1;
      else if (event.key === 'PageUp') next = current + 10;
      else if (event.key === 'PageDown') next = current - 10;
      else if (event.key === 'Home') next = which === 'upper' && config.modes.guided ? 1 : 0;
      else if (event.key === 'End') next = 100;
      if (next === null) return;
      event.preventDefault();
      setRange(which, next);
    });
  });
  if (rangeLine) {
    rangeLine.addEventListener('pointerdown', function (event) {
      if (event.target && event.target.dataset && event.target.dataset.rangeHandle) return;
      var value = valueAt(event.clientX);
      var which = Math.abs(value - config.range.lower) <= Math.abs(value - config.range.upper)
        ? 'lower' : 'upper';
      setRange(which, value);
      if (handles[which]) handles[which].focus();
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
})(typeof window === 'undefined' ? globalThis : window);
