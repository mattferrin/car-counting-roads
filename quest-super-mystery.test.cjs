/* Super Mystery — DOM integration tests for both quests.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node quest-super-mystery.test.cjs
 * Parent configuration is seeded as a v2 config (guided + free,
 * independent answers on, single-operation pinning, a range covering
 * the problem — the migrated Easy/Medium/Big band where one covers
 * it); each specific problem is an already-committed active exercise
 * with mode null, which resumes directly as normal exactly as a
 * legacy committed exercise does, and URLs carry only the theme. The
 * strategic-moves modules are omitted, so play is guided one engine
 * move at a time, as this suite drives it. Power cadence is seeded
 * far away (dueIn) so no Power obligation interrupts a scenario.
 * Covers, in both games and both themes: the celebration banner
 * offers exactly one forward choice (Next) — since the
 * 2026-12-25 Pattern Rework, Super Mystery is a scheduler
 * rotation citizen (never a pattern choice): the pattern view
 * after a solve offers the palette and Next only, and the
 * rotation makes the next ordinary exercise a Super; starting
 * one hides every countable thing (objects, panel
 * numbers, tens/ones captions, next-move chip, landmark strips /
 * choice row) while
 * keeping the layout, and lands first on the promise
 * screen (the hide-eyes character's speech bubble "Don't look!"
 * fused in one unit above the big locked chest, one enlarged
 * white go button "Win a prize!" + arrow — no Back, and exactly
 * those two lines of text on the whole screen) in the SAME configured range;
 * tapping go opens the keypad, whose Super variant has no Back
 * at all: the locked chest sits in the card, looking is the
 * Peek button in Back's seat at the top of the card (eyes +
 * "Peek" only — Matt's 2026-12-28 revision, label without the period 2026-12-29), and the confirm
 * key promises the chest. The flow never leaks the answer; a locked treasure chest
 * waits in the peek banner while the child thinks; a correct guess
 * without peeking opens the big chest on screen — lid swings, gold
 * light, treasure bursts OUT of the chest — with its own sound, and
 * the chest fades before the auto-demo checks the guess (remaining
 * attempt treasures converge on the answer in the dialog first); a
 * wrong guess dims one treasure right-to-left, keeps the keypad,
 * clears the entered answer at once, speaks the exact phrase,
 * exhaustion emphasises Peek, and Peek removes I know!
 * until a successful move replenishes three same-type treasures;
 * peeking — the dialog's Peek button or the banner button — reveals the objects and
 * continues as an ordinary quest with every normal prediction reward
 * still available and no chest at all; an ordinary (non-super)
 * correct guess never opens the chest; theme switching while
 * hidden keeps the objects hidden; a zero-move problem solves
 * itself and the rotation still makes the NEXT problem a Super;
 * and the Play games are untouched. Direct
 * entry is normal, Treasure Chest starts from the scheduler's
 * rotation or a committed Super exercise, and the mode
 * never sticks: the single Next after a Super solve leads onward
 * in ordinary mode, and the banner offers no mode switch in
 * either direction.
 * A staged
 * super win — gold wash, bigger chest, second burst, spilled pile —
 * with the extra beats skipped in reduced motion, where the win stays
 * exactly the old 30-piece burst + 26-piece wave. First paint is a
 * static geometry-preserving gate: no picker or speculative shell
 * paints while quest scripts load, and init releases it only for
 * the resolved activity. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { seedQuest, seedParentConfig, installVirtualTime, seedRandom } = require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

// The migrated level bands; a problem no band covers (a zero operand)
// gets a plain range that covers it.
function rangeFor(a, b) {
  for (const range of [{ lower: 2, upper: 20 }, { lower: 10, upper: 50 }, { lower: 20, upper: 100 }]) {
    if (a >= range.lower && a <= range.upper && b >= range.lower && b <= range.upper) return range;
  }
  return { lower: 0, upper: Math.max(a, b) };
}

function boot(game, theme, a, b, range, opts) {
  opts = opts || {};
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test/test/${game}-quest.html?theme=${theme}`,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  const vt = installVirtualTime(w); activeVt = vt;
  if (opts.seed !== undefined) seedRandom(w, opts.seed);
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion in tests
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read(game + '-quest.css') + '\n' + read('quest-shared.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  w.__questProfile = 'default'; // the first-paint inline script's job
  seedQuest(w, {
    path: '/test/', quest: game, range: range || rangeFor(a, b),
    independentAnswers: opts.independentAnswers !== false,
    active: { operation: game, a, b, mode: opts.mode || null, assisted: !!opts.assisted }
  });
  if (opts.superSince !== undefined) {
    /* Rotation scenarios seed the cadence directly: superSince
     * ordinary wins already separate this session from its last
     * Super, so the next ordinary win can arm the rotation. */
    const key = 'counting-worlds:quest-profile:/test/:default';
    const seeded = JSON.parse(w.sessionStorage.getItem(key));
    seeded.superSince = opts.superSince;
    w.sessionStorage.setItem(key, JSON.stringify(seeded));
  }
  for (const f of ['little-treasures.js', 'profiles.js', 'quest-range.js',
    'addition-engine.js', 'cancellation-engine.js', game + '-layout.js',
    ...(game === 'cancellation' ? ['cancellation-board.js'] : []),
    'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js',
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'quest-celebration.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js',
    /* The page's seasonal stack, in its page order (2026-12-31):
     * the pattern palette's atomic-reveal gate settles on the
     * loader's marker, so a boot without the loader would leave
     * the palette waiting on a season that can never settle. */
    'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js']) w.eval(read(f));
  return { w, d, pending, vt, close: () => w.close() };
}

// Pump speech and real time until the game rests at ready/complete.
// A complete phase is only resting once the win presentation has
// been acknowledged and the banner buttons re-enable — until then
// New/Super Mystery are disabled and a click would do nothing.
async function drive(t, maxMs, want) {
  activeVt = t.vt;
  const limit = maxMs || 120000; // virtual ms bound, not wall time
  for (let elapsed = 0; elapsed < limit; elapsed += 100) {
    await sleep(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    const phase = t.d.body.dataset.phase;
    const review = t.d.querySelector('#review-next');
    const resting = phase === 'ready' ||
      (phase === 'complete' && (!t.d.querySelector('#new-mystery').disabled ||
        (review && !review.hidden && !review.disabled)));
    if (want) { if (phase === want && resting && !t.pending.length) return phase; }
    else if (resting && !t.pending.length) return phase;
  }
  throw Error('Quest failed to settle: ' + t.d.body.dataset.phase);
}
/* Explicit arithmetic-review transition: Next enters the
 * pattern-only view where stamp/Super choices become selectable. */
function advanceReview(t) {
  const r = t.d.querySelector('#review-next');
  if (r && !r.hidden && !r.disabled) { r.click(); return true; }
  return false;
}
function eq(t) { return t.d.querySelector('#eq-q'); }
function sheet(t) { return t.d.querySelector('#keypad-sheet'); }
function display(t) { return t.d.querySelector('#keypad-equation .q'); }
function key(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function type(t, str) { for (const ch of str) key(t, ch).click(); }
function guess(t, str) {
  if (sheet(t).hidden) t.d.querySelector('#i-know').click();
  type(t, str); key(t, 'ok').click();
}
function dimmed(t) {
  return [...t.d.querySelectorAll('.attempt-treasure')]
    .map(el => el.classList.contains('dimmed'));
}
function phrase(t) { return t.d.querySelector('#keypad-feedback').textContent; }
function treasureArt(t) {
  return [...t.d.querySelectorAll('.attempt-treasure')]
    .map(el => el.querySelector('use')?.getAttribute('href'));
}
function clearAndType(t, str) {
  while (display(t).textContent !== '?') key(t, 'back').click();
  type(t, str);
}
function starCount(t) { return t.d.querySelectorAll('.stars span').length; }
function promiseEl(t) { return t.d.querySelector('#super-promise'); }
/* A Super now lands on the promise screen first: assert the
 * whole promise state (chest painted, the hide-eyes badge fused
 * with its "Don't look!" speech bubble, the go button carrying
 * "Win a prize!" + arrow and no chest, exactly those two lines
 * of text on the whole screen, keypad still closed, no Back
 * anywhere on it), then tap go and assert the keypad opens as
 * the promise dismisses. */
async function dismissPromise(t) {
  assert.equal(promiseEl(t).hidden, false, 'the Super lands on the promise screen first');
  assert(t.d.querySelector('#super-promise-chest svg'), 'the locked chest fills the promise screen');
  assert(t.d.querySelector('#super-promise .super-promise-nolook-badge .super-promise-nolook-icon'),
    'the badge carries the hide-eyes sign');
  assert(t.d.querySelector('#super-promise .super-promise-nolook .super-promise-bubble'),
    'the speech bubble is fused in the same unit as the badge');
  assert.equal(t.d.querySelector('#super-promise .super-promise-bubble').textContent,
    "Don't look!", 'the bubble says the one rule');
  assert(t.d.querySelector('#super-promise-go .super-promise-go-label'),
    'the go button carries its words');
  assert.equal(t.d.querySelector('#super-promise-go .super-promise-go-label').textContent,
    'Win a prize!', 'the go button carries the payoff');
  assert(!t.d.querySelector('#super-promise-go .super-promise-go-icon'),
    'the go button no longer carries the chest');
  assert(t.d.querySelector('#super-promise-go .super-promise-arrow'),
    'the go button carries the arrow');
  /* Porcelain enrolment (2026-12-29): the rejected gold halo
   * is gone, and the go button is enrolled in harmony's shared
   * Porcelain ownership list so its tap tokens resolve to the
   * same solid raised/pressed ledges as the other game
   * buttons. The absence pins keep the halo from silently
   * returning; the ownership pin keeps the button from
   * silently dropping back to the weaker root ledge. */
  const sharedCss = read('quest-shared.css');
  const harmonyCss = read('mathachoo-harmony.css');
  assert(!sharedCss.includes('.super-promise-card::before'),
    'the rejected promise-card halo layer is absent');
  assert(!/\.super-promise-card::before\s*\{[^}]*radial-gradient/.test(sharedCss),
    'no radial halo rule remains on the promise card');
  assert(/body:has\(> \.page \.stacked-garages\) :is\([^)]*\.super-promise-go[^)]*\)/.test(harmonyCss),
    'the go button is enrolled in the shared Porcelain ownership list');
  assert(/body:has\(> \.page \.stacked-garages\) :is\([^)]*\.super-promise-go[^)]*\):active:not\(:disabled\)/.test(harmonyCss),
    'the go button is enrolled in the shared Porcelain pressed list');
  assert(/\.super-promise-go \{[^}]*background: #FFFFFF[^}]*box-shadow: var\(--tap-shadow\)/.test(sharedCss),
    'the go button keeps its white face and tap-token shadow declaration');
  const strings = [];
  const walker = t.d.createTreeWalker(promiseEl(t), t.w.NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const s = node.textContent.trim();
    if (s) strings.push(s);
  }
  assert.deepEqual(strings.sort(), ["Don't look!", 'Win a prize!'],
    'exactly the two approved lines of text on the promise screen');
  assert(!promiseEl(t).querySelector('#keypad-close, .keypad-close'),
    'no Back on the promise screen');
  assert.equal(sheet(t).hidden, true, 'the keypad waits behind the promise');
  t.d.querySelector('#super-promise-go').click();
  await tick();
  assert.equal(promiseEl(t).hidden, true, 'the promise dismisses on go');
  assert.equal(sheet(t).hidden, false, 'go opens the keypad');
}
function chestCount(t) { return t.d.querySelectorAll('.chest-burst span').length; }
function chestEl(t) { return t.d.querySelector('#super-chest'); }
function starText(t) { return [...t.d.querySelectorAll('.stars span use')].map(u => u.getAttribute('href')).join(' '); }
function vis(t, sel) {
  const n = t.d.querySelector(sel);
  return n ? t.w.getComputedStyle(n).visibility : 'missing';
}
// Play the current problem by hand until it is solved.
async function solveByHand(t) {
  for (let i = 0; i < 30; i++) {
    await drive(t);
    if (t.d.body.dataset.phase === 'complete') return;
    t.d.querySelector('.landmark, .choice-btn').click();
  }
  throw Error('hand play did not finish: ' + t.d.body.dataset.phase);
}
// Read the current problem off the equation and solve it.
function problem(t) {
  const a = Number(t.d.querySelector('#eq-a').textContent);
  const b = Number(t.d.querySelector('#eq-b').textContent);
  return { a, b };
}
function answerFor(game, p) { return game === 'addition' ? p.a + p.b : p.a - p.b; }
// Solve by hand, advance the review into the pattern view, and
// take the single Next — repeating through the rotation's
// cadence (Pattern Rework, 2026-12-25: at most four ordinary
// exercises separate two Supers) until the scheduler deals a
// Super Mystery. Super is never a pattern choice, and the
// banner never offers it.
async function startSuper(t, game) {
  for (let wins = 0; wins < 6; wins++) {
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', 'problem solves by hand first');
    advanceReview(t);
    const btn = t.d.querySelector('#super-mystery');
    assert(!btn || btn.hidden || btn.disabled,
      'Super Mystery is not offered as a pattern choice');
    assert(!btn || !btn.dataset.patternStamp,
      'the Super button carries no pattern stamp after the rework');
    t.d.querySelector('#new-mystery').click();
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'ready', 'next problem is ready');
    if (t.d.body.classList.contains('super-hidden')) {
      await dismissPromise(t);
      const p = problem(t);
      return { p, answer: answerFor(game, p) };
    }
  }
  assert.fail('the rotation never dealt a Super within six wins');
}

(async () => {
  let checks = 0;

  // --- One forward choice; Super is rotation, never a choice ---
  {
    const t = boot('addition', 'cars', 47, 26, null, { superSince: 3 }), d = t.d;
    await solveByHand(t);
    // The settled banner itself offers no Super Mystery and no
    // switch back: neither mode-switch button is actionable, and
    // the only live forward control is the review's Next.
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'Super Mystery is not actionable in the celebration banner');
    assert(d.querySelector('#normal-mystery').hidden || d.querySelector('#normal-mystery').disabled,
      'the Normal switch is not actionable in the celebration banner');
    advanceReview(t);
    const nm = d.querySelector('#new-mystery');
    const sm = d.querySelector('#super-mystery');
    assert(!nm.hidden && !nm.disabled, 'Next is offered in the pattern view');
    assert(sm.hidden || sm.disabled, 'Super Mystery is not offered in the pattern view');
    assert(!sm.dataset.patternStamp, 'the Super button carries no pattern stamp');
    assert(!nm.dataset.patternStamp, 'Next carries no pattern stamp either');
    assert(d.querySelector('#normal-mystery').hidden, 'no Normal switch beside the pattern view either');
    assert(d.querySelector('.pattern-play-choice'), 'the pattern palette is the pattern view content');
    assert(read('quest-shared.css').includes('.super-mystery'), 'super button is styled');
    assert(read('quest-shared.css').includes('#7b2fbe'), 'super button is purple, not the pink New Mystery');
    assert(read('quest-shared.css').includes('super-pulse'), 'super button has its own pulse');
    // The single Next starts the rotation's Super: hidden, and
    // landed on the promise screen — the keypad opens only
    // when the child taps go.
    nm.click();
    await drive(t);
    assert(d.body.classList.contains('super-hidden'), 'Next after a first win starts the rotation Super');
    await dismissPromise(t);
    checks++;
    t.close();
  }

  // --- Addition, cars: hidden, keypad open by itself, correct super guess ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    const { p, answer } = await startSuper(t, 'addition');
    assert(p.a >= 10 && p.a <= 50 && p.b >= 10 && p.b <= 50, `super draws from the same configured range (10–50, got ${p.a}+${p.b})`);
    assert(d.body.classList.contains('super-hidden'), 'body carries super-hidden');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden', 'cars are hidden');
    assert.equal(vis(t, '#left-num'), 'hidden', 'panel numbers are hidden');
    assert(!d.querySelector('#left-cap'), 'no tens/ones breakdown caption');
    assert.equal(vis(t, '.landmark-strip, .choice-row'), 'hidden', 'landmark strips / choice row are hidden');
    assert.equal(sheet(t).hidden, false, 'keypad is open after the promise');
    assert(!d.querySelector('#keypad-title'), 'no instructional heading on the keypad');
    assert.equal(d.querySelector('#keypad-close').hidden, true,
      'Back is gone in the Super dialog — not disabled, gone');
    assert.equal(d.querySelector('#keypad-peek').hidden, false,
      'Peek is its own button in the Super dialog');
    assert.equal(d.querySelector('#keypad-peek').getAttribute('aria-label'), 'Peek at the cars',
      'the dialog Peek names the cars');
    assert(d.querySelector('#keypad-peek').textContent.includes('Peek'), 'the dialog Peek says Peek');
    /* Seat + content (Matt, 2026-12-28 revision): Peek sits in
     * Back's seat — the card-top control right after the hidden
     * Back, before the equation — and carries JUST the peeking
     * eyes and the word, in Back's label span; no faded chest,
     * no world art, and no second Peek anywhere in the dialog. */
    const card = d.querySelector('.keypad-card');
    const peekEl = d.querySelector('#keypad-peek');
    assert.equal(peekEl.parentElement, card, 'Peek is a direct card control');
    assert.equal(peekEl.previousElementSibling.id, 'keypad-close',
      'Peek sits immediately in Back\u2019s seat, right after the hidden Back');
    assert(card.querySelectorAll('#keypad-peek').length === 1 &&
      d.querySelectorAll('#keypad-peek').length === 1,
      'exactly one Peek control in the Super dialog');
    assert(peekEl.querySelector('.keypad-peek-icon, .lt-icon'), 'Peek carries the peeking-eyes icon');
    assert.equal(peekEl.querySelector('.keypad-back-label').textContent, 'Peek',
      'Peek\u2019s word wears Back\u2019s label span and reads Peek (no period, like Back)');
    assert(!peekEl.querySelector('.keypad-peek-chest-faded, .keypad-peek-art, .keypad-return-art, svg use[href="#car-gold"], svg use[href="#mermaid-teal"]'),
      'no faded chest and no world art on the Peek button');
    assert.equal(peekEl.textContent.trim(), 'Peek', 'Peek carries no text beyond its word');
    assert.equal(d.querySelector('#keypad-super-chest').hidden, false,
      'the locked chest sits in the Super dialog card, below the Peek row');
    /* Placement correction (Matt, 2026-12-29): Peek is ABOVE
     * the chest, in the corner — the chest follows Peek (and
     * the hidden Back) and still precedes the equation. */
    assert.equal(d.querySelector('#keypad-super-chest').previousElementSibling.id, 'keypad-peek',
      'the dialog chest sits below Peek, not above it');
    assert.equal(d.querySelector('#keypad-super-chest').nextElementSibling.id, 'keypad-equation',
      'the dialog chest sits directly above the equation');
    assert(d.querySelector('#keypad-super-chest svg'), 'the dialog chest is painted');
    assert(d.querySelector('#keypad-ok').classList.contains('super-confirm'),
      'the confirm key promises the chest in Super');
    assert(d.querySelector('#keypad-ok .keypad-ok-chest-icon'), 'the confirm key carries the chest');
    assert(d.querySelector('#keypad-ok .keypad-ok-arrow'), 'the confirm key carries the arrow');
    assert.equal(d.querySelector('#keypad-ok').getAttribute('aria-label'),
      'Guess this answer to open the treasure chest', 'confirm aria-label promises the chest');
    assert.equal(d.querySelector('#super-peek').hidden, false, 'peek banner shows');
    assert(!d.querySelector('#super-peek-line') && !d.querySelector('#super-peek-sub'), 'no hiding/treasure explanatory lines');
    assert.equal(d.querySelector('#super-peek-btn').textContent.trim(), 'Peek', 'visible peek label is one word');
    assert.equal(d.querySelector('#super-peek-btn').getAttribute('aria-label'), 'Peek at the cars', 'peek aria-label stays descriptive');
    // The locked chest is the promise while the child thinks.
    assert(d.querySelector('#super-chest-mini svg'), 'a locked chest waits in the peek banner');
    assert.equal(chestEl(t).hidden, true, 'the big chest stays shut until the guess');
    assert.equal(eq(t).textContent, '?', 'equation still asks');
    assert(d.querySelector('.landmark, .choice-btn').disabled, 'destinations cannot move while hidden');
    // The correct guess: treasures converge in the dialog first,
    // then the SUPER cheer and chest — lid, gold light, treasure
    // bursting OUT of the chest, plus one falling wave. The chest
    // gets its own beat before the checking.
    guess(t, String(answer));
    await tick();
    assert.equal(sheet(t).hidden, false,
      'dialog stays open while treasures converge on the super answer');
    assert.deepEqual(dimmed(t), [false, false, false],
      'all treasures take part in a first-try super win');
    assert.equal(d.querySelector('#guess-cheer').hidden, true,
      'SUPER cheer waits for the convergence');
    assert.equal(chestEl(t).hidden, true, 'chest waits for the convergence');
    await sleep(200); await tick();
    const cheer = d.querySelector('#guess-cheer');
    assert.equal(cheer.hidden, false, 'super cheer follows the convergence');
    assert(cheer.textContent.includes('SUPER'), 'cheer announces SUPER to screen readers');
    assert(cheer.classList.contains('super'), 'super cheer is the big one');
    assert.equal(cheer.querySelector('.guess-cheer-big').textContent.trim(), '', 'super pop shows no visible word — the stars alone carry it');
    assert.equal(cheer.querySelectorAll('.guess-cheer-big use[href="#lt-celebrations-glowing-star"]').length, 2, 'two glowing stars carry the super pop');
    assert.equal(cheer.querySelector('.guess-cheer-sr').textContent.trim(), 'SUPER!', 'the SUPER word is screen-reader-only, inside the aria-live pop');
    assert.equal(cheer.textContent.trim(), 'SUPER!', 'super cheer has no other text, visible or otherwise');
    assert.equal(chestEl(t).hidden, false, 'the big chest opens on a super guess');
    assert(chestEl(t).classList.contains('open'), 'the chest lid opens');
    assert(chestEl(t).querySelector('svg .chest-lid'), 'the chest has a lid to open');
    assert.equal(chestCount(t), 30, 'treasure bursts out of the chest (30 pieces)');
    // The staged beats are skipped in reduced motion (this suite runs
    // reduced): no second burst, no spill, no gold wash — the win is
    // exactly the old 30 + 26. The pile still rides inside the overlay.
    assert.equal(d.querySelectorAll('.chest-burst span').length, 30, 'no second burst in reduced motion');
    assert(!chestEl(t).classList.contains('spill'), 'no spill in reduced motion');
    assert.equal(d.querySelector('#super-flash').hidden, true, 'no gold wash in reduced motion');
    assert(chestEl(t).querySelector('.chest-pile'), 'the spilled pile rides inside the chest overlay');
    assert([...d.querySelectorAll('.chest-burst span')].every(s => s.style.getPropertyValue('--dx') && s.style.getPropertyValue('--dy')), 'every burst piece flies its own way from the chest');
    assert(starCount(t) >= 26, `the falling treasure wave is still there (got ${starCount(t)})`);
    assert(starCount(t) + chestCount(t) >= 52, 'the super win is still at least 52 pieces in total');
    assert(starText(t).includes('#lt-celebrations-money-bag'), 'super celebration is treasure, not just stars');
    assert.notEqual(t.d.body.dataset.phase, 'complete', 'the chest moment comes before the checking finishes');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super auto-completes');
    assert.equal(chestEl(t).hidden, true, 'the chest fades before the finish');
    assert(!d.body.classList.contains('super-hidden'), 'objects are revealed after a super guess');
    // Every surviving object is visible again — whichever side the
    // answer landed on (the other side is empty, so asking the left
    // grid alone is a coin flip on the random problem).
    assert([...d.querySelectorAll('#left-grid .obj, #right-grid .obj')].every(o => t.w.getComputedStyle(o).visibility === 'visible'), 'objects are visible again');
    assert.equal(eq(t).textContent, String(answer), 'the guessed answer lands');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final super banner shows no visible cheer word');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final super cheer stays hidden, holding no space');
    assert.equal(d.querySelectorAll('#left-grid .obj').length + d.querySelectorAll('#right-grid .obj').length, answer, 'objects conserved through the super finish');
    // The banner after a super solve offers one forward choice:
    // Next. Super Mystery is not re-offered as a sticky mode and
    // there is no "See them" switch — the win consumed the mode.
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'Super Mystery is not actionable in the banner after a super solve');
    assert(!d.querySelector('#new-mystery').hidden, 'Next is offered after a super solve');
    advanceReview(t);
    // In the pattern view after a Super solve there is still no
    // Super choice and no Normal switch: the rotation alone
    // decides what comes next, and Next is a plain Next.
    const nm2 = d.querySelector('#normal-mystery');
    assert(nm2.hidden && nm2.disabled, 'no Normal switch beside the pattern view after a super solve');
    const sm2 = d.querySelector('#super-mystery');
    assert(sm2.hidden || sm2.disabled,
      'Super Mystery is not re-offered as a choice after a super solve');
    assert(!d.querySelector('#new-mystery').dataset.patternStamp,
      'Next in the pattern view carries no stamp');
    checks++;
    t.close();
  }

  // --- Subtraction, mermaids: two wrong, correct third still Super ---
  {
    const t = boot('cancellation', 'mermaids', 84, 27), d = t.d;
    const { p, answer } = await startSuper(t, 'cancellation');
    assert.equal(d.querySelector('#super-peek-btn').getAttribute('aria-label'), 'Peek at the mermaids', 'peek aria-label names the mermaids');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden', 'mermaids are hidden');
    assert.equal(vis(t, '.nextmove'), 'hidden', 'next-move chip is hidden while super');
    const wrong = String(answer + 1);
    guess(t, wrong);
    await tick();
    assert.equal(sheet(t).hidden, false, 'keypad stays open after a wrong super guess');
    assert.equal(phrase(t), 'Try again. Two more tries.', 'exact first-wrong phrase in Super');
    assert(!phrase(t).includes(String(answer)), 'wrong guess never names the answer');
    assert.equal(display(t).textContent, '?', 'incorrect Super submission clears the answer');
    assert.equal(key(t, 'ok').hidden, true, 'Super OK hidden until new digits (submit-visibility)');
    assert.equal(key(t, 'ok').disabled, false, 'Super OK is never disabled');
    assert.deepEqual(dimmed(t), [false, false, true], 'rightmost treasure dims in Super');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden',
      'treasures and phrase reveal nothing countable');
    assert.equal(chestEl(t).hidden, true, 'a wrong guess does not open the chest');
    assert.equal(chestCount(t), 0, 'no treasure bursts on a wrong guess');
    assert(!d.querySelector('#keypad-peek').classList.contains('attempt-back-emphasis'),
      'Peek is not emphasised before exhaustion');
    assert.equal(t.pending.length, 0,
      'unavailable audio is visual-only: no device-speech fallback');
    const wrong2 = String(answer + 2);
    clearAndType(t, wrong2); key(t, 'ok').click();
    await tick();
    assert.equal(phrase(t), 'Try again. One more try.', 'exact second-wrong phrase in Super');
    assert.deepEqual(dimmed(t), [false, true, true], 'dimming moves left in Super');
    assert.equal(display(t).textContent, '?', 'second incorrect Super answer cleared');
    assert.equal(sheet(t).hidden, false, 'still not trapped after two wrong guesses');
    // Correct on the third attempt: one treasure remains and the
    // unpeeked Super prize is still earned.
    clearAndType(t, String(answer)); key(t, 'ok').click();
    await tick();
    assert.equal(sheet(t).hidden, false, 'one remaining treasure converges first');
    assert.equal(key(t, 'ok').hidden, true,
      'the confirm leaves as the convergence beat starts — hidden while the guess converges, not standing enabled over a swallowed press');
    assert.deepEqual(dimmed(t), [false, true, true], 'dimmed treasures do not participate');
    await sleep(200); await tick();
    assert(d.querySelector('#guess-cheer').textContent.includes('SUPER'),
      'third-attempt correct still wins the super prize');
    assert.equal(d.querySelector('#guess-cheer .guess-cheer-big').textContent.trim(), '',
      'third-attempt super pop is nonverbal too');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'super retry completes');
    assert.equal(eq(t).textContent, String(answer), 'right answer lands after the retry');
    assert.equal(d.querySelector('#cheer').textContent, '', 'final super banner shows no visible cheer word');
    assert.equal(d.querySelector('#cheer').hidden, true, 'final super cheer stays hidden, holding no space');
    checks++;
    t.close();
  }

  // --- Super exhaustion: emphasised Peek into supported completion ---
  {
    // This scenario needs a Super problem that one supported move
    // cannot finish: after the Peek it clicks exactly one choice
    // button and asserts the problem is still open, so the
    // replenished I know! can be exercised mid-problem. The Super
    // problem is drawn randomly from the configured 10–50 range,
    // and a draw whose smaller operand is exactly 10 IS finished
    // by that one move — the guided choice is a single ten
    // transfer, which empties the smaller side (81 of the 1,681
    // legal pairs, ~5% of draws; the old unconditional assertion
    // failed in CI whenever one came up, e.g. runs 6 and 15 of a
    // 2026-12-23 reproduction loop, while passing locally). That
    // is correct game behaviour, not a bug, so unsuitable draws
    // are discarded here — before any exhaustion or replenishment
    // assertion runs, so a retry can never mask a failure in the
    // behaviour under test. Each attempt boots with the next
    // harness seed, so which attempt succeeds is reproducible,
    // not a fresh roll of the dice per run. Ten unsuitable draws
    // in a row is a generation failure, not bad luck, and fails
    // loudly below.
    let t = null, d = null, answer = null;
    for (let attempt = 0; attempt < 10 && !t; attempt++) {
      const candidate = boot('addition', 'cars', 47, 26, null, { seed: 1000 + attempt });
      const drawn = await startSuper(candidate, 'addition');
      if (candidate.w.AdditionEngine.solve(drawn.p.a, drawn.p.b).moves.length > 1) {
        t = candidate; d = t.d; answer = drawn.answer;
      } else candidate.close();
    }
    assert(t, 'drew a multi-move Super problem within 10 seeded tries');
    for (const [i, wrong] of [answer + 1, answer + 2, answer + 3].entries()) {
      if (i === 0) guess(t, String(wrong));
      else { clearAndType(t, String(wrong)); key(t, 'ok').click(); }
      await tick();
    }
    assert.equal(phrase(t), "Let’s look again.", 'Super exhaustion phrase exact');
    assert.deepEqual(dimmed(t), [true, true, true], 'all Super treasures dimmed');
    assert.equal(display(t).textContent, '?',
      'exhausted Super dialog shows ?, not the wrong answer');
    assert.equal(d.querySelector('.keypad-grid').hidden, true,
      'Super keypad hidden at exhaustion, not disabled');
    assert(d.querySelector('#keypad-peek').classList.contains('attempt-back-emphasis'),
      'Super Peek emphasised at exhaustion');
    assert.equal(d.querySelector('#keypad-close').hidden, true,
      'Back stays gone at exhaustion');
    assert.equal(d.querySelector('#keypad-peek').getAttribute('aria-label'), 'Peek at the cars',
      'exhausted Super Peek is still Peek');
    assert.equal(vis(t, '#left-grid .obj'), 'hidden',
      'objects stay concealed until the child chooses Peek');
    await sleep(5000); await tick();
    assert.equal(sheet(t).hidden, false, 'exhausted Super dialog never auto-dismisses');
    const exhaustedArt = treasureArt(t);
    d.querySelector('#keypad-peek').click();
    await tick();
    assert.equal(sheet(t).hidden, true, 'exhausted Peek dismisses the dialog');
    assert(!d.body.classList.contains('super-hidden'), 'exhausted Peek reveals the objects');
    assert.equal(vis(t, '#left-grid .obj'), 'visible', 'objects visible for supported play');
    // I know! is removed until a successful move; no reopening
    // a dialog with nothing to do but go back.
    assert.equal(d.querySelector('#i-know').hidden, true,
      'I know! removed after exhausted Peek');
    assert.equal(d.querySelector('#route-text').hidden, false,
      '"Any tap is good." remains after exhausted Peek (no move made yet)');
    assert.equal(d.querySelector('#route-step').hidden, false,
      'action line remains after exhausted Peek');
    d.querySelector('#i-know').click(); await tick();
    assert.equal(sheet(t).hidden, true,
      'blocked tap cannot reopen the exhausted dialog');
    assert.equal(d.querySelector('#i-know').hidden, true,
      'blocked tap does not restore I know!');
    // One successful move replenishes three same-type treasures.
    d.querySelector('.choice-btn').click(); await drive(t);
    assert.notEqual(t.d.body.dataset.phase, 'complete',
      'first supported move does not solve yet');
    assert.equal(d.querySelector('#i-know').hidden, false,
      'I know! returns after a successful move');
    assert.equal(d.querySelector('#i-know').disabled, false,
      'returned I know! is usable');
    d.querySelector('#i-know').click();
    assert.equal(sheet(t).hidden, false, 'replenished keypad opens');
    assert.deepEqual(dimmed(t), [false, false, false],
      'three coloured treasures again after Peek + move');
    assert.deepEqual(treasureArt(t), exhaustedArt,
      'same treasure type after replenishment, no reroll');
    assert.equal(display(t).textContent, '?', 'replenished entry is ?');
    assert.equal(phrase(t), '', 'no stale exhaustion phrase');
    d.querySelector('#keypad-close').click();
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete',
      'supported moves complete after Super exhaustion');
    assert.equal(eq(t).textContent, String(answer), 'supported answer lands');
    assert(d.querySelector('#cheer').textContent !== 'SUPER!',
      'peeked supported finish is ordinary, not Super');
    checks++;
    t.close();
  }

  // --- Peek from the keypad: ordinary quest again, prediction rewards kept ---
  {
    const t = boot('addition', 'mermaids', 47, 26), d = t.d;
    const { p, answer } = await startSuper(t, 'addition');
    assert.equal(d.querySelector('#keypad-close').hidden, true, 'Back is gone in the Super dialog');
    assert.equal(d.querySelector('#keypad-peek').getAttribute('aria-label'), 'Peek at the mermaids',
      'the dialog Peek names the mermaids');
    guess(t, String(answer + 1));
    assert.equal(phrase(t), 'Try again. Two more tries.', 'wrong try before peek');
    d.querySelector('#keypad-peek').click();
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'peeking reveals the objects');
    assert.equal(sheet(t).hidden, true, 'keypad closes on a peek');
    assert.equal(d.querySelector('#super-peek').hidden, true, 'peek banner goes away');
    assert.equal(vis(t, '#left-grid .obj'), 'visible', 'objects are visible after a peek');
    assert(!d.querySelector('.landmark, .choice-btn').disabled, 'destinations work after a peek');
    assert(!d.querySelector('#guess-invite'), 'no guess invite element after a peek');
    // Peek preserved the attempt state (entry already cleared);
    // guessing now is an ordinary
    // prediction: treasures converge, no chest, no SUPER.
    d.querySelector('#i-know').click();
    assert.equal(d.querySelector('#keypad-close').hidden, false,
      'the ordinary dialog restores its Back after a peek');
    assert.equal(d.querySelector('#keypad-peek').hidden, true,
      'the Peek button leaves with Super');
    assert.equal(d.querySelector('#keypad-super-chest').hidden, true,
      'the card chest leaves with Super');
    assert(!d.querySelector('#keypad-ok').classList.contains('super-confirm'),
      'the confirm key is the plain check again after a peek');
    assert.deepEqual(dimmed(t), [false, false, true], 'peek preserves remaining tries');
    assert.equal(display(t).textContent, '?',
      'peek does not resurrect the submitted wrong answer');
    clearAndType(t, String(answer)); key(t, 'ok').click();
    await tick();
    assert.equal(sheet(t).hidden, false, 'peeked correct answer converges in dialog');
    assert.equal(d.querySelector('#guess-cheer').hidden, true,
      'peeked guess has no duplicated cheer pop');
    assert(!d.querySelector('#guess-cheer').textContent.includes('SUPER'), 'a peeked problem earns the ordinary finish, not the super one');
    assert.equal(chestEl(t).hidden, true, 'peeking never opens the chest');
    assert.equal(chestCount(t), 0, 'no chest burst after a peek');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem completes');
    assert(d.querySelector('#cheer').textContent !== 'SUPER!', 'peeked finish is an ordinary finish');
    checks++;
    t.close();
  }

  // --- Peek from the banner after closing the keypad; play by hand ---
  {
    const t = boot('cancellation', 'cars', 30, 12), d = t.d;
    const { answer } = await startSuper(t, 'cancellation');
    t.d.dispatchEvent(new t.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    assert.equal(sheet(t).hidden, true, 'Escape closes the keypad without peeking');
    assert(d.body.classList.contains('super-hidden'), 'objects stay hidden after Escape');
    assert.equal(d.querySelector('#super-peek').hidden, false, 'peek banner is the way back after Escape');
    d.querySelector('#super-peek-btn').click();
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'banner Peek reveals the objects');
    assert(!d.querySelector('.landmark, .choice-btn').disabled, 'destinations work after a banner peek');
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem solves by hand');
    assert(d.querySelector('#cheer').textContent !== 'SUPER!', 'hand-solved peek is ordinary');
    checks++;
    t.close();
  }

  // --- An ordinary correct guess never opens the chest ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    const answer = answerFor('addition', problem(t));
    // The ordinary dialog carries none of the Super variant:
    // Back present, no Peek button, no card chest, plain check.
    d.querySelector('#i-know').click();
    assert.equal(sheet(t).hidden, false, 'ordinary keypad opens');
    assert.equal(d.querySelector('#keypad-close').hidden, false, 'ordinary dialog keeps its Back');
    assert.equal(d.querySelector('#keypad-peek').hidden, true, 'no Peek button in the ordinary dialog');
    assert.equal(d.querySelector('#keypad-super-chest').hidden, true, 'no card chest in the ordinary dialog');
    assert(!d.querySelector('#keypad-ok').classList.contains('super-confirm'),
      'ordinary confirm carries no chest promise');
    assert.equal(d.querySelector('#keypad-ok').getAttribute('aria-label'), 'Guess this answer',
      'ordinary confirm aria-label is the plain one');
    assert.equal(d.querySelector('#super-promise').hidden, true, 'no promise screen for an ordinary problem');
    guess(t, String(answer));
    await tick();
    assert.equal(sheet(t).hidden, false, 'ordinary correct answer converges in dialog');
    assert.equal(d.querySelector('#guess-cheer').hidden, true,
      'ordinary guess has no duplicated cheer pop');
    assert.equal(chestEl(t).hidden, true, 'an ordinary guess leaves the chest shut');
    assert.equal(chestCount(t), 0, 'no chest burst for an ordinary guess');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'ordinary guessed problem completes');
    assert(!d.querySelector('#cheer').textContent.includes('treasure chest'), 'ordinary finish never mentions the chest');
    checks++;
    t.close();
  }



  // --- Zero-move problems: direct completion, Super for the next ---
  // There was nothing to hide in the solved problem, but the
  // rotation still makes the next one a Super: after the review,
  // the pattern view's single Next starts it, hidden.
  {
    const t = boot('addition', 'cars', 47, 0, { lower: 0, upper: 50 }, { superSince: 3 }), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '47+0 solves itself');
    assert.equal(d.querySelector('#mode-picker'), null, 'no mode picker when the problem solved itself');
    assert(!d.querySelector('#new-mystery').hidden, 'New Mystery is still offered');
    advanceReview(t);
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'Super Mystery is not offered as a choice after a zero-move solve');
    d.querySelector('#new-mystery').click();
    await drive(t);
    assert(d.body.classList.contains('super-hidden'),
      'the next problem after a zero-move solve is the rotation Super');
    assert.equal(d.querySelector('#super-promise').hidden, false,
      'the rotation Super lands on the promise screen');
    assert.equal(sheet(t).hidden, true, 'its keypad waits behind the promise');
    checks++;
    t.close();
  }
  {
    const t = boot('cancellation', 'cars', 7, 0, { lower: 0, upper: 20 }, { superSince: 3 }), d = t.d;
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', '7-0 solves itself');
    assert.equal(d.querySelector('#mode-picker'), null, 'no mode picker when the subtraction solved itself');
    advanceReview(t);
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'Super Mystery is not offered as a choice after a zero-move subtraction');
    d.querySelector('#new-mystery').click();
    await drive(t);
    assert(d.body.classList.contains('super-hidden'),
      'the next problem after a zero-move subtraction is the rotation Super');
    assert.equal(d.querySelector('#super-promise').hidden, false,
      'the rotation Super lands on the promise screen');
    assert.equal(sheet(t).hidden, true, 'its keypad waits behind the promise');
    checks++;
    t.close();
  }

  // --- Small ranges: the pattern is never suspended ---
  // The old reported state: a win whose range suspended the
  // pattern (fewer than two genuine stamp categories attainable),
  // so no pattern step existed and the banner offered Super
  // Mystery as a second flat button. After the rework the
  // pattern screen follows every win in every range, both
  // switch buttons stay hidden and disabled, a forced click on
  // the hidden Super button starts nothing, and the single
  // Next starts the rotation's Super.
  for (const [game, a, b] of [['addition', 3, 2], ['cancellation', 4, 1]]) {
    const t = boot(game, 'cars', a, b, { lower: 0, upper: 4 }, { superSince: 3 }), d = t.d;
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', game + ': small-range problem solves');
    advanceReview(t);
    assert(d.body.classList.contains('pattern-entry') &&
      d.querySelector('.pattern-play-choice'),
      game + ': the pattern screen follows even a small-range win');
    const sm = d.querySelector('#super-mystery');
    const nm = d.querySelector('#normal-mystery');
    assert(sm.hidden && sm.disabled, game + ': no Super Mystery beside Next');
    assert(nm.hidden && nm.disabled, game + ': no Normal switch beside Next');
    assert(!d.querySelector('#new-mystery').hidden && !d.querySelector('#new-mystery').disabled,
      game + ': Next is the single actionable forward choice');
    sm.click();
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'complete', game + ': a click on the hidden Super button starts nothing');
    assert(!d.body.classList.contains('super-hidden'), game + ': still the finished ordinary problem, not a Super start');
    d.querySelector('#new-mystery').click();
    await drive(t);
    assert.equal(t.d.body.dataset.phase, 'ready', game + ': Next starts the next problem');
    assert(d.body.classList.contains('super-hidden'), game + ': the next problem is the rotation Super');
    assert.equal(d.querySelector('#super-promise').hidden, false, game + ': the Super lands on the promise screen');
    assert.equal(sheet(t).hidden, true, game + ': the keypad waits behind the promise');
    checks++;
    t.close();
  }

  // --- Direct entry: fresh/legacy-null is normal, no picker ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await drive(t);
    assert.equal(d.querySelector('#mode-picker'), null, 'no mode picker on direct entry');
    assert(!d.body.classList.contains('quest-initializing'), 'initial gate released for resolved problem');
    assert(!d.querySelector('.page').hasAttribute('inert'), 'resolved page is interactive');
    assert(!d.body.classList.contains('super-hidden'), 'direct entry is an ordinary problem');
    assert.equal(sheet(t).hidden, true, 'no keypad pops up on direct entry');
    assert(!d.querySelector('#i-know').hidden && !d.querySelector('#i-know').disabled,
      'I know! is available immediately');
    assert(!d.querySelector('#guess-invite'), 'no guess invite element');
    checks++;
    t.close();
  }
  {
    // A committed Super exercise resumes hidden even if independent
    // answers were turned off after commitment.
    const t = boot('addition', 'mermaids', 47, 26, null,
      { mode: 'super', independentAnswers: false }), d = t.d;
    await drive(t);
    assert.equal(d.querySelector('#mode-picker'), null, 'committed Super has no picker');
    assert(d.body.classList.contains('super-hidden'), 'committed Super hides objects from the start');
    assert.equal(d.querySelector('#super-promise').hidden, false, 'committed Super lands on the promise screen');
    assert.equal(sheet(t).hidden, true, 'committed Super keypad waits behind the promise');
    d.querySelector('#super-promise-go').click();
    await tick();
    assert.equal(d.querySelector('#super-promise').hidden, true, 'the promise dismisses on go');
    assert.equal(sheet(t).hidden, false, 'go opens the committed Super keypad');
    assert(!d.querySelector('#super-peek-sub'), 'no treasure explanatory line');
    assert(d.querySelector('#super-chest-mini svg'), 'locked chest waits while thinking');
    const p = problem(t), answer = answerFor('addition', p);
    guess(t, String(answer === 0 ? 1 : answer - 1));
    await tick();
    assert.equal(sheet(t).hidden, false, 'keypad stays open after a wrong committed-Super guess');
    assert.equal(chestEl(t).hidden, true, 'a wrong guess does not open the chest');
    clearAndType(t, String(answer)); key(t, 'ok').click();
    await tick();
    assert.equal(sheet(t).hidden, false,
      'committed-Super treasures converge before the chest');
    await sleep(200); await tick();
    assert.equal(chestEl(t).hidden, false, 'the right guess opens the chest');
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'committed-Super problem completes');
    checks++;
    t.close();
  }

  // --- Super never sticks: one Next after a Super solve, ordinary ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    await startSuper(t, 'addition');
    let p = problem(t);
    guess(t, String(answerFor('addition', p)));
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'pattern-super solve completes');
    // No switch in either direction rides the banner.
    assert(d.querySelector('#normal-mystery').hidden, 'no Normal switch after a super solve');
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'no Super re-offer in the banner after a super solve');
    // The single Next (the review's, then the fork's star choice)
    // leads onward in ordinary mode — the next problem is NOT
    // super again, and no keypad pops up for it.
    advanceReview(t);
    d.querySelector('#new-mystery').click();
    await drive(t);
    assert(!d.body.classList.contains('super-hidden'), 'Next after a super solve is an ordinary problem');
    assert.equal(sheet(t).hidden, true, 'no keypad pops up on the ordinary problem after a super solve');
    await solveByHand(t);
    assert.equal(t.d.body.dataset.phase, 'complete', 'ordinary problem after a super solve completes');
    // And its banner is again a single choice: no Super button and
    // no Normal switch are actionable beside Next.
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'Super Mystery is not actionable in the banner after the follow-on ordinary solve');
    assert(d.querySelector('#normal-mystery').hidden, 'Normal switch stays hidden after the follow-on ordinary solve');
    checks++;
    t.close();
  }

  // --- A peeked super solve: banner offers only Next, no switch ---
  {
    const t = boot('addition', 'cars', 47, 26), d = t.d;
    const { answer } = await startSuper(t, 'addition');
    d.querySelector('#keypad-peek').click(); // peek
    await tick();
    assert(!d.body.classList.contains('super-hidden'), 'peeking reveals the objects');
    guess(t, String(answer));
    await drive(t, 30000, 'complete');
    assert.equal(t.d.body.dataset.phase, 'complete', 'peeked problem completes');
    assert(d.querySelector('#cheer').textContent !== 'SUPER!', 'peeked finish is ordinary');
    // Peeking was per-problem help; the finished banner holds a
    // single forward choice — Super is not actionable there (it
    // can only return as a review-gated pattern choice), and
    // there is no Normal switch.
    assert(d.querySelector('#super-mystery').hidden || d.querySelector('#super-mystery').disabled,
      'Super Mystery is not actionable in the banner after a peeked super solve');
    assert(d.querySelector('#normal-mystery').hidden, 'no Normal switch after a peeked super solve');
    assert(!d.querySelector('#new-mystery').hidden, 'Next is the one forward choice after a peeked super solve');
    checks++;
    t.close();
  }

  // --- First paint: gate closed before any quest script runs ---
  // Only the inline first-paint script runs here (jsdom never loads
  // external scripts without resources:'usable'), so this is the
  // page exactly as it first paints: profile/theme resolved, no
  // picker, speculative .page inert behind the gate, and no objects.
  // The page boots ASSEMBLED (the assembler inlines the one theme
  // resolver at the source token), exactly as the deploy serves it.
  const assembler = require('./scripts/assemble-pages.cjs');
  for (const game of ['addition', 'cancellation']) {
    const key = game === 'addition' ? 'aq-theme' : 'cq-theme';
    const firstPaint = (url, storedTheme, independentAnswers = true) => new JSDOM(
      assembler.themeResolverInline(read(game + '-quest.html'), __dirname), {
      url,
      runScripts: 'dangerously',
      beforeParse(window) {
        if (storedTheme) window.localStorage.setItem(key, storedTheme);
        seedParentConfig(window, {
          path: '/test/', quest: game, range: { lower: 10, upper: 50 },
          theme: 'cars',
          independentAnswers
        });
      },
    });
    const assertGate = (d, label) => {
      assert.equal(d.querySelector('#mode-picker'), null, game + ': no picker ' + label);
      assert(d.body.classList.contains('quest-initializing'), game + ': gate closed ' + label);
      assert(d.querySelector('.page').hasAttribute('inert'), game + ': page inert ' + label);
      assert.equal(d.querySelector('#left-grid').children.length, 0,
        game + ': no objects exist before the quest script runs');
    };
    {
      // ?theme= is dead as a theme input (theme-consistency
      // redesign): the Cars configuration serves cars even on a
      // ?theme=mermaids arrival.
      const dom = firstPaint(`https://example.test/test/${game}-quest.html?theme=mermaids`);
      const d = dom.window.document;
      assertGate(d, 'before quest scripts load');
      assert.equal(d.body.dataset.theme, 'cars', game + ': first-paint theme follows the configuration, ?theme= ignored');
      dom.window.close();
      checks++;
    }
    {
      // The stored session theme is dead as an input too: a
      // stored mermaids does not move a Cars configuration.
      const dom = firstPaint(`https://example.test/test/${game}-quest.html`, 'mermaids');
      const d = dom.window.document;
      assertGate(d, 'with stored theme');
      assert.equal(d.body.dataset.theme, 'cars', game + ': first-paint theme ignores the stored session theme');
      dom.window.close();
      checks++;
    }
    {
      const dom = firstPaint(`https://example.test/test/${game}-quest.html?theme=bogus`, 'bogus');
      const d = dom.window.document;
      assertGate(d, 'with fallback theme');
      assert.equal(d.body.dataset.theme, 'cars', game + ': the configuration decides, bogus inputs ignored');
      dom.window.close();
      checks++;
    }
    {
      const dom = firstPaint(`https://example.test/test/${game}-quest.html?theme=mermaids`, null, false);
      const d = dom.window.document;
      assertGate(d, 'with independent answers off');
      assert.equal(d.querySelector('#guess-invite'), null, game + ': no guess invite element at first paint');
      dom.window.close();
      checks++;
    }
  }

  // --- Play games are untouched by Super Mystery ---
  for (const f of ['game.js', 'cancellation-garage.js']) {
    assert(!read(f).includes('super-hidden'), f + ' has no super-hidden');
    assert(!read(f).includes('Super Mystery'), f + ' has no Super Mystery');
    checks++;
  }
  // --- The shared quest stylesheet carries the hiding rules ---
  for (const game of ['addition', 'cancellation']) {
    const css = read('quest-shared.css');
    assert(css.includes('body.super-hidden .grid .obj'), game + ': objects hide');
    assert(css.includes('body.super-hidden .bignum'), game + ': panel numbers hide');
    assert(css.includes('body.super-hidden .choice-row'), game + ': strips / row hide');
    assert(css.includes('.super-peek'), game + ': peek banner is styled');
    assert(read('keypad-modal.css').includes('.keypad-feedback'),
      game + ': keypad feedback is styled (shared keypad-modal.css)');
    assert(css.includes('.super-chest-overlay'), game + ': big chest overlay is styled');
    assert(css.includes('.chest-lid'), game + ': chest lid opens');
    assert(css.includes('.super-chest-mini'), game + ': locked mini chest is styled');
    assert(css.includes('.chest-burst'), game + ': chest burst is styled');
    const html = read(game + '-quest.html');
    assert(html.includes('id="super-chest"'), game + ': chest overlay exists');
    assert(html.includes('id="super-promise"'), game + ': promise screen exists');
    assert(html.includes('id="super-promise-go"'), game + ': promise go button exists');
    assert(html.includes('class="super-promise-bubble">Don\'t look!</span>'),
      game + ': promise bubble carries the one rule in static markup');
    assert(html.includes('id="keypad-peek"'), game + ': dialog Peek button exists');
    assert(html.includes('id="keypad-super-chest"'), game + ': dialog chest exists');
    assert(html.includes('id="super-chest-mini"'), game + ': mini chest exists');
    assert(!html.includes('open the treasure') && html.includes('>Peek</button>'), game + ': peek banner is chest + Peek only');
    // First paint: static gate, no picker, inline profile/theme script.
    assert(!html.includes('mode-picker') && !html.includes('How do you want to play'),
      game + ': no mode picker in static HTML');
    assert(html.includes('class="quest-initializing"'), game + ': initial gate in static HTML');
    assert(html.includes('<div class="page" inert>'), game + ': speculative page inert in static HTML');
    assert(html.includes('<!--theme-resolver-->'), game + ': the first-paint slot carries the resolver token (the assembler inlines the one resolver there)');
    assert(!read('theme-resolver.js').includes("getItem('" + (game === 'addition' ? 'aq-theme' : 'cq-theme') + "')"), game + ': the resolver never reads the stored session theme');
    const js = read(game + '-quest.js');
    assert(read('quest-chest.js').includes('CHEST_SVG'), game + ': chest art is defined (single-source in quest-chest.js, slice 7)');
    assert(js.includes('treasureSound'), game + ': super win has its own sound');
    checks++;
  }

  console.log(`${checks} super-mystery scenarios passed.`);
})();
