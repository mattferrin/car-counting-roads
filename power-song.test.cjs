'use strict';
/* "Make a Ten" — the Power of Ten lesson's song (Matt,
 * 2026-12-28), pinned the way inverse-cues.test.cjs pins the
 * inverse family it mirrors:
 *
 *   - the ONE recording (audio/make-a-ten.mp3, the whole first
 *     pass) is the family's only file: the quest-songs table
 *     holds one entry for it, no piece is a separate file or
 *     a separate song entry, and the transport derives every
 *     piece from its decoded buffer through the ONE master
 *     mechanism both sliced families share;
 *   - the mapping is declared data in the transport
 *     (POWER_CUE_KEYS / POWER_SLICES): question1/question2 ×
 *     addition/cancellation, cut on the verified word
 *     boundaries of the shipped file (Matt's ear);
 *   - the triggers are exactly the lesson's: the tap that
 *     correctly answers question 1 sings the operation's
 *     first piece, the tap that correctly answers question 2
 *     its second — advance() is the lesson's only playCue
 *     call site, so a wrong tap, the lesson's start and its
 *     end sing nothing;
 *   - the completed lesson's speak button (the inverse
 *     Speak's labelled pill, seated in the lesson panel's own
 *     title row) sings the full recording through a
 *     preempting cue, and its re-press fades and restarts it;
 *   - the pieces are cues on the shared lifecycle surfaces:
 *     a committed answer closes their windows
 *     (closeSongWindows), dialogs interrupt them, the mute
 *     fade reaches them — and the full song is NOT closed by
 *     a commitment, exactly like the inverse family's.
 *
 * Two layers, as in inverse-cues: source/wiring pins, then a
 * mocked transport driving QuestAudio directly (the master is
 * 21,310 samples at a 1kHz rate, its channel data the sample
 * index, so a slice identifies itself by start and length),
 * then full-page drives of both quests through a due Power
 * lesson on the canonical harness, asserting the started
 * buffers end to end. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootQuest } = require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const PV = require('./pattern-victories.js');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* The four pieces, as (startSample, length) at the mocked
 * 1kHz rate — the declared seconds, exactly. */
const PIECES = {
  'question1:addition': [440, 4820],
  'question2:addition': [5260, 5260],
  'question1:cancellation': [10520, 5260],
  'question2:cancellation': [15780, 5530],
};

function wiringTable() {
  const songs = require('./quest-songs.js');
  const entry = songs.find((s) => s.key === 'make-a-ten');
  ok(!!entry && entry.stem === 'make-a-ten' &&
     entry.url === 'audio/make-a-ten.mp3' &&
     entry.claim === 'mathachoo:make-a-ten-played:',
    'the song table holds the one recording under its derived url and claim');
  const asset = path.join(__dirname, 'audio', 'make-a-ten.mp3');
  ok(fs.existsSync(asset) && fs.statSync(asset).size > 100000,
    'the recording itself ships (audio/make-a-ten.mp3)');
  const pieceFiles = fs.readdirSync(path.join(__dirname, 'audio'))
    .filter((f) => /^make-a-ten-.+\.mp3$/.test(f));
  assert.deepEqual(pieceFiles, [],
    'no piece is a separate file — the pieces are slices, not files');
  checks++;
  for (const name of ['add-the-rest', 'find-a-ten', 'take-the-rest']) {
    ok(!songs.some((s) => s.key === name || s.stem === name),
      'no song entry for the piece ' + name + ' — pieces are not songs');
  }
}

function wiringTransport() {
  const qa = read('quest-audio.js');
  ok(qa.includes("addition: { question1: 'make-a-ten', question2: 'add-the-rest' },\n" +
      "    cancellation: { question1: 'find-a-ten', question2: 'take-the-rest' }"),
    'POWER_CUE_KEYS declares the question-to-clip mapping');
  ok(qa.includes('addition: { question1: [0.44, 5.26], question2: [5.26, 10.52] },\n' +
      '    cancellation: { question1: [10.52, 15.78], question2: [15.78, 21.31] }'),
    'POWER_SLICES declares the verified intervals of the one recording');
  ok(qa.includes('var powerMasterStore = createSongMaster(POWER_SONG_URL, POWER_SONG_STEM);'),
    'the power family holds its master through the shared mechanism');
  ok(qa.includes('var inverseMasterStore = createSongMaster(INVERSE_SONG_URL, INVERSE_SONG_STEM);'),
    'the inverse family holds its master through the same mechanism');
  ok(qa.includes('function loadInverseMaster(ctx) { return inverseMasterStore.load(ctx); }'),
    'the inverse loader delegates — no second loader survives the generalization');
}

function wiringJingles() {
  const qa = read('quest-audio.js');
  ok(qa.includes("POWER_SONG_URL, 'mathachoo:' + key + '-played:', key, {\n" +
      "          priority: true, mode: 'cue',\n" +
      '          bufferLoader: powerSliceLoader(operation, kind)\n' +
      '        });'),
    'the pieces are priority cues derived from the master by the declared loader');
}

function wiringFullSong() {
  const qa = read('quest-audio.js');
  ok(qa.includes("POWER_SONG_URL, POWER_SONG_CLAIM, 'make-a-ten', {\n" +
      "      priority: true, preempt: true, mode: 'cue',\n" +
      '      bufferLoader: powerFullLoader()\n' +
      '    });'),
    'the full song is a priority, preempting cue — the speak tap fades a sounding song and starts at once');
}

function wiringLifecycle() {
  const qa = read('quest-audio.js');
  ok(qa.includes('closeInverseCues(); closePowerCues();'),
    'closeSongWindows closes the power pieces beside the inverse cues');
  ok(qa.includes('interruptInverseCues(); interruptPowerCues();'),
    'interruptSongWindows interrupts the power family beside the inverse family');
  ok(qa.includes('fadeInverseCues(); fadePowerCues();'),
    'fadeJingles fades the power family beside the inverse family');
  ok(qa.includes('powerSongJingle.scopeExercise(id);'),
    'setJingleExercise scopes the power family');
  for (const surface of ['playPowerCue:playPowerCue', 'warmPowerCue:warmPowerCue',
      'powerCuePlayed:powerCuePlayed', 'powerCuePlaying:powerCuePlaying',
      'playPowerSong:playPowerSong', 'powerSongPlaying:powerSongPlaying',
      'fadePowerSong:fadePowerSong']) {
    ok(qa.includes(surface), 'the transport exports ' + surface.split(':')[0]);
  }
}

function wiringHooks() {
  for (const [file, op] of [['addition-quest.js', 'addition'],
      ['cancellation-quest.js', 'cancellation']]) {
    const src = read(file);
    ok(src.includes("playCue: function (kind) { return questAudio.playPowerCue ? questAudio.playPowerCue(kind, '" + op + "') : null; }"),
      file + ': the lesson hook plays this quest\'s pieces (' + op + ')');
    ok(src.includes("warm: function () { if (questAudio.warmPowerCue) questAudio.warmPowerCue('question1', '" + op + "'); }"),
      file + ': the lesson hook warms the first piece');
    ok(src.includes('playSong: function () { return questAudio.playPowerSong ? questAudio.playPowerSong() : null; }'),
      file + ': the lesson hook plays the full song');
    ok(src.includes('playingSong: function () { return questAudio.powerSongPlaying ? questAudio.powerSongPlaying() : false; }'),
      file + ': the lesson hook reports the full song sounding');
    ok(src.includes('fadeSong: function () { return questAudio.fadePowerSong ? questAudio.fadePowerSong() : null; }'),
      file + ': the lesson hook fades the full song for a restart');
  }
  const pot = read('power-of-ten.js');
  ok(pot.includes("hooks.song.playCue(stage === 0 ? 'question1' : 'question2')"),
    'the answered question picks its piece in advance()');
  ok((pot.match(/\.playCue\(/g) || []).length === 1,
    'advance() is the lesson\'s only playCue call site — no other tap can sing a piece');
  ok(pot.includes("speakBtn.className = 'power-ten-speak';"),
    'the speak button carries the lesson\'s own class');
  ok(pot.includes("iconHtml('controls/speak', 'power-ten-speak-icon')"),
    'the speak button wears the controls/speak artwork');
  ok(pot.includes('<span class="power-ten-speak-label">Speak</span>'),
    'the speak button is labelled Speak');
  ok(pot.includes("speakBtn.setAttribute('aria-label', 'Play the Make a Ten song');"),
    'the speak button names the song for assistive tech');
  ok(pot.indexOf("panel.classList.add('power-ten-complete')") <
     pot.indexOf('speakBtn.hidden = false;'),
    'the speak button appears when the lesson completes');
  ok(pot.includes('if (hooks.song && hooks.song.warm) hooks.song.warm();'),
    'the lesson start warms the first piece through the hook');
  for (const file of ['free-play-controller.js', 'quest-celebration.js', 'inverse-quest.js']) {
    const src = read(file);
    ok(!src.includes('playPowerCue') && !src.includes('power-ten-speak'),
      file + ' carries no power-song wiring — the song lives in the lesson only');
  }
}

function wiring() {
  wiringTable();
  wiringTransport();
  wiringJingles();
  wiringFullSong();
  wiringLifecycle();
  wiringHooks();
}

/* ---- the mocked transport: the shared song-transport mock
 * (test-helpers/song-transport-mock.cjs), with this family's
 * recording — 21.31s at the mocked 1000Hz rate, its channel
 * data the sample index itself, so a slice cut from it
 * identifies itself by its first sample ---- */
const { freshSongAudio } = require('./test-helpers/song-transport-mock.cjs');
function freshAudio() {
  const realm = freshSongAudio({ masterLength: 21310, masterDuration: 21.31 });
  realm.close = () => {};
  return realm;
}
function startedSlice(s, i) {
  const b = s.log.starts[i] && s.log.starts[i].buffer;
  if (!b) return null;
  return b === s.master ? 'master' : [b._startSample, b.length];
}

async function transportSlices() {
  const s = freshAudio();
  try {
    s.audio.setJingleExercise('ex1');
    for (const slot of Object.keys(PIECES)) {
      const [kind, operation] = slot.split(':');
      const before = s.log.starts.length;
      const h = s.audio.playPowerCue(kind, operation);
      ok(!!h && await h.promise === true, slot + ': the piece starts');
      assert.deepEqual(startedSlice(s, before), PIECES[slot],
        slot + ': the started buffer is the declared slice of the one recording');
      checks++;
      s.log.starts[before].onended();
    }
    assert.deepEqual(s.log.fetches, ['audio/make-a-ten.mp3'],
      'the whole family fetched the one recording exactly once');
    checks++;
  } finally { s.close(); }
}

async function transportCues() {
  const s = freshAudio();
  try {
    s.audio.setJingleExercise('ex1');
    const h1 = s.audio.playPowerCue('question1', 'addition');
    ok(!!h1 && await h1.promise === true, 'cue: the first answer sings');
    s.log.starts[0].onended();
    const h2 = s.audio.playPowerCue('question1', 'addition');
    ok(!!h2 && await h2.promise === true && s.log.starts.length === 2,
      'cue: a re-asked question answered again sings again (no once-per-exercise claim)');
    s.log.starts[1].onended();
    ok(s.audio.playPowerCue('question3', 'addition') === null &&
       s.audio.playPowerCue('question1', 'multiplication') === null &&
       s.audio.powerCuePlayed('question3', 'addition') === false &&
       s.log.starts.length === 2,
      'unknown (kind, operation) pairs no-op — no handle, no start');
    const hs = s.audio.playPowerSong();
    ok(!!hs && await hs.promise === true &&
       startedSlice(s, 2) === 'master' &&
       s.audio.powerSongPlaying() === true,
      'the full song starts the whole recording and reports itself sounding');
    s.log.starts[2].onended();
  } finally { s.close(); }
}

async function transportPreempt() {
  const s = freshAudio();
  try {
    s.audio.setJingleExercise('ex1');
    const hla = s.audio.playLookAgain();
    ok(!!hla && await hla.promise === true, 'preempt: the closing song sounds');
    const closingSrc = s.log.starts[0];
    let songStarted = null;
    const hsg = s.audio.playPowerSong();
    ok(!!hsg, 'preempt: the speak attempt is taken while the closing song sounds');
    hsg.promise.then((v) => { songStarted = v; });
    await sleep(450);
    const fadeStop = s.log.stops.find((x) => x.src === closingSrc);
    ok(songStarted === true && s.log.starts.length === 2 && !!fadeStop &&
       Math.abs(fadeStop.at - 0.2) < 1e-9 && s.audio.lookAgainPlaying() === false,
      'preempt: the speak song starts at once; the closing song fades (stop at 0.2)');
    s.log.starts.forEach((x) => { if (x.onended) x.onended(); });
  } finally { s.close(); }
  const q = freshAudio();
  try {
    q.audio.setJingleExercise('ex1');
    ok(await (q.audio.playLookAgain() || {}).promise === true,
      'preempt: the closing song sounds (piece case)');
    let cueStarted = null;
    const hc = q.audio.playPowerCue('question1', 'addition');
    hc.promise.then((v) => { cueStarted = v; });
    await sleep(450);
    ok(cueStarted === null && q.log.starts.length === 1,
      'preempt: an automatic piece still waits for the closing song');
    q.log.starts[0].onended();
    await sleep(400);
    ok(cueStarted === true, 'preempt: the waiting piece starts when the closing song ends');
  } finally { q.close(); }
}

async function transportLifecycle() {
  const s = freshAudio();
  try {
    s.audio.setJingleExercise('ex1');
    s.audio.closeSongWindows();
    ok(s.audio.powerCuePlayed('question1', 'addition') === true,
      'close: a committed answer closes the pieces\' windows for the exercise');
    ok(s.audio.playPowerCue('question1', 'addition') === null &&
       s.log.starts.length === 0,
      'close: a closed piece never starts');
    const hs = s.audio.playPowerSong();
    ok(!!hs && await hs.promise === true && s.log.starts.length === 1,
      'close: the full song is NOT closed — it is the completed lesson\'s replay');
    s.log.starts[0].onended();
    s.audio.setJingleExercise('ex2');
    const h2 = s.audio.playPowerCue('question1', 'addition');
    ok(!!h2 && await h2.promise === true,
      'close: the next exercise scopes the pieces open again');
    ok(s.audio.powerCuePlaying('question1', 'addition') === true,
      'interrupt: the piece reports itself sounding');
    s.audio.interruptSongWindows();
    ok(s.audio.powerCuePlaying('question1', 'addition') === false &&
       s.log.stops.some((x) => x.src === s.log.starts[1]),
      'interrupt: a dialog interruption stops the sounding piece');
  } finally { s.close(); }
}

/* ---- full-page drives: a due Power lesson on each quest ---- */
function bootPowerQuest(page, op, problem) {
  return bootQuest({
    page, url: 'https://example.org/test/' + page,
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      /* jsdom reports the page hidden (prerender); a song
       * attempt on a hidden page is refused by design, so the
       * drive presents a visible page, as the other song
       * suites do. */
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      for (const id of ['left-grid', 'right-grid']) {
        const el = w.document.getElementById(id);
        if (el) Object.defineProperty(el, 'clientWidth', { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
    },
    seed(w) {
      /* The repo's own lesson-drive seeding (power-flight-
       * freeze): a committed Power obligation in the journey,
       * so the page boots to the banner offering the Power
       * continuation and the lesson starts in-flow. */
      const session = require('./quest-progression.js').freshSession(false);
      session.pattern = PV.createState();
      session.journey = { sessionId: 'seed', nextId: 10, active: null,
        obligation: { kind: 'power', operation: op, problem },
        reservation: null, presentation: null, reservationOperation: null };
      seedQuest(w, { path: '/test/', quest: op,
        range: { lower: 0, upper: 20 }, session });
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
}

/* Advance virtual time, ending every started unit, until the
 * predicate holds; every started buffer-source buffer is
 * recorded in `seen` as it is drained. */
async function settle(t, seen, pred, label) {
  for (let i = 0; i < 600; i++) {
    while (t.pending.length) {
      const unit = t.pending.shift();
      if (unit.source && unit.source.buffer) seen.push(unit.source.buffer);
      if (unit.onend) unit.onend();
    }
    if (pred()) return;
    await t.vt.advance(50);
  }
  assert.fail('drive did not reach: ' + label);
}

const isPiece = (b, slot) => !!b && b._startSample === PIECES[slot][0] &&
  b.length === PIECES[slot][1];
const isMaster = (b) => !!b && b.bytes && b.bytes.path === 'audio/make-a-ten.mp3';
const panelOf = (t) => t.d.querySelector('.power-ten');
const choicesOf = (t) => [...t.d.querySelectorAll('.power-ten-choices button')];

/* Boot to the offered Power continuation and start the
 * lesson. A real session unlocks the audio context with the
 * child's first tap anywhere (the document pointerdown
 * listener); a synthetic .click() fires no pointerdown, so
 * the drive supplies the tap a real session guarantees
 * before the lesson begins. */
async function startLesson(t, seen, op) {
  t.d.body.dispatchEvent(new t.w.MouseEvent('pointerdown', { bubbles: true }));
  await settle(t, seen, () => {
    const next = t.d.querySelector('#new-mystery');
    return next && !next.hidden && !next.disabled &&
      next.dataset.powerNext === 'true';
  }, op + ': the Power continuation is offered');
  t.d.querySelector('#new-mystery').click();
  seen.length = 0;
  await settle(t, seen, () => panelOf(t) && !panelOf(t).hidden &&
      choicesOf(t).length > 0,
    op + ': the due lesson presents its first question');
}

async function tapWrongAnswer(t, seen, plan, op) {
  const wrong = choicesOf(t).find((c) => Number(c.dataset.value) !== plan.distance);
  const heardBefore = seen.length;
  wrong.click();
  await t.vt.advance(300);
  while (t.pending.length) {
    const unit = t.pending.shift();
    if (unit.source && unit.source.buffer) seen.push(unit.source.buffer);
    if (unit.onend) unit.onend();
  }
  ok(seen.slice(heardBefore).every((buf) => !isPiece(buf, 'question1:' + op) && !isMaster(buf)),
    op + ': a wrong tap sings nothing');
}

async function tapAnswer(t, seen, value, label) {
  choicesOf(t).find((c) => Number(c.dataset.value) === value).click();
  await settle(t, seen, () => seen.some((buf) => isPiece(buf, label.slot)),
    label.reached);
}

async function speakAtCompletion(t, seen, op) {
  const speak = t.d.querySelector('.power-ten-speak');
  await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
      speak && !speak.hidden, op + ': the completed lesson offers its speak button');
  ok(speak.textContent.includes('Speak'),
    op + ': the speak button carries its label');
  ok(speak.getAttribute('aria-label') === 'Play the Make a Ten song',
    op + ': the speak button names the song');
  const mastersBefore = seen.filter(isMaster).length;
  speak.click();
  await settle(t, seen, () => seen.filter(isMaster).length > mastersBefore,
    op + ': the speak tap starts the full recording');
  ok(true, op + ': the speak button sang the whole song');
}

async function driveLesson(page, op, problem) {
  const t = bootPowerQuest(page, op, problem);
  const seen = [];
  try {
    await startLesson(t, seen, op);
    ok(seen.every((b) => !isMaster(b) &&
        !Object.keys(PIECES).some((slot) => isPiece(b, slot))),
      op + ': nothing of the song has sung before the first answer');
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const plan = t.w.PowerOfTen.plan(op, a, b);
    await tapWrongAnswer(t, seen, plan, op);
    await tapAnswer(t, seen, plan.distance,
      { slot: 'question1:' + op, reached: op + ': the first correct tap starts the first piece' });
    ok(true, op + ': question 1\'s tap sang ' +
      (op === 'addition' ? '"Make a ten, split the small one! Add the part, we made a ten!"'
        : '"Find a ten, split the small one! Take the part, we found a ten!"'));
    await settle(t, seen, () => choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    await tapAnswer(t, seen, plan.remainder,
      { slot: 'question2:' + op, reached: op + ': the second correct tap starts the second piece' });
    ok(true, op + ': question 2\'s tap sang ' +
      (op === 'addition' ? '"Add the rest, all done! We did it, hooray, a ten!"'
        : '"Take the rest, all done! We did it, hooray, a ten!"'));
    await speakAtCompletion(t, seen, op);
  } finally { t.close(); }
}

(async () => {
  wiring();
  await transportSlices();
  await transportCues();
  await transportPreempt();
  await transportLifecycle();
  await driveLesson('addition-quest.html', 'addition',
    { operation: 'addition', a: 9, b: 7 });
  await driveLesson('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 });
  console.log('power-song: ' + checks + ' checks passed — "Make a Ten" sung by the ' +
    'Power lesson\'s answered questions from the one recording through the shared ' +
    'transport (declared slices, cue mode, priority floor, preempting speak), ' +
    'driven end to end on both quests');
})().catch((e) => { console.error(e); process.exit(1); });
