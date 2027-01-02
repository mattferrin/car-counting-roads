'use strict';
/* Word Solve — the chant and its surface (split from
 * word-quest.test.cjs at the size cap, 2026-12-28): the
 * chant's alternating voices in the DEFAULT flow, its Hear
 * again control, the case keys' SVG icons, and the post-
 * answer alphabet line. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js', 'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js', 'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'celebration-fallback.js', 'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

/* Async blocks (the clip chant settles in promise time)
 * collect here; the pass line waits for all of them. */
const pending = [];

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) { return dom.window.document; }

/* Boot with a speech backend whose utterances end as soon as
 * they are spoken: the chant chain runs to completion inside
 * the boot, and every utterance is in `heard`, in order. */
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
 * caps-lock mark. The chant replay is the app's shared speaker
 * artwork plus two early-reader words. */
{
  ok(html.includes('id="icon-caps"'), 'icons: the page sprite carries a caps symbol');
  const capsSym = /<symbol id="icon-caps"[\s\S]*?<\/symbol>/.exec(html)[0];
  eq((capsSym.match(/<path/g) || []).length, 2, 'icons: caps is the arrow over a base bar (two strokes, one symbol)');
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const caps = doc.getElementById('caps-btn');
  const shift = doc.getElementById('shift-btn');
  eq(caps.querySelector('use').getAttribute('href'), '#icon-caps', 'icons: Caps wears the caps mark');
  eq(shift.querySelector('use').getAttribute('href'), '#icon-shift', 'icons: Shift wears the up-arrow');
  eq(caps.textContent.trim(), '', 'icons: no text label rides the Caps key');
  eq(shift.textContent.trim(), '', 'icons: no text label rides the Shift key');
  eq(caps.getAttribute('aria-label'), 'Caps lock', 'icons: Caps keeps its name for assistive tech');
  eq(shift.getAttribute('aria-label'), 'Shift', 'icons: Shift keeps its name for assistive tech');
  const replay = doc.getElementById('chant-replay');
  eq(replay.textContent.trim(), 'Hear again', 'hear again: the label is two early-reader words');
  eq(replay.querySelector('use').getAttribute('href'), '#lt-controls-speak', 'hear again: the shared speaker artwork, one source');
  dom.window.close();
}

/* ---- the chant has no device channel (retired 2026-12-28) ----
 * The second clip increment covered the whole bank, and Matt
 * rejected the device voices: a chant with no verified clips
 * is VISUAL-ONLY — device speech is never used, for any word,
 * at any span. Pinned here on TACO at the 4–5 span in a boot
 * with device voices but no WebAudio. */
{
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }],
    { minSounds: 4, maxSounds: 5 });
  const doc = start(dom);
  const w = dom.window;
  deep(heard.map((u) => u.text), [], 'no device channel: TACO never falls back to device speech');
  eq(w.ReadingQuest.chantVoices.mode, 'clips-silent', 'no device channel: the report names the visual-only chant');
  eq(doc.getElementById('trio-zone').hidden, false, 'no device channel: the visual chant completes and the choices appear');
  dom.window.close();
}

/* ---- the canonical clip chant (Matt, 2026-12-28) ----
 * The bank's chants speak from the verified canonical
 * clips, never the device voice: whole word / the target
 * sound's letter clip repeated / whole word, the two
 * recorded voices alternating across the parts. The sound
 * repeats twice at the word's edges, three times in the
 * middle; a sound the letter gate left silent omits the
 * middle. Boot with a WebAudio + fetch stub whose clips
 * play the instant they start, and record what sounded. */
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
/* Wait for a condition (fixed sleeps flake under contention). */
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
  deep(played, ['audio/girl/word-cat.mp3', 'audio/boy/letter-sound-kuh.mp3', 'audio/girl/letter-sound-kuh.mp3', 'audio/boy/word-cat.mp3'],
    'clips: CAT chants whole (girl) / kuh (boy) / kuh (girl) / whole (boy) — the sound repeated, no fragments');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'clips: no device speech sounds for a bank word');
  eq(w.ReadingQuest.chantVoices.mode, 'clips', 'clips: the chant reports the canonical-clip mode it used');
  eq(doc.getElementById('trio-zone').hidden, false, 'clips: the clip chant completes and the choices appear');
  // Warming fetched exactly the active words' clips (cat,
  // dog and sun at the 3-to-3 span — sun ships since the
  // homophone amendment: its boy whole-word take says the
  // sound and Whisper writes "son", a documented true
  // homophone): each word's whole clip in both voices, plus
  // the letter clips of its units' sounds in both voices
  // (cat kuh/ah/tuh, dog duh/aw/guh, sun sss/uh/nnn — uh won by the edge-case experiment; fetched now).
  eq(fetched.length, 24, 'clips: warming fetched the active words only (3 whole x 2 voices + 9 vouched sounds x 2 voices)');
  ok(fetched.includes('audio/girl/word-cat.mp3') &&
     fetched.includes('audio/boy/letter-sound-kuh.mp3'), 'clips: the first word\u2019s whole and sound clips were warmed');
  ok(fetched.includes('audio/boy/word-sun.mp3') &&
     fetched.includes('audio/girl/letter-sound-sss.mp3'), 'clips: sun clips were warmed — it is silent no longer');
  ok(!fetched.some((u) => /-seg\.mp3/.test(u)), 'clips: no segmented fragment clip is ever fetched — the form is retired');
  ok(!fetched.some((u) => /word-(cake|kite|taco)/.test(u)), 'clips: no bulk download — inactive and out-of-bank words stay unfetched');
  dom.window.close();
})());
pending.push((async () => {
  // The second increment (2026-12-28): the 4–5-sound words
  // chant from the same canonical clips. The sounds4 link
  // seeds TACO at the 4–4 span with its opening chant
  // skipped (the link lands past it, like every seeded
  // link), so the chant is heard through Hear again — the
  // same chant path. Stage 1 anchors on TACO's first sound
  // (tuh, an edge sound): whole / tuh / tuh / whole, the
  // corrected sound-repeat form — no fragment clip exists
  // for any word, and no device speech sounds either.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds4');
  const doc = start(dom);
  const w = dom.window;
  await flush();
  doc.getElementById('chant-replay').click();
  await flush();
  deep(played, ['audio/girl/word-taco.mp3', 'audio/boy/letter-sound-tuh.mp3', 'audio/girl/letter-sound-tuh.mp3', 'audio/boy/word-taco.mp3'],
    'clips: TACO chants whole (girl) / tuh (boy) / tuh (girl) / whole (boy) from the canonical clips');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'clips: no device speech sounds for a 4-sound word');
  eq(w.ReadingQuest.chantVoices.mode, 'clips', 'clips: TACO reports the canonical-clip mode');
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
  deep(heard.map((u) => u.text), [], 'clips-silent: CAT never falls back to the device voice');
  eq(w.ReadingQuest.chantVoices.mode, 'clips-silent', 'clips-silent: the report names the visual-only chant');
  eq(doc.getElementById('trio-zone').hidden, false, 'clips-silent: the visual chant completes and the choices appear');
  dom.window.close();
}

pending.push((async () => {
  // The middle-sound rule and the silent-sound rule, driven
  // straight at the voices channel: TACO's middle kuh x3; SUN's
  // uh middle x3; CAKE's ay middle x3 — ay is vouched BOY-ONLY
  // (Matt's ear, 2026-12-29), so every repeat is the boy's
  // clip; PIG's ih middle (never won) omitted.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const w = dom.window;
  await flush();
  const voices = w.ReadingVoices.create({
    soundOn: () => true, chantToken: () => 7, report: () => {} });
  const chant = async (id, pos, want, label) => {
    const at = played.length;
    voices.speakChantFor(7, w.ReadingWords.wordById(id), pos, null, null);
    await until(() => played.length >= at + want.length, label);
    deep(played.slice(at, at + want.length), want, label);
  };
  await chant('taco', 2,
    ['audio/girl/word-taco.mp3', 'audio/boy/letter-sound-kuh.mp3', 'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3', 'audio/girl/word-taco.mp3'],
    'medial: TACO at its middle C chants whole / kuh x3 / whole');
  await chant('sun', 1,
    ['audio/boy/word-sun.mp3', 'audio/girl/letter-sound-uh.mp3', 'audio/boy/letter-sound-uh.mp3', 'audio/girl/letter-sound-uh.mp3', 'audio/boy/word-sun.mp3'],
    'upgraded anchor: SUN at its middle U chants whole / uh x3 / whole');
  await chant('pig', 1, ['audio/girl/word-pig.mp3', 'audio/boy/word-pig.mp3'], 'silent anchor: PIG at its middle I chants whole / whole — no middle');
  await chant('cake', 1, ['audio/boy/word-cake.mp3', 'audio/boy/letter-sound-ay.mp3',
     'audio/boy/letter-sound-ay.mp3', 'audio/boy/letter-sound-ay.mp3', 'audio/boy/word-cake.mp3'],
    'boy-only anchor: CAKE at its middle A chants whole / ay x3 (the boy clip in both slots) / whole');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'silent anchor: no device speech sounds for a silent sound');
  dom.window.close();
})());

/* ---- the rival's moment (Matt, 2026-12-28) ----
 * The completion party NEVER mentions the rival, in either
 * operation: the rival gets its moment AT ITS TAP — the gated
 * almost line, then the rival word's own chant — and a correct
 * tap answers with the praise the rival lacks (Matt, 2026-12-29):
 * "Good job! You're right.", then the TARGET's sequence, the
 * party presenting only when the sequence ends. Praise sounds
 * ONLY in the correct response. */
pending.push((async () => {
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  const w = dom.window;
  await until(() => doc.querySelectorAll('.wq-chip').length === 3, 'the decode trio reveals');
  deep(played, [], 'rival (decode): the encounter opens silent — no chant before the answer');
  const clips = w.ReadingWordClips;
  eq(clips.phrases['praise-good'], true, 'correct: "Good job!" is vouched in the manifest');
  eq(clips.phrases['praise-right'], true, 'correct: "You\'re right." is vouched in the manifest');
  eq(clips.phrases['almost-kite'], true, 'rival (decode): the KITE almost line is vouched');
  eq(clips.phrases['almost-city'], true, 'rival (decode): the CITY almost line is vouched');
  eq(clips.phrases['almost-k-ka'], true, 'rival (encoding): the K almost line is vouched');
  eq(clips.phrases['almost-c-ka'], true, 'rival (encoding): the C-on-/k/ almost line is vouched');
  eq(clips.phrases['almost-c-ss'], true, 'rival (encoding): the C-on-/s/ almost line is vouched');
  ok(clips.phrases['praise-almost'] && clips.phrases['praise-great'],
    'manifest: the old ladder stays vouched — as the slices\u2019 sources (no response in either subject speaks them whole since Count\u2019s rebalance)');
  ok(clips.rivals.city && clips.rivals.city.whole, 'rival (decode): CITY — a non-bank rival word — has vouched clips');
  ok(Object.values(clips.clips).every((e) => e.whole && !('seg' in e)) &&
     Object.values(clips.rivals).every((e) => e.whole && !('seg' in e)), 'manifest: no segmented entry survives anywhere — fragments are retired');
  const chips = [...doc.querySelectorAll('.wq-chip')];
  eq(chips.length, 3, 'rival (decode): the trio is up');
  chips.find((b) => b.dataset.role === 'rival').click();
  await until(() => played.length === 1, 'the rival tap hears its word');
  deep(played, ['audio/girl/word-kite.mp3'], 'rival (decode): the tap hears the rival\u2019s word only — no response fires');
  doc.getElementById('wq-submit').click();
  await until(() => played.length === 6, 'the rival response plays');
  deep(played.slice(1), ['audio/boy/almost-kite.mp3', 'audio/girl/word-kite.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/word-kite.mp3'],
    'rival (decode): the SUBMIT fires the almost line (boy — the tap\u2019s hearing took the girl lead), then KITE whole (girl) / kuh (boy) / kuh (girl) / whole (boy)');
  ok(!played.some((p) => p.includes('praise-')), 'rival (decode): NO praise in the rival response');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'rival (decode): the submit does not complete the word');
  ok(chips.every((b) => !b.disabled), 'rival (decode): no choice is disabled by a submit — hearing is never revoked');
  ok(chips.find((b) => b.dataset.role === 'rival').classList.contains('wq-chip-locked'),
    'rival (decode): the rival submit spends the rival — it wears the locked face');
  ok(chips.filter((b) => b.dataset.role !== 'rival')
      .every((b) => !b.classList.contains('wq-chip-locked')),
    'rival (decode): the unsubmitted choices stay fully live');
  ok(w.ReadingQuest.statText().includes('Encounters completed: 0'), 'rival (decode): the encounter state is untouched');
  const targetChip = chips.find((b) => b.dataset.role === 'target');
  targetChip.click();
  ok(!targetChip.classList.contains('wq-chip-correct'), 'correct (decode): the target tap alone marks nothing — it hears and previews');
  await until(() => played.length === 7, 'the target tap hears its word');
  eq(played[6], 'audio/girl/word-cat.mp3', 'correct (decode): the target tap hears CAT\u2019s whole word');
  doc.getElementById('wq-submit').click();
  ok(targetChip.classList.contains('wq-chip-correct') &&
     targetChip.classList.contains('wq-chip-hero'), 'correct (decode): the chosen picture takes the green ring and the hero lift in the submit\u2019s own frame');
  ok(chips.every((b) => b === targetChip || b.classList.contains('wq-chip-recede')),
    'correct (decode): the pictures not chosen recede in the same frame — the choice reads as made');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'correct (decode): the party waits for the sequence');
  await until(() => played.length === 13, 'the correct response plays');
  deep(played.slice(7), ['audio/boy/praise-good.mp3', 'audio/girl/praise-right.mp3', 'audio/boy/word-cat.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/letter-sound-kuh.mp3', 'audio/girl/word-cat.mp3'],
    'correct (decode): the praise — "Good job!" (boy), "You\'re right." (girl) — then CAT whole / kuh / kuh / whole, then the party');
  ok(!played.some((p) => p.includes('praise-great')), 'correct (decode): the retired "Great job" never sounds');
  ok(doc.querySelectorAll('#word-equation > span')[0].classList.contains('wq-lit-pulse'), 'correct (decode): the anchor letter pulsed');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'correct (decode): the party presents when the sequence ends');
  ok(!doc.getElementById('cheer').textContent.includes('Kite'), 'correct (decode): the party says nothing about the rival');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'rival (decode): no device speech anywhere in the flow');
  dom.window.close();
})());
pending.push((async () => {
  /* The spent rival cannot be re-submitted (2026-12-30):
   * its Almost moment fires at its ONE submit — a re-tap
   * only hears its word; the response never replays. */
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  await until(() => doc.querySelectorAll('.wq-chip').length === 3, 'the decode trio reveals');
  const rival = [...doc.querySelectorAll('.wq-chip')]
    .find((b) => b.dataset.role === 'rival');
  rival.click();
  await until(() => played.length === 1, 'the rival tap hears its word');
  doc.getElementById('wq-submit').click();
  await until(() => played.length === 6, 'the rival response plays');
  eq(played.filter((p) => p.includes('almost-')).length, 1,
    'spent rival: the Almost line fired exactly once — at the submit');
  rival.click();
  await until(() => played.length === 7, 'the spent rival re-tap hears');
  ok(played[6].includes('word-kite'),
    'spent rival: the re-tap hears only its word — no response replays');
  ok(!rival.classList.contains('wq-chip-preview'),
    'spent rival: no preview stands for it again');
  eq(doc.getElementById('wq-submit').hidden, true, 'spent rival: the ✓ never re-arms for it');
  eq(doc.getElementById('wq-submit').disabled, false, 'spent rival: the ✓ is never disabled — absence is its inert state');
  doc.getElementById('wq-submit').click();
  await flush();
  eq(played.length, 7, 'spent rival: no second submit, no replay — the count stands');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'spent rival: the encounter is still uncompleted');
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
  eq(key('k').disabled, false, 'rival (encoding): the tap locks nothing — it hears and previews');
  await until(() => played.length === 1, 'the rival tap sounds');
  eq(played[0], 'audio/girl/letter-sound-kuh.mp3', 'rival (encoding): the rival tap speaks the sound it shares, kuh');
  doc.getElementById('wq-submit').click();
  eq(key('k').disabled, false, 'rival (encoding): the SUBMIT locks the rival key out of submitting — never out of hearing');
  ok(key('k').classList.contains('locked'), 'rival (encoding): the locked class stands');
  await until(() => played.length === 6, 'the rival response plays');
  deep(played.slice(1), ['audio/boy/almost-k-ka.mp3', 'audio/girl/word-kite.mp3', 'audio/boy/letter-sound-kuh.mp3',
      'audio/girl/letter-sound-kuh.mp3', 'audio/boy/word-kite.mp3'],
    'rival (encoding): the almost line (boy — "Almost! Letter K says ka too."; the tap\u2019s hearing took the girl lead), then KITE\'s chant in the new form');
  ok(!played.some((p) => p.includes('praise-')), 'rival (encoding): NO praise in the rival response');
  /* The locked rival key keeps its voice (Matt, 2026-12-30:
   * hearing is never revoked by a submit): its NAME on
   * every tap, never a preview, never a re-armed ✓. */
  key('k').click();
  await until(() => played.length === 7, 'the locked rival tap sounds');
  eq(played[6], 'audio/girl/letter-name-k.mp3',
    'rival (encoding): the locked K speaks its name');
  key('k').click();
  await until(() => played.length === 8, 'the locked rival tap sounds again');
  eq(played[7], 'audio/boy/letter-name-k.mp3',
    'rival (encoding): the locked K speaks its name again');
  eq(doc.querySelector('.wq-preview-letter'), null,
    'rival (encoding): a locked key never previews');
  eq(doc.getElementById('wq-submit').hidden, true, 'rival (encoding): a locked key never re-arms the ✓ — the seat stands empty');
  eq(doc.getElementById('wq-submit').disabled, false, 'rival (encoding): the ✓ is never disabled');
  const cKey = key('c');
  cKey.click();
  await until(() => played.length === 9, 'the target tap sounds');
  eq(played[8], 'audio/girl/letter-sound-kuh.mp3', 'correct (encoding): the target tap speaks the unit\u2019s sound');
  eq(cKey.disabled, false, 'correct (encoding): the tap leaves the board live — nothing has landed');
  doc.getElementById('wq-submit').click();
  eq(cKey.disabled, false, 'correct (encoding): the finished board is not disabled under its spoken sequence — its inertness lives in the doors, and its keys keep their voice');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'correct (encoding): the party waits for the praise and the sequence');
  await until(() => played.length === 16, 'the correct response plays');
  deep(played.slice(9), ['audio/boy/letter-name-c.mp3', 'audio/girl/praise-good.mp3', 'audio/boy/praise-right.mp3',
      'audio/girl/word-cat.mp3', 'audio/boy/letter-sound-kuh.mp3', 'audio/girl/letter-sound-kuh.mp3', 'audio/boy/word-cat.mp3'],
    'correct (encoding): the submitted letter\u2019s NAME leads (boy), then the praise — "Good job!" (girl), "You\'re right." (boy) — then CAT whole / kuh / kuh / whole, then the party');
  ok(!played.slice(9).some((p) => p.includes('praise-great')), 'correct (encoding): the retired "Great job" never sounds');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'correct (encoding): the party presents when the sequence ends');
  ok(!/K says|CAT takes C/.test(doc.getElementById('cheer').textContent), 'rival (encoding): the party never mentions the rival');
  ok(!played.slice(9).some((p) => p.includes('kite')), 'correct (encoding): the completion sequence is the target\'s, never the rival\'s');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'rival (encoding): no device speech anywhere in the flow');
  dom.window.close();
})());

/* ---- the alphabet line (Matt, 2026-12-28): post-answer ----
 * Never there while the question is open; when the word is completed
 * the alphabet fades in as a stream of little boxes on one flowing curve through the answered letter's
 * box — the mock-approved look (2026-12-30), detailed in
 * reading-alpha.js. The alpha link completes its CAT on
 * arrival; the layout scales from the real box, which
 * measures zero here, so the scale floors at the mock's own
 * (u = 1) and the pins pin structure at mock scale. */
function pickLive(doc, letter) {
  [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter).click();
  doc.getElementById('wq-submit').click();
}
{
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  eq(w.ReadingSession.parseScenario('#v=1&kind=reading&scenario=alpha', '/test/word-quest.html').scenario, 'alpha', 'alpha: the link parses');
  ok(w.ReadingSession.SCENARIOS.includes('alpha'), 'alpha: scenario registered');
  eq(doc.getElementById('trio-zone').hidden, false, 'alpha: lands on the encounter');
  eq(doc.querySelector('.q.revealed').textContent, 'c', 'alpha: lands completed, c revealed');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'alpha: completed on arrival');
  const line = doc.querySelector('.wq-alpha');
  ok(line, 'alpha: the alphabet line is already across the completed word');
  eq(line.style.getPropertyValue('--wq-alpha-u'), '1', 'alpha: scale from the box (mock floor here)');
  const spans = [...line.querySelectorAll('.wq-alpha-cell')];
  ok(spans.length === 25 && spans.map((s) => s.textContent).join('') === 'abdefghijklmnopqrstuvwxyz',
    'alpha: a to z in order, c missing — its yellow box is the station');
  eq(spans[1].className, 'wq-alpha-cell wq-alpha-g1 wq-alpha-near', 'alpha: b neighbours c');
  eq(spans[2].className, 'wq-alpha-cell wq-alpha-g3 wq-alpha-near', 'alpha: d neighbours c');
  ok(spans[0].className === 'wq-alpha-cell wq-alpha-g0' && spans.some((s) => s.className.includes('wq-alpha-g5')),
    'alpha: the pale fills vary by letter');
  ok(!spans[10].className.includes('wq-alpha-far') && spans[11].className.includes('wq-alpha-far') && spans[24].className.includes('wq-alpha-far'),
    'alpha: the fade starts past 9 away (l full, m and z faded)');
  const lefts = spans.map((s) => parseFloat(s.style.left));
  ok(lefts.every((v, i) => i === 0 || v > lefts[i - 1]), 'alpha: boxes stream in order');
  ok(lefts[1] - lefts[0] === 23.5 && lefts[2] - lefts[1] === 47 && lefts[3] - lefts[2] === 23.5, 'alpha: the pitch, snug either side');
  const tops = spans.map((s) => parseFloat(s.style.top));
  ok(tops[1] < 0 && Math.abs(tops[2] - 14.22) < 0.05, 'alpha: the curve dives through the station');
  const tilt = (s) => parseFloat(s.style.transform.match(/rotate\((-?[\d.]+)deg\)/)[1]);
  ok(spans.every((s) => Math.abs(tilt(s)) <= 32) && tilt(spans[1]) === tilt(spans[2]),
    'alpha: boxes turn with the curve, clamped, symmetric about the station');
  const dAttr = (line.querySelector('.wq-alpha-path path') || { getAttribute: () => '' }).getAttribute('d');
  ok(dAttr.split(' L').length === 26, 'alpha: the soft path joins all 26 centres, the station included');
  dom.window.close();
}
{
  // The line is the game's, not the link's: an ordinary encounter earns it too, and Next leaves it behind.
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  eq(doc.querySelector('.wq-alpha'), null, 'alpha: no line while the question is open');
  pickLive(doc, 'c');
  ok(doc.querySelector('.wq-alpha'), 'alpha: the ordinary completion earns the line');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('celebrate-banner').hidden, true, 'alpha: Next moves on');
  eq(doc.querySelector('.wq-alpha'), null, 'alpha: the next question opens without the line');
  dom.window.close();
}

/* ---- the letter clips (Matt, 2026-12-28) ----
 * No device voice speaks for a KEY: key taps play the
 * letter's SOUND clip (decoding's free taps, encoding's
 * live taps under the separate-submit model), encoding's
 * minor-key taps play the letter's NAME clip, and a wrong
 * submit's feedback plays the NAME — the canonical letter
 * clips (reading-letter-clips.js), voices alternating
 * across taps; a letter the gate did not vouch for would
 * be silent. The clips sound through the same harness as
 * the chant above. */
pending.push((async () => {
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  await until(() => !doc.getElementById('decode-zone').hidden, 'the decode choices appear');
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  const base = played.length;
  key('c').click();
  await until(() => played.length > base, 'the c key sounds');
  eq(played[base], 'audio/girl/letter-sound-kuh.mp3', 'letter clips: a decode key tap plays the letter\'s SOUND clip (the girl leads)');
  key('a').click();
  await until(() => played.length > base + 1, 'the a key sounds');
  eq(played[base + 1], 'audio/boy/letter-sound-ah.mp3', 'letter clips: the next tap alternates to the boy');
  key('t').click();
  await until(() => played.length > base + 2, 'the t key sounds');
  eq(played[base + 2], 'audio/girl/letter-sound-tuh.mp3', 'letter clips: the taps keep alternating across the word');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'letter clips: no device speech sounds for a key tap');
  dom.window.close();
})());
pending.push((async () => {
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  await flush();
  eq(doc.getElementById('trio-zone').hidden, false, 'letter clips: the chant completes and the keys are up');
  const base = played.length;
  doc.querySelector('.wq-key-small[data-letter="w"]').click();
  await until(() => played.length > base, 'the minor key sounds its name');
  eq(played[base], 'audio/boy/letter-name-w.mp3', 'letter clips: a minor-key tap plays the letter\'s NAME clip');
  const wrong = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => !['c', 'k'].includes(b.dataset.letter));
  wrong.click();
  await until(() => played.length > base + 1, 'the wrong tap sounds its sound');
  eq(played[base + 1], 'audio/girl/letter-sound-' + ({ x: 'ks', v: 'vvv' })[wrong.dataset.letter] + '.mp3',
    'letter clips: a wrong tap speaks its SOUND clip, the other voice');
  const base2 = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length > base2, 'the wrong submit sounds its name');
  eq(played[base2], 'audio/boy/letter-name-' + wrong.dataset.letter + '.mp3',
    'letter clips: a wrong SUBMIT answers with its NAME clip');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'letter clips: no device speech sounds for a name tap');
  dom.window.close();
})());
pending.push((async () => {
  // The tap-to-end fade, page level: a button tap while the
  // opening song is attempted fires the binding's fade
  // listener (its shape is pinned statically in
  // word-quest.test.cjs; the fade itself is the shared
  // transport's own, pinned on the math pages by
  // song-window and opening-song-first-tap) — and the tap's
  // own business is untouched: speech is not music, so the
  // letter clip still sounds and the encounter stays live.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  await until(() => !doc.getElementById('decode-zone').hidden, 'the decode choices appear');
  const base = played.length;
  doc.querySelector('[data-letter="c"]').click();
  await until(() => played.slice(base)
      .includes('audio/girl/letter-sound-kuh.mp3'), 'the key tap still sounds');
  ok(!played.some((p) => p.indexOf('device:') === 0), 'click-fade: speech (the letter clips) is not music — a tap never fades it');
  eq(doc.getElementById('decode-zone').hidden, false, 'click-fade: the encounter stays live after the tap');
  dom.window.close();
})());

/* ---- No device voice anywhere on the page (Matt, 2026-12-28) ----
 * The controller and the voices module carry no device-speech
 * machinery at all; the decode operation reaches speech only
 * through the two clip doors; the completion party's old
 * device-spoken farewell is gone. Encoding's key taps play
 * letter-name clips, and on a page whose synthesiser WOULD
 * answer, a minor-key tap and a wrong live pick record no
 * utterance at all. */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const controller = read('word-quest.js');
  const voicesSrc = read('reading-voices.js'), letterSrc = read('reading-letter-channel.js');
  const decodeSrc = read('reading-decode.js');
  const binding = read('word-quest-celebration.js');
  const testMapSrc = read('scripts/map-data/areas/word.cjs'); // Step 2: map registration data lives in scripts/map-data/
  ok(!/speechSynthesis|SpeechSynthesisUtterance/.test(controller) &&
     !/\.speak\(/.test(controller), 'no-device: the controller carries no device-speech machinery');
  ok(!/SpeechSynthesisUtterance|getVoices/.test(voicesSrc), 'no-device: the voices module has no device channel');
  ok(!/speechSynthesis|\.speak\(/.test(decodeSrc) &&
     decodeSrc.includes('S.speakSound') &&
     decodeSrc.includes('S.speakBlend') &&
     decodeSrc.includes('S.speakWord'), 'no-device: decode speaks only through the clip doors');
  ok(!controller.includes('Have a great rest of your day'), 'no-device: the party farewell line is retired');
  ok(letterSrc.includes('speakLetter') && letterSrc.includes('soundVouched') &&
     voicesSrc.includes('ReadingLetterChannel.create'), 'letter-clips: the letter channel rides the clip machinery');
  ok(html.includes('reading-letter-clips.js') &&
     html.indexOf('reading-letter-clips.js') <
       html.indexOf('reading-voices.js'), 'letter-clips: the page loads the letter manifest first');
  ok(testMapSrc.includes("'reading-letter-clips.js',") &&
     testMapSrc.includes("file: 'reading-letter-clips.js'"), 'letter-clips: the manifest is mapped and top-level-allowed');
  ok(binding.includes("addEventListener('click'") &&
     binding.includes('fadeFindOutWhy()') &&
     binding.includes('findOutWhySounding'), 'tap-to-end: the binding fades via the shared transport surface');
}
pending.push((async () => {
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  await until(() => !!doc.querySelector('.wq-key-live'), 'heard: encoding keys appear');
  doc.querySelector('.wq-key-small[data-letter="w"]').click();
  const wrong = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => !['c', 'k'].includes(b.dataset.letter));
  wrong.click();
  doc.getElementById('wq-submit').click();
  eq(heard.length, 0, 'no-device: minor-key tap, wrong tap and wrong submit record no utterance');
  dom.window.close();
})());

Promise.all(pending).then(() => {
  console.log(`word-quest-chant: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
