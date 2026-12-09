'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function boot(quest, a, b, theme, reduced = false, path = '/') {
  const dom = new JSDOM(fs.readFileSync(`${quest}-quest.html`, 'utf8'), {
    url: `https://example.org${path}?a=${a}&b=${b}&theme=${theme}`, runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  if (path === '/aliya/') w.__questProfile = 'aliya';
  const observations = [];
  const follows = [];
  const waits = [];
  const flightStarts = [];
  const recordedFlights = new WeakSet();
  const errors = [];
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: reduced });
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...args) => {
    if (ms === 1500 && d.querySelector('.quantity-annotations[data-state="complete"]')) waits.push(ms);
    return timer(fn, Math.min(ms, 25), ...args);
  };
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {}, speak: u => queueMicrotask(() => u.onend?.()) };
  w.addEventListener('error', e => errors.push(e.error || e.message));
  for (const grid of d.querySelectorAll('.grid')) {
    Object.defineProperty(grid, 'clientWidth', { value: 160 });
  }
  w.Element.prototype.getBoundingClientRect = function () {
    const side = d.querySelector('.quantities').dataset.annotationSide;
    const leftX = side === 'left' ? 39 : 23;
    const rightX = leftX + 160 + (side ? 45 : 32);
    const positions = { 'side-left': [leftX - 11, 72, 182, 160], 'side-right': [rightX - 11, 72, 182, 160],
      'left-grid': [leftX, 100, 160, 120], 'right-grid': [rightX, 100, 160, 120] };
    if (positions[this.id]) return rect(...positions[this.id]);
    if (this.classList.contains('choice-btn')) return rect(180, 28, 32, 36);
    if (!this.matches('.obj, .flying')) return rect(0, 0, 0, 0);
    const parent = this.classList.contains('obj') ? this.parentElement.getBoundingClientRect() : rect(0, 0, 0, 0);
    const pixel = value => parseFloat(value) || 0;
    let x = parent.left + pixel(this.style.left);
    let y = parent.top + pixel(this.style.top);
    for (const [, dx, dy] of this.style.transform.matchAll(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/g)) {
      x += Number(dx);
      y += Number(dy);
    }
    return rect(x, y, pixel(this.style.width), pixel(this.style.height));
  };
  w.HTMLElement.prototype.animate = function (frames) {
    if (this.classList.contains('flying')) {
      if (!recordedFlights.has(this)) {
        recordedFlights.add(this);
        flightStarts.push({ annotation: !!d.querySelector('.quantity-annotations'),
          reservation: d.querySelector('.quantity-annotation-sequence'),
          ids: [...this.querySelectorAll('.obj')].map(n => Number(n.dataset.id)) });
      }
      this.style.transform = frames.at(-1).transform;
    }
    return { finished: Promise.resolve() };
  };
  // Load the same dependency chain as the page, including the real model.
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
    if (filename === 'quantity-annotations.js') {
      const original = w.QuantityAnnotations.show;
      w.QuantityAnnotations.show = (event, state, grid, options) => {
        const view = original(event, state, grid, options);
        if (!view) return view;
        function observe() {
          const layer = view.layer;
          // Spatial assertions cover only placed spatial labels; the
          // rail's independent labels are measured separately. Node
          // identity still tracks every spatial label node.
          const rail = d.querySelector('.quantities + .quantity-equation-row > .quantity-annotation-rail');
          assert.equal(d.querySelectorAll('.quantity-annotation-rail').length, rail ? 1 : 0);
          assert(!layer.contains(rail), 'the equation is outside both panels');
          const allLabels = [...layer.querySelectorAll('.quantity-annotation-label')];
          const labels = allLabels.filter(n => n.style.display !== 'none');
          const rects = labels.map(n => rect(...['left', 'top', 'width', 'height'].map(key => parseFloat(n.style[key]))));
          rects.forEach((a, i) => rects.slice(0, i).forEach(b => {
            assert(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
          }));
          observations.push({
            event: JSON.parse(JSON.stringify(event)), state: layer.dataset.state, layer,
            axis: layer.dataset.axis, placement: layer.dataset.placement,
            rail,
            operators: Array.from(rail?.querySelectorAll('.quantity-annotation-rail-separator') || [], n => n.textContent),
            railLabels: [...(rail || layer).querySelectorAll('.quantity-annotation-rail-label')]
              .filter(n => n.style.visibility !== 'hidden').map(n => Number(n.textContent)),
            labelRects: rects, origin: grid.getBoundingClientRect(),
            labels: labels.map(n => Number(n.textContent)), nodes: allLabels,
            reservation: layer.closest('.quantity-annotation-sequence'),
            marks: [...d.querySelectorAll('.obj[data-bond-member]')].map(n => [Number(n.dataset.id), n.dataset.bondMember]),
            positions: [...grid.querySelectorAll('.obj')].map(n => [Number(n.dataset.id), n, n.getBoundingClientRect()]),
            ids: [...grid.querySelectorAll('.obj')].map(n => Number(n.dataset.id)).sort((x, y) => x - y),
            counts: ['left', 'right'].map(side => d.querySelectorAll('#' + side + '-grid .obj').length)
          });
        }
        observe();
        const reveal = view.reveal;
        view.reveal = (kind, settled) => {
          const displayed = reveal(kind, settled);
          if (displayed) observe();
          return displayed;
        };
        const follow = view.follow;
        view.follow = flight => { follows.push(!!flight); follow(flight); };
        return view;
      };
    }
  }
  assert(d.querySelector('link[href="quantity-annotations.css"]'));
  d.querySelector('#mode-normal').click();
  return { w, d, observations, flightStarts, follows, waits, errors, close: () => w.close() };
}

async function waitFor(predicate) {
  for (let i = 0; i < 250; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('Quest did not reach the expected state.');
}

async function press(quest, a, b, amount, theme, reduced, verify) {
  const game = boot(quest, a, b, theme, reduced);
  try {
    const btn = () => game.d.querySelector(`.choice-btn[data-choice-k="${amount}"]:not([disabled])`);
    await waitFor(btn);
    btn().click();
    await waitFor(() => ['ready', 'complete'].includes(game.d.body.dataset.phase));
    assert.deepEqual(game.errors, []);
    await verify(game);
  } finally { game.close(); }
}

function assertRetainedSurvivors(game, complete) {
  const grid = game.d.querySelector('#left-grid');
  const [label] = complete.layer.querySelectorAll('.quantity-annotation-label');
  const [cue] = complete.layer.querySelectorAll('.quantity-annotation-outline');
  assert.deepEqual([...complete.layer.querySelectorAll('.quantity-annotation-label')], [label]);
  assert.equal(complete.layer.querySelectorAll('.quantity-annotation-outline').length, 1);
  assert(!complete.layer.querySelector('.quantity-annotation-bracket'));
  assert.equal(label, complete.nodes.find(node => node.dataset.part === '0'));
  assert.equal(label.textContent, String(complete.event.parts[0].value));
  assert.equal(label.style.display, '');
  const survivors = complete.positions.filter(([id]) => complete.event.parts[0].ids.includes(id));
  assert.equal(survivors.length, complete.event.parts[0].ids.length);
  for (const [id, node] of survivors) assert.equal(grid.querySelector(`.obj[data-id="${id}"]`), node);
  const boxes = survivors.map(([, node]) => node.getBoundingClientRect());
  const origin = grid.getBoundingClientRect();
  const left = Math.min(...boxes.map(box => box.left));
  const top = Math.min(...boxes.map(box => box.top));
  const right = Math.max(...boxes.map(box => box.right));
  const bottom = Math.max(...boxes.map(box => box.bottom));
  const expected = [left - origin.left, top - origin.top, right - left, bottom - top];
  ['left', 'top', 'width', 'height'].forEach((key, i) => {
    assert(Math.abs(parseFloat(cue.style[key]) - expected[i]) < 0.01, `survivor outline ${key}`);
  });
  const labelX = parseFloat(label.style.left) + parseFloat(label.style.width) / 2 + origin.left;
  const labelY = parseFloat(label.style.top) + parseFloat(label.style.height) / 2 + origin.top;
  if (complete.axis === 'horizontal') {
    assert(Math.abs(labelX - (left + right) / 2) < 0.01 && labelY < top);
  } else {
    assert(Math.abs(labelY - (top + bottom) / 2) < 0.01 && labelX > right);
  }
  assert(complete.rail.isConnected);
  assert.equal(complete.rail.querySelectorAll('.quantity-annotation-rail-label').length, 3);
}

function assertHorizontalGrammar(stage) {
  const members = stage.positions.filter(([id]) => stage.event.whole.ids.includes(id));
  assert.equal(members.length, stage.event.whole.ids.length);
  const top = Math.min(...members.map(([, , box]) => box.top));
  const bottom = Math.max(...members.map(([, , box]) => box.bottom));
  assert.equal(stage.axis, 'horizontal');
  assert.equal(stage.placement, 'spatial');
  for (const [i, node] of stage.nodes.entries()) {
    const label = stage.labelRects[i];
    if (node.dataset.quantity === 'part') {
      assert(label.bottom + stage.origin.top < top, 'parts belong above the participating objects');
    } else {
      assert(label.top + stage.origin.top > bottom, 'whole belongs below the participating objects');
    }
  }
}

(async () => {
  for (const [addend, theme] of [[3, 'cars'], [3, 'mermaids'], [23, 'cars'], [23, 'mermaids']]) {
    const sum = addend + 2;
    const wholeIds = Array.from({ length: 5 }, (_, i) => sum - 5 + i);
    let composition;
    await press('addition', addend, 2, 2, theme, false, game => {
      const [open, whole] = game.observations;
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [['parts', []], ['complete', [3, 2, 5]]]);
      assert.deepEqual(open.counts, [addend, 2]);
      assert.deepEqual(whole.counts, [sum, 0]);
      assert.equal(whole.layer, open.layer);
      assert.equal(open.placement, 'rail');
      assert.deepEqual(open.railLabels, [3, 2], 'rail reveals progressively with the spatial marks');
      assert.deepEqual(whole.railLabels, [3, 2, 5]);
      assert.equal(whole.rail, open.rail, 'one rail persists across revelation');
      assert.equal(whole.rail.dataset.complete, 'true');
      assert.deepEqual(whole.operators, ['+', '=']);
      assert.deepEqual(open.marks, wholeIds.map((id, i) => [id, i < 3 ? '0' : '1']));
      assertHorizontalGrammar(whole);
      assert.deepEqual(whole.nodes.slice(0, 2), open.nodes);
      assert.equal(game.d.querySelector('.quantity-annotations'), whole.layer);
      assert.deepEqual(open.event.whole.ids, wholeIds);
      assert.equal(open.layer.getAttribute('aria-hidden'), 'true');
      assert.equal(open.layer.querySelectorAll('.obj').length, 0);
      assert.equal(game.flightStarts[0].annotation, true);
      composition = open.event;
    });
    await press('cancellation', sum, 2, 2, theme, false, game => {
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [['whole', [5]], ['complete', [5, 3, 2]]]);
      const [whole, complete] = game.observations;
      assert.equal(whole.layer, complete.layer);
      assert.equal(whole.nodes[0], complete.nodes[0]);
      assert.deepEqual(whole.railLabels, [5]);
      assert.deepEqual(complete.railLabels, [5, 2, 3], 'subtraction rail reads whole − moving = stationary');
      assert.equal(complete.rail, whole.rail, 'one rail persists across revelation');
      assert.equal(complete.rail.dataset.complete, 'true');
      assert.deepEqual(complete.operators, ['−', '=']);
      // The stationary constituent and full equation survive cancellation.
      const retained = game.d.querySelector('.quantity-annotations[data-state="complete"]');
      assert.equal(retained, complete.layer);
      assertRetainedSurvivors(game, complete);
      for (const stage of game.observations) {
        assertHorizontalGrammar(stage);
        assert.deepEqual(stage.event, { ...composition, direction: 'decompose' });
        assert.deepEqual(stage.counts, [sum, 2]);
        assert.deepEqual(wholeIds.filter(id => stage.ids.includes(id)), wholeIds);
      }
      assert.deepEqual(game.flightStarts.map(flight => flight.annotation), [true, true]);
      assert(!game.d.querySelector('[data-bond-member]'));
      assert.deepEqual(game.flightStarts[0].ids, wholeIds.slice(-2));
      assert.deepEqual(game.flightStarts[1].ids, [0, 1]);
      assert.equal(game.d.querySelectorAll('#left-grid .obj').length, addend);
      assert.equal(game.d.querySelectorAll('#right-grid .obj').length, 0);
      game.d.querySelector('#new-mystery').click();
      assert(!retained.isConnected && !complete.rail.isConnected, 'reset clears the spatial mark and equation');
    });
  }
  // The new ten settles below two existing tens without changing
  // the operands or displacing the tens above it.
  for (const [a, b, theme] of [[28, 2, 'cars'], [2, 28, 'mermaids']]) {
    await press('addition', a, b, 2, theme, false, game => {
      const [staged, ten] = game.observations;
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [
        ['parts', []], ['complete', [8, 2, 10]]
      ]);
      assert.equal(staged.layer, ten.layer);
      assert.deepEqual(staged.event, ten.event);
      assertHorizontalGrammar(ten);
      assert.deepEqual(staged.positions.slice(0, 20), ten.positions.slice(0, 20), 'previous tens do not move');
    });
  }
  await press('addition', 3, 3, 2, 'cars', false, async game => {
    const previous = game.d.querySelector('.quantity-annotations[data-state="complete"]');
    assert(previous);
    const next = game.d.querySelector('.choice-btn[data-choice-k="1"]');
    assert(!next.disabled);
    next.click();
    assert(!previous.isConnected, 'a new move clears the previous relationship synchronously');
    await waitFor(() => game.d.body.dataset.phase === 'complete');
  });
  await press('addition', 3, 2, 2, 'cars', false, game => {
    const previous = game.d.querySelector('.quantity-annotations[data-state="complete"]');
    assert(previous);
    game.d.querySelector('#new-mystery').click();
    assert(!previous.isConnected, 'a new problem clears the prior relationship');
    assert(!game.d.querySelector('.quantity-annotation-rail'), 'reset clears the shared equation');
  });
  await press('addition', 3, 2, 2, 'cars', false, game => {
    const grid = game.d.querySelector('#left-grid');
    const event = game.observations[0].event;
    game.w.dispatchEvent(new game.w.Event('resize'));
    assert(!grid.querySelector('.quantity-annotations'), 'resize clears the persistent layer');
    assert(!game.d.querySelector('.quantity-annotation-rail'), 'resize clears its detached equation');
    const objects = [...grid.querySelectorAll('.obj')];
    const samePosition = objects[0].getBoundingClientRect();
    objects.forEach(node => { node.getBoundingClientRect = () => samePosition; });
    const view = game.w.QuantityAnnotations.show(event, 'whole', grid);
    assert(view, 'overlap is valid when measuring overall membership');
    assert.equal(view.reveal('parts'), false, 'ambiguous sibling overlap still fails');
    assert.deepEqual([...view.layer.querySelectorAll('.quantity-annotation-label')].map(n => n.textContent), ['5']);
    view.remove();
  });

  for (const [quest, left, right, theme, expected] of [
    ['addition', 90, 10, 'cars', [90, 10, 100]],
    ['addition', 10, 90, 'mermaids', [90, 10, 100]],
    ['cancellation', 100, 20, 'mermaids', [100, 90, 10]]
  ]) {
    await press(quest, left, right, 10, theme, false, game => {
      const [initial, complete] = game.observations;
      assert.deepEqual(game.observations.map(s => s.state),
        quest === 'addition' ? ['parts', 'complete'] : ['whole', 'complete']);
      assert.deepEqual(complete.labels, expected);
      assert.deepEqual(complete.event, initial.event);
      assert.equal(complete.layer, initial.layer);
      assert.equal(complete.reservation, initial.reservation);
      assert.equal(complete.axis, 'vertical');
      assert.equal(complete.placement, 'spatial');
      assert.deepEqual(complete.ids, Array.from({ length: 100 }, (_, i) => i));
      const mirrored = left < right;
      complete.nodes.forEach((node, i) => {
        const r = complete.labelRects[i];
        const corridor = node.dataset.quantity === 'part';
        if (corridor !== mirrored) assert(r.left >= 160 + 8 - .01);
        else assert(r.right <= -8 + .01);
        assert.equal(r.width, 29);
        assert.equal(r.height, 18);
      });
      assert.equal(game.waits.length, 1);
      assert(game.flightStarts.every(f => f.annotation && f.reservation === complete.reservation));
      const transferred = complete.event.parts[1].ids;
      assert.deepEqual(game.flightStarts[0].ids, transferred);
      if (quest === 'addition') {
        assert.equal(game.d.querySelector('.quantity-annotations[data-state="complete"]'), complete.layer);
        game.d.querySelector('#new-mystery').click();
        assert(!complete.reservation.isConnected);
      } else {
        assert.deepEqual(game.observations.map(s => s.counts), [[100, 20], [100, 20]]);
        assert.deepEqual(game.flightStarts[1].ids, Array.from({ length: 10 }, (_, i) => i + 10));
        assert.equal(game.d.querySelectorAll('#left-grid .obj').length, 90);
        assert.equal(game.d.querySelectorAll('#right-grid .obj').length, 10);
        assert(complete.reservation.isConnected, 'the equation rail persists after the cancel');
        assert.deepEqual(complete.railLabels, [100, 10, 90]);
        assertRetainedSurvivors(game, complete);
        game.d.querySelector('.choice-btn:not([disabled])').click();
        assert(!complete.reservation.isConnected, 'the next move clears the retained relationship');
        assert(!complete.rail.isConnected, 'the next move clears the retained equation');
      }
    });
  }
  await press('addition', 90, 11, 10, 'mermaids', false, async game => {
    const reservation = game.d.querySelector('.quantity-annotation-sequence');
    assert(reservation?.querySelector('.quantity-annotations[data-state="complete"]'));
    assert.equal(game.waits.length, 1, 'the one bond has a reading interval before narration can scroll');
    const next = game.d.querySelector('.choice-btn[data-choice-k="1"]');
    assert(!next.disabled);
    next.click();
    assert(!reservation.isConnected);
    await waitFor(() => game.d.body.dataset.phase === 'complete');
  });
  {
    const game = boot('addition', 90, 10, 'cars');
    try {
      const observer = new game.w.MutationObserver(() => {
        if (!game.d.querySelector('.quantity-annotations[data-state="complete"]')) return;
        observer.disconnect();
        game.w.dispatchEvent(new game.w.Event('resize'));
      });
      observer.observe(game.d.querySelector('#left-grid'), { subtree: true, attributes: true, attributeFilter: ['data-state'] });
      const move = () => game.d.querySelector('.choice-btn[data-choice-k="10"]:not([disabled])');
      await waitFor(move);
      move().click();
      await waitFor(() => game.d.body.dataset.phase === 'complete');
      assert.deepEqual(game.observations.map(stage => stage.labels), [[], [90, 10, 100]]);
      assert.equal(game.d.querySelectorAll('#left-grid .obj').length, 100);
      assert(!game.d.querySelector('.quantity-annotation-sequence, .quantity-annotations, .quantity-annotation-rail'));
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }

  for (const [quest, a, b, amount, expected] of [
    ['addition', 2, 2, 2, [2, 2, 4]],
    ['addition', 12, 2, 1, [2, 1, 3]],
    ['addition', 20, 5, 5, [20, 5, 25]],
    ['addition', 99, 1, 1, [99, 1, 100]],
    ['cancellation', 27, 3, 2, [7, 5, 2]],
    ['cancellation', 10, 3, 3, [10, 7, 3]],
    ['cancellation', 100, 20, 1, [100, 99, 1]]
  ]) {
    await press(quest, a, b, amount, 'cars', false, game => {
      const [first, complete] = game.observations;
      assert.equal(game.observations.length, 2);
      // The equation reads spatially when geometry permits, otherwise
      // on the rail (whose subtraction order is whole − moving =
      // stationary, the inverse of the spatial order).
      const spatial = complete.labels.length > 0;
      const visible = spatial ? complete.labels : complete.railLabels;
      assert.deepEqual(visible, !spatial && quest === 'cancellation'
        ? [expected[0], expected[2], expected[1]] : expected);
      assert.equal(complete.layer, first.layer);
      assert.deepEqual(complete.event, first.event);
    });
  }

  for (const [quest, a, b, amount, theme, reduced] of [
    ['cancellation', 5, 5, 5, 'cars', false],
    ['addition', 90, 10, 10, 'cars', true],
    ['cancellation', 100, 20, 10, 'cars', true],
    ['addition', 3, 2, 2, 'cars', true],
    ['cancellation', 5, 2, 2, 'mermaids', true]
  ]) {
    await press(quest, a, b, amount, theme, reduced, game => {
      assert.deepEqual(game.observations, []);
      assert(!game.d.querySelector('.quantity-annotations'));
    });
  }
  for (const [quest, a, b, answer, states] of [
    ['addition', 3, 2, '5', ['parts', 'complete']],
    ['cancellation', 5, 2, '3', ['whole', 'complete']],
    ['addition', 90, 10, '100', ['parts', 'complete']],
    ['cancellation', 100, 20, '80', ['whole', 'complete']]
  ]) {
    const game = boot(quest, a, b, 'cars');
    try {
      await waitFor(() => !game.d.querySelector('#eq-q').disabled);
      game.d.querySelector('#eq-q').click();
      for (const digit of answer) game.d.querySelector(`.keypad-key[data-digit="${digit}"]`).click();
      game.d.querySelector('.keypad-key[data-digit="ok"]').click();
      await waitFor(() => game.d.body.dataset.phase === 'complete');
      assert.deepEqual(game.observations.slice(0, states.length).map(stage => stage.state), states);
      assert.equal(game.waits.length, 0, 'auto does not use the normal reading hold');
      assert(!game.d.querySelector('.quantity-annotation-sequence, .quantity-annotations, .quantity-annotation-rail'));
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  for (const [quest, a, b, theme, dest, final] of [
    ['addition', 38, 7, 'cars', '#left-grid', 45],
    ['addition', 7, 38, 'mermaids', '#right-grid', 45],
    ['cancellation', 42, 7, 'cars', '#left-grid', 35],
    ['cancellation', 42, 7, 'mermaids', '#left-grid', 35]
  ]) {
    const game = boot(quest, a, b, theme, false, '/test/');
    const { d } = game;
    const add = quest === 'addition';
    const grid = d.querySelector(dest);
    const source = d.querySelector(dest === '#left-grid' ? '#right-grid' : '#left-grid');
    const count = grid => grid.querySelectorAll('.obj').length;
    const question = () => d.querySelector('.power-ten-question').textContent;
    const pick = value => [...d.querySelectorAll('.power-ten-choices button')].find(n => n.textContent === String(value)).click();
    try {
      await waitFor(() => !d.querySelector('.power-ten-entry').hidden);
      d.querySelector('.power-ten-entry').click();
      assert(d.querySelector('#choice-row').hidden);
      assert.equal(question(), add ? '38 + ? = 40' : '42 − ? = 40');
      assert.equal(grid.querySelectorAll(add ? '.power-ten-slot' : '.obj[data-power-mark="transfer"]').length, 2);
      const start = count(grid);
      pick(1);
      assert(question().includes('?'));
      assert.equal(game.flightStarts.length, 0);
      pick(2);
      assert.equal(question(), '7 − 2 = ?');
      assert.equal(count(grid), start);
      const selected = [...source.querySelectorAll('.obj[data-power-mark="transfer"]')].map(n => Number(n.dataset.id));
      assert.equal(selected.length, 2);
      pick(5);
      await waitFor(() => question().includes('? tens'));
      assert.equal(question(), add ? '3 + 1 = ? tens' : '4 − 1 = ? tens');
      assert.equal(count(grid), add ? 38 : 40);
      assert.equal(count(source), add ? 7 : 5);
      assert.equal(grid.querySelectorAll('.obj[data-power-mark="ten"]').length, add ? 38 : 10);
      assert.equal(game.flightStarts.length, add ? 0 : 2);
      pick(add ? 4 : 3);
      await waitFor(() => d.body.dataset.phase === 'complete' && question() === final + ' ✓');
      assert.equal(count(grid), final);
      assert.equal(count(source), 0);
      assert.equal(game.flightStarts.length, add ? 2 : 4);
      assert.deepEqual(game.flightStarts.map(f => f.ids.length), add ? [2, 5] : [2, 2, 5, 5]);
      assert.deepEqual(game.flightStarts[add ? 0 : 1].ids, selected);
      assert(!d.querySelector('[data-power-mark], .power-ten-slot'));
      assert.equal(game.w.localStorage.getItem('power-ten:' + quest + ':quest-profile:/test/:default:regrouping'), null);
      assert.deepEqual(game.errors, []);
      d.querySelector('[data-power-exit]').click();
      assert(d.querySelector('.power-ten').hidden);
      assert(!d.querySelector('#choice-row').hidden);
      assert(!d.querySelector('.quantity-annotation-rail'));
      assert(!d.querySelector('[data-power-mark], .power-ten-slot'));
    } finally { game.close(); }
  }
  {
    const game = boot('addition', 38, 7, 'cars', false, '/test/');
    const { d, w } = game;
    const key = 'power-ten:addition:quest-profile:/test/:default:regrouping';
    const other = 'power-ten:cancellation:quest-profile:/test/:default:regrouping';
    try {
      w.localStorage.setItem(key, '[true,false]');
      w.localStorage.setItem(other, '[false,false,false]');
      await waitFor(() => d.querySelector('#eq-q').getAttribute('aria-disabled') === 'false');
      d.querySelector('#eq-q').click();
      d.querySelector('.keypad-key[data-digit="1"]').click();
      d.querySelector('.keypad-key[data-digit="ok"]').click();
      await waitFor(() => w.localStorage.getItem(key) === '[true,false,false]');
      assert(d.querySelector('.power-ten').hidden, 'a submission cannot interrupt an active problem');
      for (const value of [2, 5]) {
        const button = () => d.querySelector(`.choice-btn[data-choice-k="${value}"]:not([disabled])`);
        await waitFor(button);
        button().click();
      }
      await waitFor(() => d.body.dataset.phase === 'complete');
      d.querySelector('#new-mystery').click();
      assert(!d.querySelector('.power-ten').hidden);
      assert.equal(d.querySelector('.power-ten-question').textContent, 'Try a challenge?');
      assert.equal(w.localStorage.getItem(key), '[]', 'another offer needs three fresh eligible observations');
      assert.equal(w.localStorage.getItem(other), '[false,false,false]', 'operations have independent evidence');
      d.querySelector('[data-power-exit]').click();
      assert(d.querySelector('.power-ten').hidden && !d.querySelector('#choice-row').hidden);
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  {
    const game = boot('cancellation', 12, 7, 'mermaids', false, '/aliya/');
    try { assert(!game.d.querySelector('.power-ten, .power-ten-entry')); }
    finally { game.close(); }
  }
  console.log('Quantity annotations: real quest wiring, reversible stages, identity conservation and cleanup verified.');
})().catch(error => { console.error(error); process.exitCode = 1; });
