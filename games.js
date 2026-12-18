/* Game-selection wiring (games.html).
 *
 * The parent configuration lives on the landing page; this page only
 * reads the one normalized configuration for this environment +
 * profile and shows the enabled learning modes. Guided challenges
 * show one mixed Quest when both operations are enabled, or the
 * single enabled operation's Quest. Free exploration retains the
 * existing Addition Play / Subtraction Play entry choices. There
 * are no difficulty or capacity controls here.
 */
(function (root) {
  'use strict';
  if (!root.document) return;
  var doc = root.document;
  var QP = root.QuestProfiles;
  if (!QP) return;
  var loaded = QP.loadConfig(root.location.pathname);
  var config = loaded.config;
  if (config.needsResolution) {
    try { root.__gamesForward = 'index.html'; } catch (e) {}
    try { root.location.replace('index.html'); } catch (e) {}
    return;
  }

  var QUEST_COPY = {
    mixed: { title: 'Quest',
      copy: 'Adding and taking away together, tens then ones. Follow the steps through each mystery.' },
    addition: { title: 'Addition Quest',
      copy: 'Bring the groups together, tens then ones. Follow the steps to find the total.' },
    cancellation: { title: 'Subtraction Quest',
      copy: 'Count down together, tens then ones. What stays is the answer.' }
  };
  function card(name) { return doc.querySelector('[data-card="' + name + '"]'); }
  function renderCards() {
    var operations = QP.enabledOperations(config);
    var additionQuest = card('addition-quest');
    var cancellationQuest = card('cancellation-quest');
    if (!config.modes.guided) {
      additionQuest.hidden = true;
      cancellationQuest.hidden = true;
    } else if (operations.length > 1) {
      additionQuest.hidden = false;
      additionQuest.querySelector('h2').textContent = QUEST_COPY.mixed.title;
      additionQuest.querySelector('p').textContent = QUEST_COPY.mixed.copy;
      cancellationQuest.hidden = true;
    } else {
      var only = operations[0];
      additionQuest.hidden = only !== 'addition';
      cancellationQuest.hidden = only !== 'cancellation';
      additionQuest.querySelector('h2').textContent = QUEST_COPY.addition.title;
      additionQuest.querySelector('p').textContent = QUEST_COPY.addition.copy;
      cancellationQuest.querySelector('h2').textContent = QUEST_COPY.cancellation.title;
      cancellationQuest.querySelector('p').textContent = QUEST_COPY.cancellation.copy;
    }
    card('addition-play').hidden = !config.modes.free || operations.indexOf('addition') === -1;
    card('cancellation-play').hidden = !config.modes.free || operations.indexOf('cancellation') === -1;
  }
  /* The Grown-ups world choice themes this page and marks the
   * default world on each card; both worlds stay tappable. */
  doc.body.dataset.theme = config.theme === 'mermaids' ? 'mermaids' : 'cars';
  Array.prototype.slice.call(doc.querySelectorAll('.choose-world')).forEach(function (link) {
    var isDefault = link.classList.contains(doc.body.dataset.theme);
    link.classList.toggle('is-default', isDefault);
    if (isDefault) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  renderCards();
})(typeof window === 'undefined' ? globalThis : window);
