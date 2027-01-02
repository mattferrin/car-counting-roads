'use strict';
/* Word Solve — the stage-4 GUIDE (reading-guide.js): the
 * guided tap-by-letter sequence for decoding's whole-word
 * blend (split from reading-decode.test.cjs at the size
 * cap). Stage 4 used to be a cliff: the word and its
 * enlarged keys stood with arrows and a walking highlight,
 * but nothing told the child what to do. The guide LEADS:
 * a written "Tap letter X" instruction stands in the question
 * card, spoken through the one speech door in the teaching
 * voice; an in-order tap answers with the letter's sound
 * (teaching voice) and the congratulations (praise voice,
 * the OTHER canonical voice); a declared gap of quiet
 * passes; then the instruction and the lit letter advance
 * together. The final tap completes exactly as before.
 * Run: NODE_PATH=<jsdom> node reading-guide.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-guide.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-arrival.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
/* Boot with the clip transport stubbed to play instantly,
 * recording every clip URL that sounds (the keyboard
 * suite's harness shape) — for the pins that must hear a
 * clip, not just watch a chain settle. */
function bootClips(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const played = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { played.push('device:' + u.text); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return [{ name: 'Samantha', lang: 'en-US' },
      { name: 'Daniel', lang: 'en-GB' }]; }
  };
  w.fetch = (fetchUrl) => {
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
  return { dom, played };
}
async function until(fn, what) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > 5000) throw new Error('until: timed out — ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
function start(dom) { return dom.window.document; }

const pending = [];
{
  /* The guided sequence, step by step. In this harness the
   * guided speech settles silent at once (no clip harness),
   * so the gap timer is the only wait; the waits below give
   * it room. */
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4');
  const doc = start(dom);
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  const glyph = (g) => key(g).querySelector('.wq-key-glyph').textContent;
  const prompt = doc.getElementById('decode-prompt');
  const promptLetter = doc.getElementById('decode-prompt-letter');
  eq(prompt.hidden, false,
    'guide: the written instruction stands in the question card from the deal');
  eq(promptLetter.textContent, glyph('c'),
    'guide: the instruction names the first letter exactly as its key wears it');
  eq(prompt.getAttribute('aria-label'), 'Tap letter ' + glyph('c'),
    'guide: the instruction reads "Tap letter <letter>" — the name wears its title');
  eq(doc.getElementById('chant-replay').hidden, false,
    'guide: the blend screen carries the standard Hear again seat');
  let slots = [...doc.querySelectorAll('#word-equation > span')];
  ok(slots[0].classList.contains('wq-lit'),
    'guide: the lit letter is the instructed letter at the deal');
  eq(dom.window.ReadingGuide.guideGapMs, 650,
    'guide: the gap between a step\u2019s praise and the next instruction is a declared 650 ms');
  /* Hear again replays the standing instruction: the press
   * is accepted (the lock engages and releases as the
   * silent chain settles) and the instruction is unmoved. */
  doc.getElementById('chant-replay').click();
  eq(promptLetter.textContent, glyph('c'),
    'guide: Hear again leaves the standing instruction exactly as it was');
  eq(doc.getElementById('chant-replay').disabled, false,
    'guide: the replay lock releases when the replay chain settles');
  key('a').click(); // out of order: sounds, does not advance, no instruction change
  eq(promptLetter.textContent, glyph('c'),
    'guide: an out-of-order tap changes no instruction');
  key('c').click();
  slots = [...doc.querySelectorAll('#word-equation > span')];
  ok(slots[0].classList.contains('wq-done'),
    'guide: the tapped letter underlines in the tap\u2019s own frame');
  eq(promptLetter.textContent, glyph('c'),
    'guide: the instruction does NOT advance with the tap — the congratulations and the gap come first');
  ok(slots[0].classList.contains('wq-lit'),
    'guide: the lit letter still agrees with the standing instruction after the tap');
  const step2 = new Promise((res) => setTimeout(res, 950));
  pending.push(step2.then(() => {
    eq(promptLetter.textContent, glyph('a'),
      'guide: after the gap the instruction names the next letter');
    slots = [...doc.querySelectorAll('#word-equation > span')];
    ok(slots[1].classList.contains('wq-lit') &&
       !slots[0].classList.contains('wq-lit'),
      'guide: the lit letter advances WITH the instruction, never before it');
    key('a').click();
    return new Promise((res) => setTimeout(res, 950));
  }).then(() => {
    eq(promptLetter.textContent, glyph('t'),
      'guide: the third instruction names the last letter');
    key('t').click();
    /* The final step is a step like the others (Matt's
     * device, 2027-01-01: the tuh never played): its
     * sound and congratulations sound FIRST, and only
     * when that plan ends does the completion begin.
     * The sequencing contract itself is pinned at the
     * factory below; here the end state lands after the
     * plan and the blend have had their time. */
    return new Promise((res) => setTimeout(res, 1600));
  }).then(() => {
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'guide: once the final step\u2019s plan ends, the completion lands — the blend completes the word');
    eq(doc.getElementById('captions').textContent, 'kuh-ah-tuh… cat!',
      'guide: the written blend lands with the completion, after the three sounds');
    eq(prompt.hidden, true,
      'guide: the instruction retires at the completion');
    eq(doc.getElementById('chant-replay').hidden, true,
      'guide: the Hear again seat retires at the completion');
    dom.window.close();
  }));
}
{
  /* The guide's two voices, on a stubbed clip channel (the
   * chant suite's shape): a guided step fetches the tapped
   * letter's SOUND in the TEACHING voice and the
   * congratulations ("Good job!") in the PRAISE voice — the
   * other canonical voice — sound first, praise after. And
   * the instruction door itself: the tap-letter-<letter>
   * phrase stands vouched in the canonical bank (the
   * 2027-01-01 generation pass), so the phrase door
   * fetches it — the instruction speaks. */
  const w = new JSDOM('', { url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously' }).window;
  const fetched = [];
  w.fetch = (u) => { fetched.push(u); return Promise.resolve({ ok: true,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) }); };
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = function () { return Promise.resolve(); };
  w.AudioContext.prototype.decodeAudioData = function () {
    return Promise.resolve({ duration: 0.4 });
  };
  w.AudioContext.prototype.createBufferSource = function () {
    return { buffer: { duration: 0.4 }, connect() {}, disconnect() {},
      start() { if (this.onended) this.onended(); }, stop() {} };
  };
  for (const f of ['reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js',
      'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  const voices = w.ReadingVoices.create({
    chantToken: () => 3, soundOn: () => true, report: () => {} });
  const guidedP = new Promise((resolve) => {
    voices.speakGuidedTap(3, 'kuh', 'girl', 'boy',
      function () { resolve(); });
  });
  pending.push(guidedP.then(() => {
    ok(fetched.includes('audio/girl/letter-sound-kuh.mp3'),
      'guide voices: the tapped letter\u2019s sound sounds in the TEACHING voice');
    ok(fetched.includes('audio/boy/praise-good.mp3'),
      'guide voices: the congratulations sound in the PRAISE voice — the other canonical voice');
    ok(fetched.indexOf('audio/girl/letter-sound-kuh.mp3') <
       fetched.indexOf('audio/boy/praise-good.mp3'),
      'guide voices: the sound first, the congratulations after');
  }));
  const phraseP = new Promise((resolve) => {
    voices.speakPhrase(3, 'tap-letter-c', 'girl', function () { resolve(); });
  });
  pending.push(phraseP.then(() => {
    ok(fetched.includes('audio/girl/tap-letter-c.mp3'),
      'guide clips: the vouched tap-letter-c instruction clip is fetched — the spoken instruction sounds in the teaching voice');
  }));
  /* Hear again's own door, on a FRESH channel (so the
   * fetch list is the replay's alone — a shared channel
   * would serve the phrase from cache and fetch
   * nothing): the replay speaks the instruction itself
   * now that its phrase stands vouched. The letter-sound
   * interim from the seat's dead-seat morning retired
   * itself the day the clips landed — the door consults
   * the phrase first — and the replay's end still fires. */
  const replayP = new Promise((resolve) => {
    const w2 = new JSDOM('', { url: 'https://mathachoo.com/test/word-quest.html',
      runScripts: 'dangerously' }).window;
    const fetched2 = [];
    w2.fetch = (u) => { fetched2.push(u); return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) }); };
    w2.AudioContext = function () { this.state = 'running'; this.destination = {}; };
    w2.AudioContext.prototype.resume = function () { return Promise.resolve(); };
    w2.AudioContext.prototype.decodeAudioData = function () {
      return Promise.resolve({ duration: 0.4 }); };
    w2.AudioContext.prototype.createBufferSource = function () {
      return { buffer: { duration: 0.4 }, connect() {}, disconnect() {},
        start() { if (this.onended) this.onended(); }, stop() {} };
    };
    for (const f of ['reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js',
        'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js']) {
      w2.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    }
    const v2 = w2.ReadingVoices.create({
      chantToken: () => 3, soundOn: () => true, report: () => {} });
    v2.speakReplay(3, 'c', 'kuh', 'girl', function () { resolve(fetched2); });
  });
  pending.push(replayP.then((mine) => {
    eq(mine.join(','), 'audio/girl/tap-letter-c.mp3',
      'guide replay: Hear again speaks the instruction itself — the vouched tap-letter-c phrase in the teaching voice, and the letter-sound interim no longer sounds');
  }));
}
{
  /* The replay door consults the vouched instruction
   * phrase FIRST (its shape since the dead-seat fix):
   * while no phrase is vouched the letter sound is the
   * interim, and the phrase takes over the day it lands. */
  const src = fs.readFileSync(path.join(__dirname, 'reading-letter-channel.js'), 'utf8');
  const door = /function speakReplay\([\s\S]*?\n    \}/.exec(src);
  ok(door, 'guide replay: the replay door exists on the letter channel');
  ok(door[0].indexOf('hasPhrase') > -1 &&
     door[0].indexOf('hasPhrase') < door[0].indexOf('letter-sound-'),
    'guide replay: the vouched tap-letter-<letter> phrase is consulted before the letter-sound interim');
}
{
  /* Every step, one shape (Matt's device, 2027-01-01:
   * A's step sounded different from C's and T's): on a
   * FRESH channel per step, so no cache can hide a
   * fetch, each guided step fetches exactly its own
   * letter's sound in the TEACHING voice, then the
   * congratulations in the PRAISE voice — c, a and t
   * alike. Any difference between steps lives in the
   * clips themselves, never in the plan. */
  const stepFetches = (sound) => new Promise((resolve) => {
    const w2 = new JSDOM('', { url: 'https://mathachoo.com/test/word-quest.html',
      runScripts: 'dangerously' }).window;
    const fetched2 = [];
    w2.fetch = (u) => { fetched2.push(u); return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) }); };
    w2.AudioContext = function () { this.state = 'running'; this.destination = {}; };
    w2.AudioContext.prototype.resume = function () { return Promise.resolve(); };
    w2.AudioContext.prototype.decodeAudioData = function () {
      return Promise.resolve({ duration: 0.4 }); };
    w2.AudioContext.prototype.createBufferSource = function () {
      return { buffer: { duration: 0.4 }, connect() {}, disconnect() {},
        start() { if (this.onended) this.onended(); }, stop() {} };
    };
    for (const f of ['reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js',
        'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js']) {
      w2.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    }
    const v2 = w2.ReadingVoices.create({
      chantToken: () => 3, soundOn: () => true, report: () => {} });
    v2.speakGuidedTap(3, sound, 'girl', 'boy', function () { resolve(fetched2); });
  });
  pending.push((async () => {
    for (const pair of [['c', 'kuh'], ['a', 'ah'], ['t', 'tuh']]) {
      const got = await stepFetches(pair[1]);
      eq(got.join(','), 'audio/girl/letter-sound-' + pair[1] + '.mp3,audio/boy/praise-good.mp3',
        'guide steps: the ' + pair[0] + ' step is the same shape as every step — its sound in the teaching voice, then the congratulations in the praise voice');
    }
  })());
}
{
  /* The final step's sequencing contract, at the factory
   * that owns the sequence (stub deps, captured plan
   * ends): the final tap is the guide's, the completion
   * does NOT begin while the final step's plan is still
   * sounding, and it begins exactly once when that plan
   * ends. On the pre-fix build the final tap was not the
   * guide's at all — it fell through to the plain path,
   * whose blend started in the tap's own frame and cut
   * the letter's sound through the shared door. */
  const w3 = new JSDOM('', { url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously' }).window;
  w3.eval(fs.readFileSync(path.join(__dirname, 'reading-guide.js'), 'utf8'));
  const enc = { decoding: true, stage: 4, done: false, seq: 0,
    word: { units: [{ g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ah' }, { g: 't', sound: 'tuh' }] } };
  const els = {};
  const planEnds = [];
  const planPraises = [];
  let completes = 0;
  const guide3 = w3.ReadingGuide.create({
    $: (id) => (els[id] = els[id] || { hidden: true, textContent: '', setAttribute() {} }),
    cur: () => enc, displayCase: (g) => g,
    renderSlots: () => {}, rebuildBoard: () => {}, renderSeats: () => {},
    speakInstruction: () => {},
    speakGuidedTap: (sound, t, p, onend) => { planEnds.push(onend); planPraises.push(p); },
    speakReplay: (l, s, v, d) => { if (d) d(); },
    complete: () => { completes++; }
  });
  guide3.begin(enc, true);
  guide3.deal();
  eq(guide3.tapped('c'), true, 'guide sequence: the first tap is the guide\u2019s');
  ok(planPraises[0], 'guide sequence: an early step\u2019s plan carries its praise voice');
  planEnds.shift()();
  eq(completes, 0, 'guide sequence: no completion after the first step');
  eq(guide3.tapped('a'), true, 'guide sequence: the second tap is the guide\u2019s');
  ok(planPraises[1], 'guide sequence: the middle step\u2019s plan carries its praise voice');
  planEnds.shift()();
  eq(completes, 0, 'guide sequence: no completion after the second step');
  eq(guide3.tapped('t'), true,
    'guide sequence: the FINAL tap is the guide\u2019s too — it no longer falls through to the plain path');
  eq(planPraises[2], null,
    'guide sequence: the final step\u2019s plan names NO praise voice — its praise is the completion\u2019s, so "Good job!" sounds once (Matt\u2019s device, 2027-01-01)');
  eq(completes, 0,
    'guide sequence: the completion has NOT begun while the final step\u2019s sound is still sounding');
  planEnds.shift()();
  eq(completes, 1,
    'guide sequence: the completion begins exactly when the final step\u2019s plan ends — the third sound completes first');
}
{
  /* The pair pulse's seating contract (Matt, 2027-01-01):
   * a guided tap seats the pulse for the TAPPED index
   * BEFORE the renders run — the pulse is rendered in the
   * tap's own frame, never applied after — and the next
   * issue/begin/finish clears it, so a pulse belongs to
   * its tap alone. */
  const w4 = new JSDOM('', { url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously' }).window;
  w4.eval(fs.readFileSync(path.join(__dirname, 'reading-guide.js'), 'utf8'));
  const enc4 = { decoding: true, stage: 4, done: false, seq: 0,
    word: { units: [{ g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ah' }, { g: 't', sound: 'tuh' }] } };
  const els4 = {};
  const calls = [];
  const guide4 = w4.ReadingGuide.create({
    $: (id) => (els4[id] = els4[id] || { hidden: true, textContent: '', setAttribute() {} }),
    cur: () => enc4, displayCase: (g) => g,
    renderSlots: () => { calls.push('slots'); },
    rebuildBoard: () => { calls.push('board'); },
    renderSeats: () => {},
    pulsePair: (pos) => { calls.push('pulse:' + pos); },
    clearPairPulse: () => { calls.push('clear'); },
    speakInstruction: () => {},
    speakGuidedTap: (sound, t, p, onend) => { if (onend) onend(); },
    speakReplay: (l, s, v, d) => { if (d) d(); },
    complete: () => {}
  });
  guide4.begin(enc4, true);
  eq(calls.join(','), 'clear',
    'pair seating: a fresh encounter clears any standing pulse');
  calls.length = 0;
  guide4.deal();
  calls.length = 0;
  guide4.tapped('c');
  eq(calls.join(','), 'pulse:0,slots,board',
    'pair seating: the tap seats the pulse for the tapped index BEFORE the renders — same frame as the tap and the sound\u2019s start');
  calls.length = 0;
  guide4.tapped('a');
  eq(calls.join(','), 'pulse:1,slots,board',
    'pair seating: the second tap pulses the second letter');
  guide4.finish();
  eq(calls[calls.length - 1], 'clear',
    'pair seating: the completion clears the pulse with the guide');
}
{
  /* The guide is stage 4's alone: a stage-1 decoding deal
   * carries no instruction prompt and no Hear again seat,
   * exactly as before. */
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  eq(doc.getElementById('decode-prompt').hidden, true,
    'guide scope: no instruction prompt on a stage-1 decoding screen');
  eq(doc.getElementById('chant-replay').hidden, true,
    'guide scope: no Hear again seat on a stage-1 decoding screen');
  dom.window.close();
}
pending.push((async () => {
  /* Hear again must SOUND on the stage-4 page (Matt's
   * device, 2027-01-01: the seat stood, tappable, and
   * inert). The chant's replay factory never received
   * the stage4Replay door its handler guards on — the
   * page passed it to create(), and create()'s curated
   * subset for createReplay dropped it — so every press
   * died on the missing dep. This drive hears the clip:
   * the press replays the standing instruction. */
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4');
  const doc = start(dom);
  await until(() => !doc.getElementById('decode-prompt').hidden,
    'the stage-4 guide prompt stands');
  eq(doc.getElementById('chant-replay').hidden, false,
    'guide replay: the Hear again seat stands on the stage-4 page');
  await new Promise((r) => setTimeout(r, 60));
  const base = played.length;
  doc.getElementById('chant-replay').click();
  await until(() => played.length > base,
    'Hear again sounds the instruction');
  ok(played.slice(base).some((p) => p.endsWith('tap-letter-c.mp3')),
    'guide replay: the press replays the standing instruction (tap letter C)');
  dom.window.close();
})());
Promise.all(pending).then(() => {
  console.log(`reading-guide: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
