/* Game-selection wiring (games.html): the 20/50/100 capacity pickers on
 * the chooser cards rewrite the card's Play links to the chosen
 * capacity. Addition Play links point at addition-play.html;
 * Subtraction Play links at cancellation-garage.html. Moved verbatim
 * out of game.js when the chooser left index.html for games.html —
 * the board page has no chooser, and game.js no longer wires one.
 * Loads after play-capacity.js; defer keeps it after the DOM parses.
 *
 * Grown-ups config: a collapsed disclosure at the bottom lets a
 * parent narrow which operations the unified Quest mixes and which
 * Free Play cards show, per environment + profile (profiles.js).
 * Defaults are all-on — no stored config, no extra effort, one
 * mixed Quest card. Writing the config touches localStorage only,
 * never the sessionStorage victory session: an outstanding problem
 * is always honoured, the new mix applies from the next ordinary
 * problem the scheduler plans. */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;
  doc.querySelectorAll('.home-capacity').forEach(function (element) {
    root.PlayCapacity.create(element, {
      value: 20,
      onChange: function (value) {
        var card = element.closest('.choose-game');
        card.querySelectorAll('[data-counting="true"],[data-garage="true"]').forEach(function (a) {
          a.href = (a.dataset.garage === 'true' ? 'cancellation-garage.html' : 'addition-play.html')
            + '?theme=' + (a.classList.contains('mermaids') ? 'mermaids' : 'cars') + '&max=' + value;
        });
      }
    });
  });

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

  var QUEST_COPY = {
    mixed: { title: 'Quest',
      copy: 'Adding and taking away together, tens then ones. Follow the steps and build a pattern.' },
    addition: { title: 'Addition Quest',
      copy: 'Bring the groups together, tens then ones. Follow the steps to find the total.' },
    cancellation: { title: 'Subtraction Quest',
      copy: 'Count down together, tens then ones. What stays is the answer.' }
  };
  function card(name) { return doc.querySelector('[data-card="' + name + '"]'); }
  function renderCards() {
    var questOps = QP.enabledQuestOperations(config);
    var playOps = QP.enabledPlayOperations(config);
    var additionQuest = card('addition-quest');
    var cancellationQuest = card('cancellation-quest');
    if (questOps.length > 1) {
      /* One mixed Quest: the addition card becomes THE Quest card
       * (its links already enter addition-quest.html, and the
       * scheduler crosses over from there); the subtraction quest
       * card hides so there is exactly one quest to pick. */
      additionQuest.hidden = false;
      additionQuest.querySelector('h2').textContent = QUEST_COPY.mixed.title;
      additionQuest.querySelector('p').textContent = QUEST_COPY.mixed.copy;
      cancellationQuest.hidden = true;
    } else {
      var only = questOps[0];
      additionQuest.hidden = only !== 'addition';
      cancellationQuest.hidden = only !== 'cancellation';
      additionQuest.querySelector('h2').textContent = QUEST_COPY.addition.title;
      additionQuest.querySelector('p').textContent = QUEST_COPY.addition.copy;
      cancellationQuest.querySelector('h2').textContent = QUEST_COPY.cancellation.title;
      cancellationQuest.querySelector('p').textContent = QUEST_COPY.cancellation.copy;
    }
    card('addition-play').hidden = playOps.indexOf('addition') === -1;
    card('cancellation-play').hidden = playOps.indexOf('cancellation') === -1;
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
      renderCards();
    });
  });
  renderBoxes();
  renderCards();
})(typeof window === 'undefined' ? globalThis : window);
