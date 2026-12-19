/* Game-selection wiring (games.html).
 *
 * The parent configuration lives on the landing page; this page only
 * reads the one normalized configuration for this environment +
 * profile and shows the enabled learning modes. Guided challenges
 * show one mixed Solve card when both operations are enabled, or
 * the single enabled operation's Solve card. Free exploration retains the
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

  /* Solve (formerly Quest): one name and description for every
   * operation mix; the independent-answer sentence appears only
   * when independent answering is enabled. */
  var SOLVE_COPY = 'Every move helps solve the problem.' +
    (config.independentAnswers ? ' Or enter your own answer.' : '');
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
      additionQuest.querySelector('h2').textContent = 'Solve';
      additionQuest.querySelector('p').textContent = SOLVE_COPY;
      cancellationQuest.hidden = true;
    } else {
      var only = operations[0];
      additionQuest.hidden = only !== 'addition';
      cancellationQuest.hidden = only !== 'cancellation';
      additionQuest.querySelector('h2').textContent = 'Solve';
      additionQuest.querySelector('p').textContent = SOLVE_COPY;
      cancellationQuest.querySelector('h2').textContent = 'Solve';
      cancellationQuest.querySelector('p').textContent = SOLVE_COPY;
    }
    card('addition-play').hidden = !config.modes.free || operations.indexOf('addition') === -1;
    card('cancellation-play').hidden = !config.modes.free || operations.indexOf('cancellation') === -1;
  }
  /* The Grown-ups world choice themes this page and is the only
   * world offered on each card; there is no in-game switch. */
  doc.body.dataset.theme = config.theme === 'mermaids' ? 'mermaids' : 'cars';
  Array.prototype.slice.call(doc.querySelectorAll('.choose-world')).forEach(function (link) {
    var chosen = link.classList.contains(doc.body.dataset.theme);
    link.hidden = !chosen;
    link.classList.toggle('is-default', chosen);
  });
  renderCards();
  /* Entry buttons are artwork + play triangle, no visible text;
   * the accessible name says what playing starts. */
  Array.prototype.slice.call(doc.querySelectorAll('.choose-world')).forEach(function (link) {
    var cardEl = link.closest('.choose-game');
    var title = cardEl && cardEl.querySelector('h2');
    if (title) link.setAttribute('aria-label', 'Play ' + title.textContent);
  });
})(typeof window === 'undefined' ? globalThis : window);
