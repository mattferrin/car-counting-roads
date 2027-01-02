'use strict';
/* Celebration reliability: fault injection across the shared
 * fallback, the celebration controller, the registry and the
 * quest/power wiring.
 *
 * Invariant under test: every completed exercise or earned
 * milestone produces a polished illustrated celebration,
 * animated unless reduced motion is requested; sound is an
 * enhancement, never a prerequisite. Fallbacks are illustrated
 * and truthful (exact stamp, exact pattern sequence, discovery
 * vs completion), never text-only, emoji or blank, and their
 * receipts are cancellation-safe.
 *
 * Run: NODE_PATH=/tmp/jsdom-deps/node_modules \
 *   node celebration-reliability.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const { installVirtualTime } = require('./quest-test-harness.cjs');

let activeVt = null, onAdvance = null;
const sleep = async ms => {
  for (let left = ms; left > 0; left -= 50) {
    const step = Math.min(50, left);
    if (onAdvance) onAdvance(step);
    await activeVt.advance(step);
  }
};
async function settle(promise, limit) {
  let done = false, value;
  promise.then(v => { done = true; value = v; });
  for (let elapsed = 0; elapsed < (limit || 120000); elapsed += 50) {
    if (done) return { value, elapsed };
    await sleep(50);
  }
  throw new Error('promise did not settle in virtual time');
}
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
function bootQC(extraScripts) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  activeVt = installVirtualTime(w);
  onAdvance = null;
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  w.eval(read('little-treasures.js'));
  for (const f of extraScripts || []) w.eval(read(f));
  w.eval(read('theme-bundle-cars.js'));
  w.eval(read('theme-bundle-mermaids.js'));
  w.eval(read('theme-bundle-shared.js'));
  w.eval(read('theme-runtime.js'));
  w.eval(read('quest-celebration.js'));
  return { w, d, QC: w.QuestCelebration };
}

(async () => {
  /* ---- A. the shared fallback, standalone ----
   * No LittleTreasures, no QuestCelebration in this window:
   * the fallback must still render real artwork. */
  {
    const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner">' +
      '<div class="victory-shelf"></div></div></body>',
      { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    Object.defineProperty(d, 'hidden', { value: false, configurable: true });
    w.eval(read('celebration-fallback.js'));
    const FB = w.CelebrationFallback;
    assert(FB, 'fallback module loads standalone');
    assert(!w.LittleTreasures && !w.QuestCelebration,
      'standalone window has no sprite registry or controller');

    /* Artwork fidelity: every stamp's inlined body is the
     * canonical Little Treasures file, byte for byte. */
    for (const stamp of ['star', 'regroup', 'hundred', 'power',
        'transfer', 'chest', 'shell', 'pattern']) {
      const src = read('art/little-treasures/victories/' + stamp + '.svg');
      const body = src.replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      assert.equal(FB.ART[stamp].body, body,
        stamp + ' fallback art is the canonical artwork');
    }

    const banner = d.getElementById('celebrate-banner');
    /* Exact earned stamp, illustrated, no <use> dependency. */
    const el = FB.build(d, { achievement: { stamp: 'regroup' }, theme: 'cars' });
    assert(el.classList.contains('qc-fallback-celebration'));
    assert(!el.classList.contains('qc-fallback-still'), 'animated by default');
    const stampEl = el.querySelector('.qc-fallback-stamp[data-stamp="regroup"]');
    assert(stampEl, 'fallback carries the exact stamp');
    assert(stampEl.querySelector('svg path'), 'stamp art is real drawing markup');
    assert(!el.querySelector('use'), 'fallback art never references a sprite');
    const srLabel = el.querySelector('.qc-fallback-label');
    assert(srLabel && srLabel.textContent === 'You earned a regroup stamp!',
      'fallback label names the earned stamp for screen readers');
    assert.equal(el.textContent.replace(srLabel.textContent, '').trim(), '',
      'fallback shows no visible text besides the screen-reader label');
    /* Reduced motion / still variant keeps the illustration. */
    const still = FB.build(d, { achievement: { stamp: 'regroup' }, still: true });
    assert(still.classList.contains('qc-fallback-still'));
    assert(still.querySelector('.qc-fallback-stamp svg path'),
      'still fallback is still illustrated');

    /* Pattern discovery: exact sequence, two units, no rosette. */
    const disc = FB.build(d, { achievement: { stamp: 'star',
      discovery: { core: ['star', 'regroup'] } } });
    assert.equal(disc.dataset.patternPhase, 'discovery');
    assert.deepEqual([...disc.querySelectorAll('.qc-fallback-token')]
      .map(t => t.dataset.stamp), ['star', 'regroup', 'star', 'regroup'],
      'discovery fallback preserves the exact sequence, twice');
    assert(!disc.querySelector('.qc-fallback-plus'), 'discovery has no completion rosette');
    assert.equal(disc.querySelector('.qc-fallback-label').textContent,
      'Pattern discovered!', 'discovery label is screen-reader-only text');
    assert.equal(disc.textContent
      .replace(disc.querySelector('.qc-fallback-label').textContent, '')
      .replace('+', '').trim(), '',
      'discovery fallback shows no visible prose (the + symbol aside)');
    assert(!disc.textContent.includes('complete'), 'discovery never claims completion');
    /* Pattern completion: three units plus the rosette. */
    const comp = FB.build(d, { achievement: { stamp: 'regroup',
      completion: { core: ['regroup', 'star'], kind: 'generated' } } });
    assert.equal(comp.dataset.patternPhase, 'completion');
    assert.deepEqual([...comp.querySelectorAll('.qc-fallback-token')]
      .map(t => t.dataset.stamp),
      ['regroup', 'star', 'regroup', 'star', 'regroup', 'star', 'pattern'],
      'completion fallback preserves the sequence, thrice, plus rosette');
    assert.equal(comp.querySelector('.qc-fallback-label').textContent,
      'Pattern complete!', 'completion label is screen-reader-only text');
    assert.equal(comp.textContent
      .replace(comp.querySelector('.qc-fallback-label').textContent, '')
      .replace('+', '').trim(), '',
      'completion fallback shows no visible prose (the + symbol aside)');
    /* No achievement: neutral artwork, no fabricated stamp. */
    const neutral = FB.build(d, {});
    assert.equal(neutral.dataset.achievementStamp, '');
    assert(neutral.querySelector('.qc-fallback-neutral svg path'),
      'neutral fallback is illustrated');
    assert(!/You earned a/.test(neutral.textContent),
      'neutral fallback fabricates no reward');
    assert.equal(neutral.querySelector('.qc-fallback-label').textContent,
      'You did it!', 'neutral label is screen-reader-only text');

    /* Sink resolution (Phase B): a hostile stamp/core string is
     * resolved through STAMP_ART at the sink — it cannot break out
     * of a data-stamp attribute, inject markup, or be named in the
     * label; legitimate values render exactly as before (above). */
    const hostile = 'x"><svg onload="alert(1)">';
    const hostileEl = FB.build(d, { achievement: { stamp: hostile } });
    assert(!hostileEl.innerHTML.includes(hostile),
      'hostile stamp never reaches the fallback markup');
    assert(!hostileEl.querySelector('svg[onload]'),
      'hostile stamp injects no element');
    assert.equal(hostileEl.dataset.achievementStamp, '',
      'unknown stamp names nothing in the dataset');
    assert.equal(hostileEl.querySelector('.qc-fallback-label').textContent,
      'You did it!', 'unknown stamp falls back to the neutral label');
    const hostileCore = FB.build(d, { achievement: { stamp: 'chest',
      discovery: { core: ['star', hostile, 'chest'] } } });
    assert(!hostileCore.innerHTML.includes(hostile),
      'hostile core entry never reaches the fallback markup');
    assert.deepEqual([...hostileCore.querySelectorAll('.qc-fallback-token')]
      .map(t => t.dataset.stamp), ['star', 'chest', 'star', 'chest'],
      'unknown core entries are dropped, known ones preserved in order');
    assert.equal(hostileCore.dataset.achievementCore, 'star,chest',
      'dataset core carries only resolved entries');
    assert.equal(FB.resolveStamp(hostile), 'star',
      'resolveStamp maps an unknown stamp to star');
    assert.deepEqual(FB.resolveCore(['star', hostile, 'power']),
      ['star', 'power'], 'resolveCore drops unknown entries only');

    /* present(): foreground beat, then the receipt. */
    const handle = FB.present(d, { banner,
      before: banner.querySelector('.victory-shelf'),
      achievement: { stamp: 'chest' } });
    assert.equal(handle.element.parentNode, banner, 'fallback inserted in the banner');
    assert.equal(banner.querySelector('.victory-shelf').previousElementSibling,
      handle.element, 'fallback sits in the established celebration location');
    const status = await handle.promise;
    assert.equal(status, 'fallback', 'present resolves after its beat');
    /* cancel(): element, timer and listener are released and
     * the receipt resolves 'cancelled', never 'fallback'. */
    const h2 = FB.present(d, { banner, achievement: { stamp: 'star' }, holdMs: 400 });
    h2.cancel();
    assert.equal(await h2.promise, 'cancelled');
    assert(!h2.element.parentNode, 'cancelled fallback leaves no overlay');
    await new Promise(r => setTimeout(r, 500));
    assert(!d.querySelector('[data-fallback-celebration="true"]:not(.qc-fallback-celebration)'),
      'no stray fallback nodes');
    assert.equal(d.querySelectorAll('.qc-fallback-celebration').length, 1,
      'only the completed fallback remains');
    /* Hidden document: no receipt until the beat is seen. */
    Object.defineProperty(d, 'hidden', { value: true, configurable: true });
    const h3 = FB.present(d, { banner, achievement: { stamp: 'star' }, holdMs: 60 });
    let h3Status = null;
    h3.promise.then(s => { h3Status = s; });
    await new Promise(r => setTimeout(r, 250));
    assert.equal(h3Status, null, 'no receipt while the page is hidden');
    Object.defineProperty(d, 'hidden', { value: false, configurable: true });
    d.dispatchEvent(new w.Event('visibilitychange'));
    assert.equal(await h3.promise, 'fallback', 'receipt after the foreground beat');
    w.close();
  }

  /* ---- B1. a missing decorative prop does NOT invalidate ----
   * The first cars composition is truck + speed-puff; removing
   * only the puff's symbol must not force the fallback: the
   * performance still plays (motif scheduled) and the required
   * receipt arrives only after the full performance, not at
   * the instant-fallback timing. */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    d.getElementById('lt-worlds-speed-puff').remove();
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      reducedMotion: () => false, seed: 42 });
    let ack = null;
    let sawPlaying = false;
    const pending = controller.presentRequired(
      { kind: 'ordinary', theme: 'cars', ready: Promise.resolve() },
      s => { ack = s; });
    let status = null;
    pending.then(s => { status = s; });
    for (let t = 0; t < 9000 && status === null; t += 50) {
      await sleep(50);
      const live = d.querySelector('.qc-stage.qc-playing:not(.qc-fallback-celebration)');
      if (live) sawPlaying = true;
    }
    assert.equal(status, 'fallback', 'jsdom layout still ends in the fallback beat');
    assert.equal(ack, 'fallback');
    assert(sawPlaying,
      'missing decorative prop did not short-circuit the performance');
    assert(ctx.made.length >= 8, 'the motif still played before the fallback');
    const fb = d.querySelector('.qc-fallback-celebration');
    assert(fb && fb.querySelector('svg path'), 'fallback beat is illustrated');
    controller.cancel();
    w.close();
  }

  /* ---- B2. a missing primary symbol is repaired in place ----
   * The truck's #car-gold symbol is gone: the normal stage
   * still performs, with the self-contained star artwork as
   * its actor, instead of a blank stage or a lost celebration. */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    d.getElementById('car-gold').remove();
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      reducedMotion: () => false, seed: 42 });
    const pending = controller.presentRequired(
      { kind: 'ordinary', theme: 'cars', ready: Promise.resolve() },
      () => {});
    /* Poll the live stage: in jsdom the layout-less stage hands
     * over to the fallback beat once it plays, so capture the
     * actor as the performance runs. */
    let repaired = false, sawNormalStage = false;
    for (let t = 0; t < 2000 && !repaired; t += 50) {
      await sleep(50);
      const stage = d.querySelector('.qc-stage:not(.qc-fallback-celebration)');
      if (!stage) continue;
      sawNormalStage = true;
      const inner = stage.querySelector('.qc-actor-inner');
      if (inner && inner.querySelector('svg') && !inner.querySelector('use') &&
          !inner.innerHTML.includes('car-gold')) repaired = true;
    }
    assert(sawNormalStage, 'normal stage is used whenever possible');
    assert(repaired, 'repaired actor has self-contained artwork, broken reference gone');
    await settle(pending);
    controller.cancel();
    w.close();
  }

  /* ---- B3. a missing pattern symbol falls back, truthfully ----
   * Pattern tokens are the achievement itself: with the
   * regroup symbol missing, the receipt is the illustrated
   * fallback with the exact stamp and sequence — promptly,
   * not after the doomed stage's full duration. */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    d.getElementById('lt-victories-regroup').remove();
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => false, audioContext: () => ctx,
      reducedMotion: () => true, seed: 5 });
    const acks = [];
    const { value: status, elapsed } = await settle(controller.presentRequired(
      { kind: 'ordinary', theme: 'cars', ready: Promise.resolve(),
        achievement: { stamp: 'regroup',
          discovery: { core: ['star', 'regroup'] } } },
      s => acks.push(s)));
    assert.equal(status, 'fallback');
    assert.deepEqual(acks, ['fallback'], 'exactly one receipt');
    assert(elapsed < 1500, 'missing pattern art falls back promptly: ' + elapsed);
    const fb = d.querySelector('.qc-fallback-celebration');
    assert.equal(fb.dataset.patternPhase, 'discovery');
    assert.deepEqual([...fb.querySelectorAll('.qc-fallback-token')]
      .map(t => t.dataset.stamp), ['star', 'regroup', 'star', 'regroup']);
    const medallion = fb.querySelector('.qc-fallback-stamp[data-stamp="regroup"]');
    assert(medallion && medallion.querySelector('svg path'),
      'fallback medallion is the exact stamp artwork');
    assert(!fb.querySelector('use'), 'fallback references no sprite');
    controller.cancel();
    assert(!d.querySelector('.qc-fallback-celebration'),
      'cancel removes the fallback stage');
    w.close();
  }

  /* ---- B4. stalled or rejected audio never stalls the visual ---- */
  for (const mode of ['stalled', 'rejected']) {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    const ctx = fakeCtx('suspended');
    ctx.resume = () => mode === 'stalled'
      ? new Promise(() => {}) : Promise.reject(new Error('no audio'));
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      unlock: () => mode === 'stalled'
        ? new Promise(() => {}) : Promise.reject(new Error('no unlock')),
      reducedMotion: () => false, seed: 42 });
    controller.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    await sleep(1600);
    const stage = d.querySelector('.qc-stage');
    assert(stage && stage.classList.contains('qc-playing'),
      mode + ' audio: the dance still starts');
    assert.equal(ctx.made.length, 0, mode + ' audio: nothing scheduled late');
    const { value } = await settle(controller.done(), 9000);
    assert.equal(value, 'finished', mode + ' audio: performance completes in bounded time');
    controller.cancel();
    w.close();
  }

  /* ---- B5. an unavailable seasonal soundtrack is not waited out ---- */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    const ctx = fakeCtx('suspended');
    ctx.resume = () => new Promise(() => {});
    QC.setSeasonalAccent({ name: 'test', icons: [],
      notes: Array.from({ length: 24 }, () => 440), stepMs: 500 });
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      reducedMotion: () => false, seed: 42 });
    controller.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    const { value, elapsed } = await settle(controller.done(), 30000);
    assert.equal(value, 'finished');
    assert(elapsed < 9000,
      'done() does not wait out the unavailable 12s soundtrack: ' + elapsed);
    QC.setSeasonalAccent(null);
    controller.cancel();
    w.close();
  }
  /* Missing seasonal assets never compromise the ordinary beat. */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    QC.setSeasonalAccent({ name: 'test',
      icons: ['holidays/christmas/nonexistent'], notes: [] });
    const ctx = fakeCtx();
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => true, audioContext: () => ctx,
      reducedMotion: () => false, seed: 42 });
    controller.present({ kind: 'ordinary', theme: 'cars', ready: Promise.resolve() });
    await sleep(500);
    const stage = d.querySelector('.qc-stage');
    assert(stage && stage.classList.contains('qc-playing'),
      'ordinary celebration plays with seasonal assets missing');
    const { value } = await settle(controller.done(), 9000);
    assert.equal(value, 'finished');
    QC.setSeasonalAccent(null);
    controller.cancel();
    w.close();
  }

  /* ---- B6. cancelling during the fallback beat: no receipt ---- */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => false, audioContext: () => fakeCtx(),
      reducedMotion: () => true, seed: 5 });
    const acks = [];
    const pending = controller.presentRequired(
      { fallback: true, kind: 'ordinary', theme: 'cars',
        achievement: { stamp: 'chest' } },
      s => acks.push(s));
    await sleep(120);
    assert(d.querySelector('.qc-fallback-celebration'),
      'fallback beat is showing');
    controller.cancel();
    const { value } = await settle(pending);
    assert.equal(value, 'cancelled', 'a superseded fallback acknowledges nothing');
    assert.deepEqual(acks, [], 'no premature or duplicate receipt');
    assert(!d.querySelector('.qc-fallback-celebration'),
      'cancelled fallback leaves no stale overlay');
    await sleep(800);
    assert.deepEqual(acks, [], 'no late receipt after cancellation');
    w.close();
  }

  /* ---- B7. the fallback receipt lands exactly once ---- */
  {
    const { w, d, QC } = bootQC(['celebration-fallback.js']);
    const controller = QC.createController({
      banner: d.getElementById('celebrate-banner'),
      soundOn: () => false, audioContext: () => fakeCtx(),
      reducedMotion: () => false, seed: 5 });
    const acks = [];
    const { value: status } = await settle(controller.presentRequired(
      { fallback: true, kind: 'super', theme: 'mermaids',
        achievement: { stamp: 'power' } },
      s => acks.push(s)));
    assert.equal(status, 'fallback');
    assert.deepEqual(acks, ['fallback'], 'exactly one fallback receipt');
    const fb = d.querySelector('.qc-fallback-celebration');
    assert(fb.classList.contains('qc-theme-mermaids'), 'fallback keeps the theme');
    const stampEl = fb.querySelector('.qc-fallback-stamp[data-stamp="power"]');
    assert(stampEl && stampEl.querySelector('svg path'),
      'fallback shows the exact earned stamp artwork');
    controller.cancel();
    assert.deepEqual(acks, ['fallback'], 'cancel after the receipt adds none');
    w.close();
  }

  /* ---- B8. reserve fallback: one source, resolved sink ----
   * With the canonical module loaded, the controller's reserve
   * builder delegates to it (no reserve marker, canonical label).
   * Without it, the reserve body runs — and resolves stamps/core
   * through its own FALLBACK_ART lookup the same way. */
  {
    const withFB = bootQC(['celebration-fallback.js']);
    const delegated = withFB.QC.buildFallback(withFB.d,
      { achievement: { stamp: 'chest' } });
    assert(!delegated.dataset.fallbackReserve,
      'reserve delegates to the canonical builder when it loaded');
    assert.equal(delegated.dataset.achievementStamp, 'chest',
      'delegated stage carries the exact stamp');
    withFB.w.close();

    const { w, d, QC } = bootQC([]);
    assert(!w.CelebrationFallback, 'reserve window has no canonical module');
    const legit = QC.buildFallback(d, { achievement: { stamp: 'chest' } });
    assert.equal(legit.dataset.fallbackReserve, 'true',
      'reserve body marks its own stages');
    assert(legit.querySelector('.qc-fallback-stamp[data-stamp="chest"] svg path'),
      'reserve renders the exact legit stamp');
    assert.equal(legit.querySelector('.qc-fallback-label').textContent,
      'You earned a chest stamp!', 'reserve label names the legit stamp');
    const hostile = 'x"><svg onload="alert(1)">';
    const hostileEl = QC.buildFallback(d, { achievement: { stamp: hostile } });
    assert(!hostileEl.innerHTML.includes(hostile),
      'hostile stamp never reaches the reserve markup');
    assert(!hostileEl.querySelector('svg[onload]'),
      'hostile stamp injects no element into the reserve stage');
    assert.equal(hostileEl.dataset.achievementStamp, '',
      'reserve names no unknown stamp in the dataset');
    assert.equal(hostileEl.querySelector('.qc-fallback-label').textContent,
      'You did it!', 'reserve falls back to the neutral label');
    const hostileCore = QC.buildFallback(d, { achievement: {
      stamp: 'chest', discovery: { core: ['star', hostile, 'chest'] } } });
    assert(!hostileCore.innerHTML.includes(hostile),
      'hostile core entry never reaches the reserve markup');
    assert.deepEqual([...hostileCore.querySelectorAll('.qc-fallback-token')]
      .map(t => t.dataset.stamp), ['star', 'chest', 'star', 'chest'],
      'reserve drops unknown core entries, keeps known ones in order');
    assert.equal(hostileCore.querySelector('.qc-fallback-label').textContent,
      'Pattern discovered! star · chest',
      'reserve label spells out only the resolved core');
    w.close();
  }

  /* ---- C. registry membership vs actual availability ---- */
  {
    const dom = new JSDOM('<!DOCTYPE html><body></body>',
      { url: 'https://example.test/test/', runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    w.eval(read('little-treasures-registry.js'));
    const LT = w.LittleTreasures;
    LT.register('quest', '<svg><symbol id="lt-victories-star" viewBox="0 0 64 64"></symbol></svg>',
      ['victories/star']);
    assert(LT.has('victories/star'), 'registered name is a member');
    assert(LT.available('victories/star'), 'injected symbol is available');
    d.getElementById('lt-sprite-quest').remove();
    assert(LT.has('victories/star'), 'membership survives sprite loss');
    assert(!LT.available('victories/star'),
      'a missing sprite is not available, whatever the registry says');
    w.close();
  }

  /* ---- D. wiring: one shared fallback, no duplicated text ---- */
  for (const game of ['addition', 'cancellation']) {
    const js = read(game + '-quest.js');
    /* The missing-controller path lives in the shared
     * win-sequence.js since the 2026-12-24 extraction; the
     * controller binds it from WinSequence. */
    assert(read('win-sequence.js').includes('CelebrationFallback') &&
      js.includes('var presentRequired = winSeq.presentRequired;'),
      game + ' missing-controller path uses the shared fallback');
    assert(js.includes('cancelFallbackCelebration'),
      game + ' binds the fallback to the exercise lifecycle');
    assert(!js.includes("el('div', 'qc-stage qc-static-fallback'"),
      game + ' duplicated text fallback is removed');
    assert(!js.includes("'You earned a ' + info.achievement"),
      game + ' no longer fabricates its own fallback label');
    /* Nonverbal celebrations: no visible celebratory prose in
     * either quest — the final banner cheer is never filled,
     * the Super caption is spoken-only, the instant Super pop
     * carries its word in a screen-reader-only span, and the
     * pattern continuation headline is gone. */
    assert(!js.includes("cheerEl.textContent = prediction"),
      game + ' final banner never fills the cheer with SUPER!');
    assert(js.includes("text: 'SUPER!', spokenOnly: true"),
      game + ' Super caption is spoken-only, never visible');
    assert(read('quest-chest.js').includes('guess-cheer-sr'),
      game + ' instant Super pop keeps SUPER! screen-reader-only (single-source in quest-chest.js, slice 7)');
    assert(!js.includes("'You discovered a pattern!'") &&
      !js.includes("'You completed the pattern!'"),
      game + ' pattern continuation shows no visible headline');
    const html = read(game + '-quest.html');
    assert(html.indexOf('celebration-fallback.js') !== -1 &&
      html.indexOf('celebration-fallback.js') < html.indexOf('power-of-ten.js') &&
      html.indexOf('celebration-fallback.js') < html.indexOf('quest-celebration.js') &&
      html.indexOf('celebration-fallback.js') < html.indexOf(game + '-quest.js'),
      game + ' loads the shared fallback before every consumer');
  }
  const power = read('power-of-ten.js');
  assert(!power.includes('STAMP_GLYPHS'), 'emoji glyph fallback is gone');
  assert(!/\\ud83|\\u2605|\\u26a1|\\u273f/.test(power),
    'no emoji/star glyph escapes remain in power stamps');
  assert(power.includes('CelebrationFallback') && power.includes('FALLBACK_STAMP_SVG'),
    'power stamps fall back to illustrated artwork');
  assert(power.includes('doc.getElementById(symbolId)'),
    'power validates actual symbols, not registry membership');
  const css = read('quest-celebration.css');
  assert(css.includes('.qc-fallback-celebration') &&
    css.includes('@keyframes qc-fallback-bounce'),
    'fallback celebration is animated');
  assert(/prefers-reduced-motion: reduce\) \{\n  \.qc-fallback-celebration/.test(css),
    'reduced motion stills the fallback animation');
  /* Nonverbal celebrations: the fallback label is visually
   * hidden (screen-reader-only) and the artwork is enlarged
   * into the space the visible label once occupied. */
  const labelRule = css.match(/\.qc-fallback-label \{[^}]*\}/);
  assert(labelRule && /position:\s*absolute/.test(labelRule[0]) &&
    /width:\s*1px/.test(labelRule[0]) && /clip-path:\s*inset\(50%\)/.test(labelRule[0]),
    'fallback label is visually hidden, screen-reader-only');
  assert(css.includes('.qc-fallback-stamp .qc-fallback-icon { width: 76px; height: 76px; }'),
    'fallback stamp artwork is enlarged into the reclaimed label space');
  assert(css.includes('.qc-fallback-celebration {') &&
    css.includes('min-height: 104px'),
    'fallback stage is sized for the enlarged centred artwork');
  assert(css.includes('.qc-fallback-still'), 'still variant is styled');
  const qc = read('quest-celebration.js');
  assert(!qc.includes("fallback.textContent = pattern"),
    'controller text-only fallback is removed');

  console.log('Celebration reliability passed: shared illustrated fallback, ' +
    'registry-vs-actual validation, decorative-loss tolerance, actor repair, ' +
    'audio/seasonal survival, cancellation-safe receipts, wiring.');
})();
