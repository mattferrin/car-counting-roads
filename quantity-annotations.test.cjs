'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function boot(quest, a, b, theme, reduced = false) {
  const dom = new JSDOM(fs.readFileSync(`${quest}-quest.html`, 'utf8'), {
    url: `https://example.org/?a=${a}&b=${b}&theme=${theme}`, runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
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
    const filename = new URL(script.src).pathname.slice(1);
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
    if (filename === 'quantity-annotations.js') {
      const original = w.QuantityAnnotations.show;
      w.QuantityAnnotations.show = (event, state, grid, options) => {
        const view = original(event, state, grid, options);
        if (!view) return view;
        function observe() {
          const layer = view.layer;
          const labels = [...layer.querySelectorAll('.quantity-annotation-label')];
          const rects = labels.map(n => rect(...['left', 'top', 'width', 'height'].map(key => parseFloat(n.style[key]))));
          rects.forEach((a, i) => rects.slice(0, i).forEach(b => {
            assert(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
          }));
          observations.push({
            event: JSON.parse(JSON.stringify(event)), state: layer.dataset.state, layer,
            axis: layer.dataset.axis, legacyAxis: layer.hasAttribute('data-legacy-axis'),
            labelRects: rects, origin: grid.getBoundingClientRect(),
            labels: labels.map(n => Number(n.textContent)), nodes: labels,
            reservation: layer.closest('.quantity-annotation-sequence'),
            opened: options?.opened,
            spanning: layer.querySelector('.quantity-annotation-member-bracket'),
            positions: [...grid.querySelectorAll('.obj')].map(n => [Number(n.dataset.id), n, n.getBoundingClientRect()]),
            ids: [...grid.querySelectorAll('.obj')].map(n => Number(n.dataset.id)).sort((x, y) => x - y),
            counts: ['left', 'right'].map(side => d.querySelectorAll('#' + side + '-grid .obj').length)
          });
        }
        observe();
        const reveal = view.reveal;
        view.reveal = kind => {
          const displayed = reveal(kind);
          if (displayed) observe();
          return displayed;
        };
        const follow = view.follow;
        view.follow = () => { follows.push(event.size); follow(); };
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

function assertHorizontalGrammar(stage) {
  const members = stage.positions.filter(([id]) => stage.event.whole.ids.includes(id));
  assert.equal(members.length, stage.event.whole.ids.length);
  const top = Math.min(...members.map(([, , box]) => box.top));
  const bottom = Math.max(...members.map(([, , box]) => box.bottom));
  assert.equal(stage.axis, 'horizontal');
  assert.equal(stage.legacyAxis, false);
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
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [['parts', [3, 2]], ['complete', [3, 2, 5]]]);
      assert.deepEqual(open.counts, [sum, 0]);
      assert.deepEqual(whole.counts, [sum, 0]);
      assert.equal(whole.layer, open.layer);
      assertHorizontalGrammar(open);
      assertHorizontalGrammar(whole);
      assert.deepEqual(whole.nodes.slice(0, 2), open.nodes);
      assert.equal(game.d.querySelector('.quantity-annotations'), whole.layer);
      assert.deepEqual(open.event.whole.ids, wholeIds);
      assert.equal(open.layer.getAttribute('aria-hidden'), 'true');
      assert.equal(open.layer.querySelectorAll('.obj').length, 0);
      assert.equal(game.flightStarts[0].annotation, false);
      composition = open.event;
    });
    await press('cancellation', sum, 2, 2, theme, false, game => {
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [['whole', [5]], ['complete', [5, 3, 2]]]);
      const [whole, complete] = game.observations;
      assert.equal(whole.layer, complete.layer);
      assert.equal(whole.nodes[0], complete.nodes[0]);
      assert(!game.d.querySelector('.quantity-annotations'));
      for (const stage of game.observations) {
        assertHorizontalGrammar(stage);
        assert.deepEqual(stage.event, { ...composition, direction: 'decompose' });
        assert.deepEqual(stage.counts, [sum, 2]);
        assert.deepEqual(wholeIds.filter(id => stage.ids.includes(id)), wholeIds);
      }
      assert.deepEqual(game.flightStarts.map(flight => flight.annotation), [false, false]);
      assert.deepEqual(game.flightStarts[0].ids, wholeIds.slice(-2));
      assert.deepEqual(game.flightStarts[1].ids, [0, 1]);
      assert.equal(game.d.querySelectorAll('#left-grid .obj').length, addend);
      assert.equal(game.d.querySelectorAll('#right-grid .obj').length, 0);
    });
  }
  // The ones leave their staging lane when they form a ten below two
  // existing tens. Both linked bonds still need clearance in that row.
  for (const [a, b, theme] of [[28, 2, 'cars'], [2, 28, 'mermaids']]) {
    await press('addition', a, b, 2, theme, false, game => {
      const [staged, five, parentParts, ten] = game.observations;
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [
        ['parts', [3, 2]], ['complete', [3, 2, 5]],
        ['parts', [5, 5]], ['complete', [5, 5, 10]]
      ]);
      game.observations.forEach(assertHorizontalGrammar);
      const precedingTens = stage => stage.positions.slice(0, 20);
      assert.deepEqual(precedingTens(staged), precedingTens(ten), 'previous tens do not move');
      assert.deepEqual(five.positions, parentParts.positions);
      assert.deepEqual(parentParts.positions, ten.positions);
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
  });
  await press('addition', 3, 2, 2, 'cars', false, game => {
    const grid = game.d.querySelector('#left-grid');
    const event = game.observations[0].event;
    game.w.dispatchEvent(new game.w.Event('resize'));
    assert(!grid.querySelector('.quantity-annotations'), 'resize clears the persistent layer');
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
    ['addition', 90, 10, 'cars', [[40, 10, 50], [50, 50, 100]]],
    ['cancellation', 100, 20, 'mermaids', [[50, 40, 10], [100, 50, 50]]]
  ]) {
    await press(quest, left, right, 10, theme, false, game => {
      const [initial, first, parent, second] = game.observations;
      assert.deepEqual(game.observations.map(s => s.state),
        quest === 'addition' ? ['parts', 'complete', 'parts', 'complete'] : ['whole', 'complete', 'whole', 'complete']);
      assert.deepEqual([first.labels, second.labels], expected);
      assert.equal(first.event.size, 50);
      assert.equal(second.event.size, 100);
      assert(game.observations.every(stage => stage.axis === 'vertical' && !stage.legacyAxis));
      for (const stage of [first, second]) {
        const labels = [...stage.layer.querySelectorAll('.quantity-annotation-label')];
        labels.forEach((node, i) => {
          const r = stage.labelRects[i];
          if (node.dataset.quantity === 'part') assert(r.left >= 160 + 8 - .01);
          else assert(r.right <= -8 + .01);
          assert.equal(r.width, 29);
          assert.equal(r.height, 18);
        });
      }
      assert.deepEqual(first.positions, second.positions, 'object identities and stationary geometry survive the view swap');
      assert.deepEqual(first.ids, Array.from({ length: 100 }, (_, i) => i));
      assert.equal(first.reservation, initial.reservation);
      assert.equal(first.reservation, parent.reservation);
      assert.equal(first.reservation, second.reservation);
      assert(first.reservation);
      assert.deepEqual(game.follows, [50], 'only the physical beat tracks movement');
      assert.equal(game.waits.length, 2);
      const linked = second.event.parts.find(part => part.eventId === first.event.id);
      assert.deepEqual(linked.ids, first.event.whole.ids);
      const transferred = Array.from({ length: 10 }, (_, i) => i + 90);
      assert.deepEqual(linked.ids.slice(-10), transferred);
      if (quest === 'addition') {
        assert.deepEqual(first.counts, [100, 0]);
        assert.equal(game.flightStarts.length, 1);
        assert.equal(game.flightStarts[0].reservation, first.reservation, 'reserve before the transfer');
        assert.deepEqual(game.flightStarts[0].ids, transferred);
        assert.equal(game.d.querySelector('.quantity-annotations[data-state="complete"]'), second.layer);
        game.d.querySelector('#new-mystery').click();
        assert(!first.reservation.isConnected);
      } else {
        assert.deepEqual(game.observations.map(s => s.counts), Array(4).fill([100, 20]));
        assert.equal(second.opened, first.event.id);
        assert(second.spanning, 'the split constituent is shown with a membership bracket');
        assert.deepEqual(game.flightStarts.map(f => f.ids), [transferred, Array.from({ length: 10 }, (_, i) => i + 10)]);
        assert(game.flightStarts.every(f => !f.annotation && !f.reservation), 'clear before both cancellation flights');
        assert.equal(game.d.querySelectorAll('#left-grid .obj').length, 90);
        assert.equal(game.d.querySelectorAll('#right-grid .obj').length, 10);
      }
    });
  }
  await press('addition', 10, 90, 10, 'cars', false, game => {
    const complete = game.observations.filter(stage => stage.state === 'complete');
    assert.deepEqual(complete.map(stage => stage.labels), [[40, 10, 50], [50, 50, 100]]);
    assert.equal(game.d.querySelector('.quantities').dataset.annotationSide, 'right');
    for (const stage of complete) {
      assert.equal(stage.axis, 'vertical');
      assert.equal(stage.legacyAxis, false);
      [...stage.layer.querySelectorAll('.quantity-annotation-label')].forEach((node, i) => {
        const r = stage.labelRects[i];
        if (node.dataset.quantity === 'part') assert(r.right <= -8 + .01);
        else assert(r.left >= 160 + 8 - .01);
      });
    }
  });
  await press('addition', 90, 11, 10, 'mermaids', false, async game => {
    const reservation = game.d.querySelector('.quantity-annotation-sequence');
    assert(reservation?.querySelector('.quantity-annotations[data-state="complete"]'));
    assert.equal(game.waits.length, 2, 'both bonds have a reading interval before narration can scroll');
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
      assert.deepEqual(game.observations.map(stage => stage.labels), [[40, 10], [40, 10, 50]]);
      assert.equal(game.d.querySelectorAll('#left-grid .obj').length, 100);
      assert(!game.d.querySelector('.quantity-annotation-sequence, .quantity-annotations'));
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }

  for (const [quest, a, b, amount, theme, reduced] of [
    ['addition', 20, 5, 5, 'cars', false],
    ['addition', 99, 1, 1, 'cars', false],
    ['cancellation', 10, 3, 3, 'cars', false],
    ['cancellation', 100, 20, 1, 'cars', false],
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
    ['addition', 90, 10, '100', ['parts', 'complete', 'parts', 'complete']],
    ['cancellation', 100, 20, '80', ['whole', 'complete', 'whole', 'complete']]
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
      assert(!game.d.querySelector('.quantity-annotation-sequence, .quantity-annotations'));
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  console.log('Quantity annotations: real quest wiring, reversible stages, identity conservation and cleanup verified.');
})().catch(error => { console.error(error); process.exitCode = 1; });
