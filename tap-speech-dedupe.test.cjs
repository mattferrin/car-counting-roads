/* Tap speech dedupe — Matt, 2026-12-31, from his own play
 * on the Super keypad and the Word keyboard: tapping
 * DIFFERENT keys is fine (each tap cuts the last sound and
 * starts the new one — the shipped supersession), but
 * tapping ONE key as fast as possible restarted its sound
 * from zero on every tap ("sev-sev-sev-seven"), a noise
 * machine.
 *
 * The settled rule, pinned here on every surface it covers:
 * a key re-tapped while ITS OWN sound is still sounding
 * does not restart the sound — a burst during one playback
 * produces exactly one sound — while every tap still
 * registers as input (digits still compose, previews still
 * stand) and still answers visually at its surface. A
 * different key cuts in exactly as before; a fresh tap
 * after the sound ends speaks again; nothing is ever
 * queued for later (no trailing playback).
 *
 * The mechanism is ONE shared guard (tap-speech-dedupe.js),
 * consulted at each subject's speech door — the QuestAudio
 * transport (arithmetic keypad), CountingVoices (Count
 * pad), the ReadingVoices letter channel (Word keyboard) —
 * never in a pad's tap handler, so any other tap surface
 * speaking through one of those doors inherits it.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node tap-speech-dedupe.test.cjs */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { bootKeypadQuest, driveKeypadQuest, keypadQ, keypadKey } =
  require('./quest-test-harness.cjs');
const { FakeAudioContext, fakeFetch, flush, until,
  makeEndAllSpeech } = require('./test-helpers/count-fake-audio.cjs');
const tick = () => new Promise(setImmediate);
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

(async () => {

  /* ---------- 0. source contract: one guard, at the doors ---------- */
  const guardSrc = read('tap-speech-dedupe.js');
  ok(guardSrc.includes('TapSpeechDedupe'), 'the shared guard module exists');
  ok(read('quest-audio.js').includes('TapSpeechDedupe'),
     'the QuestAudio door consults the shared guard');
  ok(read('counting-transport.js').includes('TapSpeechDedupe'),
     'the CountingVoices door consults the shared guard');
  ok(read('reading-voices.js').includes('TapSpeechDedupe') &&
     read('reading-letter-channel.js').includes('tapGuard'),
     'the ReadingVoices letter door consults the shared guard');
  ok(read('quest-keypad.js').includes('tapDedupe'),
     'the shared keypad reads the transport’s claim before its cut');
  ok(!read('reading-keyboard.js').includes('tapGuard') &&
     !read('reading-keyboard.js').includes('TapSpeechDedupe') &&
     !read('count-pad.js').includes('TapSpeechDedupe'),
     'no pad/keyboard tap handler grows its own dedupe — the doors own it');
  for (const page of ['addition-quest.html', 'cancellation-quest.html',
                      'count-quest.html', 'word-quest.html']) {
    ok(read(page).includes('tap-speech-dedupe.js'),
       `${page} loads the shared guard module`);
  }

  /* ---------- 1. the guard itself ---------- */
  {
    const G = require('./tap-speech-dedupe.js');
    const g = G.create();
    const h1 = g.claim('boy:num-7');
    ok(h1 && g.active('boy:num-7'), 'guard: a first claim holds');
    eq(g.claim('boy:num-7'), null,
       'guard: a same-key claim while held dedupes (null)');
    let released = 0;
    g.onRelease('boy:num-7', () => { released++; });
    const h2 = g.claim('boy:num-2');
    ok(h2 && g.active('boy:num-2') && !g.active('boy:num-7'),
       'guard: a different key’s claim supersedes');
    eq(released, 1, 'guard: supersession fires the old key’s waiters');
    g.release(h1); // stale handle: the superseded playback settling late
    ok(g.active('boy:num-2'),
       'guard: a stale handle’s release cannot drop the newer claim');
    let released2 = 0;
    g.onRelease('boy:num-2', () => { released2++; });
    g.release(h2);
    ok(!g.active('boy:num-2') && released2 === 1,
       'guard: the owning handle’s release frees the key and fires waiters');
    const h3 = g.claim('boy:num-2');
    ok(h3, 'guard: a fresh claim after release holds again');
    g.clear();
    ok(!g.active('boy:num-2'), 'guard: a door-wide stop drops the claim');
    g.release(h3);
    ok(!g.active('boy:num-2'), 'guard: release after clear is a no-op');
  }

  /* ---------- 2. arithmetic keypad (both twins) ---------- */
  let activeVt = null;
  const sleep = ms => activeVt.advance(ms);
  async function pumpUnit(t, text) {
    activeVt = t.vt;
    for (let elapsed = 0; elapsed < 20000; elapsed += 100) {
      await sleep(100); await tick();
      const u = t.pending.find(x => x.text === text);
      if (u) return u;
    }
    throw Error('clip never started: ' + text);
  }
  async function settle(t, ms) {
    activeVt = t.vt;
    for (let elapsed = 0; elapsed < (ms || 300); elapsed += 100) {
      await sleep(100);
      const u = t.pending.shift();
      if (u) u.onend();
      await tick();
    }
  }
  const calls = (t, frag) => t.playCalls.filter(c => c.frag === frag);
  for (const [game, a, b] of [['addition', 23, 18], ['cancellation', 38, 17]]) {
    const t = bootKeypadQuest(__dirname, game, 'cars', a, b);
    /* The shared harness's script list predates the guard and
     * the harness is a full-inventory file, so the suite loads
     * the guard module into the booted window itself — the
     * transport resolves it lazily at its first tap, exactly
     * the page's own defer order (module ahead of the door's
     * first use) reproduced after the fact. */
    t.w.eval(read('tap-speech-dedupe.js'));
    activeVt = t.vt;
    const d = t.d;
    await driveKeypadQuest(t);
    d.querySelector('#i-know').click();
    ok(d.querySelector('#keypad-sheet').hidden === false, `${game}: keypad opens`);

    /* The burst: 7 sounded, then two more 7 taps while it
     * sounds — exactly one play call, the source never cut,
     * and every tap still composed. */
    keypadKey(t, '7').click();
    const seven = await pumpUnit(t, 'seven');
    keypadKey(t, '7').click();
    keypadKey(t, '7').click();
    await settle(t, 200);
    eq(calls(t, 'num-7').length, 1,
       `${game}: a same-key burst during one playback makes exactly one play call`);
    ok(seven.source.stopped !== true,
       `${game}: the burst never cut the sounding seven`);
    eq(keypadQ(t).textContent, '777',
       `${game}: every burst tap still composed — the entry is 777`);

    /* The sound ends; a fresh tap of the same key speaks again. */
    seven.onend();
    await settle(t, 200);
    keypadKey(t, '7').click();
    await pumpUnit(t, 'seven');
    eq(calls(t, 'num-7').length, 2,
       `${game}: a fresh tap after the sound ended speaks again`);
    await settle(t, 300);

    /* A different key still cuts in, exactly as shipped. */
    keypadKey(t, '7').click();
    const seven2 = await pumpUnit(t, 'seven');
    keypadKey(t, '2').click();
    const two = await pumpUnit(t, 'two');
    ok(seven2.source.stopped === true,
       `${game}: a different key still cuts the sounding seven at the door`);
    ok(two.source.stopped !== true, `${game}: the new key sounds`);
    two.onend();
    await settle(t, 300);
    eq(calls(t, 'num-2').length, 1, `${game}: the different key made one play call`);
    t.close();
  }

  /* ---------- 3. the Count door, module level ---------- */
  {
    const from = FakeAudioContext.instances.length;
    globalThis.CountingBank = require('./counting-bank.js');
    globalThis.CountingNumbers = require('./counting-numbers.js');
    globalThis.TapSpeechDedupe = require('./tap-speech-dedupe.js');
    const savedFetch = globalThis.fetch, savedAC = globalThis.AudioContext;
    globalThis.fetch = fakeFetch;
    globalThis.AudioContext = FakeAudioContext;
    try {
      delete require.cache[require.resolve('./counting-voices.js')];
      require('./counting-transport.js');
      require('./narration-hold.js');
      require('./counting-voices.js');
      const voices = globalThis.CountingVoices.create({
        soundOn: () => true, chantToken: () => 0, report: () => {} });
      voices.warm();
      await until(() => voices.spritesReady(), 'count door: sprites ready');
      const speechSources = () => {
        const out = [];
        for (const ctx of FakeAudioContext.instances.slice(from)) {
          if (!ctx.voicesCtx) continue;
          for (const s of ctx.sources) if (s.started) out.push(s);
        }
        return out;
      };
      const live = () => speechSources().filter(s => s.live);

      let done1 = 0, done2 = 0;
      voices.speakName(0, 7, 'boy', () => { done1++; });
      await until(() => live().length === 1, 'count door: seven sounds');
      const src7 = live()[0];
      const startedBefore = speechSources().length;
      voices.speakName(0, 7, 'boy', () => { done2++; });
      voices.speakName(0, 7, 'boy', () => { done2++; });
      await flush();
      eq(speechSources().length, startedBefore,
         'count door: a same-digit burst starts no new source');
      ok(src7.stopped !== true && live().length === 1,
         'count door: the burst never cut the sounding seven');
      src7.finish();
      await flush();
      eq(done1, 1, 'count door: the first tap’s done fires at the sound’s end');
      eq(done2, 2, 'count door: each deduped tap’s done fires at that same end — nothing queued, nothing stranded');

      voices.speakName(0, 7, 'boy', () => {});
      await until(() => live().length === 1, 'count door: seven sounds again after its end');
      const src7b = live()[0];
      voices.speakName(0, 2, 'boy', () => {});
      await flush();
      ok(src7b.stopped === true, 'count door: a different digit still cuts in');
      await until(() => live().length === 1, 'count door: two sounds');
      live()[0].finish();
      await flush();
    } finally {
      globalThis.fetch = savedFetch;
      globalThis.AudioContext = savedAC;
    }
  }

  /* ---------- 4. the Count pad, page level ---------- */
  {
    const { JSDOM } = require('jsdom');
    const html = read('count-quest.html');
    const scripts = ['profiles.js', 'word-quest-settings.js',
      'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
      'counting-session.js', 'counting-decode.js', 'tap-speech-dedupe.js',
      'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
      'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
      'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
      'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
      'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
      'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
      'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
      'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
      'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js',
      'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js',
      'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js']
      .map(f => read(f));
    const from = FakeAudioContext.instances.length;
    const dom = new JSDOM(html, {
      url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh',
      runScripts: 'dangerously', pretendToBeVisual: true });
    dom.window.Math.random = () => 0;
    dom.window.AudioContext = FakeAudioContext;
    dom.window.fetch = fakeFetch;
    for (const src of scripts) dom.window.eval(src);
    const doc = dom.window.document;
    const speechSources = () => {
      const out = [];
      for (const ctx of FakeAudioContext.instances.slice(from)) {
        if (!ctx.voicesCtx) continue;
        for (const s of ctx.sources) if (s.started) out.push(s);
      }
      return out;
    };
    const liveSpeech = () => speechSources().filter(s => s.live);
    const endAll = makeEndAllSpeech(() => liveSpeech());
    const keyEl = sel => doc.querySelector(`#digit-pad ${sel}`);
    const preview = () => {
      const q = doc.querySelector('.equation .q.cq-preview');
      return q ? q.textContent : null;
    };
    /* The arrival handoff, as the speech suite drives it
     * since Arrival Phases: no seat is clicked — the
     * question sounds on its own once the sprites are
     * ready, and the drive ends it. (An earlier draft of
     * this section clicked chant-replay first, copying a
     * pre-Arrival-Phases drive: the click started a replay
     * chant of the drive's own while the arrival's question
     * still stood, so the settle below drained the replay
     * and asserted 'open' over a question that had not
     * sounded yet — green standalone, where the click
     * happened to be a no-op, and red in the full run,
     * where it was not. The settle also loops on the state
     * itself, not on a fixed number of endings: a chant
     * whose steps pace out on timers can sit in a gap with
     * no live source mid-question, and a single endAll
     * pass reads that gap as the end.) */
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'count page: sprites ready');
    eq(dom.window.CountingQuest.arrivalState(), 'question',
      'count page: the session opens in the question state');
    await until(() => liveSpeech().length === 1,
      'count page: the question sounds on its own');
    for (let i = 0; i < 12 &&
         dom.window.CountingQuest.arrivalState() !== 'open'; i++) {
      await endAll();
      await flush();
    }
    eq(dom.window.CountingQuest.arrivalState(), 'open', 'count page: the exercise is open');

    const liveKeys = [...doc.querySelectorAll('#digit-pad .cq-key-live[data-digit]')];
    ok(liveKeys.length >= 2, 'count page: at least two live choice keys stand');
    const keyA = liveKeys[0], keyB = liveKeys[1];
    const dA = keyA.dataset.digit, dB = keyB.dataset.digit;

    keyA.click();
    await until(() => liveSpeech().length === 1, 'count page: the tapped digit’s name sounds');
    const nameA = liveSpeech()[0];
    const startedA = speechSources().length;
    eq(preview(), dA, 'count page: the tap stands its preview');
    keyA.click();
    keyA.click();
    await flush();
    eq(speechSources().length, startedA,
       'count page: a burst on one key starts no new sound');
    ok(nameA.stopped !== true, 'count page: the burst never cut the sounding name');
    eq(preview(), dA, 'count page: every burst tap still registered — the preview stands');
    ok(doc.querySelector('#digit-pad [data-action="ok"]'),
       'count page: the burst leaves the check armed on the standing preview');
    nameA.finish();
    await flush();

    /* A different live key cuts in and swaps the preview. */
    keyA.click();
    await until(() => liveSpeech().length === 1, 'count page: the name sounds again');
    const nameA2 = liveSpeech()[0];
    keyB.click();
    await flush();
    ok(nameA2.stopped === true, 'count page: a different key cuts the sounding name');
    await until(() => liveSpeech().length === 1, 'count page: the new name sounds alone');
    eq(preview(), dB, 'count page: the different tap swaps the preview');
    await endAll();
    await flush();
    dom.window.close();
  }

  /* ---------- 5. the Word keyboard, page level ---------- */
  {
    const { JSDOM } = require('jsdom');
    const html = read('word-quest.html');
    const scripts = ['profiles.js', 'word-quest-settings.js',
      'reading-words.js', 'reading-rotation.js', 'reading-session.js',
      'reading-glyph-centre.js',
      'solve-submit-ledger.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js',
      'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js',
      'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js',
      'reading-voice-warm.js', 'tap-speech-dedupe.js', 'narration-hold.js', 'reading-letter-channel.js',
      'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js',
      'celebration-fallback.js', 'quest-celebration.js',
      'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js',
      'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
      .map(f => read(f));
    const started = [];
    class WordCtx {
      constructor() { this.state = 'running'; this.destination = {}; this.currentTime = 0; }
      resume() { this.state = 'running'; return Promise.resolve(); }
      decodeAudioData(ab) {
        /* A 30-second fake buffer: the channel's start
         * watchdog is duration + 750ms of REAL time, and this
         * drive asserts on sources the suite ends by hand —
         * a short fake would let the watchdog end a clip
         * mid-drive under load and masquerade as a cut (or a
         * miss). With 30s, only the suite ends a source. */
        return Promise.resolve({ duration: 30, __url: ab && ab.__url,
          sampleRate: 44100, length: 17640, numberOfChannels: 1,
          getChannelData: () => new Float32Array(17640) });
      }
      createBuffer(ch, len, rate) {
        return { sampleRate: rate, length: len, numberOfChannels: ch,
          duration: len / rate, getChannelData: () => new Float32Array(len),
          copyToChannel() {} };
      }
      createBufferSource() {
        const s = { buffer: null, onended: null, stopped: false,
          live: false, ended: false,
          connect() {}, disconnect() {},
          start() { s.live = true; started.push(s); },
          stop() { s.stopped = true; s.finish(); },
          finish() {
            if (s.ended) return;
            s.ended = true; s.live = false;
            if (s.onended) s.onended();
          } };
        return s;
      }
      createStereoPanner() { return { pan: { value: 0 }, connect() {} }; }
      createGain() { return { gain: { value: 1 }, connect() {} }; }
      createOscillator() {
        return { type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {} };
      }
    }
    const dom = new JSDOM(html, {
      url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival',
      runScripts: 'dangerously', pretendToBeVisual: true });
    const w = dom.window, doc = w.document;
    w.SpeechSynthesisUtterance = function (text) { this.text = text; };
    w.speechSynthesis = { speak() {}, cancel() {}, getVoices: () => [] };
    w.fetch = url => Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve({ __url: String(url) }) });
    w.AudioContext = WordCtx;
    for (const src of scripts) w.eval(src);
    const liveSrc = () => started.filter(s => s.live);
    /* Settle the arrival chant: end each clip as it sounds
     * until the keyboard stands and the channel is quiet. */
    for (let i = 0; i < 80; i++) {
      await flush();
      const live = liveSrc();
      if (live.length) { live[0].finish(); continue; }
      if (doc.querySelector('.wq-key-live') &&
          !doc.getElementById('trio-zone').hidden) break;
      await new Promise(r => setTimeout(r, 10));
    }
    await flush();
    ok(doc.querySelector('.wq-key-live'), 'word page: the keyboard stands');
    eq(liveSrc().length, 0, 'word page: quiet before the taps');

    const liveKeys = [...doc.querySelectorAll('.wq-key-live')];
    const keyA = liveKeys[0];
    const letterA = keyA.dataset.letter;
    let letterB = null; // set at the different-sound cut below
    const previewLetter = () => {
      const p = doc.querySelector('.wq-preview-letter');
      return p ? p.textContent.toLowerCase() : null;
    };
    const letterStarts = () =>
      started.filter(s => s.buffer && /letter-(sound|name)-/.test(s.buffer.__url || ''));

    keyA.click();
    await until(() => letterStarts().some(s => s.live), 'word page: the key’s sound starts');
    const sndA = letterStarts().find(s => s.live);
    const startsA = letterStarts().length;
    eq(previewLetter(), letterA, 'word page: the tap stands its preview');
    keyA.click();
    keyA.click();
    await flush();
    eq(letterStarts().length, startsA,
       'word page: a burst on one key starts no new letter sound');
    ok(sndA.stopped !== true, 'word page: the burst never cut the sounding letter');
    eq(previewLetter(), letterA, 'word page: every burst tap still registered — the preview stands');
    sndA.finish();
    await flush();

    /* A fresh tap after the end speaks again; a different
     * key cuts in and swaps the preview. One subtlety the
     * drive must respect: two live keys can share ONE sound
     * (c and k both speak the /k/ clip) — the door dedupes
     * by the sound itself, so a same-sound key's tap swaps
     * the preview and lets the sound ride on, exactly like
     * a re-tap of the first key. The cut is therefore
     * pinned on the first live key whose sound DIFFERS. */
    keyA.click();
    await until(() => letterStarts().filter(s => s.live).length === 1,
      'word page: the letter sounds again after its end');
    const sndA2 = letterStarts().find(s => s.live);
    let cutKey = null;
    for (const kb of liveKeys) {
      if (kb === keyA) continue;
      kb.click();
      await flush();
      if (sndA2.stopped) { cutKey = kb; break; }
      eq(previewLetter(), kb.dataset.letter,
        'word page: a same-sound key’s tap still registers — the preview swaps, the sound rides on');
    }
    ok(cutKey, 'word page: a different-sound live key stands on the board');
    ok(sndA2.stopped === true, 'word page: a different key cuts the sounding letter');
    await until(() => letterStarts().filter(s => s.live).length === 1,
      'word page: the new letter sounds alone');
    eq(previewLetter(), cutKey.dataset.letter, 'word page: the different tap swaps the preview');
    letterB = cutKey.dataset.letter;
    letterStarts().filter(s => s.live).forEach(s => s.finish());
    await flush();

    /* A small (listen-only) key: its name dedupes the same
     * way, and it never previews. */
    const small = doc.querySelector('.wq-key-small');
    ok(small, 'word page: a small key stands');
    const nameStarts = () =>
      started.filter(s => s.buffer && /letter-name-/.test(s.buffer.__url || ''));
    const beforeSmall = nameStarts().length;
    small.click();
    await until(() => nameStarts().length > beforeSmall &&
      nameStarts().some(s => s.live), 'word page: the small key’s name sounds');
    const sndS = nameStarts().find(s => s.live);
    const smallStarts = nameStarts().length;
    small.click();
    small.click();
    await flush();
    eq(nameStarts().length, smallStarts,
       'word page: a burst on a small key starts no new name');
    ok(sndS.stopped !== true, 'word page: the burst never cut the sounding name');
    eq(previewLetter(), letterB, 'word page: the small key never previews');
    sndS.finish();
    await flush();
    dom.window.close();
  }

  console.log(`Tap speech dedupe passed: ${checks} checks (one shared guard at the three speech doors: a same-key burst during one playback produces exactly one sound on the arithmetic keypad, the Count pad and the Word keyboard, every tap still registers as input, different keys still cut in, fresh taps after the end speak again, and no trailing playback is ever queued).`);
})().catch(e => { console.error(e); process.exit(1); });
