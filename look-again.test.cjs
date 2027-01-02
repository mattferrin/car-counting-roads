'use strict';
/* Look Again — the celebration song (audio/look-again.mp3).
 * It plays exactly once per exercise at the FINAL celebration,
 * and it is that celebration's ONLY music: the presentation
 * the quests mark finalCelebration schedules no synthesized
 * victory motif and no seasonal-music slot — the song
 * replaces both, starting at the performance start, with the
 * dance, after the victory narration, over the finished board
 * and the celebration display, through the celebration
 * controller's single shared hook (playCelebrationSong).
 * While it sounds, the stage actor and prop sway together on
 * the song's beat (~585ms; one shared 1170ms cycle, a
 * direction switch on every beat). The pattern stage is no
 * exception: at a pattern FINAL celebration the song is the
 * pattern performance's only music too — no synthesized
 * motif, no seasonal slot — the attempt fires at the pattern
 * performance start, the pattern units and tokens dance on
 * the same beat cycle anchored to the song's actual start,
 * and done() holds until the song has ended as well as the
 * performance, so the stage never settles to Next-only
 * mid-song. The ordinary stage shares the same gate: its
 * done() holds for the song too, and on both stages a first
 * attempt that never starts is retried at the performance
 * end, before done() — never at it — so no song can start
 * over a presentation that has already settled (the
 * pattern-final retry hole, device report 2026-12-24
 * evening). Non-final presentations (replays, pattern
 * milestones and re-presentations) keep the motif + seasonal
 * sequencing untouched — the song is never attempted there.
 *
 * Coverage:
 *  - wiring: the shared transport surface in quest-audio.js
 *    (fourth createJingle instance, own claim key), the single
 *    shared trigger in quest-celebration.js (finalCelebration
 *    opt, seasonal-slot refusal, beat-dance class + CSS
 *    cycle), exactly one call site per Solve controller in
 *    the live-win path (showVictory, which also passes
 *    finalCelebration: true) — committed-win replays and
 *    pattern-milestone re-presentations never call it and
 *    never pass the opt — the celebrationSong hook both
 *    quests pass to createController, and no wiring at all
 *    in Explore;
 *  - playback (quest-audio.js, mocked transport): once per
 *    exercise under Look Again's OWN claim, independent of the
 *    three move songs' claims; a second exercise plays again;
 *    a restored presentation of the same exercise cannot
 *    replay; suitable-opportunity discipline (mute, parental
 *    allow, hidden page; a suspended context gets ONE bounded
 *    resume through the unlock machinery — resumable revives
 *    and plays, never-resuming aborts unclaimed — and the
 *    defer window opens at buffer-ready, so a cold load slower
 *    than the old deadline still starts), silent skip +
 *    unclaimed slot when the asset is unavailable, no overlap
 *    with a sounding move jingle (the final-move case: the
 *    celebration attempt defers, then starts after it), and
 *    fade on continuation / new narration;
 *  - the celebration hook (quest-celebration.js controller in
 *    jsdom): at a final celebration no motif notes and no
 *    seasonal notes are scheduled (a counting fake context
 *    stays empty), the song is attempted at the performance
 *    start — before done() — and the celebration is never
 *    delayed by it; a song that cannot start leaves a silent
 *    visual celebration (no motif fallback); sound-off is
 *    the same silent visual celebration; a seasonal accent
 *    still marks the stage visually (glow, no music); a
 *    pattern final celebration schedules no motif either:
 *    the song starts at the pattern performance start, the
 *    pattern dance is beat-anchored to it, and done() holds
 *    until the song ends; a non-final pattern presentation
 *    keeps its motif and never attempts the song at the
 *    performance start;
 *    one attempt per presentation plus ONE retry when the
 *    first attempt never started — at a final celebration
 *    the retry fires at the performance end under the one
 *    shared done() gate (finishFinalDone, both stages) and
 *    done() holds for the retried song too; the done()
 *    trigger remains for non-final presentations and the
 *    fallback beat (the claim is taken only on an actual
 *    start, so a retry can never double-play), the beat
 *    dance starts at
 *    playback start with the shared 1170ms cycle on actor and
 *    prop and is removed when playback stops, reduced motion
 *    never beat-dances, and a controller built without the
 *    song hook is untouched. A presentation WITHOUT the final
 *    opt keeps the original sequencing (motif, then seasonal
 *    slot, then a done()-gated attempt);
 *  - full-page drives: an ordinary addition win whose final
 *    move also sings Ten in One (move song at the move, then
 *    narration, then Look Again at the celebration, each
 *    exactly once, claimed under the exercise identity, beat
 *    dance on the real stage while it sounds), an ordinary
 *    subtraction win, and a Power follow-up (transfer) round.
 *    A second exercise in one visit is pinned at the transport
 *    and controller levels (a fresh presentation re-attempts
 *    under a fresh exercise identity); the Next/review flow
 *    itself is covered by quest-review.test.cjs.
 * Mocked transport / jsdom establish control flow and timing
 * structure, not device audio fidelity or on-beat feel. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime, installCanonicalAudio, sessionKey } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PatternVictories = require('./pattern-victories.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

/* ================= wiring (source) ================= */
function wiring() {
  const qa = read('quest-audio.js');
  ok(qa.includes("LOOK_AGAIN_URL = songEntry('look-again').url") &&
     require('./quest-songs').find((s) => s.key === 'look-again').url === 'audio/look-again.mp3',
    'shared asset path derives from the quest-songs table');
  ok(qa.includes("LOOK_AGAIN_SESSION_KEY = songEntry('look-again').claim") &&
     require('./quest-songs').find((s) => s.key === 'look-again').claim === 'mathachoo:look-again-played:',
    'Look Again has its own session key, from the quest-songs table');
  ok(qa.includes("TEN_IN_ONE_SESSION_KEY = songEntry('ten-in-one').claim") &&
     qa.includes("STILL_TEN_SESSION_KEY = songEntry('still-ten').claim") &&
     qa.includes("HERE_TO_STAY_SESSION_KEY = songEntry('here-to-stay').claim"),
    'the three move-song session keys are unchanged, from the quest-songs table');
  ok(qa.includes("createJingle(LOOK_AGAIN_URL, LOOK_AGAIN_SESSION_KEY, 'look-again')"),
    'Look Again rides the shared createJingle transport');
  ok(qa.includes('lookAgainJingle.scopeExercise(id)'),
    'setJingleExercise scopes Look Again alongside the other jingles');
  ok(qa.includes('playLookAgain:playLookAgain') && qa.includes('warmLookAgain:warmLookAgain') &&
     qa.includes('fadeLookAgain:fadeLookAgain') && qa.includes('lookAgainPlayed:lookAgainPlayed') &&
     qa.includes('lookAgainPlaying:lookAgainPlaying') && qa.includes('LOOK_AGAIN_URL:LOOK_AGAIN_URL'),
    'quest-audio exports the full Look Again surface');
  ok(qa.includes('function fadeJingles() { fadeTenInOne(); fadeStillTen(); fadeHereToStay(); fadeLookAgain(); fadeFindOutWhy(); fadeInverseCues(); }'),
    'fadeJingles fades all five songs and the inverse sliced family — the Power family is dominant and stands on no shared sweep (continuation / narration / mute interrupt Look Again)');
  const asset = path.join(__dirname, 'audio', 'look-again.mp3');
  ok(fs.existsSync(asset) && fs.statSync(asset).size > 100000,
    'asset present at audio/look-again.mp3');
  const head = Buffer.alloc(3);
  const fd = fs.openSync(asset, 'r'); fs.readSync(fd, head, 0, 3, 0); fs.closeSync(fd);
  ok(head.toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0),
    'asset is an MP3 (ID3 tag or MPEG frame sync)');

  const qc = read('quest-celebration.js');
  ok(qc.includes('function playCelebrationSong()'), 'the shared celebration-song hook exists');
  ok(qc.includes('hooks.celebrationSong.play()'), 'the hook plays through the wired transport');
  ok(qc.includes('hooks.celebrationSong.isPlaying()'), 'the beat dance polls the wired transport');
  ok(qc.includes('finalCelebration = !!opts.finalCelebration'),
    'the controller reads the final-celebration opt from present()');
  ok(qc.includes('if (finalCelebration) return false;'),
    'the seasonal-music slot refuses a final celebration');
  ok(qc.includes('songLiveSeq = presentSeq;') &&
     qc.includes('fireSongAttempt(presentSeq);'),
    'a final celebration fires the song attempt at the performance start');
  ok(qc.includes('donePromise.then(function () {') &&
     qc.includes('fireSongAttempt(seq);') && qc.includes('songStarted'),
    'the done() trigger remains as the retry trigger, the fallback beat trigger and the non-final trigger, and re-anchors the dance after a re-stage');
  ok(qc.includes('finishFinalDone(gen, comp.durationMs);') &&
     qc.includes('finishFinalDone(gen, composition.durationMs);'),
    'every final celebration — pattern stage and ordinary stage alike — gates done() on the song ending through the one shared gate, not on a motif');
  ok(qc.includes('songAttempted = true;') && qc.includes('songAttempted = false;'),
    'one attempt per presentation, reset by the next presentation');
  ok(qc.includes('LOOK_AGAIN_BEAT_MS = 585') && qc.includes('LOOK_AGAIN_CYCLE_MS = 1170'),
    'beat constants: 585ms beat, 1170ms shared cycle');
  ok(qc.includes("classList.add('qc-look-again')") && qc.includes("delete stage.dataset.lookAgainBeat"),
    'beat dance class applied and cleaned up by the controller');
  ok(qc.includes('playCelebrationSong: playCelebrationSong'),
    'controller exposes playCelebrationSong');

  const css = read('quest-celebration.css');
  const beatRule = css.match(/\.qc-stage\.qc-look-again \.qc-actor-inner,\s*\.qc-stage\.qc-look-again \.qc-prop-inner\s*\{\s*animation: qc-beat-sway 1170ms ease-in-out infinite;/);
  ok(!!beatRule, 'one CSS rule gives actor and prop the same 1170ms beat cycle, no delay — unison flips');
  ok(!css.includes('qc-beat-sway-actor'),
    'no amplified actor variant of the sway: one beat for everyone — the song-phase depth comes from composing the weave under it, not from a second sway');
  ok(css.includes('.qc-stage.qc-look-again { perspective: 520px; }') &&
     css.includes('.qc-stage.qc-look-again .qc-actor,') &&
     css.includes('animation: depth-weave-song 2340ms ease-in-out infinite;'),
    'the song phase composes the shared depth arc under the beat (Matt, 2026-12-29): wrappers ride depth-weave at one cycle per two beats for the length of the song, under the stage perspective — the two-motion composition that reads as depth after the song, now inside it');
  ok(css.includes('@keyframes qc-beat-sway'), 'beat sway keyframes exist');
  const sway = css.slice(css.indexOf('@keyframes qc-beat-sway {'), css.indexOf('@keyframes qc-beat-sway {') + 560);
  ok(sway.includes('50%'), 'the sway reverses at the cycle midpoint — a direction switch every 585ms beat');
  ok(sway.includes('25%') && sway.includes('75%') &&
     sway.includes('translate(-1px, -7px)') && sway.includes('translate(1px, 5px)'),
    'full depth on the same beat (Matt, 2026-12-29): each travel arcs — rising and coming forward on the way out, dipping back on the way home — while the beat extremes stay the approved ones');
  ok(sway.includes('perspective(') && sway.includes('rotateY('),
    'the beat sway is a 3D move, not a flat slide: perspective + angled turn on every beat');
  const swayFull = css.slice(css.indexOf('@keyframes qc-beat-sway'),
    css.indexOf('/* The pattern stage rides the same beat'));
  ok(swayFull.includes('scale(.93)') && swayFull.includes('scale(1.09)'),
    'the beat sway moves in and out: farther/smaller at one extreme, nearer/larger at the other');
  const tokenPulse = css.slice(css.indexOf('@keyframes qc-pattern-beat-pulse'),
    css.indexOf('@keyframes qc-pattern-beat-pulse') + 220);
  ok(tokenPulse.includes('rotateY(') && tokenPulse.includes('perspective('),
    'the pattern token beat pulse turns in depth on the same cycle, not a flat scale');
  const fall = css.slice(css.indexOf('@keyframes qc-accent-fall'),
    css.indexOf('@keyframes qc-accent-fall') + 700);
  ok(fall.includes('rotateY(') && fall.includes('perspective(') && fall.includes('scale(1.14)'),
    'the holiday accent icons tumble in depth as they fall (angled turn + in/out scale), not a flat drop');
  ok(css.includes('.qc-stage.qc-look-again .qc-accent-flake') &&
     css.includes('animation-name: qc-accent-fall, qc-accent-beat;') &&
     css.includes('@keyframes qc-accent-beat'),
    'while the song sounds, the fallen holiday icons join the beat as a chorus line (second animation on the independent translate/scale properties)');
  const accentBeat = css.slice(css.indexOf('@keyframes qc-accent-beat'),
    css.indexOf('@keyframes qc-accent-beat') + 160);
  ok(accentBeat.includes('scale: .94') && accentBeat.includes('scale: 1.1'),
    'the chorus bob moves in and out (smaller/farther to larger/nearer) on the beat');
  /* App-wide depth (Matt, 2026-12-28): ONE shared depth
   * mechanism, defined once in depth.css, tuned in exactly
   * one place; every surface references it and keeps its own
   * choreography, timing and unison rules. */
  const depth = read('depth.css');
  ok(depth.includes('@keyframes depth-weave') && depth.includes('@keyframes depth-sway-loop'),
    'depth.css defines the one shared depth arc and its ambient loop');
  const weave = depth.slice(depth.indexOf('@keyframes depth-weave'),
    depth.indexOf('@keyframes depth-weave') + 560);
  ok(weave.includes('scale: .86') && weave.includes('rotate: 0 1 0.45 -26deg') &&
     weave.includes('scale: 1.14') && weave.includes('rotate: 0 1 0.45 22deg') &&
     weave.includes('scale: .92') && weave.includes('scale: 1.08') &&
     weave.includes('translate: 0 0 -22px') && weave.includes('translate: 0 0 18px'),
    'the shared arc dances: a decaying sway in and out — pushed back/smaller/turned away, nearer/larger/angled toward the viewer, back and forth smaller each swing, settling true; the rotation is about a tilted axis (mostly Y, part Z) so flat artwork visibly tilts as it turns instead of only foreshortening');
  ok(!css.includes('@keyframes qc-depth-weave') && !css.includes('qc-depth-weave'),
    'the celebration sheet defines no depth keyframes of its own — depth.css is the single source');
  ok(depth.includes('@keyframes depth-weave-song') &&
     depth.includes('translate: 0 0 -30px') && depth.includes('scale: 1.20') &&
     depth.includes('rotate: 0 1 0.45 -35deg'),
    'the song phase rides depth.css declared song variant — the shared arc at roughly 40% more depth amplitude (Matt, 2026-12-29: a little less subtle), the shared weave itself untouched for every other surface');
  ok(css.includes('.qc-stage.qc-playing:not(.qc-look-again) .qc-actor,') &&
     css.includes('animation: depth-weave var(--qc-dur, 1600ms) ease-in-out 1 both;'),
    'every one-shot celebration dance rides the shared depth arc on its wrapper for the performance duration');
  ok(css.includes('.qc-stage.qc-playing:not(.qc-look-again) { perspective: 520px; }'),
    'the stage lends its perspective during the dance phase — and during the song phase too, where it serves only the wrappers weave; the beat sway keeps its own perspective() exactly as approved');
  ok(css.includes('qc-pattern-unit-dance 1.35s ease-in-out 2,\n      depth-weave 2.7s ease-in-out 1 both;') &&
     css.includes('qc-pattern-token-pulse 1.35s ease-in-out 2,\n      depth-weave 2.7s ease-in-out 1 both;'),
    'the pattern motif dances ride the same arc across their two pulses, timings unchanged');
  ok(css.includes('qc-achievement-bob var(--qc-dur, 2600ms) ease-in-out,\n    depth-sway-loop var(--qc-dur, 2600ms) ease-in-out;'),
    'the earned-stamp medallion bobs in depth too — it is what stays on screen after the dance');
  for (const page of ['addition-quest.html', 'cancellation-quest.html', 'free-play.html',
                      'index.html', 'install.html', 'quest-celebration-preview.html']) {
    ok(read(page).includes('href="depth.css"'), page + ' links the shared depth sheet');
  }
  ok(read('word-quest.html').includes('href="depth.css"'),
    'the Word Solve page links the shared depth sheet (its celebrations are the shared stage)');
  const base = read('counting-base.css');
  ok(!base.includes('rotateY(-15deg)') && !base.includes('rotateY(13deg)') &&
     !base.includes('eq-dancing'),
    'the equation song dance is retired (Arrival Phases, 2026-12-31): its depth-angled featured treatment left counting-base.css with the dance');
  const iqCss = read('inverse-quest.css');
  ok(iqCss.includes('scale:.95; rotate:y -10deg') && iqCss.includes('scale:1.08; rotate:y 10deg'),
    'the inverse completion dance bobs in and out in depth on its own beat period, magnitudes aligned with the shared arc, board itself unmoved');
  const power = read('power-of-ten.css');
  ok(!power.includes('rotateY'),
    'Power of Ten bakes no depth of its own — its dances reference the shared arc');
  ok(power.includes('power-ten-dip .46s ease-in-out, depth-weave-soft .46s ease-in-out') &&
     power.includes('power-ten-rise .46s ease-in-out, depth-weave-soft .46s ease-in-out') &&
     power.includes('power-ten-result-bounce .8s cubic-bezier(.3,.7,.3,1), depth-weave-soft .8s ease-in-out') &&
     power.includes('animation-name: power-ten-dip-in-card, depth-weave-soft;') &&
     power.includes('animation-name: power-ten-rise-in-card, depth-weave-soft;') &&
     power.includes('animation-name: power-ten-result-bounce-strong-in-card, depth-weave-soft;'),
    'the Power dip/rise pair and result bounces ride the lesson\'s soft variant of the shared arc in every context (Matt\'s settle trim, 2026-12-28), in-card name overrides carrying both names');
  const patternBeatRule = css.match(/\.qc-stage\.qc-pattern-stage\.qc-look-again \.qc-pattern-unit\s*\{\s*animation: qc-beat-sway 1170ms ease-in-out infinite,\s*depth-weave-song 2340ms ease-in-out infinite;\s*animation-delay: 0s !important;/);
  ok(!!patternBeatRule,
    'one CSS rule gives the pattern units the same 1170ms beat cycle with the weave composed under it and the stagger delays overridden — unison flips on the beat');
  const patternTokenRule = css.match(/\.qc-stage\.qc-pattern-stage\.qc-look-again \.qc-pattern-token:not\(\.qc-pattern-rosette\)\s*\{\s*animation: qc-pattern-beat-pulse 1170ms ease-in-out infinite,\s*depth-weave-song 2340ms ease-in-out infinite;\s*animation-delay: 0s !important;/);
  ok(!!patternTokenRule,
    'the pattern tokens pulse on the same 1170ms beat cycle with the weave composed under it, no delay (the rosette keeps its own pop)');
  ok(css.includes('@keyframes qc-pattern-beat-pulse'),
    'pattern beat pulse keyframes exist');
  const rmBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  ok(rmBlock.includes('.qc-stage.qc-look-again .qc-actor-inner'),
    'reduced-motion media query disables the beat dance');
  ok(rmBlock.includes('.qc-stage.qc-look-again .qc-pattern-unit'),
    'reduced-motion media query disables the pattern beat dance too');

  const winSeqSrc = read('win-sequence.js');
  for (const game of ['addition', 'cancellation']) {
    const js = read(game + '-quest.js');
    ok(js.includes('celebrationSong: {'), game + ': createController receives the celebrationSong hook');
    ok(js.includes("window.QuestSongs.frameFor(powerChallenge ? 'power' : 'standard')") &&
       js.includes("closingKey === 'look-again' ? questAudio.playLookAgain() : null"),
      game + ': hook play is the Look Again transport, read through the frame table (quest-songs.js FRAME, 2026-12-31 — every kind names look-again today)');
    ok(js.includes('isPlaying: function () { return questAudio.lookAgainPlaying(); }'),
      game + ': hook isPlaying is the Look Again transport');
    ok(js.split('celebration.playCelebrationSong()').length - 1 === 1,
      game + ': exactly one playCelebrationSong call — the live-win path in showVictory');
    ok(js.split('playCelebrationSong').length - 1 === 3,
      game + ': no other playCelebrationSong references (replays / pattern re-presentations never trigger it)');
    ok(js.split('finalCelebration: true').length - 1 === 1,
      game + ': exactly one finalCelebration opt — the live-win presentation in showVictory');
    const finalAt = js.indexOf('finalCelebration: true');
    ok(finalAt > js.indexOf('async function showVictory') &&
       finalAt < js.indexOf('celebration.playCelebrationSong()'),
      game + ': the final opt is on the showVictory presentation, before the song trigger');
    ok(winSeqSrc.includes('if (deps.questAudio().warmLookAgain) deps.questAudio().warmLookAgain();') &&
       js.includes('var celebrate = winSeq.celebrate;'),
      game + ': the win sequence warms the song (warming never claims)');
    ok((js.split('questAudio.warmLookAgain()').length - 1) +
       (winSeqSrc.split('deps.questAudio().warmLookAgain()').length - 1) >= 3,
      game + ': the song also warms at the exercise start (newProblem) and at the first move (onChoice), not only at celebrate() — a first exercise no longer races a cold fetch/decode at its own celebration');
    const victoryAt = js.indexOf('celebration.playCelebrationSong()');
    const narrateAt = js.indexOf('await narrateVictory(answer);');
    ok(narrateAt !== -1 && victoryAt > narrateAt,
      game + ': the trigger sits after the victory narration in showVictory');
  }
  for (const f of ['free-play-controller.js', 'free-play-board.js', 'free-play-state.js']) {
    const src = read(f);
    ok(!src.includes('lookAgain') && !src.includes('playCelebrationSong') && !src.includes('look-again'),
      f + ' has no Look Again wiring (Explore has no exercise end)');
  }
  // Inverse pairs: the pair layer owns a board and a progression
  // hook only — it never presents a celebration of its own, so a
  // pair exercise's finish (the mirror's compare display included)
  // reaches the song solely through the controllers' showVictory.
  // Its one reach into the celebration module is the shared
  // Sing COMPONENT (a button builder and its seat),
  // which presents nothing.
  const iq = read('inverse-quest.js');
  ok(!/presentRequired|createController/.test(iq),
    'the inverse pair layer presents no celebration of its own');
  ok([...iq.matchAll(/QC\.(\w+)/g)].every((m) => m[1] === 'buildSing' || m[1] === 'seatSing'),
    'the pair layer reaches QuestCelebration only for the shared Sing component');
}

/* ================= playback (mocked transport) ================= */
function makeStorage() {
  const map = new Map();
  return { map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k) };
}
let storage;
function freshAudio(opts) {
  opts = opts || {};
  storage = makeStorage();
  global.sessionStorage = storage;
  global.location = { pathname: '/test/addition-quest.html' };
  global.document = { hidden: !!opts.hidden };
  global.CountingNumbers = require('./counting-numbers');
  global.QuestSongs = require('./quest-songs');
  const log = { starts: [], stops: [], ramps: [], fetches: [] };
  class Ctx {
    constructor() {
      this.state = opts.ctxState || 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() { if (!opts.ctxNeverResume) this.state = 'running'; return Promise.resolve(); }
    decodeAudioData() {
      return Promise.resolve({ duration: 7.55, sampleRate: 48000,
        length: 362400, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
    }
    createBufferSource() {
      const src = { buffer: null, onended: null,
        connect() {}, disconnect() {},
        start() { log.starts.push(src); },
        stop(t) { log.stops.push({ src, at: t }); } };
      return src;
    }
    createGain() {
      const g = { gain: { value: 1,
          setValueAtTime() {},
          cancelScheduledValues() {},
          exponentialRampToValueAtTime(v, t) { log.ramps.push({ v, t }); } },
        connect() {} };
      return g;
    }
  }
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  let fetchImpl = opts.fetch || ((url) => Promise.resolve(
    { ok: true, arrayBuffer: async () => ({ url }) }));
  global.fetch = (url, init) => { log.fetches.push(url); return fetchImpl(url, init); };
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

async function playback() {
  // Once per exercise under its OWN claim key.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playLookAgain();
    ok(h, 'suitable opportunity returns a handle');
    ok(await h.promise === true, 'song starts');
    ok(h.started && h.durationMs === 7550, 'duration reported from the decoded asset (7.55s)');
    ok(w.log.starts.length === 1, 'exactly one source started');
    ok(w.log.fetches.filter((u) => u === 'audio/look-again.mp3').length === 1,
      'fetched the shared asset path');
    ok(w.audio.lookAgainPlayed() === true, 'exercise slot claimed at start');
    ok([...storage.map.keys()].some((k) => k.includes('/test/') && k.includes('look-again') && k.includes('journey:1')),
      'claim stored, scoped to the serving directory and the exercise');
    ok(w.audio.playLookAgain() === null, 'second attempt in the same exercise refused');
    const restored = w.QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
    restored.setJingleExercise('journey:1');
    ok(restored.lookAgainPlayed() === true, 'restored instance reads the same exercise claim');
    ok(restored.playLookAgain() === null, 'restored presentation of the same exercise cannot replay it');
    restored.setJingleExercise('journey:2');
    ok(restored.lookAgainPlayed() === false, 'next exercise in the session starts unclaimed');
    const h2 = restored.playLookAgain();
    ok(h2 && await h2.promise === true, 'second exercise in the session gets the song');
    ok(restored.playLookAgain() === null, 'second exercise: second attempt refused');
    ok(w.log.starts.length === 2, 'exactly one start per exercise across the session');
  }
  // Independence from the three move songs' claims.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'ten in one plays first');
    ok(w.audio.lookAgainPlayed() === false, 'look again slot untouched by a move song');
    w.log.starts[0].onended();
    const hl = w.audio.playLookAgain();
    ok(hl && await hl.promise === true, 'look again plays after the move song in the same exercise');
    ok(w.audio.tenInOnePlayed() === true && w.audio.lookAgainPlayed() === true,
      'move-song and celebration claims made, independently');
    ok([...storage.map.keys()].filter((k) => k.includes('played')).length === 2,
      'two distinct claim keys stored');
    w.log.starts[1].onended();
    w.audio.setJingleExercise('journey:2');
    ok(w.audio.lookAgainPlayed() === false && w.audio.tenInOnePlayed() === false,
      'next exercise: both slots unclaimed');
  }
  // The final-move sequence at transport level: a celebration
  // attempt made while the final move's song is still sounding
  // defers inside the bounded window and starts when it ends —
  // never overlapping, never dropped.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'final move song sounding');
    const hl = w.audio.playLookAgain();
    ok(hl, 'celebration attempt while a move song sounds returns a deferred handle');
    ok(w.log.starts.length === 1, 'no overlap: celebration song has not started');
    w.log.starts[0].onended();
    ok(await hl.promise === true, 'celebration song starts once the move song ends');
    ok(w.log.starts.length === 2, 'exactly one start each, never overlapping');
  }
  // Muted: silent skip, slot unclaimed; unmuting can still use it.
  {
    const w = freshAudio({ soundOn: false });
    ok(w.audio.playLookAgain() === null, 'muted: no handle');
    ok(w.log.fetches.length === 0, 'muted: no fetch');
    ok(w.audio.lookAgainPlayed() === false, 'muted: slot unclaimed');
    w.setSound(true);
    const h = w.audio.playLookAgain();
    ok(h && await h.promise === true, 'unmuted later attempt plays');
  }
  // Parental sound restriction: same discipline.
  {
    const w = freshAudio({ allowed: false });
    ok(w.audio.playLookAgain() === null, 'parentally disallowed: no handle');
    ok(w.audio.lookAgainPlayed() === false, 'disallowed: slot unclaimed');
    w.setAllowed(true);
    const h = w.audio.playLookAgain();
    ok(h && await h.promise === true, 'allowed later attempt plays');
  }
  // Hidden page: no stale queue; visible later attempt plays.
  {
    const w = freshAudio({ hidden: true });
    ok(w.audio.playLookAgain() === null, 'hidden page: no handle');
    ok(w.audio.lookAgainPlayed() === false, 'hidden: slot unclaimed');
    global.document.hidden = false;
    const h = w.audio.playLookAgain();
    ok(h && await h.promise === true, 'visible later attempt plays');
  }
  // Suspended context: the attempt kicks ONE bounded resume
  // through the shared unlock machinery — the recovery the
  // counting voices already had, and the one the speaker tap's
  // hurry/retry performed manually when this song was lost on
  // device — instead of giving up instantly. A resumable
  // context revives and the song starts, claimed at the start.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    const h = w.audio.playLookAgain();
    ok(h, 'suspended but resumable context: the attempt returns a handle');
    ok(await h.promise === true, 'the bounded resume revives the context and the song starts');
    ok(w.audio.lookAgainPlayed() === true, 'slot claimed at the actual start');
    ok(w.log.starts.length === 1, 'exactly one start after the resume');
  }
  // Suspended context that never resumes: the attempt stays
  // live only for its bounded window, then aborts silently —
  // slot unclaimed, nothing sounded, no stale queue — and a
  // later running attempt can still use the slot.
  {
    const w = freshAudio({ ctxState: 'suspended', ctxNeverResume: true });
    const h = w.audio.playLookAgain();
    ok(h, 'never-resuming context: the attempt still returns a handle');
    ok(await h.promise === false, 'never-resuming context: attempt resolves not-started');
    ok(w.audio.lookAgainPlayed() === false, 'never-resumed: slot unclaimed');
    ok(w.log.starts.length === 0, 'never-resumed: nothing sounded');
    w.audio.ensureAudioCtx().state = 'running';
    const h2 = w.audio.playLookAgain();
    ok(h2 && await h2.promise === true, 'running later attempt plays');
  }
  // Cold load slower than the old fixed deadline: the defer
  // window opens when the buffer is decoded, so fetch/decode
  // time no longer consumes it (the first-exercise loss).
  {
    const w = freshAudio({ fetch: (url) => new Promise((res) => {
      setTimeout(() => res({ ok: true, arrayBuffer: async () => ({ url }) }), 2700);
    }) });
    const h = w.audio.playLookAgain();
    ok(h, 'slow cold load: the attempt returns a handle');
    ok(await h.promise === true, 'song starts after a 2.7s cold load, past the old 2.5s-from-trigger deadline');
    ok(w.audio.lookAgainPlayed() === true, 'slow load: slot claimed at the actual start');
    ok(w.log.starts.length === 1, 'slow load: exactly one start');
  }
  // Asset unavailable: skip silently, slot unclaimed, retry works.
  {
    const w = freshAudio({ fetch: () => Promise.reject(new Error('offline')) });
    const h = w.audio.playLookAgain();
    ok(h && await h.promise === false, 'unavailable asset resolves not-started');
    ok(w.audio.lookAgainPlayed() === false, 'failed start does not claim the exercise slot');
    ok(w.log.starts.length === 0, 'nothing sounded');
    w.setFetch((url) => Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) }));
    const h2 = w.audio.playLookAgain();
    ok(h2 && await h2.promise === true, 'recovered asset plays at the next eligible event');
    ok(w.log.starts.length === 1, 'exactly one start after recovery');
  }
  // Fade on continuation (beginMove) and on new narration
  // (stopSpeech), plus the handle cancel contract.
  for (const interrupt of ['beginMove', 'stopSpeech', 'cancel']) {
    const w = freshAudio();
    const h = w.audio.playLookAgain();
    ok(h && await h.promise === true, interrupt + ': song playing');
    ok(w.audio.lookAgainPlaying() === true, interrupt + ': playing reads true');
    if (interrupt === 'cancel') h.cancel();
    else w.audio[interrupt]();
    ok(w.audio.lookAgainPlaying() === false, interrupt + ': song faded/stopped');
    ok(w.log.stops.length >= 1, interrupt + ': source stop scheduled');
  }
}

/* ================= the celebration hook (controller) ================= */
function fakeCtx(state) {
  const made = [];
  return {
    state: state || 'running', currentTime: 10, destination: {},
    made,
    createOscillator() {
      const o = { type: '', frequency: { setValueAtTime() {} },
        started: null, stopped: null,
        connect() {}, start(t) { o.started = t; },
        stop(t) { o.stopped = t; } };
      made.push(o); return o;
    },
    createGain() {
      return { gain: { value: 0.5, setValueAtTime() {},
        exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {} };
    },
    resume() { this.state = 'running'; return Promise.resolve(); }
  };
}
function bootCelebration(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  const vt = installVirtualTime(w);
  w.eval(read('little-treasures.js'));
  w.eval(read('theme-bundle-cars.js'));
  w.eval(read('theme-bundle-mermaids.js'));
  w.eval(read('theme-bundle-shared.js'));
  w.eval(read('theme-runtime.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  const song = { plays: 0, playing: false };
  const hooks = {
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => !opts.soundOff,
    audioContext: () => ctx,
    reducedMotion: () => !!opts.reduced,
    seed: 42
  };
  if (!opts.noSong) {
    hooks.celebrationSong = {
      play: () => {
        song.plays++;
        /* playNull: the transport cannot start the song.
         * soundOff: the transport refuses while muted — the
         * production transport checks the sound settings
         * itself, so the controller-level attempt still fires
         * and is simply refused. */
        if (opts.playNull || opts.soundOff) return null;
        /* playNullFirst: only the FIRST attempt gets no handle
         * (a context that had not recovered / a cold asset at
         * the performance start); later attempts can start. */
        if (opts.playNullFirst && song.plays === 1) return null;
        song.playing = true;
        return { promise: Promise.resolve(true) };
      },
      isPlaying: () => song.playing
    };
  }
  const controller = QC.createController(hooks);
  return { w, d, vt, QC, ctx, song, controller, close: () => w.close() };
}

async function hookTests() {
  /* FINAL celebration, ordinary stage: the song is the only
   * music. No motif notes are ever scheduled (the counting
   * fake context stays empty), the attempt fires at the
   * performance start — not after done() — and the stage
   * beat-dances on the shared cycle until playback stops. */
  {
    const t = bootCelebration();
    const comp = t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    ok(comp && comp.actor, 'performance staged');
    let doneResolved = false;
    t.controller.done().then(() => { doneResolved = true; });
    const attempt = t.controller.playCelebrationSong();
    let attemptValue = null;
    attempt.then((v) => { attemptValue = v; });
    await t.vt.runUntil(() => t.d.querySelector('.qc-stage.qc-playing'),
      { label: 'performance starts' });
    await t.vt.runUntil(() => t.song.plays === 1,
      { label: 'song attempted at the performance start' });
    ok(t.ctx.made.length === 0,
      'no motif notes scheduled at a final celebration');
    ok(!doneResolved, 'the song does not wait for done() at a final celebration');
    ok(attemptValue === true, 'attempt resolves true once the song starts');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage.classList.contains('qc-look-again'), 'beat dance starts when playback starts');
    ok(stage.dataset.lookAgainBeat === '1170', 'stage carries the shared 1170ms cycle');
    const actor = stage.querySelector('.qc-actor-inner');
    const prop = stage.querySelector('.qc-prop-inner');
    ok(!!actor && !!prop, 'actor and prop both ride the one stage class (one duration, one start, unison)');
    /* Past the whole performance duration, done() still
     * holds while the song is sounding: done() is the
     * presentation's finish line, so it cannot resolve
     * mid-song on the ordinary stage either (the pattern
     * stage's gate, unified — no stage settles to Next-only
     * while its song is still playing). */
    await t.vt.advance(4000);
    ok(!doneResolved, 'done() holds while the song is still sounding, past the performance duration');
    ok(t.song.playing, 'song still sounding past the performance duration');
    ok(t.ctx.made.length === 0, 'still no synthesized notes');
    /* The song ends: done() resolves — the song and the
     * presentation end together. */
    t.song.playing = false;
    await t.vt.runUntil(() => doneResolved, { label: 'done resolves when the song ends' });
    ok(doneResolved, 'done() resolves once the song has ended');
    /* A second call in the same presentation is refused. */
    ok(await t.controller.playCelebrationSong() === false,
      'second trigger in the same presentation resolves false');
    ok(t.song.plays === 1, 'still exactly one attempt for the presentation');
    /* Playback stops: the dance is removed promptly. */
    t.song.playing = false;
    await t.vt.advance(400);
    ok(!stage.classList.contains('qc-look-again'), 'beat dance removed when the song stops');
    ok(stage.dataset.lookAgainBeat === undefined, 'beat dataset cleaned up');
    /* The next presentation may attempt again. */
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    const attempt2 = t.controller.playCelebrationSong();
    ok(await t.vt.runUntil(() => t.song.plays === 2, { label: 'second presentation attempts' }) >= 0,
      'a new presentation attempts the song again');
    ok(await attempt2 === true, 'second presentation attempt starts');
    t.close();
  }
  /* NON-final presentation (the replay contract): nothing
   * changes — the motif plays, and a song attempt (never
   * made by the quests here) still waits for done(). */
  {
    const t = bootCelebration();
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.d.querySelector('.qc-stage.qc-playing'),
      { label: 'performance starts' });
    ok(t.ctx.made.length >= 8, 'non-final presentation still schedules its motif');
    ok(t.song.plays === 0, 'non-final: song not attempted while the motif is playing');
    await t.vt.runUntil(() => t.song.plays === 1, { label: 'song attempted after done()' });
    ok(await attempt === true, 'non-final: attempt starts after done()');
    t.close();
  }
  /* FINAL celebration, the song cannot start: a silent
   * visual performance — and NO motif fallback (the motif
   * is removed, not a substitute). done() keeps the
   * performance schedule. */
  {
    const t = bootCelebration({ playNull: true });
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    let doneResolved = false;
    t.controller.done().then(() => { doneResolved = true; });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1, { label: 'attempt made at the performance start' });
    ok(await attempt === false, 'no handle from the transport: attempt resolves false');
    ok(t.ctx.made.length === 0, 'song blocked: no motif scheduled as a fallback');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage && stage.classList.contains('qc-playing'),
      'the visual performance still plays, silently');
    ok(!stage.classList.contains('qc-look-again'), 'no beat dance when the song does not start');
    await t.vt.runUntil(() => doneResolved, { label: 'done resolves' });
    ok(doneResolved, 'done() resolved on the performance schedule, undelayed by the failed attempt');
    t.close();
  }
  /* FIRST attempt never starts, the retry fires at the
   * performance end — BEFORE done(), never at it: the
   * performance-start attempt is not the only chance a
   * presentation gets. A failed attempt (no handle from the
   * transport) unlatches, the done() gate itself makes
   * exactly ONE second attempt once the performance has
   * elapsed, and done() then holds until that retried song
   * has ended too — the song can never start over a
   * presentation that has already settled to Next-only.
   * When the retry starts the beat dance anchors to it.
   * The per-exercise claim lives in the transport and is
   * taken only on an actual start, so the retry can never
   * double-play. */
  {
    const t = bootCelebration({ playNullFirst: true });
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    let doneResolved = false;
    t.controller.done().then(() => { doneResolved = true; });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1,
      { label: 'first attempt at the performance start' });
    ok(await attempt === false, 'first attempt resolves false: the transport returned no handle');
    const stage = t.d.querySelector('.qc-stage');
    ok(!stage.classList.contains('qc-look-again'), 'no beat dance after the failed first attempt');
    await t.vt.runUntil(() => t.song.plays === 2,
      { label: 'the retry fires at the performance end, before done()' });
    ok(t.song.plays === 2, 'exactly one retry — two attempts total for the presentation');
    ok(!doneResolved, 'done() has NOT resolved before the retried song: the retry is not a done() trigger at a final celebration');
    await t.vt.runUntil(() => stage.classList.contains('qc-look-again'),
      { label: 'beat dance anchors to the retried start' });
    ok(stage.isConnected, 'the stage is still up while the retried song sounds');
    await t.vt.advance(4000);
    ok(!doneResolved, 'done() holds while the retried song is still sounding');
    t.song.playing = false;
    await t.vt.runUntil(() => doneResolved, { label: 'done resolves when the retried song ends' });
    ok(doneResolved, 'done() resolves once the retried song has ended');
    ok(t.ctx.made.length === 0, 'still no motif fallback around the retry');
    t.close();
  }
  /* FINAL celebration with sound off: the transport refuses
   * the attempt, and the celebration is a silent visual
   * performance — no motif, no seasonal music either. */
  {
    const t = bootCelebration({ soundOff: true });
    t.QC.setSeasonalAccent({ name: 'test-season',
      icons: ['holidays/christmas/snowflake'], notes: [523, 659, 784], stepMs: 100 });
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1, { label: 'attempt made' });
    ok(await attempt === false, 'sound off: the transport refuses the song');
    await t.vt.runUntil(() => t.d.querySelector('.qc-stage.qc-playing'),
      { label: 'performance starts' });
    await t.vt.advance(6000);
    ok(t.ctx.made.length === 0,
      'sound off at a final celebration: no motif and no seasonal notes, ever');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage.classList.contains('qc-playing'), 'sound off: the dance still performs');
    ok(!stage.classList.contains('qc-look-again'), 'sound off: no beat dance');
    t.QC.setSeasonalAccent(null);
    t.close();
  }
  /* FINAL celebration in a season: the seasonal-music slot
   * is NOT scheduled — the song starts at the performance
   * start instead of after a jingle — while the seasonal
   * stage glow (a visual accent, not music) still marks
   * the season. */
  {
    const t = bootCelebration();
    t.QC.setSeasonalAccent({ name: 'test-season',
      icons: ['holidays/christmas/snowflake'], notes: [523, 659, 784], stepMs: 100 });
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1,
      { label: 'song attempted at the performance start, not after a seasonal slot' });
    ok(await attempt === true, 'song starts with the performance');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage.classList.contains('qc-seasonal'),
      'the seasonal visual glow still marks the stage');
    await t.vt.advance(6000);
    ok(t.ctx.made.length === 0,
      'no motif notes and no seasonal notes at a final celebration');
    ok(t.song.plays === 1, 'exactly one attempt');
    t.QC.setSeasonalAccent(null);
    t.close();
  }
  /* FINAL celebration on the PATTERN stage: the song is
   * the pattern performance's only music, exactly as on the
   * ordinary stage — NO synthesized motif, no seasonal slot.
   * The attempt fires at the pattern performance start (not
   * after a motif), the pattern stage beat-dances anchored
   * to the song's actual start, and done() — the
   * presentation's finish line — holds until the song has
   * ended as well as the performance, so the celebration
   * never clears to Next-only mid-song. */
  {
    const t = bootCelebration();
    t.QC.setSeasonalAccent({ name: 'test-season',
      icons: ['holidays/christmas/snowflake'], notes: [523, 659, 784], stepMs: 100 });
    const comp = t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve(),
      achievement: { stamp: 'regroup',
        completion: { core: ['regroup', 'star'], kind: 'invitation' } } });
    ok(comp && comp.pattern, 'pattern performance staged');
    let doneResolved = false;
    t.controller.done().then(() => { doneResolved = true; });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.d.querySelector('.qc-stage.qc-playing'),
      { label: 'pattern performance starts' });
    await t.vt.runUntil(() => t.song.plays === 1,
      { label: 'song attempted at the pattern performance start' });
    ok(t.ctx.made.length === 0,
      'no motif notes scheduled at a pattern final celebration');
    ok(await attempt === true, 'song starts with the pattern performance');
    ok(!doneResolved, 'the song does not wait for done() at a pattern final celebration');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage.classList.contains('qc-seasonal'),
      'seasonal visual glow marks the pattern stage too');
    ok(stage.classList.contains('qc-look-again'),
      'pattern stage beat-dances while the song sounds');
    ok(stage.dataset.lookAgainBeat === '1170',
      'pattern stage carries the shared 1170ms beat cycle');
    /* Past the whole pattern performance duration, done()
     * still holds while the song is sounding: the stage
     * cannot settle to Next-only before the song ends. */
    await t.vt.advance(4000);
    ok(!doneResolved, 'done() holds while the song is still sounding, past the performance duration');
    ok(stage.classList.contains('qc-look-again'),
      'beat dance still anchored to the sounding song');
    /* The song ends: the beat dance is removed and done()
     * resolves — song and performance end together. */
    t.song.playing = false;
    await t.vt.runUntil(() => doneResolved, { label: 'done resolves when the song ends' });
    ok(doneResolved, 'done() resolves once the song has ended');
    await t.vt.advance(400);
    ok(!stage.classList.contains('qc-look-again'),
      'beat dance removed when the song stops');
    await t.vt.advance(1500);
    ok(t.ctx.made.length === 0,
      'no motif notes and no seasonal notes at a pattern final celebration, ever');
    ok(t.song.plays === 1, 'exactly one song attempt for the pattern presentation');
    t.QC.setSeasonalAccent(null);
    t.close();
  }
  /* Pattern final celebration whose FIRST song attempt
   * never starts (device report, 2026-12-24 evening: the
   * pattern celebration settled to Next-only and the song
   * then played over the settled banner): the one permitted
   * retry fires at the performance end, BEFORE done() —
   * never at it — and done() holds until the retried song
   * has ended, exactly as when the first attempt starts.
   * The stage therefore cannot settle to Next-only with a
   * song still to come, on this stage either — and still
   * no motif is scheduled around either attempt. */
  {
    const t = bootCelebration({ playNullFirst: true });
    const comp = t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve(),
      achievement: { stamp: 'regroup',
        completion: { core: ['regroup', 'star'], kind: 'invitation' } } });
    ok(comp && comp.pattern, 'pattern performance staged');
    let doneResolved = false;
    t.controller.done().then(() => { doneResolved = true; });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1,
      { label: 'first attempt at the pattern performance start' });
    ok(await attempt === false, 'first attempt resolves false: no handle from the transport');
    ok(t.ctx.made.length === 0, 'no motif scheduled around the failed pattern attempt');
    await t.vt.runUntil(() => t.song.plays === 2,
      { label: 'the retry fires at the performance end, before done()' });
    ok(!doneResolved, 'done() has NOT resolved before the retried song: a pending retry holds the settle gate');
    const stage = t.d.querySelector('.qc-stage');
    await t.vt.runUntil(() => stage.classList.contains('qc-look-again'),
      { label: 'beat dance anchors to the retried start' });
    ok(stage.isConnected, 'the pattern stage is still up while the retried song sounds');
    await t.vt.advance(4000);
    ok(!doneResolved, 'done() holds while the retried song is still sounding');
    t.song.playing = false;
    await t.vt.runUntil(() => doneResolved, { label: 'done resolves when the retried song ends' });
    ok(doneResolved, 'done() resolves once the retried song has ended');
    ok(t.ctx.made.length === 0, 'still no motif fallback around the pattern retry');
    t.close();
  }
  /* NON-final PATTERN presentation (a pattern milestone /
   * re-presentation): out of the song's scope entirely —
   * its motif still plays, and no song attempt fires at
   * the performance start. */
  {
    const t = bootCelebration();
    const comp = t.controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve(),
      achievement: { stamp: 'regroup',
        completion: { core: ['regroup', 'star'], kind: 'invitation' } } });
    ok(comp && comp.pattern, 'non-final pattern performance staged');
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.d.querySelector('.qc-stage.qc-playing'),
      { label: 'non-final pattern performance starts' });
    ok(t.ctx.made.length >= 8, 'non-final pattern presentation still schedules its motif');
    ok(t.song.plays === 0, 'non-final pattern: song not attempted at the performance start');
    await t.vt.runUntil(() => t.song.plays === 1, { label: 'song attempted after done()' });
    ok(await attempt === true, 'non-final pattern: the generic done() trigger still applies');
    t.close();
  }
  /* Reduced motion: the song is still attempted at the
   * performance, but the stage never beat-dances (still
   * composition, as today). */
  {
    const t = bootCelebration({ reduced: true });
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1, { label: 'song attempted' });
    ok(await attempt === true, 'reduced motion: song still plays');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage.classList.contains('qc-still'), 'reduced motion: still composition');
    ok(!stage.classList.contains('qc-look-again'), 'reduced motion: no beat dance');
    t.close();
  }
  /* No song hook wired: the controller is exactly as before. */
  {
    const t = bootCelebration({ noSong: true });
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    ok(await t.controller.playCelebrationSong() === false,
      'no celebrationSong hook: trigger resolves false, nothing throws');
    await t.vt.runUntil(() => t.d.querySelector('.qc-stage.qc-playing'),
      { label: 'performance proceeds without the hook' });
    ok(t.ctx.made.length === 0,
      'final celebration without the hook: still no motif (the song hook is not the music)');
    t.close();
  }
  /* Cancellation removes a sounding beat dance with the stage. */
  {
    const t = bootCelebration();
    t.controller.present({ kind: 'ordinary', theme: 'cars',
      finalCelebration: true, ready: Promise.resolve() });
    const attempt = t.controller.playCelebrationSong();
    await t.vt.runUntil(() => t.song.plays === 1, { label: 'song attempted' });
    ok(await attempt === true, 'song started');
    const stage = t.d.querySelector('.qc-stage');
    ok(stage.classList.contains('qc-look-again'), 'beat dance live');
    t.controller.cancel();
    ok(!t.d.querySelector('.qc-stage'), 'cancel removes the stage');
    ok(!stage.classList.contains('qc-look-again'), 'cancel strips the beat dance from the old stage');
    t.close();
  }
}

/* ================= full-page drives ================= */
const LOOK_URL = 'audio/look-again.mp3';
const TEN_URL = 'audio/ten-in-one-smooth.mp3';
const LOOK_CLAIM = 'mathachoo:look-again-played:/test/#';

function seedJourney(active, obligation) {
  const session = freshSession(false);
  session.pattern = PatternVictories.createState();
  session.dueIn = 99; session.sincePower = 99;
  session.journey = { sessionId: 'test-session', nextId: 2,
    active: Object.assign({ id: 'test-session:1', mode: 'normal',
      range: { lower: 0, upper: 100 }, choice: null, assisted: false }, active),
    obligation: obligation || null, reservation: null,
    presentation: null, reservationOperation: null };
  session.nextOrdinaryOperation = active.operation;
  session.operationRun = { operation: active.operation, count: 1 };
  return session;
}
async function drainUntil(t, heard, pred, label, cap) {
  for (let elapsed = 0; elapsed < (cap || 90000); elapsed += 50) {
    await flush();
    const u = t.pending.shift();
    if (u) { heard.push(u.text); if (u.onend) u.onend(); continue; }
    if (pred()) return;
    await t.vt.advance(50);
  }
  ok(pred(), label);
}
/* Drain sounding entries (ending each) until the entry for
 * `url` has started; hold that entry un-ended and return it. */
async function drainHolding(t, heard, url, label) {
  for (let elapsed = 0; elapsed < 90000; elapsed += 50) {
    await flush();
    const u = t.pending.shift();
    if (u) {
      heard.push(u.text);
      if (u.text === url) return u;
      if (u.onend) u.onend();
      continue;
    }
    await t.vt.advance(50);
  }
  ok(false, label);
  return null;
}
async function driveMove(t, heard) {
  const btn = t.d.querySelector('.choice-btn');
  ok(!!btn, 'a move choice is offered');
  btn.click();
  await drainUntil(t, heard,
    () => ['ready', 'complete'].includes(t.d.body.dataset.phase) && !t.pending.length,
    'move settles');
}

function bootAddition(active, obligation, reduced) {
  const dom = new JSDOM(read('addition-quest.html'),
    { url: 'https://example.org/test/addition-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: !!reduced });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  const pending = [];
  installCanonicalAudio(w, pending);
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(d.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 100 },
    independentAnswers: true, session: seedJourney(active, obligation) });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (['release-check.js', 'quest-clip-preload.js', 'addition-moves.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  Object.defineProperty(d, 'hidden', { value: false });
  return { w, d, vt, pending, close: () => dom.window.close() };
}
function bootCancellation(active, obligation) {
  const dom = new JSDOM(read('cancellation-quest.html'),
    { url: 'https://example.org/test/cancellation-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  const pending = [];
  installCanonicalAudio(w, pending);
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(d.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, session: seedJourney(active, obligation) });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (['release-check.js', 'quest-clip-preload.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  Object.defineProperty(d, 'hidden', { value: false });
  return { w, d, vt, pending, close: () => dom.window.close() };
}

async function drives() {
  /* Ordinary addition 8 + 2 by ones: the final move composes
   * a ten, so Ten in One sings at the move; then the answer
   * narration; then the celebration performance; then Look
   * Again at the celebration — each exactly once, in that
   * order, with the beat dance on the stage while it sounds. */
  {
    const t = bootAddition(
      { kind: 'ordinary', operation: 'addition', a: 8, b: 2 }, null, false);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 8 -> 9
    heard.length = 0;
    const btn = t.d.querySelector('.choice-btn');
    ok(!!btn, 'final move choice offered');
    btn.click(); // 9 -> 10: final, composing
    const ten = await drainHolding(t, heard, TEN_URL, 'ten in one starts at the final move');
    ok(t.d.querySelector('#celebrate-banner').hidden === true,
      'while the move song sounds the celebration has not begun');
    ten.onend();
    const look = await drainHolding(t, heard, LOOK_URL, 'look again starts at the celebration');
    ok(heard.filter((x) => x === TEN_URL).length === 1, 'move song exactly once');
    ok(heard.filter((x) => x === LOOK_URL).length === 1, 'celebration song exactly once');
    const victoryAt = heard.findIndex((x) => String(x).includes('victory-got-it'));
    ok(victoryAt > heard.indexOf(TEN_URL), 'narration after the move song');
    ok(heard.indexOf(LOOK_URL) > victoryAt, 'celebration song after the narration');
    ok(t.d.querySelector('#celebrate-banner').hidden === false,
      'celebration display is up while the song sounds');
    ok(t.w.sessionStorage.getItem(LOOK_CLAIM + 'test-session:1') === '1',
      'celebration claim written under the exercise identity');
    await flush();
    const stage = t.d.querySelector('.qc-stage');
    ok(!!stage && stage.classList.contains('qc-look-again'),
      'stage beat-dances while the celebration song sounds');
    ok(stage.dataset.lookAgainBeat === '1170', 'stage carries the shared 1170ms beat cycle');
    look.onend();
    await t.vt.advance(400);
    await flush();
    ok(!stage.classList.contains('qc-look-again'),
      'beat dance removed when the celebration song ends');
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'win settles complete');
    ok(heard.filter((x) => x === LOOK_URL).length === 1,
      'no second celebration song for the exercise');
    t.close();
  }
  /* Ordinary subtraction 15 - 3 in one strategic move of 3:
   * no move song qualifies (no decomposition, no tens-left
   * state), and Look Again still sings at the celebration. */
  {
    const t = bootCancellation(
      { kind: 'ordinary', operation: 'cancellation', a: 15, b: 3 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    const btn = t.d.querySelector('.choice-btn[data-choice-k="3"]');
    ok(!!btn, 'the solving choice of 3 is offered');
    btn.click();
    const look = await drainHolding(t, heard, LOOK_URL, 'look again starts at the subtraction celebration');
    ok(!heard.includes('audio/still-ten.mp3') && !heard.includes('audio/here-to-stay.mp3'),
      'no move song on the plain solving move');
    const victoryAt = heard.findIndex((x) => String(x).includes('victory-got-it'));
    ok(victoryAt !== -1 && heard.indexOf(LOOK_URL) > victoryAt,
      'celebration song after the narration');
    ok(t.w.sessionStorage.getItem(LOOK_CLAIM + 'test-session:1') === '1',
      'celebration claim written under the exercise identity');
    look.onend();
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'subtraction win settles complete');
    ok(heard.filter((x) => x === LOOK_URL).length === 1,
      'exactly one celebration song for the subtraction exercise');
    t.close();
  }
  /* Power follow-up (transfer) round, addition 8 + 2: the
   * round is its own exercise, and its celebration sings Look
   * Again under the round's own identity — the preceding
   * lesson's claim (pre-seeded under a different identity)
   * does not consume it. */
  {
    const t = bootAddition(
      { kind: 'transfer', operation: 'addition', a: 8, b: 2 },
      { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 8, b: 2 } }, true);
    t.w.sessionStorage.setItem(LOOK_CLAIM + 'test-session:0', '1');
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'follow-up round rests ready');
    await driveMove(t, heard); // 8 -> 9
    await driveMove(t, heard); // 9 -> 10: final, composing (move song, then celebration)
    const look = await drainHolding(t, heard, LOOK_URL, 'look again starts at the follow-up celebration');
    ok(heard.filter((x) => x === LOOK_URL).length === 1,
      'follow-up celebration song exactly once');
    ok(t.w.sessionStorage.getItem(LOOK_CLAIM + 'test-session:1') === '1',
      'claim made under the follow-up exercise identity, independent of the lesson claim');
    look.onend();
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'follow-up round settles complete');
    t.close();
  }
}

(async () => {
  wiring();
  await playback();
  await hookTests();
  await drives();
  console.log('Look Again passed: ' + checks + ' checks — shared-transport wiring ' +
    'with its own per-exercise claim, the single celebration hook, and at a ' +
    'final celebration the song as the only music (no motif, no seasonal ' +
    'slot; attempt at the performance start — the pattern stage included: ' +
    'no motif there either, its dance beat-anchored to the song, done() ' +
    'held until the song ends on both stages, a failed first attempt ' +
    'retried at the performance end before done(), never at it; ' +
    'non-final pattern presentations keep ' +
    'their motif), beat-aligned dance ' +
    '(shared 1170ms cycle, unison actor + prop, removed when the song ' +
    'stops, reduced-motion still), and full-page drives (ordinary addition ' +
    'with a final-move Ten in One, ordinary subtraction, Power follow-up round).');
})().catch((e) => { console.error(e); process.exitCode = 1; });
