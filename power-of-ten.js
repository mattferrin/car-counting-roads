/* Shared questions and board cues. The quests still execute each move. */
(function (root) {
  'use strict';

  function plan(operation, a, b) {
    var add = operation === 'addition';
    var base = add ? Math.max(a, b) : a;
    var operand = add ? Math.min(a, b) : b;
    var distance = add ? 10 - base % 10 : base % 10;
    var boundary = base + (add ? distance : -distance);
    var remainder = operand - distance;
    if (base % 10 === 0 || operand > 9 || remainder <= 0 ||
        (add ? base < 10 || base + operand > 50 : base > 50 || base - operand < 10)) return null;
    var tens = Math.floor(base / 10);
    return {
      distance: distance,
      boundary: boundary,
      remainder: remainder,
      questions: [
        { expression: base + (add ? ' + ? = ' : ' − ? = ') + boundary, answer: distance },
        { expression: operand + ' − ' + distance + ' = ?', answer: remainder },
        { expression: tens + (add ? ' + 1' : ' − 1') + ' = ? tens', answer: tens + (add ? 1 : -1) }
      ]
    };
  }

  function hasRegrouping(operation, a, b) {
    return operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10;
  }

  function create(row, operation, hooks, storageKey) {
    var doc = row.ownerDocument;
    var panel = doc.createElement('section');
    panel.className = 'power-ten';
    panel.hidden = true;
    panel.innerHTML = '<div class="power-ten-title"><h2>⚡ Power of Ten</h2><button type="button" data-power-exit aria-label="Exit Power of Ten">×</button></div>' +
      '<output class="power-ten-question" aria-live="polite"></output><div class="power-ten-choices"></div>';
    var entry = doc.createElement('button');
    entry.type = 'button';
    entry.className = 'power-ten-entry';
    entry.textContent = '⚡ Power of Ten';
    entry.hidden = true;
    entry.addEventListener('click', function () { hooks.start(); });
    row.after(panel, entry);
    panel.querySelector('[data-power-exit]').addEventListener('click', hooks.exit);
    var expression = panel.querySelector('output');
    var choices = panel.querySelector('.power-ten-choices');
    var challenge, stage, playing, offering, observed, assisted;
    var exitButton = panel.querySelector('[data-power-exit]');

    function clearCues() {
      doc.querySelectorAll('[data-power-mark]').forEach(function (node) { delete node.dataset.powerMark; });
      doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
    }

    function question(q) {
      expression.textContent = q.expression;
      choices.replaceChildren();
      var low = Math.max(0, q.answer - 1);
      [low, low + 1, low + 2].forEach(function (value) {
        var button = doc.createElement('button');
        button.type = 'button';
        button.textContent = value;
        button.addEventListener('click', function () {
          if (value !== q.answer) {
            button.setAttribute('aria-label', value + ' · Try again');
            button.dataset.retry = '';
            return;
          }
          expression.textContent = q.expression.replace('?', value);
          Array.from(choices.children).forEach(function (choice) { choice.disabled = true; });
          advance(button);
        });
        choices.appendChild(button);
      });
    }

    function displayQuestion() {
      clearCues();
      hooks.cues(challenge, stage);
      question(challenge.questions[stage]);
    }

    async function advance(button) {
      playing = true;
      clearCues();
      try {
        if (operation === 'addition' && stage === 2 || operation === 'cancellation' && stage === 1) {
          await hooks.move(button, challenge.distance);
        }
        if (stage === 2) {
          await hooks.move(button, challenge.remainder);
          expression.textContent = hooks.answer() + ' ✓';
          choices.replaceChildren();
          if (!exitButton.disabled) exitButton.focus();
        } else {
          stage++;
          displayQuestion();
          choices.firstElementChild.focus();
        }
      } finally {
        playing = false;
      }
    }

    function observations(kind) {
      try {
        var values = JSON.parse(root.localStorage.getItem(storageKey + ':' + kind));
        return Array.isArray(values) ? values.filter(function (value) {
          return typeof value === 'boolean';
        }).slice(-3) : [];
      } catch (e) { return []; }
    }

    function save(kind, values) {
      try {
        root.localStorage.setItem(storageKey + ':' + kind, JSON.stringify(values));
        return true;
      } catch (e) { return false; }
    }

    function record(a, b, correct) {
      if (observed || assisted || challenge) return;
      observed = true;
      var kind = hasRegrouping(operation, a, b) ? 'regrouping' : 'other';
      save(kind, observations(kind).concat(correct).slice(-3));
    }

    function offer() {
      if (challenge || offering) return false;
      var recent = observations('regrouping');
      if (recent.length < 3 || recent.filter(function (correct) { return !correct; }).length < 2 ||
          !save('regrouping', [])) return false;
      offering = true;
      panel.hidden = false;
      entry.hidden = true;
      exitButton.disabled = false;
      row.hidden = true;
      expression.textContent = 'Try a challenge?';
      var yes = doc.createElement('button');
      yes.type = 'button';
      yes.textContent = 'Try it';
      yes.addEventListener('click', function () { hooks.start(true); });
      choices.replaceChildren(yes);
      yes.focus();
      return true;
    }

    return {
      sync: function (canStart, busy) {
        panel.hidden = !challenge && !offering;
        exitButton.disabled = busy;
        entry.hidden = !canStart || !!challenge || offering;
        row.hidden = !!challenge || offering;
      },
      active: function () { return !!challenge; },
      record: record,
      offer: offer,
      assist: function () { assisted = true; },
      start: function (spec) {
        challenge = spec;
        stage = 0;
        displayQuestion();
        choices.firstElementChild.focus();
      },
      clear: function () {
        challenge = null;
        offering = observed = assisted = false;
        clearCues();
      },
      refresh: function () {
        if (!challenge || playing || !choices.firstElementChild) return;
        clearCues();
        hooks.cues(challenge, stage);
      },
      mark: function (nodes, kind) {
        nodes.forEach(function (node) { node.dataset.powerMark = kind; });
      },
      slots: function (grid, geometry, rowIndex, from, to) {
        for (var x = from; x < to; x++) {
          var slot = geometry.slot(x, rowIndex);
          var node = doc.createElement('span');
          node.className = 'power-ten-slot';
          node.setAttribute('aria-hidden', 'true');
          Object.assign(node.style, { left: slot.left + 'px', top: slot.top + 'px',
            width: geometry.objectWidth + 'px', height: geometry.objectHeight + 'px' });
          grid.appendChild(node);
        }
      }
    };
  }

  root.PowerOfTen = { plan: plan, create: create };
})(window);
