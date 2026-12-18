/* Learning profiles + regrouping instruction — DOM integration tests.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node profiles-quest.test.cjs
 * Covers, in both quests: the aliya profile never offers mental-answer
 * entry (no mode picker, no "?" invite, the keypad never opens, no
 * Super Mystery switch after solving, musical stage celebration),
 * plays guided only (one choice button even where strategic would offer
 * several), and never hears a "tap ? to guess" invite; the ayan
 * profile keeps the picker, the "?", the keypad and Super Mystery;
 * the default profile with independent answers offered by the
 * parent keeps the picker/keypad; the
 * keypad labels each typed digit with its place (tens/ones) without
 * revealing the answer; a ones-group move landing exactly on a tens
 * boundary names the regroup ("10 ones became 1 ten — 40 is 4 tens,
 * 0 ones" / "40 is 4 tens, 0 ones. Now take ones from a ten."); and a
 * multiple-of-ten answer names its zero ones in the celebration.
 * The boot sets window.__questProfile before the quest script runs,
 * exactly as the first-paint inline script does; the path -> name
 * resolution itself is covered by profiles.test.cjs. */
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

function boot(game, profile, a, b) {
  const envPath = profile === 'aliya' ? '/aliya/' : profile === 'ayan' ? '/ayan/' : '/test/';
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test${envPath}${game}-quest.html?theme=${profile === 'aliya' ? 'mermaids' : 'cars'}`,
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
  w.__questProfile = profile || 'default';
  // Parent configuration + the specific problem as an
  // already-committed exercise (URLs carry theme only now).
  seedQuest(w, {
    path: envPath, quest: game,
    independentAnswers: profile !== 'aliya',
    range: { lower: 0, upper: 100 },
    active: { operation: game, a, b, mode: null }
  });
  const moves = game === 'addition' ? 'addition-moves.js' : 'strategic-moves.js';
  for (const f of ['little-treasures.js', 'quest-celebration.js', 'profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', game + '-layout.js', ...(game === 'cancellation' ? ['cancellation-board.js'] : []), 'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js', moves, 'pattern-victories.js', 'quest-progression.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', game + '-quest.js']) w.eval(read(f));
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
function display(t) { return t.d.querySelector('#keypad-display'); }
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

  // --- Aliya, addition 36+7: no mental entry, guided only, regroup named ---
  {
    const t = boot('addition', 'aliya', 36, 7), d = t.d;
    await drive(t);
    check(d.querySelector('#mode-picker').hidden === true, 'aliya: no mode picker');
    check(!eq(t).classList.contains('predictable'), 'aliya: "?" is not tappable');
    check(eq(t).getAttribute('aria-label') === 'The answer goes here', 'aliya: "?" reads as a placeholder, not an invite');
    check(d.querySelector('#guess-invite').classList.contains('invite-hidden'), 'aliya: no guess invite pill');
    check(!captions(t).includes('guess'), 'aliya: intro caption never invites a guess');
    check(choiceBtns(t).length === 1, 'aliya: guided only — one choice button, not strategic offers');
    check(choiceBtns(t)[0].dataset.choiceK === '1', 'aliya: the one button is the next guided move');
    eq(t).click();
    await drive(t);
    check(sheet(t).hidden === true, 'aliya: tapping "?" never opens the keypad');
    // Four guided ones land the destination on 40 — the regroup is named.
    await playChoice(t); await playChoice(t); await playChoice(t); await playChoice(t);
    check(captions(t).includes('10 ones became 1 ten — 40 is 4 tens, 0 ones.'),
      'addition regroup landing is named: ' + captions(t));
    // Finish: ordinary celebration, no Super switch; the musical
    // stage performance replaces the particle burst.
    await playChoice(t); await playChoice(t); await playChoice(t);
    await drive(t, 30000, 'complete');
    check(d.querySelector('#super-mystery').hidden === true, 'aliya: no Super Mystery switch after solving');
    check(starCount(t) === 0, 'aliya: no particle burst for an ordinary win');
    check(d.querySelector('#celebrate-banner .qc-stage'),
      'aliya: musical stage performance rewards guided completion');
    check(!captions(t).includes('treasure'), 'aliya: celebration names no treasure');
    t.close();
  }

  // --- Ayan, addition 26+14: keypad places, zero-ones answer named ---
  {
    const t = boot('addition', 'ayan', 26, 14), d = t.d;
    await drive(t);
    check(d.querySelector('#mode-picker').hidden === false, 'ayan: mode picker offered');
    check(eq(t).classList.contains('predictable'), 'ayan: "?" is tappable');
    check(!d.querySelector('#guess-invite').classList.contains('invite-hidden'), 'ayan: guess invite pill shows');
    eq(t).click();
    await drive(t);
    check(sheet(t).hidden === false, 'ayan: keypad opens from the "?"');
    check(display(t).textContent === '?', 'keypad display starts empty');
    const places = () => Array.from(d.querySelectorAll('.keypad-places .keypad-place i')).map(n => n.textContent);
    check(JSON.stringify(places()) === JSON.stringify(['ones']), 'empty keypad shows one "ones" slot, revealing nothing');
    type(t, '4'); type(t, '0');
    check(display(t).textContent === '40', 'digits build the number');
    check(JSON.stringify(places()) === JSON.stringify(['tens', 'ones']),
      'typed 40 labels 4 = tens, 0 = ones: ' + JSON.stringify(places()));
    key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    check(captions(t).includes('40 is 4 tens, 0 ones.'), 'multiple-of-ten answer names its zero ones: ' + captions(t));
    check(starCount(t) > 26, 'ayan: correct mental guess earns extra stars');
    t.close();
  }

  // --- Ayan, addition 36+7 strategic: the boundary move lands and is named ---
  {
    const t = boot('addition', 'ayan', 36, 7), d = t.d;
    await drive(t);
    check(choiceBtns(t).length > 1, 'ayan: strategic offers several choices');
    // 36+7 offers {1,2}: 2 lands the destination on 38, then 2 more
    // land it on 40 — the regroup is named when it lands.
    await playChoice(t, 2);
    await playChoice(t, 2);
    check(captions(t).includes('10 ones became 1 ten — 40 is 4 tens, 0 ones.'),
      'strategic boundary move names the regroup: ' + captions(t));
    t.close();
  }

  // --- Aliya, subtraction 43-7: guided only, decomposition named ---
  {
    const t = boot('cancellation', 'aliya', 43, 7), d = t.d;
    await drive(t);
    check(d.querySelector('#mode-picker').hidden === true, 'aliya subtraction: no mode picker');
    check(!eq(t).classList.contains('predictable'), 'aliya subtraction: "?" is not tappable');
    check(!captions(t).includes('guess'), 'aliya subtraction: intro caption never invites a guess');
    check(choiceBtns(t).length === 1, 'aliya subtraction: guided only');
    eq(t).click();
    await drive(t);
    check(sheet(t).hidden === true, 'aliya subtraction: tapping "?" never opens the keypad');
    // Three guided ones land the left side on 40 — the decomposition is named.
    await playChoice(t); await playChoice(t); await playChoice(t);
    check(captions(t).includes('40 is 4 tens, 0 ones. Now take ones from a ten.'),
      'subtraction boundary landing names the decomposition: ' + captions(t));
    await playChoice(t); await playChoice(t); await playChoice(t); await playChoice(t);
    await drive(t, 30000, 'complete');
    check(d.querySelector('#super-mystery').hidden === true, 'aliya subtraction: no Super Mystery switch after solving');
    check(d.querySelector('#celebrate-banner .difference-stage'),
      'aliya subtraction: a themed stunt rewards guided completion');
    check(starCount(t) === 0, 'aliya subtraction: reduced motion skips particle travel');
    t.close();
  }

  // --- Ayan, subtraction 43-3: mental guess of a zero-ones answer ---
  {
    const t = boot('cancellation', 'ayan', 43, 3), d = t.d;
    await drive(t);
    check(d.querySelector('#mode-picker').hidden === false, 'ayan subtraction: mode picker offered');
    check(eq(t).classList.contains('predictable'), 'ayan subtraction: "?" is tappable');
    eq(t).click();
    await drive(t);
    type(t, '4'); type(t, '0');
    check(display(t).textContent === '40', 'subtraction keypad builds 40');
    const places = Array.from(d.querySelectorAll('.keypad-places .keypad-place i')).map(n => n.textContent);
    check(JSON.stringify(places) === JSON.stringify(['tens', 'ones']), 'subtraction keypad labels tens/ones');
    key(t, 'ok').click();
    await drive(t, 30000, 'complete');
    check(captions(t).includes('40 is 4 tens, 0 ones.'), 'subtraction zero-ones answer named: ' + captions(t));
    t.close();
  }

  // --- Default profile, parent offers independent answers ---
  {
    const t = boot('addition', null, 36, 7), d = t.d;
    await drive(t);
    check(d.querySelector('#mode-picker').hidden === false, 'default: mode picker offered');
    check(eq(t).classList.contains('predictable'), 'default: "?" is tappable');
    check(choiceBtns(t).length > 1, 'default: strategic offers several choices');
    check(captions(t).includes('guess'), 'default: intro caption invites a guess');
    t.close();
  }

  console.log(`profiles-quest.test.cjs: ${checks} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
