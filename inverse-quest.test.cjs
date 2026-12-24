const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const source = readFileSync('inverse-quest.js', 'utf8');

function setup(path) {
  const {window} = new JSDOM(readFileSync(path.includes('addition') ? 'addition-quest.html' : 'cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only'
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  window.eval(source);
  return window;
}

async function verify(add, second, moves) {
  const op = add ? 'addition' : 'cancellation';
  const route = '/' + op + '-quest.html?inverse=' + (add ? 'add' : 'sub');
  const production = setup(route);
  assert.equal(production.InverseQuest.preview, false);
  production.close();
  const w = setup('/test' + route);
  const doc = w.document;
  assert.equal(w.InverseQuest.preview, true);
  const a = add ? 10 : 13;
  const view = w.InverseQuest.mount({a, b:3, operation:op, inverse:second ? 2 : 1},
    {leftSym:'car-blue', rightSym:'car-gold'}, () => true, doc.querySelector('#choice-row'));
  const lane = doc.querySelector(second ? '[data-stage="2"]' : '[data-stage="1"]');
  let left = a, right = 3;
  function check() {
    for (const [side, value] of [['left', left], ['right', right]]) {
      assert.equal(doc.querySelectorAll('[data-slot^="' + side + '"]:not(.iv-empty)').length, value);
      assert.equal(view.term(side).textContent, String(value));
    }
    assert.equal(lane.querySelectorAll('.iv-fixed').length, 4 - right);
    for (const term of lane.querySelectorAll('.iv-fixed')) assert.equal(term.textContent, '?');
  }
  check();
  for (const amount of moves) {
    const plan = w.CountingPlan.plan({operation:add ? 'addition' : 'subtraction',
      left, right, destSide:'left', amount});
    for (const beat of plan.beats) {
      view.beat(beat);
      // Count from clip start through landing. For an arrival the
      // moving car must carry the new unit until its slot takes over.
      view.highlight('left');
      const spoken = beat.after.left;
      const lit = () => doc.querySelectorAll('.iv-car.speaking').length;
      assert.equal(lit(), spoken, 'spoken quantity at departure');
      assert.equal(doc.querySelectorAll('.iv-empty.speaking').length, 0);
      assert.equal(doc.querySelectorAll('.iv-car.speaking:not([data-slot])').length, add ? 1 : 0);
      const interrupted = moves.length === 3;
      const clear = () => doc.querySelectorAll('.speaking').forEach(n => n.classList.remove('speaking'));
      if (interrupted) clear();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(lit(), interrupted ? 0 : spoken, 'landing respects current speech');
      assert.equal(doc.querySelectorAll('[data-slot^="left"].speaking').length, lit());
      clear();
      view.highlight('right');
      assert.equal(lit(), beat.after.right);
      clear();
      left += add ? 1 : -1;
      right--;
      check();
    }
  }
  view.complete();
  assert.equal(doc.querySelectorAll('.iv-compare .iv-row').length, second ? 8 : 0);
  if (second) {
    const rows = [...doc.querySelectorAll('.iv-compare .iv-row')];
    doc.querySelector('.iv-replay').click();
    assert.equal(doc.querySelectorAll('.iv-medal.earned').length, 2);
    assert.ok(rows.every(line => line.isConnected));
    for (const line of rows) {
      const [x, sign, y, , z] = [...line.children].map(t => t.textContent);
      assert.equal(+x, +y + +z);
      assert.ok(['−', '='].includes(sign));
    }
  } else {
    const retained = [...doc.querySelectorAll('.iv-row, [data-slot]')];
    await view.restore();
    assert.equal(doc.querySelectorAll('.iv-return').length, 3);
    assert.equal(doc.querySelectorAll('.iv-row').length, 4);
    view.advance({a:left, b:3, operation:add ? 'cancellation' : 'addition', inverse:2});
    assert.ok(retained.every(node => node.isConnected));
    assert.equal(doc.querySelectorAll('.iv-row').length, 5);
    assert.equal(doc.querySelectorAll('.iv-medal.earned').length, 1);
    assert.equal(doc.querySelector('.iv-live').textContent, add ? '13−3=?' : '?=3+10');
    for (const term of lane.querySelectorAll('.iv-fixed')) assert.equal(term.textContent, String(left));
  }
  view.remove();
  assert.equal(doc.querySelector('.iv-board'), null);
  w.close();
}

(async () => {
  for (const add of [false,true]) for (const second of [false,true]) {
    for (const moves of [[3],[1,2],[2,1],[1,1,1]]) await verify(add,second,moves);
  }
  console.log('Inverse Solve passed all 16 order, stage and move partition cases.');
})().catch(error => {console.error(error); process.exitCode = 1;});
