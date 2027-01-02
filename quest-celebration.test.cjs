'use strict';
/* Musical Victory Surprises: compositional discovery system,
 * dance vocabulary, motif library, celebration lifecycle.
 * Run: NODE_PATH=~/workspace/cancellation-quest/node_modules \
 *   node quest-celebration.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const Q = require('./quest-celebration.js');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const tick = () => new Promise(setImmediate);
const { installVirtualTime } = require('./quest-test-harness.cjs');
/* Virtual time: sleep advances the active DOM block's clock by exactly
 * ms virtual milliseconds (and the fake audio clock with it, where a
 * block registers onAdvance). Production durations are unchanged. */
let activeVt = null, onAdvance = null;
const sleep = async ms => {
  // Interleave the fake audio clock with virtual timers in 50ms
  // steps so scheduled audio times track the virtual timeline.
  for (let left = ms; left > 0; left -= 50) {
    const step = Math.min(50, left);
    if (onAdvance) onAdvance(step);
    await activeVt.advance(step);
  }
};
/* Advance virtual time until a promise settles; returns its value and
 * the virtual milliseconds it took. */
async function settle(promise, limit) {
  let done = false, value;
  promise.then(v => { done = true; value = v; });
  for (let elapsed = 0; elapsed < (limit || 120000); elapsed += 50) {
    if (done) return { value, elapsed };
    await sleep(50);
  }
  throw new Error('promise did not settle in virtual time');
}

(async () => {
  /* ---- catalog & compatibility ---- */
  assert.equal(Q.ACTORS.length, 12, 'twelve primaries');
  assert.equal(Object.keys(Q.DANCES).length, 12, 'twelve dances');
  assert.equal(Q.MOTIFS.length, 12, 'twelve motifs');
  const LT = new Set(JSON.parse(read('art/little-treasures/manifest.json'))
    .assets.map(f => f.path.replace(/^assets\//, '').replace(/\.svg$/, '')));
  for (const actor of Q.ACTORS) {
    assert(actor.secondaries.length >= 4, actor.id + ' has secondaries');
    assert(actor.dances.length >= 4, actor.id + ' has dances');
    if (actor.art !== 'truck' && actor.art !== 'mermaid') {
      assert(LT.has(actor.art), actor.id + ' art is a canonical asset: ' + actor.art);
    }
    for (const sec of actor.secondaries) {
      assert(LT.has(sec.art), actor.id + ' secondary is canonical: ' + sec.art);
      assert(['trail', 'destination', 'rise', 'burst', 'emerge', 'prop', 'glow']
        .includes(sec.role), 'staging role for ' + sec.art);
    }
    for (const dance of actor.dances) {
      assert(Q.DANCES[dance], 'dance exists: ' + dance);
      assert(Q.motifsFor(dance, actor.personalities).length >= 1,
        actor.id + '/' + dance + ' has a compatible motif');
    }
  }
  /* Original combinations preserved as curated compositions. */
  const combos = Q.allCompositions();
  assert(combos.length >= 200, 'substantial composition space: ' + combos.length);
  const has = (a, s, d) => combos.some(c => c.actor === a && c.secondary === s && c.dance === d);
  assert(has('truck', 'worlds/speed-puff', 'wheelie'), 'original truck stunt preserved');
  assert(has('rocket', 'worlds/flame', 'launch'), 'original rocket preserved');
  assert(has('taxi', 'worlds/flag', 'dash'), 'original taxi preserved');
  assert(has('dolphin', 'worlds/water', 'leap'), 'original dolphin preserved');
  assert(has('whale', 'worlds/bubbles', 'glide'), 'original whale preserved');
  assert(has('octopus', 'worlds/shell', 'wiggle'), 'original octopus preserved');
  /* Awkward pairings excluded by curation. */
  assert(!combos.some(c => c.actor === 'whale' && c.dance === 'wheelie'));
  assert(!combos.some(c => c.actor === 'truck' && c.secondary === 'worlds/bubbles'));
  assert(!combos.some(c => c.actor === 'rocket' && c.secondary === 'worlds/water'));

  /* ---- motifs: consonant, resolved, 1-2.4s, beat-aligned ---- */
  for (const motif of Q.MOTIFS) {
    const dur = Q.motifDurationMs(motif);
    assert(dur >= 2450 && dur <= 3050, motif.id + ' duration ' + dur);
    const events = Q.motifEvents(motif);
    assert(events.length >= 8, motif.id + ' is a phrase, not a blip');
    for (const ev of events) {
      assert(ev.freq > 300 && ev.freq < 2200, motif.id + ' freq in range');
      /* Pentatonic ladder: every pitch class is C D E G A. */
      const semis = Math.round(12 * Math.log2(ev.freq / motif.base)) % 12;
      assert([0, 2, 4, 7, 9].includes((semis + 12) % 12),
        motif.id + ' consonant pitch class ' + semis);
    }
    const cadence = events.filter(e => e.kind === 'cadence');
    assert(cadence.length >= 3, motif.id + ' resolves with a chord');
    assert(Math.max(...events.map(e => e.atMs)) >= dur - 400,
      motif.id + ' landing at the end');
  }
  const personalities = new Set(Q.MOTIFS.map(m => m.personality));
  assert.deepEqual([...personalities].sort(),
    ['adventurous', 'bouncy', 'gentle', 'magical', 'playful', 'triumphant']);

  /* ---- deterministic selection, variety, repeat avoidance ---- */
  const seqA = [], seqB = [];
  const selA = Q.createSelector({ seed: 1234 });
  const selB = Q.createSelector({ seed: 1234 });
  for (let i = 0; i < 60; i++) {
    seqA.push(selA.next('cars').combo);
    seqB.push(selB.next('cars').combo);
  }
  assert.deepEqual(seqA, seqB, 'seeded selection is deterministic');
  assert.equal(seqA[0].split('|')[0], 'truck', 'delightful discovery leads');
  assert.equal(seqA[0].split('|')[2], 'wheelie');
  for (let i = 1; i < seqA.length; i++) {
    assert.notEqual(seqA[i], seqA[i - 1], 'no identical repeat at ' + i);
    assert.notEqual(seqA[i].split('|')[0], seqA[i - 1].split('|')[0],
      'no actor repeat at ' + i);
  }
  assert(new Set(seqA).size >= 50, 'substantial variety: ' + new Set(seqA).size);
  assert(new Set(seqA.map(c => c.split('|')[0])).size >= 7, 'actor variety');
  assert(new Set(seqA.map(c => c.split('|')[2])).size >= 8, 'dance variety');
  assert(new Set(seqA.map(c => c.split('|')[3])).size >= 8, 'motif variety');
  const selM = Q.createSelector({ seed: 7 });
  assert.equal(selM.next('mermaids').actor, 'dolphin', 'mermaid delight leads');
  /* Celebration RNG is independent: drawing celebrations does
   * not consume or alter a separate stream's sequence. */
  const mathRand = Q.seededRandom(99);
  const expected = [mathRand(), mathRand(), mathRand()];
  const mathRand2 = Q.seededRandom(99);
  const selC = Q.createSelector({ seed: 5 });
  for (let i = 0; i < 20; i++) selC.next('cars');
  assert.deepEqual([mathRand2(), mathRand2(), mathRand2()], expected);

  /* ---- audio scheduling + cancellation of scheduled notes ---- */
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
  {
    const ctx = fakeCtx();
    const handle = Q.scheduleMotif(ctx, Q.motifById('playful-skip'), {});
    assert(handle.scheduled >= 10, 'notes + cadence scheduled');
    assert(ctx.made.every(o => o.started >= 10), 'scheduled on the audio clock');
    handle.cancel();
    assert(ctx.made.every(o => o.stopped != null && o.stopped <= 10.08),
      'cancel stops already-scheduled notes immediately');
    handle.cancel(); /* idempotent */
  }
  {
    const broken = { state: 'running', currentTime: 0, destination: {},
      createOscillator() { throw new Error('no audio'); },
      createGain() { throw new Error('no audio'); } };
    const handle = Q.scheduleMotif(broken, Q.MOTIFS[0], {});
    handle.cancel(); /* audio failure never throws into gameplay */
  }

  /* ---- lifecycle state machine ---- */
  {
    const gen = Q.lifecycle.begin('ordinary');
    assert.equal(Q.lifecycle.phase, 'math');
    assert(Q.lifecycle.mark('narration', gen));
    assert(Q.lifecycle.mark('accounting', gen));
    assert(!Q.lifecycle.mark('performance', gen + 99), 'stale generation rejected');
    Q.lifecycle.cancel();
    assert.equal(Q.lifecycle.phase, 'idle');
    assert(!Q.lifecycle.isCurrent(gen));
  }

  /* ---- controller in a DOM: stage, music, cancel, theme ---- */
  {
    const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
      '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
      '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    activeVt = installVirtualTime(w);
    w.eval(read('little-treasures.js'));
    w.eval(read('theme-bundle-cars.js'));
    w.eval(read('theme-bundle-mermaids.js'));
    w.eval(read('theme-bundle-shared.js'));
    w.eval(read('theme-runtime.js'));
    w.eval(read('quest-celebration.js'));
    const QC = w.QuestCelebration;
    const ctx = fakeCtx();
    let sound = true;
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => sound,
      audioContext: () => ctx,
      reducedMotion: () => false,
      seed: 42
    });
    const comp = controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    assert(comp && comp.actor === 'truck', 'first performance is the truck');
    const stage = d.querySelector('.qc-stage');
    assert(stage && stage.classList.contains('difference-stage'));
    assert.equal(stage.dataset.dance, 'wheelie');
    assert(!stage.classList.contains('qc-playing'), 'waits for the performance beat');
    await sleep(320);
    assert(stage.classList.contains('qc-playing'), 'performance starts after collection');
    assert(ctx.made.length >= 8, 'motif scheduled on the quest context');
    /* Theme switch: still re-render, same dance, no replay. */
    controller.themeChanged('mermaids');
    const stage2 = d.querySelector('.qc-stage');
    assert(stage2.classList.contains('qc-still'), 'theme switch shows still');
    const switched = Q.actorById(stage2.dataset.actor);
    assert(switched.dances.includes(stage2.dataset.dance),
      'theme switch composition is catalog-compatible');
    assert(switched.secondaries.some(sec => sec.art === stage2.dataset.secondary),
      'theme switch secondary is compatible');
    assert(ctx.made.every(o => o.stopped != null), 'theme switch silences music');
    /* Rapid continuation cancels everything. */
    controller.present({ kind: 'ordinary', theme: 'mermaids',
      ready: new Promise(() => {}) });
    assert(d.querySelector('.qc-stage'));
    controller.cancel();
    assert(!d.querySelector('.qc-stage'), 'cancel removes the stage');
    /* Super's chest payoff is followed by the shared character stage. */
    const superWin = controller.present({ kind: 'super', theme: 'cars',
      achievement: { stamp: 'chest' } });
    assert(superWin.actor && superWin.secondary);
    assert(d.querySelector('.qc-stage .qc-achievement-stamp[data-stamp="chest"]'));
    /* Muted: stage still performs, silently. */
    sound = false;
    const before = ctx.made.length;
    controller.present({ kind: 'transfer', theme: 'cars', ready: Promise.resolve() });
    await sleep(320);
    assert.equal(ctx.made.length, before, 'muted performance schedules no audio');
    assert(d.querySelector('.qc-stage.qc-playing'), 'muted stage still dances');
    /* Suspended context: no late burst of music. */
    sound = true;
    const suspended = fakeCtx('suspended');
    suspended.resume = () => Promise.resolve(); /* stays suspended */
    const c2 = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => suspended,
      reducedMotion: () => true, seed: 3 });
    c2.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    await sleep(200);
    assert.equal(suspended.made.length, 0, 'suspended context schedules nothing');
    assert(d.querySelector('.qc-stage.qc-still'), 'reduced motion is a still composition');
    w.close();
  }

  /* ---- every FRESH present draws fresh ----
   * A fresh present consults the selector, whose recents
   * are excluded — two successive fresh presents never
   * stage the same composition back to back. (A REPLAY
   * present — the subject party Sing's door, Matt's
   * 2027-01-01 15:05 ruling — is the one exception: it
   * re-stages the standing snapshot, pinned in
   * sing-replay-identity.test.cjs.) */
  {
    const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
      '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
      '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    activeVt = installVirtualTime(w);
    w.eval(read('little-treasures.js'));
    w.eval(read('theme-bundle-cars.js'));
    w.eval(read('theme-bundle-mermaids.js'));
    w.eval(read('theme-bundle-shared.js'));
    w.eval(read('theme-runtime.js'));
    w.eval(read('quest-celebration.js'));
    const QC = w.QuestCelebration;
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true,
      audioContext: () => ctx,
      reducedMotion: () => true,
      seed: 11
    });
    const first = controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    const second = controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    assert(first && second && first !== second,
      'fresh draw: successive presents stage new compositions');
    w.close();
  }

  /* ---- guaranteed seasonal-music slot ----
   * Holiday music always gets its own moment, sequenced after
   * the victory motif, exactly once, never overlapping. */
  {
    const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
      '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
      '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    activeVt = installVirtualTime(w);
    w.eval(read('little-treasures.js'));
    w.eval(read('theme-bundle-cars.js'));
    w.eval(read('theme-bundle-mermaids.js'));
    w.eval(read('theme-bundle-shared.js'));
    w.eval(read('theme-runtime.js'));
    w.eval(read('quest-celebration.js'));
    const QC = w.QuestCelebration;
    const jingle = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
    QC.setSeasonalAccent({ name: 'christmas',
      icons: ['holidays/christmas/snowflake'], notes: jingle, stepMs: 40 });
    const ctx = fakeCtx();
    onAdvance = ms => { ctx.currentTime += ms / 1000; };
    const freqs = [];
    const origOsc = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => {
      const o = origOsc();
      o.frequency = { setValueAtTime(f) { freqs.push({ f, at: o.started }); } };
      const start = o.start.bind(o);
      o.start = t => { start(t); freqs[freqs.length - 1].at = t; };
      return o;
    };
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      reducedMotion: () => false, seed: 42 });
    const comp = controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve() });
    assert(comp, 'ordinary celebration still occurs with holiday active');
    await sleep(320);
    const motifNotes = ctx.made.length;
    assert(motifNotes >= 8, 'victory motif scheduled first');
    /* Seasonal slot begins after motif duration + breath. */
    await sleep(Q.motifEndMs(Q.motifById(comp.motif)) + 700);
    const seasonal = freqs.slice(motifNotes);
    assert.equal(seasonal.length, jingle.filter(Boolean).length,
      'full jingle scheduled exactly once');
    const motifEnd = 10 + Q.motifEndMs(Q.motifById(comp.motif)) / 1000;
    assert(seasonal.every(e => e.at >= motifEnd),
      'seasonal music never overlaps the victory motif');
    assert.equal(d.body.dataset.celebrationPhase, 'seasonal',
      'lifecycle has an explicit seasonal phase');
    assert(d.querySelector('.qc-stage.qc-seasonal'), 'stage marks seasonal slot');
    const totalAfterSeasonal = ctx.made.length;
    await sleep(700);
    assert.equal(ctx.made.length, totalAfterSeasonal,
      'seasonal music scheduled exactly once');
    const originalAccent = QC.getSeasonalAccent();
    const coreStop = ctx.made[0].stopped;
    QC.setSeasonalAccent(null);
    assert.equal(ctx.made[0].stopped, coreStop, 'core audio is untouched');
    assert.equal(ctx.made.at(-1).stopped, ctx.currentTime + 0.07, 'seasonal audio cancelled');
    assert.equal(d.body.dataset.celebrationPhase, 'performance');
    assert(!d.querySelector('.qc-accent-flake, .qc-seasonal'));
    QC.setSeasonalAccent(originalAccent);
    /* Pattern completion: the separate celebration display
     * returns with the PATTERN ITSELF as the actor — actual
     * units dance centre-stage with the motif, no character or
     * prop competing — then the seasonal slot exact-once after
     * the motif, backdrop dimmed throughout. */
    freqs.length = 0;
    const pComp = controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve(),
      achievement: { stamp: 'regroup',
        completion: { core: ['regroup', 'star'], kind: 'invitation' } } });
    assert(pComp && pComp.pattern, 'completion returns a pattern performance');
    const pStage = d.querySelector('.qc-stage.qc-pattern-stage');
    assert(pStage, 'separate celebration display shows on completion');
    assert(!pStage.querySelector('.qc-actor'),
      'no competing character actor on pattern completion');
    assert(!pStage.querySelector('.qc-prop'),
      'no competing prop backdrop on pattern completion');
    assert.equal(pStage.querySelectorAll('.qc-pattern-unit').length, 3,
      'all three actual units dance in the stage');
    assert.equal(pStage.querySelectorAll('.qc-pattern-ghost').length, 2,
      'generated example units stay ghosted in the stage');
    assert.deepEqual(
      [...pStage.querySelectorAll('.qc-pattern-token')].map(t => t.dataset.stamp),
      ['regroup', 'star', 'regroup', 'star', 'regroup', 'star', 'pattern'],
      'stage replays the actual pattern plus the rosette');
    assert(d.body.classList.contains('qc-pattern-dance'),
      'seasonal backdrop dims during the pattern dance');
    let completionDone = false;
    controller.done().then(() => { completionDone = true; });
    await sleep(500);
    assert(pStage.classList.contains('qc-playing'),
      'pattern stage dance starts after the shelf beat');
    const motifCount = freqs.length;
    assert(motifCount >= 8, 'musical motif plays for the pattern dance');
    assert(!completionDone, 'done() holds through stage + seasonal');
    await settle(controller.done());
    assert(completionDone, 'done() resolves after the seasonal slot');
    const seasonalNotes = freqs.slice(motifCount);
    assert.equal(seasonalNotes.length, jingle.filter(Boolean).length,
      'seasonal music plays exactly once, after the motif');
    controller.cancel();
    assert(!d.body.classList.contains('qc-pattern-dance'),
      'backdrop restored when the celebration clears');
    /* Super sequences the shared motif and the seasonal slot after the chest. */
    freqs.length = 0;
    controller.present({ kind: 'super', theme: 'cars', achievement: { stamp: 'chest' } });
    await sleep(350);
    const superMotif = freqs.length;
    assert(superMotif > 0, 'Super plays the shared motif');
    await settle(controller.done());
    assert.equal(freqs.length - superMotif, jingle.filter(Boolean).length,
      'Super plays the seasonal slot once after the motif');
    /* Rapid continuation cancels the pending seasonal slot:
     * the child is never trapped by holiday music. */
    controller.cancel();
    const beforeRapid = ctx.made.length;
    controller.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    await sleep(320);
    controller.cancel();
    const afterCancel = ctx.made.length;
    await sleep(2600);
    assert.equal(ctx.made.length, afterCancel,
      'continuing cancels pending seasonal music');
    assert(afterCancel > beforeRapid, 'motif had started before cancel');
    controller.present({ kind: 'ordinary', theme: 'mermaids', ready: Promise.resolve() });
    await sleep(320);
    const stage = controller.stage();
    const motifOnly = ctx.made.length;
    QC.setSeasonalAccent(null);
    assert.equal(controller.stage(), stage);
    assert.equal(stage.querySelector('.qc-accent-flake'), null);
    await settle(controller.done());
    await sleep(2600);
    assert.equal(ctx.made.length, motifOnly, 'teardown leaves the motif and cancels the pending jingle');
    assert.equal(QC.getSeasonalAccent(), null);
    onAdvance = null;
    w.close();
  }
  /* Holiday layer registers the FULL jingle, not an accent. */
  assert(read('holiday-engine.js').includes('notes: (activePack.jingle || []).slice()'),
    'holiday registers full seasonal music');
  assert(read('holiday-engine.js').includes("name: activeHoliday"),
    'seasonal slot is holiday-generic for future packs');

  /* Seasonal accent: eight different icons ride one stage,
   * shuffled per celebration — never an alternating pair. */
  {
    const dom = new JSDOM('<!doctype html><body></body>',
      { runScripts: 'outside-only' });
    dom.window.eval(read('little-treasures.js'));
    dom.window.eval(read('theme-bundle-cars.js'));
    dom.window.eval(read('theme-bundle-mermaids.js'));
    dom.window.eval(read('theme-bundle-shared.js'));
    dom.window.eval(read('theme-runtime.js'));
    dom.window.eval(read('quest-celebration.js'));
    const christmas = ['snowflake', 'tree', 'santa', 'snowman',
      'reindeer', 'present', 'sleigh', 'elf', 'bell', 'candy', 'cookie']
      .map(n => 'holidays/christmas/' + n);
    const stage = dom.window.QuestCelebration.buildStage(
      dom.window.document, combos[0],
      { accentIcons: christmas });
    const flakes = [...stage.querySelectorAll('.qc-accent-flake')];
    assert.equal(flakes.length, 8, 'eight seasonal accent particles');
    const icons = flakes.map(f => {
      const use = f.querySelector('use');
      return use ? use.getAttribute('href') : f.innerHTML;
    });
    assert.equal(new Set(icons).size, 8,
      'all eight accent icons are different in one celebration');
    dom.window.close();
  }


  /* ---- integrated framing planner ---- */
  {
    /* Whole composition fits and is already visible: no scroll. */
    let plan = Q.planFraming({ viewportH: 844, scrollY: 0,
      focalTop: 6, focalBottom: 378, choicesBottom: 281, boardBottom: 699 });
    assert.equal(plan.mode, 'fit');
    assert.equal(plan.scrollTo, null, 'already framed: no scroll');
    assert.equal(plan.downCue, false);
    assert.equal(plan.boardPartial, false);
    /* Fits but scrolled past: smallest scroll back into range. */
    plan = Q.planFraming({ viewportH: 844, scrollY: 600,
      focalTop: 6, focalBottom: 378, choicesBottom: 281, boardBottom: 699 });
    assert(plan.scrollTo != null && plan.scrollTo <= 0 + 8,
      'scrolls back only enough to include the composition: ' + plan.scrollTo);
    /* Board too tall: equation/banner/stage/choices lead, echo on. */
    plan = Q.planFraming({ viewportH: 667, scrollY: 625,
      focalTop: 6, focalBottom: 401, choicesBottom: 304, boardBottom: 920 });
    assert.equal(plan.mode, 'board-partial');
    assert.equal(plan.scrollTo, 0, 'frames from the equation, not the board bottom');
    assert.equal(plan.boardPartial, true);
    assert.equal(plan.downCue, false, 'choices visible: no cue');
    /* Composition taller than viewport, choices stranded: bottom-align + cue logic. */
    plan = Q.planFraming({ viewportH: 390, scrollY: 0,
      focalTop: 6, focalBottom: 520, choicesBottom: 430, boardBottom: 900 });
    assert.equal(plan.mode, 'choices-below');
    assert(plan.scrollTo > 0, 'bottom-aligns so stage+choices show');
    assert.equal(plan.downCue, false, 'cue only if choices still below after framing');
    /* Deliberate user scroll is never fought. */
    plan = Q.planFraming({ viewportH: 844, scrollY: 900, userScrolled: true,
      focalTop: 6, focalBottom: 378, choicesBottom: 281, boardBottom: 699 });
    assert.equal(plan.mode, 'user-scroll');
    assert.equal(plan.scrollTo, null, 'no yank against deliberate scroll');
    plan = Q.planFraming({ viewportH: 390, scrollY: 0, userScrolled: true,
      focalTop: 6, focalBottom: 520, choicesBottom: 430, boardBottom: 900 });
    assert.equal(plan.downCue, true,
      'down cue appears when choices genuinely sit below the fold');
    /* Bottom pills own ~66px: framing bottom-aligns clear of
     * them, not 8px from the viewport edge under All games. */
    plan = Q.planFraming({ viewportH: 560, scrollY: 0,
      focalTop: 67, focalBottom: 598, choicesBottom: 584, boardBottom: 900 });
    assert.equal(plan.scrollTo, 114,
      'bottom-align reserves pill clearance: ' + plan.scrollTo);
    assert.equal(plan.downCue, false, 'choices clear of pills after framing');
    /* Banner above the equation (journey region): the focal span
     * is the union rewards/banner..equation; scrolled down the
     * board, framing returns to include Next and the result. */
    plan = Q.planFraming({ viewportH: 844, scrollY: 600,
      focalTop: 88, focalBottom: 622, choicesBottom: 520, boardBottom: 1185 });
    assert(plan.scrollTo != null && plan.scrollTo <= 88,
      'banner-above-equation union frames back to the journey: ' + plan.scrollTo);
    assert.equal(plan.downCue, false, 'choices inside the union: no cue');
    const qcSrc = read('quest-celebration.js');
    assert(qcSrc.includes('Math.min.apply(null, tops)'),
      'frameComposition computes a true union, not assumed order');
    assert(qcSrc.includes('More below'), 'down cue labelled More below');
    assert(qcSrc.includes("visualViewport.addEventListener('scroll'"),
      'down cue refreshes on visualViewport scroll');
    assert(qcSrc.includes('ResizeObserver'),
      'down cue refreshes when banner layout settles');
    assert(qcSrc.includes('settleChoicesClearOfPills'),
      'settled choices nudged clear of fixed pills');
    /* Math echo model: established grouping vocabulary. */
    assert.deepEqual(Q.mathEchoModel({ a: 47, b: 26, op: '+', answer: 73 }).tiles,
      [50, 10, 10, 1, 1, 1], '73 echoes as 50+10+10+1+1+1');
    assert.deepEqual(Q.mathEchoModel({ a: 87, b: 69, op: '+', answer: 156 }).tiles,
      [100, 50, 5, 1], '156 echoes as 100+50+5+1');
    assert.equal(Q.mathEchoModel({ a: 47, b: 23, op: '+', answer: 70 }).roundTen, true);
    assert.equal(Q.mathEchoModel({ a: 5, b: 5, op: '−', answer: 0 }).tiles.length, 0);
    assert.equal(Q.mathEchoModel(null), null);
    for (let n = 0; n <= 220; n++) {
      const m = Q.mathEchoModel({ a: n, b: 0, op: '+', answer: n });
      assert.equal(m.tiles.reduce((x, y) => x + y, 0), n, 'echo tiles sum to ' + n);
    }
  }
  /* Controller framing in a DOM: echo built, emphasis applied,
   * down cue only when choices are below the fold, cancel cleans. */
  {
    const dom = new JSDOM('<!DOCTYPE html><body>' +
      '<header class="eqbar"><div class="equation"><span id="eq-q">73</span></div></header>' +
      '<div id="celebrate-banner"><button id="new-mystery">New</button></div>' +
      '<section class="quantities"><div class="side done"><div class="bignum">73</div></div></section>' +
      '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol></svg></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    activeVt = installVirtualTime(w);
    w.eval(read('little-treasures.js'));
    w.eval(read('theme-bundle-cars.js'));
    w.eval(read('theme-bundle-mermaids.js'));
    w.eval(read('theme-bundle-shared.js'));
    w.eval(read('theme-runtime.js'));
    w.eval(read('quest-celebration.js'));
    const QC = w.QuestCelebration;
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      reducedMotion: () => false, seed: 42 });
    controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve(),
      math: { a: 47, b: 26, op: '+', answer: 73 } });
    await sleep(420);
    const echo = d.querySelector('.qc-math-echo');
    assert(echo, 'math echo built into the banner');
    assert(!echo.textContent.includes('='), 'badges carry no duplicate equation');
    assert(echo.closest('.eqbar'), 'badges sit in the equation card');
    assert.equal(echo.querySelectorAll('.qc-echo-tile').length, 6, 'echo tiles present');
    assert(d.querySelector('#eq-q').classList.contains('math-emphasis'),
      'answer numeral emphasized with the performance');
    assert(d.querySelector('.side.done .bignum').classList.contains('math-emphasis'),
      'completed board number emphasized');
    assert(d.querySelector('.qc-stage.qc-playing'), 'performance playing');
    controller.cancel();
    assert(!d.querySelector('.qc-math-echo'), 'cancel removes echo');
    assert(!d.querySelector('.qc-down-cue'), 'cancel removes down cue');
    assert(!d.querySelector('.math-emphasis'), 'cancel removes emphasis');
    assert(!d.body.classList.contains('qc-board-partial'), 'cancel clears framing class');
    w.close();
  }


  /* ---- pattern-discovery stage + individual stamp medallion ---- */
  {
    const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
      '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
      '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    activeVt = installVirtualTime(w);
    w.eval(read('little-treasures.js'));
    w.eval(read('theme-bundle-cars.js'));
    w.eval(read('theme-bundle-mermaids.js'));
    w.eval(read('theme-bundle-shared.js'));
    w.eval(read('theme-runtime.js'));
    w.eval(read('quest-celebration.js'));
    const QC = w.QuestCelebration;
    /* Discovery: two earned units, no ghost, no plus, no rosette,
     * the forming stamp in its medallion. */
    const discovery = QC.buildPatternStage(d,
      { stamp: 'regroup', discovery: { core: ['star', 'regroup'] } }, {});
    assert.equal(discovery.dataset.patternPhase, 'discovery');
    assert.equal(discovery.dataset.cells, '4');
    assert.equal(discovery.dataset.achievementStamp, 'regroup');
    assert.equal(discovery.querySelectorAll('.qc-pattern-unit').length, 2,
      'discovery dances exactly two units');
    assert.equal(discovery.querySelectorAll('.qc-pattern-ghost').length, 0,
      'discovery has no ghost examples');
    assert.equal(discovery.querySelectorAll('.qc-pattern-plus').length, 0,
      'discovery has no plus');
    assert.equal(discovery.querySelectorAll('.qc-pattern-rosette').length, 0,
      'discovery earns no rosette');
    assert.deepEqual(
      [...discovery.querySelectorAll('.qc-pattern-token')].map(t => t.dataset.stamp),
      ['star', 'regroup', 'star', 'regroup']);
    const medallion = discovery.querySelector(
      '.qc-achievement-stamp[data-stamp="regroup"]');
    assert(medallion, 'forming stamp rides in the medallion');
    assert(medallion.querySelector('use[href="#lt-victories-regroup"]'),
      'medallion is the supplied stamp artwork');
    /* Completion keeps three units + rosette and gains the medallion. */
    const completion = QC.buildPatternStage(d,
      { stamp: 'star',
        completion: { core: ['star', 'regroup'], kind: 'invitation' } }, {});
    assert.equal(completion.dataset.patternPhase, 'completion');
    assert.equal(completion.dataset.cells, '7');
    assert.equal(completion.querySelectorAll('.qc-pattern-unit').length, 3);
    assert.equal(completion.querySelectorAll('.qc-pattern-ghost').length, 2);
    assert.equal(completion.querySelectorAll('.qc-pattern-plus').length, 1);
    assert.equal(completion.querySelectorAll('.qc-pattern-rosette').length, 1);
    assert(completion.querySelector('.qc-achievement-stamp[data-stamp="star"]'),
      'completing stamp rides in the medallion');
    /* Shrink steps: core-6 discovery (12 cells) and completion
     * (19 cells) carry their step classes. */
    const core6 = ['star', 'regroup', 'chest', 'star', 'regroup', 'star'];
    const bigDiscovery = QC.buildPatternStage(d,
      { stamp: 'star', discovery: { core: core6 } }, {});
    assert.equal(bigDiscovery.dataset.cells, '12');
    assert(bigDiscovery.classList.contains('qc-pattern-cells-9'));
    const bigCompletion = QC.buildPatternStage(d,
      { stamp: 'star', completion: { core: core6, kind: 'discovery' } }, {});
    assert.equal(bigCompletion.dataset.cells, '19');
    assert(bigCompletion.classList.contains('qc-pattern-cells-13'));
    const css = read('quest-celebration.css');
    assert(css.includes('.qc-pattern-stage:has(.qc-achievement-stamp) .qc-pattern-units'),
      'units shift right beside the medallion');
    assert(css.includes('.qc-pattern-cells-9 .qc-pattern-token') &&
      css.includes('.qc-pattern-cells-13 .qc-pattern-token'),
      'two shrink steps for wide patterns');
    assert(css.includes('.qc-stage.qc-still .qc-achievement-stamp'),
      'still stage holds the medallion without animation');
    /* Denomination badge colour encodes place value (size encodes
     * denomination within the place): 1/5 ones, 10/50 tens,
     * 100 hundreds — matching the equation digit colours. */
    assert(/\.qc-echo-tile \{[^}]*background: var\(--ones\)/.test(css),
      '1 badge uses the ones colour');
    assert(css.includes('.qc-echo-5 { background: var(--ones);'),
      '5 badge shares the ones colour');
    assert(css.includes('.qc-echo-10 { background: var(--tens);'),
      '10 badge uses the tens colour');
    assert(css.includes('.qc-echo-50 { background: var(--tens);'),
      '50 badge shares the tens colour');
    assert(css.includes('.qc-echo-100 { background: var(--huns);'),
      '100 badge gets the hundreds colour');

    /* Muted + reduced discovery: gentle/magical motif even when
     * triumphant was requested, still stage, theme switch keeps
     * the pattern, done resolves. */
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => false, audioContext: () => ctx,
      reducedMotion: () => true, seed: 11 });
    const comp = controller.present({ kind: 'ordinary', theme: 'cars',
      ready: Promise.resolve(), personality: 'triumphant',
      achievement: { stamp: 'regroup',
        discovery: { core: ['star', 'regroup'] } } });
    assert(comp && comp.pattern && comp.phase === 'discovery',
      'discovery returns a pattern performance');
    assert(['magical', 'gentle'].includes(comp.personality),
      'discovery motif is magical/gentle, ignoring triumphant: ' +
      comp.personality);
    const stage = d.querySelector('.qc-stage.qc-pattern-stage');
    assert(stage && stage.classList.contains('qc-still'),
      'reduced motion discovery is still');
    assert(!stage.querySelector('.qc-actor'), 'no competing actor');
    assert(stage.querySelector('.qc-achievement-stamp[data-stamp="regroup"]'));
    await sleep(300);
    assert(stage.classList.contains('qc-playing'),
      'muted/reduced discovery still performs');
    assert.equal(ctx.made.length, 0, 'muted discovery schedules no audio');
    controller.themeChanged('mermaids');
    assert(d.querySelector('.qc-stage.qc-pattern-stage.qc-still'),
      'theme switch keeps the discovery stage still');
    assert.equal(d.querySelectorAll('.qc-pattern-unit').length, 2,
      'theme switch keeps the two discovered units');
    await settle(controller.done());
    controller.cancel();
    w.close();
  }
  {
    /* presentRequired waits for the discovery beat (medallion is
     * required art) and its fallback names the discovery. In
     * jsdom the stage has no layout height, so the visible-beat
     * check falls back — after the stage starts, never instantly. */
    const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
      '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol></svg></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    activeVt = installVirtualTime(w);
    // jsdom documents are hidden/prerender by default; with real
    // timers this block's foreground wait never resolved and the
    // process exited 0 silently, skipping every assertion below.
    // A visible document lets the fallback beat complete for real.
    Object.defineProperty(d, 'hidden', { value: false });
    w.eval(read('little-treasures.js'));
    w.eval(read('theme-bundle-cars.js'));
    w.eval(read('theme-bundle-mermaids.js'));
    w.eval(read('theme-bundle-shared.js'));
    w.eval(read('theme-runtime.js'));
    w.eval(read('quest-celebration.js'));
    const QC = w.QuestCelebration;
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => false, audioContext: () => fakeCtx(),
      reducedMotion: () => true, seed: 5 });
    let acknowledged = null;
    const { value: status, elapsed } = await settle(controller.presentRequired({
      kind: 'ordinary', theme: 'cars', ready: Promise.resolve(),
      achievement: { stamp: 'regroup',
        discovery: { core: ['star', 'regroup'] } }
    }, s => { acknowledged = s; }));
    assert.equal(status, 'fallback', 'layout-less stage falls back');
    assert.equal(acknowledged, 'fallback');
    assert(elapsed >= 500 && elapsed < 5000,
      'presentRequired waits for the discovery beat (stage start + ' +
      '500ms foreground hold), not instantly and not by timeout: ' +
      elapsed + ' virtual ms');
    const fallback = d.querySelector('.qc-static-fallback');
    const fbLabel = fallback && fallback.querySelector('.qc-fallback-label');
    assert(fbLabel && fbLabel.textContent.startsWith('Pattern discovered!'),
      'reserve fallback names the discovery for screen readers only');
    assert.equal(fallback.textContent.replace(fbLabel.textContent, '')
      .replace('+', '').trim(), '',
      'reserve fallback shows no visible prose (the + symbol aside)');
    assert(!fallback.textContent.includes('complete'),
      'discovery fallback never claims completion');
    controller.cancel();
    w.close();
  }

  /* ---- wiring: both quests share the module and lifecycle ---- */
  for (const game of ['addition', 'cancellation']) {
    const html = read(game + '-quest.html');
    assert(html.includes('quest-celebration.css'), game + ' loads celebration css');
    assert(html.includes('quest-celebration.js'), game + ' loads celebration js');
    assert(html.indexOf('quest-celebration.js') < html.indexOf(game + '-quest.js'),
      game + ' celebration loads before the quest');
    const js = read(game + '-quest.js');
    const ws = read('win-sequence.js');
    assert(js.includes('QuestCelebration.createController'), game + ' creates controller');
    assert(js.includes("lifeMark('narration')"), game + ' narration beat');
    // Narration/accounting finish before music: the celebration's
    // ready promise is the win presentation (which narrates first).
    // (presentCommitted lives in the shared win-sequence.js since
    // the 2026-12-24 extraction; the controller binds it from
    // WinSequence.)
    assert(ws.includes('deps.powerTen().presentWin(win, deps.eqQ())') &&
      js.includes('var presentCommitted = winSeq.presentCommitted;'),
      game + ' celebration ready is gated on the win presentation');
    assert(ws.includes('celebration.present(info)') &&
      js.includes('var presentRequired = winSeq.presentRequired;'),
      game + ' presents performance');
    assert(js.includes('math: { a: solution.a'), game + ' passes math context');
    assert(!js.includes('celebration && !(prediction && prediction.super)'),
      game + ' Super still reaches the seasonal slot');
    assert(ws.includes('async function narrateVictory') &&
      js.includes('var narrateVictory = winSeq.narrateVictory;'),
      game + ' async narration helper returns a promise');
    assert(js.includes('celebration.cancel()'), game + ' cancels on new problem');
    assert(js.includes('audioContext: function () { return ensureAudioCtx(); }'),
      game + ' shares its audio context');
    assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(
      read('quest-celebration.js').replace(/\/\*[\s\S]*?\*\//g, '')),
      'no native emoji in celebration code');
  }
  /* The pattern and banner have explicit homes on both pages. */
  for (const game of ['addition', 'cancellation']) {
    const layout = new JSDOM(read(game + '-quest.html'));
    const d = layout.window.document;
    const strip = d.querySelector('#quest-pattern-strip');
    const home = d.querySelector('[data-quest-banner-home]');
    assert(strip.matches('.journey-region > .pattern-strip[hidden]'));
    assert(home.contains(d.querySelector('#celebrate-banner')));
    assert(!home.contains(strip), 'the pattern stays outside the celebration home');
    assert(strip.compareDocumentPosition(d.querySelector('.eqbar')) &
      layout.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'pattern strip above the equation, never between equation and moves');
    assert(home.compareDocumentPosition(d.querySelector('.eqbar')) &
      layout.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'celebration home above the equation');
    assert(strip.compareDocumentPosition(d.querySelector('#choice-row')) &
      layout.window.Node.DOCUMENT_POSITION_FOLLOWING);
    layout.window.close();
  }
  const garageCss = read('cancellation-quest.css');
  assert.doesNotMatch(garageCss, /\.garage-controls/,
    'no reserved replacement row: banner lives in the journey region');
  /* Power completion is awaited; tones share the quest context. */
  const power = read('power-of-ten.js');
  assert(power.includes('await hooks.finished()'), 'power completion awaited');
  assert(power.includes('sharedAudioCtx'), 'power tones share quest context');
  assert(power.includes('return presentationDone'),
    'presentWin returns presentation promise for sequencing');
  /* Holiday layer defers to the lifecycle on quest pages. */
  const holiday = read('holiday-engine.js');
  assert(holiday.includes('setSeasonalAccent'), 'season registers as accent');
  assert(holiday.includes('isQuestPage()'), 'holiday knows quest pages');
  /* Preview fixture enumerates every composition. */
  const preview = read('quest-celebration-preview.html');
  assert(preview.includes('allCompositions()'), 'preview enumerates catalog');
  assert(preview.includes('quest-celebration.js'), 'preview loads module');
  /* The fixture's answered-band cells wear the cq-num classes,
   * whose one home is answer-band.css since the answered-band
   * build moved them out of count-quest.css: the page must load
   * that sheet or its lines render black and its stations
   * unstyled (the train-10/11 silo miss, 2027-01-02). */
  assert(preview.includes('answer-band.css'),
    'preview loads the band sheet its band cells wear');

  assert(read('addition-quest.js').includes(
    "celebrateBanner.classList.contains('show')) return;"),
    'caption clearance never yanks the completion composition');
  console.log('Quest celebration passed: ' + combos.length +
    ' compositions, 12 actors/dances/motifs, deterministic variety, ' +
    'audio cancellation, lifecycle, controller, wiring.');
})().catch(e => { console.error(e); process.exitCode = 1; });
