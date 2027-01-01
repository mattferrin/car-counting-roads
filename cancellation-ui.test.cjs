/* npm install --prefix /tmp/jsdom-deps jsdom
 * NODE_PATH=/tmp/jsdom-deps/node_modules node cancellation-ui.test.cjs
 * DOM integration tests with controlled speech/animation completion events.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
const flush = async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};
let activeVt=null; const sleep = ms => activeVt.advance(ms); // virtual time
function boot(a,b,mode='speech') {
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'cancellation-quest.html'),'utf8'),{url:'https://example.org/test/cancellation-quest.html?theme=cars',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window, pending=[],watchdogs=[];
 Object.defineProperty(w.document,'readyState',{value:'complete'});
 w.matchMedia=()=>({matches:false}); // normal motion: flights, signal and ring are observable mid-move
 w.HTMLElement.prototype.animate=function(){return {finished:Promise.resolve()}};
 const vt=installVirtualTime(w); activeVt=vt; // production durations, virtual clock
 if(mode!=='unsupported') installCanonicalAudio(w,pending);
 seedQuest(w,{path:'/test/',quest:'cancellation',range:{lower:0,upper:100},independentAnswers:true,active:{operation:'cancellation',a,b,mode:null}});
 for (const script of w.document.querySelectorAll('script[src]')) {
   const filename = new URL(script.src).pathname.split('/').pop();
   if (!['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8')); // guided harness: omit strategic + optional annotation/treasure layers
  }
 return {w,pending,watchdogs,vt,close:()=>dom.window.close()};
}
async function settle(t, errors=false){
 // Virtual time per iteration: a decomposition beat waits ~350 ms
 // inside the move, and flush-only iterations would never span it.
 activeVt=t.vt;
 for(let i=0;i<4000 && !['ready','complete'].includes(t.w.document.body.dataset.phase);i++) {
   await flush(); const u=t.pending.shift(); if(u)(errors?u.onerror:u.onend)(); await sleep(50);
 }
 await flush(); assert(['ready','complete'].includes(t.w.document.body.dataset.phase));
}
(async()=>{
 let checks=0;
 for(const [a,b] of [[78,35],[59,25],[42,17],[100,47],[10,10],[0,0],[7,0]]) {
  const t=boot(a,b),d=t.w.document;
  await settle(t);
  const E=require('./cancellation-engine');const sol=E.solve(a,b);
  for(let i=0;i<sol.moves.length;i++) {
   const button=d.querySelector('.choice-btn');
   const survivor=d.querySelectorAll('#left-grid .obj')[sol.moves[i]===1?0:sol.moves[i]];
   button.click(); button.click(); d.querySelector('#new-mystery').click();
   assert.equal(d.body.dataset.phase,'moving');
   assert(button.disabled);
   assert.equal(d.querySelectorAll('.obj.speaking').length,sol.moves[i]*2);
   // Anticipation beat, synchronously after the tap: the exact-set
   // highlight plus the destination ring for every move; the
   // travelling signal pulse only for moves bigger than 1 (a 1-move
   // needs no pointer — button glow + object glow is causality
   // enough). The played amount is the tapped button's badge.
   const played = Number(button.dataset.choiceK || sol.moves[i]);
   const opening = d.querySelector('.group-boundary--opening');
   if (opening) {
     // §8 decomposition beat: the left pool opens a group before
     // the lift, so the ring — created with the lift, after the
     // beat — is not there yet, and with this harness's instant
     // flight stub it never lingers long enough to poll for. The
     // opening band is the beat's observable mark: a real group
     // boundary in the left pool, in place synchronously after
     // the tap, before anything departs.
     assert(opening.closest('#left-grid'), 'decomposition beat opens a boundary in the left pool');
     assert(opening.classList.contains('hundred-band') || opening.classList.contains('rowband'),
       'decomposition beat opens a hundred-band or a rowband, not a stray element');
   } else {
     assert.equal(d.querySelectorAll('.dest-ring').length, 1, 'destination ring marks the meeting point');
   }
   assert.equal(!!d.querySelector('.signal'), played > 1, played > 1 ? 'signal pulse for a big move' : 'no signal for a 1-move');
   assert(!d.querySelector('#new-mystery').classList.contains('show'));
   await settle(t);
   assert.equal(+d.querySelector('#left-num').textContent,sol.states[i+1].left);
   assert.equal(d.querySelectorAll('#left-grid .obj').length,sol.states[i+1].left);
   assert.equal(d.querySelectorAll('#right-grid .obj').length,sol.states[i+1].right);
   if(survivor && sol.states[i+1].left)assert(survivor.isConnected);
   checks++;
  }
  assert.equal(d.querySelector('#eq-q').textContent,String(a-b));
  assert(d.querySelector('#new-mystery').classList.contains('show'));
  assert.equal(d.body.dataset.phase,'complete');
  t.close();
 }
 for(const failure of ['error','mute','timeout','unsupported']) {
  const t=boot(9,5,failure),d=t.w.document;
  d.querySelector('.choice-btn').click();await flush();
  if(failure==='mute')d.querySelector('#sound-toggle').click();
  if(failure==='timeout') { await t.vt.advance(8000); await flush(); } // watchdog expiry
  await settle(t,failure==='error');
  assert.equal(d.querySelector('#left-num').textContent,'8');assert(!d.querySelector('.choice-btn').disabled);
  t.close(); checks++;
 }
 // --- New Mystery banner: upper journey region above the equation, the only
 // New Mystery button, hidden until solved, shown after — both themes.
 for (const theme of ['cars','mermaids']) {
  const t=boot(78,35),d=t.w.document;
  await settle(t);
  assert.equal(d.querySelector('.theme-switch'),null,'no in-game theme switch');
  const E=require('./cancellation-engine');const sol=E.solve(78,35);
  assert(d.querySelector('.journey-region [data-quest-banner-home] > #celebrate-banner'), 'victory banner in the journey region above the equation');
  assert(d.querySelector('#celebrate-banner').contains(d.querySelector('#new-mystery')));
  assert.equal(d.querySelectorAll('#new-mystery').length,1);
  assert(!d.querySelector('.celebrate'), 'old bottom celebrate div removed');
  assert(d.querySelector('#celebrate-banner').hidden);
  assert(d.querySelector('#new-mystery').hidden && d.querySelector('#new-mystery').disabled);
  for(let i=0;i<sol.moves.length;i++){ d.querySelector('.choice-btn').click(); await settle(t); }
  // The celebration settles into arithmetic review: one Next with
  // the completed equation retained; stamp choices wait behind it.
  const reviewReady=()=>{const r=d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled;};
  for(let i=0;i<4000 && !reviewReady();i++){
    await flush(); const u=t.pending.shift(); if(u && u.onend) u.onend(); await sleep(30);
  }
  assert(reviewReady(),'review Next ready after celebration');
  assert.equal(d.querySelector('#eq-q').textContent,'43','completed equation retained in review');
  assert(d.querySelector('#new-mystery').disabled,'stamp choices wait behind Next');
  assert(!d.body.classList.contains('pattern-entry'),'board not concealed in review');
  d.querySelector('#review-next').click();
  assert(d.body.classList.contains('pattern-entry'),'Next enters pattern-only view');
  for(let i=0;i<100 && (d.querySelector('#new-mystery').hidden || d.querySelector('#new-mystery').disabled);i++){
    await flush(); const u=t.pending.shift(); if(u && u.onend) u.onend(); await sleep(30);
  }
  assert.equal(d.querySelector('#eq-q').textContent,'43');
  assert.equal(d.querySelector('#celebrate-banner').hidden,false);
  assert(d.querySelector('#celebrate-banner').classList.contains('show'));
  assert(!d.querySelector('#new-mystery').hidden && !d.querySelector('#new-mystery').disabled);
  assert(d.querySelector('#new-mystery').classList.contains('show'));
  t.close(); checks++;
 }
 // Counting highlights follow each whole-number word:
 // seventy-eight, thirty-five -> sixty-eight, twenty-five,
 // whole quantities highlighted, controls locked throughout.
 const t=boot(78,35),d=t.w.document;
 // Production counting gaps space the words; advance virtual time
 // (bounded) until the next utterance is queued.
 const nextWord=async()=>{for(let i=0;i<400&&!t.pending.length;i++)await t.vt.advance(25);await flush();};
 d.querySelector('.choice-btn').click(); await nextWord();
 assert.equal(t.pending[0].text,'seventy-eight');assert(d.querySelector('#left-num.speaking'));
 t.pending.shift().onend();await nextWord();
 assert.equal(t.pending[0].text,'thirty-five');assert(d.querySelector('#right-num.speaking'));assert(d.querySelector('.choice-btn').disabled);
 t.pending.shift().onend();await nextWord();
 assert.equal(t.pending[0].text,'sixty-eight');
 t.pending.shift().onend();await nextWord();
 assert.equal(t.pending[0].text,'twenty-five');
 await settle(t);assert.equal(d.querySelectorAll('.speaking').length,0);t.close();
 // --- AFTER THE ANSWER (Matt, 2026-12-31): the settled board's
 // choice buttons keep their hearing, as in Addition (the twins
 // share the rule). A choice's pre-answer response is its move
 // itself, so the settled tap gives the closest non-executing
 // hearing: the choice's own amount as one whole number, in the
 // counting voices. Nothing moves, the solved board stands. ---
 {
  const t=boot(7,3),d=t.w.document;
  activeVt=t.vt;
  await settle(t);
  const E2=require('./cancellation-engine');const sol2=E2.solve(7,3);
  for(let i=0;i<sol2.moves.length;i++) {
   d.querySelector('.choice-btn').click();
   await settle(t);
  }
  assert.equal(d.body.dataset.phase,'complete', 'settled drive: 7−3 solves');
  assert.equal(d.querySelector('#eq-q').textContent,'4');
  const drain=async()=>{for(let i=0;i<400;i++){await flush(); const u=t.pending.shift(); if(u&&u.onend)u.onend(); await sleep(30); if(!t.pending.length)break;}};
  await drain();
  const btns=[...d.querySelectorAll('.choice-btn')];
  assert(btns.length>0, 'settled: the choice button stands on the solved board');
  assert(btns.every(b=>!b.disabled), 'settled: no choice button is disabled on the solved board');
  const leftBefore=d.querySelector('#left-num').textContent;
  const objsBefore=d.querySelectorAll('.obj').length;
  const btn=btns[0], k=Number(btn.dataset.choiceK);
  const word=require('./counting-plan.js').numberWord(k);
  btn.click();
  for(let i=0;i<400 && !t.pending.length;i++){await t.vt.advance(25); await flush();}
  assert(t.pending.length>0, 'settled: the tap speaks');
  assert.equal(t.pending[0].text,word, 'settled: the tap speaks the choice’s own amount as one whole number');
  await drain();
  btn.click();
  for(let i=0;i<400 && !t.pending.length;i++){await t.vt.advance(25); await flush();}
  assert(t.pending.length>0 && t.pending[0].text===word, 'settled: a second tap speaks again — hearing never ends');
  await drain();
  assert.equal(d.querySelector('#left-num').textContent,leftBefore, 'settled: the left quantity stands');
  assert.equal(d.querySelectorAll('.obj').length,objsBefore, 'settled: no object moved');
  assert.equal(d.querySelector('#eq-q').textContent,'4', 'settled: the answer stands');
  assert.equal(d.body.dataset.phase,'complete', 'settled: the exercise stays complete');
  checks++; t.close();
 }
 console.log(`UI: ${checks} move/recovery cases passed; duplicate taps, identity, speech highlights, locks, completion, banner placement and failures verified.`);
})().catch(e=>{console.error(e);process.exitCode=1});
