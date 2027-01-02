'use strict';
/* Word Solve (word-quest.html): the grown word bank —
 * integrity of the data itself (graphemes join to the word, one
 * unit per sound, tiers in order, a picture for every word),
 * the sound-range made real (single-count spans stand on their
 * own words; the wide span really draws 4- and 5-sound words),
 * and the bank's state links (sounds4, sounds5, digraph).
 * Run: NODE_PATH=<jsdom> node reading-bank.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const W = require('./reading-words.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- bank integrity ---- */
{
  eq(W.WORDS.length, 30, 'the bank is thirty words — a reviewable size');
  const byCount = { 3: 0, 4: 0, 5: 0 };
  for (const w of W.WORDS) byCount[w.sounds]++;
  eq(byCount[3], 13, 'thirteen 3-sound words');
  eq(byCount[4], 10, 'ten 4-sound words');
  eq(byCount[5], 7, 'seven 5-sound words');

  const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
  const ids = new Set();
  let lastSounds = 0;
  const lastTier = { 3: 0, 4: 0, 5: 0 };
  for (const w of W.WORDS) {
    ok(!ids.has(w.id), `${w.id}: id is unique`);
    ids.add(w.id);
    eq(w.id, w.word, `${w.id}: id is the word`);
    eq(w.units.map((u) => u.g).join(''), w.word,
      `${w.id}: the graphemes join to the word`);
    eq(w.units.length, w.sounds,
      `${w.id}: one unit per sound (segmentation count = sound count)`);
    for (const u of w.units) {
      ok(/^[a-z]+$/.test(u.g), `${w.id}: unit "${u.g}" is plain letters`);
      ok(typeof u.sound === 'string' && u.sound.length > 0,
        `${w.id}: unit "${u.g}" carries its sound`);
    }
    ok(w.tier >= 1 && w.tier <= 4, `${w.id}: tier is 1–4`);
    ok(w.sounds >= lastSounds, 'the bank is ordered by sound count');
    lastSounds = w.sounds;
    ok(w.tier >= lastTier[w.sounds],
      `${w.id}: tiers never go backwards within a sound count`);
    lastTier[w.sounds] = w.tier;
    ok(html.includes(`<symbol id="${w.pic}"`),
      `${w.id}: its picture symbol exists in the page`);
    ok(w.emoji && typeof w.emoji.name === 'string' && w.emoji.name.length > 0,
      `${w.id}: it records its Fluent Emoji asset name`);
    ok(w.emoji && /^[0-9A-F]{4,6}( [0-9A-F]{4,6})*$/.test(w.emoji.cp),
      `${w.id}: it records its Fluent codepoint(s)`);
    if (w.rival) {
      const r = w.rival;
      ok(r.pos >= 0 && r.pos < w.units.length,
        `${w.id}: the rival position is a real position`);
      eq(w.units[r.pos].g.length, 1,
        `${w.id}: a rival lives only on a single-letter unit`);
      eq(r.letter.length, 1, `${w.id}: the rival is one letter`);
      ok(r.letter !== w.units[r.pos].g,
        `${w.id}: the rival differs from the target letter`);
      ok(r.line.includes(r.example) && r.text.includes(r.example),
        `${w.id}: the rival line and party text name its example word`);
      ok(r.text.includes(w.word.toUpperCase()),
        `${w.id}: the rival party text names the word itself`);
    }
  }
  eq(W.WORDS.filter((w) => w.emoji).length, 30,
    'every word in the bank carries a Fluent mapping (no custom remainder)');
  eq(new Set(W.WORDS.map((w) => w.emoji.cp)).size, 30,
    'no two words share a Fluent pictogram');
  ok(!W.wordById('sofa') && !W.wordById('muffin'),
    'sofa and muffin are out (no unambiguous Fluent pictogram)');
  ok(W.wordById('taco') && W.wordById('rabbit'),
    'taco and rabbit replaced them at the same counts and tiers');
  const list = W.bankListText();
  for (const w of W.WORDS) {
    ok(list.includes(w.word), `the grown-up bank list names ${w.word}`);
  }
  ok(list.includes('silent e: cake · kite'),
    'the bank list groups by count and tier');
}

/* ---- the page, its range, and the new state links ---- */
const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url, rngValue) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function bootWithSettings(url, record, rngValue) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  if (typeof rngValue === 'function') w.Math.random = rngValue;
  else if (rngValue !== undefined) w.Math.random = () => rngValue;
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  if (record) w.WordQuestSettings.write(record);
  for (const src of scripts.slice(2)) w.eval(src);
  return dom;
}
function activeIds(doc) {
  return doc.defaultView.ReadingQuest.rotationText()
    .split('\n').slice(0, 3).map((l) => l.split(' ')[0]);
}

{
  // Single-count spans stand on their own words — the range is
  // real now, at both ends of the bank.
  const d4 = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 4, maxSounds: 4 });
  eq(activeIds(d4.window.document).join(','), 'taco,hammer,train',
    'range 4–4: the rotation is the first 4-sound words, in bank order');
  d4.window.close();
  const d5 = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 5, maxSounds: 5 });
  const ids5 = activeIds(d5.window.document);
  eq(ids5.join(','), 'melon,lemon,robot',
    'range 5–5: a narrow span still yields a playable rotation of three');
  ok(ids5.every((id) => W.wordById(id).sounds === 5),
    'range 5–5: every active word has 5 sounds');
  d5.window.close();
  const d3 = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 3, maxSounds: 3 });
  ok(activeIds(d3.window.document)
    .every((id) => W.wordById(id).sounds === 3),
    'range 3–3: only 3-sound words take turns');
  d3.window.close();
}
{
  // The sounds4 link IS the range: TACO, four slots, 4-sound
  // rotation, straight onto the keyboard (chant skipped).
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds4');
  const doc = dom.window.document;
  eq(doc.getElementById('pic-use').getAttribute('href'), '#pic-taco',
    'sounds4: the first encounter is TACO');
  eq(doc.querySelectorAll('#word-equation > span').length, 4, 'sounds4: four slots');
  eq(doc.querySelectorAll('#word-equation > span')[0].textContent, '?',
    'sounds4: stage 1 blanks the first sound');
  eq(doc.getElementById('trio-zone').hidden, false,
    'sounds4: the keyboard is already up');
  ok(activeIds(doc).every((id) => W.wordById(id).sounds === 4),
    'sounds4: the whole rotation is 4-sound words');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds5');
  const doc = dom.window.document;
  eq(doc.getElementById('pic-use').getAttribute('href'), '#pic-melon',
    'sounds5: the first encounter is MELON');
  eq(doc.querySelectorAll('#word-equation > span').length, 5, 'sounds5: five slots');
  ok(activeIds(doc).every((id) => W.wordById(id).sounds === 5),
    'sounds5: the whole rotation is 5-sound words');
  dom.window.close();
}
{
  // The digraph link: FISH at stage 2 — the sh is spelled letter
  // by letter on the same keyboard, and the word completes.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph');
  const doc = dom.window.document;
  eq(doc.getElementById('pic-use').getAttribute('href'), '#pic-fish',
    'digraph: the encounter is FISH');
  ok(dom.window.ReadingQuest.chantText().includes('shh, shh'),
    'digraph: the chant names the sh sound');
  const slots = () => [...doc.querySelectorAll('#word-equation > span')];
  /* The seats + submit-together design (Matt, 2027-01-01,
   * re-pinned here 2027-01-02 — this block still pinned the
   * per-letter-submit choreography the amendment replaced,
   * and the branch's gate drop had kept the suite from
   * running on it): the sh unit renders ONE SEAT PER
   * LETTER — the asked seat with its '?', the waiting seat
   * without — taps ENTER the pair, and ONE submit judges
   * it whole. */
  eq(slots().length, 4, 'digraph: the sh unit stands as two seats');
  eq(slots()[2].textContent, '?', 'digraph: the first seat asks');
  ok(slots()[2].classList.contains('q'), 'digraph: the first seat is the asked box');
  ok(slots()[3].classList.contains('q-wait'), 'digraph: the second seat waits');
  eq(slots()[3].textContent.includes('?'), false,
    'digraph: the waiting seat has no question mark yet');
  const live = (letter) => [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter);
  ok(live('s'), 'digraph: s is a live choice for the first letter of sh');
  live('s').click();
  ok(slots()[2].querySelector('.wq-preview-letter'),
    'digraph: the standing s is the preview — standing, not yet filled');
  eq(slots()[2].querySelector('.wq-preview-letter').textContent.toLowerCase(), 's',
    'digraph: the tapped s stands in its seat');
  eq(slots()[3].textContent, '?', 'digraph: the question mark moved to the h seat');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'digraph: half a grapheme is not a completion');
  eq(doc.getElementById('wq-submit').hidden, true,
    'digraph: a partial pair cannot be submitted');
  ok(live('h'), 'digraph: h is a live choice for the second letter of sh');
  live('h').click();
  eq(doc.getElementById('wq-submit').hidden, false,
    'digraph: the pair arms the submit when every seat stands filled');
  doc.getElementById('wq-submit').click();
  /* The reveal boxes the grapheme's letters SEPARATELY
   * (Matt, 2027-01-02 — the FISH ruling): the pair stands
   * as two slots spelling sh between them, exactly one of
   * them wearing the revealed box. */
  eq(slots().length, 4, 'digraph: the revealed pair stands as two slots');
  eq(slots()[2].textContent + slots()[3].textContent, 'sh',
    'digraph: the grapheme is spelled, across its two slots');
  eq(slots().filter((s) => s.classList.contains('revealed')).length, 1,
    'digraph: exactly one of the pair wears the revealed box');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'digraph: completing the grapheme completes the word, in place');
  dom.window.close();
}
{
  // The edge-case experiment links (2026-12-29): one seed per
  // newly-won sound, landing on the encounter whose chant the
  // win upgraded — CAKE stage 3 (ay middle), SUN stage 3
  // (uh middle), HAMMER stage 2 (er final). Each chant text
  // names its sound's repeats; before the experiment these
  // chants were whole / whole.
  const cases = [
    ['cake-middle', 'cake', 'ay, ay', 1, '?'],
    ['sun-middle', 'sun', 'uh, uh', 1, '?'],
    ['hammer-final', 'hammer', 'er, er', 3, '??'],
  ];
  for (const [scenario, id, chant, slotIdx, blank] of cases) {
    const dom = boot(`https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=${scenario}`);
    const doc = dom.window.document;
    eq(doc.getElementById('pic-use').getAttribute('href'), `#pic-${id}`,
      `${scenario}: the encounter is ${id.toUpperCase()}`);
    ok(dom.window.ReadingQuest.chantText().includes(chant),
      `${scenario}: the chant names the won sound (${chant})`);
    const slots = [...doc.querySelectorAll('#word-equation > span')];
    if (blank === '??') {
      /* A two-letter target renders as seats now (the
       * digraph design): the asked seat's '?' plus its
       * waiting partner — the slot starts blank for both
       * letters, one seat each. */
      eq(slots[slotIdx].textContent, '?',
        `${scenario}: the target's first seat starts blank`);
      ok(slots[slotIdx + 1] && slots[slotIdx + 1].classList.contains('q-wait'),
        `${scenario}: the target's second seat waits blank`);
    } else {
      eq(slots[slotIdx].textContent, blank,
        `${scenario}: the target slot starts blank`);
    }
    dom.window.close();
  }
}
{
  // The wide span really draws the whole bank. Play UNCLEAN
  // encounters (a wrong key first, then the right ones — the
  // right key always derived from the page's own slots and the
  // word data): ten of those park a word and its slot refills,
  // so the bank's depths rotate in fast. The rng is a variable
  // the page reads live: mid-bank draws first, end-of-bank
  // draws after the switch.
  let rngVal = 0.5;
  const dom = bootWithSettings(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    { minSounds: 3, maxSounds: 5 }, () => rngVal);
  const doc = dom.window.document;
  const seen = new Set();
  function currentWordId() {
    return doc.getElementById('pic-use').getAttribute('href').replace('#pic-', '');
  }
  function playOne() {
    const word = W.wordById(currentWordId());
    const slotEls = [...doc.querySelectorAll('#word-equation > span')];
    const idx = slotEls.findIndex((s) => s.classList.contains('q'));
    const unit = word.units[idx].g;
    const wrong = [...doc.querySelectorAll('.wq-key-live')].find((b) =>
      !b.disabled && b.dataset.letter !== unit.charAt(0) &&
      b.dataset.letter !== unit.charAt(1));
    if (wrong) { // unclean: no first-submit, ever
      wrong.click();
      doc.getElementById('wq-submit').click();
    }
    for (let guard = 0; guard < 24; guard++) {
      if (!doc.getElementById('celebrate-banner').hidden) break;
      const els = [...doc.querySelectorAll('#word-equation > span')];
      const at = els.findIndex((s) => s.classList.contains('q'));
      const got = els[at].textContent.replace(/\?/g, '');
      const letter = W.wordById(currentWordId()).units[at].g.charAt(got.length);
      const btn = [...doc.querySelectorAll('.wq-key-live')]
        .find((b) => b.dataset.letter === letter && !b.disabled);
      ok(btn, `wide span: the right key (${letter}) is live`);
      btn.click();
      doc.getElementById('wq-submit').click();
    }
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'wide span: the encounter completes');
    doc.getElementById('new-mystery').click();
  }
  for (let turn = 0; turn < 36; turn++) {
    seen.add(currentWordId());
    playOne();
  }
  rngVal = 0.999;
  for (let turn = 0; turn < 30; turn++) {
    seen.add(currentWordId());
    playOne();
  }
  const counts = [...seen].map((id) => W.wordById(id).sounds);
  ok(counts.some((s) => s === 3), 'wide span: 3-sound words play');
  ok(counts.some((s) => s === 4), 'wide span: a 4-sound word rotates in');
  ok(counts.some((s) => s === 5), 'wide span: a 5-sound word rotates in');
  ok([...seen].every((id) => W.wordById(id).sounds >= 3 &&
    W.wordById(id).sounds <= 5), 'wide span: nothing outside the span plays');
  dom.window.close();
}
{
  // The bank list is the bank module's own text (the page no
  // longer renders it anywhere — the grown-up corner is gone).
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  eq(dom.window.document.getElementById('bank-list'), null,
    'the page renders no bank list — there is no grown-up corner');
  const list = dom.window.ReadingWords.bankListText();
  ok(list.includes('3 sounds') && list.includes('5 sounds'),
    'bank list: grouped by sound count');
  ok(list.includes('crayon'), 'bank list: the whole bank is listed');
  dom.window.close();
}

console.log(`reading-bank: ${checks} checks passed`);
