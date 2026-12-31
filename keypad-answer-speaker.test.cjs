/* Keypad entered-number speaker — DOM integration tests for both
 * quests, plus the shared CSS contract.
 * Run:  NODE_PATH=/tmp/jsdom-deps/node_modules node keypad-answer-speaker.test.cjs
 *
 * The speaker button lives ONLY inside the keypad equation clone's
 * answer box (.q), immediately right of the entered digits: tapping
 * it pronounces only the typed number, in the exercise's
 * attempt-feedback voice, through the canonical recorded clips
 * (installCanonicalAudio: real quest-audio, sprites decoded, clips
 * land in `pending` as their number words). Replays are unlimited
 * and free: no attempt is consumed, nothing submits, the entry
 * does not change. Muted boots make no play call at all. With no
 * number entered the speaker takes no space at all (display:none),
 * so the empty box sits tight around the ?. The main
 * equation and the completed/celebration equation never get a
 * speaker. playFragment calls are recorded by wrapping
 * QuestAudio.create, so frag/kind/pan/detune/fallback are asserted
 * exactly, not inferred from side effects. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
const tick = () => new Promise(setImmediate);
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

function rangeFor(a, b) {
  for (const range of [{ lower: 2, upper: 20 }, { lower: 10, upper: 50 }, { lower: 20, upper: 100 }]) {
    if (a >= range.lower && a <= range.upper && b >= range.lower && b <= range.upper) return range;
  }
  return { lower: 0, upper: Math.max(a, b) };
}

function boot(game, theme, a, b, opts) {
  opts = opts || {};
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test/test/${game}-quest.html?theme=${theme}`,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [], playCalls = [];
  /* Test control over prepareFragments (the speaker's preflight):
   * count calls, fail the next prepares, or hold one open so a
   * test can tap during the preflight window. Other speech paths
   * use the same entry point, so a test only arms these flags
   * around its own speaker tap and disarms them right after. */
  const audioControl = { prepareCalls: 0, failPrepare: false,
    holdPrepare: false, releasePrepare: null };
  const vt = installVirtualTime(w); activeVt = vt;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion in tests
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read('counting-base.css') + '\n' + read('keypad-modal.css') +
    '\n' + read(game + '-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  seedQuest(w, {
    path: '/test/', quest: game, range: rangeFor(a, b),
    independentAnswers: true,
    active: { operation: game, a, b, mode: 'normal' }
  });
  if (opts.muted) {
    w.localStorage.setItem('aq-sound', 'off');
    w.localStorage.setItem('cq-sound', 'off');
  }
  for (const f of ['little-treasures.js', 'profiles.js', 'quest-range.js',
    'addition-engine.js', 'cancellation-engine.js', game + '-layout.js',
    ...(game === 'cancellation' ? ['cancellation-board.js'] : []),
    'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js',
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'quest-celebration.js', 'counting-plan.js', 'counting-numbers.js',
    'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js']) {
    w.eval(read(f));
    if (f === 'quest-audio.js') {
      const origCreate = w.QuestAudio.create;
      w.QuestAudio.create = function (createOpts) {
        const api = origCreate(createOpts);
        const origPlay = api.playFragment;
        api.playFragment = function (p, frag, token) {
          playCalls.push({ p, frag, token });
          return origPlay(p, frag, token);
        };
        const origPrepare = api.prepareFragments;
        api.prepareFragments = function (pairs, graceMs) {
          audioControl.prepareCalls++;
          if (audioControl.failPrepare) return Promise.resolve(false);
          if (audioControl.holdPrepare) {
            return new Promise(resolve => {
              audioControl.releasePrepare = () => {
                audioControl.holdPrepare = false;
                resolve(origPrepare(pairs, graceMs));
              };
            });
          }
          return origPrepare(pairs, graceMs);
        };
        return api;
      };
    }
  }
  return { w, d, pending, playCalls, vt, audioControl, close: () => w.close() };
}

async function drive(t, maxMs, want) {
  activeVt = t.vt;
  const limit = maxMs || 120000;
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

function sheet(t) { return t.d.querySelector('#keypad-sheet'); }
function q(t) { return t.d.querySelector('#keypad-equation .q'); }
function digits(t) { return t.d.querySelector('#keypad-equation .keypad-answer-digits'); }
function speaker(t) { return t.d.querySelector('#keypad-equation .keypad-answer-speaker'); }
function key(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function type(t, str) { for (const ch of str) key(t, ch).click(); }
function dimmed(t) {
  return [...t.d.querySelectorAll('.attempt-treasure')].map(el => el.classList.contains('dimmed'));
}
/* Advance until the speaker clip has actually started (its clip
 * is pending and the digits carry the reading highlight), without
 * ending the clip. */
async function pumpUntilPlaying(t) {
  activeVt = t.vt;
  for (let elapsed = 0; elapsed < 20000; elapsed += 100) {
    await sleep(100);
    await tick();
    if (t.pending.length && digits(t) && digits(t).classList.contains('keypad-speaking')) return;
  }
  throw Error('speaker clip never started');
}

(async () => {
  let checks = 0;
  const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

  /* ---------- shared CSS / source contract ---------- */
  const modalCss = read('keypad-modal.css');
  const speakerRule = modalCss.match(/\.keypad-answer-speaker \{[^}]*\}/);
  ok(speakerRule && speakerRule[0].includes('background: #fff'),
     'speaker has the white Button-Whites face');
  ok(speakerRule && speakerRule[0].includes('border: 2px solid'),
     'speaker has a 2px rim');
  ok(speakerRule && speakerRule[0].includes('box-shadow: var(--tap-shadow)'),
     'speaker carries the tap ledge shadow');
  ok(speakerRule && speakerRule[0].includes('border-radius: 50%'),
     'speaker is circular');
  ok(speakerRule && speakerRule[0].includes('width: 44px') &&
     speakerRule[0].includes('height: 44px') &&
     speakerRule[0].includes('min-width: 44px') &&
     speakerRule[0].includes('min-height: 44px'),
     'speaker touch target is at least 44x44px');
  ok(/\.keypad-answer-speaker \.lt-icon \{[^}]*width: 30px; height: 30px/.test(modalCss),
     'speaker icon is 30px (the speak character, large enough to read)');
  const disabledRule = modalCss.match(/\.keypad-answer-speaker:disabled \{[^}]*\}/);
  ok(disabledRule && disabledRule[0].includes('box-shadow: none') &&
     disabledRule[0].includes('cursor: default') &&
     !disabledRule[0].includes('display: none'),
     'disabled speaker is flat (ledge gone), default cursor, never hidden');
  ok(/\.keypad-answer-speaker:disabled:active \{[^}]*box-shadow: none/.test(modalCss),
     'disabled speaker has no press effect');
  const emptyRule = modalCss.match(/\.keypad-answer-speaker-empty \{[^}]*\}/);
  ok(emptyRule && emptyRule[0].includes('display: none') &&
     !emptyRule[0].includes('visibility'),
     'empty state removes the speaker from layout entirely — display:none, no reserved slot');
  ok(modalCss.includes('.keypad-answer-digits.keypad-speaking { background: #ffe9a8; }'),
     'digits take the soft #ffe9a8 reading highlight while the clip plays');
  ok(/\.keypad-equation \.q \{[^}]*display: inline-flex/.test(modalCss),
     'keypad answer box lays digits + speaker out on one line');
  for (const game of ['addition', 'cancellation']) {
    /* The keypad + speaker are single-source in quest-keypad.js
     * (slice 8): the source pins below read the shared module —
     * pin intent unchanged. */
    const script = read('quest-keypad.js');
    ok(script.includes('keypad-answer-speaker') && script.includes('speakEnteredNumber'),
       `${game}: speaker built in renderKeypad's clone and spoken by its own handler`);
    ok(script.includes("iconHtml('controls/speak')"),
       `${game}: speaker glyph is the controls/speak "Say it aloud" character`);
    ok(script.includes('speakerSpeaking') && script.includes('syncSpeakerButton') &&
       script.includes('setSpeakerSpeaking(true)') && script.includes('setSpeakerSpeaking(false)'),
       `${game}: module-level in-flight flag disables the speaker for the whole utterance and re-enables it in the finally path`);
    ok(read('quest-dom.js').includes("'num-' + value") && script.includes('noSpeechFallback: true'),
       `${game}: pronounces num-<value> through canonical clips only`);
    ok(!script.includes('speechSynthesis') && !read(game + '-quest.js').includes('speechSynthesis'),
       `${game}: no device speech anywhere in Solve`);
  }

  /* ---------- both games: full behaviour ---------- */
  for (const [game, a, b, wrong] of [['addition', 23, 18, '42'], ['cancellation', 38, 17, '22']]) {
    const t = boot(game, 'cars', a, b), d = t.d;
    await drive(t);
    const answer = game === 'addition' ? a + b : a - b;

    /* Main equation: plain placeholder, no speaker, ever. */
    const mainQ = d.querySelector('#eq-q');
    ok(mainQ && !mainQ.querySelector('.keypad-answer-speaker'),
       `${game}: main equation .q has no speaker`);
    ok(mainQ.textContent === '?', `${game}: main equation .q is the plain ? placeholder`);
    ok(!mainQ.querySelector('button'), `${game}: main equation .q contains no button`);

    /* Open the keypad: empty state — speaker present in the DOM
     * but occupying no space at all. */
    d.querySelector('#i-know').click();
    ok(sheet(t).hidden === false, `${game}: keypad opens`);
    ok(speaker(t), `${game}: speaker exists in the keypad clone even when empty`);
    ok(q(t).contains(speaker(t)) && digits(t).nextElementSibling === speaker(t),
       `${game}: speaker sits inside the box, immediately right of the digits`);
    ok(speaker(t).classList.contains('keypad-answer-speaker-empty'),
       `${game}: empty entry marks the speaker as empty`);
    ok(t.w.getComputedStyle(speaker(t)).display === 'none',
       `${game}: empty speaker is display:none — out of layout`);
    ok(speaker(t).offsetWidth === 0 && speaker(t).offsetHeight === 0,
       `${game}: empty speaker occupies zero space`);
    ok(speaker(t).tabIndex === -1, `${game}: empty speaker is out of the tab order`);
    ok(q(t).textContent === '?' && digits(t).textContent === '?',
       `${game}: q.textContent still reads exactly ? when empty (button carries no text)`);
    ok(d.querySelector('#keypad-ok').hidden && !d.querySelector('#keypad-ok').disabled,
       `${game}: confirm is hidden — never disabled — while the entry is empty (submit-visibility)`);

    /* Type 47: speaker appears in the same slot, entry untouched. */
    type(t, '47');
    ok(q(t).textContent === '47' && digits(t).textContent === '47',
       `${game}: q.textContent still reads exactly the digits with the speaker inside`);
    ok(!speaker(t).classList.contains('keypad-answer-speaker-empty') &&
       t.w.getComputedStyle(speaker(t)).display !== 'none',
       `${game}: speaker is visible once a number is entered`);
    ok(speaker(t).tabIndex === 0, `${game}: visible speaker is tappable/focusable`);
    ok(speaker(t).querySelector('use').getAttribute('href') === '#lt-controls-speak',
       `${game}: speaker uses the speak ("Say it aloud") sprite`);
    ok(speaker(t).getAttribute('aria-label') === 'Say the number aloud',
       `${game}: speaker keeps a meaningful accessible label`);
    ok(!d.querySelector('#keypad-ok').hidden && !d.querySelector('#keypad-ok').disabled,
       `${game}: confirm present and enabled with digits`);

    /* Tap the speaker: only num-47 plays, in the attempt voice,
     * digits highlight while it plays, nothing else changes. */
    const callsBefore = t.playCalls.length;
    speaker(t).click();
    await pumpUntilPlaying(t);
    const speakerCalls = t.playCalls.slice(callsBefore).filter(c => c.frag === 'num-47');
    ok(speakerCalls.length === 1, `${game}: one tap makes exactly one num-47 play call`);
    const call = speakerCalls[0];
    ok(call.p.kind === 'boy' || call.p.kind === 'girl',
       `${game}: speaker voice is the attempt voice (boy/girl)`);
    ok(call.p.noSpeechFallback === true && call.p.detuneCents === 0 &&
       call.p.pan === (call.p.kind === 'boy' ? -0.4 : 0.4),
       `${game}: canonical fallback, detune 0, pan by voice`);
    ok(typeof call.token === 'number', `${game}: playback rides the shared speech token`);
    ok(t.pending.some(u => u.text === 'forty-seven'),
       `${game}: the clip that actually plays is the recorded forty-seven`);
    ok(digits(t).classList.contains('keypad-speaking'),
       `${game}: digits highlight while the clip plays`);
    ok(q(t).textContent === '47' && sheet(t).hidden === false,
       `${game}: entry and open keypad unchanged by the tap`);
    ok(dimmed(t).every(x => !x) && d.querySelector('#keypad-feedback').textContent === '',
       `${game}: no attempt consumed and no feedback from the tap`);
    /* End the clip: highlight clears. */
    const clip = t.pending.find(u => u.text === 'forty-seven');
    clip.onend();
    await tick(); await sleep(50);
    ok(!digits(t).classList.contains('keypad-speaking'),
       `${game}: highlight clears when playback ends`);

    /* Replay: free, unlimited, still no attempt spent. */
    const callsBefore2 = t.playCalls.length;
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(callsBefore2).filter(c => c.frag === 'num-47').length === 1,
       `${game}: replay plays num-47 again`);
    ok(dimmed(t).every(x => !x) && q(t).textContent === '47',
       `${game}: replay consumes nothing and changes no entry`);
    const clip2 = t.pending.find(u => u.text === 'forty-seven');
    if (clip2) clip2.onend();
    await tick();

    /* A wrong guess still works, in the SAME voice the speaker
     * used (the exercise's one attempt voice), and afterwards the
     * cleared entry hides the speaker in its reserved slot again. */
    while (q(t).textContent !== '?') key(t, 'back').click();
    type(t, wrong);
    key(t, 'ok').click();
    await drive(t);
    const feedbackCall = t.playCalls.find(c => /^(try-again|look-again)/.test(c.frag));
    ok(feedbackCall && feedbackCall.p.kind === call.p.kind,
       `${game}: speaker voice matches the attempt-feedback voice`);
    ok(dimmed(t).filter(Boolean).length === 1,
       `${game}: the wrong guess (not the speaker) dimmed exactly one treasure`);
    ok(q(t).textContent === '?' &&
       speaker(t).classList.contains('keypad-answer-speaker-empty') &&
       t.w.getComputedStyle(speaker(t)).display === 'none',
       `${game}: cleared entry hides the speaker again, taking no space`);
    ok(d.querySelector('#keypad-ok').hidden && !d.querySelector('#keypad-ok').disabled,
       `${game}: the cleared entry hides the confirm too — it returns only with new digits`);

    /* Close and solve by hand: the completed equation — the
     * celebration surface — has no speaker either. */
    d.querySelector('#keypad-close').click();
    ok(sheet(t).hidden === true, `${game}: keypad closes`);
    for (let i = 0; i < 30 && d.body.dataset.phase !== 'complete'; i++) {
      await drive(t);
      if (d.body.dataset.phase === 'complete') break;
      d.querySelector('.landmark, .choice-btn').click();
    }
    await drive(t, 120000, 'complete');
    ok(d.querySelector('#eq-q').textContent === String(answer),
       `${game}: completed equation shows the answer`);
    ok(!d.querySelector('#eq-q').querySelector('.keypad-answer-speaker') &&
       !d.querySelector('#eq-q').querySelector('button'),
       `${game}: completed/celebration equation has no speaker`);
    t.close();
  }

  /* ---------- above the sprite range: 201..999 speak in parts ----------
   * The whole-number sprites stop at 200, but the keypad accepts
   * any value to 999 for exploration. Those numbers speak as
   * hundred-<digit> + the sprite clip for the remainder, in the
   * same attempt voice, preflighted so half a number never plays. */
  for (const kind of ['boy', 'girl']) {
    for (let h = 1; h <= 9; h++) {
      const p = path.join(__dirname, 'audio', kind, `hundred-${h}.mp3`);
      ok(fs.existsSync(p) && fs.statSync(p).size > 3000,
         `${kind}: hundred-${h} clip exists and is non-trivial`);
    }
  }
  async function pumpUntilClip(t, pred, what) {
    activeVt = t.vt;
    for (let elapsed = 0; elapsed < 20000; elapsed += 100) {
      await sleep(100);
      await tick();
      const u = t.pending.find(pred);
      if (u) return u;
    }
    throw Error('clip never started: ' + what);
  }
  for (const [game, a, b] of [['addition', 26, 51], ['cancellation', 78, 17]]) {
    const t = boot(game, 'cars', a, b), d = t.d;
    await drive(t);
    d.querySelector('#i-know').click();
    type(t, '666');
    /* Digit speech (2026-12-31) sounds a num-6 name per typed
     * digit; those clips are the digit-speech suite's subject,
     * not this one's — let them start and end here (their
     * sources land over the next ticks) so the pending queue
     * below holds only the speaker's own parts, as it did
     * before digit speech existed. */
    for (let waited = 0; waited < 20000; waited += 100) {
      await sleep(100); await tick();
      if (!t.pending.length) break;
      while (t.pending.length) t.pending.shift().onend();
      await tick();
    }
    const before = t.playCalls.length;
    speaker(t).click();
    const hundred = await pumpUntilClip(t,
      u => /\/hundred-6\.mp3$/.test(u.text), `${game}: hundred-6`);
    const calls1 = t.playCalls.slice(before);
    ok(calls1.length === 1 && calls1[0].frag === 'hundred-6',
       `${game}: 666 speaks hundred-6 first`);
    ok(calls1[0].p.noSpeechFallback === true &&
       (calls1[0].p.kind === 'boy' || calls1[0].p.kind === 'girl'),
       `${game}: hundred part uses the attempt voice, canonical only`);
    ok(digits(t).classList.contains('keypad-speaking'),
       `${game}: digits highlight while the hundred part plays`);
    ok(q(t).textContent === '666' && dimmed(t).every(x => !x),
       `${game}: 666 tap changes no entry and consumes no attempt`);
    hundred.onend();
    /* The remainder is a sprite slice; the harness names slices by
     * offset, which can collide across voices (girl 66 vs boy 58),
     * so match any non-hundred clip rather than the word label. */
    const rest = await pumpUntilClip(t,
      u => u.text && !/hundred/.test(u.text), `${game}: remainder slice`);
    const calls2 = t.playCalls.slice(before);
    ok(calls2.length === 2 && calls2[1].frag === 'num-66' &&
       calls2[1].p.kind === calls2[0].p.kind,
       `${game}: remainder follows as num-66 in the same voice`);
    rest.onend();
    await tick(); await sleep(50);
    ok(!digits(t).classList.contains('keypad-speaking'),
       `${game}: highlight clears after the last part`);

    /* Round hundreds speak as the hundred part alone. */
    while (q(t).textContent !== '?') key(t, 'back').click();
    type(t, '600');
    const before600 = t.playCalls.length;
    speaker(t).click();
    const h600 = await pumpUntilClip(t,
      u => /\/hundred-6\.mp3$/.test(u.text), `${game}: 600 hundred-6`);
    h600.onend();
    await tick(); await sleep(300);
    ok(t.playCalls.slice(before600).length === 1,
       `${game}: 600 plays exactly one part, no remainder clip`);
    ok(q(t).textContent === '600' && dimmed(t).every(x => !x),
       `${game}: 600 tap changes no entry and consumes no attempt`);
    t.close();
  }

  /* ---------- disabled while speaking: one utterance at a time ----------
   * Matt, 2026-12-24: Ayan found he could tap the speaker over
   * and over and stack the number on itself, echoing a gazillion
   * times. The button now disables synchronously on tap — before
   * the preflight — stays disabled for the whole utterance
   * (across keypad rebuilds), and re-enables on EVERY exit: end,
   * failed preflight, mute, close. Replays after it finishes
   * stay free and unlimited. */
  async function settleSpeaker(t, ms) {
    activeVt = t.vt;
    await tick(); await sleep(ms || 150); await tick();
  }
  /* End the most recent 'one hundred' clip (splice it out of
   * pending so a later find cannot re-end a spent unit). */
  async function endHundred(t) {
    let idx = -1;
    t.pending.forEach((u, i) => { if (u.text === 'one hundred') idx = i; });
    if (idx >= 0) t.pending.splice(idx, 1)[0].onend();
    await settleSpeaker(t);
  }
  for (const [game, a, b] of [['addition', 23, 18], ['cancellation', 38, 17]]) {
    const t = boot(game, 'cars', a, b), d = t.d, ctl = t.audioControl;
    await drive(t);
    d.querySelector('#i-know').click();
    type(t, '100');
    ok(speaker(t).disabled === false,
       `${game}: speaker starts enabled with digits entered`);

    /* (a)+(c)+(g) burst while playing: exactly one sequence,
     * disabled from the tap itself, extra activations fire
     * nothing at all. */
    const prep0 = ctl.prepareCalls, play0 = t.playCalls.length;
    speaker(t).click();
    ok(speaker(t).disabled === true &&
       speaker(t).getAttribute('aria-disabled') === 'true',
       `${game}: speaker disables synchronously on tap, before playback starts`);
    speaker(t).click(); speaker(t).click();
    speaker(t).dispatchEvent(new t.w.MouseEvent('click', { bubbles: true }));
    ok(ctl.prepareCalls === prep0 + 1,
       `${game}: activations on the disabled speaker start no new preflight`);
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(play0).filter(c => c.frag === 'num-100').length === 1,
       `${game}: a burst of taps makes exactly one num-100 playback`);
    ok(speaker(t).disabled === true,
       `${game}: speaker stays disabled while the clip plays`);
    ok(digits(t).classList.contains('keypad-speaking'),
       `${game}: digits highlight while it plays`);

    /* (f) keypress rebuild mid-utterance: the new button is
     * disabled too, and stays so when digits are retyped. */
    const oldBtn = speaker(t);
    key(t, 'back').click();
    ok(q(t).textContent === '10' && speaker(t) !== oldBtn,
       `${game}: editing rebuilds the speaker button mid-utterance`);
    ok(speaker(t).disabled === true,
       `${game}: rebuilt speaker renders disabled mid-utterance`);
    key(t, '0').click();
    ok(q(t).textContent === '100' && speaker(t).disabled === true,
       `${game}: retyped digits still render disabled until the utterance ends`);

    /* End: re-enabled, highlight gone. (d) a fresh tap plays
     * the number again. */
    await endHundred(t);
    ok(speaker(t).disabled === false &&
       speaker(t).getAttribute('aria-disabled') === null,
       `${game}: speaker re-enables when the utterance ends`);
    ok(!digits(t).classList.contains('keypad-speaking'),
       `${game}: highlight clears at the end`);
    const play1 = t.playCalls.length;
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(play1).filter(c => c.frag === 'num-100').length === 1,
       `${game}: tap after it finishes plays the number again`);
    await endHundred(t);
    ok(speaker(t).disabled === false,
       `${game}: re-enabled after the replay too`);

    /* (b) taps during the preflight window: still exactly one
     * sequence — the disable lands before prepareFragments. */
    ctl.holdPrepare = true;
    const prep2 = ctl.prepareCalls, play2 = t.playCalls.length;
    speaker(t).click();
    ok(speaker(t).disabled === true,
       `${game}: disabled from the tap, while the preflight is still open`);
    speaker(t).click(); speaker(t).click();
    ok(ctl.prepareCalls === prep2 + 1,
       `${game}: preflight-window taps start no second preflight`);
    ctl.releasePrepare();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(play2).filter(c => c.frag === 'num-100').length === 1,
       `${game}: the held preflight resolves to exactly one playback`);
    await endHundred(t);
    ok(speaker(t).disabled === false,
       `${game}: re-enabled after the preflight-window utterance`);

    /* (e) failed preflight: nothing plays, nothing latches,
     * and the next tap works. */
    ctl.failPrepare = true;
    const play3 = t.playCalls.length;
    speaker(t).click();
    ok(speaker(t).disabled === true,
       `${game}: a tap disables even when the preflight will fail`);
    await settleSpeaker(t, 300);
    ctl.failPrepare = false;
    ok(t.playCalls.slice(play3).length === 0,
       `${game}: failed preflight plays nothing`);
    ok(speaker(t).disabled === false,
       `${game}: failed preflight re-enables the speaker (no latch)`);
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(play3).filter(c => c.frag === 'num-100').length === 1,
       `${game}: speaker works again after the failed preflight`);
    await endHundred(t);

    /* (e) mute mid-utterance: re-enables, and the speaker
     * works again after unmuting. */
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(speaker(t).disabled === true,
       `${game}: disabled while playing before the mute`);
    d.querySelector('#sound-toggle').click();
    await settleSpeaker(t, 300);
    ok(speaker(t).disabled === false,
       `${game}: muting mid-utterance re-enables the speaker (no latch)`);
    t.pending.length = 0; // the cancelled clip's harness unit is spent
    d.querySelector('#sound-toggle').click();
    await settleSpeaker(t, 200);
    const play4 = t.playCalls.length;
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(play4).filter(c => c.frag === 'num-100').length === 1,
       `${game}: speaker plays again after unmuting`);
    await endHundred(t);
    ok(speaker(t).disabled === false,
       `${game}: re-enabled after the post-mute replay`);

    /* (e) close mid-utterance: re-enables; reopening keeps the
     * entry and the speaker works again. */
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(speaker(t).disabled === true,
       `${game}: disabled while playing before the close`);
    d.querySelector('#keypad-close').click();
    await settleSpeaker(t, 300);
    ok(sheet(t).hidden === true, `${game}: keypad closes mid-utterance`);
    ok(speaker(t).disabled === false,
       `${game}: closing mid-utterance re-enables the speaker (no latch)`);
    t.pending.length = 0; // the cancelled clip's harness unit is spent
    d.querySelector('#i-know').click();
    ok(sheet(t).hidden === false && q(t).textContent === '100' &&
       speaker(t).disabled === false,
       `${game}: reopened keypad keeps the entry with an enabled speaker`);
    const play5 = t.playCalls.length;
    speaker(t).click();
    await pumpUntilPlaying(t);
    ok(t.playCalls.slice(play5).filter(c => c.frag === 'num-100').length === 1,
       `${game}: speaker plays again after reopening`);
    await endHundred(t);
    ok(dimmed(t).every(x => !x),
       `${game}: no attempt consumed by any speaker tap in this section`);
    t.close();
  }

  /* ---------- muted: no play call at all ---------- */
  for (const game of ['addition', 'cancellation']) {
    const t = boot(game, 'cars', 23, 18, { muted: true }), d = t.d;
    await drive(t);
    d.querySelector('#i-know').click();
    type(t, '47');
    const before = t.playCalls.length;
    speaker(t).click();
    await tick(); await sleep(200);
    ok(t.playCalls.slice(before).filter(c => c.frag === 'num-47').length === 0,
       `${game}: muted speaker tap makes no play call`);
    ok(!t.pending.some(u => u.text === 'forty-seven'),
       `${game}: muted speaker tap starts no clip`);
    ok(q(t).textContent === '47' && dimmed(t).every(x => !x),
       `${game}: muted tap leaves entry and attempts untouched`);
    ok(speaker(t).disabled === false,
       `${game}: muted tap never disables the speaker`);
    t.close();
  }

  console.log(`Keypad answer speaker passed: ${checks} checks (speaker only in the keypad clone's answer box, zero space when empty, num-<value> in the attempt voice with highlight sync, free unlimited replays, disabled for the whole utterance with re-enable on end/failure/mute/close, muted silence, main + completed equations speaker-free, white 44px circular face).`);
})().catch(e => { console.error(e); process.exit(1); });
