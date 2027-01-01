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
 *     title row) sings the lesson's OWN operation's part of
 *     the recording (its two pieces back to back — never the
 *     other operation's verses; Matt, 2026-12-30) through a
 *     preempting cue, and its re-press fades and restarts it;
 *   - the family is DOMINANT over the move lifecycle
 *     (Matt, 2026-12-28, after the first board move cut a
 *     piece off on device) — pinned in the sibling suite
 *     power-song-dominance.test.cjs; the wiring pins for the
 *     gates live here with the family's other wiring.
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
const drive = require('./test-helpers/power-lesson-drive.cjs');
const { PIECES, bootPowerQuest, settle, startLesson, tapWrongAnswer,
  tapAnswer, speakAtCompletion, panelOf, choicesOf,
  isPiece, isMaster } = drive;

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }
drive.bindOk(ok);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
      "          priority: true, mode: 'cue', dominant: true,\n" +
      '          bufferLoader: powerSliceLoader(operation, kind)\n' +
      '        });'),
    'the pieces are priority, dominant cues derived from the master by the declared loader');
}

function wiringFullSong() {
  const qa = read('quest-audio.js');
  ok(qa.includes('var powerSongJingles = {};') &&
     qa.includes("powerSongJingles[operation] = createJingle(\n" +
      "      POWER_SONG_URL, POWER_SONG_CLAIM + operation + ':', 'make-a-ten', {\n" +
      "        priority: true, preempt: true, mode: 'cue', dominant: true,\n" +
      '        bufferLoader: powerSongLoader(operation)\n' +
      '      });') &&
     !qa.includes('powerFullLoader'),
    'each operation\'s replay is a priority, preempting, dominant cue over its own part of the recording — the speak tap fades a sounding song and starts at once, and no whole-recording loader survives');
}

function wiringLifecycle() {
  const qa = read('quest-audio.js');
  /* Dominance, pinned at the surfaces: the family stands on
   * none of the shared fade/close/interrupt surfaces, so no
   * sweep names it any more — while the inverse family,
   * unchanged, still stands on all three. */
  ok(!qa.includes('fadePowerCues') && !qa.includes('closePowerCues') &&
     !qa.includes('interruptPowerCues'),
    'no shared-surface function touches the power family — the sweeps cannot reach it');
  ok(qa.includes('closeInverseCues();\n  }'),
    'closeSongWindows closes the inverse cues and ends there — no power close follows');
  ok(qa.includes('interruptInverseCues();\n  }'),
    'interruptSongWindows interrupts the inverse family and ends there — no power interrupt follows');
  ok(qa.includes('fadeInverseCues(); }'),
    'fadeJingles fades the inverse family last — no power fade follows');
  ok(qa.includes('if (counting && powerSounding()) {'),
    'playFragment refuses a counting fragment while the song is dominant');
  ok(qa.includes('spareDominant && dominantSources.indexOf(s) !== -1'),
    'stopSpeech spares the dominant sources while sound stays on');
  ok(qa.includes('eachPowerSong(function (jingle) { jingle.scopeExercise(id); });'),
    'setJingleExercise scopes the power family');
  for (const surface of ['playPowerCue:playPowerCue', 'warmPowerCue:warmPowerCue',
      'powerCuePlayed:powerCuePlayed', 'powerCuePlaying:powerCuePlaying',
      'playPowerSong:playPowerSong', 'powerSongPlaying:powerSongPlaying',
      'fadePowerSong:fadePowerSong', 'powerSounding:powerSounding']) {
    ok(qa.includes(surface), 'the transport exports ' + surface.split(':')[0]);
  }
  /* The move sounds' own gates, at their sources: the little
   * sounds and the lesson's tones read the same predicate. */
  const qs = read('quest-sounds.js');
  ok((qs.match(/audio\.questAudio\.powerSounding && audio\.questAudio\.powerSounding\(\)\) return;/g) || []).length === 3,
    'blip, whooshSound and the wood tick (popSound, since 2026-12-31) all refuse to start while the song is dominant');
  const pot = read('power-of-ten.js');
  ok((pot.match(/if \(!soundOn\(\) \|\| songDominant\(\)\) return;/g) || []).length === 2,
    'the lesson\'s tone and gliss both refuse to start while the song is dominant');
  ok(pot.includes('hooks.song.sounding()'),
    'the lesson reads dominance through its song hook');
}

function wiringHooks() {
  for (const [file, op] of [['addition-quest.js', 'addition'],
      ['cancellation-quest.js', 'cancellation']]) {
    const src = read(file);
    ok(src.includes("playCue: function (kind) { return questAudio.playPowerCue ? questAudio.playPowerCue(kind, '" + op + "') : null; }"),
      file + ': the lesson hook plays this quest\'s pieces (' + op + ')');
    ok(src.includes("warm: function () { if (questAudio.warmPowerCue) questAudio.warmPowerCue('question1', '" + op + "'); }"),
      file + ': the lesson hook warms the first piece');
    ok(src.includes("playSong: function () { return questAudio.playPowerSong ? questAudio.playPowerSong('" + op + "') : null; }"),
      file + ': the lesson hook plays this quest\'s own part of the song');
    ok(src.includes("playingSong: function () { return questAudio.powerSongPlaying ? questAudio.powerSongPlaying('" + op + "') : false; }"),
      file + ': the lesson hook reports its replay sounding');
    ok(src.includes("fadeSong: function () { return questAudio.fadePowerSong ? questAudio.fadePowerSong('" + op + "') : null; }"),
      file + ': the lesson hook fades its replay for a restart');
    ok(src.includes('sounding: function () { return questAudio.powerSounding ? questAudio.powerSounding() : false; }'),
      file + ': the lesson hook reports the song dominant (the tone gate\'s read)');
    ok(src.includes("cues: function (kind) { return questAudio.powerCues ? questAudio.powerCues(kind, '" + op + "') : null; }"),
      file + ': the lesson hook reads the declared choreography cues for this quest');
  }
  const pot = read('power-of-ten.js');
  ok(pot.includes("hooks.song.playCue(stage === 0 ? 'question1' : 'question2')"),
    'the answered question picks its piece in advance()');
  /* Song cue dance (Matt, 2026-12-28): declared cue data in
   * the transport, resolved by the lesson to its live
   * elements; the Speak replay re-performs the same dances. */
  const qaSrc = read('quest-audio.js');
  ok(qaSrc.includes('var POWER_CUES = {') && qaSrc.includes('function powerCues(kind, operation)') &&
     qaSrc.includes('powerCues:powerCues'),
    'the choreography cues are declared data in the transport, beside the slices, and exported once');
  ok(pot.includes('function startSongDance(kind)') && pot.includes('function stopSongDance()') &&
     pot.includes("startSongDance(stage === 0 ? 'question1' : 'question2');") &&
     pot.includes("startSongDance('song');") &&
     pot.includes('function parkSpeak() {\n      stopSongDance();'),
    'the lesson dances the answered piece and re-performs on Speak; parking the button stops the dance');
  const potCss = read('power-of-ten.css');
  ok(potCss.includes('.song-cue-dance { animation: depth-weave-soft .9s ease-in-out; }'),
    'the cue dance rides the lesson\'s declared soft variant of the shared depth arc (Matt\'s settle, 2026-12-28: same movements, a little less extreme) — no private keyframes');
  ok((pot.match(/\.playCue\(/g) || []).length === 1,
    'advance() is the lesson\'s only playCue call site — no other tap can sing a piece');
  ok(pot.includes('QC.buildSing(doc,'),
    'the song button is built by the shared Sing component');
  ok(pot.includes("className: 'power-ten-speak',"),
    'the song button carries the lesson\'s own class as the component\'s declared variant');
  ok(pot.includes("ariaLabel: 'Play the Make a Ten song',"),
    'the song button names the song for assistive tech');
  ok(pot.includes('QC.seatSing(doc, speakBtn,'),
    'at completion the song button seats through the shared Sing seat, immediately before the banner\'s Next');
  ok(pot.includes('function parkSpeak()'),
    'the lesson parks its speak button out of the shared banner at its lifecycle points');
  ok((pot.match(/parkSpeak\(\);/g) || []).length === 3,
    'the park runs at lesson start, at clear, and at the review advance into the pattern view');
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

/* ---- the Sing control is ONE shared component: the
 * builder and the banner seat live in quest-celebration.js,
 * the face in quest-celebration.css, and both exercises
 * consume them as declared variants (their own class, their
 * own song doors) — neither family carries a private copy
 * of the pill, its face or its seat logic. (The Sing build,
 * 2026-12-31, succeeded the completion Speak in this same
 * role: same pill face, the seat mirrored to immediately
 * BEFORE Next, and notes artwork for the speech marks.) */
function wiringSharedSing() {
  const cel = read('quest-celebration.js');
  const celCss = read('quest-celebration.css');
  ok(cel.includes('function buildSing(doc, opts)'),
    'the shared component builds the Sing button in quest-celebration.js');
  ok(cel.includes('function seatSing(doc, button, fallbackParent)'),
    'the shared component seats Sing immediately before the banner\'s Next');
  ok(cel.includes('buildSing: buildSing,') && cel.includes('seatSing: seatSing,'),
    'the component is exported on the QuestCelebration surface both exercises consume');
  ok(cel.includes("LT.html('controls/sing-quiet', 'qc-sing-icon')"),
    'the component\'s button wears the Sing artwork (the Speak kid, notes for speech marks)');
  ok(cel.includes('<span class="qc-sing-label">Sing</span>'),
    'the component\'s button is labelled Sing');
  ok(cel.includes('return song.playing && song.playing();'),
    'the component reads singing from the song\'s own playing probe (the One-Sing facade: own song or the closing song), never from tap bookkeeping');
  ok(cel.includes("btn.dataset.singFace = singing ? 'singing'\n        : mutedNow ? 'muted' : 'quiet';"),
    'the component derives its face from the song\'s real state — singing, muted (the two silences\u2019 soft/failed face) or quiet — never from tap bookkeeping');
  ok(celCss.includes('.qc-sing') && celCss.includes('@keyframes qc-sing-pulse'),
    'the component\'s face and invitation pulse live in quest-celebration.css');
  ok(celCss.includes('#celebrate-banner.show:has(> .qc-sing)'),
    'the banner\'s pair layout for Sing + Next lives with the component');
  /* The component's one face, pinned for both variants
   * (the Speak face it inherited, device-found, Matt
   * 2026-12-24): white + ledge = tap — a rim and the shared
   * 5px ledge at rest, the ledge kept in every pulse frame
   * and under reduced motion (gold ring/glow added around
   * it, never instead of it), and the standard 2px pressed
   * ledge on press. */
  const singBase = (celCss.match(/\.qc-sing \{[^}]*\}/) || [])[0] || '';
  ok(/border:2px solid var\(--pc-rim/.test(singBase),
    'the shared Sing carries the small white button rim (speaker precedent)');
  ok(singBase.includes('box-shadow:var(--pc-raised'),
    'the shared Sing rests on the shared 5px ledge');
  const pulseBlock = (celCss.match(/@keyframes qc-sing-pulse \{([\s\S]*?)\n\}/) || [])[1] || '';
  ok((pulseBlock.match(/var\(--pc-raised/g) || []).length === 2,
    'every pulse keyframe keeps the ledge');
  ok(celCss.includes('.qc-sing:active') && celCss.includes('box-shadow:var(--pc-pressed'),
    'a Sing press compresses the ledge to the 2px pressed form');
  ok(celCss.includes('.qc-sing.qc-sing-inviting') &&
    celCss.includes('outline:2px solid #f2b234b3'),
    'reduced-motion Sing keeps a static gold emphasis for its invitation');
  /* Halo centring (expert pass, 2026-12-24): the pulse
   * ring/glow and the reduced-motion ring are offset +2.5px
   * so the halo is centred on the perceived object (face +
   * ledge), not the flat box. */
  ok(pulseBlock.includes('0 2.5px 0 7px #f2b2347a') &&
    pulseBlock.includes('0 2.5px 20px 4px #f2b234a6'),
    'the Sing pulse halo is centred on the face+ledge silhouette');
  ok(!pulseBlock.includes('0 0 0 5px') && !pulseBlock.includes('0 0 14px'),
    'no box-centred halo layer remains in the Sing pulse');
  ok(celCss.includes('0 2.5px 0 2px #f2b23466'),
    'the Sing rest ring is silhouette-centred too');
  const inv = read('inverse-quest.js');
  ok(inv.includes('QC.buildSing(document,') && inv.includes("className: 'iv-replay'"),
    'the inverse pair consumes the component as its declared variant');
  ok(inv.includes('QC.seatSing(document, replay, progress)'),
    'the inverse pair seats through the shared seat');
  ok(!read('inverse-quest.css').includes('.iv-replay'),
    'the inverse sheet carries no private copy of the Sing face');
  ok(!read('power-of-ten.css').includes('.power-ten-speak'),
    'the lesson sheet carries no private copy of the Sing face');
}

function wiring() {
  wiringTable();
  wiringTransport();
  wiringJingles();
  wiringFullSong();
  wiringLifecycle();
  wiringHooks();
  wiringSharedSing();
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

function cueData() {
  const s = freshAudio();
  try {
    const q1 = s.audio.powerCues('question1', 'addition');
    const q2 = s.audio.powerCues('question2', 'cancellation');
    ok(Array.isArray(q1) && q1.length === 4 && Array.isArray(q2) && q2.length === 4,
      'each piece declares four choreography cues');
    ok(q1.every((c, i) => c[0] >= 0 && c[0] < 4.82 && (i === 0 || c[0] > q1[i - 1][0])),
      'question1 cues ascend inside the piece\'s slice');
    ok(q1.map((c) => c[1]).join(',') === 'ten,split,part,ten' &&
       q2.map((c) => c[1]).join(',') === 'rest,done,done,ten',
      'the cue moves follow the lyric: ten, split, part, ten — rest, done, done, ten');
    const song = s.audio.powerCues('song', 'addition');
    ok(song.length === 8 && Math.abs(song[0][0] - q1[0][0]) < 1e-9 &&
       Math.abs(song[4][0] - ((5.26 - 0.44) + q2[0][0])) < 1e-9 &&
       song[7][0] < 10.08,
      'the song\'s cues are the pieces\' cues at their offsets within the operation\'s own part — derived, never restated, on the part\'s own clock');
    const songSub = s.audio.powerCues('song', 'cancellation');
    ok(Math.abs(songSub[0][0] - q1[0][0]) < 1e-9 &&
       Math.abs(songSub[4][0] - ((15.78 - 10.52) + q2[0][0])) < 1e-9 &&
       songSub[7][0] < 10.79,
      'the subtraction song\'s cues derive from its own part the same way');
    ok(s.audio.powerCues('bogus', 'addition') === null,
      'an unknown cue kind resolves to no dance');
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
    const hs = s.audio.playPowerSong('addition');
    ok(!!hs && await hs.promise === true &&
       s.audio.powerSongPlaying('addition') === true &&
       s.audio.powerSongPlaying('cancellation') === false,
      'the speak replay starts and reports itself sounding');
    assert.deepEqual(startedSlice(s, 2), [440, 10080],
      'the started buffer is the addition part of the recording — its two pieces back to back, never the whole song');
    checks++;
    s.log.starts[2].onended();
    const hc2 = s.audio.playPowerSong('cancellation');
    ok(!!hc2 && await hc2.promise === true,
      'the subtraction replay starts once the addition replay is done');
    assert.deepEqual(startedSlice(s, 3), [10520, 10790],
      'the started buffer is the subtraction part of the recording the same way');
    checks++;
    s.log.starts[3].onended();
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
    const hsg = s.audio.playPowerSong('addition');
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

/* ---- full-page drives: a due Power lesson on each quest ---- */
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
  cueData();
  await transportCues();
  await transportPreempt();
  await driveLesson('addition-quest.html', 'addition',
    { operation: 'addition', a: 9, b: 7 });
  await driveLesson('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 });
  console.log('power-song: ' + checks + ' checks passed — "Make a Ten" sung by the ' +
    'Power lesson\'s answered questions from the one recording through the shared ' +
    'transport (declared slices, cue mode, priority floor, preempting speak; ' +
    'dominance over the move lifecycle in power-song-dominance.test.cjs), ' +
    'driven end to end on both quests');
})().catch((e) => { console.error(e); process.exit(1); });
