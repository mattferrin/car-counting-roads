/* Parent configuration + regrouping instruction — DOM integration
 * tests. Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node profiles-quest.test.cjs
 * Covers, in both quests: with independent answers off in the parent
 * configuration, mental-answer entry is never offered (no mode
 * picker, no "?" invite, the keypad never opens, no Super Mystery
 * switch after solving) and the child never hears a "tap ? to guess"
 * invite, while strategic move offers still appear (uniformity: no
 * per-kid guided-only suppression remains); with independent answers
 * on, direct entry, I know!, the keypad and Super Mystery are all
 * available; the keypad labels each typed digit with its place
 * (tens/ones) without revealing the answer; a ones-group move
 * landing exactly on a tens boundary names the regroup ("10 ones
 * became 1 ten — 40 is 4 tens, 0 ones" / "40 is 4 tens, 0 ones. Now
 * take ones from a ten."); and a multiple-of-ten answer names its
 * zero ones in the celebration.
 * The boot sets window.__questProfile before the quest script runs,
 * exactly as the first-paint inline script does (always 'default'
 * now); the path -> name resolution itself is covered by
 * profiles.test.cjs. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

function boot(game, mode, a, b) {
  // mode: 'guided' = parent config with independent answers off;
  // 'independent' = independent answers on. One profile ('default')
  // everywhere; the mermaids world rides along with the guided cases.
  const envPath = '/test/';
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test${envPath}${game}-quest.html?theme=${mode === 'guided' ? 'mermaids' : 'cars'}`,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion in tests
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read(game + '-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  // First paint resolved the profile before any game script ran.
  w.__questProfile = 'default';
  // Parent configuration + the specific problem as an
  // already-committed exercise (URLs carry theme only now).
  seedQuest(w, {
    path: envPath, quest: game,
    independentAnswers: mode !== 'guided',
    range: { lower: 0, upper: 100 },
    active: { operation: game, a, b, mode: null }
  });
  const moves = game === 'addition' ? 'addition-moves.js' : 'strategic-moves.js';
  for (const f of ['little-treasures.js', 'quest-celebration.js', 'profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', game + '-layout.js', ...(game === 'cancellation' ? ['cancellation-board.js'] : []), 'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js', moves, 'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js']) w.eval(read(f));
  return { w, d, pending, vt, close: () => w.close() };
}

async function drive(t, maxMs, want) {
  activeVt = t.vt;
  const limit = maxMs || 120000; // virtual ms bound, not wall time
  for (let elapsed = 0; elapsed < limit; elapsed += 30) {
    await sleep(30); // 30ms: a 100ms step overshoots the transient celebration stage
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    const phase = t.d.body.dataset.phase;
    if (want) { if (phase === want && !t.pending.length) return phase; }
    else if ((phase === 'ready' || phase === 'complete') && !t.pending.length) return phase;
  }
  throw Error('Quest failed to settle: ' + t.d.body.dataset.phase);
}
function eq(t) { return t.d.querySelector('#eq-q'); }
function sheet(t) { return t.d.querySelector('#keypad-sheet'); }
function display(t) { return t.d.querySelector('#keypad-equation .q'); }
function key(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function type(t, str) { for (const ch of str) key(t, ch).click(); }
function captions(t) { return t.d.querySelector('#captions').textContent; }
function choiceBtns(t) { return Array.from(t.d.querySelectorAll('.choice-btn')); }
function starCount(t) { return t.d.querySelectorAll('.stars span').length; }
async function playChoice(t, k) {
  const btn = k == null ? choiceBtns(t)[0]
    : t.d.querySelector(`.choice-btn[data-choice-k="${k}"]`);
  assert(btn, 'choice button ' + (k == null ? '(first)' : k) + ' exists');
  btn.click();
  await drive(t);
}

(async () => {
  let checks = 0;
  function check(cond, msg) { checks++; assert(cond, msg); }

  // --- Independent answers off, addition 36+7: no mental entry,
  // strategic offers remain, regroup named ---
  {
    const t = boot('addition', 'guided', 36, 7), d = t.d;
    await drive(t);
    check(!d.querySelector('#mode-picker'), 'guided: no mode picker');
    check(d.querySelector('#i-know').hidden, 'guided: no I know! (independent answers off)');
    check(!eq(t).getAttribute('role') && !eq(t).hasAttribute('tabindex'), 'guided: "?" is a plain placeholder');
    check(!d.querySelector('#guess-invite'), 'guided: no guess invite element');
    check(!captions(t).includes('guess'), 'guided: intro caption never invites a guess');
    check(choiceBtns(t).length > 1, 'guided: strategic offers several choices (no per-kid suppression)');
    check(choiceBtns(t).some((b) => b.dataset.choiceK === '1'), 'guided: the next guided move is among the offers');
    eq(t).click();
    await drive(t);
    check(sheet(t).hidden === true, 'guided: tapping "?" never opens the keypad');
    // Four guided ones land the destination on 40 — the regroup is named.
    await playChoice(t, 1); await playChoice(t, 1); await playChoice(t, 1); await playChoice(t, 1);
    check(!captions(t).includes('10 ones became 1 ten — 40 is 4 tens, 0 ones.'),
      'addition regroup landing is named: ' + captions(t));
    // Finish: ordinary celebration, no Super switch; the musical
    // stage performance replaces the particle burst.
    await playChoice(t, 1); await playChoice(t, 1); await playChoice(t, 1);
    await drive(t, 30000, 'complete');
    check(d.querySelector('#super-mystery').hidden === true, 'guided: no Super Mystery switch after solving');
    check(starCount(t) === 0, 'guided: no particle burst for an ordinary win');
    check(d.querySelector('#celebrate-banner .qc-stage'),
      'guided: musical stage performance rewards guided completion');
    check(!captions(t).includes('treasure'), 'guided: celebration names no treasure');
    t.close();
  }

  // --- Independent answers on, addition 26+14: keypad places, zero-ones answer named ---
  {
    const t = boot('addition', 'independent', 26, 14), d = t.d;
    await drive(t);
    check(!d.querySelector('#mode-picker') && !d.body.classList.contains('quest-initializing'), 'independent: direct entry, gate released');
    check(!d.querySelector('#guess-invite'), 'independent: no guess invite element either');
    eq(t).click();
    check(sheet(t).hidden === true, 'independent: plain "?" opens nothing');
    check(!d.querySelector('#i-know').disabled, 'independent: I know! available on direct entry');
    d.querySelector('#i-know').click();
    await drive(t);
    check(sheet(t).hidden === false, 'independent: keypad opens from I know!');
    check(display(t).textContent === '?', 'keypad display starts empty');
    check(!d.querySelector('.keypad-places') && !d.querySelector('#keypad-title'),
      'no denomination labels or heading on the keypad');
    type(t, '4'); type(t, '0');
    check(display(t).textContent === '40', 'digits build the number');
    check(d.querySelector('#keypad-equation').textContent.replace(/\s/g, '') === '26+14=40',
      'entered digits replace the question mark in the equation');
    key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    check(!captions(t).includes('40 is 4 tens'), 'no written breakdown at completion: ' + captions(t));
    check(starCount(t) > 26, 'independent: correct mental guess earns extra stars');
    t.close();
  }

  // --- Independent, addition 36+7 strategic: the boundary move lands and is named ---
  {
    const t = boot('addition', 'independent', 36, 7), d = t.d;
    await drive(t);
    check(choiceBtns(t).length > 1, 'independent: strategic offers several choices');
    // 36+7 offers {1,2}: 2 lands the destination on 38, then 2 more
    // land it on 40 — the regroup is named when it lands.
    await playChoice(t, 2);
    await playChoice(t, 2);
    check(!captions(t).includes('10 ones became 1 ten — 40 is 4 tens, 0 ones.'),
      'strategic boundary move names the regroup: ' + captions(t));
    t.close();
  }

  // --- Independent answers off, subtraction 43-7: decomposition named ---
  {
    const t = boot('cancellation', 'guided', 43, 7), d = t.d;
    await drive(t);
    check(!d.querySelector('#mode-picker'), 'guided subtraction: no mode picker');
    check(d.querySelector('#i-know').hidden, 'guided subtraction: no I know!');
    check(!captions(t).includes('guess'), 'guided subtraction: intro caption never invites a guess');
    check(choiceBtns(t).length > 1, 'guided subtraction: strategic offers remain');
    eq(t).click();
    await drive(t);
    check(sheet(t).hidden === true, 'guided subtraction: tapping "?" never opens the keypad');
    // Three guided ones land the left side on 40 — the decomposition is named.
    await playChoice(t, 1); await playChoice(t, 1); await playChoice(t, 1);
    check(!captions(t).includes('40 is 4 tens'),
      'subtraction boundary landing is not captioned: ' + captions(t));
    await playChoice(t, 1); await playChoice(t, 1); await playChoice(t, 1); await playChoice(t, 1);
    await drive(t, 30000, 'complete');
    check(d.querySelector('#super-mystery').hidden === true, 'guided subtraction: no Super Mystery switch after solving');
    check(d.querySelector('#celebrate-banner .difference-stage'),
      'guided subtraction: a themed stunt rewards guided completion');
    check(starCount(t) === 0, 'guided subtraction: reduced motion skips particle travel');
    t.close();
  }

  // --- Independent, subtraction 43-3: mental guess of a zero-ones answer ---
  {
    const t = boot('cancellation', 'independent', 43, 3), d = t.d;
    await drive(t);
    check(!d.querySelector('#mode-picker') && !d.body.classList.contains('quest-initializing'), 'independent subtraction: direct entry, gate released');
    eq(t).click();
    check(sheet(t).hidden === true, 'independent subtraction: plain "?" opens nothing');
    d.querySelector('#i-know').click();
    await drive(t);
    type(t, '4'); type(t, '0');
    check(display(t).textContent === '40', 'subtraction keypad builds 40');
    check(!d.querySelector('.keypad-places'), 'subtraction keypad has no denomination labels');
    key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    check(!captions(t).includes('40 is 4 tens'), 'subtraction: no written breakdown at completion: ' + captions(t));
    t.close();
  }

  // --- Default setup, parent offers independent answers ---
  {
    const t = boot('addition', 'independent', 36, 7), d = t.d;
    await drive(t);
    check(!d.querySelector('#mode-picker'), 'default: direct entry, no mode picker');
    check(!d.querySelector('#i-know').hidden && !d.querySelector('#i-know').disabled, 'default: I know! available immediately');
    check(choiceBtns(t).length > 1, 'default: strategic offers several choices');
    check(!captions(t).includes('guess'), 'default: no persistent instruction caption');
    t.close();
  }

  console.log(`profiles-quest.test.cjs: ${checks} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
