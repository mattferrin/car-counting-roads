/* Word Solve × Pattern — the pattern strand in word sessions
 * (Matt, 2026-12-29: "not 100% subject isolation").
 *
 * Pins, over a words-only session (this page IS the words-only
 * configuration: no Numbers surface exists in the session at
 * all):
 *   - the shared session's counter lives on this page (the
 *     same .victory-chip the Solve pages render, fed by the
 *     same victory ledger in the same shared session);
 *   - a counted word win is followed by the pattern step, at
 *     the same cadence as in Solve (the visit is planned by
 *     the win, keyed to it);
 *   - a pattern pick is stashed, uncounted; it lands on the
 *     NEXT word win; a completing landing counts the pattern
 *     bonus in the same counter (+1 beyond the win);
 *   - the word rotation's state is byte-identical before and
 *     during the interlude, and the session resumes with the
 *     rotation's own next word;
 *   - the shared session's arithmetic journey is never
 *     touched by word play.
 * The page boots with the full shared stack, as shipped. */
'use strict';
const fs = require('fs');
const path = require('path');
const suiteHelpers = require('./test-helpers/solve-pattern-suite-helpers.cjs');
const { sessionState, ledgerTotal, chipLabel } = suiteHelpers;

let checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) throw new Error('check failed: ' + msg);
}
function eq(actual, expected, msg) {
  checks++;
  if (actual !== expected) {
    throw new Error(msg + ' — expected ' + JSON.stringify(expected) +
      ', got ' + JSON.stringify(actual));
  }
}

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'little-treasures-registry.js',
  'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js',
  'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'pattern-victories.js', 'pattern-units.js',
  'pattern-state.js', 'pattern-play.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js',
  'word-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js',
  /* The page's seasonal stack, in its page order (2026-12-31):
   * the pattern palette's atomic-reveal gate settles on the
   * loader's marker, so a boot without the loader would leave
   * the palette waiting on a season that can never settle. */
  'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

const boot = suiteHelpers.makeBoot(html, scripts);

function currentWordId(dom) {
  const w = dom.window;
  const chant = w.ReadingQuest.chantText().toUpperCase();
  const lines = w.ReadingQuest.rotationText().split('\n').slice(0, 3);
  for (const line of lines) {
    const id = line.split(' · ')[0];
    if (chant.includes(id.toUpperCase())) return id;
  }
  return null;
}
/* Complete the current stage-1 encounter with a first
 * submit of its target key (the fresh rotation deals
 * stage 1 first): the tap previews, the ✓ answers. */
function completeCurrentWord(dom) {
  const w = dom.window;
  const doc = w.document;
  const word = w.ReadingWords.wordById(currentWordId(dom));
  const letter = word.units[0].g;
  const key = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter);
  ok(!!key, 'the target key is live for ' + word.id);
  key.click();
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'the completion presents its party (' + word.id + ')');
  return word.id;
}
function expectedNext(dom) {
  return dom.window.PatternPlay
    .analyze(sessionState(dom).patternPlay).expectedNext;
}
function pickExpected(dom) {
  const doc = dom.window.document;
  const icon = expectedNext(dom);
  const btn = [...doc.querySelectorAll('.pattern-play-choice')]
    .find((b) => b.dataset.icon === icon);
  ok(!!btn, 'the palette offers the pattern continuation (' + icon + ')');
  btn.click();
  return icon;
}
function nextBtn(dom) {
  return dom.window.document.getElementById('new-mystery');
}

/* ---- the full weave: three word wins, two visits, one
 * pattern completion ---- */
{
  const dom = boot(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const w = dom.window;
  const doc = w.document;

  /* The counter is on the page from the start, at zero — the
   * shared component, not a lookalike: the same chip class
   * the Solve pages' host renders, over the shared session. */
  eq(chipLabel(dom), '0 victories this session',
    'counter: the shared victory chip renders on the word page at zero');
  eq(ledgerTotal(dom), 0, 'counter: the shared ledger starts empty');
  ok(!!doc.getElementById('quest-pattern-strip'),
    'the page carries the shared pattern strip element');

  /* Win 1: the word win counts, identically to a Solve win. */
  const first = completeCurrentWord(dom);
  eq(ledgerTotal(dom), 1, 'win 1: the word win counts in the shared ledger');
  eq(chipLabel(dom), '1 victories this session',
    'win 1: the top-right counter increments on the word page');
  const rotationAtParty = w.ReadingQuest.rotationText();
  ok(!!sessionState(dom).patternPlay.proposal,
    'win 1: the win planned the visit (a proposal is waiting)');

  /* Next presents the pattern step — the cadence from Solve:
   * a pattern visit follows every counted win. */
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'cadence: the pattern step follows the counted word win');
  ok(doc.querySelectorAll('.pattern-play-choice').length >= 2,
    'cadence: the visit offers the shared palette');
  const firstUse = doc.querySelector('.pattern-play-choice use');
  ok(!!firstUse && !!doc.querySelector(firstUse.getAttribute('href')),
    'cadence: the palette icons are the real shared artwork (quest sprite loaded), not a fallback glyph');
  ok(doc.querySelector('#celebrate-banner .victory-shelf'),
    'cadence: the shared shelf presents inside the banner');
  eq(w.ReadingQuest.rotationText(), rotationAtParty,
    'interlude: the word rotation state is identical inside the visit');

  /* The pick is a stash: chosen, held, NOT counted. */
  const pick1 = pickExpected(dom);
  eq(sessionState(dom).patternPlay.stash, pick1,
    'stash: the pick is held for the next exercise');
  eq(ledgerTotal(dom), 1, 'stash: a pick alone never counts');

  /* Leaving the visit resumes the rotation exactly where it
   * left off: the next word is the rotation's own next choice
   * (the highest waiting counter in the captured state). */
  const counters = {};
  rotationAtParty.split('\n').slice(0, 3).forEach((line) => {
    const parts = line.split(' · ');
    counters[parts[0]] = Number(parts[5].split(' ')[1]);
  });
  const expectedId = Object.keys(counters)
    .sort((a, b) => counters[b] - counters[a])[0];
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'resume: the visit is left behind');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'resume: the banner closes for the next word');
  eq(currentWordId(dom), expectedId,
    'resume: the rotation deals its own next word (' + expectedId + ')');
  ok(expectedId !== first, 'resume: a different word follows');

  /* Win 2: the stash lands on it — the pattern grows by the
   * pick, and the counter counts the win. */
  completeCurrentWord(dom);
  eq(ledgerTotal(dom), 2, 'win 2: the second word win counts');
  eq(sessionState(dom).patternPlay.icons.length, 1,
    'landing: the stashed pick landed on the win');
  eq(sessionState(dom).patternPlay.icons[0], pick1,
    'landing: the landed icon is the pick');
  eq(sessionState(dom).patternPlay.stash, null,
    'landing: the stash is spent');

  /* Visit 2 + win 3: the second correct pick completes the
   * pattern (the given unit, repeated once by her picks), so
   * the win counts AND the pattern bonus counts with it. */
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'cadence: the pattern step follows the second win too');
  const pick2 = pickExpected(dom);
  ok(pick2 !== pick1, 'the continuation differs from the first pick');
  nextBtn(dom).click();
  const before = ledgerTotal(dom);
  completeCurrentWord(dom);
  eq(ledgerTotal(dom), before + 2,
    'completion: the completing win counts the win AND the pattern bonus');
  eq(chipLabel(dom), (before + 2) + ' victories this session',
    'completion: the counter shows win + bonus');
  eq(sessionState(dom).patternPlay.completedCycles, 1,
    'completion: the pattern cycle completed');
  ok(!!doc.querySelector('#celebrate-banner .qc-pattern-stage'),
    'completion: the party is the shared pattern celebration');

  /* Word play never touches the arithmetic journey. */
  const journey = sessionState(dom).journey;
  eq(journey.active, null, 'isolation: no arithmetic exercise was started');
  eq(journey.obligation, null, 'isolation: no obligation was planned');
  eq(journey.reservation, null, 'isolation: no reservation was made');
  eq(journey.presentation, null, 'isolation: no presentation is pending');
  dom.window.close();
}

/* ---- the strip above the encounter, and its Undo: the
 * return visit round trip (Matt, 2026-12-29: in Word Solve
 * the pattern must ride above the exercise as in Numbers,
 * with the Undo Numbers has on the page after the pattern
 * step) ---- */
{
  const dom = boot(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const w = dom.window;
  const doc = w.document;

  completeCurrentWord(dom);
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'strip: the pattern step follows the first win');
  const pick = pickExpected(dom);
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'strip: the visit is left for the second word');

  /* The pattern rides the encounter at the top: the strip
   * is up, the shelf sits in it, the standing stash is the
   * pick in its circle, and the strip Undo stands beside it
   * — the Solve pages' exercise state, on this page. */
  const strip = doc.getElementById('quest-pattern-strip');
  eq(strip.hidden, false, 'strip: the strip is presented above the encounter');
  ok(strip.querySelector('.victory-shelf'),
    'strip: the shelf sits in the strip during the encounter');
  const stripArea = strip.querySelector('.pattern-active');
  ok(!!stripArea, 'strip: the pattern area renders in the strip');
  eq(stripArea.dataset.stash, pick,
    'strip: the standing stash in its circle is the pick');
  const stripUndo = strip.querySelector('.pattern-play-undo');
  ok(!!stripUndo, 'strip Undo: the button Numbers has is on this page');
  eq(stripUndo.dataset.surface, 'strip',
    'strip Undo: it is the strip-surface button');
  eq(stripUndo.dataset.mode, 'undo', 'strip Undo: it stands in Undo mode');

  /* The tap opens the return visit: the stash is held on
   * the visit button's Redo face, the encounter steps aside
   * exactly as it stood, and the rotation does not move. */
  const wordAtStrip = currentWordId(dom);
  const rotationAtStrip = w.ReadingQuest.rotationText();
  stripUndo.click();
  ok(doc.body.classList.contains('pattern-entry'),
    'return visit: the tap re-opens the pattern step');
  const visitBtn = doc.querySelector('#celebrate-banner .pattern-play-undo');
  ok(!!visitBtn, 'return visit: the visit button is up');
  eq(visitBtn.dataset.mode, 'redo',
    'return visit: the held stash rides the Redo face');
  eq(sessionState(dom).patternPlay.stashHeld, pick,
    'return visit: the stash is held, not landed, not lost');
  eq(doc.getElementById('encounter').hidden, true,
    'return visit: the encounter stepped aside');
  eq(w.ReadingQuest.rotationText(), rotationAtStrip,
    'return visit: the rotation is untouched by the interlude');

  /* Redo, then Next: the SAME encounter resumes — banner
   * closed, sections restored, strip and stash and Undo
   * back above it — and the rotation never advanced. */
  visitBtn.click();
  eq(sessionState(dom).patternPlay.stash, pick,
    'redo: the pick is put back as the standing stash');
  nextBtn(dom).click();
  ok(!doc.body.classList.contains('pattern-entry'),
    'resume: the visit is left behind');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'resume: the banner closes over the encounter');
  eq(doc.getElementById('encounter').hidden, false,
    'resume: the encounter is back up');
  eq(currentWordId(dom), wordAtStrip,
    'resume: the same word resumes (' + wordAtStrip + ')');
  eq(w.ReadingQuest.rotationText(), rotationAtStrip,
    'resume: the rotation is byte-identical after the round trip');
  const stripUndoBack = strip.querySelector('.pattern-play-undo');
  ok(!!stripUndoBack && stripUndoBack.dataset.mode === 'undo',
    'resume: the strip Undo is offered again above the resumed word');

  /* The resumed encounter's win lands the pick, once. */
  completeCurrentWord(dom);
  eq(sessionState(dom).patternPlay.icons.length, 1,
    'resume: the pick lands on the resumed encounter\u2019s win');
  eq(sessionState(dom).patternPlay.icons[0], pick,
    'resume: the landed icon is the pick');
  eq(sessionState(dom).patternPlay.stash, null,
    'resume: the stash is spent by the landing');
  dom.window.close();
}

/* ---- the full row: a refused landing still consumes the
 * stash (the frozen-visit defect, 2026-12-29) ----
 * Imperfect play (random picks) fills the row to its cap
 * on the exploring path, where no unit ever completes it.
 * At the cap the placement is refused — but the standing
 * stash must still be consumed by the win, or it stands at
 * every later visit and the palette (which renders only
 * while choosing) never returns: the pattern step freezes
 * with a selection already made and no way to choose.
 * The landing's transaction veto is "nothing stood to
 * land", never the landing's null report. */
{
  const dom = boot(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const w = dom.window;
  const doc = w.document;
  let rngState = 777;
  const rnd = () => {
    rngState = (rngState * 1103515245 + 12345) % 2147483648;
    return rngState / 2147483648;
  };
  /* Brute-force completion: stages advance as words
   * repeat, so submit live keys (skipping ones already
   * tried at the current equation) until the party shows.
   * Wrong submits cost first-submit credit only — wins are
   * what this block counts. */
  const completeAnyWord = () => {
    const tried = {};
    for (let step = 0; step < 60; step++) {
      if (!doc.getElementById('celebrate-banner').hidden) return;
      const eq = doc.querySelector('.equation');
      const sig = eq ? eq.textContent : '';
      tried[sig] = tried[sig] || {};
      const key = [...doc.querySelectorAll('.wq-key-live')]
        .find((b) => !b.disabled && !tried[sig][b.dataset.letter]);
      ok(!!key, 'cap drive: a live key remains to try');
      tried[sig][key.dataset.letter] = true;
      key.click();
      doc.getElementById('wq-submit').click();
    }
    throw new Error('cap drive: the party never showed');
  };
  const play = () => sessionState(dom).patternPlay;

  /* Drive imperfect play until a visit arrives with the
   * row full (18 icons): pick there, so a stash stands for
   * the exercise whose win is the one the full row will
   * refuse to land. */
  let full = false;
  for (let cycle = 0; cycle < 40 && !full; cycle++) {
    completeAnyWord();
    nextBtn(dom).click();
    ok(doc.body.classList.contains('pattern-entry'),
      'cap drive: the pattern step follows the win');
    const btns = [...doc.querySelectorAll('.pattern-play-choice')];
    if (btns.length) btns[Math.floor(rnd() * btns.length)].click();
    if (play().icons.length === 18 && play().stash) full = true;
    nextBtn(dom).click();
  }
  ok(full, 'cap drive: the full-row state was reached');

  /* The win whose landing the full row refuses: the stash
   * is consumed anyway — it does not stand at the next
   * visit, and the step is choosing again. */
  completeAnyWord();
  eq(play().stash, null,
    'full row: the refused landing still consumed the stash');
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'full row: the pattern step still follows the win');
  ok(doc.querySelectorAll('.pattern-play-choice').length > 0,
    'full row: the palette is back — the step is choosing again');
  eq(play().icons.length, 18,
    'full row: the row itself is untouched by the refused landing');
  dom.window.close();
}

/* ---- decoding counts and visits the same way ---- */
{
  const dom = boot(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = dom.window.document;
  eq(ledgerTotal(dom), 0, 'decode: the shared ledger starts empty');
  const target = [...doc.querySelectorAll('.wq-chip')]
    .find((b) => b.dataset.role === 'target');
  ok(!!target, 'decode: the target choice is up');
  target.click();
  doc.getElementById('wq-submit').click();
  eq(ledgerTotal(dom), 1, 'decode: the decoding win counts identically');
  nextBtn(dom).click();
  ok(doc.body.classList.contains('pattern-entry'),
    'decode: the pattern step follows the decoding win');
  dom.window.close();
}

console.log('word-quest-pattern: ' + checks + ' checks passed');
