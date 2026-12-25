'use strict';
/* Solve clarity: the two solving routes are named where they live.
 * "I know!" in the equation area opens the existing keypad;
 * "or / Tap to move" sits beneath the equation above the move
 * buttons. Guided-only omits I know!/or. A wrong independent
 * answer keeps the dialog, treasures and route labels in place;
 * structurally
 * absent routes (hidden objects, solved) show no
 * invitation. Both operations share the contract. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const SCRIPTS = {
  addition: ['profiles.js', 'quest-range.js', 'addition-engine.js',
    'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js',
    'prediction-engine.js', 'addition-moves.js', 'quest-geometry.js',
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js',
    'quest-songs.js', 'quest-audio.js', 'road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js'],
  cancellation: ['profiles.js', 'quest-range.js', 'addition-engine.js',
    'cancellation-engine.js', 'cancellation-layout.js', 'theme-switch.js',
    'prediction-engine.js', 'strategic-moves.js', 'quest-geometry.js',
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js',
    'quest-songs.js', 'quest-audio.js', 'cancellation-board.js', 'road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','cancellation-quest.js']
};

function boot(op, a, b, independent, mode) {
  const file = op === 'addition' ? 'addition-quest.html' : 'cancellation-quest.html';
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, file), 'utf8'), {
    url: 'https://example.org/test/' + file + '?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, pending = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w.document, 'hidden', { value: false });
  w.matchMedia = () => ({ matches: true }); // reduced motion: fast settles
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  w.__questProfile = 'default';
  try { w.localStorage.setItem('cp-sound', 'off'); } catch (e) {}
  seedQuest(w, { path: '/test/', quest: op, range: { lower: 0, upper: 100 },
    independentAnswers: independent,
    active: { operation: op, a, b, mode: mode || null } });
  for (const name of SCRIPTS[op]) {
    w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  }
  return { w, pending, vt, close: () => dom.window.close() };
}
async function settle(t) {
  for (let i = 0; i < 4000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush();
    const u = t.pending.shift(); if (u && u.onend) u.onend();
    await t.vt.advance(50);
  }
  await flush();
}
function routes(d) {
  return {
    know: d.querySelector('#i-know'),
    step: d.querySelector('#route-step'),
    or: d.querySelector('#route-or'),
    q: d.querySelector('#eq-q')
  };
}

(async () => {
  let checks = 0;
  for (const [op, a, b, answer] of [['addition', 47, 26, 73], ['cancellation', 84, 27, 57]]) {
    // Independent: direct normal entry, both routes.
    {
      const t = boot(op, a, b, true), d = t.w.document;
      await settle(t);
      let r = routes(d);
      assert(r.know && r.step && r.or, op + ': route elements exist');
      assert.equal(r.know.textContent.trim(), 'I know!');
      assert.match(r.step.textContent, /or\s*Tap to move/);
      // DOM order: equation area, then route label, then choices.
      const order = [d.querySelector('.eqbar'), r.step, d.querySelector('#choice-row')];
      assert(order[0].compareDocumentPosition(order[1]) & 4, op + ': route after equation');
      assert(order[1].compareDocumentPosition(order[2]) & 4, op + ': route before choices');
      assert(d.querySelector('.eqbar .equation #i-know'), op + ': I know! in equation area');
      // Journey order: reward row (JS) -> pattern strip -> banner
      // home -> equation -> route -> choices -> objects.
      const journey = d.querySelector('.journey-region');
      assert(journey, op + ': journey region exists');
      assert(journey.querySelector('#quest-pattern-strip'), op + ': pattern strip in journey');
      assert(journey.querySelector('[data-quest-banner-home] > #celebrate-banner'),
        op + ': banner home in journey');
      const reward = d.querySelector('.reward-row');
      if (reward) assert(reward.compareDocumentPosition(journey) & 4,
        op + ': reward row above journey region');
      assert(journey.compareDocumentPosition(d.querySelector('.eqbar')) & 4,
        op + ': journey above equation');
      assert.equal(d.querySelector('#mode-picker'), null, op + ': no mode picker');
      assert(!d.body.classList.contains('quest-initializing'), op + ': initial gate released');
      r = routes(d);
      assert(!r.know.hidden && !r.know.disabled, op + ': I know! shown and enabled');
      assert(!r.step.hidden && !r.or.hidden, op + ': or / Tap to move shown');
      assert(!r.q.getAttribute('role') && !r.q.hasAttribute('tabindex'), op + ': ? is a plain placeholder');
      r.q.click(); await flush();
      assert(d.querySelector('#keypad-sheet').hidden, op + ': tapping ? does nothing');
      checks++;
      // I know! opens the existing keypad; clone carries no button.
      r.know.click(); await flush();
      assert(!d.querySelector('#keypad-sheet').hidden, op + ': keypad opens from I know!');
      assert(!d.querySelector('#keypad-equation .i-know'), op + ': keypad clone has no I know!');
      assert(!r.step.hidden, op + ': step label stays put while keypad open');
      // Wrong guess: dialog, phrase, treasures and routes stay put;
      // no lock — Back returns to a live I know!.
      for (const ch of '11') d.querySelector(`.keypad-key[data-digit="${ch}"]`).click();
      d.querySelector('.keypad-key[data-digit="ok"]').click();
      await flush();
      assert(!d.querySelector('#keypad-sheet').hidden,
        op + ': wrong guess keeps the keypad open');
      assert.equal(d.querySelector('#keypad-feedback').textContent,
        'Try again. Two more tries.', op + ': exact remaining-tries phrase');
      assert.deepEqual(
        [...d.querySelectorAll('.attempt-treasure')]
          .map(el => el.classList.contains('dimmed')),
        [false, false, true], op + ': rightmost treasure dims');
      assert.equal(d.querySelector('#keypad-equation .q').textContent, '?',
        op + ': incorrect submission clears the answer');
      assert.equal(d.querySelector('.keypad-key[data-digit="ok"]').disabled, true,
        op + ': OK disabled until new digits');
      r = routes(d);
      assert(!r.step.hidden && !r.or.hidden, op + ': step route still named');
      checks++;
      d.querySelector('#keypad-close').click();
      await flush();
      r = routes(d);
      assert(!r.know.hidden && !r.know.disabled,
        op + ': I know! is live after a wrong guess, no lock');
      assert.match(r.know.getAttribute('aria-label'), /Enter your answer/);
      // An ordinary move neither replenishes nor dims the treasures.
      d.querySelector('.choice-btn').click();
      await settle(t);
      r.know.click(); await flush();
      assert.deepEqual(
        [...d.querySelectorAll('.attempt-treasure')]
          .map(el => el.classList.contains('dimmed')),
        [false, false, true], op + ': move does not replenish tries');
      assert.equal(d.querySelector('#keypad-equation .q').textContent, '?',
        op + ': move does not resurrect the wrong answer');
      checks++;
      t.close();
    }
    // Guided-only: Tap to move only, no I know!, no or.
    {
      const t = boot(op, a, b, false), d = t.w.document;
      await settle(t);
      const r = routes(d);
      assert(r.know.hidden, op + ' guided: no I know!');
      assert(!r.step.hidden && r.or.hidden, op + ' guided: Tap to move without or');
      assert(!r.q.getAttribute('role') && !r.q.hasAttribute('tabindex'), op + ' guided: ? is a plain placeholder');
      checks++;
      t.close();
    }
    // Hidden objects: no ordinary route invitations.
    {
      const t = boot(op, a, b, true, 'super'), d = t.w.document;
      await settle(t);
      const r = routes(d);
      assert(r.know.hidden && r.step.hidden, op + ' hidden: no ordinary invitations');
      assert(!d.querySelector('#super-peek').hidden, op + ' hidden: peek UI owns the moment');
      checks++;
      t.close();
    }
    // Correct guess: invitations retire while moves check it, and
    // stay retired at completion.
    {
      const t = boot(op, a, b, true), d = t.w.document;
      await settle(t);
      routes(d).know.click(); await flush();
      for (const ch of String(answer)) d.querySelector(`.keypad-key[data-digit="${ch}"]`).click();
      d.querySelector('.keypad-key[data-digit="ok"]').click();
      await flush();
      assert(!d.querySelector('#keypad-sheet').hidden,
        op + ': correct guess converges treasures in the dialog first');
      await t.vt.advance(300); await flush();
      let r = routes(d);
      assert(r.know.hidden && r.step.hidden, op + ': correct guess retires invitations');
      for (let i = 0; i < 4000 && d.body.dataset.phase !== 'complete'; i++) {
        await flush();
        const u = t.pending.shift(); if (u && u.onend) u.onend();
        await t.vt.advance(100);
      }
      await settle(t);
      r = routes(d);
      assert(r.know.hidden && r.step.hidden, op + ': solved shows no solving prompts');
      assert.equal(d.querySelector('#eq-q').textContent, String(answer));
      checks++;
      t.close();
    }
  }
  console.log('solve-clarity: ' + checks + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });
