'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null; // virtual time: waitFor advances the active boot's clock

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

/* reward seeds Power cadence through the session, not a URL:
 * 1 = Power due after this win (dueIn 1), 0 = parked far off
 * (dueIn 99), null = the natural first-offer cadence (2 ordinary
 * wins). */
function boot(quest, a, b, theme, reduced = false, path = '/test/', reward = 0, independentAnswers = true, range) {
  const dom = new JSDOM(fs.readFileSync(`${quest}-quest.html`, 'utf8'), {
    url: `https://example.org${path}${quest}-quest.html?theme=${theme}`, runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  // Mirror the first-paint inline profile resolution: one profile.
  w.__questProfile = 'default';
  /* Pin to the single operation under test via the v2 parent
   * config (guided + free, independent answers as passed, and a
   * range covering the seeded problem); the mixed journey is
   * unified-quest.test.cjs. The specific problem is an
   * already-committed active exercise; mode null resumes directly
   * as normal. */
  seedQuest(w, { path, quest,
    range: range || { lower: 0, upper: Math.max(50, a, b) },
    independentAnswers,
    dueIn: reward === 1 ? 1 : reward === 0 ? 99 : 2,
    active: { operation: quest, a, b, mode: null } });
  const observations = [];
  const follows = [];
  const waits = [];
  const flightStarts = [];
  const answerFlights = [];
  const spoken = [];
  const recordedFlights = new WeakSet();
  const errors = [];
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: reduced });
  const vt = installVirtualTime(w); activeVt = vt;
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...args) => {
    if (ms === 1500 && d.querySelector('.quantity-annotations[data-state="complete"]')) waits.push(ms);
    return timer(fn, ms, ...args); // production durations, virtual clock
  };
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {}, speak: u => { spoken.push(u.text || ''); queueMicrotask(() => u.onend?.()); } };
  w.addEventListener('error', e => errors.push(e.error || e.message));
  w.__gridWidth = 160;
  for (const grid of d.querySelectorAll('.grid')) {
    Object.defineProperty(grid, 'clientWidth', {
      configurable: true, get: () => w.__gridWidth
    });
  }
  w.Element.prototype.getBoundingClientRect = function () {
    const side = d.querySelector('.quantities').dataset.annotationSide;
    const leftX = side === 'left' ? 39 : 23;
    const rightX = leftX + 160 + (side ? 45 : 32);
    const positions = { 'side-left': [leftX - 11, 72, 182, 160], 'side-right': [rightX - 11, 72, 182, 160],
      'left-grid': [leftX, 100, 160, 120], 'right-grid': [rightX, 100, 160, 120] };
    if (quest === 'cancellation') {
      Object.assign(positions, { 'left-grid': [42, 100, 160, 120], 'right-grid': [42, 360, 160, 120],
        'left-cancelled': [42, 240, 160, 0], 'right-cancelled': [42, 285, 160, 0] });
    }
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
    if (this.classList.contains('power-ten-answer-flight')) answerFlights.push([this.dataset.part, this.textContent]);
    const wrap = this.closest && this.closest('.flying');
    if (wrap) {
      if (!recordedFlights.has(wrap)) {
        recordedFlights.add(wrap);
        flightStarts.push({ annotation: !!d.querySelector('.quantity-annotations'),
          reservation: d.querySelector('.quantity-annotation-sequence'),
          ids: [...wrap.querySelectorAll('.obj')].map(n => Number(n.dataset.id)) });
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
          // Visible spatial labels are fully inside the viewport
          // (Matt iPhone: left gutter label clipped to just '0').
          rects.forEach(a => {
            const absLeft = a.left + grid.getBoundingClientRect().left;
            assert(absLeft >= 0 && absLeft + a.width <= w.innerWidth,
              'annotation label inside viewport: ' + absLeft);
          });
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
  return { w, d, observations, flightStarts, answerFlights, spoken, follows, waits, errors, vt, close: () => w.close() };
}

async function waitFor(predicate) {
  for (let i = 0; i < 6000; i++) { // bounded: 300 virtual seconds
    if (predicate()) return;
    await activeVt.advance(100);
  }
  assert.fail('Quest did not reach the expected state.');
}

/* Explicit arithmetic-review transition: wait for the settled
 * review Next (or direct continuation), tap Next when present,
 * then wait for the stamp/continuation button to enable. */
async function advanceReviewD(d) {
  await waitFor(() => {
    const r = d.querySelector('#review-next');
    return (r && !r.hidden && !r.disabled) ||
      !d.querySelector('#new-mystery').disabled;
  });
  const r = d.querySelector('#review-next');
  if (r && !r.hidden && !r.disabled) r.click();
  await waitFor(() => !d.querySelector('#new-mystery').disabled);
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

function assertRetainedRelationship(game, complete) {
  const layer = complete.layer;
  assert.deepEqual([...layer.querySelectorAll('.quantity-annotation-label')], complete.nodes,
    'all original marks remain connected and keep their identities');
  assert.deepEqual([...layer.querySelectorAll('.quantity-annotation-label')].map(n => +n.textContent),
    [complete.event.whole.value, ...complete.event.parts.map(part => part.value)]);
  const [whole, stationary, moving] = [...layer.querySelectorAll('.quantity-member-cue')];
  for (const [i, selector] of ['#left-grid', '#corridor-pairs'].entries()) {
    for (const id of complete.event.parts[i].ids) {
      const node = complete.positions.find(entry => entry[0] === id)[1];
      assert.equal(node.closest(selector)?.id, selector.slice(1), 'part follows its actual member');
    }
  }
  /* Restored spatial decomposition: after cancellation the parts
   * stay annotated where their members actually are (stationary
   * in the garage, moving in the corridor) instead of falling
   * back to the equation alone. The split whole's spatial mark
   * stands down; the rail carries it. */
  assert.equal(complete.layer.dataset.placement, 'spatial',
    'spatial annotations survive cancellation, not equation-only');
  const labels = [...layer.querySelectorAll('.quantity-annotation-label')];
  assert.equal(labels[0].style.display, 'none',
    'split whole has no spatial label crossing the lanes');
  assert.notEqual(labels[1].style.display, 'none', 'stationary part labelled in garage');
  assert.notEqual(labels[2].style.display, 'none', 'moving part labelled in corridor');
  assert.equal(labels[2].dataset.cancelled, 'true');
  assert(stationary.firstElementChild.getAttribute('d'));
  assert(moving.firstElementChild.getAttribute('d'));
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
    await press('cancellation', sum, 2, 2, theme, false, async game => {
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
      assertRetainedRelationship(game, complete);
      for (const stage of game.observations) {
        assert(stage.layer.hasAttribute("data-membership-lanes"));
        assert.deepEqual(stage.event, { ...composition, direction: 'decompose' });
        assert.deepEqual(stage.counts, [sum, 2]);
        assert.deepEqual(wholeIds.filter(id => stage.ids.includes(id)), wholeIds);
      }
      // Two one-beats, each side flying its own object per beat,
      // brackets present throughout.
      assert.deepEqual(game.flightStarts.map(flight => flight.annotation),
        [true, true, true, true]);
      assert(!game.d.querySelector('[data-bond-member]'));
      assert.deepEqual(game.flightStarts.map(f => f.ids),
        [[wholeIds.at(-2)], [0], [wholeIds.at(-1)], [1]]);
      assert.equal(game.d.querySelectorAll('#left-grid .obj').length, addend);
      assert.equal(game.d.querySelectorAll('#right-grid .obj').length, 0);
      await waitFor(() => {
        const r = game.d.querySelector('#review-next');
        return (r && !r.hidden && !r.disabled) ||
          !game.d.querySelector('#new-mystery').disabled;
      });
      assert(retained.isConnected,
        'completed annotations retained during arithmetic review');
      const review = game.d.querySelector('#review-next');
      if (review && !review.hidden && !review.disabled) review.click();
      await waitFor(() => !game.d.querySelector('#new-mystery').disabled);
      game.d.querySelector('#new-mystery').click();
      await waitFor(() => !retained.isConnected);
      assert(!retained.isConnected && !complete.rail.isConnected, 'reset clears the spatial mark and equation');
    });
  }
  // The new ten settles with two existing tens without changing
  // the operands or displacing them. In the stacked garages the
  // spatial labels may not fit beside the seam, in which case the
  // rail equation carries the relationship (placement 'rail').
  for (const [a, b, theme] of [[28, 2, 'cars'], [2, 28, 'mermaids']]) {
    await press('addition', a, b, 2, theme, false, game => {
      const [staged, ten] = game.observations;
      assert.deepEqual(game.observations.map(stage => stage.state),
        ['parts', 'complete']);
      assert.equal(staged.layer, ten.layer);
      assert.deepEqual(staged.event, ten.event);
      assert.deepEqual(ten.railLabels, [8, 2, 10],
        'rail equation completes either way');
      if (ten.placement === 'spatial') {
        assert.deepEqual(ten.labels, [8, 2, 10]);
        assertHorizontalGrammar(ten);
      } else {
        assert.equal(ten.placement, 'rail');
        assert.deepEqual(ten.labels, [], 'spatial labels stay hidden in rail mode');
      }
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
  await press('addition', 3, 2, 2, 'cars', false, async game => {
    const previous = game.d.querySelector('.quantity-annotations[data-state="complete"]');
    assert(previous);
    await advanceReviewD(game.d);
    game.d.querySelector('#new-mystery').click();
    assert(!previous.isConnected, 'a new problem clears the prior relationship');
    assert(!game.d.querySelector('.quantity-annotation-rail'), 'reset clears the shared equation');
  });
  await press('addition', 3, 2, 2, 'cars', false, async game => {
    const grid = game.d.querySelector('#left-grid');
    const event = game.observations[0].event;
    const scene = grid.querySelector('.scene');
    // Height-only resize (toolbar collapse while scrolling): board
    // geometry is width-derived, so teaching state and scene nodes
    // survive untouched.
    game.w.dispatchEvent(new game.w.Event('resize'));
    await game.vt.advance(50); // let the coalesced resize frame run (virtual rAF)
    assert(grid.querySelector('.quantity-annotations'),
      'height-only resize keeps the persistent layer');
    assert(game.d.querySelector('.quantity-annotation-rail'),
      'height-only resize keeps its detached equation');
    assert.equal(grid.querySelector('.scene'), scene,
      'height-only resize does not rebuild the board');
    // A real width change still invalidates exactly once, coalesced
    // across a burst of resize events.
    game.w.__gridWidth = 180;
    for (let i = 0; i < 10; i++) {
      game.w.dispatchEvent(new game.w.Event('resize'));
    }
    await game.vt.advance(50); // let the coalesced resize frame run (virtual rAF)
    assert(!grid.querySelector('.quantity-annotations'), 'width resize clears the persistent layer');
    assert(!game.d.querySelector('.quantity-annotation-rail'), 'width resize clears its detached equation');
    assert.notEqual(grid.querySelector('.scene'), scene,
      'width resize rebuilds the board once');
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
    await press(quest, left, right, 10, theme, false, async game => {
      const [initial, complete] = game.observations;
      assert.deepEqual(game.observations.map(s => s.state),
        quest === 'addition' ? ['parts', 'complete'] : ['whole', 'complete']);
      assert.deepEqual(complete.labels, expected);
      assert.deepEqual(complete.event, initial.event);
      assert.equal(complete.layer, initial.layer);
      assert.equal(complete.reservation, initial.reservation);
      assert.equal(complete.axis, quest === 'addition' ? 'vertical' : 'mixed');
      assert.equal(complete.placement, 'spatial');
      assert.deepEqual(complete.ids, Array.from({ length: 100 }, (_, i) => i));
      const mirrored = left < right;
      if (quest === 'addition') complete.nodes.forEach((node, i) => {
        const r = complete.labelRects[i];
        const corridor = node.dataset.quantity === 'part';
        if (corridor !== mirrored) assert(r.left >= 160 + 8 - .01);
        else assert(r.right <= -8 + .01);
        assert.equal(r.width, 29);
        assert.equal(r.height, 18);
      });
      assert.equal(game.waits.length, 0, 'counting has no mandatory reading hold');
      assert(game.flightStarts.every(f => f.annotation && f.reservation === complete.reservation));
      const transferred = complete.event.parts[1].ids;
      assert.deepEqual(game.flightStarts[0].ids, transferred);
      if (quest === 'addition') {
        assert.equal(game.d.querySelector('.quantity-annotations[data-state="complete"]'), complete.layer);
        await advanceReviewD(game.d);
        game.d.querySelector('#new-mystery').click();
        assert(!complete.reservation.isConnected);
      } else {
        assert.deepEqual(game.observations.map(s => s.counts), [[100, 20], [100, 20]]);
        assert.deepEqual(game.flightStarts[1].ids, Array.from({ length: 10 }, (_, i) => i + 10));
        assert.equal(game.d.querySelectorAll('#left-grid .obj').length, 90);
        assert.equal(game.d.querySelectorAll('#right-grid .obj').length, 10);
        assert(complete.reservation.isConnected, 'the equation rail persists after the cancel');
        assert.deepEqual(complete.railLabels, [100, 10, 90]);
        assertRetainedRelationship(game, complete);
        game.d.querySelector('.choice-btn:not([disabled])').click();
        assert(!complete.reservation.isConnected, 'the next move clears the retained relationship');
        assert(!complete.rail.isConnected, 'the next move clears the retained equation');
      }
    });
  }
  await press('addition', 90, 11, 10, 'mermaids', false, async game => {
    const reservation = game.d.querySelector('.quantity-annotation-sequence');
    assert(reservation?.querySelector('.quantity-annotations[data-state="complete"]'));
    assert.equal(game.waits.length, 0, 'bond retained without a mandatory reading hold');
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
        // A genuine width change mid-choreography is remembered and
        // applied when the phase settles, not dropped.
        game.w.__gridWidth = 180;
        game.w.dispatchEvent(new game.w.Event('resize'));
      });
      observer.observe(game.d.querySelector('#left-grid'), { subtree: true, attributes: true, attributeFilter: ['data-state'] });
      const move = () => game.d.querySelector('.choice-btn[data-choice-k="10"]:not([disabled])');
      await waitFor(move);
      move().click();
      await waitFor(() => game.d.body.dataset.phase === 'complete');
      await game.vt.advance(50); // let the coalesced resize frame run (virtual rAF)
      assert.deepEqual(game.observations.map(stage => stage.labels), [[], [90, 10, 100]]);
      assert.equal(game.d.querySelectorAll('#left-grid .obj').length, 100);
      assert.equal(!!game.d.querySelector('.quantity-annotation-rail'), false);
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
      if (quest === 'addition') {
        assert.deepEqual(game.observations, []);
        assert(!game.d.querySelector('.quantity-annotations'));
      } else {
        assert.deepEqual(game.observations.map(s => s.state), ['whole', 'complete']);
        assert(game.d.querySelector('.quantity-annotations[data-state="complete"]'));
        assert.equal(game.waits.length, 0, 'no reading hold in any motion mode');
      }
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
      await waitFor(() => !game.d.querySelector('#i-know').disabled);
      game.d.querySelector('#i-know').click();
      for (const digit of answer) game.d.querySelector(`.keypad-key[data-digit="${digit}"]`).click();
      game.d.querySelector('.keypad-key[data-digit="ok"]').click();
      await waitFor(() => game.d.body.dataset.phase === 'complete');
      assert.deepEqual(game.observations.slice(0, states.length).map(stage => stage.state), states);
      assert.equal(game.waits.length, 0, 'auto does not use the normal reading hold');
      assert.equal(!!game.d.querySelector('.quantity-annotation-rail'), true, 'brackets retained with count labels after auto');
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  function operands(d) {
    // URLs carry only the theme; the equation shows the problem.
    return [Number(d.querySelector('#eq-a').textContent),
      Number(d.querySelector('#eq-b').textContent)];
  }
  // Ordinary range-aware draws may regroup (that is the point);
  // the Power of Ten flows around them are what these assertions
  // guard. Both operands stay inside the configured range.
  function assertOrdinaryProblem(add, [a, b]) {
    assert(a > 0 && b > 0, 'ordinary draw is a real problem: ' + a + ', ' + b);
    assert(a <= 50 && b <= 50, 'ordinary draw inside the seeded range: ' + a + ', ' + b);
    if (!add) assert(b <= a, 'subtraction draw stays non-negative: ' + a + ', ' + b);
  }
  async function solveByMoves(d) {
    while (d.body.dataset.phase !== 'complete') {
      const available = () => [...d.querySelectorAll('.choice-btn:not(:disabled)')];
      await waitFor(() => available().length || d.body.dataset.phase === 'complete');
      available().at(-1)?.click();
    }
    await advanceReviewD(d);
  }

  function sameProblem(add, first, second) {
    return first[0] === second[0] && first[1] === second[1] ||
      add && first[0] === second[1] && first[1] === second[0];
  }
  async function guess(game, answer) {
    const { d } = game;
    await waitFor(() => !d.querySelector('#i-know').disabled);
    d.querySelector('#i-know').click();
    for (const digit of String(answer)) d.querySelector(`.keypad-key[data-digit="${digit}"]`).click();
    d.querySelector('.keypad-key[data-digit="ok"]').click();
    await waitFor(() => d.body.dataset.phase === 'complete');
  }

  {
    const game = boot('addition', 8, 5, 'cars');
    try {
      const { plan } = game.w.PowerOfTen;
      for (const operation of ['addition', 'cancellation']) {
        for (let a = 0; a <= 60; a++) {
          for (let b = 0; b <= 60; b++) {
            const actual = plan(operation, a, b);
            const add = operation === 'addition';
            const base = add ? Math.max(a, b) : a;
            const operand = add ? Math.min(a, b) : b;
            const crosses = operand >= 2 && operand < 10 && base >= 2 && base % 10 !== 0 && (add || base > 10) &&
              operand > (add ? 10 - base % 10 : base % 10);
            assert.equal(!!actual, crosses, `${operation}: ${a}, ${b}`);
            if (!actual) continue;
            assert.equal(actual.operand, actual.distance + actual.remainder);
            assert.equal(actual.anchor % 10, 0);
            assert.equal(actual.base + (add ? actual.distance : -actual.distance), actual.anchor);
            assert.equal(actual.anchor + (add ? actual.remainder : -actual.remainder), actual.answer);
          }
        }
      }
      // Next-ten examples and the youngest-profile restriction.
      assert.deepEqual(JSON.parse(JSON.stringify(plan('addition', 27, 8))),
        { base: 27, operand: 8, distance: 3, anchor: 30, remainder: 5, answer: 35 });
      assert.deepEqual(JSON.parse(JSON.stringify(plan('cancellation', 43, 7))),
        { base: 43, operand: 7, distance: 3, anchor: 40, remainder: 4, answer: 36 });
      const { freshProblem } = game.w.PowerOfTen;
      for (let i = 0; i < 60; i++) {
        const first = freshProblem('addition', { a: 7, b: 5 },
          { lower: 0, upper: 20 }, { gentle: true });
        assert(Math.max(first.a, first.b) < 10, 'gentle stays on the first ten');
        assert(first.a >= 0 && first.a <= 20 && first.b >= 0 && first.b <= 20,
          'gentle lesson inside the configured range');
        const firstSub = freshProblem('cancellation', { a: 12, b: 5 },
          { lower: 0, upper: 20 }, { gentle: true });
        assert(firstSub.a < 20, 'gentle subtraction stays on the first ten');
      }
      let sawNext = false, sawFirst = false;
      for (let i = 0; i < 200 && !(sawNext && sawFirst); i++) {
        const p = freshProblem('addition', { a: 7, b: 5 }, { lower: 0, upper: 50 });
        assert(p.a >= 0 && p.a <= 50 && p.b >= 0 && p.b <= 50,
          'fresh lesson inside the configured range');
        if (Math.max(p.a, p.b) >= 10) sawNext = true; else sawFirst = true;
      }
      assert(sawNext && sawFirst, 'fresh problems mix first and next ten');
      assert.equal(freshProblem('addition', { a: 7, b: 5 }, { lower: 11, upper: 20 }), null,
        'no lesson when the range cannot form a pair');
    } finally { game.close(); }
  }

  for (const [op, a, b, theme, reduced, action] of [
    ['addition', 34, 4, 'cars', false, 'complete'],
    ['cancellation', 44, 3, 'mermaids', false, 'complete'],
    ['addition', 34, 4, 'mermaids', true, 'complete'],
    ['cancellation', 44, 3, 'cars', true, 'complete'],
    ['cancellation', 44, 3, 'cars', true, 'complete'],
    ['cancellation', 44, 3, 'mermaids', true, 'complete'],
    ['addition', 34, 4, 'cars', false, 'complete'],
    ['cancellation', 44, 3, 'cars', false, 'ordinary']
  ]) {
    const game = boot(op, a, b, theme, reduced, '/test/', action === 'ordinary' ? 0 : 1);
    const { d, w } = game;
    const add = op === 'addition';
    const panel = d.querySelector('.power-ten');
    const nextBtn = d.querySelector('#new-mystery');
    const shelf = d.querySelector('.victory-shelf');
    const count = grid => grid.querySelectorAll('.obj').length;
    const activeParts = () => [...panel.querySelectorAll('[data-state="question"]')];
    const filledParts = index => [...panel.querySelectorAll(`[data-part="${index}"][data-state="filled"]`)].map(n => n.textContent);
    const choices = panel.querySelector('.power-ten-choices');
    const pick = value => [...d.querySelectorAll('.power-ten-choices button')].find(n => n.dataset.value === String(value)).click();
    try {
      assert(panel.hidden && !d.querySelector('.power-ten-invitation') && !d.querySelector('.power-ten-entry'));
      assert(!d.querySelector('#choice-row').hidden);
      await guess(game, add ? a + b : a - b);
      if (action === 'ordinary') {
        assert.equal(nextBtn.dataset.powerNext, 'false');
        assert(panel.hidden && !nextBtn.hidden);
        assert.equal(shelf.dataset.total, '1', 'ordinary win earns one victory token');
        continue;
      }
      await waitFor(() => nextBtn.dataset.powerNext === 'true');
      assert.equal(d.body.dataset.phase, 'complete');
      assert(!d.querySelector('dialog.power-ten-invitation'), 'no modal invitation');
      assert(nextBtn.classList.contains('power-next') && !nextBtn.dataset.patternStamp,
        'banner offers the Power Next itself — no reservation before Power (Pattern Rework)');
      assert(!d.querySelector('.power-ordinary-instead'),
        'Power is non-optional: no ordinary alternative');
      assert(!d.querySelector('[data-power-exit]'),
        'Power is non-optional: no exit control');
      assert(d.querySelector('#super-mystery').dataset.patternStamp !== 'chest',
        'no chest choice reserves anything before Power (Pattern Rework)');
      assert(d.querySelector('#celebrate-banner').classList.contains('show'),
        'banner stays visible: Power arrives in-flow');
      assert.equal(shelf.dataset.total, '1', 'the qualifying win already earned its token');
      await advanceReviewD(d);
      nextBtn.click();
      const start = operands(d);
      nextBtn.click();
      assert.deepEqual(operands(d), start, 'acceptance is single-use');
      assert(!sameProblem(add, [a, b], start));
      const spec = w.PowerOfTen.plan(op, ...start);
      assert(spec);
      const dest = !add || start[0] >= start[1] ? '#left-grid' : '#right-grid';
      assert(spec.anchor % 10 === 0 && spec.remainder >= 1);
      assert(d.querySelector('.quantity-equation-row').nextElementSibling === panel);
      const grid = d.querySelector(dest);
      const source = d.querySelector(dest === '#left-grid' ? '#right-grid' : '#left-grid');
      assert(!panel.hidden && d.querySelector('#choice-row').hidden);
      assert(d.body.classList.contains('power-identity-power'), 'Power identity frame on');
      // Establish beat first (lines from top equation to both
      // groups, lesson undisclosed), then the need question.
      assert.equal(panel.dataset.beat, 'establish');
      assert.equal(panel.dataset.disclose, 'none');
      await waitFor(() => d.querySelectorAll('.power-ten-line').length >= 2);
      assert(d.querySelectorAll('.power-ten-line').length >= 2, 'establish draws connecting lines');
      assert(d.querySelectorAll('.power-ten-groupbox').length >= 2, 'establish outlines both groups');
      await waitFor(() => panel.dataset.beat === 'question1');
      assert.equal(panel.dataset.disclose, 'bridge');
      assert(d.querySelectorAll('.power-ten-line').length >= 1, 'question line ties need to ? tile');
      assert.equal(d.querySelector('#progress-status').textContent, '', 'ordinary status silent during Power');
      assert.equal(d.querySelector('#captions').textContent, '', 'ordinary captions silent during Power');
      assert.equal(choices.getAttribute('aria-label'),
        (add ? 'How many to add? ' : 'How many to take away? ') +
        spec.base + (add ? ' + ? = ' : ' − ? = ') + spec.anchor);
      for (const btn of choices.children) {
        assert(btn.querySelector('.choice-badge'), 'choices carry grouped-car badges');
        assert.equal(btn.querySelectorAll('.badge-row svg').length, Number(btn.dataset.value));
      }
      assert.equal(source.querySelectorAll('.obj[data-power-mark="operand"]').length, spec.operand,
        'whole operand outlined as one group, not pre-split');
      assert.deepEqual(activeParts().map(n => [n.dataset.part, n.textContent]), [['0', '?'], ['0', '?']]);
      assert.equal(panel.querySelector('.power-ten-operand').textContent, String(spec.operand));
      assert.equal(grid.querySelectorAll(add ? '.power-ten-slot' : '.obj[data-power-mark="reach"]').length, spec.distance);
      const before = game.flightStarts.length;
      const spokenBeforePower = game.spoken.length;
      const markers = () => [...panel.querySelectorAll('.power-ten-marker')];
      assert.equal(panel.querySelector('.power-ten-micro-win').dataset.earned, '0',
        'markers start unearned');
      pick(spec.distance + 1);
      assert.equal(panel.querySelector('.power-ten-micro-win').dataset.earned, '0',
        'wrong answer earns no marker');
      assert(panel.classList.contains('power-ten-hint'), 'wrong answer points back at the need cues');
      assert(choices.querySelector('[data-retry]'), 'wrong answer feedback is soft and brief');
      assert(activeParts().every(n => n.dataset.part === '0'));
      assert.equal(game.flightStarts.length, before);
      const selected = [...source.querySelectorAll('.obj')].slice(-spec.distance).map(n => Number(n.dataset.id));
      const right = [...choices.children].find(n => n.dataset.value === String(spec.distance));
      right.click();
      right.click();
      await waitFor(() => choices.getAttribute('aria-label') ===
        (add ? 'How many are left? ' : 'How many more? ') +
        spec.anchor + ' ' + (add ? '+' : '−') + ' ? = …');
      assert(!d.querySelector('#celebrate-banner').classList.contains('show'),
        'ordinary celebration does not pre-reveal during Power');
      assert.equal(d.querySelector('#captions').textContent, '',
        'counting narration does not answer the pending question');
      assert.equal(panel.dataset.beat, 'question2');
      assert(markers()[0].classList.contains('earned') &&
        !markers()[1].classList.contains('earned') &&
        panel.querySelector('.power-ten-micro-win').dataset.earned === '1',
        'first marker fills and persists into question 2 (no hide timeout)');
      assert.equal(game.spoken.length, spokenBeforePower,
        'no sayCounts/speech during Power stages answers Q2 (both quests)');
      assert(fs.readFileSync('power-of-ten.css', 'utf8')
        .includes('.power-ten[data-beat="question2"]) .side .bignum'),
        'side counts masked during Q2 so the label cannot answer it');
      // Scroll misalignment regression: overlay/boxes/flight numeral
      // are document-anchored (absolute), geometry adds the scroll
      // offset once, and nothing redraws or auto-scrolls on scroll.
      const scrollCss = fs.readFileSync("power-of-ten.css", "utf8");
      const scrollJs = fs.readFileSync("power-of-ten.js", "utf8");
      assert(/\.power-ten-overlay \{[^}]*position: absolute/.test(scrollCss),
        'overlay is document-anchored, not fixed');
      assert(/\.power-ten-groupbox \{[^}]*position: absolute/.test(scrollCss),
        'group boxes are document-anchored, not fixed');
      assert(/\.power-ten-flight-num \{[^}]*position: absolute/.test(scrollCss),
        'flight numeral is document-anchored, not fixed');
      assert(scrollJs.includes('root.scrollY'), 'geometry converts to document coordinates');
      assert(!scrollJs.includes("addEventListener('scroll'"),
        'no scroll handler: document coordinates scroll with the page');
      assert(scrollJs.includes("visualViewport.addEventListener('resize', redraw)"),
        'resize (incl. iOS toolbar) repositions lines and boxes');
      const questJs = fs.readFileSync(add ? 'addition-quest.js' : 'cancellation-quest.js', 'utf8');
      assert(/function (ensureCaptionClear|focusMeeting)\(\) \{[^}]*powerTen\.active/.test(questJs),
        'ordinary auto-scroll never yanks the page mid-Power');
      // Scroll audit (whole game): every entity-anchored overlay in
      // both quests is document-anchored absolute with scroll-offset
      // creation geometry; only viewport-intentional surfaces
      // (keypad sheet, star rain, cheer/chest pops)
      // remain fixed.
      const questCss = fs.readFileSync('counting-board.css', 'utf8') + fs.readFileSync(add ? 'addition-quest.css' : 'cancellation-quest.css', 'utf8') + fs.readFileSync('quest-shared.css', 'utf8');
      for (const cls of ['flying', 'signal', 'dest-ring', 'trail', 'answer-flyer', 'guess-flyer']) {
        assert(new RegExp('\\.' + cls + ' \\{[^}]*position: absolute').test(questCss),
          cls + ' is document-anchored, scrolling cannot misalign it');
      }
      assert(questCss.includes('.chest-burst { position: absolute;'),
        'chest burst host is document-anchored');
      const questAllJs = questJs + ['quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
      assert((questAllJs.match(/window\.scrollY/g) || []).length >= 5,
        'anchored overlay geometry adds the scroll offset at creation');
      assert(questJs.includes('userScrolledRecently'),
        'auto-scroll stands down after a deliberate user scroll');
      // Focal-visibility class: brief emphasis must be seen.
      assert(scrollJs.includes('frameFocal([A.eqBase, A.eqOperand'),
        'Power establish frames top equation + garages before lines');
      assert(scrollJs.includes('frameFocal([A.eqResult, result]'),
        'Power final flight destination framed before flight');
      assert(questJs.includes('ensureFocalVisible([eqQ'),
        'win/guess answer flights frame the top equation first');
      assert.equal(count(grid), spec.anchor);
      assert.equal(count(source), spec.remainder);
      assert.deepEqual(filledParts(0), [String(spec.distance), String(spec.distance)]);
      assert.deepEqual(activeParts().map(n => [n.dataset.part, n.textContent]), [['1', '?'], ['1', '?']]);
      assert(!d.querySelector('.static-hold'), 'the next question clears the previous cancellation pair');
      // Focal ten only (Matt, 2026-12-31): on a later-ten lesson
      // (these drives anchor on 30 and 40) exactly ONE ten band
      // wears the ten green — the ten the split made or found —
      // never every ten the anchor group holds.
      assert.equal(grid.querySelectorAll('.rowband.ten[data-power-mark="ten"]').length, 1);
      assert.equal(source.querySelectorAll('.obj[data-power-mark="remainder"]').length, spec.remainder,
        'remainder marked where it sits after the action');
      if (add) assert.equal(grid.querySelectorAll('.obj[data-power-mark="reach"]').length, spec.distance,
        'bridging cars keep gold identity inside the completed ten');
      assert.equal(game.flightStarts.length - before, reduced ? 0 : add ? 1 : 2);
      pick(spec.remainder);
      await waitFor(() => panel.dataset.stage === '2' && panel.dataset.beat === 'final' && d.querySelector('#eq-q').classList.contains('power-ten-resolved'));
      assert(!d.querySelector('#celebrate-banner').classList.contains('show'),
        'ordinary banner held back while demonstration conclusion is absorbed');
      await waitFor(() => d.querySelector('#celebrate-banner').classList.contains('show'));
      assert.deepEqual(filledParts(0), [String(spec.distance), String(spec.distance)]);
      assert.deepEqual(filledParts(1), [String(spec.remainder), String(spec.remainder)]);
      assert.equal(activeParts().length, 0);
      assert.equal(count(grid), spec.answer);
      assert.equal(count(source), 0);
      assert.equal(grid.querySelectorAll('.rowband.ten').length, Math.floor(spec.answer / 10));
      if (!add) {
        const cancelled = [...d.querySelectorAll('#corridor-pairs .obj[data-side="left"]')];
        assert.equal(cancelled.length, spec.operand);
        assert.equal(d.querySelectorAll('#corridor-pairs .obj[data-side="right"]').length, spec.operand);
        // Ordinary quantity annotations stay out of Power: the
        // panel bond/equations carry the relationships there.
        assert(!d.querySelector('.quantity-annotations'),
          'no ordinary annotation labels during Power');
      }
      assert.equal(panel.querySelector('.power-ten-result').textContent, String(spec.answer));
      assert(markers().every(m => m.classList.contains('earned')) &&
        panel.querySelector('.power-ten-micro-win').dataset.earned === '2',
        'second marker fills; both stay earned through the final beat');
      assert.equal(d.querySelector('#eq-q').textContent.replace(/\D/g, ''), String(spec.answer));
      assert.deepEqual(game.answerFlights, [], 'no numeral flight before the cars move');
      assert(panel.querySelector('.power-ten-result').classList.contains('power-ten-result-bounce-strong'),
        'final result celebrates stronger after operand dance');
      const powerCss = fs.readFileSync("power-of-ten.css", "utf8");
      assert(powerCss.includes('.power-ten-remainder .power-ten-dip { animation-name: power-ten-dip-in-card, depth-weave-soft; }') &&
        powerCss.includes('@keyframes power-ten-rise-in-card') &&
        powerCss.includes('translateY(-7px)') &&
        powerCss.includes('padding: 10px 6px 12px'),
        'final operand dance is contained within its equation card');
      const powerJs = fs.readFileSync("power-of-ten.js", "utf8");
      assert(powerJs.indexOf('await wait(1200);') > powerJs.indexOf("classList.add('power-ten-resolved')") &&
        powerJs.indexOf('await wait(1200);') < powerJs.indexOf('await hooks.finished();'),
        'demonstration conclusion holds before ordinary banner releases');
      assert.equal(panel.querySelector('.power-ten-caption').textContent, '',
        'no written equation narration in the visible caption');
      assert(panel.querySelector('.power-ten-status').textContent.includes('equals'),
        'spoken/screen-reader narration still resolves the equation');
      assert(d.querySelector('#eq-q').classList.contains('power-ten-resolved'),
        'answer flight resolves the top equation');
      await waitFor(() => d.querySelectorAll('.power-ten-line').length === 0);
      assert.equal(d.querySelectorAll('.power-ten-line').length, 0,
        'settled final state has no connector through the equation');
      const next = d.querySelector('#new-mystery');
      assert.equal(shelf.dataset.total, '2', 'Power win earns its own token');
      // Collected row settles after the stamp's flight beat.
      await waitFor(() => d.querySelectorAll(
        '.reward-groups .victory-denom.denom-1').length === 2);
      assert.equal(d.querySelectorAll(
        '.reward-groups .victory-denom.denom-1').length, 2,
        'both wins counted immediately as numerical ones');
      assert.equal(next.dataset.powerNext, 'false', 'never back-to-back Power');
      assert.equal(d.body.dataset.phase, 'complete');
      assert(d.querySelector('#celebrate-banner').classList.contains('show'));
      await waitFor(() => !next.disabled);
      assert(!next.hidden && next.classList.contains('show'));
      const completedBoard = [...grid.querySelectorAll('.obj')];
      // Let any old automatic continuation run (virtual time at
      // production durations) before checking the completed lesson.
      await game.vt.advance(2000);
      assert(!panel.hidden);
      assert.deepEqual(operands(d), start);
      assert.deepEqual([...grid.querySelectorAll('.obj')], completedBoard);
      assert.deepEqual(filledParts(0), [String(spec.distance), String(spec.distance)]);
      assert.deepEqual(filledParts(1), [String(spec.remainder), String(spec.remainder)]);
      assert.equal(panel.querySelector('.power-ten-result').textContent, String(spec.answer));
      next.click();
      assert(panel.hidden);
      assert.equal(panel.querySelector('.power-ten-micro-win').dataset.earned, '0',
        'markers reset when the lesson clears');
      const followUp = operands(d);
      const followSpec = w.PowerOfTen.plan(op, ...followUp);
      assert(followSpec, 'the follow-up requires regrouping');
      assert.equal(followSpec.distance, spec.distance, 'transfer keeps the same need');
      /* Need 8 forces operand 9 and remainder 1, so a same-need
       * transfer cannot change the remainder in that one case. */
      if (spec.distance < 8) {
        assert.notEqual(followSpec.remainder, spec.remainder,
          'transfer changes the remainder');
      } else {
        assert.equal(followSpec.remainder, 1);
      }
      assert(!sameProblem(add, start, followUp), 'the follow-up must be different');
      assert(d.body.classList.contains('power-identity-transfer'), 'transfer echo identity on');
      assert(!d.body.classList.contains('power-identity-power'));
      assert(!d.querySelector('#choice-row').hidden);
      assert(!d.querySelector('[data-power-mark], .power-ten-slot:not(.need-slot)'));
      if (!reduced) {
        const flights = game.flightStarts.slice(before);
        // Power demonstration flights stay whole-group (secrecy).
        assert.deepEqual(flights.map(f => f.ids.length), add ? [spec.distance, spec.remainder]
          : [spec.distance, spec.distance, spec.remainder, spec.remainder]);
        assert.deepEqual(flights[add ? 0 : 1].ids, selected);
      }
      await guess(game, add ? followUp[0] + followUp[1] : followUp[0] - followUp[1]);
      assert.equal(nextBtn.dataset.powerNext, 'false', 'the transfer cannot offer another Power');
      assert.equal(shelf.dataset.total, '3', 'transfer earns its own token');
      /* Pattern Rework: the transfer win's pattern step comes
       * first — the displayed count lags at two until the visit
       * settles, then lands as a numerical one exactly once. */
      assert.equal(d.querySelectorAll(
        '.reward-groups .victory-denom.denom-1').length, 2,
        'transfer prize deferred to its pattern step');
      await advanceReviewD(d);
      assert(d.body.classList.contains('pattern-entry'),
        'the pattern step follows the transfer win');
      d.querySelector('#new-mystery').click();
      await waitFor(() => d.querySelectorAll(
        '.reward-groups .victory-denom.denom-1').length === 3);
      assert.equal(d.querySelectorAll(
        '.reward-groups .victory-denom.denom-1').length, 3,
        'transfer win counted as a numerical one when the visit settles');
      assert(panel.hidden);
      assert(!d.body.classList.contains('power-identity-transfer'), 'echo identity clears after transfer');
      assertOrdinaryProblem(add, operands(d));
      if (d.body.classList.contains('super-hidden')) {
        // The rotation's Super may follow the transfer; Peek
        // reveals it for the keypad guess below.
        d.querySelector('#super-peek-btn').click();
        await waitFor(() => !d.querySelector('#i-know').disabled);
      }
      await guess(game, add ? operands(d)[0] + operands(d)[1] : operands(d)[0] - operands(d)[1]);
      assert.equal(nextBtn.dataset.powerNext, 'false',
        'cadence interval has not elapsed after Power + transfer: no immediate re-offer');
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  {
    const game = boot('addition', 34, 4, 'cars', false, '/test/', 1);
    const { d } = game;
    try {
      const first = () => d.querySelector('.choice-btn[data-choice-k="1"]:not([disabled])');
      await waitFor(first);
      first().click();
      await waitFor(() => d.body.dataset.phase === 'ready');
      await guess(game, 38);
      assert.equal(d.querySelector('#new-mystery').dataset.powerNext, 'true', 'success after partial play can earn Power');
      assert.equal(game.w.localStorage.getItem('power-ten:addition:quest-profile:/test/:default:other'), null);
    } finally { game.close(); }
  }
  for (const op of ['addition', 'cancellation']) {
    const add = op === 'addition';
    const game = boot(op, 14, 4, 'cars', true, '/test/', null);
    const { d, w } = game;
    const sessionKey = 'counting-worlds:quest-profile:/test/:default';
    const untouched = ['counting-worlds:quest-profile:/test/:ayan',
      'counting-worlds:quest-profile:/:default',
      'counting-worlds:quest-profile:/aliya/:aliya'];
    try {
      untouched.forEach(key => w.sessionStorage.setItem(key, '{"wins":7}'));
      const session = () => JSON.parse(w.sessionStorage.getItem(sessionKey));
      assert.equal(session().wins, 0, 'new session starts at zero');
      assert.equal(d.querySelector('.victory-shelf').dataset.total, '0');
      // First Power after exactly 2 ordinary wins (cadence, not luck).
      for (let win = 1; win <= 2; win++) {
        assertOrdinaryProblem(add, operands(d));
        await solveByMoves(d);
        assert.equal(session().wins, win);
        assert.equal(d.querySelector('.victory-shelf').dataset.total, String(win));
        assert.equal(d.querySelector('#new-mystery').dataset.powerNext, String(win === 2),
          'first Power offered after 2 wins, not before');
        if (win < 2) d.querySelector('#new-mystery').click();
      }
      // Power is non-optional: no decline control exists, and
      // taking Power spends it exactly once.
      assert(!d.querySelector('.power-ordinary-instead'),
        'no decline control at the Power offer');
      d.querySelector('#new-mystery').click();
      assert(!d.querySelector('.power-ten').hidden, 'Power lesson starts');
      assert(!d.querySelector('[data-power-exit]'), 'no lesson exit');
      assert.equal(session().pending, true, 'Power remains due through instruction');
      assert.equal(session().powerCount, 0, 'starting does not complete Power');
      assert.equal(session().journey.obligation.kind, 'power');
      untouched.forEach(key => assert.equal(w.sessionStorage.getItem(key), '{"wins":7}',
        'session state is scoped per environment+profile'));
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  {
    // Mermaids world, Easy range 2-20, independent answers off in
    // the parent config: the standard journey applies unchanged —
    // first Power after 2 wins, stamp tokens (no shells), and no
    // I know! anywhere (independent answers are the parent's choice,
    // not a profile ceiling).
    const game = boot('cancellation', 12, 2, 'mermaids', true, '/test/', null, false,
      { lower: 2, upper: 20 });
    const { d, w } = game;
    try {
      assert(d.querySelector('#i-know').hidden, 'independent answers off: no I know!');
      for (let win = 1; win <= 2; win++) {
        await solveByMoves(d);
        assert.equal(d.querySelector('#new-mystery').dataset.powerNext, String(win === 2),
          'standard cadence: first Power after 2 wins');
        if (win < 2) d.querySelector('#new-mystery').click();
      }
      const shelf = d.querySelector('.victory-shelf');
      assert.equal(shelf.dataset.total, '2');
      assert.equal(shelf.querySelectorAll('.victory-token.stamp-shell').length, 0,
        'no shell tokens: stamps for every setup now');
      /* Pattern Rework: rewards render as denomination tokens;
       * the old stamp-token pattern row is gone. The invariant
       * that matters survives: nothing anywhere in the shelf is
       * a shell token, and both wins are counted. */
      assert.equal(shelf.querySelectorAll('.stamp-shell').length, 0,
        'collected tokens are stamps, never shells');
      assert.equal(shelf.dataset.ones, '2', 'both wins counted as ones');
      d.querySelector('#new-mystery').click();
      const start = operands(d);
      const spec = w.PowerOfTen.plan('cancellation', ...start);
      assert(spec && spec.anchor === 10, 'Power plan anchors on the first ten for this problem');
      assert(d.body.classList.contains('power-identity-power'));
      assert(d.querySelector('#i-know').hidden,
        'no transfer answer pressure with independent answers off');
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  // Ordinary play regrouping is range-aware: at every migrated
  // range (Easy 2-20, Medium 10-50, Big 20-100) ordinary draws
  // mix ones-regrouping into everyday problems (about two in
  // five, any tens digit, including exact-ten addition with no
  // leftover) — the Easy range included, since star and regroup
  // are both attainable there. (The gentle cadence machinery still
  // exists at API level — its draws never regroup and its pattern
  // invitations suspend — but no profile enables it any more.)
  {
    const game = boot('addition', 8, 5, 'cars');
    try {
      const ranges = { easy: { lower: 2, upper: 20 },
        medium: { lower: 10, upper: 50 }, big: { lower: 20, upper: 100 } };
      const onesRegroup = (add, a, b) => add ? a % 10 + b % 10 >= 10 : b % 10 > a % 10;
      const anyRegroup = (add, a, b) => [1, 10, 100].some(place => {
        const x = Math.floor(a / place) % 10, y = Math.floor(b / place) % 10;
        return add ? x + y >= 10 : x < y;
      });
      for (const [op, add] of [['addition', true], ['cancellation', false]]) {
        // Pattern categories are per-operation attainable stamps:
        // star + regroup at the Easy range, none for gentle play,
        // and chest is never a genuine category.
        assert.deepEqual(
          [...game.w.QuestRange.patternCategories(op, ranges.easy)],
          ['star', 'regroup'], `easy ${op} can offer pattern categories`);
        assert.deepEqual(
          [...game.w.QuestRange.patternCategories(op, ranges.easy, { gentle: true })],
          [], `gentle ${op} offers no pattern categories`);
        assert.deepEqual(
          [...game.w.QuestRange.attainableCategories(op, ranges.easy, { gentle: true })],
          ['star'], `gentle ${op} attains star only`);
        for (const range of Object.values(ranges)) {
          assert(!game.w.QuestRange.patternCategories(op, range).includes('chest'),
            'chest never counts as a pattern category');
          assert(!game.w.QuestRange.attainableCategories(op, range).includes('chest'),
            'chest is never an attainable category');
        }
        // A range where only one genuine category exists suspends
        // the invitation for that operation. (2-5 is star-only
        // for both operations under the answer bound.)
        assert.deepEqual(
          [...game.w.QuestRange.patternCategories(op, { lower: 2, upper: 5 })],
          [], `star-only range suspends ${op} pattern categories`);
        for (let i = 0; i < 200; i++) {
          const p = game.w.PowerOfTen.ordinaryProblem(op, ranges.easy, { gentle: true });
          assert(p.a >= 2 && p.a <= 20 && p.b >= 2 && p.b <= 20,
            `gentle easy ${op} draw inside range: ${p.a}, ${p.b}`);
          if (!add) assert(p.b <= p.a, 'gentle subtraction stays non-negative');
          assert(!anyRegroup(add, p.a, p.b), `gentle easy ${op} regrouped: ${p.a}, ${p.b}`);
        }
        for (const [name, range] of Object.entries(ranges)) {
          let regrouping = 0, exactTen = 0, beyondFirstTen = 0;
          const draws = 600;
          for (let i = 0; i < draws; i++) {
            const p = game.w.PowerOfTen.ordinaryProblem(op, range);
            assert(p.a >= range.lower && p.a <= range.upper &&
              p.b >= range.lower && p.b <= range.upper,
              `${name} ${op} draw inside range: ${p.a}, ${p.b}`);
            if (!add) assert(p.b <= p.a, `${name} subtraction stays non-negative`);
            if (onesRegroup(add, p.a, p.b)) {
              regrouping++;
              if (add && p.a % 10 + p.b % 10 === 10) exactTen++;
              if (Math.max(p.a, p.b) >= 30) beyondFirstTen++;
            } else {
              assert(!anyRegroup(add, p.a, p.b),
                `non-regrouping ${name} ${op} draw regrouped at a higher place: ${p.a}, ${p.b}`);
            }
          }
          const share = regrouping / draws;
          assert(share > 0.28 && share < 0.52, `${name} ${op} regrouping share ${share}`);
          if (name !== 'easy') {
            // At medium (10-50) the answer bound makes past-ten
            // regrouping beyond the first ten arithmetically
            // impossible for addition (an operand in the 30s
            // leaves the ones digits summing to at most 10), so
            // only make-ten pairs summing to exactly 50 qualify —
            // ~20 of 600 draws, not the old unbounded rule's
            // plentiful supply. Big (and subtraction, whose
            // answers only shrink) keeps the stronger bar.
            const minBeyond = name === 'big' || !add ? 20 : 5;
            assert(beyondFirstTen > minBeyond, `${name} ${op} regrouping beyond the first ten`);
          }
          if (add) assert(exactTen > 5, `${name} addition exact-ten draws occur`);
        }
      }
    } finally { game.close(); }
  }
  // Ordinary-play need cues: dashed empty spaces / borrow outlines
  // track the board state, and the completing choice shares them.
  {
    const game = boot('addition', 36, 7, 'cars');
    const { d } = game;
    const slots = () => d.querySelectorAll('#left-grid .need-slot').length;
    const needChoice = () => d.querySelector('.choice-btn.need-choice')?.dataset.choiceK;
    const tap = async k => {
      const btn = () => d.querySelector(`.choice-btn[data-choice-k="${k}"]:not([disabled])`);
      await waitFor(btn); btn().click();
      await waitFor(() => d.body.dataset.phase === 'ready');
    };
    try {
      await waitFor(() => d.querySelector('.choice-btn:not([disabled])'));
      assert.equal(slots(), 4, '36 + 7 shows the four empty spaces');
      assert.equal(needChoice(), '4', 'flexible movement offers the filling 4 across the optional five');
      await tap(2);
      assert.equal(slots(), 2, '38 + 5 shows the two remaining spaces');
      assert.equal(needChoice(), '2', 'the filling choice shares the dashed outline');
      await tap(2);
      assert.equal(slots(), 0, 'the completed ten needs no cue');
      assert.equal(d.querySelectorAll('#left-grid .obj').length, 40);
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  for (const [quest, a, b, check] of [
    ['addition', 7, 5, d => {
      assert.equal(d.querySelectorAll('#left-grid .need-slot').length, 3);
      assert.equal(d.querySelector('.choice-btn.need-choice')?.dataset.choiceK, '3');
    }],
    ['addition', 34, 4, d => {
      assert.equal(d.querySelectorAll('.need-slot').length, 0, 'need exceeds the source: no cue');
      assert(!d.querySelector('.choice-btn.need-choice'));
    }],
    ['cancellation', 12, 5, d => {
      assert.equal(d.querySelectorAll('#left-grid .obj[data-need-mark="reach"]').length, 2);
      assert.equal(d.querySelector('.choice-btn.need-choice')?.dataset.choiceK, '2');
    }],
    ['cancellation', 44, 3, d => {
      assert.equal(d.querySelectorAll('[data-need-mark]').length, 0, 'no borrowing needed: no cue');
      assert(!d.querySelector('.choice-btn.need-choice'));
    }]
  ]) {
    const game = boot(quest, a, b, 'cars');
    try {
      await waitFor(() => game.d.querySelector('.choice-btn:not([disabled])'));
      check(game.d);
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  {
    const game = boot('cancellation', 43, 7, 'cars');
    const { d } = game;
    const reach = () => d.querySelectorAll('#left-grid .obj[data-need-mark="reach"]').length;
    const tap = async k => {
      const btn = () => d.querySelector(`.choice-btn[data-choice-k="${k}"]:not([disabled])`);
      await waitFor(btn); btn().click();
      await waitFor(() => d.body.dataset.phase === 'ready');
    };
    try {
      await waitFor(() => d.querySelector('.choice-btn:not([disabled])'));
      assert.equal(reach(), 3, '43 − 7 outlines the three loose ones');
      assert.equal(d.querySelector('.choice-btn.need-choice')?.dataset.choiceK, '3',
        'flexible movement offers the reaching 3 across the optional five');
      await tap(2);
      assert.equal(reach(), 1, '41 − 5 outlines the one loose one');
      assert.equal(d.querySelector('.choice-btn.need-choice')?.dataset.choiceK, '1');
      await tap(1);
      assert.equal(reach(), 0);
      assert.equal(d.querySelectorAll('#left-grid .rowband.ten[data-need-mark="open"]').length, 1,
        '40 − 4 outlines the ten about to open');
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  /* Decomposition strip: reserved from problem init on the garage
   * whose ones bond would otherwise land on its counting lane —
   * left destination (whole chip below the ones row, lane beneath
   * it), right destination (part chips over a ones-only row, lane
   * above it), and subtraction's stationary bracket. Small problems
   * keep the strip even though they skip the width reservation. */
  {
    const css = fs.readFileSync('quantity-annotations.css', 'utf8');
    assert(css.includes(
      '.quantities[data-annotation-strip="left"] .side.left .garage-floor'),
      'left strip rule present');
    assert(css.includes(
      '.quantities[data-annotation-strip="right"] .side.right .count-lane'),
      'right strip rule present');
    assert.equal((css.match(/margin-bottom: 32px/g) || []).length, 2,
      'both strips reserve the same 32px');
    /* reserveBoard itself, on bare board markup (full quest boots
     * are already covered above; this stays cheap). */
    const dom = new JSDOM('<!DOCTYPE html><section class="quantities">' +
      '<div class="side left"><div class="garage-floor">' +
      '<div class="grid" id="lg"></div></div></div>' +
      '<div class="side right"><div class="garage-floor">' +
      '<div class="grid" id="rg"></div></div></div></section>',
      { url: 'https://example.org/test/', runScripts: 'outside-only' });
    dom.window.eval(fs.readFileSync('quantity-annotations.js', 'utf8'));
    const QA = dom.window.QuantityAnnotations;
    const board = dom.window.document.querySelector('.quantities');
    const lg = dom.window.document.querySelector('#lg');
    const rg = dom.window.document.querySelector('#rg');
    QA.reserveBoard(lg, 88);
    assert.equal(board.dataset.annotationStrip, 'left');
    assert.equal(board.dataset.annotationSide, 'left');
    QA.reserveBoard(lg, 8);
    assert.equal(board.dataset.annotationStrip, 'left',
      'small problem keeps the strip');
    assert.equal(board.dataset.annotationSide, undefined,
      'small problem still skips the width reservation');
    QA.reserveBoard(rg, 8);
    assert.equal(board.dataset.annotationStrip, 'right');
    QA.reserveBoard(lg, 88, true);
    assert.equal(board.dataset.annotationStrip, 'left',
      'subtraction strip-only reservation');
    assert.equal(board.dataset.annotationSide, undefined,
      'strip-only never takes the width reservation');
    dom.window.close();
    /* Both quests reserve at problem init: addition on its
     * destination garage, subtraction on the left (strip only). */
    assert(fs.readFileSync('addition-quest.js', 'utf8').includes(
      'reserveBoard(solution.destSide === \'left\' ? leftGrid : rightGrid'),
      'addition reserves on the destination garage');
    assert(fs.readFileSync('cancellation-quest.js', 'utf8').includes(
      'reserveBoard(leftGrid, a, true)'),
      'subtraction reserves the left strip');
  }
  /* Bracket alignment after celebration (72 − 50 = 22 regression):
   * celebration compaction must not shrink the garage gutter or the
   * annotation clearance — the labels live in the gutter and the
   * corridor is padded by it, so shrinking either stranded the
   * drawn brackets off their members and clipped the stationary
   * label. And the annotation view itself must re-measure when
   * board geometry changes after its final settle (banner shown,
   * corridor still transitioning, resize/rotation), because both
   * quests settle before celebrating. */
  {
    const celeb = fs.readFileSync('quest-celebration.css', 'utf8');
    assert(celeb.includes(
      '.page:has(#celebrate-banner.show) .side { padding: 4px var(--garage-gutter, 8px); }'),
      'celebration keeps the garage gutter');
    assert(celeb.includes(
      '.page:has(#celebrate-banner.show) .side:has(.quantity-annotations) { padding-bottom: 40px; }'),
      'celebration keeps the annotation clearance');
    assert(!celeb.includes('.page:has(#celebrate-banner.show) .side { padding: 4px 8px; }'),
      'celebration no longer collapses side padding');

    const dom = new JSDOM('<!DOCTYPE html><section class="quantities">' +
      '<div class="side left"><div class="grid" id="lg">' +
      [0, 1, 2, 3].map(i => `<span class="obj" data-id="${i}"></span>`).join('') +
      '</div></div><div class="cancel-corridor">' +
      '<div class="corridor-pairs" id="corridor-pairs"></div></div>' +
      '<div class="side right"><div class="grid" id="rg"></div></div></section>',
      { url: 'https://example.org/test/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window, d = w.document;
    let roCallback = null;
    w.ResizeObserver = class {
      constructor(cb) { roCallback = cb; }
      observe() {} disconnect() {}
    };
    /* Mutable member geometry: the grid stays put while members
     * shift, exactly as celebration/corridor layout moved corridor
     * members relative to the annotation host grid. */
    let shiftX = 0, shiftY = 0;
    const grid = d.querySelector('#lg');
    grid.getBoundingClientRect = () => rect(40, 100, 320, 120);
    d.querySelectorAll('.obj').forEach((node, i) => {
      node.getBoundingClientRect = () =>
        rect(40 + shiftX + (i % 2) * 32, 100 + shiftY + Math.floor(i / 2) * 36, 30, 30);
    });
    w.eval(fs.readFileSync('resize-observers.js', 'utf8'));
    w.eval(fs.readFileSync('quantity-annotations.js', 'utf8'));
    const event = { direction: 'decompose',
      parts: [{ value: 2, ids: [0, 1] }, { value: 2, ids: [2, 3] }],
      whole: { value: 4, ids: [0, 1, 2, 3] } };
    const view = w.QuantityAnnotations.show(event, 'parts', grid,
      { membershipLanes: true });
    assert(view, 'membership annotation shown');
    const pathOf = part => d.querySelector(
      `.quantity-member-cue[data-part="${part}"] path`).getAttribute('d');
    const before = pathOf(1);
    assert(before.includes('M1 '), 'bracket starts at the first member: ' + before);
    /* Celebration-style relayout after settle: members move relative
     * to the host grid and the board boxes resize. */
    shiftX = 30; shiftY = 40;
    assert(roCallback, 'annotation watches board geometry');
    roCallback();
    await new Promise(resolve => setTimeout(resolve, 60));
    const afterResize = pathOf(1);
    assert(afterResize.includes('M31 '),
      'bracket re-measured after board resize: ' + afterResize);
    /* Corridor transition outlasting settle: members keep travelling
     * while a board animation runs; settle must track to the end. */
    let running = true;
    d.querySelector('.quantities').getAnimations = () => running
      ? [{ playState: 'running', effect: { target: d.querySelector('#corridor-pairs') } }]
      : [];
    view.settle();
    shiftX = 55;
    await new Promise(resolve => setTimeout(resolve, 60));
    assert(pathOf(1).includes('M56 '),
      'bracket tracks members while the corridor transition runs: ' + pathOf(1));
    running = false;
    shiftX = 70;
    await new Promise(resolve => setTimeout(resolve, 60));
    assert(pathOf(1).includes('M71 '),
      'final redraw lands on the settled geometry: ' + pathOf(1));
    shiftX = 90;
    await new Promise(resolve => setTimeout(resolve, 60));
    assert(pathOf(1).includes('M71 '),
      'settle watch stops once transitions finish: ' + pathOf(1));
    view.remove();
    dom.window.close();
  }
  console.log('Quantity annotations: real quest wiring, reversible stages, identity conservation and cleanup verified.');
})().catch(error => { console.error(error); process.exitCode = 1; });
