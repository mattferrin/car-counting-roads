// A fixed-slot rendering of the two Solve controllers' CountingPlan beats.
// Every legal partition of three visits the same slots in the same order.
(function () {
  'use strict';
  const op = location.pathname.match(/^\/test\/(addition|cancellation)-quest(?:\.html)?$/);
  const key = op && new URLSearchParams(location.search).get('inverse');
  const first = !!op && key === (op[1] === 'addition' ? 'add' : 'sub');
  const preview = first || (key === 'continue' && hasContinuation());
  function hasContinuation() {
    try {
      const scope = QuestProfiles.storageKeyFor(location.pathname) + ':default:inverse';
      const saved = JSON.parse(sessionStorage.getItem('counting-worlds:' + scope));
      return saved && saved.journey.active && saved.journey.active.inverse === 2 &&
        saved.journey.active.operation === op[1];
    } catch (_) { return false; }
  }
  const inRange = range => range.lower <= 3 && range.upper >= 13;

  function element(parent, cls, text) {
    const node = document.createElement('span');
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function row(parent, add, state, result, side) {
    const line = element(parent, 'iv-row');
    const terms = add ? [result, '=', state.right, '+', state.left]
      : [state.left, '−', state.right, '=', result];
    const roles = add ? ['fixed', '', 'right', '', 'left'] : ['left', '', 'right', '', 'fixed'];
    terms.forEach((value, i) => {
      const term = element(line, roles[i] ? 'iv-' + roles[i] : '', value);
      if (side && roles[i] === side) term.classList.add('iv-focus');
    });
    return line;
  }

  function history(add) {
    const plan = CountingPlan.plan({operation: add ? 'addition' : 'subtraction',
      left: add ? 10 : 13, right: 3, amount: 3, destSide: 'left'});
    return [plan.beats[0].before, ...plan.beats.map(b => b.after)];
  }

  function mount(exercise, art, reduced, choices) {
    const add = exercise.operation === 'addition';
    const second = exercise.inverse === 2;
    const board = document.querySelector('.quantities');
    document.body.classList.add('iv-playing');
    document.body.classList.toggle('iv-locked', !second || preview);
    const view = element(board, 'iv-board');
    view.setAttribute('role', 'group');
    view.setAttribute('aria-label', 'Counting trail');
    const lanes = {};
    const slots = [];
    const routes = [];
    // The equation credits the destination at the start of each beat.
    // While its slot is hollow, the moving car represents that unit.
    const arrivals = new Map();
    const states = [{left: exercise.a, right: exercise.b}];
    const end = history(add)[3].left;
    let done = false;
    let restoring = false;
    let comparison;
    function paint(node, side) {
      node.dataset.paint = side;
      CountingPresentation.paintObject(node, art[side + 'Sym'], art.emoji);
    }
    function car(parent, side, i, y) {
      const node = element(parent, 'iv-car');
      node.style.left = (47 + (i % 5) * 10.7) + '%';
      node.style.top = y + '%';
      paint(node, side);
      return node;
    }
    for (const side of ['left', 'right']) {
      const garage = element(view, 'iv-garage iv-' + side);
      lanes[side] = element(garage, 'iv-lane');
      for (let i = 0; i < (side === 'left' ? 13 : 3); i++) {
        const node = car(view, side, i, side === 'right' ? 69 : 9 + 11 * Math.floor(i / 5));
        node.dataset.slot = side + i;
        slots.push(node);
      }
    }
    element(view, 'iv-road');
    for (let i = 0; i < 3; i++) {
      const path = element(view, 'iv-path');
      path.style.left = (47 + i * 10.7) + '%';
      const upper = element(path, 'iv-upper');
      const lower = element(path, 'iv-lower');
      const cross = element(path, 'iv-cross');
      paint(element(cross, 'iv-shadow'), 'left');
      paint(element(cross, 'iv-shadow'), 'right');
      element(cross, 'iv-mark', '×');
      const blue = slots[10 + i], gold = slots[13 + i];
      routes.push({blue, gold, upper, lower, cross});
      if (add) blue.classList.add('iv-empty');
      if (second) {
        upper.classList.add('iv-old');
        if (add) cross.classList.add('iv-half');
      }
    }
    function render() {
      for (const side of ['left', 'right']) {
        const lane = lanes[side];
        lane.replaceChildren();
        states.forEach((state, i) => {
          const live = i === states.length - 1;
          const line = row(lane, add, state, done ? end : '?', live ? side : null);
          if (live) line.classList.add('iv-live');
        });
      }
      lanes.right.setAttribute('aria-hidden', 'true');
      lanes.left.setAttribute('aria-live', 'polite');
      const next = add ? states.length - 1 : 3 - states.length;
      routes.forEach(({upper, lower}, i) => {
        for (const part of [upper, lower]) {
          part.classList.toggle('iv-next', i === next);
          part.classList.toggle('iv-up', add || part === lower);
        }
      });
    }
    render();
    view.addEventListener('click', event => {
      if (!event.target.closest('[data-slot]:not(.iv-empty)') || done) return;
      const one = choices.querySelector('[data-choice-k="1"]');
      if (one) one.click();
    });
    function travel(node, from, to, duration, change) {
      if (reduced() || !node.animate) {
        if (change) change();
        return Promise.resolve();
      }
      const animation = node.animate([{top: from + '%'}, {top: to + '%'}], {duration});
      if (change) {
        const swap = () => {
          if (!view.isConnected || animation.playState === 'idle') return;
          if (animation.currentTime >= duration / 2 || animation.playState === 'finished') change();
          else requestAnimationFrame(swap);
        };
        requestAnimationFrame(swap);
      }
      return animation.finished.catch(() => {});
    }
    function retrace(part, duration, delay = 0) {
      part.classList.remove('iv-old');
      if (!reduced() && part.animate) {
        part.animate([{transform:'scaleY(1)', background:'currentColor', opacity:.4},
          {transform:'scaleY(0)', background:'currentColor', opacity:.4}],
          {duration, delay, fill:'backwards'});
      }
    }
    function beat(beat) {
      const i = add ? beat.after.left - 11 : beat.after.left - 10;
      const {blue, gold, upper, lower, cross} = routes[i];
      states.push(beat.after);
      render();
      const moving = car(view, 'right', i, 69);
      gold.classList.add('iv-empty');
      lower.classList.add('iv-old');
      if (second) {
        upper.style.transformOrigin = add ? 'top' : 'bottom';
        retrace(upper, 145, add ? 145 : 0);
      }
      if (add) {
        arrivals.set(blue, moving);
        travel(moving, 69, 31, 290, () => {
          paint(moving, 'left');
          cross.classList.remove('iv-half');
        }).then(() => {
          arrivals.delete(blue);
          blue.classList.remove('iv-empty');
          // Mute, navigation or clip end may have cleared the emphasis.
          blue.classList.toggle('speaking', moving.classList.contains('speaking'));
          moving.remove();
          if (!second) upper.classList.add('iv-old');
        });
      } else {
        const partner = car(view, 'left', i, 31);
        blue.classList.add('iv-empty');
        Promise.all([travel(moving, 69, 52, 180), travel(partner, 31, 48, 180)])
          .then(() => {
            partner.remove();
            moving.remove();
            cross.classList.add('iv-pair');
            upper.classList.add('iv-old');
          });
      }
    }
    async function restore() {
      if (restoring) return;
      restoring = true;
      view.classList.add('iv-setup');
      for (const i of add ? [2, 1, 0] : [0, 1, 2]) {
        const {gold, lower, cross} = routes[i];
        cross.classList.replace('iv-pair', 'iv-half');
        const returning = car(view, 'right', i, 69);
        returning.classList.add('iv-return');
        retrace(lower, 300);
        await travel(returning, 50, 69, 300);
        returning.remove();
        gold.classList.replace('iv-empty', 'iv-return');
      }
    }
    function compare() {
      comparison = element(view, 'iv-compare');
      [!add, add].forEach(plus => {
        const panel = element(comparison, 'iv-group');
        const rows = history(plus);
        rows.forEach((state, i) => {
          const line = row(panel, plus, state, rows[3].left);
          const blue = line.querySelector('.iv-left');
          const gold = line.querySelector('.iv-right');
          blue.style.setProperty('--step', plus === add ? 4 - i : i + 1);
          gold.style.setProperty('--step', 5 + i);
          if (!i) line.classList.add('iv-origin');
          if (!i || i === 3) blue.classList.add('iv-endpoint');

        });
      });
      const replay = document.createElement('button');
      replay.type = 'button';
      replay.textContent = '↻';
      replay.setAttribute('aria-label', 'Replay the pattern');
      replay.onclick = () => {
        comparison.getAnimations({subtree:true}).forEach(a => { a.currentTime = 0; a.play(); });
      };
      comparison.append(replay);
    }
    return {
      beat, restore,
      complete() {
        if (done) return;
        done = true;
        render();
        if (second) compare();
      },
      theme(next) {
        art = next;
        view.querySelectorAll('[data-paint]').forEach(node => paint(node, node.dataset.paint));
      },
      term(side) { return lanes[side].querySelector('.iv-focus'); },
      highlight(side) {
        for (const slot of slots) {
          if (slot.dataset.paint !== side) continue;
          const car = arrivals.get(slot) || slot;
          if (!car.classList.contains('iv-empty')) car.classList.add('speaking');
        }
      },
      remove() {
        view.remove();
        document.body.classList.remove('iv-playing', 'iv-locked');
      }
    };
  }
  window.InverseQuest = {mount, first, preview, inRange, query: preview ? '&inverse=' + key : '',
    allowed: config => !!config && !config.needsResolution && config.modes.guided &&
      QuestProfiles.enabledOperations(config).length === 2 && inRange(config.range)};
})();
