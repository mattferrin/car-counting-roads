'use strict';
/* Solve clarity: the two solving routes are named where they live.
 * The equation box holds only the equation; beneath it, in one
 * action line above the move buttons, "I know!" opens the
 * existing keypad and "Any tap is good." invites the first tap.
 * Guided-only omits I know!. The reassurance does NOT retire
 * after the first successful move (Matt, 2026-12-27 22:53: it
 * is a truth, not an instruction — the hide-after-tap rule is
 * for instruction wording like "Tap to move"); it stays while
 * the action line shows and leaves only with the line. I know!
 * is hidden — never merely disabled — whenever it cannot be
 * used (keypad open, locks, structurally absent routes like
 * hidden objects or solved). Both operations share the
 * contract. (This header previously pinned the #186
 * retire-after-first-move behaviour; that pin was changed by
 * the same correction.) */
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
    text: d.querySelector('#route-text'),
    q: d.querySelector('#eq-q')
  };
}

/* Stylesheet pins for the action line's geometry (Matt,
 * 2026-12-27 polish): the invitation shares the pill's text
 * baseline (baseline alignment, not centred line boxes, and
 * not padding tuned by eye); standing alone it keeps its
 * centred seat; and the move buttons get a real gap below
 * the line, partly reclaimed from the line's old top margin.
 * Rendered values are verified in a real browser at build
 * time; these pins keep the declarations from drifting. */
function pinRouteCss() {
  const css = fs.readFileSync(path.join(__dirname, 'solve-clarity.css'), 'utf8');
  const stepBlock = css.match(/\.route-step \{([^}]*)\}/)[1];
  assert(stepBlock.includes('align-items: baseline;'),
    'route-step: invitation and pill share one text baseline');
  assert(!stepBlock.includes('align-items: center'),
    'route-step: no centre alignment of the two texts');
  assert(stepBlock.includes('margin-top: 0;'),
    'route-step: top margin reclaimed for the gap below');
  assert(css.includes('.route-step:not(:has(.i-know:not([hidden]))) .route-text'),
    'route-step: lone invitation keeps its centred seat');
  assert(css.includes('.page:has(.route-step:not([hidden])) .choice-row { margin-top: 15px; }'),
    'choice-row: 15px breathing room below the action line');
  assert(css.includes('.page:has(.route-step:not([hidden])) .eqbar:has(#eq-q) { margin-bottom: 9px; }'),
    'eqbar: 9px clear above the pill (round 2 gave the round-1 reclaim back), ID-bearing selector that actually wins');
  // Round 2: the invitation's frost — present, blurred,
  // feathered, and never button-like (no border, no shadow).
  const frostBlock = css.match(/\.route-step \.route-text::before \{([^}]*)\}/)[1];
  assert(frostBlock.includes('background: rgba(255, 255, 255, .5);'),
    'frost: translucent white patch behind the invitation');
  assert(frostBlock.includes('backdrop-filter: blur(5px);'),
    'frost: backdrop blur softens the road art behind the words');
  assert(frostBlock.includes('mask-image: radial-gradient(closest-side, #000 52%, transparent 100%);'),
    'frost: edges feathered away by a radial mask — no outline, no silhouette');
  assert(!frostBlock.includes('border:') && !frostBlock.includes('box-shadow'),
    'frost: no border and no shadow/ledge — it cannot read as a button');
  // Round 2: the equation centred in its card during play,
  // guarded away from the completed/review composition.
  assert(css.includes('.page:not(:has(#celebrate-banner.show)) .eqbar .equation'),
    'equation: play-state centring is guarded from the celebration composition');
  assert(css.includes('justify-content: center;'),
    'equation: centred horizontally in its card during play');
  assert(css.includes('.page:not(:has(#celebrate-banner.show)) .eqbar { padding-bottom: 10px; }'),
    'equation: vertical centre by construction (bottom padding equals top)');
  console.log('solve-clarity geometry: 13 checks passed');
}
pinRouteCss();

(async () => {
  let checks = 0;
  for (const [op, a, b, answer] of [['addition', 47, 26, 73], ['cancellation', 84, 27, 57]]) {
    // Independent: direct normal entry, both routes.
    {
      const t = boot(op, a, b, true), d = t.w.document;
      await settle(t);
      let r = routes(d);
      assert(r.know && r.step && r.text, op + ': route elements exist');
      assert.equal(r.know.textContent.trim(), 'I know!');
      assert.equal(r.text.textContent.trim(), 'Any tap is good.',
        op + ': invitation text is exact');
      assert(!r.step.textContent.includes('Tap to move'),
        op + ': old step label is gone');
      // DOM order: equation area, then the action line, then choices.
      const order = [d.querySelector('.eqbar'), r.step, d.querySelector('#choice-row')];
      assert(order[0].compareDocumentPosition(order[1]) & 4, op + ': route after equation');
      assert(order[1].compareDocumentPosition(order[2]) & 4, op + ': route before choices');
      // The equation box holds only the equation: I know! lives in
      // the action line, outside the box.
      assert(!d.querySelector('.eqbar #i-know'), op + ': I know! not in equation box');
      assert(!d.querySelector('.eqbar .equation button'), op + ': equation box holds no button');
      assert.equal(r.know.parentElement, r.step, op + ': I know! sits in the action line');
      assert.equal(r.text.parentElement, r.step, op + ': invitation sits in the action line');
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
      assert(!r.step.hidden && !r.text.hidden, op + ': action line with invitation shown');
      assert(!r.q.getAttribute('role') && !r.q.hasAttribute('tabindex'), op + ': ? is a plain placeholder');
      r.q.click(); await flush();
      assert(d.querySelector('#keypad-sheet').hidden, op + ': tapping ? does nothing');
      checks++;
      // I know! opens the existing keypad; clone carries no button.
      r.know.click(); await flush();
      assert(!d.querySelector('#keypad-sheet').hidden, op + ': keypad opens from I know!');
      assert(!d.querySelector('#keypad-equation .i-know'), op + ': keypad clone has no I know!');
      assert(!r.step.hidden, op + ': step label stays put while keypad open');
      // Hide, don't disable: while the keypad is open the button
      // cannot be used, so it is hidden outright — not left on
      // screen faded/disabled. The invitation stays (no move yet).
      assert(r.know.hidden, op + ': I know! hidden while keypad open, not disabled-looking');
      assert(!r.text.hidden, op + ': invitation stays while keypad open');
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
      assert.equal(d.querySelector('.keypad-key[data-digit="ok"]').hidden, true,
        op + ': OK hidden until new digits (submit-visibility)');
      assert.equal(d.querySelector('.keypad-key[data-digit="ok"]').disabled, false,
        op + ': OK is never disabled');
      r = routes(d);
      assert(!r.step.hidden && !r.text.hidden, op + ': step route still named');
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
      // The first successful move does NOT retire the
      // reassurance: it remains true for the whole exercise
      // (Matt, 2026-12-27 22:53, superseding the #186 pin that
      // asserted it gone here). The action line stays and
      // I know! returns usable.
      r = routes(d);
      assert(!r.text.hidden, op + ': reassurance stays after the first move');
      assert.equal(r.text.textContent.trim(), 'Any tap is good.',
        op + ': reassurance text still painted after the first move');
      assert(!r.step.hidden, op + ': action line stays after the first move');
      assert(!r.know.hidden && !r.know.disabled, op + ': I know! usable after the first move');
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
    // Guided-only: the invitation only, no I know!.
    {
      const t = boot(op, a, b, false), d = t.w.document;
      await settle(t);
      let r = routes(d);
      assert(r.know.hidden, op + ' guided: no I know!');
      assert(!r.step.hidden && !r.text.hidden, op + ' guided: Any tap is good without I know!');
      assert(!r.q.getAttribute('role') && !r.q.hasAttribute('tabindex'), op + ' guided: ? is a plain placeholder');
      // Guided first move does not retire the reassurance
      // either; the line itself stays put so nothing beneath
      // it jumps.
      d.querySelector('.choice-btn').click();
      await settle(t);
      r = routes(d);
      assert(!r.text.hidden, op + ' guided: reassurance stays after the first move');
      assert(!r.step.hidden, op + ' guided: action line stays after the first move');
      assert(r.know.hidden, op + ' guided: still no I know! after the move');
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
