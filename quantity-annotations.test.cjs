'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function boot(quest, a, b, theme, reduced = false) {
  const dom = new JSDOM(fs.readFileSync(`${quest}-quest.html`, 'utf8'), {
    url: `https://example.org/?a=${a}&b=${b}&theme=${theme}`, runScripts: 'outside-only'
  });
  const w = dom.window;
  const d = w.document;
  const observations = [];
  const flightStarts = [];
  const recordedFlights = new WeakSet();
  const errors = [];
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: reduced });
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...args) => timer(fn, Math.min(ms, 25), ...args);
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {}, speak: u => queueMicrotask(() => u.onend?.()) };
  w.addEventListener('error', e => errors.push(e.error || e.message));
  for (const grid of d.querySelectorAll('.grid')) {
    Object.defineProperty(grid, 'clientWidth', { value: 160 });
  }
  w.Element.prototype.getBoundingClientRect = function () {
    const positions = { 'side-left': [0, 72, 180, 160], 'side-right': [200, 72, 180, 160],
      'left-grid': [10, 100, 160, 120], 'right-grid': [210, 100, 160, 120] };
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
      w.QuantityAnnotations.show = (event, state, grid) => {
        const layer = original(event, state, grid);
        observations.push({
          event: JSON.parse(JSON.stringify(event)), state, layer,
          labels: layer ? [...layer.querySelectorAll('.quantity-annotation-label')].map(n => Number(n.textContent)) : [],
          ids: [...grid.querySelectorAll('.obj')].map(n => Number(n.dataset.id)).sort((x, y) => x - y),
          counts: ['left', 'right'].map(side => d.querySelectorAll('#' + side + '-grid .obj').length)
        });
        return layer;
      };
    }
  }
  assert(d.querySelector('link[href="quantity-annotations.css"]'));
  d.querySelector('#mode-normal').click();
  return { w, d, observations, flightStarts, errors, close: () => w.close() };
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
    assert(!game.d.querySelector('.quantity-annotations'), 'annotations expire on both ready and solved paths');
    verify(game);
  } finally { game.close(); }
}

(async () => {
  for (const [addend, theme] of [[3, 'cars'], [23, 'mermaids']]) {
    const sum = addend + 2;
    const wholeIds = Array.from({ length: 5 }, (_, i) => sum - 5 + i);
    let composition;
    await press('addition', addend, 2, 2, theme, false, game => {
      const [open, closed] = game.observations;
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [['open', [3, 2]], ['closed', [5]]]);
      assert.deepEqual(open.counts, [sum, 0]);
      assert.deepEqual(closed.counts, [sum, 0]);
      assert.deepEqual(open.event.whole.ids, wholeIds);
      assert.equal(open.layer.getAttribute('aria-hidden'), 'true');
      assert.equal(open.layer.querySelectorAll('.obj').length, 0);
      assert.equal(game.flightStarts[0].annotation, false);
      composition = open.event;
    });
    await press('cancellation', sum, 2, 2, theme, false, game => {
      assert.deepEqual(game.observations.map(stage => [stage.state, stage.labels]), [['closed', [5]], ['open', [3, 2]]]);
      for (const stage of game.observations) {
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
  for (const [quest, a, b, amount, theme, reduced] of [
    ['addition', 20, 5, 5, 'cars', false],
    ['addition', 99, 1, 1, 'cars', false],
    ['cancellation', 10, 3, 3, 'cars', false],
    ['cancellation', 100, 20, 10, 'cars', false],
    ['addition', 3, 2, 2, 'cars', true],
    ['cancellation', 5, 2, 2, 'mermaids', true]
  ]) {
    await press(quest, a, b, amount, theme, reduced, game => assert.deepEqual(game.observations, []));
  }
  for (const [quest, a, answer, states] of [
    ['addition', 3, '5', ['open', 'closed']],
    ['cancellation', 5, '3', ['closed', 'open']]
  ]) {
    const game = boot(quest, a, 2, 'cars');
    try {
      await waitFor(() => !game.d.querySelector('#eq-q').disabled);
      game.d.querySelector('#eq-q').click();
      game.d.querySelector(`.keypad-key[data-digit="${answer}"]`).click();
      game.d.querySelector('.keypad-key[data-digit="ok"]').click();
      await waitFor(() => game.d.body.dataset.phase === 'complete');
      assert.deepEqual(game.observations.map(stage => stage.state), states);
      assert(!game.d.querySelector('.quantity-annotations'));
      assert.deepEqual(game.errors, []);
    } finally { game.close(); }
  }
  console.log('Quantity annotations: real quest wiring, reversible stages, identity conservation and cleanup verified.');
})().catch(error => { console.error(error); process.exitCode = 1; });
