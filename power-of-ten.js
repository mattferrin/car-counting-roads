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

  // The test URL controls only the reward draw. A qualifying win is still required.
  var testReward = /\/test\//.test(root.location.pathname) &&
    new URLSearchParams(root.location.search).get('powerReward');

  function hasRegrouping(operation, a, b) {
    while (a || b) {
      if (operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10) return true;
      a = Math.floor(a / 10);
      b = Math.floor(b / 10);
    }
    return false;
  }

  function ordinaryProblem(operation, engine, level) {
    for (var attempt = 0; attempt < 40; attempt++) {
      var problem = engine.randomProblem(level);
      if (!hasRegrouping(operation, problem.a, problem.b)) return problem;
    }
    // Keep the constraint even on a run of rejected draws.
    var minimum = (engine.LEVELS[level] || engine.LEVELS.easy).minA;
    return { a: minimum, b: minimum };
  }

  function freshProblem(operation, previous) {
    var add = operation === 'addition';
    var candidates = [];
    var prevBase = add ? Math.max(previous.a, previous.b) : previous.a;
    var prevOperand = add ? Math.min(previous.a, previous.b) : previous.b;
    for (var base = 10; base <= 50; base++) {
      for (var operand = 1; operand <= 9; operand++) {
        if (base === prevBase && operand === prevOperand) continue;
        if (plan(operation, base, operand)) candidates.push({ a: base, b: operand });
      }
    }
    var problem = candidates[Math.floor(Math.random() * candidates.length)];
    return add && Math.random() < 0.5 ? { a: problem.b, b: problem.a } : problem;
  }

  function hasOnesRegrouping(operation, a, b) {
    return operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10;
  }

  function create(row, operation, hooks, storageKey) {
    var doc = row.ownerDocument;
    var panel = doc.createElement('section');
    panel.className = 'power-ten';
    panel.hidden = true;
    panel.innerHTML = '<div class="power-ten-title"><h2>⚡ Power of Ten</h2><button type="button" data-power-exit aria-label="Exit Power of Ten">×</button></div>' +
      '<output class="power-ten-question" aria-live="polite"></output><div class="power-ten-choices"></div>';
    row.after(panel);

    var invitation = doc.createElement('dialog');
    invitation.className = 'power-ten-invitation';
    invitation.setAttribute('aria-label', 'Power of Ten adventure');
    invitation.innerHTML = '<button type="button" data-power-dismiss aria-label="Dismiss adventure">×</button>' +
      '<button type="button" data-power-play><span aria-hidden="true">▶</span>⚡ Power of Ten</button>';
    doc.body.appendChild(invitation);
    var play = invitation.querySelector('[data-power-play]');
    var chestParent = hooks.chest.parentNode;

    function closeInvitation() {
      if (!invitation.open) return;
      if (invitation.close) invitation.close();
      else invitation.removeAttribute('open');
      chestParent.appendChild(hooks.chest);
    }

    play.addEventListener('click', function () {
      if (!invitation.open) return;
      closeInvitation();
      hooks.start();
    });
    invitation.querySelector('[data-power-dismiss]').addEventListener('click', hooks.exit);
    invitation.addEventListener('cancel', function (event) { event.preventDefault(); hooks.exit(); });
    panel.querySelector('[data-power-exit]').addEventListener('click', hooks.exit);
    var expression = panel.querySelector('output');
    var choices = panel.querySelector('.power-ten-choices');
    var challenge, stage, playing, observed, assisted, returnTimer;
    var countedProblem, pendingReward, rewardRemaining;
    var rewardKey = storageKey + ':reward-remaining';
    var exitButton = panel.querySelector('[data-power-exit]');

    function clearCues() {
      doc.querySelectorAll('[data-power-mark]').forEach(function (node) { delete node.dataset.powerMark; });
      doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
    }

    function question(q) {
      expression.textContent = q.expression;
      choices.replaceChildren();
      var low = Math.max(0, q.answer - 1);
      var offset = Math.floor(Math.random() * 3);
      [0, 1, 2].forEach(function (index) {
        var value = low + (index + offset) % 3;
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
          returnTimer = root.setTimeout(hooks.complete, hooks.reducedMotion() ? 0 : 800);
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
      if (observed || assisted || challenge) return false;
      observed = true;
      var kind = hasOnesRegrouping(operation, a, b) ? 'regrouping' : 'other';
      save(kind, observations(kind).concat(correct).slice(-3));
      return true;
    }

    function rewardDue() {
      if (testReward === '1' || testReward === '0') return testReward === '1';
      try {
        var stored = Number(root.localStorage.getItem(rewardKey));
        if (Number.isInteger(stored) && stored >= 1 && stored <= 5) rewardRemaining = stored;
      } catch (e) {}
      if (!rewardRemaining) rewardRemaining = 3 + Math.floor(Math.random() * 3);
      rewardRemaining--;
      var due = rewardRemaining === 0;
      if (due) rewardRemaining = 3 + Math.floor(Math.random() * 3);
      try { root.localStorage.setItem(rewardKey, rewardRemaining); } catch (e) {}
      return due;
    }

    function queueReward(problem, followUp) {
      if (problem === countedProblem || followUp || challenge) return false;
      countedProblem = problem;
      if (!rewardDue()) return false;
      pendingReward = problem;
      return true;
    }

    function completeProblem(problem) {
      if (!pendingReward || pendingReward !== problem || invitation.open) return;
      pendingReward = null;
      invitation.prepend(hooks.chest);
      if (invitation.showModal) invitation.showModal();
      else invitation.setAttribute('open', '');
      hooks.reward();
      play.focus();
    }

    return {
      sync: function (busy) {
        panel.hidden = !challenge;
        exitButton.disabled = busy;
        row.hidden = !!challenge;
        doc.body.classList.toggle('power-ten-playing', !!challenge);
      },
      active: function () { return !!challenge; },
      record: record,
      queueReward: queueReward,
      completeProblem: completeProblem,
      assist: function () { assisted = true; },
      start: function (spec) {
        challenge = spec;
        stage = 0;
        displayQuestion();
        choices.firstElementChild.focus();
      },
      clear: function () {
        challenge = pendingReward = null;
        observed = assisted = false;
        closeInvitation();
        root.clearTimeout(returnTimer);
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

  root.PowerOfTen = { plan: plan, create: create, freshProblem: freshProblem, ordinaryProblem: ordinaryProblem };
})(window);
