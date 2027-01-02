'use strict';
/* Phase visibility contract: direct Quest entry behind a static
 * initial-presentation gate, standalone pattern entry concealing
 * the unrelated board, Super concealing shells while preserving
 * geometry/Peek, and the refined translucent keypad backdrop
 * (concealment itself is visibility/display-based, never the
 * backdrop). Browser tests
 * cover paint/geometry; this suite pins the DOM/CSS state machine
 * that jsdom can prove. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

let checks = 0;
const solveCss = read('solve-clarity.css');
const powerCss = read('power-of-ten.css');
const keypadCss = read('keypad-modal.css');

assert(!/body\.pattern-entry[^{]*\{[^}]*opacity:\s*\.35/.test(solveCss + powerCss),
  'pattern entry no longer dims unrelated board content');
/* Refined backdrop (design E): both the native ::backdrop and
 * the fallback sheet carry the same translucent navy veil and
 * 10px background blur; the opaque navy cover is gone. Super and
 * pattern concealment above are visibility/display based, so
 * this translucency cannot reveal hidden content. */
for (const selector of ['.keypad-sheet::backdrop', '.keypad-sheet:not([open])']) {
  const rule = keypadCss.match(new RegExp(
    selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*\\}'));
  assert(rule, selector + ' rule present');
  assert(rule[0].includes('background: rgba(20, 40, 70, 0.47);'),
    selector + ' uses the refined translucent navy');
  assert(rule[0].includes('-webkit-backdrop-filter: blur(10px);'),
    selector + ' blurs the background on iOS Safari');
  assert(rule[0].includes('backdrop-filter: blur(10px);'),
    selector + ' blurs the background');
}
assert(!keypadCss.includes('#142846'),
  'no opaque navy keypad backdrop remains');
assert(!/(^|[^-])\bfilter:\s*blur/.test(keypadCss),
  'keypad card itself is never blurred (backdrop-filter only)');
checks++;

for (const game of ['addition', 'cancellation']) {
  const html = read(game + '-quest.html');
  const js = read(game + '-quest.js');
  const css = read(game + '-quest.css');
  for (const forbidden of ['mode-picker', 'mode-choice', 'How do you want to play',
    '__earlyModeChoice', '__questInputReady', '__questIndependentAnswers']) {
    assert(!html.includes(forbidden), game + ': static HTML has no ' + forbidden);
    assert(!js.includes(forbidden), game + ': controller has no ' + forbidden);
    assert(!css.includes(forbidden), game + ': stylesheet has no ' + forbidden);
  }
  assert(html.includes('<body class="quest-initializing">'),
    game + ': static initial gate class');
  assert(!/<body[^>]*data-theme/.test(html),
    game + ': no world is pre-stamped in the static body — the ' +
    'resolver stamps the configured world at first paint, and ' +
    'no configured world means no stamp (theme-consistency redesign)');
  assert(html.includes('<div class="page" inert>'),
    game + ': speculative page starts inert');
  assert(js.includes("var chosenMode = 'normal';"),
    game + ': fresh ordinary entry defaults normal');
  assert(js.includes('chosenMode = authorized.mode || \'normal\';'),
    game + ': legacy null mode resumes locally as normal');
  const bootJs = read('quest-boot.js');
  assert(bootJs.includes('if (window.__questForward && !force) return;'),
    game + ': gate stays closed while forwarding');
  assert(bootJs.includes('window.__mathachooStartup.fail(error);'),
    game + ': init error signals startup failure to the guard');
  assert(!js.includes('releaseInitialPresentation(true);'),
    game + ': init error never releases the speculative gate');
  assert(js.includes('releaseInitialPresentation(false);'),
    game + ': gate releases after entry resolution');
  checks++;

  const dom = new JSDOM(html, {
    url: 'https://example.test/test/' + game + '-quest.html',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const d = dom.window.document;
  const style = d.createElement('style');
  style.textContent = solveCss;
  d.head.append(style);
  const computed = sel => dom.window.getComputedStyle(d.querySelector(sel));

  assert.equal(computed('.page').visibility, 'hidden',
    game + ': initial gate hides speculative page');
  assert.notEqual(computed('.page').display, 'none',
    game + ': initial gate preserves page geometry');
  assert(d.querySelector('.page').hasAttribute('inert'),
    game + ': initial gate page is inert');

  d.body.classList.remove('quest-initializing');
  d.querySelector('.page').removeAttribute('inert');
  d.body.classList.add('pattern-entry');
  for (const sel of ['.eqbar', '.route-step', 'main', '.guess-cheer']) {
    assert.equal(computed(sel).display, 'none',
      game + ': pattern entry conceals ' + sel);
  }
  assert.notEqual(computed('.journey-region').display, 'none',
    game + ': pattern entry keeps journey/pattern region');
  assert.notEqual(computed('#celebrate-banner').visibility, 'hidden',
    game + ': pattern entry does not hide celebration banner region');

  d.body.classList.remove('pattern-entry');
  d.body.classList.add('super-hidden');
  d.querySelector('#super-peek').hidden = false;
  assert.notEqual(computed('.eqbar').visibility, 'hidden',
    game + ': Super keeps equation visible');
  assert.notEqual(computed('#super-peek').visibility, 'hidden',
    game + ': Super keeps chest/Peek visible');
  for (const sel of ['.route-step', '#choice-row', '.quantities',
    '.quantity-equation-row', '.caption-bar']) {
    assert.equal(computed(sel).visibility, 'hidden',
      game + ': Super conceals shell/control ' + sel);
    if (sel !== '.route-step') {
      assert.notEqual(computed(sel).display, 'none',
        game + ': Super preserves geometry for ' + sel);
    }
  }
  assert.notEqual(computed('main').visibility, 'hidden',
    game + ': Super never hides main ancestor containing Peek');
  checks++;
  dom.window.close();
}

console.log('phase-visibility: ' + checks + ' checks passed');
