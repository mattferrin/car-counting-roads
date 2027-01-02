'use strict';
/* Shape Solve — WHO SPEAKS WHAT, per direction (Matt's settled decision, 2026-12-31,
 * superseding the hearing-never-ends pins this suite carried on 2026-12-30 — those pins
 * asserted find-shape choice taps speak the tapped shape's name; Matt's catch was that a spoken
 * prompt name + a spoken choice name lets the child match sounds instead of recognising shapes,
 * so the taps' pins below are RE-PINNED to the settled rule, not deleted):
 *
 * FIND-SHAPE (the prompt names the shape; the choices are pictures): the PROMPT speaks — the
 * full written sentence "Tap <name>.", a canonical sentence clip, on arrival and on Hear again
 * — and the UNSPENT choice taps speak NO name. Every unspent choice tap (fresh or repeat)
 * answers with the one identical non-verbal pop through the door, stands/moves the preview as
 * before, and pulses the tapped card's outline. This is the recorded, named EXCEPTION to
 * hearing-never-ends, this direction only: hearing never ends here in the sense that no tap is
 * ever dead — it pops and previews — but an unrevealed name is the prompt's alone. A wrong
 * SUBMIT still speaks the submitted shape's name exactly once (the feedback) — and thereby
 * reveals it, which is where THE SPENT CARD SPEAKS TOO (below) takes over — and the correct
 * submit's praise + chant are untouched.
 *
 * FIND-NAME (the shape is shown; the choices are name chips): the chips keep hearing-never-ends
 * whole — a chip tap speaks the chip's name on EVERY tap, spent included. The prompt side gains
 * the sentence too: a canonical "Tap the name" clip on arrival and on the Hear again seat that
 * now stands in this direction — and it never speaks the target's name.
 *
 * AFTER THE ANSWER (Matt, 2026-12-31, later the same day): the one-side rule protects the name
 * only while it is the unknown being tested. Once the correct submit settles an exercise, the
 * name is the lesson's content — so in FIND-SHAPE a settled tile's tap now SPEAKS the tapped
 * shape's name (and pulses, as its taps always have; it no longer pops), and in FIND-NAME a
 * settled chip's tap goes on speaking its name exactly as before. The pins below land in the
 * celebration window and after it: the tile is never disabled, the tap stands no preview, arms
 * no ✓, runs no second correct response and moves no recorded result. Pre-answer pins above are
 * untouched by this rule.
 *
 * THE SPENT CARD SPEAKS TOO (Matt, 2027-01-01): the same revealed-name rule, one seat earlier.
 * A wrong submit speaks the picked name once as feedback; from then on that card's name is
 * revealed, so in FIND-SHAPE its re-taps speak its name on EVERY tap (and pulse; they no longer
 * pop — the name is the tap's answer), while unspent cards keep the pop-only tap above. In
 * FIND-NAME the spent chip already spoke its name on every tap under hearing-never-ends whole;
 * the audit for this ruling found that seat already compliant, so its pins below are unchanged
 * and stand as the evidence. A spent tap still stands no preview, arms no ✓, steals no standing
 * preview and submits nothing.
 *
 * ONE VOICE AT A TIME (Matt, 2027-01-01, later still): the taps above never speak OVER the
 * post-submit narration — while it sounds, tap speech yields at the door;
 * shape-quest-one-voice.test.cjs pins it.
 *
 * THE ECHO SCATTER'S DIRECTION RULE (Matt, 2027-01-01): the asking scatter of the target's
 * glyph is dealt in FIND-NAME only. In find-shape it pictured the ANSWER before the answer
 * ("after they answer, not before"), so its asking hosts stand empty below; the landing
 * flourish — after the answer — is untouched in both directions.
 *
 * Speech is counted AT THE DOOR (the page's one voice, shapes-voices.js, wrapped at create:
 * every speakShapeName, speakSubmitName, speakPromptSentence and tapPop call recorded), with sound working
 * throughout.
 *
 * The clips themselves: the nine shape names AND the ten prompt sentences exist as canonical
 * clips in both voices (audio/<voice>/shape-<id>.mp3, audio/<voice>/tap-shape-<id>.mp3,
 * audio/<voice>/tap-the-name.mp3 — generated and Whisper-verified by
 * scripts/generate-shape-clips.py) — pinned below by existence, so the sentences the door
 * reaches for are really there to sound.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { html, scripts, SHAPES_VOICES_IDX, bootDom } =
  require('./shape-quest-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const css = fs.readFileSync(path.join(__dirname, 'shape-quest.css'), 'utf8');
const controllerSrc = scripts[scripts.length - 1];
/* Boot with the door wrapped: every name, every prompt sentence and every pop the page speaks
 * is recorded, in order, and every correct response counted. (The boot itself — page, scripts,
 * JSDOM — is the shared harness, shape-quest-harness.cjs.) */
function bootHeard(url) {
  const dom = bootDom(url);
  const heard = [];
  const sentences = [];
  const correct = [];
  let pops = 0;
  scripts.forEach((src, i) => {
    dom.window.eval(src);
    if (i === SHAPES_VOICES_IDX) {
      const create = dom.window.ShapesVoices.create;
      dom.window.ShapesVoices.create = function (deps) {
        const v = create(deps);
        const speakName = v.speakShapeName;
        v.speakShapeName = function (token, id, voice, done) {
          heard.push(id);
          return speakName(token, id, voice, done);
        };
        if (v.speakSubmitName) { const speakSubmit = v.speakSubmitName; // the wrong submit's narration entry: a name heard is a name heard
          v.speakSubmitName = function (token, id, voice, done) { heard.push(id); return speakSubmit(token, id, voice, done); }; }
        if (v.speakPromptSentence) {
          const speakSentence = v.speakPromptSentence;
          v.speakPromptSentence = function (token, kind, voice, done) {
            sentences.push(kind);
            return speakSentence(token, kind, voice, done);
          };
        }
        if (v.tapPop) {
          const pop = v.tapPop;
          v.tapPop = function () { pops++; return pop(); };
        }
        const speakCorrect = v.speakCorrectResponse;
        v.speakCorrectResponse = function (token, id, a, b, cbs) {
          correct.push(id);
          return speakCorrect(token, id, a, b, cbs);
        };
        return v;
      };
    }
  });
  return { dom, heard, sentences, correct, pops: () => pops };
}
function settle(ms) { return new Promise((r) => setTimeout(r, ms || 30)); }
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}
function choices(doc) { return [...doc.querySelectorAll('.sq-choice')]; }
function chips(doc) { return [...doc.querySelectorAll('.sq-chip')]; }
function stat(dom) { return dom.window.ShapeQuest.statText(); }
function seat(doc) { return doc.getElementById('chant-replay'); }

/* At most one Hear again can stand anywhere on the page, in any phase, in either direction —
 * the shared arrival controls' invariant, sampled at the moments below. */
function oneHearAgain(doc, label) {
  const standing = [...doc.querySelectorAll('button')].filter((b) =>
    !b.hidden && b.textContent.trim() === 'Hear again');
  ok(standing.length <= 1, label + ': at most one Hear again stands');
}

/* One tap, one name: the door's record grows by exactly the tapped item's id — no more, no
 * less. Find-name's chips (and find-shape's submits) speak this way. */
async function tapSpeaks(heard, btn, id, label) {
  const before = heard.length;
  btn.click();
  await settle();
  eq(heard.length, before + 1, label + ': the tap speaks exactly once');
  eq(heard[heard.length - 1], id, label + ': the tap speaks its own name');
}

/* One tap, one pop, no name (find-shape's choices under the 2026-12-31 settled decision): the
 * door's name record does not grow, the pop count grows by exactly one, and the tapped card
 * wears the tap pulse. */
async function tapPops(rec, btn, label) {
  const heardBefore = rec.heard.length;
  const popsBefore = rec.pops();
  btn.click();
  ok(btn.classList.contains('sq-tap-pulse'),
    label + ': the tapped card pulses its outline');
  await settle();
  eq(rec.heard.length, heardBefore, label + ': the tap speaks no name');
  eq(rec.pops(), popsBefore + 1, label + ': the tap pops exactly once');
}

/* The clip inventory: every Stage 1 name AND every prompt sentence, both voices, on disk at
 * the transport's phrase path — the door's fetches land on real clips, not on the missing-file
 * silence. */
function clipInventory() {
  const ids = ['circle', 'square', 'triangle', 'rectangle', 'oval',
    'diamond', 'heart', 'star', 'pentagon'];
  for (const id of ids) {
    for (const voice of ['boy', 'girl']) {
      const name = path.join(__dirname, 'audio', voice, 'shape-' + id + '.mp3');
      ok(fs.existsSync(name) && fs.statSync(name).size > 2000,
        'clips: ' + voice + '/shape-' + id + '.mp3 exists (Whisper-verified at generation)');
      const sentence = path.join(__dirname, 'audio', voice, 'tap-shape-' + id + '.mp3');
      ok(fs.existsSync(sentence) && fs.statSync(sentence).size > 2000,
        'clips: ' + voice + '/tap-shape-' + id + '.mp3 exists (Whisper-verified at generation)');
    }
  }
  for (const voice of ['boy', 'girl']) {
    const file = path.join(__dirname, 'audio', voice, 'tap-the-name.mp3');
    ok(fs.existsSync(file) && fs.statSync(file).size > 2000,
      'clips: ' + voice + '/tap-the-name.mp3 exists (Whisper-verified at generation)');
  }
}

/* The wrong ✓ submit, both directions: the submitted item's name speaks exactly once (the
 * feedback), the item is spent — locked, never disabled — and the preview is consumed, hiding
 * the ✓. */
async function wrongSubmit(rec, btn, label) {
  const doc = rec.dom.window.document;
  const before = rec.heard.length;
  doc.getElementById('sq-submit').click();
  await settle();
  eq(rec.heard.length, before + 1, label + ': the wrong submit speaks once');
  eq(rec.heard[rec.heard.length - 1], btn.dataset.shapeId,
    label + ': the wrong submit speaks the submitted name');
  ok(!btn.disabled && btn.classList.contains('locked'),
    label + ': the spent item is locked, never disabled');
  eq(doc.getElementById('submit-row').hidden, true,
    label + ': the wrong submit consumes the preview and hides the ✓');
  /* Check-stays (Matt, 2027-01-01): the live ✓ is consumed,
   * but the pick keeps its check — settled, pure paint. */
  const marks = [...doc.querySelectorAll('.sq-settled-mark')];
  ok(marks.some((m) => m.dataset.shapeId === btn.dataset.shapeId),
    label + ': the submitted pick keeps its settled check');
  ok(marks.every((m) => m.tagName === 'SPAN' && m.getAttribute('aria-hidden') === 'true'),
    label + ': settled checks are pure paint — spans, aria-hidden, never controls');
  eq(doc.getElementById('settled-row').hidden, false,
    label + ': the settled row stands while a settled check stands');
}

/* A spent find-shape card's re-tap (Matt, 2027-01-01): the name the wrong submit revealed
 * speaks again — exactly once per tap, the card's own name — the card pulses, and it does NOT
 * pop: the name is the tap's answer now. */
async function tapSpentSpeaks(rec, btn, label) {
  const heardBefore = rec.heard.length;
  const popsBefore = rec.pops();
  btn.click();
  ok(btn.classList.contains('sq-tap-pulse'),
    label + ': the spent card pulses its outline');
  await settle();
  eq(rec.heard.length, heardBefore + 1, label + ': the spent tap speaks exactly once');
  eq(rec.heard[rec.heard.length - 1], btn.dataset.shapeId,
    label + ': the spent tap speaks its own name');
  eq(rec.pops(), popsBefore, label + ': the spent tap speaks its name, never pops');
}

/* A spent item's re-taps, both directions: each tap is answered the seat's way (the caller's
 * tap), and nothing else happens — no preview stands, no ✓ arms, nothing completes. */
async function spentRetaps(rec, tap, btn, label) {
  const doc = rec.dom.window.document;
  await tap(btn, label + ': a spent item re-tap');
  await tap(btn, label + ': a spent item re-tap again');
  ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden,
    label + ': a spent item stands no preview and arms no ✓');
  eq(stat(rec.dom).includes('Encounters completed: 0'), true,
    label + ': a spent item completes nothing');
}

/* The target, tapped and submitted after two spends: the untouched correct response runs once,
 * the exercise completes, and the first-submit credit is spent. */
async function completes(rec, tap, target, label) {
  await tap(target, label + ': the target tap after two spends');
  rec.dom.window.document.getElementById('sq-submit').click();
  await settle(); await settle();
  eq(rec.correct.length, 1, label + ': the correct submit runs the correct response, once');
  ok([...rec.dom.window.document.querySelectorAll('.sq-settled-mark')]
    .some((m) => m.dataset.shapeId === target.dataset.shapeId),
    label + ': the correct submit settles the target\u2019s check too — the check stays');
  ok(stat(rec.dom).includes('Encounters completed: 1'), label + ': the exercise completes');
  ok(stat(rec.dom).includes('First-submit completions: 0'),
    label + ': the wrong submits spent the first-submit credit');
}

/* The settled board, both directions (the header's AFTER THE ANSWER rule): every tile goes on
 * answering — each tap speaks the tapped shape's name exactly once (the caller's tapFn is
 * tapSpeaks) — the tile is never disabled, and nothing else moves: no preview stands, no ✓
 * arms, the correct response does not run again and the recorded completion stands. Speech
 * here is counted at the door (the calls the page makes); the ONE VOICE window — a tap
 * landing while the narration actually sounds — is pinned at the transport in
 * shape-quest-one-voice.test.cjs, where it is silent. */
async function postCorrectTaps(rec, tapFn, btns, label) {
  const doc = rec.dom.window.document;
  for (const btn of btns) {
    await tapFn(btn, label + ': a settled tile tap');
    ok(!btn.disabled, label + ': the settled tile is never disabled');
    ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden,
      label + ': a settled tap stands no preview and arms no ✓');
    eq(rec.correct.length, 1, label + ': the correct response does not run again');
    ok(stat(rec.dom).includes('Encounters completed: 1'),
      label + ': the recorded completion stands');
  }
}

/* A whole settled board, either direction: the taps speak (postCorrectTaps), a settled tap
 * never pops, and a find-shape card (pulseBtn, when given) pulses. The pulse is proven by
 * OBSERVING ITS ADD, never by sampling the class afterwards: the controller removes
 * .sq-tap-pulse on a 450ms timer (shape-stage.js pulseCard), so a sample after the awaited
 * settled taps races that timer — under load the taps outlast 450ms and the class is already
 * gone (the 2027-01-01 flake: 4 of 5 full-inventory runs, standalone always clean) — while a
 * sample in the tap's own frame can read a STALE pulse still standing from the asking phase.
 * A MutationObserver records the add itself: pulseCard's remove→add always produces the
 * mutation during the settled window, a stale class produces none, and observer callbacks are
 * microtasks — they are recorded before any 450ms timer can fire, under any load. The proof is
 * unchanged, only the instrument is honest: the settled tap must put the pulse on the card
 * during these taps. */
async function settledBoard(rec, tapFn, btns, pulseBtn, label) {
  const popsBefore = rec.pops();
  let pulsed = false;
  let observer = null;
  if (pulseBtn) {
    const Win = pulseBtn.ownerDocument.defaultView;
    observer = new Win.MutationObserver(() => {
      if (pulseBtn.classList.contains('sq-tap-pulse')) pulsed = true;
    });
    observer.observe(pulseBtn,
      { attributes: true, attributeFilter: ['class'] });
  }
  await postCorrectTaps(rec, tapFn, btns, label);
  if (observer) observer.disconnect();
  if (pulseBtn) ok(pulsed, label + ': the settled tap pulses the card');
  eq(rec.pops(), popsBefore, label + ': settled taps speak names, never pop');
}

/* The shape scatter in the asking state: twelve items in the direction's host, the other host
 * empty, and no copy carries an accessible name. (Landing items wear the same item class, so
 * this count also holds at the settled state.) The settled state (after the correct submit)
 * must render the prompt exactly as asking did — the 2026-12-31 device photos showed the
 * prompt jump left once the celebration banner stood. */
function stringStands(doc, hostSel, label) {
  const other = hostSel === '#sq-string' ? '#sq-string-display' : '#sq-string';
  ok(doc.querySelectorAll(hostSel + ' .sq-string-item').length === 12 &&
    doc.querySelectorAll(other + ' .sq-string-item').length === 0,
    label + ': the shape scatter stands in its own host only');
  ok([...doc.querySelectorAll(hostSel + ' .sq-string-item')].every((it) => {
    const svg = it.querySelector('svg');
    return svg && !svg.getAttribute('aria-label') && !svg.getAttribute('role');
  }), label + ': scatter copies carry no accessible name');
  ok([...doc.querySelectorAll(hostSel + ' .sq-string-item')].every((it) =>
    it.tagName === 'SPAN'),
    label + ': scatter items are plain spans — decoration, never controls');
}

/* Find-shape's asking state (the header's direction rule): NO scatter stands in either
 * host — a pre-answer backdrop of the target's glyph is a picture key; the glyph enters the
 * question area only at the landing. */
function echoAbsent(doc, label) {
  eq(doc.querySelectorAll('#sq-string .sq-string-item').length, 0, label + ': the bar stands empty before the answer');
  eq(doc.querySelectorAll('#sq-string-display .sq-string-item').length, 0, label + ': the display host stands empty before the answer');
}

/* The one-line find-shape prompt, identical in the asking and settled states: 'Tap' + the name
 * on one element, no period, no second prompt line, the aria-label matching the written
 * line. (The scatter beside it is each call site's own assertion now: stringStands where a
 * scatter stands, echoAbsent where the direction rule deals none.) */
function promptStands(doc, label) {
  eq(doc.getElementById('eq-prompt').textContent, 'Tap circle',
    label + ': the written prompt is one line naming the target, no period');
  eq(doc.getElementById('shape-prompt'), null,
    label + ': no second prompt line element stands');
  eq(doc.getElementById('eq-prompt').getAttribute('aria-label'), 'Tap circle',
    label + ': the aria-label matches the written line');
}

/* The landing flourish, standing after the correct submit: twelve items of the ANSWERED shape
 * in the direction's own host (Matt, 2027-01-01: the flourish carries the shape the child just
 * answered — for a non-circle target the glyph must be the target's own, the pictured shape's
 * glyph), each declaring a shade of the shapes' gold, the other host empty. The circles this
 * replaces (2026-12-31) were pinned here as neutral gray stand-ins; that pin is superseded by
 * the same ruling that changed the code. */
function landingStands(doc, hostSel, label) {
  const other = hostSel === '#sq-string' ? '#sq-string-display' : '#sq-string';
  const items = [...doc.querySelectorAll(hostSel + ' .sq-landing-item')];
  eq(items.length, 12, label + ': the landing flourish stands twelve items in its host');
  eq(doc.querySelectorAll(other + ' .sq-string-item').length, 0,
    label + ': the other host stands empty at landing');
  const paths = items.map((it) => it.querySelector('svg path').getAttribute('d'));
  ok(paths.every((p) => p === paths[0]),
    label + ': every landing item carries the one answered glyph');
  const art = doc.querySelector('#display-art svg path');
  ok(art && art.getAttribute('d') === paths[0],
    label + ': the landing glyph IS the answered shape, the pictured target itself');
  ok(items.every((it) => /^#[0-9a-f]{6}$/i.test(it.style.getPropertyValue('--sqfill')) &&
    it.querySelector('svg path')),
    label + ': every landing item declares a gold shade');
  ok(items.every((it) => {
    const fills = it.style.getPropertyValue('--sqfill');
    const n = parseInt(fills.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return r - b > 30 && r >= g && g >= b;
  }), label + ': every landing shade is a warm gold, never a gray');
}

/* Direction A (find-shape), Circle: the prompt speaks the SENTENCE (arrival + Hear again,
 * never the bare name); choice taps pop and preview, speaking nothing; a wrong submit speaks
 * the submitted name once and spends its card; the spent card speaks its revealed name on every
 * re-tap, stands no preview, steals no standing preview, and can never be submitted; the target
 * completes on praise + chant. */
async function hearingFindShape() {
  const rec = bootHeard(
    'https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=circle&dir=find-shape');
  const { dom, heard, sentences, correct } = rec;
  const doc = dom.window.document;
  const tap = (b, l) => tapPops(rec, b, l);
  /* The written prompt: ONE line, 'Tap' + the name, no period. */
  promptStands(doc, 'find-shape'); echoAbsent(doc, 'find-shape');
  /* The arrival prompt speaks the full sentence, once; wait for it so the tap deltas below are
   * the taps' alone. The bare name is NOT spoken by the prompt. */
  await until(() => sentences.includes('tap-shape-circle'),
    'find-shape: the arrival prompt sentence');
  eq(sentences.filter((k) => k === 'tap-shape-circle').length, 1, 'find-shape: the arrival speaks the sentence exactly once');
  eq(heard.includes('circle'), false, 'find-shape: the prompt never speaks the bare name');
  /* The seat stands open with its Hear again face, alone. */
  await until(() => !seat(doc).hidden && !seat(doc).disabled,
    'find-shape: the Hear again seat opens');
  oneHearAgain(doc, 'find-shape: arrival open');
  const sentenceCount = sentences.length;
  seat(doc).click();
  await settle();
  eq(sentences.length, sentenceCount + 1, 'find-shape: Hear again replays the sentence');
  eq(sentences[sentences.length - 1], 'tap-shape-circle', 'find-shape: Hear again speaks the same sentence');
  eq(heard.length, 0, 'find-shape: Hear again speaks no bare name');
  const list = choices(doc);
  eq(list.length, 3, 'find-shape: three choices stand');
  const target = list.find((b) => b.dataset.shapeId === 'circle');
  const wrongs = list.filter((b) => b.dataset.shapeId !== 'circle');
  const w1 = wrongs[0], w2 = wrongs[1];
  await tap(w1, 'find-shape: a fresh choice tap');
  ok(w1.classList.contains('sq-preview'), 'find-shape: the tap stands its preview');
  await tap(w1, 'find-shape: the same choice tapped again');
  await tap(target, 'find-shape: the target tap');
  ok(target.classList.contains('sq-preview') && !w1.classList.contains('sq-preview'), 'find-shape: the preview moves with the tap');
  await tap(w1, 'find-shape: swapping back');
  eq(correct.length, 0, 'find-shape: taps alone earn no response');
  /* The wrong submit speaks the name once — and no pop. */
  const popsBeforeSubmit = rec.pops();
  await wrongSubmit(rec, w1, 'find-shape');
  eq(rec.pops(), popsBeforeSubmit, 'find-shape: the submit does not pop');
  /* Spent: every re-tap speaks the revealed name; nothing else happens. */
  await spentRetaps(rec, (b, l) => tapSpentSpeaks(rec, b, l), w1, 'find-shape: a spent card');
  /* The others keep popping; a spent tap steals no preview. */
  await tap(w2, 'find-shape: another choice after the spend');
  ok(w2.classList.contains('sq-preview') && !doc.getElementById('submit-row').hidden, 'find-shape: the live choice previews and arms the ✓');
  await tapSpentSpeaks(rec, w1, 'find-shape: the spent card beside a standing preview');
  ok(w2.classList.contains('sq-preview'), 'find-shape: the spent tap leaves the standing preview alone');
  await wrongSubmit(rec, w2, 'find-shape: the second wrong submit');
  /* A wrong submit earns NO flourish — it is the correct answer's alone. */
  eq(doc.querySelectorAll('.sq-landing-item').length, 0, 'find-shape: wrong submits sprinkle nothing — no landing items stand');
  echoAbsent(doc, 'find-shape after wrong submits');
  await completes(rec, tap, target, 'find-shape');
  promptStands(doc, 'find-shape settled'); stringStands(doc, '#sq-string', 'find-shape settled'); landingStands(doc, '#sq-string', 'find-shape settled');
  /* After the answer the tiles speak their names, spent cards included. */
  await settledBoard(rec, (b, l) => tapSpeaks(heard, b, b.dataset.shapeId, l),
    [w1, target, w2], w2, 'find-shape post-correct');
  dom.window.close();
}

/* Direction B (find-name), Triangle: the chips speak their names on every tap (hearing never
 * ends, whole), the prompt speaks "Tap the name" on arrival and on its Hear again seat — which
 * stands in this direction once arrival opens and not during the song phase — and the prompt
 * side never speaks the target's name. */
async function hearingFindName() {
  const rec = bootHeard(
    'https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=triangle&dir=find-name');
  const { dom, heard, sentences, correct } = rec;
  const doc = dom.window.document;
  /* During the song phase the seat wears its Start face — no Hear again stands before the
   * question has been asked. Sampled while the arrival sentence is still outstanding: a
   * visible, enabled Hear again must never appear then. */
  let guard = 0;
  while (!sentences.length && guard++ < 200) {
    const s = seat(doc);
    ok(s.hidden || s.disabled || s.textContent.trim() !== 'Hear again',
      'find-name: no live Hear again during the song phase');
    oneHearAgain(doc, 'find-name: song phase');
    await settle();
  }
  /* The arrival speaks the sentence; the target's name has not been spoken by anything. */
  await until(() => sentences.includes('tap-the-name'),
    'find-name: the arrival prompt sentence');
  eq(sentences.every((k) => k === 'tap-the-name'), true,
    'find-name: the prompt speaks only its own sentence');
  eq(heard.length, 0,
    'find-name: the prompt side never speaks the target name');
  stringStands(doc, '#sq-string-display', 'find-name');
  /* The seat now stands in this direction too. */
  await until(() => !seat(doc).hidden && !seat(doc).disabled,
    'find-name: the Hear again seat opens');
  eq(seat(doc).textContent.trim(), 'Hear again', 'find-name: the seat wears the Hear again face');
  oneHearAgain(doc, 'find-name: arrival open');
  const sentenceCount = sentences.length;
  seat(doc).click();
  await settle();
  eq(sentences.length, sentenceCount + 1, 'find-name: Hear again replays the sentence');
  eq(heard.length, 0, 'find-name: Hear again still speaks no target name');
  const list = chips(doc);
  eq(list.length, 3, 'find-name: three chips stand');
  const target = list.find((b) => b.dataset.shapeId === 'triangle');
  const wrongs = list.filter((b) => b.dataset.shapeId !== 'triangle');
  const w1 = wrongs[0], w2 = wrongs[1];
  const tap = (b, l) => tapSpeaks(heard, b, b.dataset.shapeId, l);
  await tap(w1, 'find-name: a fresh chip tap');
  await tap(w1, 'find-name: the same chip tapped again');
  eq(rec.pops(), 0, 'find-name: chip taps never pop — they speak');
  await wrongSubmit(rec, w1, 'find-name');
  /* Audit (2027-01-01): the spent chip already speaks on every re-tap — no change needed; these pins are the evidence. */
  await spentRetaps(rec, tap, w1, 'find-name: a spent chip');
  await tap(w2, 'find-name: another chip after the spend');
  await tap(w1, 'find-name: the spent chip beside a standing preview');
  ok(w2.classList.contains('sq-preview'),
    'find-name: the spent tap leaves the standing preview alone');
  await wrongSubmit(rec, w2, 'find-name: the second wrong submit');
  await completes(rec, tap, target, 'find-name');
  /* After the answer the chips go on speaking, exactly as before it. */
  await settledBoard(rec, tap, [w1, target, w2], null, 'find-name post-correct'); landingStands(doc, '#sq-string-display', 'find-name settled');
  oneHearAgain(doc, 'find-name: settled');
  dom.window.close();
}

/* The ONE-LINE prompt's structural pins (Matt, 2026-12-31): one element, centred as a unit in
 * EVERY state, the name:verb ratio 1.5:1 by construction (the verb at .67em of the line's one
 * size) — and no celebration-banner condition anywhere in the Shapes sheet, whose borrowed
 * .equation centring used to switch off while the banner stood (the settled state's
 * left-aligned rendering on device). */
function promptContracts() {
  ok(html.includes('class="sq-prompt" id="eq-prompt"') && html.includes('id="sq-prompt-name"') && !html.includes('id="shape-prompt"'),
    'the prompt is one element: verb span + name span, no second line element');
  ok(/\.sq-prompt\s*\{[^}]*justify-content:\s*center/.test(css) && /\.sq-prompt\s*\{[^}]*flex-wrap:\s*nowrap/.test(css),
    'the prompt rule centres the phrase as one nowrap unit');
  ok(/\.sq-prompt-verb\s*\{[^}]*font-size:\s*\.67em/.test(css),
    'the verb is .67em of the name size: the 1.5:1 ratio holds at every width');
  ok(!css.includes('celebrate-banner'), 'no celebration-banner condition in the Shapes sheet can move the prompt');
  ok(html.includes('id="sq-string" aria-hidden="true"') && html.includes('id="sq-string-display" aria-hidden="true"'),
    'both string hosts stand in the markup, aria-hidden');
  ok(/\.sq-string\s*\{[^}]*pointer-events:\s*none/.test(css) && /\.sq-string \.sq-seg[^{]*\{[^}]*display:\s*none/.test(css) && /\.sq-string \.sq-fill\s*\{[^}]*fill:\s*var\(--sqfill, #e9a13b\)/.test(css),
    'the string is inert fill-only paint: no segments, no points, no taps');
  ok(controllerSrc.includes('createShapeString'), 'the string is built by the one slot-table builder (shape-stage.js)');
  ok(/\.sq-fill\s*\{[^}]*var\(--sqfill/.test(css) && css.includes('@keyframes sq-sprinkle') &&
    /\.sq-landing-item\s*\{[^}]*animation:\s*sq-sprinkle/.test(css),
    'the landing flourish: per-item gold shades through --sqfill, one gentle keyframed settle');
  ok(controllerSrc.includes('shapeString.landing(cur.dir, cur.shape)') &&
    !controllerSrc.includes("Bank.shape('circle')"),
    'the flourish payload is the answered shape itself — no neutral stand-in is dealt');
  ok(/\.sq-string-item svg\s*\{[^}]*transform:\s*rotate\(var\(--sqrot/.test(css),
    'the scatter turn rides the item svg (--sqrot), where the landing transform animation cannot eat it');
}

/* The string's uniform rule: the slot layout is identical for every target; only the glyph changes. */
async function stringUniformity() {
  const layout = async (id) => {
    const rec = bootHeard('https://mathachoo.com/test/shape-quest.html' +
      '#v=1&kind=shapes&shape=' + id + '&dir=find-shape');
    const doc = rec.dom.window.document;
    await settle();
    const items = [...doc.querySelectorAll('#sq-string .sq-string-item')];
    const out = { styles: items.map((it) => it.getAttribute('style')),
      glyphs: items.map((it) => it.querySelector('svg path').getAttribute('d')) };
    rec.dom.window.close();
    return out;
  };
  const circle = await layout('circle');
  const square = await layout('square');
  const pentagon = await layout('pentagon');
  ok(circle.styles.join('|') === square.styles.join('|') &&
    square.styles.join('|') === pentagon.styles.join('|'),
    'string uniformity: three targets share the exact slot layout');
  ok(circle.glyphs.join() !== square.glyphs.join() &&
    square.glyphs.join() !== pentagon.glyphs.join() &&
    circle.glyphs.join() !== pentagon.glyphs.join(),
    'string uniformity: only the glyph differs between targets');
  [circle, square, pentagon].forEach((drive, i) => {
    ok(drive.glyphs.every((g) => g === drive.glyphs[0]),
      'string uniformity: drive ' + (i + 1) + ' scatters the asked shape\'s glyph and no other shape\'s');
  });
}

/* Check-stays, whole (Matt's ruling, 2027-01-01 17:18; his device photo the same evening: the
 * submitted pentagon wore its outline but NO check under it — the submit had consumed the ✓).
 * The per-submit pins ride wrongSubmit/completes above; this drive pins the rest: no check
 * before a submit and never an empty settled row, the mark's inertness, its seat (stubbed rects,
 * the colocation discipline — the mark's centre under its pick's, re-seats idempotent), and its
 * standing under a fresh preview until the target's settles beside it. Pentagon, both directions
 * — his screenshot's page. */
function stubRect(el, left, width) {
  el.getBoundingClientRect = () => ({ left, width, right: left + width, top: 0, bottom: 64, height: 64 });
}
function markDx(mark) { const m = /translateX\((-?[\d.]+)px\)/.exec(mark.style.transform || ''); return m ? Number(m[1]) : 0; }
async function checkStaysDrive(url, listFn, label) {
  const rec = bootHeard(url);
  const doc = rec.dom.window.document;
  await settle();
  const list = listFn(doc);
  const target = list.find((b) => b.dataset.shapeId === 'pentagon');
  const wrong = list.find((b) => b.dataset.shapeId !== 'pentagon');
  const third = list.find((b) => b !== target && b !== wrong);
  const marks = () => [...doc.querySelectorAll('.sq-settled-mark')];
  eq(doc.getElementById('settled-row').hidden, true, label + ': arrival: the settled row stands hidden — never an empty shell');
  eq(marks().length, 0, label + ': arrival: no settled check stands');
  wrong.click(); await settle();
  eq(doc.getElementById('submit-row').hidden, false, label + ': the preview arms the ✓ as before');
  eq(marks().length, 0, label + ': a preview alone settles no check — only a submit does');
  await wrongSubmit(rec, wrong, label);
  eq(marks().length, 1, label + ': one settled check stands after the wrong submit');
  eq(marks()[0].dataset.shapeId, wrong.dataset.shapeId, label + ': the settled check stands on the submitted pick');
  marks()[0].click(); await settle();
  ok(!doc.querySelector('.sq-preview') && doc.getElementById('submit-row').hidden && marks().length === 1,
    label + ': tapping the settled check changes nothing — no preview, no ✓, no second mark');
  stubRect(wrong, 100, 128);
  const mark = marks()[0];
  let rendered = 0;
  mark.getBoundingClientRect = () => ({ left: 300 + rendered, width: 84, right: 384 + rendered, top: 0, bottom: 64, height: 64 });
  const realCS = rec.dom.window.getComputedStyle.bind(rec.dom.window);
  rec.dom.window.getComputedStyle = (elm, pseudo) => (elm === mark
    ? { transform: !rendered ? 'none' : 'matrix(1, 0, 0, 1, ' + rendered + ', 0)' } : realCS(elm, pseudo));
  rec.dom.window.dispatchEvent(new rec.dom.window.Event('resize'));
  eq(300 + markDx(mark) + 42, 164, label + ': the settled check seats centred under its pick (dx ' + markDx(mark) + ')');
  rendered = markDx(mark);
  rec.dom.window.dispatchEvent(new rec.dom.window.Event('resize'));
  eq(markDx(mark), rendered, label + ': re-seating the settled check does not drift');
  rec.dom.window.getComputedStyle = realCS;
  target.click(); await settle();
  eq(doc.getElementById('submit-row').hidden, false, label + ': a fresh preview re-arms the ✓');
  eq(marks().length, 1, label + ': the spent pick keeps its check under the fresh preview');
  doc.getElementById('sq-submit').click(); await settle(); await settle();
  eq(marks().length, 2, label + ': the correct submit settles the target\u2019s check beside the spent pick\u2019s');
  ok(marks().some((m) => m.dataset.shapeId === 'pentagon') &&
    !marks().some((m) => m.dataset.shapeId === third.dataset.shapeId),
    label + ': checks stand under both submitted picks and no other');
  eq(doc.getElementById('submit-row').hidden, true, label + ': the settled board holds no live ✓ — the checks are the record');
  rec.dom.window.close();
}
async function checkStays() {
  await checkStaysDrive('https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=pentagon&dir=find-shape', choices, 'check-stays find-shape');
  await checkStaysDrive('https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=pentagon&dir=find-name', chips, 'check-stays find-name');
}

(async () => { promptContracts(); clipInventory(); await stringUniformity(); await hearingFindShape(); await hearingFindName(); await checkStays();
  console.log(`shape-quest-hearing.test.cjs: ${checks} checks passed`); })().catch((e) => { console.error(e); process.exit(1); });
