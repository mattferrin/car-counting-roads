'use strict';
/* Word Solve — session framing and the audio interrupt
 * (Matt, 2026-12-29, from his own play through Parental
 * Settings → the picker → Word Solve):
 *
 *  1. NO OPENING, NO ANNOUNCEMENT. Entering through the picker,
 *     the session began silently: no opening song, and the
 *     first encoding chant never sounded — he had to press the
 *     speaker button. Root causes, found by audit: (a) the
 *     chant channel settled VISUAL-ONLY whenever its context
 *     was not running inside the acquire grace — a fresh page
 *     before its first tap always is — and the settle fired
 *     the controller's begin, disarming the held-chant rescue
 *     the page was designed around; the transport's songs,
 *     facing the same suspended context, are never dropped
 *     (the attempt stays live and starts when the context
 *     returns). The chant now follows that discipline: HELD,
 *     not settled, and the first tap anywhere — the rescue,
 *     never the speaker button — starts it. (b) The opening
 *     song's attempt died inside its bounded window while the
 *     page waited for that tap, and nothing re-attempted it;
 *     the rescue now re-attempts the framing whole, song first
 *     (an aborted attempt never claims its slot), the chant
 *     replayed as the song starts, its begin fading the song.
 *     (c) The page's per-tap unlock called only a context
 *     ensure, which never resumes; it now runs the transport's
 *     shared unlockAudio, the Solve controllers' own duty.
 *  2. NO INTERRUPT. Hear again during the celebration replayed
 *     the chant UNDER the celebration song: the chant's begin
 *     faded only the opening song. Now the narration-begins
 *     fade is the transport's full sweep (fadeMusic), and Hear
 *     again first stops the celebration's audio through the
 *     binding's cancelAudio — the surface pagehide and mute
 *     already used — whose guard also keeps the stopped song
 *     from restarting over the replay (the celebration
 *     controller retries a failed song attempt once).
 *  3. THE SILENT ARRIVAL, AGAIN (same day, the real entry on
 *     iOS — Drive H). The held branch covered a chant whose
 *     clips were decoded but whose context had not started;
 *     on the settings → picker entry the child's first page
 *     gesture is still ahead of her, and on iOS the DECODE
 *     itself is gated on the lock: the acquire grace expired
 *     with the clips still pending, the chant settled
 *     visual-only, and Hear again was the only ignition.
 *     "Not ready" while the context is locked now concludes
 *     nothing — the chant holds, and the rescue's adoption
 *     re-acquires on the live context; clip and song loads
 *     are bounded, so a wedged decode resolves as a
 *     retryable failure instead of a life sentence.
 *
 * The drives below boot the REAL page stack (transport
 * included) on an AudioContext stub whose resume lands only
 * inside a user gesture — the iOS condition both defects
 * lived in. Mocked audio establishes control flow and order,
 * not device fidelity; the device drive is reported with the
 * change. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-voices.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'word-quest-celebration.js',
  'solve-sound.js', 'solve-party.js', 'word-quest.js']
  .map(read);

const SONG_OPEN = 'audio/lets-find-out-why-a-major.mp3';
const SONG_CLOSE = 'audio/look-again.mp3';
const CAT_CHANT = ['audio/girl/word-cat.mp3', 'audio/boy/letter-sound-kuh.mp3',
  'audio/girl/letter-sound-kuh.mp3', 'audio/boy/word-cat.mp3'];

/* One AudioContext class for every context on the page (the
 * transport's and the chant channel's alike): buffers carry
 * their URL, clips (short) end as soon as they start, songs
 * (long) sound until stopped, and resume() lands only when
 * the kit is unlocked — a gesture has happened. */
function bootFraming(url, startState, opts) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const sounded = [];
  const sources = [];
  const kit = { unlocked: false };
  w.fetch = (fetchUrl) => {
    const ab = new ArrayBuffer(16);
    ab.__url = String(fetchUrl);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  w.AudioContext = class {
    constructor() {
      this.state = startState;
      this.currentTime = 0;
      this.destination = {};
      this._listeners = {};
    }
    addEventListener(type, fn) {
      (this._listeners[type] = this._listeners[type] || []).push(fn);
    }
    removeEventListener() {}
    resume() {
      if (kit.unlocked && this.state !== 'running') {
        this.state = 'running';
        const ls = (this._listeners.statechange || []).slice();
        setTimeout(() => ls.forEach((f) => f()), 0);
      }
      return Promise.resolve();
    }
    decodeAudioData(ab) {
      const u = (ab && ab.__url) || '';
      const song = /lets-find-out-why|look-again/.test(u);
      const buf = { duration: song ? 19 : 0.4, __url: u };
      /* Drive C's device condition: a cold celebration-song
       * decode that outlasts the child's tap on Next. */
      if (opts && opts.slowCloseMs && /look-again/.test(u)) {
        return new Promise((res) => setTimeout(() => res(buf),
          opts.slowCloseMs));
      }
      /* Drive H's device condition (iOS): a decode issued
       * while the context is locked stays pending until the
       * unlock — it does not fail, it waits. */
      if (opts && opts.gateDecode) {
        return new Promise((res) => {
          const poll = () => {
            if (kit.unlocked) res(buf); else setTimeout(poll, 25);
          };
          poll();
        });
      }
      return Promise.resolve(buf);
    }
    createBufferSource() {
      const src = { buffer: null, onended: null, stopped: false,
        connect() {}, disconnect() {},
        start() {
          sounded.push(this.buffer.__url);
          sources.push(this);
          if (this.buffer.duration < 1) {
            /* A clip sounds for its duration before it ends —
             * the chain steps on ends, so a replay occupies
             * real time and a drive can catch it mid-flight. */
            setTimeout(() => { if (this.onended) this.onended(); },
              this.buffer.duration * 1000);
          }
        },
        stop() {
          this.stopped = true;
          const s = this;
          setTimeout(() => { if (s.onended) s.onended(); }, 0);
        } };
      return src;
    }
    createGain() {
      return { gain: { value: 1, setValueAtTime() {},
          cancelScheduledValues() {}, exponentialRampToValueAtTime() {} },
        connect() {}, disconnect() {} };
    }
  };
  for (const src of scripts) w.eval(src);
  return { dom, w, doc: w.document, sounded, sources, kit };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 8000)) throw new Error('until: ' + what);
    await sleep(25);
  }
}
const clipsOf = (sounded) => sounded.filter((u) => /audio\/(girl|boy)\//.test(u));
/* A whole chant for SOME word, in the settled form (whole /
 * sound / sound / whole, voices alternating): the rotation's
 * next word is the session's business, not this suite's —
 * what the framing owes is that the chant that plays is a
 * complete one for the new encounter, never a leftover. */
const chantShape = (clips) => {
  if (clips.length !== 4) return false;
  const word = clips[0].match(/audio\/(girl|boy)\/word-(\w+)\.mp3/);
  if (!word) return false;
  const lead = word[1], other = lead === 'girl' ? 'boy' : 'girl';
  if (clips[3] !== `audio/${other}/word-${word[2]}.mp3`) return false;
  const snd = clips[1].match(new RegExp(`audio/${other}/letter-sound-(\\w+)\\.mp3`));
  return !!snd && clips[2] === `audio/${lead}/letter-sound-${snd[1]}.mp3`;
};
/* One window of clips forming a single word's whole chant,
 * in any settled form: whole → whole (a silent target
 * sound), whole → sound ×2 → whole, or whole → sound ×3 →
 * whole (the medial stage), the two voices alternating
 * throughout, the lead flipping per encounter. */
const chantWindow = (w) => {
  const m = w[0].match(/audio\/(girl|boy)\/word-(\w+)\.mp3/);
  if (!m) return false;
  const lead = m[1], other = lead === 'girl' ? 'boy' : 'girl', id = m[2];
  const lastVoice = w.length === 5 ? lead : other;
  if (w[w.length - 1] !== `audio/${lastVoice}/word-${id}.mp3`) return false;
  let snd = null;
  for (let i = 1; i < w.length - 1; i++) {
    const s = w[i].match(/audio\/(girl|boy)\/letter-sound-(\w+)\.mp3/);
    if (!s || s[1] !== (i % 2 === 1 ? other : lead)) return false;
    if (snd === null) snd = s[2];
    else if (s[2] !== snd) return false;
  }
  return true;
};
/* A new encounter's whole chant heard somewhere in these
 * clips — and never the completed word's (CAT's) chant. */
const newChantHeard = (clips) => {
  for (let i = 0; i < clips.length; i++) {
    for (const len of [2, 4, 5]) {
      const w = clips.slice(i, i + len);
      if (w.length === len && chantWindow(w) &&
          !w[0].includes('word-cat')) return true;
    }
  }
  return false;
};
const songSrc = (sources, url) =>
  sources.find((s) => s.buffer && s.buffer.__url === url);

const pending = [];

/* ---- Drive A: the ordinary picker entry, cold ---------------
 * No state link, no gesture: the page loads the way it loads
 * from the picker. Nothing can sound (the context cannot run
 * before a gesture — that is physics, shared with Solve), but
 * nothing may be SPENT either: at the first tap anywhere the
 * framing sounds whole — opening song, then the chant — with
 * no speaker press. */
pending.push(async () => {
  const { dom, w, doc, sounded, sources, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended');
  // Past the chant grace (1.1s), the held-chant watchdog
  // (1.2s) and the opening song's bounded window (~2.5s):
  // every pre-fix path has settled or died by now.
  await sleep(3600);
  deep(sounded, [], 'cold entry: nothing sounds before the first tap');
  eq(doc.getElementById('trio-zone').hidden, true,
    'cold entry: the held chant has NOT settled — no silent reveal of the choices');
  eq(w.ReadingQuest.chantVoices, undefined,
    'cold entry: the chant has not reported a silent settle');
  // The first tap anywhere: on the page body, not a button —
  // and never the speaker button.
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4, 'the rescued chant plays');
  deep(clipsOf(sounded), CAT_CHANT,
    'cold entry: the first tap plays the chant — whole / kuh / kuh / whole');
  ok(sounded.includes(SONG_OPEN),
    'cold entry: the opening song sounded at the same tap (its re-attempt)');
  ok(sounded.indexOf(SONG_OPEN) < sounded.indexOf(CAT_CHANT[0]),
    'cold entry: the song leads, the chant follows — the session\u2019s order');
  eq(songSrc(sources, SONG_OPEN).stopped, true,
    'cold entry: the chant\u2019s begin faded the song — it yields, never duets');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the rescued chant ends');
  ok(true, 'cold entry: the choices reveal when the rescued chant ends');
  eq(w.ReadingQuest.chantVoices.mode, 'clips',
    'cold entry: the chant reports the canonical-clip mode, not silence');
  dom.window.close();
});

/* ---- Drive B: warm entry, and Hear again interrupts ---------
 * The context runs from the start: the chant announces on
 * arrival with no tap at all. After the completion, the
 * celebration song sounds; Hear again stops it and the chant
 * replays in the clear — the banner (and Next) untouched, and
 * the stopped song never restarts over the replay. */
pending.push(async () => {
  const { dom, doc, sounded, sources } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  deep(clipsOf(sounded), CAT_CHANT,
    'warm entry: the chant announces on arrival — no tap, no speaker press');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  ok(true, 'warm entry: the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  await until(() => !doc.getElementById('celebrate-banner').hidden &&
      sounded.includes(SONG_CLOSE),
    'the completion presents and the celebration song sounds', 15000);
  const closeSrc = songSrc(sources, SONG_CLOSE);
  eq(closeSrc.stopped, false,
    'interrupt: the celebration song is sounding before Hear again');
  const clipsBefore = clipsOf(sounded).length;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= clipsBefore + 4,
    'the replayed chant plays');
  deep(clipsOf(sounded).slice(-4), CAT_CHANT,
    'interrupt: Hear again replays the chant — whole / kuh / kuh / whole');
  eq(closeSrc.stopped, true,
    'interrupt: the celebration song stopped for the replay');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'interrupt: the celebration\u2019s visuals and Next are untouched — only its music stops');
  await sleep(900);
  eq(sounded.filter((u) => u === SONG_CLOSE).length, 1,
    'interrupt: the stopped song never restarts over the replay (the guard holds)');
  dom.window.close();
});

/* ---- Drive C: Next while the celebration song is still
 * loading (Matt, 2026-12-29, first amendment) ---------------
 * On device the celebration song's decode can outlast the
 * child's tap on Next: the attempt is in flight, nothing is
 * sounding yet, and the tap must retire it for good — the
 * song may never start over what the advance brought next.
 * The shared celebration controller's cancel is the advance
 * door on every Solve page, and it now retires the
 * presentation's song lifecycle itself; the word page's
 * Next reaches it through the binding's cancel, as Solve's
 * newProblem teardown does. Before, cancel left the
 * lifecycle armed (the song state is the presentation's,
 * reset only by the next present), and whether a late
 * start could follow the advance depended on the order
 * the abort, the retry and the stage teardown happened to
 * land in; the retirement makes the outcome independent
 * of that ordering. (Solve's Next is additionally gated
 * until its presentation settles — its done() is held for
 * the song — which is why the wide-open window was the
 * word page's to hit: its Next is live from frame one.) */
pending.push(async () => {
  const { dom, doc, sounded } = bootFraming(
    'https://mathachoo.com/test/word-quest.html', 'running',
    { slowCloseMs: 6000 });
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  await until(() => !doc.getElementById('celebrate-banner').hidden,
    'the completion presents (its song still decoding)', 15000);
  eq(sounded.includes(SONG_CLOSE), false,
    'advance: the celebration song has not started yet — it is still loading');
  const clipsBefore = clipsOf(sounded).length;
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'advance: Next dismisses the celebration');
  await until(() => newChantHeard(clipsOf(sounded).slice(clipsBefore)),
    'the next encounter\u2019s chant plays', 15000);
  ok(true,
    'advance: the next encounter frames clean — a whole chant of its own');
  // Well past the slow decode and every retry window.
  await sleep(5000);
  eq(sounded.includes(SONG_CLOSE), false,
    'advance: the retired celebration song never starts over the next encounter');
  dom.window.close();
});

/* ---- Drive D: Hear again, then Next mid-replay (Matt,
 * 2026-12-29, second amendment — the generalised rule) -----
 * Advancing cancels WHATEVER audio is playing, whichever
 * control started it: a Hear again replay in flight at the
 * tap on Next fades/cancels with everything else, and the
 * next encounter starts clean. The word page's speech lived
 * on its own channel with no advance stop at all — Next
 * silenced the celebration and left the replay stepping
 * into the new encounter. The advance now runs the page's
 * one speech stopper (the pagehide/mute duty) alongside the
 * celebration cancel, at the Next handler and again at
 * startEncounter's head, so a framing that begins by any
 * door begins clean. */
pending.push(async () => {
  const { dom, doc, sounded, sources } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  await until(() => !doc.getElementById('celebrate-banner').hidden &&
      sounded.includes(SONG_CLOSE),
    'the completion presents and the celebration song sounds', 15000);
  const clipsBase = clipsOf(sounded).length;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= clipsBase + 1,
    'the Hear again replay begins');
  eq(songSrc(sources, SONG_CLOSE).stopped, true,
    'advance: the replay interrupted the celebration song (Drive B\u2019s contract)');
  /* The replay clip sounding at this moment: the advance
   * must stop IT, not merely supersede the chain — a token
   * bump alone (the next chant's registration) leaves the
   * sounding clip to ring out over the new encounter, which
   * is exactly what Matt heard. */
  const replaySrc = sources[sources.length - 1];
  const atAdvance = sounded.length;
  doc.getElementById('new-mystery').click();
  /* Synchronous on purpose: the advance stop runs inside
   * the tap itself. A stop that only arrives later — when
   * the next chant's takeover supersedes the chain — leaves
   * the clip ringing for exactly that gap, which on device
   * is the song-gated wait Matt heard it play through. */
  eq(replaySrc.stopped, true,
    'advance: the sounding replay clip is stopped by the advance itself, not left to ring out');
  await until(() => newChantHeard(clipsOf(sounded.slice(atAdvance))),
    'the next encounter\u2019s chant plays after the advance', 15000);
  ok(true, 'advance: the next encounter\u2019s chant plays after the advance');
  deep(sounded.slice(atAdvance).filter((u) => /word-cat|letter-sound-kuh/.test(u)),
    [],
    'advance: no replay clip sounds after Next — the replay cancelled with the advance');
  await sleep(1200);
  deep(sounded.slice(atAdvance).filter((u) => /word-cat|letter-sound-kuh/.test(u)),
    [],
    'advance: the cancelled replay never resumes over the new encounter');
  dom.window.close();
});

/* ---- Drive E: Hear again DURING the correct sequence
 * (Matt, 2026-12-29, the overlap itself) ----------------------
 * The correct sequence is still stepping — praise heard, the
 * word's own sequence under way — and the child presses Hear
 * again. The replay's chain supersedes the sequence's, and
 * the sequence chain's ending used to fire its completion
 * callback as if it had played out: the party presented on
 * the spot and its celebration song started — while the
 * replayed chant was stepping on the other channel, the two
 * duetting (the fade is an event, not a state: it had fired
 * before the song attempt existed). Now a cut chain ends
 * INTERRUPTED: the completion still lands — the party
 * presents — but as an interrupted presentation, its song
 * suppressed, so the replay owns the air alone. */
pending.push(async () => {
  const { dom, doc, sounded } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const cKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'c');
  cKey.click();
  await until(() => sounded.some((u) => /praise-great/.test(u)),
    'the correct sequence begins (praise heard)');
  const clipsAtPress = clipsOf(sounded).length;
  doc.getElementById('chant-replay').click();
  await until(() => clipsOf(sounded).length >= clipsAtPress + 4,
    'the replayed chant plays out', 15000);
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'interrupt mid-sequence: the completion still lands — the party presents');
  deep(clipsOf(sounded).slice(-4), CAT_CHANT,
    'interrupt mid-sequence: the replay is the whole chant, in the clear');
  await sleep(1200);
  eq(sounded.includes(SONG_CLOSE), false,
    'interrupt mid-sequence: the celebration song NEVER starts over the replay');
  dom.window.close();
});

/* ---- Drive F: a minor key DURING the rival response
 * (Matt, 2026-12-29: "ignore button presses and keep
 * playing") ---------------------------------------------------
 * The rival response is stepping and the child taps an
 * exploring key. The key's speech door used to pass the
 * LIVE chant token — the rival chain's own — and the
 * channel's same-token guard swallowed the tap whole: no
 * letter name, and the rival played on. Key speech now
 * takes its own token, like every speech start: the tap
 * is heard, and what was playing stops. */
pending.push(async () => {
  const { dom, doc, sounded } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'running');
  await until(() => clipsOf(sounded).length >= 4, 'the arrival chant plays');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the arrival chant ends');
  const kKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === 'k');
  kKey.click();
  await until(() => sounded.some((u) => /praise-almost/.test(u)),
    'the rival response begins (praise heard)');
  /* Any minor key will do — the trio's third member is a
   * random neighbour, so the drive takes whichever key the
   * board itself left minor. */
  const xKey = doc.querySelector('.wq-key-small');
  const xName = 'letter-name-' + xKey.dataset.letter;
  xKey.click();
  await sleep(2500);
  const clips = clipsOf(sounded);
  ok(clips.some((u) => u.includes(xName)),
    'ignored press: the minor key\u2019s letter name IS heard during the rival response');
  eq(clips.slice(clips.findIndex((u) => u.includes(xName)) + 1)
      .filter((u) => /word-kite|letter-sound-kuh/.test(u)).length, 0,
    'ignored press: the rival response stops at the tap — none of it sounds after');
  dom.window.close();
});

/* ---- Drive G: a key tap DURING decoding's correct
 * sequence ---------------------------------------------------
 * The same swallow, on the inverse operation, with the
 * completion behind it: a key tap while the reward sequence
 * steps was dropped by the shared token, and the sequence
 * played out into a full-song party the tap never touched.
 * Now the tap pre-empts: its letter sound is heard, the
 * sequence is cut, and the party that lands is the
 * interrupted, songless kind. */
pending.push(async () => {
  const { dom, doc, sounded } = bootFraming(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode',
    'running');
  await until(() => doc.getElementById('decode-zone').hidden === false,
    'the decode choices appear');
  const target = doc.querySelector('.wq-chip[data-role="target"]');
  target.click();
  await until(() => sounded.some((u) => /praise-great/.test(u)),
    'the correct sequence begins (praise heard)');
  const dKey = [...doc.querySelectorAll('.wq-key-small')]
    .find((b) => b.dataset.letter === 'd');
  dKey.click();
  await sleep(3000);
  ok(clipsOf(sounded).some((u) => /letter-sound-duh/.test(u)),
    'decode interrupt: the tapped key\u2019s sound IS heard during the sequence');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode interrupt: the completion still lands — the party presents');
  eq(sounded.includes(SONG_CLOSE), false,
    'decode interrupt: the celebration song never starts over the tap');
  dom.window.close();
});

/* ---- Drive H: the locked entry, decodes gated on the
 * unlock (Matt, 2026-12-29 — the silent arrival recurs) -----
 * The real settings → picker entry on iOS: no gesture has
 * happened on THIS page, so its contexts are locked — and
 * on iOS a decode issued on a locked context can stay
 * pending until the first gesture. The framing fix held a
 * chant whose clips were decoded but whose context had not
 * started; on this path the DECODE is the gated step, and
 * the acquire grace expired with the clips still pending:
 * the chant settled VISUAL-ONLY (choices revealed, rescue
 * never armed) and only Hear again — pressed after the
 * unlock, its decodes landing at once — ever sounded. Now
 * "not ready" while the context is locked concludes
 * nothing: the chant holds, the first tap's rescue
 * re-acquires on the live context, and the arrival plays
 * whole — opening song, then the chant, then the choices. */
pending.push(async () => {
  const { dom, w, doc, sounded, sources, kit } =
    bootFraming('https://mathachoo.com/test/word-quest.html', 'suspended',
      { gateDecode: true });
  // Past the framing bound (3.5s) and the acquire grace:
  // every pre-fix path has settled or died by now.
  await sleep(5500);
  deep(sounded, [], 'locked entry: nothing sounds before the first tap');
  eq(doc.getElementById('trio-zone').hidden, true,
    'locked entry: the chant is HELD, not settled — no silent reveal of the choices');
  eq(w.ReadingQuest.chantVoices, undefined,
    'locked entry: the chant has not reported a silent settle');
  kit.unlocked = true;
  doc.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  await until(() => clipsOf(sounded).length >= 4,
    'the rescued chant plays', 20000);
  deep(clipsOf(sounded), CAT_CHANT,
    'locked entry: the first tap plays the chant — whole / kuh / kuh / whole');
  ok(sounded.includes(SONG_OPEN),
    'locked entry: the opening song sounded at the same tap (its attempt survived the lock)');
  ok(sounded.indexOf(SONG_OPEN) < sounded.indexOf(CAT_CHANT[0]),
    'locked entry: the song leads, the chant follows — the session\u2019s order');
  eq(songSrc(sources, SONG_OPEN).stopped, true,
    'locked entry: the chant\u2019s begin faded the song — it yields, never duets');
  await until(() => doc.getElementById('trio-zone').hidden === false,
    'the choices reveal when the rescued chant ends');
  ok(true, 'locked entry: the choices reveal when the rescued chant ends');
  dom.window.close();
});

/* ---- the wiring, pinned statically --------------------------
 * The contracts above are only as strong as their call sites:
 * the unlock duty, the full-sweep fade, the interrupt call,
 * and the held branch itself. */
{
  const voices = read('reading-voices.js');
  const binding = read('word-quest-celebration.js');
  ok(voices.includes('HELD, not settled') &&
     voices.includes('heldChain = my'),
    'wiring: the chant channel holds a decoded chant on a non-running context');
  ok(binding.includes('transport.unlockAudio()'),
    'wiring: the per-tap unlock runs the transport\u2019s shared unlockAudio');
  ok(binding.includes('transport.fadeJingles()') &&
     binding.includes('function fadeMusic()'),
    'wiring: the narration-begins fade is the transport\u2019s full song sweep');
  ok(binding.includes('songInterrupted') &&
     binding.includes('if (isInterrupted()) return null;'),
    'wiring: an interrupted presentation\u2019s celebration song cannot (re)start');
  const chant = read('reading-chant.js');
  const replayAt = chant.indexOf("el('chant-replay').addEventListener");
  ok(replayAt !== -1 &&
     chant.slice(replayAt, replayAt + 400).includes('party.cancelAudio()'),
    'wiring: Hear again stops the celebration\u2019s audio before replaying');
  const rescueAt = chant.indexOf("addEventListener('pointerdown'");
  ok(rescueAt !== -1 &&
     chant.slice(rescueAt, rescueAt + 1800).includes('party.playOpening(openingId)'),
    'wiring: the first-tap rescue re-attempts the opening song for the encounter');
  ok(rescueAt !== -1 &&
     chant.slice(rescueAt, rescueAt + 1800).includes('party.openingAttempt()'),
    'wiring: a rescue refused by an in-flight arrival attempt gates on that attempt');
  const controller = read('quest-celebration.js');
  const cancelAt = controller.indexOf('function cancel()');
  ok(cancelAt !== -1 &&
     controller.slice(cancelAt, cancelAt + 600).includes('songRetired = true;'),
    'wiring: the shared controller\u2019s public cancel retires the celebration song');
  const fireAt = controller.indexOf('function fireSongAttempt');
  ok(fireAt !== -1 &&
     controller.slice(fireAt, fireAt + 200).includes('if (songRetired) return;'),
    'wiring: no song attempt or retry fires for a retired presentation');
  ok(voices.includes('onend(interrupted === true)') &&
     voices.includes('chain.finish(true)'),
    'wiring: a cut clip chain ends interrupted — its completion callback hears the cut');
  ok(voices.includes('CLIP_LOAD_TIMEOUT_MS') &&
     voices.includes('my.reacquired = true'),
    'wiring: clip loads are bounded (a locked decode cannot wedge a clip) and a held chant re-acquires on the live context');
  const transportSrc = read('quest-audio.js');
  ok(transportSrc.includes('SONG_LOAD_TIMEOUT_MS'),
    'wiring: song loads are bounded too — a wedged decode resolves as a retryable failure, never a silent life sentence');
  ok(binding.includes('opts.quietSong') &&
     binding.includes('songInterrupted = true; return;'),
    'wiring: an interrupted presentation is staged with its song suppressed');
  ok(chant.includes('speakRivalResponse(deps.bumpToken(), rivalId') &&
     chant.includes('activeChantTok === tok'),
    'wiring: the rival answer takes its own token; a chant\u2019s finish settles its own encounter');
  const page = read('word-quest.js');
  ok(page.includes('voices.speakLetter(++chantToken, kind, key'),
    'wiring: key speech takes its own token — a tap pre-empts, never rides the chant\u2019s');
  const nextAt = page.indexOf("$('new-mystery').addEventListener");
  ok(nextAt !== -1 &&
     page.slice(nextAt, nextAt + 1400).includes('stopForAdvance()'),
    'wiring: Next runs the advance stop — speech and celebration together');
  const startAt = page.indexOf('function startEncounter');
  ok(startAt !== -1 &&
     page.slice(startAt, startAt + 200).includes('stopSpeech();'),
    'wiring: a new encounter\u2019s framing begins with the speech stop');
}

/* The drives run one at a time: each models wall-clock
 * races (defer windows, decode deadlines) at production
 * durations, and four pages racing one contended event
 * loop would measure the machine, not the contract. */
(async () => {
  for (const run of pending) await run();
})().then(() => {
  console.log(`word-quest-framing: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
