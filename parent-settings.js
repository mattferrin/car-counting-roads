/* Grown-ups config wiring (index.html gate only): a collapsed
 * disclosure below the level cards / kid splash lets a parent narrow
 * which operations the unified Quest mixes and which Free Play cards
 * show, per environment + profile (profiles.js). It lives on the
 * first page, where Easy/Medium/Big are chosen, so it is not
 * available on the game list or anywhere the kids are playing.
 * Defaults are all-on — no stored config, no extra effort. Writing
 * the config touches localStorage only, never the sessionStorage
 * victory session: an outstanding problem is always honoured, the
 * new mix applies from the next ordinary problem the scheduler
 * plans. The game list (games.js) only reads the stored config and
 * renders its cards from it.
 * Loads after profiles.js; defer keeps it after the DOM parses. */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;
  var QP = root.QuestProfiles;
  var settings = doc.querySelector('.parent-settings');
  if (!QP || !settings) return;
  /* The profile comes from the serving path alone (null override):
   * /ayan/ configures Ayan, /aliya/ Aliya, everywhere else the
   * general setup — the same resolution the quest pages use, minus
   * the retired /test/ stored override. */
  var profileName = QP.resolveProfile(root.location.pathname, null);
  var profile = QP.getProfile(profileName);
  var configKey = QP.configStorageKeyFor(root.location.pathname, profileName);
  var stored = null;
  try { stored = root.localStorage.getItem(configKey); } catch (e) {}
  var config = QP.resolveConfig(profileName, stored);
  var note = settings.querySelector('.parent-settings-note');
  var boxes = Array.prototype.slice.call(
    settings.querySelectorAll('input[data-config-group]'));
  /* On a kid splash route there is no level tap to move forward
   * with: opening Grown-ups pauses the splash (gate inline script),
   * and tapping outside the box is how the parent hands the device
   * over. Say so, but only there — the general gate has level cards
   * for that. */
  var doneHint = settings.querySelector('.parent-settings-done');
  if (doneHint && (profileName === 'ayan' || profileName === 'aliya')) {
    doneHint.hidden = false;
  }

  function renderBoxes() {
    boxes.forEach(function (box) {
      var group = box.dataset.configGroup;
      var op = box.dataset.configOperation;
      box.checked = !!config[group][op];
      var ceiling = group === 'play' ? profile.playOperations : profile.questOperations;
      box.disabled = !ceiling || ceiling.indexOf(op) === -1;
    });
  }
  boxes.forEach(function (box) {
    box.addEventListener('change', function () {
      var group = box.dataset.configGroup;
      var op = box.dataset.configOperation;
      var next = JSON.parse(JSON.stringify(config));
      next[group][op] = box.checked;
      if (!next[group].addition && !next[group].cancellation) {
        /* Never leave a group empty: revert and say why. */
        box.checked = true;
        if (note) note.textContent = group === 'quest'
          ? 'Keep at least one kind of Quest mystery on.'
          : 'Keep at least one Free Play game on.';
        return;
      }
      config = QP.normalizeConfig(next, profileName);
      try { root.localStorage.setItem(configKey, JSON.stringify(config)); } catch (e) {}
      if (note) note.textContent = '';
      renderBoxes();
    });
  });
  renderBoxes();
})(typeof window === 'undefined' ? globalThis : window);
