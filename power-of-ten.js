/* Shared questions and board cues. The quests still execute each move. */
(function (root) {
  'use strict';

  /* One crossing, any ten: the base's ones digit plus the operand
   * passes the next ten (addition) or the operand takes the base
   * below its round ten (subtraction). The anchor is that ten —
   * 10 for 7 + 5 and 12 − 5, 30 for 27 + 8, 40 for 43 − 7 — so
   * the two-question structure is identical at every tens digit. */
  function plan(operation, a, b) {
    var add = operation === 'addition';
    var base = add ? Math.max(a, b) : a;
    var operand = add ? Math.min(a, b) : b;
    if (!Number.isInteger(base) || !Number.isInteger(operand) ||
        operand < 2 || operand >= 10 || base < 2 || base % 10 === 0 ||
        (!add && base <= 10)) return null;
    var ones = base % 10;
    var distance = add ? 10 - ones : ones;
    if (operand <= distance) return null;
    var anchor = add ? base + distance : base - distance;
    return { base: base, operand: operand, distance: distance, anchor: anchor,
      remainder: operand - distance, answer: add ? base + operand : base - operand };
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

  /* Ordinary play: Easy stays gentle (no regrouping anywhere), but
   * Medium and Big mix regrouping into everyday problems — about
   * two in five — so crossing a ten is practised in normal play and
   * not only inside the earned Power of Ten adventure. The regrouping
   * draws target the ones place (addition: mostly past ten, sometimes
   * exactly ten with no leftover; subtraction: borrowing), at any
   * tens digit, so 36 + 7 and 43 − 7 occur, not just 7 + 5. The
   * other draws keep the old no-regrouping constraint at every
   * place, so the mix is deliberate rather than whatever the level
   * ranges happen to produce. */
  var REGROUPING_SHARE = 0.4;
  function ordinaryProblem(operation, engine, level, rand) {
    var r = rand || Math.random;
    if ((level === 'medium' || level === 'big') && r() < REGROUPING_SHARE) {
      var objective = operation === 'addition'
        ? (r() < 0.25 ? 'make-ten' : 'regroup')
        : 'cross-ten';
      for (var draw = 0; draw < 10; draw++) {
        var targeted = engine.randomProblem(level, r, objective);
        if (hasOnesRegrouping(operation, targeted.a, targeted.b)) return targeted;
      }
      // A targeted draw that never lands falls through to the
      // no-regrouping draw below rather than looping forever.
    }
    for (var attempt = 0; attempt < 40; attempt++) {
      var problem = engine.randomProblem(level, r);
      if (!hasRegrouping(operation, problem.a, problem.b)) return problem;
    }
    // Keep the constraint even on a run of rejected draws.
    var minimum = (engine.LEVELS[level] || engine.LEVELS.easy).minA;
    return { a: minimum, b: minimum };
  }

  /* Half the adventures cross the first ten, half a later ten
   * (tens digit 1–4), so the move generalises instead of reading
   * as a 7 + 5 trick. Callers pass allowNextTen=false for the
   * youngest profile, which stays on the first ten. */
  function freshProblem(operation, previous, allowNextTen) {
    var add = operation === 'addition';
    var prevBase = add ? Math.max(previous.a, previous.b) : previous.a;
    var prevOperand = add ? Math.min(previous.a, previous.b) : previous.b;
    var tiers = [[], []];
    for (var base = 2; base <= 49; base++) {
      for (var operand = 2; operand <= 9; operand++) {
        if (base === prevBase && operand === prevOperand) continue;
        if (!plan(operation, base, operand)) continue;
        tiers[base < (add ? 10 : 20) ? 0 : 1].push({ a: base, b: operand });
      }
    }
    var candidates = allowNextTen === false || !tiers[1].length || Math.random() < 0.5
      ? tiers[0] : tiers[1];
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
    var sign = operation === 'addition' ? '+' : '−';
    panel.innerHTML = '<div class="power-ten-title"><h2>⚡ Power of Ten</h2><button type="button" data-power-exit aria-label="Exit Power of Ten">×</button></div>' +
      '<div class="power-ten-lesson">' +
        '<div class="power-ten-split" role="group" aria-label="The operand split into two parts">' +
          '<span class="power-ten-operand"></span><span class="power-ten-branches" aria-hidden="true"></span>' +
          '<span class="power-ten-parts"><span data-part="0"></span><span class="power-ten-plus">+</span><span data-part="1"></span></span>' +
        '</div>' +
        '<div class="power-ten-equations">' +
          '<div class="power-ten-bridge"><span class="power-ten-base"></span> ' + sign + ' <span data-part="0"></span> = <strong class="power-ten-anchor">10</strong></div>' +
          '<div class="power-ten-remainder"><strong class="power-ten-anchor-2">10</strong> ' + sign + ' <span data-part="1"></span> = <span class="power-ten-result">…</span></div>' +
        '</div>' +
      '</div><div class="power-ten-choices" role="group"></div><span class="power-ten-status" role="status"></span>';
    var rail = doc.querySelector('.quantity-equation-row');
    (rail || row).after(panel);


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
      doc.querySelectorAll('.chest-burst, .stars').forEach(function (burst) { burst.remove(); });
    }

    play.addEventListener('click', function () {
      if (!invitation.open) return;
      closeInvitation();
      hooks.start();
    });
    invitation.querySelector('[data-power-dismiss]').addEventListener('click', hooks.exit);
    invitation.addEventListener('cancel', function (event) { event.preventDefault(); hooks.exit(); });
    panel.querySelector('[data-power-exit]').addEventListener('click', hooks.exit);
    var status = panel.querySelector('.power-ten-status');
    var result = panel.querySelector('.power-ten-result');
    var parts = [0, 1].map(function (part) { return panel.querySelectorAll('[data-part="' + part + '"]'); });
    var choices = panel.querySelector('.power-ten-choices');
    var challenge, stage, playing, observed, assisted;
    var countedProblem, pendingReward, rewardRemaining;
    var rewardKey = storageKey + ':reward-remaining';
    var exitButton = panel.querySelector('[data-power-exit]');

    function clearCues() {
      doc.querySelectorAll('[data-power-mark]').forEach(function (node) { delete node.dataset.powerMark; });
      doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
    }

    function drawPart(index, state, value) {
      parts[index].forEach(function (part) {
        part.dataset.state = state;
        part.textContent = value;
      });
    }

    /* Two questions, framed on what the child can see, never on a
     * consequence that has not happened yet: first the need (the
     * empty spaces / the loose ones that reach the round ten),
     * then — only after those cars have visibly moved — how many
     * of the operand remain. Choices carry the same grouped-car
     * badge as ordinary strategic choices (hooks.badge), so the
     * adventure does not switch interaction models mid-game. */
    function question() {
      panel.dataset.stage = stage;
      drawPart(stage, 'question', '?');
      var answer = stage === 0 ? challenge.distance : challenge.remainder;
      var add = operation === 'addition';
      var expression = stage === 0
        ? challenge.base + ' ' + sign + ' ? = ' + challenge.anchor
        : challenge.anchor + ' ' + sign + ' ? = \u2026';
      var prompt = stage === 0
        ? (add ? 'How many spaces are empty?' : 'How many loose ones reach the round ten?')
        : (add ? 'How many are still here?' : 'How many are still to take away?');
      choices.setAttribute('aria-label', prompt + ' ' + expression);
      status.textContent = prompt;
      choices.replaceChildren();
      var low = Math.max(1, answer - 1);
      var offset = Math.floor(Math.random() * 3);
      [0, 1, 2].forEach(function (index) {
        var value = low + (index + offset) % 3;
        var button = doc.createElement('button');
        button.type = 'button';
        button.dataset.value = value;
        if (hooks.badge) button.innerHTML = hooks.badge(value);
        else button.textContent = value;
        button.setAttribute('aria-label', String(value));
        button.addEventListener('click', function () {
          if (playing || !button.isConnected) return;
          if (value !== answer) {
            // Soft and brief: a wiggle, and attention is pointed
            // back at the need cues. No strikethrough, no lockout.
            status.textContent = 'Try again \u2014 ' + prompt;
            button.dataset.retry = '';
            panel.classList.add('power-ten-hint');
            root.setTimeout(function () {
              delete button.dataset.retry;
              panel.classList.remove('power-ten-hint');
            }, 650);
            return;
          }
          advance(button, answer);
        });
        choices.appendChild(button);
      });
      choices.firstElementChild.focus({ preventScroll: true });
    }

    /* Identical quantities pulse together once the action has
     * produced them: the filled bond/equation parts and the
     * anchor they compose (stage 0) or the result (stage 1, the
     * stronger final beat). Overlapping the existing move/bridge
     * timing, so celebration never delays play. */
    function syncPulse(final) {
      var targets = Array.from(parts[final ? 1 : 0]);
      targets.push(panel.querySelector(final ? '.power-ten-result' : '.power-ten-anchor'));
      if (final) targets.push(panel.querySelector('.power-ten-anchor-2'));
      targets.forEach(function (node) {
        if (!node) return;
        node.classList.remove('power-ten-sync', 'power-ten-sync-final');
        void node.offsetWidth;
        node.classList.add(final ? 'power-ten-sync-final' : 'power-ten-sync');
      });
    }

    async function advance(button, answer) {
      playing = true;
      var lesson = challenge;
      var answeredStage = stage;
      exitButton.disabled = true;
      Array.from(choices.children).forEach(function (choice) { choice.disabled = true; });
      try {
        // Action first: the tap separates and moves the actual
        // cars. Symbols fill in afterwards, as the consequence.
        doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
        var moved = await hooks.move(button, answer);
        if (challenge !== lesson) return;
        if (!moved) {
          clearCues();
          hooks.cues(challenge, stage);
          question();
          return;
        }
        drawPart(answeredStage, 'filled', answer);
        syncPulse(answeredStage === 1);
        stage++;
        if (root.QuantityAnnotations && (stage < 2 || !hooks.keepFinalAnnotations)) root.QuantityAnnotations.clear(doc);
        clearCues();
        hooks.cues(challenge, stage);
        panel.dataset.stage = stage;
        if (stage === 1) {
          panel.dataset.stage = 'bridge';
          status.textContent = String(challenge.anchor);
          if (!hooks.reducedMotion()) await new Promise(function (resolve) { root.setTimeout(resolve, 650); });
          if (challenge === lesson) question();
        } else {
          panel.querySelector('h2').textContent = '\u26a1 Power of Ten \u2713';
          result.textContent = challenge.answer;
          syncPulse(true);
          status.textContent = challenge.anchor + ' ' + sign + ' ' + challenge.remainder + ' = ' + challenge.answer;
        }
      } finally {
        playing = false;
        exitButton.disabled = false;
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
        exitButton.disabled = busy || playing;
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
        panel.hidden = false;
        panel.querySelector('h2').textContent = '⚡ Power of Ten';
        panel.querySelector('.power-ten-base').textContent = spec.base;
        panel.querySelector('.power-ten-operand').textContent = spec.operand;
        panel.querySelector('.power-ten-anchor').textContent = spec.anchor;
        panel.querySelector('.power-ten-anchor-2').textContent = spec.anchor;
        result.textContent = '…';
        drawPart(1, 'future', '·');
        hooks.cues(spec, stage);
        question();
      },
      clear: function () {
        if (challenge) doc.querySelectorAll('.stars').forEach(function (burst) { burst.remove(); });
        challenge = pendingReward = null;
        observed = assisted = false;
        closeInvitation();
        clearCues();
      },
      refresh: function () {
        if (!challenge || playing) return;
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
