'use strict';
/* Word Solve — the chant and its surface (split from
 * word-quest.test.cjs at the size cap, 2026-12-28): the
 * chant's alternating voices in the DEFAULT flow (reading-
 * voices.js), its Hear again control, the case keys' SVG
 * icons, and the post-answer alphabet line (reading-
 * alpha.js). Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['product-flags.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-word-clips.js', 'reading-voices.js',
  'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

/* Async blocks (the canonical clip chant settles in promise
 * time, not eval time) collect here; the pass line waits for
 * all of them. */
const pending = [];

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) { return dom.window.document; }

/* Boot with a speech backend whose utterances end as soon as
 * they are spoken, and a chosen voice list: the chant chain
 * then runs to completion inside the boot, and every utterance
 * it made is in `heard`, in order. */
function bootVoices(url, voices, settings) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const heard = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { heard.push(u); if (u.onstart) u.onstart(); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return voices; }
  };
  w.eval(scripts[0]);
  w.eval(scripts[1]);
  if (settings) w.WordQuestSettings.write(settings);
  for (const src of scripts.slice(2)) w.eval(src);
  return { dom, heard };
}

/* ---- Shift/Caps wear SVG icons; Hear again (Matt, 2026-12-28) ----
 * The case keys carry icons, not words: Shift the family's
 * up-arrow, Caps the same arrow over a base bar — the standard
 * caps-lock mark in the sprite's own stroke language. The chant
 * replay is the app's shared speaker artwork (the Little
 * Treasures controls/speak symbol the keypad speaker and the
 * celebration's Speak button use) plus two early-reader words. */
{
  ok(html.includes('id="icon-caps"'), 'icons: the page sprite carries a caps symbol');
  const capsSym = /<symbol id="icon-caps"[\s\S]*?<\/symbol>/.exec(html)[0];
  eq((capsSym.match(/<path/g) || []).length, 2,
    'icons: caps is the arrow over a base bar (two strokes, one symbol)');
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const caps = doc.getElementById('caps-btn');
  const shift = doc.getElementById('shift-btn');
  eq(caps.querySelector('use').getAttribute('href'), '#icon-caps',
    'icons: Caps wears the caps mark');
  eq(shift.querySelector('use').getAttribute('href'), '#icon-shift',
    'icons: Shift wears the up-arrow');
  eq(caps.textContent.trim(), '', 'icons: no text label rides the Caps key');
  eq(shift.textContent.trim(), '', 'icons: no text label rides the Shift key');
  eq(caps.getAttribute('aria-label'), 'Caps lock',
    'icons: Caps keeps its name for assistive tech');
  eq(shift.getAttribute('aria-label'), 'Shift',
    'icons: Shift keeps its name for assistive tech');
  const replay = doc.getElementById('chant-replay');
  eq(replay.textContent.trim(), 'Hear again',
    'hear again: the label is two early-reader words');
  eq(replay.querySelector('use').getAttribute('href'), '#lt-controls-speak',
    'hear again: the shared speaker artwork, one source');
  dom.window.close();
}

/* ---- the chant's voices alternate in the DEFAULT flow ----
 * Matt, 2026-12-28: the alternation is part of the game, not
 * an experiment — every chant speaks its repetitions in the
 * two voices in turn (the way Solve alternates its recorded
 * voices on the answer), on any ordinary link. For the
 * 3-sound bank the voices are the CANONICAL CLIPS (below);
 * words outside the bank still chant on device speech, with
 * the same alternation and the same new segmented pattern.
 * The respelled spellings (kuh/ah/tuh) are untouched: the
 * respelling is the precision technique, because synthesis
 * has no IPA. */
{
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }],
    { minSounds: 4, maxSounds: 5 });
  const doc = start(dom);
  const w = dom.window;
  deep(heard.map((u) => u.text), ['TACO', 'tuh, tuh, aco', 'TACO'],
    'voices: a word outside the clip bank chants its three parts on device speech, segmented pattern included');
  deep(heard.map((u) => u.voice && u.voice.name), ['Samantha', 'Daniel', 'Samantha'],
    'voices: the repetitions alternate girl, guy, girl');
  eq(w.ReadingQuest.chantVoices.mode, 'named',
    'voices: the chant reports the named-voice mode it used');
  eq(w.ReadingQuest.chantVoices.girl, 'Samantha',
    'voices: the chant reports its girl voice');
  eq(w.ReadingQuest.chantVoices.guy, 'Daniel',
    'voices: the chant reports its guy voice');
  eq(doc.getElementById('trio-zone').hidden, false,
    'voices: the chained chant completes and the choices appear');
  dom.window.close();
}
{
  // No recognisable pair on this device: the fallback is one
  // voice at two pitches, and the report says so — never faked.
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Google US English', lang: 'en-US' }],
    { minSounds: 4, maxSounds: 5 });
  const w = dom.window;
  deep(heard.map((u) => u.pitch), [1.15, 0.85, 1.15],
    'voices fallback: the parts alternate pitch instead');
  eq(w.ReadingQuest.chantVoices.mode, 'pitch',
    'voices fallback: the report names the pitch mode');
  dom.window.close();
}
{
  // No voices at all (a headless browser): still the pitch
  // fallback on the default voice, honestly reported.
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [], { minSounds: 4, maxSounds: 5 });
  eq(dom.window.ReadingQuest.chantVoices.mode, 'pitch',
    'voices fallback: an empty voice list still reports pitch mode');
  dom.window.close();
}

/* ---- the canonical clip chant (Matt, 2026-12-28) ----
 * The 3-sound bank's chants speak from the verified canonical
 * clips, never the device voice: whole word / segmented /
 * whole word, the two recorded voices alternating across the
 * parts. Boot with a WebAudio + fetch stub whose clips play
 * the instant they start, and record what sounded. */
function bootClips(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const played = [];
  const fetched = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { played.push('device:' + u.text); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return [{ name: 'Samantha', lang: 'en-US' },
      { name: 'Daniel', lang: 'en-GB' }]; }
  };
  w.fetch = (fetchUrl) => {
    fetched.push(fetchUrl);
    const ab = new ArrayBuffer(16);
    ab.__url = fetchUrl;
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = function () { return Promise.resolve(); };
  w.AudioContext.prototype.decodeAudioData = function (ab) {
    return Promise.resolve({ duration: 0.4, __url: ab.__url });
  };
  w.AudioContext.prototype.createBufferSource = function () {
    return { buffer: null,
      connect() {}, disconnect() {},
      start() { played.push(this.buffer.__url); if (this.onended) this.onended(); },
      stop() {} };
  };
  for (const src of scripts) w.eval(src);
  return { dom, played, fetched };
}
function flush() {
  return new Promise((res) => setTimeout(res, 40));
}
/* Wait for a condition (the trace's reveal rides an animation
 * frame; fixed sleeps flake under parallel-suite contention). */
async function until(fn, what) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > 5000) throw new Error('until: timed out — ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
pending.push((async () => {
  const { dom, played, fetched } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const w = dom.window;
  await flush();
  deep(played, ['audio/girl/word-cat.mp3', 'audio/boy/word-cat-seg.mp3',
      'audio/girl/word-cat.mp3'],
    'clips: CAT chants whole (girl) / segmented (boy) / whole (girl) from the canonical clips');
  ok(!played.some((p) => p.indexOf('device:') === 0),
    'clips: no device speech sounds for a bank word');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'clips: the chant reports the canonical-clip mode it used');
  eq(doc.getElementById('trio-zone').hidden, false,
    'clips: the clip chant completes and the choices appear');
  // Warming fetched exactly the active words that HAVE clips
  // (cat, dog and sun at the 3-to-3 span — sun ships since
  // the homophone amendment: its boy whole-word take says
  // the sound and Whisper writes "son", a documented true
  // homophone), both voices, whole + segmented.
  eq(fetched.length, 12,
    'clips: warming fetched the active clip words only (3 words x 2 voices x 2 clips)');
  ok(fetched.includes('audio/girl/word-cat.mp3') &&
     fetched.includes('audio/boy/word-cat-seg.mp3'),
    'clips: the first word\u2019s clips were warmed');
  ok(fetched.includes('audio/boy/word-sun.mp3') &&
     fetched.includes('audio/girl/word-sun-seg.mp3'),
    'clips: sun clips were warmed — it is silent no longer');
  ok(!fetched.some((u) => /word-(cake|kite|taco)/.test(u)),
    'clips: no bulk download — inactive and out-of-bank words stay unfetched');
  dom.window.close();
})());
{
  // Canonical-or-silent: a bank word whose clips cannot play
  // here (no WebAudio in this boot) chants VISUALLY — the
  // device voices on offer are never substituted, the chant
  // still completes, and the report names the silent mode.
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  deep(heard.map((u) => u.text), [],
    'clips-silent: CAT never falls back to the device voice');
  eq(w.ReadingQuest.chantVoices.mode, 'clips-silent',
    'clips-silent: the report names the visual-only chant');
  eq(doc.getElementById('trio-zone').hidden, false,
    'clips-silent: the visual chant completes and the choices appear');
  dom.window.close();
}

/* ---- the rival's moment (Matt, 2026-12-28) ----
 * The completion party NEVER mentions the rival, in either
 * operation: the rival gets its moment AT ITS TAP — the
 * gated praise phrase, then the rival word's own chant
 * (whole / segmented anchored on the rival sound / whole),
 * the voices alternating across the whole response — and a
 * correct tap answers with the TARGET's chant, the party
 * presenting only when the chant ends (the shared success
 * jingle follows the chant, never under it). */
pending.push((async () => {
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  const w = dom.window;
  await until(() => doc.querySelectorAll('.wq-chip').length === 3,
    'the decode trio reveals');
  deep(played, [], 'rival (decode): the encounter opens silent — no chant before the answer');
  const clips = w.ReadingWordClips;
  eq(clips.phrases['praise-almost'], true,
    'rival (decode): the praise phrase is vouched in the manifest');
  ok(clips.rivals.city && clips.rivals.city.whole,
    'rival (decode): CITY — a non-bank rival word — has vouched clips');
  const kiteMid = clips.clips.kite.seg ? 'audio/girl/word-kite-seg.mp3'
    : 'audio/girl/word-kite.mp3';
  const chips = [...doc.querySelectorAll('.wq-chip')];
  eq(chips.length, 3, 'rival (decode): the trio is up');
  chips.find((b) => b.dataset.role === 'rival').click();
  await until(() => played.length === 4, 'the rival response plays');
  deep(played, ['audio/girl/praise-almost.mp3', 'audio/boy/word-kite.mp3',
      kiteMid, 'audio/boy/word-kite.mp3'],
    'rival (decode): praise (girl), then KITE whole (boy) / segmented at K (girl) / whole (boy)');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'rival (decode): the tap does not complete the word');
  ok(chips.every((b) => !b.disabled && !b.classList.contains('locked')),
    'rival (decode): every choice stays live — no lock, no grey');
  ok(w.ReadingQuest.statText().includes('Encounters completed: 0'),
    'rival (decode): the encounter state is untouched');
  chips.find((b) => b.dataset.role === 'target').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'correct (decode): the party waits for the chant — the jingle never jumps it');
  await until(() => played.length === 7, 'the reward chant plays');
  deep(played.slice(4), ['audio/boy/word-cat.mp3', 'audio/girl/word-cat-seg.mp3',
      'audio/boy/word-cat.mp3'],
    'correct (decode): CAT chants whole / segmented / whole, then the party');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'correct (decode): the party presents when the chant ends');
  ok(!doc.getElementById('cheer').textContent.includes('Kite'),
    'correct (decode): the party says nothing about the rival');
  ok(!played.some((p) => p.indexOf('device:') === 0),
    'rival (decode): no device speech anywhere in the flow');
  dom.window.close();
})());
pending.push((async () => {
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  await flush();
  deep(played, [], 'rival (encoding): the seeded skip leaves the clips silent');
  const key = (g) => [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === g);
  key('k').click();
  eq(key('k').disabled, true,
    'rival (encoding): the tap still locks the rival key — its settled behaviour');
  await until(() => played.length === 4, 'the rival response plays');
  const kiteMid = dom.window.ReadingWordClips.clips.kite.seg
    ? 'audio/girl/word-kite-seg.mp3' : 'audio/girl/word-kite.mp3';
  deep(played, ['audio/girl/praise-almost.mp3', 'audio/boy/word-kite.mp3',
      kiteMid, 'audio/boy/word-kite.mp3'],
    'rival (encoding): the same canonical answer — praise, then KITE\'s chant');
  key('c').click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'rival (encoding): the correct tap completes');
  ok(!/K says|CAT takes C/.test(doc.getElementById('cheer').textContent),
    'rival (encoding): the party never mentions the rival');
  eq(played.length, 4, 'rival (encoding): the completion adds no rival audio');
  ok(!played.some((p) => p.indexOf('device:') === 0),
    'rival (encoding): no device speech anywhere in the flow');
  dom.window.close();
})());

/* ---- the alphabet line (Matt, 2026-12-28): post-answer ----
 * Promoted from the scenario=alpha experiment into the game,
 * with a new placement: the line is NEVER there while the
 * question is open — when the word is completed and stays in
 * place, the faint alphabet fades in across it, crossing at
 * the letter just answered. The alpha link remains, seeding
 * CAT with its chant skipped, so the placement is one tap
 * from the link. */
function pickLive(doc, letter) {
  [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter).click();
}
{
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  eq(w.ReadingSession.parseScenario(
    '#v=1&kind=reading&scenario=alpha', '/test/word-quest.html').scenario,
    'alpha', 'alpha: the state link parses');
  ok(w.ReadingSession.SCENARIOS.includes('alpha'),
    'alpha: the scenario is registered');
  eq(doc.getElementById('trio-zone').hidden, false,
    'alpha: the link lands on the encounter, choices up (chant seeded past)');
  eq(doc.querySelector('.wq-alpha'), null,
    'alpha: no line while the question is open');
  pickLive(doc, 'c');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'alpha: the tap completes the word');
  const line = doc.querySelector('.wq-alpha');
  ok(line, 'alpha: the alphabet line fades in over the completed word');
  const spans = [...line.querySelectorAll('.wq-alpha-strip span')];
  eq(spans.length, 26, 'alpha: the line is the whole alphabet');
  eq(spans.map((s) => s.textContent).join(''), 'abcdefghijklmnopqrstuvwxyz',
    'alpha: a to z, in order');
  eq(spans[2].className, 'wq-alpha-target',
    'alpha: the answered letter (c, for CAT) stands at full strength');
  eq(spans[1].className, 'wq-alpha-near', 'alpha: b neighbours the crossing');
  eq(spans[3].className, 'wq-alpha-near', 'alpha: d neighbours the crossing');
  eq(spans[0].className, '', 'alpha: the rest of the line stays faint');
  dom.window.close();
}
{
  // The line is the game's, not the link's: an ordinary
  // encounter earns it the same way, and Next — the game's
  // only way on — leaves it behind with the finished word.
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  eq(doc.querySelector('.wq-alpha'), null,
    'alpha: the ordinary question carries no line either');
  pickLive(doc, 'c');
  ok(doc.querySelector('.wq-alpha'),
    'alpha: the ordinary completion earns the line');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'alpha: Next moves on from the completed word');
  eq(doc.querySelector('.wq-alpha'), null,
    'alpha: the next question opens without the line');
  dom.window.close();
}

Promise.all(pending).then(() => {
  console.log(`word-quest-chant: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
