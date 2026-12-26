'use strict';
/* Inverse stage cues — "Now We Go Up, Now We Go Down"
 * (Matt, 2026-12-26): wiring and shared-transport discipline.
 *
 * The inverse pair is the one exercise type with stage songs:
 * each stage is introduced by its label ("Addition goes up" /
 * "Subtraction goes down"), the stage's name-tag, sequenced
 * ahead of the opening song; and the stage's first counted
 * move is cued by its direction phrase ("Now we go up" / "Now
 * we go down") — the phrase sounds, its moment ends, and only
 * then does the move count, exactly as it always counts. The
 * cues are ordinary createJingle songs on the shared
 * transport: four entries in the quest-songs.js table, four
 * instances built from it, and ONE declared stage mapping
 * (INVERSE_CUE_KEYS in quest-audio.js) as the only
 * inverse-specific data.
 *
 * This suite pins the wiring (the table entries and assets,
 * the declared mapping — keyed by the journey's operation
 * vocabulary, where the subtraction stage's operation is
 * 'cancellation' — the generic cue surface, the cues' place
 * in the shared lifecycle surfaces, the trigger sites, and
 * the absence of cue wiring everywhere else) and the mocked-
 * transport discipline (once per exercise per cue under its
 * own claim, phrase/label independence, per-stage scoping,
 * unknown pairs no-op, warm claims nothing, the label's
 * untouched-restore reset, muted skip, and the shared
 * interruption discipline: stopSpeech/beginMove fade at the
 * move songs' 0.15s, interrupt cancels without claiming,
 * close claims). The full-page pair drives live in
 * inverse-cue-drives.test.cjs.
 * Mocked transport establishes control flow, not device
 * audio fidelity; how the cues sound on the iPad is a
 * device verdict. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const UP = 'audio/now-we-go-up.mp3';
const DOWN = 'audio/now-we-go-down.mp3';
const SUB_LABEL = 'audio/subtraction-goes-down.mp3';

/* ================= wiring (source) ================= */
function wiringSongs() {
  const songs = require('./quest-songs');
  for (const key of ['now-we-go-up', 'now-we-go-down',
                     'addition-goes-up', 'subtraction-goes-down']) {
    const entry = songs.find((s) => s.key === key);
    ok(!!entry, 'quest-songs: ' + key + ' is enumerated in the one table');
    ok(entry && entry.stem === key && entry.url === 'audio/' + key + '.mp3' &&
       entry.claim === 'mathachoo:' + key + '-played:',
      'quest-songs: ' + key + ' url and claim derive from its key');
    const asset = path.join(__dirname, 'audio', key + '.mp3');
    ok(fs.existsSync(asset) && fs.statSync(asset).size > 10000,
      'quest-songs: asset present at audio/' + key + '.mp3');
  }
}

function wiringTransportSurface() {
  const qa = read('quest-audio.js');
  ok(qa.includes("addition: { phrase: 'now-we-go-up', label: 'addition-goes-up' }"),
    'the declared stage mapping: addition stage -> up phrase + addition label');
  ok(qa.includes("cancellation: { phrase: 'now-we-go-down', label: 'subtraction-goes-down' }"),
    'the declared stage mapping: cancellation stage -> down phrase + subtraction label');
  ok(qa.includes('createJingle(entry.url, entry.claim, key)'),
    'the cue instances are ordinary createJingle songs built from the table — no second player');
  ok(qa.includes('playInverseCue:playInverseCue'), 'quest-audio exports playInverseCue');
  ok(qa.includes('warmInverseCue:warmInverseCue'), 'quest-audio exports warmInverseCue');
  ok(qa.includes('inverseCuePlayed:inverseCuePlayed'), 'quest-audio exports inverseCuePlayed');
  ok(qa.includes('inverseCuePlaying:inverseCuePlaying'), 'quest-audio exports inverseCuePlaying');
  ok(qa.includes('resetInverseCue:resetInverseCue'), 'quest-audio exports resetInverseCue');
  ok(qa.includes('eachInverseCue(function (jingle) { jingle.scopeExercise(id); })'),
    'setJingleExercise scopes the cues with the other eight songs');
  ok(qa.includes('closeInverseCues();'),
    'closeSongWindows closes the cue windows, like every song');
  ok(qa.includes('interruptInverseCues();'),
    'interruptSongWindows interrupts the cues, like every song');
}

function wiringStartTrigger() {
  const sd = read('quest-song-dance.js');
  ok(sd.includes('var stage = deps.inverseOperation ? deps.inverseOperation() : null;'),
    'the start trigger reads the stage from the hosting controller\'s inverseOperation dep');
  ok(sd.includes("questAudio.playInverseCue('label', stage)"),
    'the label is attempted through the generic cue surface');
  ok(sd.includes("questAudio.resetInverseCue('label', stage)"),
    'an untouched restore resets the label claim, the opening song\'s discipline');
  ok(sd.includes("questAudio.warmInverseCue('phrase', stage)"),
    'the phrase is warmed at the stage introduction through the shared warm surface');
  ok(sd.includes('function singFindOutWhy(untouchedRestore)'),
    'the opening song attempt is a named step of the introduction sequence');
  ok(sd.includes('var handle = questAudio.playFindOutWhy();'),
    'the opening song attempt itself is unchanged inside that step');
  ok(sd.includes('questAudio.state.speechToken !== tokenAtCall'),
    'the label -> opening-song chain is supersession-guarded by the speech token');
  ok(sd.includes('currentExerciseId() !== exerciseAtCall'),
    'the label -> opening-song chain is supersession-guarded by the exercise identity');
  ok(sd.includes('var CUE_MOMENT_BOUND_MS = 2500 + 2100 + 1000;'),
    'the cue moment bound is a fixed constant (deferral window + longest cue + grace)');
  ok(sd.includes("questAudio.playInverseCue('phrase', operation)"),
    'inversePhraseMoment attempts the phrase through the generic cue surface');
}

function controllerCueSites(f) {
  const src = read(f);
  ok(src.includes('inverseOperation: function () { return pair && exercise ? exercise.operation : null; },'),
    f + ': the song-dance dep reports the hosted pair stage\'s operation');
  ok(src.includes('var inversePhraseMoment = questSongDance.inversePhraseMoment;'),
    f + ': the shared inversePhraseMoment is bound to the same local name');
  ok(src.includes('if (stepIndex === 0) await inversePhraseMoment(exercise.operation);'),
    f + ': the pair branch cues the stage\'s first counted move, identically in both twins');
  ok(src.includes('var result = await pair.move(state, k,'),
    f + ': the pair move itself is called unmodified, after the cue');
}
function wiringControllerSites() {
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) controllerCueSites(f);
}

function wiringAbsence() {
  for (const f of ['inverse-quest.js', 'free-play-controller.js',
                   'quest-celebration.js', 'power-of-ten.js']) {
    const src = read(f);
    ok(!src.includes('InverseCue') && !src.includes('inversePhraseMoment') &&
       !src.includes('now-we-go') && !src.includes('addition-goes-up') &&
       !src.includes('subtraction-goes-down'),
      f + ' has no cue wiring (inverse board / Explore / celebration / Power module excluded)');
  }
}

/* ================= transport (mocked) =================
 * A mocked QuestAudio realm for the transport cases: fresh
 * in-memory session storage, a stub context whose sources
 * log their starts, stops and gain ramps, and a fetch stub
 * whose decodes report a fixed short duration. Written for
 * this suite's cue cases (the older song suites carry their
 * own baselined realms; the hygiene gate fails new copies,
 * so this one is deliberately its own shape). */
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
  function Ctx() {
    this.state = opts.ctxState || 'running';
    this.currentTime = 0;
    this.destination = {};
  }
  Ctx.prototype.resume = function () {
    this.state = 'running';
    return Promise.resolve();
  };
  Ctx.prototype.decodeAudioData = () => Promise.resolve(
    { duration: 3.25, sampleRate: 44100, length: 143325,
      numberOfChannels: 1, getChannelData: () => new Float32Array(4) });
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

/* Once per exercise per cue under its OWN claim; the other
 * stage and the label are untouched; the next exercise
 * starts unclaimed. */
async function transportClaims() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const h = w.audio.playInverseCue('phrase', 'addition');
  ok(h && await h.promise === true, 'phrase: the addition stage phrase starts');
  ok(w.log.fetches.filter((u) => u === UP).length === 1,
    'phrase: fetched the shared asset path for "Now we go up"');
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === true,
    'phrase: claimed at the start');
  ok([...storage.map.keys()].some((k) => k.includes('/test/') &&
      k.includes('now-we-go-up-played') && k.includes('ex1')),
    'phrase: claim stored, scoped to the serving directory and the exercise');
  ok(w.audio.inverseCuePlayed('phrase', 'cancellation') === false,
    'phrase: the other stage\'s phrase stays unclaimed');
  ok(w.audio.inverseCuePlayed('label', 'addition') === false,
    'phrase: this stage\'s label stays unclaimed');
  ok(w.audio.playInverseCue('phrase', 'addition') === null,
    'phrase: a second attempt in the same exercise is refused');
  w.log.starts[0].onended();
  w.audio.setJingleExercise('ex2');
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === false,
    'phrase: the next exercise starts unclaimed');
  const h2 = w.audio.playInverseCue('phrase', 'addition');
  ok(h2 && await h2.promise === true, 'phrase: the next exercise gets its cue');
}

/* The subtraction stage's phrase is the down clip, claimed
 * separately — the mapping is keyed by the journey's
 * operation name for the subtraction stage, 'cancellation'. */
async function transportDownStage() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  const h = w.audio.playInverseCue('phrase', 'cancellation');
  ok(h && await h.promise === true, 'down phrase: starts for the cancellation-operation stage');
  ok(w.log.fetches.filter((u) => u === DOWN).length === 1,
    'down phrase: fetched "Now we go down"');
  ok([...storage.map.keys()].some((k) => k.includes('now-we-go-down-played')),
    'down phrase: claimed under the down song\'s own key');
  w.log.starts[0].onended();
  const hl = w.audio.playInverseCue('label', 'cancellation');
  ok(hl && await hl.promise === true, 'down label: starts independently of the phrase');
  ok(w.log.fetches.filter((u) => u === SUB_LABEL).length === 1,
    'down label: fetched "Subtraction goes down"');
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
 * the play that follows reuses the warmed buffer. The
 * label's untouched-restore reset: claim clears, the label
 * can sing again; the phrase's claim is untouched. Muted:
 * silent skip, slot unclaimed; unmuting can still use it. */
async function transportWarmReset() {
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  w.audio.warmInverseCue('phrase', 'addition');
  w.audio.warmInverseCue('phrase', 'addition');
  await flush();
  ok(w.log.fetches.filter((u) => u === UP).length === 1,
    'warm: the cue load is kicked exactly once');
  ok(w.log.starts.length === 0, 'warm: nothing starts');
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === false,
    'warm: the exercise slot stays unclaimed');
  const h = w.audio.playInverseCue('phrase', 'addition');
  ok(h && await h.promise === true, 'warm: the cued play starts from the warmed buffer');
  ok(w.log.fetches.filter((u) => u === UP).length === 1,
    'warm: no second fetch at the start');

  const r = freshAudio();
  r.audio.setJingleExercise('ex1');
  const hl = r.audio.playInverseCue('label', 'addition');
  ok(hl && await hl.promise === true, 'reset: label plays');
  r.log.starts[0].onended();
  const hp = r.audio.playInverseCue('phrase', 'addition');
  ok(hp && await hp.promise === true, 'reset: phrase plays');
  r.log.starts[1].onended();
  r.audio.resetInverseCue('label', 'addition');
  ok(r.audio.inverseCuePlayed('label', 'addition') === false,
    'reset: the label claim clears');
  ok(r.audio.inverseCuePlayed('phrase', 'addition') === true,
    'reset: the phrase claim is untouched');
  const hl2 = r.audio.playInverseCue('label', 'addition');
  ok(hl2 && await hl2.promise === true, 'reset: the label sings again after the reset');

  const m = freshAudio({ soundOn: false });
  m.audio.setJingleExercise('ex1');
  ok(m.audio.playInverseCue('phrase', 'addition') === null, 'muted: no handle');
  ok(m.log.fetches.length === 0, 'muted: no fetch');
  ok(m.audio.inverseCuePlayed('phrase', 'addition') === false, 'muted: slot unclaimed');
  m.setSound(true);
  const hm = m.audio.playInverseCue('phrase', 'addition');
  ok(hm && await hm.promise === true, 'unmuted later attempt plays');
}

/* Interruption, unified with the other songs: stopSpeech
 * and beginMove fade a sounding cue at the move songs'
 * 0.15s fade (stop at 0.2 with the tail); a dialog visit
 * interrupts without claiming; a committed answer closes
 * every cue window. */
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
    ok(w.audio.inverseCuePlayed('phrase', 'addition') === true,
      interrupt + ': a faded cue never restarts for that exercise (slot claimed)');
  }
  const w = freshAudio();
  w.audio.setJingleExercise('ex1');
  w.audio.interruptSongWindows();
  ok(w.audio.inverseCuePlayed('phrase', 'addition') === false,
    'interrupt: an unplayed cue is not claimed by a dialog visit');
  const h = w.audio.playInverseCue('phrase', 'addition');
  ok(h && await h.promise === true, 'interrupt: the cue still plays after the visit');
  const src = w.log.starts[0];
  w.audio.interruptSongWindows();
  const stop = w.log.stops.find((s) => s.src === src);
  ok(!!stop, 'interrupt: a sounding cue is stopped by the visit');
  ok(w.audio.inverseCuePlaying('phrase', 'addition') === false,
    'interrupt: no longer playing');

  const c = freshAudio();
  c.audio.setJingleExercise('ex1');
  c.audio.closeSongWindows();
  for (const [kind, op] of [['phrase', 'addition'], ['label', 'addition'],
                            ['phrase', 'cancellation'], ['label', 'cancellation']]) {
    ok(c.audio.inverseCuePlayed(kind, op) === true,
      'close: ' + kind + '/' + op + ' window closed');
    ok(c.audio.playInverseCue(kind, op) === null,
      'close: ' + kind + '/' + op + ' cannot start after the close');
  }
}

(async () => {
  wiringSongs();
  wiringTransportSurface();
  wiringStartTrigger();
  wiringControllerSites();
  wiringAbsence();
  await transportClaims();
  await transportDownStage();
  await transportUnknown();
  await transportWarmReset();
  await transportInterruption();
  console.log('inverse-cues: ' + checks + ' checks passed — the inverse pair\'s stage cues ' +
    'wired through the one song table and the shared jingle transport (declared stage mapping, ' +
    'generic cue surface, per-exercise claims, unified interruption); full-page drives in ' +
    'inverse-cue-drives.test.cjs');
})().catch((err) => { console.error(err); process.exit(1); });
