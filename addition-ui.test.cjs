const {assertNavigation}=require('./ui-contracts.cjs');
/* Addition Quest — DOM integration tests with controlled speech/animation.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node addition-ui.test.cjs
 * Covers the full playthrough in both directions, the exact 47+26 trace,
 * rapid-tap locking, New Mystery gating, theme switching, the equal and
 * zero cases, regrouping in both directions, tapping the source group
 * NOT moving (only a choice-button tap moves — there is no Move button
 * and no source tap), captions in tens/ones words only, no pre-move
 * amount announcement, and speech-failure recovery. Also the choice
 * row: tapping a choice button performs the move, buttons lock while a
 * move is in flight, the bigger/smaller badge size classes follow the
 * numbers, the celebration banner sits directly under the equation bar
 * with the only New Mystery button, and the nav (test banner, footer
 * back-home link) is the same as on every other test page — no top
 * game-nav row. Strategic choices are offered at every parent
 * range (the boot range is the migrated Easy 2–20 and plays
 * strategic); a short smoke check at the end boots the migrated
 * Medium range 10–50 and checks the offered set. Specific problems
 * are seeded as committed exercises; URLs carry only the theme.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const {seedQuest} = require('./quest-test-harness.cjs');
const RANGES={easy:{lower:2,upper:20},medium:{lower:10,upper:50},big:{lower:20,upper:100}};
const flush = async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};
function boot(a,b,mode='speech',rangeName='easy') {
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'addition-quest.html'),'utf8'),{url:'https://example.org/test/addition-quest.html?theme=cars',runScripts:'outside-only'});
 const w=dom.window, pending=[],watchdogs=[];
 Object.defineProperty(w.document,'readyState',{value:'complete'});
 Object.defineProperty(w.document,'hidden',{value:false});
 w.matchMedia=()=>({matches:true});
 w.HTMLElement.prototype.animate=function(){return {finished:Promise.resolve()}};
 const timer=w.setTimeout.bind(w);
 w.setTimeout=(f,ms)=>ms===8000?(watchdogs.push(f),0):timer(f,ms);
 if(mode!=='unsupported') {
  w.SpeechSynthesisUtterance=function(text){this.text=text};
  w.speechSynthesis={getVoices:()=>[],cancel:()=>{pending.length=0},speak:u=>{pending.push(u);u.onstart?.()}};
 }
 w.__questProfile='default';
 seedQuest(w,{path:'/test/',quest:'addition',range:RANGES[rangeName],
  active:{operation:'addition',a,b,mode:null}});
 for(const name of ['profiles.js','quest-range.js','addition-engine.js','cancellation-engine.js','addition-layout.js','theme-switch.js','prediction-engine.js','addition-moves.js','quest-geometry.js','pattern-victories.js','quest-progression.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','addition-quest.js'])w.eval(fs.readFileSync(path.join(__dirname,name),'utf8'));
 // Counting sequence logic runs at full fidelity; its visual floors
 // are zeroed so settle() is not a real-time wait per beat.
 for(const mode of Object.values(w.CountingPresentation.TIMING)){for(const k of Object.keys(mode))mode[k]=0;}
 return {w,pending,watchdogs,close:()=>dom.window.close()};
}
async function settleBanner(t){
 // The victory presentation gates the banner buttons until the
 // celebration settles; pump speech + real time until they enable.
 const d=t.w.document;
 for(let i=0;i<80 && d.querySelector('#new-mystery').disabled;i++){
  await new Promise(r=>setTimeout(r,50));
  const u=t.pending.shift(); if(u)u.onend();
  await flush();
 }
}
async function settle(t, errors=false){
 for(let i=0;i<200 && !['ready','complete'].includes(t.w.document.body.dataset.phase);i++) {
   await flush(); const u=t.pending.shift(); if(u)(errors?u.onerror:u.onend)();
   await new Promise(r=>setTimeout(r,10));
 }
 await flush(); assert(['ready','complete'].includes(t.w.document.body.dataset.phase));
}
const E=require('./addition-engine');
(async()=>{
 let checks=0;
 // --- Full 47+26 playthrough, exact trace, source right -> dest left ----
 {
  const t=boot(47,26),d=t.w.document;
  await settle(t);
  const sol=E.solve(47,26);
  assert.equal(d.querySelector('#total-badge').textContent,'Total stays the same');
  // No Move button anywhere: choice buttons are the only move trigger.
  assert(!d.querySelector('#move-btn'), 'Move button removed from the DOM');
  assert(!d.querySelector('.move-row'), 'move row removed');
  assert.equal(d.querySelectorAll('.obj.movable').length,0, 'objects carry no tap invite');
  assert(d.querySelector('#captions').textContent.includes('Tap a glowing button to move'), 'step-0 caption directs the child to the glowing buttons');
  assert.equal(d.querySelector('#left-size').textContent,'bigger');
  assert.equal(d.querySelector('#right-size').textContent,'smaller');
  // The word matches what it says: "bigger" is big, "smaller" is small.
  assert(d.querySelector('#left-size').classList.contains('bigger'));
  assert(d.querySelector('#right-size').classList.contains('smaller'));
  assert(d.querySelector('#new-mystery').hidden && d.querySelector('#new-mystery').disabled);
  // The celebration banner sits directly under the sticky equation bar
  // and holds the ONLY New Mystery button; the old bottom placement
  // is gone.
  assert(d.querySelector('.eqbar + [data-quest-banner-home] > #celebrate-banner'),
    'the celebration home sits directly under the equation bar');
  assert(d.querySelector('#celebrate-banner').contains(d.querySelector('#new-mystery')));
  assert.equal(d.querySelectorAll('#new-mystery').length,1);
  assert(!d.querySelector('.celebrate'), 'old bottom celebrate div removed');
  assert(d.querySelector('#celebrate-banner').hidden);
  assertNavigation(d);
  assert.equal(d.querySelectorAll('.eqbar .theme-pill').length,2);
  assert(d.querySelector('.eqbar #sound-toggle'), 'sound toggle in the equation bar');
  // The choice row: strategic choices at every range — 47+26 offers
  // {1,3,10,20} (MAKETEN 3 crosses only five), badge only, no landmark
  // pictures, names or scenery. The playthrough below drives the path
  // 1→2→20→3.
  const played={moves:[1,2,20,3],states:[{left:47,right:26},{left:48,right:25},{left:50,right:23},{left:70,right:3},{left:73,right:0}]};
  const choiceBtn=(k)=>[...d.querySelectorAll('.choice-btn')].find(b=>Number(b.dataset.choiceK)===k);
  const btns=[...d.querySelectorAll('.choice-btn')];
  assert.deepEqual(btns.map(b=>Number(b.dataset.choiceK)),[1,3,10,20], 'strategic: 47+26 offers {1,3,10,20}');
  assert(btns[0].querySelector('.choice-badge'), 'choice button carries a badge');
  assert.equal(btns[0].querySelector('.choice-num').textContent,'1', 'first badge numeral is 1 (the always-offered safe step)');
  assert.equal(d.querySelectorAll('.landmark').length,0, 'no landmark elements anywhere');
  assert.equal(d.querySelectorAll('#history-list .history-line').length,1, 'history starts with the start line only');
  assert(d.querySelector('#history-list .history-line').textContent.includes('47 + 26'), 'history start line names the problem');
  for(let i=0;i<played.moves.length;i++) {
   const btn=choiceBtn(played.moves[i]);
   assert(btn, `strategic button shows move ${i} (${played.moves[i]}) before it is played`);
   btn.click(); btn.click(); btn.click(); // rapid triple-tap must equal one move
   d.querySelector('.theme-pill:not([aria-pressed="true"])').click(); d.querySelector('#new-mystery').click();
   assert.equal(d.body.dataset.phase,'moving');
   assert(btn.disabled);assert(d.querySelector('.theme-pill').disabled);
   assert(d.querySelector('.choice-btn').disabled, 'choice buttons locked while a move is in flight');
   assert.equal(d.querySelectorAll('.obj.speaking').length,played.moves[i]);
   // Synchronized counting: the first spoken word establishes the
   // starting count (or continues the sequence) as movement begins.
   assert.equal(t.pending.length,0);
   assert(!d.querySelector('#new-mystery').classList.contains('show'));
   for(let w=0;w<100 && !t.pending.length;w++){await flush();await new Promise(r=>setTimeout(r,10));}
   assert(t.pending.length>0);
   // First words are whole quantities: establish 47, then continue
   // without repeating the last pair (49, 60, 71). No answer narration.
   const expectedLeft = ['forty-seven','forty-nine','sixty','seventy-one'][i];
   assert.equal(t.pending[0].text,expectedLeft);
   await settle(t);
   assert.equal(+d.querySelector('#left-num').textContent,played.states[i+1].left);
   assert.equal(+d.querySelector('#right-num').textContent,played.states[i+1].right);
   assert.equal(d.querySelectorAll('#left-grid .obj').length,played.states[i+1].left);
   assert.equal(d.querySelectorAll('#right-grid .obj').length,played.states[i+1].right);
   assert.equal(d.querySelector('#total-badge').textContent,'Total stays the same');
   assert.equal(d.querySelectorAll('#left-grid .obj').length+d.querySelectorAll('#right-grid .obj').length,73);
   // History grows one line per move, in order, with the move noted.
   assert.equal(d.querySelectorAll('#history-list .history-line').length,i+2, 'history grows one line per move');
   // Captions count whole quantities by denomination step.
   const cap=d.querySelector('#captions').textContent;
   assert(/Counting by (ones|tens): \d+, \d+/.test(cap) ||
     (i===played.moves.length-1 && /The answer is/.test(cap)),
     `whole-quantity caption: ${cap}`);
   checks++;
  }
  assert.equal(d.querySelector('#eq-q').textContent,'73');
  assert.equal(d.querySelector('#cheer').hidden,false);
  assert(d.querySelector('#cheer').textContent.includes('47 + 26 = 73'));
  assert.equal(d.querySelector('#celebrate-banner').hidden,false);
  assert(d.querySelector('#celebrate-banner').classList.contains('show'));
  await settleBanner(t);
  assert(!d.querySelector('#new-mystery').hidden && !d.querySelector('#new-mystery').disabled);
  assert(d.querySelector('#new-mystery').classList.contains('show'));
  // Range 2–20 attains both genuine categories, so the banner is
  // the star/regroup/chest fork (independent answers seeded on).
  assert.deepEqual(['new-mystery','regroup-mystery','super-mystery'].map(id=>d.querySelector('#'+id).dataset.patternStamp),
   ['star','regroup','chest'], 'banner fork offers star, regroup and chest');
  assert(['regroup-mystery','super-mystery'].every(id=>!d.querySelector('#'+id).hidden && !d.querySelector('#'+id).disabled),
   'fork buttons enable with New Mystery after the presentation');
  assert.equal(d.body.dataset.phase,'complete');
  assert.equal(d.querySelector('#moved-tally').textContent,'Moved over: 2 tens · 6 ones');
  t.close();
 }
 // --- Tapping a choice button IS the move: 47+26 via the buttons -----------
 {
  const t=boot(47,26),d=t.w.document;
  await settle(t);
  const btn=[...d.querySelectorAll('.choice-btn')].find(b=>Number(b.dataset.choiceK)===1);
  assert(btn, 'choice button for 1 exists');
  btn.click();
  assert.equal(d.body.dataset.phase,'moving');
  assert(btn.disabled, 'tapped button locks while its move is in flight');
  assert.equal(d.querySelectorAll('.obj.speaking').length,1);
  assert.equal(t.pending.length,0, 'no pre-move amount announcement via button either');
  await settle(t);
  assert.equal(+d.querySelector('#left-num').textContent,48);
  assert.equal(+d.querySelector('#right-num').textContent,25);
  assert(!d.querySelector('.choice-btn').disabled, 'choice buttons unlock after the move');
  // A second move keeps the total, and the offers now include 2 and 10.
  assert.deepEqual([...d.querySelectorAll('.choice-btn')].map(b=>Number(b.dataset.choiceK)),[1,2,10,20], 'offers rebuild to {1,2,10,20} at 48+25');
  const btn2=[...d.querySelectorAll('.choice-btn')].find(b=>Number(b.dataset.choiceK)===2);
  btn2.click();
  await settle(t);
  assert.equal(+d.querySelector('#left-num').textContent,50);
  assert.equal(+d.querySelector('#right-num').textContent,23);
  checks++; t.close();
 }
 // --- 26+47: the other direction — source left, dest right ---------------
 {
  const t=boot(26,47),d=t.w.document;
  await settle(t);
  const sol=E.solve(26,47);
  assert.equal(d.querySelector('#left-size').textContent,'smaller');
  assert.equal(d.querySelector('#right-size').textContent,'bigger');
  assert(d.querySelector('#left-size').classList.contains('smaller'));
  assert(d.querySelector('#right-size').classList.contains('bigger'));
  for(let i=0;i<26;i++) {
   d.querySelector('.choice-btn').click();
   await settle(t);
   assert.equal(+d.querySelector('#left-num').textContent,26-(i+1));
   assert.equal(+d.querySelector('#right-num').textContent,47+(i+1));
   checks++;
  }
  assert.equal(d.querySelector('#eq-q').textContent,'73');
  assert.equal(d.body.dataset.phase,'complete');
  t.close();
 }
 // --- Equal case 30+30: source right, "Same size" -------------------------
 {
  const t=boot(30,30),d=t.w.document;
  await settle(t);
  assert(d.querySelector('#captions').textContent.includes('Tap a glowing button to move'), 'strategic intro names the glowing buttons (the Same-size caption is guided-only)');
  assert.equal(d.querySelector('#left-size').textContent,'same size');
  assert.equal(d.querySelector('#right-size').textContent,'same size');
  assert(d.querySelector('#left-size').classList.contains('same'));
  assert(d.querySelector('#right-size').classList.contains('same'));
  const ten=[...d.querySelectorAll('.choice-btn')].find(b=>Number(b.dataset.choiceK)===10);
  assert(ten, 'equal sides offer the intact ten (legal FINISH 30 sits alongside)');
  ten.click(); await settle(t);
  assert.equal(+d.querySelector('#left-num').textContent,40);
  assert.equal(+d.querySelector('#right-num').textContent,20);
  const finish=[...d.querySelectorAll('.choice-btn')].find(b=>Number(b.dataset.choiceK)===20);
  assert(finish, 'at 40+20 FINISH 20 applies');
  finish.click(); await settle(t);
  assert.equal(d.querySelector('#eq-q').textContent,'60');
  assert.equal(d.querySelectorAll('#right-grid .obj').length,0);
  assert.equal(d.querySelectorAll('#left-grid .obj').length,60);
  checks++; t.close();
 }
 // --- Zero case 47+0: no moves, celebrate immediately ----------------------
 {
  const t=boot(47,0),d=t.w.document;
  await settle(t);
  assert.equal(d.querySelector('#eq-q').textContent,'47');
  assert(d.querySelector('#new-mystery').classList.contains('show'));
  assert.equal(d.body.dataset.phase,'complete');
  checks++; t.close();
 }
 // --- Regroup both directions ----------------------------------------------
 for(const [a,b] of [[69,4],[4,69]]) {
  const t=boot(a,b),d=t.w.document;
  await settle(t);
  const sol=E.solve(a,b);
  d.querySelector('.choice-btn').click(); await flush();
  // The regrouping move counts whole quantities through the ten:
  // 69,4 -> 70,3 (or mirrored), caption names the composed ten.
  assert(!d.querySelector('#captions').textContent.includes('became'),
    'boundary note is not revealed before the beat');
  const seen=[];
  for(let w=0;w<100 && seen.length<4;w++){
    await flush();
    const u=t.pending.shift();
    if(u){seen.push(u.text);u.onend();}
    await new Promise(r=>setTimeout(r,10));
  }
  assert.deepEqual(seen, a===69 ? ['sixty-nine','four','seventy','three'] : ['four','sixty-nine','three','seventy'],
    'regroup counts whole quantities through ten, heard: '+seen.join(', '));
  assert(d.querySelector('#captions').textContent.includes('10 ones became 1 ten'),
    'boundary note captioned at the final beat');
  await settle(t);
  for(let i=1;i<sol.moves.length;i++){d.querySelector('.choice-btn').click();await settle(t);}
  assert.equal(d.querySelector('#eq-q').textContent,'73');
  checks++; t.close();
 }
 // --- Tapping the source group does NOT move; only a button moves -------
 {
  const t=boot(47,26),d=t.w.document;
  await settle(t);
  // No tap invite on the objects at all — the choice buttons carry it.
  assert.equal(d.querySelectorAll('.obj.movable').length,0);
  const srcObj=d.querySelector('#right-grid .obj');
  assert(srcObj, 'a source object exists to tap');
  srcObj.click(); await flush();
  assert.equal(+d.querySelector('#left-num').textContent,47);
  assert.equal(+d.querySelector('#right-num').textContent,26);
  assert.equal(d.body.dataset.phase,'ready');
  // Tapping a non-moving object in the destination does nothing either.
  const plain=d.querySelector('#left-grid .obj');
  plain.click(); await flush();
  assert.equal(d.querySelector('#left-num').textContent,'47');
  assert.equal(d.body.dataset.phase,'ready');
  // Only a choice-button tap moves (the first button is the
  // always-offered 1 in strategic mode).
  d.querySelector('.choice-btn').click(); await settle(t);
  assert.equal(+d.querySelector('#left-num').textContent,48);
  assert.equal(+d.querySelector('#right-num').textContent,25);
  checks++; t.close();
 }
 // --- Theme switch keeps counts ---------------------------------------------
 {
  const t=boot(47,26),d=t.w.document;
  await settle(t);
  const btn1=[...d.querySelectorAll('.choice-btn')].find(b=>Number(b.dataset.choiceK)===1);
  btn1.click(); await settle(t);
  d.querySelector('[data-theme="mermaids"]').click(); await flush();
  assert.equal(+d.querySelector('#left-num').textContent,48);
  assert.equal(+d.querySelector('#right-num').textContent,25);
  assert.equal(d.querySelectorAll('#left-grid .obj').length,48);
  assert.equal(d.querySelectorAll('#right-grid .obj').length,25);
  // The next moves survive the theme switch — the 2 is still offered.
  assert.deepEqual([...d.querySelectorAll('.choice-btn')].map(b=>Number(b.dataset.choiceK)),[1,2,10,20], 'offers survive the theme switch');
  // Mermaid theme: the button badge uses the mermaid symbol.
  assert(d.querySelector('.choice-btn svg use').getAttribute('href') === '#mermaid-teal', 'mermaid badge icons are the left-side mermaid symbol');
  checks++; t.close();
 }
 // --- Speech-failure recovery (mirror of Cancellation Quest) -----------------
 for(const failure of ['error','mute','timeout','unsupported']) {
  const t=boot(9,5,failure),d=t.w.document;
  d.querySelector('.choice-btn').click();await flush();
  if(failure==='mute')d.querySelector('#sound-toggle').click();
  if(failure==='timeout') { t.watchdogs[0](); await flush(); }
  await settle(t,failure==='error');
  assert.equal(d.querySelector('#left-num').textContent,'10');assert(!d.querySelector('.choice-btn').disabled);
  t.close(); checks++;
 }
 // --- Strategic smoke: range 10–50, 35+45 offers {1,5,10,30}; 10→20→5 solves ---
 {
  const t=boot(35,45,'speech','medium'),d=t.w.document;
  await settle(t);
  const ks=[...d.querySelectorAll('.choice-btn')].map(b=>Number(b.dataset.choiceK));
  assert.deepEqual(ks,[1,5,10,30], '35+45 offers {1,5,10,30}');
  assert(d.querySelector('#captions').textContent.includes('glowing button'), 'strategic intro names the glowing buttons');
  d.querySelector('.choice-btn[data-choice-k="10"]').click(); await settle(t);
  assert.equal(d.querySelector('#left-num').textContent,'25', 'taking 10 leaves 25 on the source');
  assert.equal(d.querySelector('#right-num').textContent,'55', 'taking 10 reaches 55 on the destination');
  assert.deepEqual([...d.querySelectorAll('.choice-btn')].map(b=>Number(b.dataset.choiceK)),[1,5,10,20], 'at 25+55 the offers are {1,5,10,20}');
  d.querySelector('.choice-btn[data-choice-k="20"]').click(); await settle(t);
  assert.equal(d.querySelector('#left-num').textContent,'5', 'taking 20 leaves 5 on the source');
  assert.equal(d.querySelector('#right-num').textContent,'75', 'taking 20 reaches 75 on the destination');
  assert.deepEqual([...d.querySelectorAll('.choice-btn')].map(b=>Number(b.dataset.choiceK)),[1,5], 'at 5+75 the legal FINISH sits with 1');
  d.querySelector('.choice-btn[data-choice-k="5"]').click(); await settle(t);
  assert.equal(d.body.dataset.phase,'complete', '10 then 20 then 5 solves 35+45');
  assert.equal(d.querySelector('#eq-q').textContent,'80');
  checks++; t.close();
 }
 console.log(`UI: ${checks} move/recovery cases passed; both directions, exact traces, rapid taps, gating, theme, equal/zero/regroup cases, choice-button-only moves, source-tap does nothing, captions and failures verified.`);
})().catch(e=>{console.error(e);process.exitCode=1});
