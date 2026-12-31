/* The age section of Parental Settings (gate only): one row
 * of age chips at the top of the panel. Tapping a chip writes
 * that age's preset (age-presets.js's table) into the two
 * existing stores in one save, then re-renders the whole
 * panel through the settings modules' own refresh paths, so
 * the parent watches every setting below move. The lit state
 * is DERIVED on every render from the live record — this
 * module stores nothing, so a manual change below un-lights
 * the chips and the state line reads Custom with no writer
 * having to remember to say so.
 *
 * State links (/test/ only, the settings links' established
 * form — compare #wordQuest=session): #agePreset=4 applies
 * age 4, #agePreset=4-6 a span, and #agePreset=custom seeds
 * a deliberate near-miss (age 4 with one range narrowed) so
 * the Custom state itself can be dropped into and seen.
 * Each opens the panel on the state it names. Production
 * ignores the fragment entirely. */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;
  var panel = doc.querySelector('.parent-settings');
  var chipsHost = panel && panel.querySelector('[data-age-chips]');
  var stateLine = panel && panel.querySelector('[data-age-state]');
  var AP = root.AgePresets;
  var QP = root.QuestProfiles;
  if (!panel || !chipsHost || !AP || !QP) return;

  function currentSnapshot() {
    var store = root.WordQuestSettings;
    if (!store || !store.read) return null;
    try {
      var config = QP.loadConfig(root.location.pathname).config;
      return AP.materialize(config, store.read());
    } catch (e) { return null; }
  }
  function currentMatch() { return AP.derive(currentSnapshot()); }

  /* The chips: one button per age, the subject chips' own
   * face (parent-subject-chip), the number over its state —
   * On for a single lit age, part of a lit span reads On too;
   * the state line beside them names the derivation whole. */
  var chips = {};
  AP.AGES.forEach(function (age) {
    var chip = doc.createElement('button');
    chip.type = 'button';
    chip.className = 'parent-subject-chip parent-age-chip';
    chip.setAttribute('data-age-chip', String(age));
    chip.setAttribute('aria-pressed', 'false');
    chip.setAttribute('aria-label', 'Age ' + age);
    var name = doc.createElement('span');
    name.className = 'parent-chip-name';
    name.textContent = String(age);
    var state = doc.createElement('span');
    state.className = 'parent-chip-state';
    state.setAttribute('data-age-chip-state', String(age));
    state.textContent = 'Off';
    chip.appendChild(name);
    chip.appendChild(state);
    chip.addEventListener('click', function () { onTap(age); });
    chips[age] = { chip: chip, state: state };
    chipsHost.appendChild(chip);
  });

  function renderAge() {
    var match = currentMatch();
    AP.AGES.forEach(function (age) {
      var on = !!match && age >= match.min && age <= match.max;
      chips[age].chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      chips[age].state.textContent = on ? 'On' : 'Off';
    });
    if (stateLine) stateLine.textContent = AP.labelFor(match);
    return match;
  }

  /* One write for both stores: the main configuration's
   * covered fields and its wordQuest section are replaced
   * from the one snapshot and saved once, so neither store
   * can land without the other. Fields the preset does not
   * cover (theme, sound, the Explore toggle, needsResolution)
   * ride the loaded record untouched. */
  function writeSnapshot(snapshot) {
    var loaded = QP.loadConfig(root.location.pathname);
    var config = loaded.config;
    config.operations = JSON.parse(JSON.stringify(snapshot.operations));
    config.independentAnswers = snapshot.independentAnswers;
    config.range = { lower: snapshot.range.lower, upper: snapshot.range.upper };
    if (!config.modes) config.modes = { guided: true, free: true };
    config.modes.guided = true;
    config.wordQuest = JSON.parse(JSON.stringify(snapshot.wordQuest));
    QP.saveConfig(root.location.pathname, loaded.profileName, config);
  }

  function refreshPanel() {
    var store = root.WordQuestSettings;
    if (store && store.refreshPanel) store.refreshPanel();
    if (root.ParentSettings && root.ParentSettings.refresh) {
      root.ParentSettings.refresh();
    }
    renderAge();
  }

  function apply(min, max) {
    var snapshot = AP.snapshotFor(min, max);
    if (!snapshot) return;
    writeSnapshot(snapshot);
    refreshPanel();
  }

  function onTap(age) {
    var target = AP.tapTarget(currentMatch(), age);
    if (!target) return;
    apply(target.min, target.max);
  }

  /* A manual change below re-derives the lit state: toggles
   * and switches are change events; sliders report through
   * their output elements' text (the panel's own watching
   * pattern — word-quest-settings.js's watchAddition). The
   * render touches only chips and the state line, never an
   * output, so the observer cannot feed itself. */
  panel.addEventListener('change', function () { renderAge(); });
  if (root.MutationObserver) {
    var observer = new root.MutationObserver(function () { renderAge(); });
    Array.prototype.slice.call(panel.querySelectorAll('output'))
      .forEach(function (out) {
        observer.observe(out, { childList: true });
      });
  }

  /* The state-link seed (/test/ only): apply the named
   * preset, or the Custom near-miss, and open the panel —
   * the link drops straight into the state it shows. */
  function seedFromHash() {
    if (!/^\/test\//.test(root.location.pathname || '')) return;
    var hash = root.location.hash || '';
    if (hash.charAt(0) !== '#') return;
    var raw = null;
    try {
      raw = new URLSearchParams(hash.slice(1)).get('agePreset');
    } catch (e) { return; }
    if (!raw) return;
    if (raw === 'custom') {
      apply(4, 4);
      var store = root.WordQuestSettings;
      var record = store.read();
      record.counting.encoding = { lower: 0, upper: 9 };
      store.write(record);
      refreshPanel();
    } else {
      var parts = raw.split('-').map(function (p) { return Number(p); });
      if (parts.length > 2 || parts.some(function (n) {
        return AP.AGES.indexOf(n) === -1;
      })) return;
      apply(parts[0], parts.length === 2 ? parts[1] : parts[0]);
    }
    panel.open = true;
  }

  renderAge();
  seedFromHash();

  root.ParentAge = { render: renderAge, apply: apply };
})(typeof window === 'undefined' ? globalThis : window);
