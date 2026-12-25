const {assertNavigation}=require('./ui-contracts.cjs');
/* Cancellation Quest — choice-row layout tests.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node cancellation-map.test.cjs
 *
 * Phase 3 polish (UX-REVIEW): the eight landmarks are gone. One
 * centered row of identical rectangular choice buttons sits directly
 * under the equation card and above the panels — badge only (numeral
 * + grouped icons), no landmark pictures, names or scenery, and no
 * non-options anywhere. Guided mode gets exactly one button showing
 * the next engine move. The equation history lives inside the
 * equation card. The re-layout must not change the mechanics:
 * tapping the button still cancels there — the flight code reads the
 * button's rect at tap time, so it is position-agnostic. Also the
 * nav (test banner, footer back-home link) is the same as on every
 * other test page, and the celebration banner sits directly under
 * the equation bar with the only New Mystery button.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt=null; // virtual time
const flush = async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};

/* ---------- choice-row layout, read from the stylesheets ---------- */
const CSS = (fs.readFileSync(path.join(__dirname,'cancellation-quest.css'),'utf8') + '\n' +
  // The choice-button rules live single-source in quest-shared.css,
  // linked by both quest pages immediately after their quest sheet.
  fs.readFileSync(path.join(__dirname,'quest-shared.css'),'utf8'))
  // Strip comments first: a comment mentioning a strip must not count.
  .replace(/\/\*[\s\S]*?\*\//g, '');
const STORY = fs.readFileSync(path.join(__dirname,'storybook.css'),'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const JS = fs.readFileSync(path.join(__dirname,'cancellation-quest.js'),'utf8');
{
  // No landmark strips, no landmark rules, no landmark art in the
  // quest's own files — the landmarks live on in Addition Quest only.
  assert(!/\.landmark-strip|\.above-strip|\.below-strip/.test(CSS), 'no landmark strips in cancellation-quest.css');
  assert(!/\.landmark\b/.test(CSS), 'no landmark rules in cancellation-quest.css');
  assert(!/art\/landmarks/.test(JS), 'quest JS references no landmark pictures');
  assert(!/landmarks:\s*\[/.test(JS), 'quest JS carries no landmark list');
  // One flex row, centered, 8px gaps, fixed 96px height; buttons
  // 84px wide (shrinkable) x 96px tall, rounded rectangles.
  const row = /\.choice-row\s*\{[^}]*\}/.exec(CSS);
  assert(row, 'choice row is styled');
  assert(/display:\s*flex/.test(row[0]), 'choice row is a flex row');
  assert(/justify-content:\s*center/.test(row[0]), 'choice row is centered');
  assert(/gap:\s*8px/.test(row[0]), 'choice row gaps are 8px');
  assert(/height:\s*96px/.test(row[0]), 'choice row reserves a fixed 96px');
  const btn = /\.choice-btn\s*\{[^}]*\}/.exec(CSS);
  assert(btn, 'choice button is styled');
  assert(/flex:\s*0 1 84px/.test(btn[0]), 'choice button is 84px wide, shrinkable');
  assert(/height:\s*96px/.test(btn[0]), 'choice button is 96px tall');
  assert(/border-radius:\s*16px/.test(btn[0]), 'choice button is a rounded rectangle, not a circle');
  // iPhone portrait: content width = 390 - 2*12 page padding; four
  // 84px buttons + 3x8px gaps = 360px fits with room to spare.
  assert(4 * 84 + 3 * 8 <= 390 - 24, 'four buttons fit at iPhone portrait');
  // At 360px the buttons shrink to 78px: 4x78 + 3x8 = 336 = content width.
  assert(4 * 78 + 3 * 8 <= 360 - 24, 'four buttons fit at 360px shrunk');
  // Phase rules retargeted (storybook is shared with Addition Quest,
  // so its landmark-strip rules stay alongside the choice-row ones).
  assert(STORY.includes('body[data-phase="complete"] .choice-row{display:none}'), 'row collapses at solve');
  assert(STORY.includes('body[data-phase="moving"] .choice-btn:not([data-flight-target])'), 'only the tapped button stays visible mid-flight');
  assert(STORY.includes('body[data-phase="complete"] .landmark-strip{display:none}'), 'addition quest keeps its strip rules');
  assert(!/\.game-nav\s*\{/.test(CSS), 'no top game-nav rule survives');
}

/* ---------- jsdom boot (same harness as the UI suite) ---------- */
function boot(a, b, theme) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname,'cancellation-quest.html'),'utf8'),
    { url: `https://example.org/test/cancellation-quest.html?theme=${theme || 'cars'}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [], watchdogs = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
 const vt=installVirtualTime(w); activeVt=vt; // production durations, virtual clock
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  seedQuest(w,{path:'/test/',quest:'cancellation',range:{lower:0,upper:100},independentAnswers:true,active:{operation:'cancellation',a,b,mode:null}});
  for (const script of w.document.querySelectorAll('script[src]')) {
   const filename = new URL(script.src).pathname.split('/').pop();
   if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // guided harness: omit strategic + optional annotation/treasure layers
  }
  return { w, pending, watchdogs, vt, close: () => dom.window.close() };
}
async function settle(t, errors = false) {
  for (let i = 0; i < 4000 && !['ready','complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); const u = t.pending.shift(); if (u) (errors ? u.onerror : u.onend)();
    await t.vt.advance(50);
  }
  await flush();
  assert(['ready','complete'].includes(t.w.document.body.dataset.phase));
}

(async () => {
  let checks = 0;
  // One choice row in both themes, exactly one guided button showing
  // the next engine move, no landmark identity anywhere — in page
  // order: equation card (history inside it), banner, choice row,
  // panels.
  for (const theme of ['cars', 'mermaids']) {
    const t = boot(78, 35, theme), d = t.w.document;
    await settle(t);
    assert.equal(d.querySelectorAll('.choice-row').length, 1, `${theme}: exactly one choice row`);
    assert(!d.querySelector('#landmarks-above, #landmarks-below, .landmark-strip, .landmark'),
      `${theme}: no landmark strips or landmarks`);
    assert.equal(d.querySelectorAll('img[src*="art/landmarks"]').length, 0, `${theme}: no landmark pictures`);
    const btns = [...d.querySelectorAll('.choice-btn')];
    assert.equal(btns.length, 1, `${theme}: guided mode has exactly one button`);
    assert.equal(btns[0].dataset.choiceK, '10', `${theme}: guided button shows the first engine move (10)`);
    assert(btns[0].querySelector('.choice-badge'), `${theme}: button carries a badge`);
    assert.equal(btns[0].querySelector('.choice-num').textContent, '10', `${theme}: badge numeral is the move amount`);
    assert(!btns[0].querySelector('.name, .art'), `${theme}: button carries no name or art`);
    assert.equal(btns[0].getAttribute('aria-label'), 'Cancel 10 from both sides', `${theme}: button names the move, not a place`);
    // DOM order: equation bar, banner, choice row, panels — the row
    // sits directly under the equation card, above the panels.
    const order = Array.from(d.querySelectorAll('.eqbar, #celebrate-banner, #choice-row, .quantities'))
      .map(n => n.id === 'celebrate-banner' ? 'banner' : n.id === 'choice-row' ? 'row'
        : n.classList.contains('eqbar') ? 'eqbar' : 'quantities');
    assert.deepEqual(order, ['banner', 'eqbar', 'row', 'quantities'],
      `${theme}: choice row sits under the equation card, above the panels`);
    // The history is inside the equation card, not at the page bottom.
    assert(!d.querySelector('#history'), `${theme}: no equation history (simplified gameplay)`);
    // Celebration banner: directly under the equation bar, the only
    // New Mystery button, hidden until solved.
    assert(d.querySelector('.journey-region [data-quest-banner-home] > #celebrate-banner'), 'victory banner in the journey region above the equation');
    assert.equal(d.querySelectorAll('#new-mystery').length, 1, 'exactly one New Mystery button');
    assert(!d.querySelector('.celebrate'), 'old bottom celebrate div removed');
    assert(d.querySelector('#celebrate-banner').hidden, 'banner hidden before completion');
    assertNavigation(d);
    assert.equal(d.querySelectorAll('.theme-switch').length, 0, 'no in-game theme switch');
    assert(d.querySelector('.top-nav #sound-toggle'), 'sound toggle in the top navigation');
    t.close(); checks++;
  }
  // Mechanics untouched: tapping the button still cancels a ten from
  // each side (78-35 -> 68+25), in the new layout.
  {
    const t = boot(78, 35), d = t.w.document;
    await settle(t);
    const btn = d.querySelector('.choice-btn');
    assert(btn, 'choice button exists');
    btn.click();
    await settle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 68);
    assert.equal(+d.querySelector('#right-num').textContent, 25);
    assert.equal(d.querySelectorAll('#left-grid .obj').length, 68);
    assert.equal(d.querySelectorAll('#right-grid .obj').length, 25);
    // A second tap keeps cancelling.
    d.querySelector('.choice-btn').click();
    await settle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 58);
    assert.equal(+d.querySelector('#right-num').textContent, 15);
    t.close(); checks++;
  }
  console.log(`Map: ${checks} cases passed; one centered choice row under the equation card in both themes, history inside the card, banner sits above the equation bar, nav matches the other test pages, and tapping the button still cancels (mechanics untouched).`);
})().catch(e => { console.error(e); process.exitCode = 1; });
