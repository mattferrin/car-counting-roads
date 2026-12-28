'use strict';
/* Inverse song family — "Now We Go Up, Now We Go Down"
 * (Matt, 2026-12-26 redesign): one recording, declared
 * variants on the shared transport.
 *
 * The inverse pair is the one exercise type with stage songs,
 * and the redesign sings ALL of them from ONE file: the whole
 * recording (audio/now-we-go-up-down-single-d.mp3) is the only
 * inverse entry in the quest-songs.js table; the transport
 * decodes it once and derives every clip in memory — the
 * direction phrase that cues each counted beat ("Now we go
 * up" / "Now we go down"), the label that ends a stage
 * ("Addition goes up" / "Subtraction goes down"), the stage's
 * whole segment (label heard again as its last line), and the
 * full song in both orders (the recording itself, and the
 * reversed arrangement rendered from its intervals). The
 * instances are ordinary createJingle jingles carrying three
 * declared opts — a bufferLoader (derived buffer), a mode
 * (cue phrases and full songs replay; song labels/segments
 * claim once per exercise) and priority (the family holds the
 * shared song floor, so no other song starts over or between
 * an inverse sequence; other songs WAIT). The only
 * inverse-specific data is declared tables in quest-audio.js:
 * INVERSE_CUE_KEYS (stage -> clip names, keyed by the
 * journey's operation vocabulary, where the subtraction
 * stage's operation is 'cancellation'), INVERSE_SLICES (the
 * intervals) and the flipped playlist.
 *
 * This suite pins the wiring (the one table entry and asset, the four clip files gone, the declared
 * tables, the generic surfaces, the trigger sites in the shared song-dance factory and both
 * controllers, the speak button in the inverse board) and the mocked-transport discipline (the
 * master fetched/decoded once for the whole family, slice identity by sample offset, phrase replay
 * within an exercise, phrase close semantics, label/segment once-per-exercise claims, full-song
 * surfaces in both orders, priority deferral — a song attempted during a segment or a floor hold
 * waits and starts when the floor lifts; the speak tap instead preempts a sounding non-priority
 * song by fading it — unknown pairs no-op, warm claims nothing, muted skip, and the shared
 * interruption discipline). The full-page pair drives live in inverse-cue-drives.test.cjs. Mocked
 * transport establishes control flow, not device audio fidelity; how the songs sound on the iPad
 * is a device verdict. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const SINGLE = 'audio/now-we-go-up-down-single-d.mp3';
/* Slice identity in the mocked realm (sample rate 1000, so
 * one second is 1000 samples): [startSample, length]. */
const SLICES = {
  'phrase/addition': [2800, 1390],
  'label/addition': [6810, 1870],
  'segment/addition': [585, 8075],
  'phrase/cancellation': [11500, 2080],
  'label/cancellation': [15980, 2000],
  'segment/cancellation': [9375, 8595]
};
function sliceName(buffer) {
  if (!buffer) return 'none';
  if (buffer.length === 18770 && buffer._startSample === undefined) return 'master';
  for (const name of Object.keys(SLICES)) {
    const [start, length] = SLICES[name];
    if (buffer._startSample === start && buffer.length === length) return name;
  }
  if (buffer.duration > 19.5 && buffer.duration < 20) return 'flipped';
  return 'unknown(' + buffer._startSample + ',' + buffer.length + ')';
}

/* ================= wiring (source) ================= */
function wiringSongs() {
  const songs = require('./quest-songs');
  const entry = songs.find((s) => s.key === 'now-we-go-up-down');
  ok(!!entry, 'quest-songs: now-we-go-up-down is enumerated in the one table');
  ok(entry && entry.stem === 'now-we-go-up-down-single-d' &&
     entry.url === SINGLE && entry.claim === 'mathachoo:now-we-go-up-down-played:',
    'quest-songs: the one inverse entry is the whole recording');
  const asset = path.join(__dirname, SINGLE);
  ok(fs.existsSync(asset) && fs.statSync(asset).size > 100000,
    'quest-songs: the single recording is present at ' + SINGLE);
  for (const clip of ['now-we-go-up', 'now-we-go-down',
                      'addition-goes-up', 'subtraction-goes-down']) {
    ok(!songs.some((s) => s.key === clip),
      'quest-songs: no separate ' + clip + ' entry — it is a slice now');
    ok(!fs.existsSync(path.join(__dirname, 'audio', clip + '.mp3')),
      'audio: the separate clip file ' + clip + '.mp3 is gone');
  }
}

function wiringTransportSurface() {
  const qa = read('quest-audio.js');
  ok(qa.includes("addition: { phrase: 'now-we-go-up', label: 'addition-goes-up' }"),
    'the declared stage mapping: addition stage -> up phrase + addition label');
  ok(qa.includes("cancellation: { phrase: 'now-we-go-down', label: 'subtraction-goes-down' }"),
    'the declared stage mapping: cancellation stage -> down phrase + subtraction label');
  ok(qa.includes('addition: { phrase: [2.80, 4.19], label: [6.81, 8.68], segment: [0.585, 8.66] }'),
    'the declared slice table: addition intervals into the one recording');
  ok(qa.includes('cancellation: { phrase: [11.50, 13.58], label: [15.98, 17.98], segment: [9.375, 17.97] }'),
    'the declared slice table: cancellation intervals into the one recording');
  ok(qa.includes('bufferLoader: inverseSliceLoader(operation, kind)'),
    'the cue instances derive their buffers from the one recording — no second player');
  ok(qa.includes("mode: kind === 'phrase' ? 'cue' : 'song'"),
    'phrases are declared cues (replayable); labels and segments are declared songs (claimed)');
  ok(qa.includes('priority: true'),
    'the family is declared priority on the shared transport');
  ok(qa.includes('priority: true, preempt: true'),
    'the full songs alone are declared preempting — the speak tap fades a sounding song');
  ok(qa.includes('playInverseSong:playInverseSong'), 'quest-audio exports playInverseSong');
  ok(qa.includes('inverseSongPlaying:inverseSongPlaying'), 'quest-audio exports inverseSongPlaying');
  ok(qa.includes('fadeInverseSong:fadeInverseSong') && qa.includes('function fadeInverseSong(lead)'),
    'quest-audio exports fadeInverseSong — the restart fade, targeted at the one full song by lead');
  ok(!qa.includes('holdSongFloor'), 'no song-floor hold remains — its only sequence (the stage-end replay) is gone');
  ok(!qa.includes('resetInverseCue'),
    'no per-cue reset surface remains (the label no longer plays at introductions)');
  ok(qa.includes('eachInverseCue(function (jingle) { jingle.scopeExercise(id); })'),
    'setJingleExercise scopes the stage cues with the other songs');
  ok(qa.includes('eachInverseSong(function (jingle) { jingle.scopeExercise(id); })'),
    'setJingleExercise scopes the full songs too');
  ok(qa.includes('closeInverseCues();'),
    'closeSongWindows closes the cue windows, like every song');
  ok(qa.includes('interruptInverseCues();'),
    'interruptSongWindows interrupts the family, like every song');
}

function wiringSequencing() {
  const sd = read('quest-song-dance.js');
  ok(sd.includes("questAudio.warmInverseCue('phrase', stage)"),
    'the phrase is warmed at the stage introduction through the shared warm surface');
  const introBody = sd.slice(sd.indexOf('function startExerciseSong'),
    sd.indexOf('function singFindOutWhy'));
  ok(!introBody.includes('playInverseCue'),
    'no cue is attempted at a stage introduction — the phrase is only warmed there; the label belongs to the stage end');
  ok(sd.includes('function inversePhraseMoment(operation)'),
    'the shared factory owns the per-beat phrase moment');
  ok(sd.includes('function inverseStageEndMoment(operation)'),
    'the shared factory owns the stage-end moment');
  const endBody = sd.slice(sd.indexOf('function inverseStageEndMoment'),
    sd.indexOf('inverseStageEndMoment: inverseStageEndMoment'));
  ok(endBody.includes("playInverseCue('label', operation)"),
    'the stage end sings the label, once (Matt, 2026-12-27)');
  ok(!endBody.includes("'segment'") && !sd.includes("playInverseCue('segment'"),
    'no segment follows the label — the half-song replay stays removed');
  ok(!endBody.includes('holdSongFloor'),
    'the stage end holds no song floor across a single song — the label holds it itself while it sounds');
  ok(sd.includes('var INVERSE_LABEL_BOUND_MS = 2500 + 2100 + 1000;') &&
     !sd.includes('INVERSE_SEGMENT_BOUND_MS'),
    'the label keeps its own bound; the segment bound stays deleted with the replay');
  ok(sd.includes('var CUE_MOMENT_BOUND_MS = 2500 + 2100 + 1000;'),
    'the cue moment bound is a fixed constant (deferral window + longest cue + grace)');
  ok(sd.includes('inverseStageEndMoment: inverseStageEndMoment'),
    'the factory exports inverseStageEndMoment');
}

function controllerCueSites(f) {
  const src = read(f);
  ok(src.includes('inverseOperation: function () { return pair && exercise ? exercise.operation : null; },'),
    f + ': the song-dance dep reports the hosted pair stage\'s operation');
  ok(src.includes('var inversePhraseMoment = questSongDance.inversePhraseMoment;'),
    f + ': the shared inversePhraseMoment is bound to the same local name');
  ok(src.includes('var inverseStageEndMoment = questSongDance.inverseStageEndMoment;'),
    f + ': the shared inverseStageEndMoment is bound to the same local name');
  ok(src.includes('beforeBeat: function () { return inversePhraseMoment(exercise.operation); },'),
    f + ': every counted beat of a pair move is cued through the shared beforeBeat hook');
  ok(!src.includes('if (stepIndex === 0) await inversePhraseMoment'),
    f + ': the first-move-only cue is gone');
  ok(src.includes('await inverseStageEndMoment(exercise.operation);'),
    f + ': the stage end is awaited at the stage\'s last move, before the exercise completes');
  ok(src.includes('questAudio.playInverseSong ? questAudio.playInverseSong(lead) : null'),
    f + ': the pair mount receives the transport\'s full-song surfaces');
  ok(src.includes('questAudio.fadeInverseSong ? questAudio.fadeInverseSong(lead) : null'), f + ': the pair mount receives the restart fade surface too');
  ok(src.includes('var result = await pair.move(state, k,'),
    f + ': the pair move itself is called unmodified, hooks aside');
}
function wiringControllerSites() {
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) controllerCueSites(f);
}

function wiringSpeakButton() {
  const iq = read('inverse-quest.js');
  ok(iq.includes("LT.html('controls/speak', 'iv-replay-icon')"),
    'the replay button wears the speak-the-number icon (controls/speak)');
  ok(iq.includes("replay.setAttribute('aria-label', 'Play the inverse song')"),
    'the button is named for what it now does');
  ok(iq.includes('const INVERSE_SONG_LINES ='), 'the replay dance is timed by the inverse song\'s own line table (the arrow sequencer)');
  ok(iq.includes('const LOOK_AGAIN_DANCE_PERIOD_MS = 1170'), 'the Look Again dance period stays its measured two-beat grid (2 x 0.585s)');
  ok(iq.includes("board.style.setProperty('--iv-dance-period'"),
    'the celebration bob\'s beat is parameterized per song through the board variables');
  const beginSong = iq.slice(iq.indexOf('function beginSongDance'), iq.indexOf('function stopDance'));
  ok(!beginSong.includes("setProperty('--iv-dance-period'"), 'the replay dance takes no bob period: its arrows are drawn, not bobbed');
  const cp = read('counting-presentation.js');
  ok(cp.includes('options.onBeforeBeat'),
    'the shared counting flow carries the declared onBeforeBeat hook');
}

function wiringLaneDirection() {
  // Listing direction follows each lane's operation, never its
  // stage (Matt, 2026-12-27): every lane is stamped with the
  // operation it lists, and the sheet reverses only the
  // addition lane, so addition lists bottom-to-top with its up
  // song and subtraction top-to-bottom with its down song. The
  // behavioural pin (both pair orders, real pages) lives in
  // inverse-cue-drives.test.cjs's pair drives.
  const iq = read('inverse-quest.js');
  ok(iq.includes("lane.dataset.op = laneAdd ? 'addition' : 'cancellation'"),
    'each inverse lane is stamped with the operation it lists');
  const icss = read('inverse-quest.css');
  ok(icss.includes('.iv-lane[data-op="addition"] {flex-direction:column-reverse}'),
    'the addition lane lists bottom-to-top (up)');
  ok(!icss.includes('.iv-lane[data-stage'), 'no lane direction is keyed by stage');
}

function wiringAbsence() {
  for (const f of ['free-play-controller.js', 'quest-celebration.js', 'power-of-ten.js']) {
    const src = read(f);
    ok(!src.includes('InverseCue') && !src.includes('inversePhraseMoment') &&
       !src.includes('now-we-go') && !src.includes('addition-goes-up') &&
       !src.includes('subtraction-goes-down'),
      f + ' has no cue wiring (Explore / celebration / Power module excluded)');
  }
}

/* ================= transport (mocked) =================
 * A mocked QuestAudio realm: fresh in-memory session
 * storage, a stub context whose sources log their starts,
 * stops and gain ramps, and a fetch stub whose decode
 * reports the ONE recording's shape — 18.77s at a mocked
 * 1000Hz sample rate, its channel data the sample index
 * itself, so a slice cut from it identifies itself by its
 * first sample (see SLICES). createBuffer mirrors the
 * harness shape: copyToChannel records where the copied
 * samples began. */
let storage;
function freshAudio(opts) {
  opts = opts || {};
  const map = new Map();
  storage = { map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); } };
  global.sessionStorage = storage;
  global.location = { pathname: '/test/addition-quest.html' };
  global.document = { hidden: !!opts.hidden };
  global.CountingNumbers = require('./counting-numbers');
  global.QuestSongs = require('./quest-songs');
  const log = { starts: [], stops: [], ramps: [], fetches: [] };
  let fetchImpl = opts.fetch || ((url) => Promise.resolve(
    { ok: true, arrayBuffer: async () => ({ url }) }));
  global.fetch = (url, init) => { log.fetches.push(url); return fetchImpl(url, init); };
  const masterData = new Float32Array(18770);
  for (let i = 0; i < masterData.length; i++) masterData[i] = i;
  const master = { duration: 18.77, sampleRate: 1000, length: 18770,
    numberOfChannels: 1, getChannelData: () => masterData };
  function Ctx() {
    this.state = opts.ctxState || 'running';
    this.currentTime = 0;
    this.destination = {};
  }
  Ctx.prototype.resume = function () {
    this.state = 'running';
    return Promise.resolve();
  };
  Ctx.prototype.decodeAudioData = () => Promise.resolve(master);
  Ctx.prototype.createBuffer = (channels, length, rate) => {
    const data = [];
    for (let c = 0; c < channels; c++) data.push(new Float32Array(length));
    return { duration: length / rate, sampleRate: rate, length,
      numberOfChannels: channels, _startSample: undefined,
      copyToChannel(samples, ch) {
        this._startSample = Math.round(samples[0]);
        data[ch].set(samples);
      },
      getChannelData(ch) { return data[ch]; } };
  };
  Ctx.prototype.createBufferSource = () => {
    const src = { buffer: null, onended: null, connect() {}, disconnect() {} };
    src.start = () => { log.starts.push(src); };
    src.stop = (t) => { log.stops.push({ src, at: t }); };
    return src;
  };
  Ctx.prototype.createGain = () => ({ connect() {},
    gain: { value: 1, setValueAtTime() {}, cancelScheduledValues() {},
      exponentialRampToValueAtTime(v, t) { log.ramps.push({ v, t }); } } });
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  delete require.cache[require.resolve('./quest-audio')];
  const QuestAudio = require('./quest-audio');
  let soundOn = opts.soundOn !== false;
  let allowed = opts.allowed !== false;
  const audio = QuestAudio.create({
    isSoundOn: () => soundOn,
    isSoundAllowed: () => allowed
  });
  return { audio, log, QuestAudio,
    setFetch(fn) { fetchImpl = fn; },
    setSound(v) { soundOn = v; },
    setAllowed(v) { allowed = v; } };
}
function startedNames(w) {
  return w.log.starts.map((s) => sliceName(s.buffer));
}

/* The phrase is a cue: it sounds for EVERY counted beat of
 * the stage — twice in one exercise here — takes no claim,
 * and the whole family shares the one fetch/decode of the
 * recording. Closing its window (a commitment) is what
 * spends it. */
async function transportPhraseCue() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const h1 = w.audio.playInverseCue('phrase', 'addition');
  ok(h1 && await h1.promise === true, 'phrase: the addition stage phrase starts');
  ok(sliceName(w.log.starts[0].buffer) === 'phrase/addition',
    'phrase: the started buffer is the up-phrase slice of the one recording');
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === false,
    'phrase: sounding takes no claim — a cue is spent only by its window closing');
  w.log.starts[0].onended();
  const h2 = w.audio.playInverseCue('phrase', 'addition');
  ok(h2 && await h2.promise === true, 'phrase: the next counted beat cues again in the same exercise');
  w.log.starts[1].onended();
  ok(w.log.fetches.filter((u) => u === SINGLE).length === 1,
    'phrase: the whole family fetched the one recording exactly once');
  w.audio.closeSongWindows();
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === true,
    'phrase: a commitment closes its window');
  ok(w.audio.playInverseCue('phrase', 'addition') === null,
    'phrase: no cue after the close');
}

/* Labels and segments are songs: once per exercise under
 * their own claims, independent of each other and of the
 * phrase; the next exercise starts unclaimed. The segment
 * is ONE slice — the stage's whole half of the song. */
async function transportLabelSegmentClaims() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const hl = w.audio.playInverseCue('label', 'addition');
  ok(hl && await hl.promise === true, 'label: starts');
  ok(sliceName(w.log.starts[0].buffer) === 'label/addition',
    'label: the started buffer is the addition label slice');
  ok(w.audio.inverseCuePlayed('label', 'addition') === true,
    'label: claimed at the start, like every song');
  ok([...storage.map.keys()].some((k) => k.includes('/test/') &&
      k.includes('addition-goes-up-played') && k.includes('ex1')),
    'label: claim stored, scoped to the serving directory and the exercise');
  ok(w.audio.playInverseCue('label', 'addition') === null,
    'label: a second attempt in the same exercise is refused');
  w.log.starts[0].onended();
  const hs = w.audio.playInverseCue('segment', 'addition');
  ok(hs && await hs.promise === true, 'segment: starts independently of the label');
  ok(sliceName(w.log.starts[1].buffer) === 'segment/addition',
    'segment: ONE slice — the addition half of the song, label included at its end');
  ok([...storage.map.keys()].some((k) => k.includes('inverse-segment-addition-played')),
    'segment: claimed under its own key');
  ok(w.audio.playInverseCue('segment', 'addition') === null,
    'segment: once per exercise');
  w.log.starts[1].onended();
  w.audio.setJingleExercise('ex2');
  ok(w.audio.inverseCuePlayed('label', 'addition') === false &&
     w.audio.inverseCuePlayed('segment', 'addition') === false,
    'the next exercise starts unclaimed');
  const hl2 = w.audio.playInverseCue('label', 'cancellation');
  ok(hl2 && await hl2.promise === true, 'down label: starts for the cancellation stage');
  ok(sliceName(w.log.starts[2].buffer) === 'label/cancellation',
    'down label: the subtraction label slice');
  w.log.starts[2].onended();
  const hp = w.audio.playInverseCue('phrase', 'cancellation');
  ok(hp && await hp.promise === true, 'down phrase: starts for the cancellation stage');
  ok(sliceName(w.log.starts[3].buffer) === 'phrase/cancellation',
    'down phrase: the down-phrase slice');
  w.log.starts[3].onended();
  const hseg = w.audio.playInverseCue('segment', 'cancellation');
  ok(hseg && await hseg.promise === true, 'down segment: starts');
  ok(sliceName(w.log.starts[4].buffer) === 'segment/cancellation',
    'down segment: the subtraction half of the song as one slice');
  ok(w.log.fetches.filter((u) => u === SINGLE).length === 1,
    'the whole family still shares the one fetch of the recording');
}

/* The full songs: the addition-led song IS the recording; the
 * subtraction-led song is the reversed arrangement rendered
 * from it (~19.77s); both are cues — a press can sing again —
 * and neither is closed by a commitment (the button exists
 * only after it). The restart fade is exercised at the end. */
async function transportFullSongs() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const ha = w.audio.playInverseSong('addition');
  ok(ha && await ha.promise === true, 'full song: the addition-led song starts');
  ok(sliceName(w.log.starts[0].buffer) === 'master',
    'full song: the addition-led buffer is the recording itself');
  ok(Math.abs(ha.durationMs - 18770) < 1, 'full song: its duration is the recording\'s');
  w.log.starts[0].onended();
  const hc = w.audio.playInverseSong('cancellation');
  ok(hc && await hc.promise === true, 'full song: the subtraction-led song starts');
  ok(sliceName(w.log.starts[1].buffer) === 'flipped',
    'full song: the subtraction-led buffer is the rendered reversal');
  ok(Math.abs(hc.durationMs - 19765) < 1,
    'full song: the reversal renders at the approved arrangement\'s length (19.765s), saw ' + hc.durationMs);
  w.log.starts[1].onended();
  const ha2 = w.audio.playInverseSong('addition');
  ok(ha2 && await ha2.promise === true, 'full song: a second press sings again (cue, not claim)');
  w.log.starts[2].onended();
  w.audio.closeSongWindows();
  const ha3 = w.audio.playInverseSong('addition');
  ok(ha3 && await ha3.promise === true,
    'full song: a commitment does not close the replay (Look Again precedent)');
  w.log.starts[3].onended();
  ok(w.audio.playInverseSong('multiplication') === null,
    'full song: an unknown lead no-ops');
  ok(w.log.fetches.filter((u) => u === SINGLE).length === 1,
    'full songs: still the one fetch for the whole family');
  /* The graceful restart's transport half: a sounding song fades on its own fade and frees its slot at once, so the restart's fresh play() can start; the stage cues are never the fade's target. */
  const hr = w.audio.playInverseSong('addition');
  ok(hr && await hr.promise === true && w.audio.inverseSongPlaying('addition'), 'restart: the song sounds again, playing before the fade');
  w.audio.fadeInverseSong('addition');
  ok(!w.audio.inverseSongPlaying('addition'), 'restart: the fade frees the song slot at once (the tail lands on the jingle\'s own fade)');
  const hr2 = w.audio.playInverseSong('addition');
  ok(hr2 && await hr2.promise === true, 'restart: a fresh play starts after the fade');
  w.log.starts[w.log.starts.length - 1].onended();
  w.audio.fadeInverseSong('multiplication');
  ok(!w.audio.inverseSongPlaying('addition'), 'restart: an unknown lead fades nothing');
}

/* Priority: another song attempted while a priority segment
 * sounds — or while a sequence hold is up — WAITS, and
 * starts when the floor lifts; it is never queued past the
 * holder and never starts over it. */
async function transportPriority() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const hs = w.audio.playInverseCue('segment', 'addition');
  ok(hs && await hs.promise === true, 'priority: the segment sounds');
  let fowStarted = null;
  const hf = w.audio.playFindOutWhy();
  ok(!!hf, 'priority: the opening song attempt is taken, not refused');
  hf.promise.then((v) => { fowStarted = v; });
  await sleep(450);
  ok(fowStarted === null && !startedNames(w).includes('master') &&
     w.log.starts.length === 1,
    'priority: the opening song waits while the segment sounds');
  w.log.starts[0].onended();
  await sleep(400);
  ok(fowStarted === true, 'priority: the waiting song starts once the segment ends');
  w.log.starts.forEach((s) => { if (s.onended) s.onended(); });
}

/* The mirror direction (Matt, 2026-12-27): the speak
 * button's full song PREEMPTS a sounding non-priority
 * song — the closing song fades at the shared 0.15s fade
 * and the full song starts at once, never queued behind
 * it. An automatic priority cue does not preempt. */
async function transportPreempt() {
  const s = freshAudio();
  s.audio.setJingleExercise('ex1');
  const hla = s.audio.playLookAgain();
  ok(hla && await hla.promise === true, 'preempt: the closing song sounds');
  const closingSrc = s.log.starts[0];
  let songStarted = null;
  const hsg = s.audio.playInverseSong('addition');
  ok(!!hsg, 'preempt: the full-song attempt is taken while the closing song sounds');
  hsg.promise.then((v) => { songStarted = v; });
  await sleep(450);
  const fadeStop = s.log.stops.find((x) => x.src === closingSrc);
  ok(songStarted === true && s.log.starts.length === 2 && !!fadeStop &&
     Math.abs(fadeStop.at - 0.2) < 1e-9 && s.audio.lookAgainPlaying() === false,
    'preempt: the full song starts at once; the closing song fades (stop at 0.2)');
  s.log.starts.forEach((x) => { if (x.onended) x.onended(); });
  const q = freshAudio();
  q.audio.setJingleExercise('ex1');
  ok(await (q.audio.playLookAgain() || {}).promise === true,
    'preempt: the closing song sounds (cue case)');
  let cueStarted = null;
  const hc = q.audio.playInverseCue('phrase', 'addition');
  hc.promise.then((v) => { cueStarted = v; });
  await sleep(450);
  ok(cueStarted === null && q.log.starts.length === 1,
    'preempt: an automatic cue still waits for the closing song');
  q.log.starts[0].onended();
  await sleep(400);
  ok(cueStarted === true, 'preempt: the waiting cue starts when the closing song ends');
}

/* Unknown (kind, operation) pairs no-op: no fetch, no
 * claim, no handle — an ordinary exercise (or any caller
 * without a stage) can never cue by accident. */
async function transportUnknown() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  ok(w.audio.playInverseCue('phrase', 'multiplication') === null,
    'unknown operation: no handle');
  ok(w.audio.playInverseCue('chorus', 'addition') === null,
    'unknown kind: no handle');
  ok(w.audio.playInverseCue('phrase', null) === null,
    'no operation: no handle');
  ok(w.log.fetches.length === 0 && w.log.starts.length === 0,
    'unknown pairs: nothing fetched, nothing started');
  ok(w.audio.inverseCuePlayed('phrase', 'multiplication') === false,
    'unknown pairs: played() reads false');
}

/* Warm: one load kicked, nothing started, nothing claimed;
 * the play that follows reuses the warmed master. Muted:
 * silent skip, slot unclaimed; unmuting can still use it. */
async function transportWarmMuted() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  w.audio.warmInverseCue('phrase', 'addition');
  w.audio.warmInverseCue('phrase', 'addition');
  await flush();
  ok(w.log.fetches.filter((u) => u === SINGLE).length === 1,
    'warm: the one recording load is kicked exactly once');
  ok(w.log.starts.length === 0, 'warm: nothing starts');
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === false,
    'warm: no window is closed by warming');
  const h = w.audio.playInverseCue('phrase', 'addition');
  ok(h && await h.promise === true, 'warm: the cued play starts from the warmed master');
  ok(w.log.fetches.filter((u) => u === SINGLE).length === 1,
    'warm: no second fetch at the start');

  const m = freshAudio({ soundOn: false });
  m.audio.setJingleExercise('ex1');
  ok(m.audio.playInverseCue('phrase', 'addition') === null, 'muted: no handle');
  ok(m.log.fetches.length === 0, 'muted: no fetch');
  m.setSound(true);
  const hm = m.audio.playInverseCue('phrase', 'addition');
  ok(hm && await hm.promise === true, 'unmuted later attempt plays');
}

/* Interruption, unified with the other songs: stopSpeech
 * and beginMove fade a sounding cue at the move songs'
 * 0.15s fade (stop at 0.2 with the tail); a dialog visit
 * interrupts without claiming; a committed answer closes
 * every cue window (but not the full songs' replay). */
async function transportInterruption() {
  for (const interrupt of ['stopSpeech', 'beginMove']) {
    const w = freshAudio();
    w.audio.setJingleExercise('ex1');
    const h = w.audio.playInverseCue('phrase', 'addition');
    ok(h && await h.promise === true, interrupt + ': cue sounding');
    const src = w.log.starts[0];
    w.audio[interrupt]();
    const stop = w.log.stops.find((s) => s.src === src);
    ok(!!stop && Math.abs(stop.at - 0.2) < 1e-9,
      interrupt + ': the cue fades at the shared 0.15s fade (stop at 0.2), saw ' + (stop && stop.at));
    ok(w.audio.inverseCuePlaying('phrase', 'addition') === false,
      interrupt + ': no longer playing');
  }
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const h = w.audio.playInverseCue('phrase', 'addition');
  ok(h && await h.promise === true, 'interrupt: cue plays');
  const src = w.log.starts[0];
  w.audio.interruptSongWindows();
  const stop = w.log.stops.find((s) => s.src === src);
  ok(!!stop, 'interrupt: a sounding cue is stopped by the visit');
  ok(w.audio.inverseCuePlaying('phrase', 'addition') === false,
    'interrupt: no longer playing');
  src.onended();
  const h2 = w.audio.playInverseCue('phrase', 'addition');
  ok(h2 && await h2.promise === true,
    'interrupt: the cue sings again after the visit (it took no claim)');

  const c = freshAudio();
  c.audio.setJingleExercise('ex1');
  c.audio.closeSongWindows();
  for (const [kind, op] of [['phrase', 'addition'], ['label', 'addition'],
                            ['segment', 'addition'], ['phrase', 'cancellation'],
                            ['label', 'cancellation'], ['segment', 'cancellation']]) {
    ok(c.audio.inverseCuePlayed(kind, op) === true,
      'close: ' + kind + '/' + op + ' window closed');
    ok(c.audio.playInverseCue(kind, op) === null,
      'close: ' + kind + '/' + op + ' cannot start after the close');
  }
}

(async () => {
  wiringSongs();
  wiringTransportSurface();
  wiringSequencing();
  wiringControllerSites();
  wiringSpeakButton();
  wiringLaneDirection();
  wiringAbsence();
  await transportPhraseCue();
  await transportLabelSegmentClaims();
  await transportFullSongs();
  await transportPriority();
  await transportPreempt();
  await transportUnknown();
  await transportWarmMuted();
  await transportInterruption();
  console.log('inverse-cues: ' + checks + ' checks passed — the inverse pair\'s songs ' +
    'sung from the one recording through the shared jingle transport (declared slices, ' +
    'cue/song modes, priority floor), sequenced by the shared song-dance factory; ' +
    'full-page drives in inverse-cue-drives.test.cjs');
})().catch((err) => { console.error(err); process.exit(1); });
