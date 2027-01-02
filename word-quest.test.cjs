'use strict';
/* Word Solve — the data and the engine: word data, keyboard
 * windows, the decided rotation algorithm, stages/promotion/
 * retirement/rest rules, and naked words. The page half (arrival,
 * state links, settings-shaped sessions, the Back anchor, the
 * catalog) lives in word-quest-page.test.cjs, split at the size
 * cap. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const W = require('./reading-words.js');
const R = require('./reading-rotation.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- word data + keyboard windows ---- */
{
  eq(W.WORDS.length, 30, 'the grown bank: thirty words');
  for (const w of W.WORDS) {
    eq(typeof w.sounds, 'number',
      `${w.id} carries a sound count (the settings length measure)`);
  }
  ok(W.WORDS.slice(0, 6).every((w) => w.sounds === 3), 'the original starters are all 3 sounds — segmenting load, not letters');
  const cat = W.wordById('cat');
  deep(cat.units.map((u) => u.g), ['c', 'a', 't'], 'cat units');
  eq(cat.rival.pos, 0, 'cat rival is at the first sound');
  ok(cat.rival.text.includes('KITE'), 'cat rival names its word');

  const cw = W.windowsFor('c');
  eq(cw.length, 3, 'c has three windows (one per position)');
  deep(cw.map((w) => w.letters.join('')).sort(), ['cvb', 'xcv', 'zxc'], 'c windows are consecutive keyboard groups');
  deep(cw.map((w) => w.pos).sort(), [0, 1, 2], 'c can sit 1st, 2nd, 3rd');
  deep(W.windowsFor('a').map((w) => w.letters.join('')), ['asd'],
    'a is a row edge: only one window');
  deep(W.windowsFor('l').map((w) => w.letters.join('')), ['jkl'],
    'l is a row edge: only one window');
  for (const w of W.WORDS) {
    for (const u of w.units) {
      for (const g of u.g) { // units are spelled letter by letter
        ok(W.windowsFor(g).length >= 1, `window exists for ${g}`);
        for (const win of W.windowsFor(g)) {
          eq(win.row.indexOf(win.letters.join('')), win.start, 'window letters are consecutive in their row');
        }
      }
    }
  }
  deep(W.displayRows('c'), ['zxcvbnm', 'asdfghjkl'], 'c shows the Z-row and the A-row');
  eq(W.chantDisplay(cat, 0), 'CAT — kuh, kuh — CAT', 'edge chant: word, the sound alone twice, word — no fragments');
  eq(W.chantDisplay(cat, 2), 'CAT — tuh, tuh — CAT', 'last-letter chant: the same edge pattern');
  eq(W.chantDisplay(W.wordById('taco'), 2), 'TACO — kuh, kuh, kuh — TACO', 'middle-sound chant: the sound alone three times');
  /* Window randomization: every valid window position occurs
   * for a mid-row letter — the target is NOT pinned to one spot. */
  for (const letter of ['c', 't']) {
    const posSeen = new Set();
    const rng = mulberry(42);
    for (let i = 0; i < 600; i++) posSeen.add(W.pickWindow(letter, rng).pos);
    deep([...posSeen].sort(), [0, 1, 2], `all three window positions occur for ${letter}`);
  }

  /* Rival trios: target + true rival + one same-row neighbour. */
  eq(cat.rival.letter, 'k', 'cat rival letter is k');
  eq(cat.rival.example, 'KITE', 'cat rival example word is KITE');
  eq(W.rivalTrio(cat, 0, mulberry(1)).rivalId, 'kite', 'the trio names the rival word (its tap chants it)');
  ok(cat.rival.line.includes('KITE'), 'cat rival tap line names KITE');
  const sun = W.wordById('sun');
  eq(sun.rival.letter, 'c', 'sun rival letter is c');
  eq(sun.rival.example, 'CITY', 'sun rival example word is CITY');
  const seenNear = new Set();
  for (let s = 1; s <= 40; s++) {
    const rt = W.rivalTrio(cat, 0, mulberry(s));
    eq(rt.items.length, 3, 'rival trio has exactly three keys');
    const kc = rt.items.find((i) => i.g === 'k');
    const cc = rt.items.find((i) => i.g === 'c');
    const nn = rt.items.find((i) => i.role === 'neighbour');
    ok(kc.row < cc.row, 'K sits above C (home row over bottom row)');    ok(kc.x > cc.x, 'K sits to the right of C');
    eq(nn.row, cc.row, 'the neighbour shares the target row');
    ok(Math.abs(nn.col - cc.col) === 1, 'the neighbour is immediately beside C');
    seenNear.add(rt.neighbour);
  }
  deep([...seenNear].sort(), ['v', 'x'], 'the neighbour side is random: both x and v occur across draws');
  const rtSun = W.rivalTrio(sun, 0, mulberry(2));
  const sIt = rtSun.items.find((i) => i.g === 's');
  const cIt = rtSun.items.find((i) => i.g === 'c');
  ok(cIt.row > sIt.row && cIt.x > sIt.x, 'for SUN, C sits below-right of S');
  eq(W.rivalTrio(W.wordById('dog'), 0, mulberry(1)), null, 'dog has no rival: no rival trio');
  eq(W.rivalTrio(cat, 1, mulberry(1)), null, 'the cat rival applies only at its own position');
}

/* ---- rotation: the decided algorithm ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(7) });
  rot.seed(['cat', 'dog', 'sun']);
  const lastSeen = {};
  let prev = null;
  let rescues = 0, flips = 0;
  for (let turn = 0; turn < 300; turn++) {
    const pick = rot.next();
    ok(pick.id !== prev, 'never back-to-back');
    if (prev !== null && lastSeen[pick.id] !== undefined) {
      const gap = turn - lastSeen[pick.id] - 1;
      ok(gap >= 1 && gap <= 3, `gap for ${pick.id} in {1,2,3}, got ${gap}`);
    }
    lastSeen[pick.id] = turn;
    prev = pick.id;
    if (pick.via === 'rescue') rescues++;
    if (pick.via === 'flip') flips++;
    const cs = Object.values(rot.counters);
    if (new Set(cs).size !== cs.length) {
      // The one documented exception: the entry edge, where a
      // word that just entered sits frozen at 3 beside the word
      // already holding 3 until the older rescue fires.
      const dup = cs.find((v, i) => cs.indexOf(v) !== i);
      ok(dup === 3 && rot.snapshot().debutId,
        'counters all different after a turn (or the debut freeze)');
    }
    // Random outcomes: mostly eliminations, sometimes first-tap.
    rot.record(pick.id, { firstTap: turn % 5 === 0, naked: false });
    eq(rot.active.length, 3, 'rotation always holds three words');
    // A word that left (rested, retired) starts a new gap when
    // it comes back; forget it while it is away.
    const activeIds = rot.active.map((w) => w.id);
    for (const id of Object.keys(lastSeen)) {
      if (!activeIds.includes(id)) delete lastSeen[id];
    }
  }
  ok(rescues > 0, 'rescues fire');
  ok(flips > 0, 'coin-flips fire');
}

/* ---- rotation: rescue is a deadline ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(1) });
  rot.restore({
    active: [
      { id: 'cat', stage: 2, streak: 1, encounters: 4, firstTaps: 2, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 3, firstTaps: 1, read: false },
      { id: 'sun', stage: 3, streak: 2, encounters: 6, firstTaps: 4, read: false }],
    counters: { cat: 3, dog: 1, sun: 2 }, retired: [], parked: [],
    lastPlayed: 'dog', debutId: null, log: [] });
  const pick = rot.next();
  eq(pick.id, 'cat', 'the word at counter 3 is rescued');
  eq(pick.via, 'rescue', 'rescue, not a flip');
}

/* ---- stages: promotion, retirement, rest ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(3) });
  rot.seed(['cat', 'dog', 'sun']);
  for (let i = 0; i < 3; i++) {
    rot.forcePlay('cat');
    deep(rot.record('cat', { firstTap: true, naked: false }),
      i < 2 ? [] : ['promoted'], 'third first-tap in a row promotes');
  }
  eq(rot.entry('cat').stage, 2, 'cat promoted to stage 2');
  eq(rot.entry('cat').streak, 0, 'streak resets on promotion');
  rot.forcePlay('cat');
  rot.record('cat', { firstTap: false, naked: false });
  eq(rot.entry('cat').streak, 0, 'a slip banks nothing at the new stage');
  // Banked, not consecutive: first-tap, slip, first-tap, first-tap
  // still promotes — a slip never erases banked completions.
  rot.forcePlay('cat');
  rot.record('cat', { firstTap: true, naked: false });
  rot.forcePlay('cat');
  rot.record('cat', { firstTap: false, naked: false });
  eq(rot.entry('cat').streak, 1, 'a slip does not erase a banked completion');
  rot.forcePlay('cat');
  rot.record('cat', { firstTap: true, naked: false });
  rot.forcePlay('cat');
  deep(rot.record('cat', { firstTap: true, naked: false }), ['promoted'],
    'the third banked completion promotes, slips notwithstanding');
  eq(rot.entry('cat').stage, 3, 'cat promoted to stage 3 on banked completions');

  const rot2 = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(5) });
  rot2.restore({
    active: [
      { id: 'pig', stage: 4, streak: 2, encounters: 8, firstTaps: 7, read: false },
      { id: 'cat', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false }],
    counters: { pig: 0, cat: 2, dog: 1 }, retired: [], parked: [],
    lastPlayed: 'pig', debutId: null, log: [] });
  rot2.forcePlay('pig');
  deep(rot2.record('pig', { firstTap: true, naked: false }), ['retired'],
    'stage-4 streak of three retires the word');
  ok(rot2.retired.includes('pig'), 'pig is retired');
  eq(rot2.active.length, 3, 'the slot refilled');
  const entered = rot2.active.find((w) => w.id !== 'cat' && w.id !== 'dog');
  eq(rot2.counters[entered.id], 3, 'the new word enters at counter 3');
  // Entry edge: cat was already at counter 3 when the new word entered,
  // so cat's rescue fires first and the debut follows immediately
  // after (the new word's counter is frozen at 3).
  let debut = null;
  for (let i = 0; i < 3 && !debut; i++) {
    const p = rot2.next();
    if (p.id === entered.id) debut = p;
    else rot2.record(p.id, { firstTap: false, naked: false });
  }
  ok(debut, 'the new word debuts within three turns');
  eq(debut.via, 'debut', 'the debut arrives via the rescue');

  const rot3 = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(9) });
  rot3.seed(['cat', 'dog', 'sun']);
  let events = [];
  for (let i = 0; i < 5; i++) {
    rot3.forcePlay('dog');
    events = rot3.record('dog', { firstTap: false, naked: false });
  }
  deep(events, ['rested'], 'five encounters at a stage without promoting: the word rests');
  const restedDog = rot3.resting.find((w) => w.id === 'dog');
  ok(restedDog, 'dog is resting');
  eq(restedDog.encounters, 5, 'the rested word keeps its encounters (progress kept)');
  eq(rot3.active.length, 3, 'the rested slot refilled');
  ok(!rot3.active.some((w) => w.id === 'dog'), 'the rested word left the rotation');

  // A rested word resumes with its progress once no fresh word
  // is standing: a four-word bank, worked through by rests.
  const rot5 = R.create({ wordIds: ['cat', 'dog', 'sun', 'pig'], rng: mulberry(21) });
  rot5.seed(['cat', 'dog', 'sun']);
  for (let i = 0; i < 5; i++) {
    rot5.forcePlay('dog');
    rot5.record('dog', { firstTap: i === 0, naked: false });
  }
  ok(rot5.resting.some((w) => w.id === 'dog'), 'dog rests with a banked completion');
  ok(rot5.active.some((w) => w.id === 'pig'), 'the fresh word took the slot');
  for (let i = 0; i < 5; i++) {
    rot5.forcePlay('pig');
    rot5.record('pig', { firstTap: false, naked: false });
  }
  const resumed = rot5.entry('dog');
  ok(resumed, 'with no fresh word standing, the rested word resumes');
  eq(resumed.encounters, 5, 'the resumed word kept its encounters');
  eq(resumed.streak, 1, 'the resumed word kept its banked completion');
  eq(resumed.tenure, 0, 'the resumed word starts a fresh stage tenure');
}

/* ---- breadth under realistic play (the 2026-12-29 blocker) ----
 * Mixed play — a first-tap about half the time, slips and
 * Hear-agains between — must meet the bank, not just the seed
 * trio: the first new word inside a first sitting and at least
 * five distinct words inside thirty encounters, at both default
 * spans (encoding 3–3, decoding 3–4). (The sealed rotation this
 * replaced met exactly three, and a new word never arrived.) */
{
  const bankOf = (ids) => W.WORDS.map((w) => w.id)
    .filter((id) => ids.includes(W.wordById(id).sounds));
  for (const [label, bank] of [['encoding', bankOf([3])], ['decoding', bankOf([3, 4])]]) {
    const outcomes = mulberry(7);
    const rot = R.create({ wordIds: bank, rng: mulberry(42) });
    rot.seed(bank);
    const seen = [];
    let pick = { id: bank[0] };
    rot.forcePlay(pick.id);
    for (let turn = 0; turn < 30; turn++) {
      seen.push(pick.id);
      rot.record(pick.id, { firstTap: outcomes() < 0.5, naked: false });
      if (turn < 29) pick = rot.next();
    }
    const distinct = new Set(seen);
    ok(distinct.size >= 5,
      `${label}: mixed play meets at least five words in 30 encounters, got ${distinct.size}`);
    const firstNew = seen.findIndex((id) => !bank.slice(0, 3).includes(id));
    ok(firstNew >= 0 && firstNew < 15,
      `${label}: the first new word arrives inside a first sitting, at encounter ${firstNew + 1}`);
  }
}

/* ---- naked words ---- */
{
  const rot = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(11) });
  rot.restore({
    active: [
      { id: 'sun', stage: 5, streak: 0, encounters: 9, firstTaps: 6, read: false },
      { id: 'cat', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false }],
    counters: { sun: 0, cat: 2, dog: 1 }, retired: ['sun'], parked: [],
    lastPlayed: 'sun', debutId: null, log: [] });
  rot.forcePlay('sun');
  deep(rot.record('sun', { firstTap: true, naked: true }), ['naked-read'],
    'a naked success is recorded distinctly');
  ok(rot.retired.includes('sun'), 'a read word stays retired');
  eq(rot.active.length, 3, 'the naked slot refilled');

  const rot4 = R.create({ wordIds: W.WORDS.map((w) => w.id), rng: mulberry(13) });
  rot4.restore({
    active: [
      { id: 'sun', stage: 5, streak: 0, encounters: 9, firstTaps: 6, read: false },
      { id: 'cat', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false },
      { id: 'dog', stage: 1, streak: 0, encounters: 0, firstTaps: 0, read: false }],
    counters: { sun: 0, cat: 2, dog: 1 }, retired: ['sun'], parked: [],
    lastPlayed: 'sun', debutId: null, log: [] });
  rot4.forcePlay('sun');
  deep(rot4.record('sun', { firstTap: false, naked: false }), ['naked-missed'],
    'a scaffolded naked finish is a miss');
  eq(rot4.entry('sun').stage, 4, 'the word returns to stage-4 work');
  ok(!rot4.retired.includes('sun'), 'the word is no longer retired');
}

/* ---- the token discipline (2026-12-29, refined 2027-01-02) ----
 * Every BEGIN takes its OWN token: a begin that rides the
 * live token shares whatever chain is stepping under it,
 * and the channel's same-token guard swallows the new plan
 * whole — the defect that ate rival answers (device,
 * 2026-12-29). TAP entries are the one exception, and the
 * exception is the point (2027-01-02): a tap passes the
 * STANDING token into the channel, whose tap entries take
 * their fresh token at the sound point, after the
 * narration-hold yield — so a yielded tap never moves the
 * page token a held narration's step guard reads (the
 * bump-at-the-call-site cut the stage-4 blend at its next
 * boundary), while a sounding tap still cuts the one-shot
 * before it. Pinned on the source so no door drifts. */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const controller = read('word-quest.js');
  ok(/voices\.speakLetter\(chantToken/.test(controller) &&
     /voices\.speakWord\(chantToken/.test(controller) &&
     /voices\.speakBlend\(\+\+chantToken/.test(controller),
    'token discipline: the tap doors pass the standing token; the blend, a begin, bumps');
  ok(!/voices\.speakLetter\(\+\+chantToken/.test(controller) &&
     !/voices\.speakWord\(\+\+chantToken/.test(controller),
    'token discipline: no tap door bumps at the call site — the bump lives at the channel’s sound point');
  const channelSrc = read('reading-letter-channel.js');
  ok(channelSrc.includes('shared.bumpToken ? shared.bumpToken() : token'),
    'token discipline: the channel’s tap entries take their fresh token where they sound, past the hold yield');
  const chantSrc = read('reading-chant.js');
  ok(chantSrc.includes('deps.bumpToken()') &&
     !/speakRivalResponse\(deps\.token\(\)/.test(chantSrc),
    'token discipline: the chant module dispatches only on bumped tokens');
}

/* ---- one plan builder, one alternation state ----
 * Every plan the clip channel plays — chant, correct,
 * rival, letter, blend — is composed through the plan
 * builders' ONE alternating builder (buildPlan), its parts
 * gated by the builders' own vouched gates, and every lead
 * is drawn from the channel's ONE alternation state
 * (takeLead). The letter half once kept all three a second
 * time: its own flip-flop (so which voice led a tap depended
 * on which factory spoke last), its own read of the letter
 * manifest, and a hand-rolled blend whose whole word was
 * pushed in a fixed voice — on even-unit words it repeated
 * the previous part's voice instead of alternating. */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const letterSrc = read('reading-letter-channel.js');
  const voicesSrc = read('reading-voices.js');
  const decodeSrc = read('reading-trace.js', 'reading-decode.js');
  ok(!/letterLeadGirl/.test(letterSrc) && !/letterLeadGirl/.test(voicesSrc),
    'one alternation: no second lead flip-flop in either channel half');
  ok(!/ReadingLetterClips/.test(letterSrc),
    'one gate source: the letter half reads no manifest except through the plan builders');
  ok(letterSrc.includes('buildPlan') && letterSrc.includes('pushSoundMiddle') &&
     letterSrc.includes('takeLead'),
    'one builder: the blend is built by the shared plan builder, gates and lead included');
  ok(voicesSrc.includes('takeLead: takeLead'),
    'one alternation: the channel hands its lead state to the letter half');
  const submitSrc = read('reading-submit.js');
  ok(submitSrc.includes('almostWordLineFor') && !decodeSrc.includes("'almost-' +") &&
     !submitSrc.includes("'almost-' +"),
    'one line source: decoding names its rival line through the plan builders');
}
{
  /* The blend, driven against a capturing channel: HAMMER
   * has four units, so the old hand-derived whole-word
   * voice repeats the last sound's; through the one builder
   * the voices strictly alternate, whole word included, and
   * the next plan draws the next lead from the same state. */
  const dom = new JSDOM('', { runScripts: 'outside-only' });
  const w = dom.window;
  w.fetch = () => {};
  w.AudioContext = function () {};
  w.ReadingLetterClips = { sounds: { huh: true, ah: true, mmm: true,
      er: true, kuh: true, tuh: true }, names: { c: true } };
  const load = (f) => w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  load('reading-words.js'); load('reading-plans.js');
  load('narration-hold.js');
  load('reading-letter-channel.js');
  const captured = [];
  let leadCalls = 0;
  const letters = w.ReadingLetterChannel.create({
    narration: w.NarrationHold.create(),
    registry: () => ({ clips: { hammer: {}, cat: {} } }),
    takeLead: () => { leadCalls++; return leadCalls % 2 === 1; },
    visualChant: () => { captured.push('visual'); },
    startClipChant: (token, plan, onend) => { captured.push(plan); if (onend) onend(false); }
  });
  letters.speakBlend(1, w.ReadingWords.wordById('hammer'), null, null);
  deep(Array.from(captured[0], (p) => p[0]), ['girl', 'boy', 'girl', 'boy', 'girl'],
    'blend: voices strictly alternate across an even-unit word, whole word included');
  deep(Array.from(captured[0], (p) => p[1]),
    ['letter-sound-huh', 'letter-sound-ah', 'letter-sound-mmm',
     'letter-sound-er', 'hammer'],
    'blend: the units in order, then the whole word');
  captured.length = 0;
  letters.speakBlend(2, w.ReadingWords.wordById('cat'), null, null);
  deep(Array.from(captured[0], (p) => p[0]), ['boy', 'girl', 'boy', 'girl'],
    'blend: the next plan draws the next lead from the same state');
  captured.length = 0;
  letters.speakLetter(3, 'sound', 'zzz', null, null, null);
  deep(captured, ['visual'], 'blend gates: an unvouched letter sound is silent');
  letters.speakLetter(4, 'sound', 'kuh', null, null, null);
  eq(captured[1][0][1], 'letter-sound-kuh',
    'blend gates: a vouched letter sound speaks its clip');
  dom.window.close();
}

/* ---- one completion door ----
 * A finish — encoding's, decoding's or the naked word's —
 * is recorded in the rotation and counted in the stats by
 * ONE recorder (ReadingSession.createRecorder), handed to
 * the operations through their shared contexts. The three
 * completions once each carried a verbatim copy of the
 * record + counting lines, and fixes landed in one copy at
 * a time (the completion sequence and its re-entry guard,
 * 2026-12-29). No operation module may touch the rotation's
 * record or the stats directly again. */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const sessionSrc = read('reading-session.js');
  const controller = read('word-quest.js');
  const decodeSrc = read('reading-decode.js');
  const nakedSrc = read('reading-naked.js');
  ok(sessionSrc.includes('createRecorder') &&
     controller.includes('createRecorder'),
    'one completion door: the recorder exists and the controller creates it');
  ok(decodeSrc.includes('recordCompletion(') &&
     !/rotation\.record|stats\./.test(decodeSrc),
    'one completion door: decoding records through the door, never directly');
  ok(nakedSrc.includes('recordCompletion(') &&
     !/rotation\.record|stats\./.test(nakedSrc),
    'one completion door: the naked word records through the door, never directly');
}

/* ---- one encounter-state construction ----
 * Every encounter's state comes from
 * ReadingSession.encounterState: the common shape is built
 * once, each operation declaring its own fields as extras.
 * The four encounters once built the object by hand and the
 * copies had drifted — the naked scaffold takeover's state
 * omitted locked / complete / choicesShown / liveFor /
 * liveSet and survived only on falsy reads. No hand-built
 * encounter literal may come back. */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  ok(read('reading-session.js').includes('encounterState'),
    'one encounter state: the factory exists');
  ok(read('word-quest.js').includes('encounterState(') &&
     !/cur = \{\s*id:/.test(read('word-quest.js')),
    'one encounter state: encoding builds through the factory');
  ok(read('reading-decode.js').includes('encounterState(') &&
     !/setCur\(\{\s*id:/.test(read('reading-decode.js')),
    'one encounter state: decoding builds through the factory');
  ok(read('reading-naked.js').includes('encounterState(') &&
     !/setCur\(\{\s*id:/.test(read('reading-naked.js')),
    'one encounter state: the naked word builds through the factory');

  const dom = new JSDOM('<!DOCTYPE html><body></body>',
    { runScripts: 'outside-only', url: 'https://example.test/' });
  dom.window.eval(read('reading-session.js'));
  const RS = dom.window.ReadingSession;
  const plain = (o) => JSON.parse(JSON.stringify(o));
  const base = plain(RS.encounterState('cat', 2, { id: 'cat' }));
  deep(base, { id: 'cat', stage: 2, word: { id: 'cat' }, pos: 0,
    clean: true, wrong: {}, locked: {}, complete: false,
    choicesShown: false, liveFor: null, liveSet: null, preview: null },
    'one encounter state: the factory builds the full common shape');
  const taken = plain(RS.encounterState('cat', 4, { id: 'cat' },
    { letterIdx: 0, clean: false }));
  ok(taken.clean === false && taken.letterIdx === 0 &&
     taken.locked && taken.complete === false,
    'one encounter state: extras override and add, the shape stays whole');
  const a = RS.encounterState('cat', 1, { id: 'cat' });
  const b = RS.encounterState('dog', 1, { id: 'dog' });
  a.wrong.c = true; a.locked.k = true;
  ok(!b.wrong.c && !b.locked.k,
    'one encounter state: each encounter gets its own wrong/locked maps');
  dom.window.close();
}

/* ---- one scenario classification ----
 * Which scenarios are "pinned" (their seed fixes the word,
 * so the settings span must not filter the bank first) is
 * DERIVED from the seed table — Object.keys(SEEDS), plus the
 * two span-shaped links. It was once restated by hand inside
 * create() as a third list naming the same fact as SEEDS and
 * SCENARIOS; a seed added without updating that list would
 * have been silently span-filtered. No hand list may return,
 * and every seeded scenario must be a catalog scenario (a
 * seed the catalog does not know is a state link that can
 * never arrive). */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const sessionSrc = read('reading-session.js');
  ok(sessionSrc.includes('Object.keys(SEEDS)') &&
     !/pinnedScenario = \[/.test(sessionSrc),
    'one classification: pinned is derived from SEEDS, never restated by hand');
  const dom = new JSDOM('<!DOCTYPE html><body></body>',
    { runScripts: 'outside-only', url: 'https://example.test/' });
  dom.window.eval(sessionSrc);
  const RS = dom.window.ReadingSession;
  ok(RS.SEED_KEYS.length >= 10 &&
     RS.SEED_KEYS.every((k) => RS.SCENARIOS.indexOf(k) >= 0),
    'one classification: every seeded scenario is a catalog scenario');
  dom.window.close();
}

console.log(`word-quest: ${checks} checks passed`);
