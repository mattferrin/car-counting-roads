'use strict';
/* Landing parent configuration (formerly the level picker).
 * Run: NODE_PATH=<jsdom> node level-picker.test.cjs
 * Covers the one Parental settings configuration on index.html: defaults
 * per profile, checkbox invariants, independent-answer visibility
 * and Aliya's ceiling, the 0-100 dual-handle range (keyboard,
 * pointer drag, track tap, crossing constraints), auto-save and
 * environment isolation, legacy level/operation migration, the
 * explicit resolution flow for unrepresentable legacy choices,
 * splash pause while configuring, and ?level= being inert. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null; // virtual time, installed in beforeParse below
const sleep = ms => activeVt.advance(ms);

function boot(envPath = '/test', query = '', seed) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {}); // jsdom cannot navigate; __gateForward records it
  const dom = new JSDOM(read('index.html'), {
    url: `https://example.test${envPath}/index.html${query}`,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(window) { activeVt = installVirtualTime(window); if (seed) seed(window); }
  });
  const w = dom.window;
  w.sessionStorage.setItem('victory-session-sentinel', 'untouched');
  for (const f of ['theme-switch.js', 'profiles.js', 'quest-range.js', 'dual-range.js', 'parent-settings.js',
    'subject-badges.js', 'reading-words.js', 'counting-bank.js',
        'settings-ui-kit.js', 'theme-vocab.js', 'counting-settings-ui.js', 'settings-op-sections.js', 'shapes-settings-ui.js', 'solve-session.js', 'parent-games.js',
    'word-quest-settings.js']) w.eval(read(f));
  return { w, d: w.document, close: () => w.close() };
}
const opBox = (d, op) => d.querySelector(`[data-operation="${op}"]`);
const indBox = d => d.querySelector('[data-independent-answers]');
const handle = (d, which) => d.querySelector(`[data-range-handle="${which}"]`);
const output = (d, which) => d.querySelector(`[data-range-output="${which}"]`).textContent;
const stored = (w, key) => {
  const raw = w.localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
};
function key(w, el, k) {
  el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
}
function pointer(w, el, type, clientX) {
  const e = new w.Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { button: 0, pointerId: 1, clientX, pointerType: 'touch' });
  el.dispatchEvent(e);
}
function examplesInRange(d, lower, upper) {
  const text = d.querySelector('.parent-range-examples').textContent;
  assert.match(text, /^Examples: /, 'examples render');
  for (const m of text.matchAll(/(\d+) [+\u2212] (\d+)/g)) {
    for (const n of [Number(m[1]), Number(m[2])]) {
      assert.ok(n >= Math.max(1, lower) && n <= upper,
        `example operand ${n} inside ${lower}-${upper}: ${text}`);
    }
  }
}

(async () => {
  let checks = 0;
  // New general setup: Start, both operations/modes, independent
  // on, range 0-20, no level cards anywhere.
  {
    const t = boot('/test', '?level=big');
    const { d, w } = t;
    assert.equal(d.querySelector('#gate-start-wrap').hidden, false, 'general: Start shows');
    assert.equal(d.querySelector('#gate-splash').hidden, true, 'general: no splash');
    assert.equal(d.querySelector('[data-level]'), null, 'general: no level cards');
    assert.equal(d.querySelector('.parent-settings').open, true, 'general: a first visit opens Parental settings on its own');
    assert.ok(opBox(d, 'addition').checked && opBox(d, 'cancellation').checked);
    assert.equal(d.querySelector('[data-game-row="solve"] [data-game-state]').textContent, 'On');
    assert.equal(d.querySelector('[data-game-row="explore"] [data-game-state]').textContent, 'On');
    assert.equal(d.querySelector('.parent-independent').hidden, false);
    assert.equal(indBox(d).checked, true, 'new general: independent answers on (?level= inert)');
    assert.equal(indBox(d).disabled, false);
    assert.equal(output(d, 'lower'), '0'); assert.equal(output(d, 'upper'), '20');
    assert.equal(handle(d, 'lower').getAttribute('aria-valuenow'), '0');
    assert.equal(handle(d, 'upper').getAttribute('aria-valuenow'), '20');
    assert.equal(handle(d, 'upper').getAttribute('role'), 'slider');
    examplesInRange(d, 0, 20);
    assert.equal(w.__gateForward, undefined);
    /* A fresh setup has no world yet: Start waits until the
     * parent chooses one in the auto-opened settings (no silent
     * cars — theme-consistency redesign). */
    assert.equal(d.querySelector('#gate-start').disabled, true,
      'new general: Start waits for a world choice');
    d.querySelector('.world-choice[data-theme="cars"]').click();
    assert.equal(d.querySelector('#gate-start').disabled, false,
      'new general: choosing a world enables Start');
    d.querySelector('#gate-start').click();
    assert.equal(w.__gateForward, 'games.html', 'Start forwards to the game list');
    t.close(); checks++;
  }
  // World choice: Cars/Mermaids segmented toggle, auto-saved with
  // the rest of the setup and previewed on the gate immediately.
  {
    const t = boot('/test');
    const { d, w } = t;
    const cars = d.querySelector('.world-choice[data-theme="cars"]');
    const mermaids = d.querySelector('.world-choice[data-theme="mermaids"]');
    assert.ok(cars && mermaids, 'world toggle present in Parental settings');
    assert.match(cars.textContent, /Cars/); assert.match(mermaids.textContent, /Mermaids/);
    assert.equal(cars.getAttribute('aria-pressed'), 'false', 'a fresh setup has no world chosen (no silent cars default)');
    assert.equal(mermaids.getAttribute('aria-pressed'), 'false', 'a fresh setup has no world chosen (mermaids unchosen too)');
    mermaids.click();
    assert.equal(mermaids.getAttribute('aria-pressed'), 'true');
    assert.equal(d.body.dataset.theme, 'mermaids', 'gate previews the chosen world');
    assert.equal(d.getElementById('gate-art-cars').hasAttribute('hidden'), true);
    assert.equal(d.getElementById('gate-art-mermaids').hasAttribute('hidden'), false);
    assert.equal(stored(w, 'quest-config:/test/:default').theme, 'mermaids',
      'world choice auto-saved in the parent configuration');
    key(w, mermaids, 'ArrowLeft');
    assert.equal(cars.getAttribute('aria-pressed'), 'true', 'arrow keys switch back');
    assert.equal(stored(w, 'quest-config:/test/:default').theme, 'cars');
    t.close(); checks++;
  }
  // Checkbox invariants + auto-save + isolation.
  {
    const t = boot('/test');
    const { d, w } = t;
    opBox(d, 'cancellation').click();
    let cfg = stored(w, 'quest-config:/test/:default');
    assert.deepEqual(cfg.operations, { addition: true, cancellation: false }, 'auto-saved operations');
    assert.equal(cfg.version, 2);
    assert.equal(w.localStorage.getItem('quest-config:/ayan/:ayan'), null, 'no leak into ayan key');
    assert.equal(w.sessionStorage.getItem('victory-session-sentinel'), 'untouched');
    opBox(d, 'addition').click();
    assert.equal(opBox(d, 'addition').checked, true, 'last operation cannot be unchecked');
    assert.equal(d.querySelector('[data-group-note="addition"]').hidden, false,
      'the last-operation refusal shows at the Addition toggle');
    assert.equal(d.querySelector('[data-group-note="addition"]').textContent,
      'One part stays on.');
    opBox(d, 'cancellation').click();
    indBox(d).click();
    cfg = stored(w, 'quest-config:/test/:default');
    assert.equal(cfg.independentAnswers, false, 'turning independent answers off auto-saves');
    assert.equal(d.querySelector('[data-game-toggle="explore"]').checked, true,
      'the per-game toggles are back — Explore\u2019s stands on');
    d.querySelector('[data-cat-toggle="words"]').click();
    d.querySelector('[data-cat-toggle="arithmetic"]').click();
    d.querySelector('[data-cat-toggle="counting"]').click();
    cfg = stored(w, 'quest-config:/test/:default');
    assert.deepEqual(cfg.modes, { guided: true, free: true },
      'the game toggles are the parents\u2019 own — subjects never rewrite them (Words only)');
    assert.equal(d.querySelector('.parent-independent').hidden, false,
      'independent answers stay with Solve (Words keeps Solve available, its toggle on)');
    d.querySelector('[data-cat-toggle="arithmetic"]').click();
    cfg = stored(w, 'quest-config:/test/:default');
    assert.deepEqual(cfg.modes, { guided: true, free: true },
      'the toggles stand as the parents left them when the subject returns');
    t.close(); checks++;
  }
  // An arrived record with Solve toggled off and both subjects
  // off: independent answers hide and the dormant value is
  // retained; a subject returning is not enough — Solve's own
  // toggle restores both.
  {
    const t = boot('/test', '', (w) => {
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify({
        version: 2, operations: { addition: true, cancellation: true },
        modes: { guided: false, free: false }, independentAnswers: false,
        range: { lower: 0, upper: 20 }, theme: 'cars',
        wordQuest: { minSounds: 3, maxSounds: 3,
          decoding: { minSounds: 3, maxSounds: 4 },
          categories: { arithmetic: false, counting: false, words: false },
          operations: { decoding: true, encoding: true },
          sync: { arithmetic: false, words: false, counting: false }, numbersRanges: null }
      }));
    });
    const { d, w } = t;
    assert.equal(d.querySelector('.parent-independent').hidden, true,
      'independent answers hidden when Solve is off');
    assert.equal(stored(w, 'quest-config:/test/:default').independentAnswers, false,
      'dormant independent value retained');
    d.querySelector('[data-subject-chip="arithmetic"]').click();
    assert.equal(d.querySelector('.parent-independent').hidden, true,
      'a subject returning is not enough — Solve\u2019s own toggle is still off');
    d.querySelector('[data-game-toggle="solve"]').click();
    assert.equal(d.querySelector('.parent-independent').hidden, false,
      'independent answers return with Solve\u2019s toggle');
    assert.equal(indBox(d).checked, false, 'independent value restored with Solve');
    t.close(); checks++;
  }
  // Range keyboard: steps, pages, Home/End, crossing, and the
  // selector floor (normalizeConfig): with addition enabled the
  // maximum can never sit below twice the minimum — the smallest
  // sum addition can form — so dragging the minimum up pushes
  // the maximum up with it, live during the drag.
  {
    const t = boot('/test');
    const { d, w } = t;
    key(w, handle(d, 'lower'), 'ArrowRight');
    assert.equal(output(d, 'lower'), '1');
    key(w, handle(d, 'lower'), 'PageUp');
    assert.equal(output(d, 'lower'), '11');
    assert.equal(output(d, 'upper'), '22',
      'minimum 11 pushes the maximum to the floor, 2 x 11');
    key(w, handle(d, 'upper'), 'ArrowRight');
    assert.equal(output(d, 'upper'), '23');
    key(w, handle(d, 'upper'), 'PageDown');
    assert.equal(output(d, 'upper'), '22', 'upper stops at the floor, not at lower');
    key(w, handle(d, 'upper'), 'ArrowLeft');
    assert.equal(output(d, 'upper'), '22', 'upper cannot cross below the floor');
    key(w, handle(d, 'lower'), 'ArrowLeft');
    assert.equal(output(d, 'lower'), '10');
    key(w, handle(d, 'upper'), 'End');
    assert.equal(output(d, 'upper'), '100');
    assert.equal(handle(d, 'upper').style.left, '100%');
    key(w, handle(d, 'lower'), 'End');
    assert.equal(output(d, 'lower'), '50',
      'lower caps at 50, the largest minimum whose floor fits');
    assert.equal(output(d, 'upper'), '100');
    examplesInRange(d, 50, 100);
    key(w, handle(d, 'lower'), 'Home');
    assert.equal(output(d, 'lower'), '0');
    key(w, handle(d, 'upper'), 'Home');
    assert.equal(output(d, 'upper'), '2',
      'guided + addition floors upper at 2 (the smallest sum, 1+1)');
    assert.equal(handle(d, 'upper').getAttribute('aria-valuemin'), '1');
    let cfg = stored(w, 'quest-config:/test/:default');
    assert.deepEqual(cfg.range, { lower: 0, upper: 2 }, 'range auto-saved');
    t.close(); checks++;
  }
  // The range floor follows Solve's effective on-ness — its
  // own toggle over an enabled subject: an arrived record with
  // Solve toggled off lets the range sit at 0-0; a subject
  // returning alone does not raise the floor, but Solve's
  // toggle turning on does, through the refresh its write
  // asks of the sibling panel.
  {
    const t = boot('/test', '', (w) => {
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify({
        version: 2, operations: { addition: true, cancellation: true },
        modes: { guided: false, free: false }, independentAnswers: true,
        range: { lower: 0, upper: 0 }, theme: 'cars',
        wordQuest: { minSounds: 3, maxSounds: 3,
          decoding: { minSounds: 3, maxSounds: 4 },
          categories: { arithmetic: false, counting: false, words: false },
          operations: { decoding: true, encoding: true },
          sync: { arithmetic: false, words: false, counting: false }, numbersRanges: null }
      }));
    });
    const { d, w } = t;
    key(w, handle(d, 'upper'), 'Home');
    assert.equal(output(d, 'upper'), '0', 'Solve off: the range may be 0-0');
    d.querySelector('[data-subject-chip="words"]').click();
    assert.equal(output(d, 'upper'), '0',
      'a subject back on is not enough — Solve\u2019s toggle is still off');
    d.querySelector('[data-game-toggle="solve"]').click();
    assert.equal(output(d, 'upper'), '2', 'Solve back on raises upper to the floor');
    const cfg = stored(w, 'quest-config:/test/:default');
    assert.deepEqual(cfg.range, { lower: 0, upper: 2 });
    t.close(); checks++;
  }
  // Range pointer: drag a handle, tap the track, clamp at crossing.
  {
    const t = boot('/test');
    const { d, w } = t;
    const line = d.querySelector('[data-range-line]');
    line.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 64, right: 200, bottom: 64 });
    pointer(w, handle(d, 'upper'), 'pointerdown', 40);
    pointer(w, handle(d, 'upper'), 'pointermove', 150);
    assert.equal(output(d, 'upper'), '75', 'dragging the upper handle');
    pointer(w, handle(d, 'upper'), 'pointerup', 150);
    pointer(w, handle(d, 'upper'), 'pointermove', 20);
    assert.equal(output(d, 'upper'), '75', 'no drag after pointerup');
    pointer(w, line, 'pointerdown', 10);
    assert.equal(output(d, 'lower'), '5', 'track tap moves the nearest handle');
    assert.equal(d.activeElement, handle(d, 'lower'), 'track tap focuses the moved handle');
    pointer(w, handle(d, 'upper'), 'pointerdown', 150);
    pointer(w, handle(d, 'upper'), 'pointermove', 0);
    assert.equal(output(d, 'upper'), '10',
      'upper drag clamps at the selector floor (2 x lower), not at lower');
    pointer(w, handle(d, 'upper'), 'pointercancel', 0);
    const cfg = stored(w, 'quest-config:/test/:default');
    assert.deepEqual(cfg.range, { lower: 5, upper: 10 }, 'pointer range auto-saved');
    examplesInRange(d, 5, 10);
    t.close(); checks++;
  }
  // The retired kid paths get the general defaults: no splash,
  // 0-20, independent answers on and parent-controlled (no profile
  // ceiling anywhere).
  for (const kidPath of ['/ayan', '/aliya']) {
    const t = boot(kidPath);
    assert.equal(t.d.querySelector('#gate-splash').hidden, true, `${kidPath}: splash never shows`);
    assert.equal(output(t.d, 'lower'), '0'); assert.equal(output(t.d, 'upper'), '20');
    assert.equal(indBox(t.d).checked, true, `${kidPath}: independent answers on`);
    assert.equal(indBox(t.d).disabled, false, `${kidPath}: independent answers parent-controlled`);
    assert.equal(t.d.querySelector('.parent-settings-done').hidden, true,
      `${kidPath}: done-hint hidden on the general gate`);
    t.close();
  }
  checks++;
  // Legacy migration: stored level becomes its range (URL cannot
  // override it); equal legacy operation rows become shared choices.
  {
    const t = boot('/test', '?level=easy', (w) => {
      w.localStorage.setItem('quest-level:/test/', 'big');
    });
    assert.equal(output(t.d, 'lower'), '20'); assert.equal(output(t.d, 'upper'), '100');
    assert.equal(indBox(t.d).checked, true, 'existing general setup keeps independent answers');
    t.close();
    const e = boot('/test', '', (w) => {
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(
        { quest: { addition: true, cancellation: false },
          play: { addition: true, cancellation: false } }));
    });
    assert.equal(opBox(e.d, 'addition').checked, true);
    assert.equal(opBox(e.d, 'cancellation').checked, false);
    assert.equal(e.d.querySelector('.parent-resolution').hidden, true, 'representable legacy needs no resolution');
    assert.equal(e.d.querySelector('#gate-start').disabled, false);
    e.close(); checks++;
  }
  // Resolution: differing legacy rows open Parental settings, block Start,
  // draft edits are not saved as effective until explicit confirm.
  {
    const legacy = { quest: { addition: true, cancellation: false },
                     play: { addition: false, cancellation: true } };
    const t = boot('/test', '', (w) => {
      w.localStorage.setItem('quest-config:/test/:default', JSON.stringify(legacy));
    });
    const { d, w } = t;
    assert.equal(d.querySelector('.parent-settings').open, true, 'resolution opens Parental settings');
    assert.equal(d.querySelector('.parent-resolution').hidden, false);
    assert.match(d.querySelector('.parent-resolution-copy').textContent,
      /Solve offered Addition; Explore offered Subtraction/);
    assert.equal(d.querySelector('#gate-start').disabled, true, 'Start blocked while unresolved');
    d.querySelector('#gate-start').click();
    assert.equal(w.__gateForward, undefined, 'no forward while unresolved');
    opBox(d, 'cancellation').click(); // draft: addition only
    assert.deepEqual(stored(w, 'quest-config:/test/:default'), legacy,
      'draft edits are not saved as effective');
    d.querySelector('.parent-resolution-confirm').click();
    const cfg = stored(w, 'quest-config:/test/:default');
    assert.equal(cfg.version, 2);
    assert.deepEqual(cfg.operations, { addition: true, cancellation: false });
    assert.equal(cfg.needsResolution, undefined);
    assert.equal(d.querySelector('.parent-resolution').hidden, true);
    /* The legacy config carries no world: Start still waits for
     * a world choice after the resolution confirm. */
    assert.match(d.querySelector('.parent-settings-note').textContent, /Saved/);
    assert.equal(d.querySelector('#gate-start').disabled, true, 'Start still waits for a world after confirm');
    d.querySelector('.world-choice[data-theme="cars"]').click();
    assert.equal(d.querySelector('#gate-start').disabled, false, 'Start unblocked after confirm + world choice');
    d.querySelector('#gate-start').click();
    assert.equal(w.__gateForward, 'games.html');
    t.close(); checks++;
  }
  // Gate forwarding: opening Parental settings never forwards, Play
  // is the only forward, and an unresolved legacy config blocks
  // forwarding entirely until the parent resolves it. A gate booted
  // at a retired kid path writes the production config key.
  {
    const t = boot('/ayan');
    const { d, w } = t;
    d.querySelector('.parent-settings summary').click();
    assert.equal(w.__gateForward, undefined, 'opening Parental settings does not forward');
    opBox(d, 'cancellation').click();
    const cfg = stored(w, 'quest-config:/:default');
    assert.deepEqual(cfg.operations, { addition: true, cancellation: false },
      'writes the production config key');
    assert.equal(w.localStorage.getItem('quest-config:/test/:default'), null);
    await sleep(1700);
    assert.equal(w.__gateForward, undefined, 'no auto-forward while configuring');
    d.querySelector('#gate-splash').click();
    assert.equal(w.__gateForward, undefined, 'no splash tap-forward remains');
    d.querySelector('.world-choice[data-theme="cars"]').click();
    d.querySelector('#gate-start').click();
    assert.equal(w.__gateForward, 'games.html', 'Play forwards');
    t.close();
    const legacy = { quest: { addition: true, cancellation: false },
                     play: { addition: false, cancellation: true } };
    const r = boot('/ayan', '', (w2) => {
      w2.localStorage.setItem('quest-config:/:default', JSON.stringify(legacy));
    });
    assert.equal(r.d.querySelector('.parent-settings').open, true);
    r.d.querySelector('#gate-start').click();
    assert.equal(r.w.__gateForward, undefined, 'unresolved config blocks Play forwarding');
    r.d.querySelector('.parent-resolution-confirm').click();
    r.d.querySelector('.world-choice[data-theme="cars"]').click();
    r.d.querySelector('#gate-start').click();
    assert.equal(r.w.__gateForward, 'games.html', 'forwarding unblocked after resolution + world choice');
    r.close(); checks++;
  }
  console.log(`Landing parent config passed: ${checks} cases — defaults, checkbox invariants, independent answers parent-controlled, dual-handle keyboard+pointer, auto-save/isolation, legacy migration, resolution flow, Play-only forwarding, ?level= inert.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
