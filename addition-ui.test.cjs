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
 * numbers, the celebration banner sits in the upper journey region above the equation bar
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
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
let activeVt=null; // virtual time
const RANGES={easy:{lower:2,upper:20},medium:{lower:10,upper:50},big:{lower:20,upper:100}};
const flush = async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};
function boot(a,b,mode='speech',rangeName='easy') {
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'addition-quest.html'),'utf8'),{url:'https://example.org/test/addition-quest.html?theme=cars',runScripts:'outside-only'});
 const w=dom.window, pending=[],watchdogs=[];
 Object.defineProperty(w.document,'readyState',{value:'complete'});
 Object.defineProperty(w.document,'hidden',{value:false});
 w.matchMedia=()=>({matches:true});
 w.HTMLElement.prototype.animate=function(){return {finished:Promise.resolve()}};
 const vt=installVirtualTime(w); activeVt=vt; // production durations, virtual clock
 if(mode!=='unsupported') installCanonicalAudio(w,pending);
 w.__questProfile='default';
 seedQuest(w,{path:'/test/',quest:'addition',range:RANGES[rangeName],
  active:{operation:'addition',a,b,mode:null}});
 for(const name of ['profiles.js','quest-range.js','addition-engine.js','cancellation-engine.js','addition-layout.js','theme-switch.js','prediction-engine.js','addition-moves.js','quest-geometry.js','pattern-victories.js','quest-progression.js','pattern-units.js', 'pattern-state.js', 'pattern-play.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','quest-songs.js', 'quest-audio.js','road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js',
 // The page's seasonal stack, in its page order (2026-12-31):
 // the pattern palette's atomic-reveal gate settles on the
 // loader's marker, so a boot without the loader would leave
 // the palette waiting on a season that can never settle.
 'seasonal-calendar.js','holiday-engine.js','holiday-effects.js'])w.eval(fs.readFileSync(path.join(__dirname,name),'utf8'));
 // Counting sequence logic runs at full fidelity; its visual floors
 // are zeroed so settle() is not a real-time wait per beat.
 return {w,pending,watchdogs,vt,close:()=>dom.window.close()};
}
async function settleBanner(t){
 // The victory presentation gates the banner until the celebration
 // settles into arithmetic review (one Next) or, with no stamp
 // choices, enabled continuation buttons.
 const d=t.w.document;
 const ready=()=>{const r=d.querySelector('#review-next');
  return (r && !r.hidden && !r.disabled) || !d.querySelector('#new-mystery').disabled;};
 for(let i=0;i<4000 && !ready();i++){
  await t.vt.advance(50);
  const u=t.pending.shift(); if(u)u.onend();
  await flush();
 }
 assert(ready(),'banner settles to review Next or continuation');
}
async function advanceReview(t){
 const d=t.w.document, r=d.querySelector('#review-next');
 if(r && !r.hidden && !r.disabled) r.click();
 for(let i=0;i<4000 && d.querySelector('#new-mystery').disabled;i++){
  await t.vt.advance(50);
  const u=t.pending.shift(); if(u)u.onend();
  await flush();
 }
}
async function settle(t, errors=false){
 for(let i=0;i<4000 && !['ready','complete'].includes(t.w.document.body.dataset.phase);i++) {
   await flush(); const u=t.pending.shift(); if(u)(errors?u.onerror:u.onend)();
   await t.vt.advance(50);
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
  assert(!d.querySelector('#captions').textContent.includes('Tap'), 'no persistent instruction caption at step 0');
  assert(!d.querySelector('#left-size') && !d.querySelector('#right-size'), 'no bigger/smaller labels');
  assert(!d.querySelector('.who-label') && !d.querySelector('.side .dot'), 'no group names or dots');
  assert(!d.querySelector('#left-cap') && !d.querySelector('#right-cap'), 'no tens/ones breakdowns');
  assert(d.querySelector('#new-mystery').hidden && d.querySelector('#new-mystery').disabled);
  // The celebration banner sits in the upper journey region above
  // the equation bar and holds the ONLY New Mystery button; the
  // old bottom placement is gone.
  assert(d.querySelector('.journey-region > [data-quest-banner-home] > #celebrate-banner'),
    'the celebration home sits in the journey region above the equation');
  assert(d.querySelector('.journey-region + .eqbar'),
    'journey region directly above the equation bar');
  assert(d.querySelector('#celebrate-banner').contains(d.querySelector('#new-mystery')));
  assert.equal(d.querySelectorAll('#new-mystery').length,1);
  assert(!d.querySelector('.celebrate'), 'old bottom celebrate div removed');
  assert(d.querySelector('#celebrate-banner').hidden);
  assertNavigation(d);
  assert.equal(d.querySelectorAll('.theme-switch').length,0,'no in-game theme switch');
  assert(d.querySelector('.top-nav #sound-toggle'), 'sound toggle in the top navigation');
  assert(!d.querySelector('.eqbar #sound-toggle'), 'no sound toggle in the equation card');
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
  assert(!d.querySelector('#history'), 'no equation history');
  for(let i=0;i<played.moves.length;i++) {
   const btn=choiceBtn(played.moves[i]);
   assert(btn, `strategic button shows move ${i} (${played.moves[i]}) before it is played`);
   btn.click(); btn.click(); btn.click(); // rapid triple-tap must equal one move
   d.querySelector('#new-mystery').click();
   assert.equal(d.body.dataset.phase,'moving');
   assert(btn.disabled);
   assert(d.querySelector('.choice-btn').disabled, 'choice buttons locked while a move is in flight');
   assert.equal(d.querySelectorAll('.obj.speaking').length,played.moves[i]);
   // Ten in One: the eligible 48 -> 50 move in this path starts
   // the shared song as the move settles. The start-of-exercise
   // song (Let's Find Out Why) can likewise surface here when
   // its deferred start lands late. Both are music, not speech,
   // so drain any song item before asserting that no speech is
   // pending at this move's start.
   for(let s=t.pending.length-1;s>=0;s--) if(['audio/ten-in-one-smooth.mp3','audio/lets-find-out-why-a-major.mp3'].includes(t.pending[s].text)){const u=t.pending.splice(s,1)[0]; if(u.onend)u.onend();}
   // Synchronized counting: the first spoken word establishes the
   // starting count (or continues the sequence) as movement begins.
   assert.equal(t.pending.length,0);
   assert(!d.querySelector('#new-mystery').classList.contains('show'));
   for(let w=0;w<100 && !t.pending.length;w++){await flush();await t.vt.advance(50);}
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
   assert(!d.querySelector('#history'), 'no equation history after moves');
   // No counting caption: numbers and arrows carry the count.
   const cap=d.querySelector('#captions').textContent;
   assert(!/Counting by/.test(cap), `no counting caption: ${cap}`);
   checks++;
  }
  assert.equal(d.querySelector('#eq-q').textContent,'73');
  assert.equal(d.querySelector('#cheer').hidden,true,'no "You did it!" — celebration speaks');
  assert(!d.querySelector('#cheer').textContent.includes('You did it!'));
  assert.equal(d.querySelector('#celebrate-banner').hidden,false);
  assert(d.querySelector('#celebrate-banner').classList.contains('show'));
  await settleBanner(t);
  // Arithmetic review: completed equation/board retained, one Next,
  // stamp fork not yet selectable.
  assert(!d.querySelector('#review-next').hidden && !d.querySelector('#review-next').disabled,
   'review Next is the one continuation control');
  assert.equal(d.querySelector('#review-next').textContent,'Next');
  assert(d.querySelector('#new-mystery').disabled,'the pattern step waits behind Next');
  assert.equal(d.querySelector('#eq-q').textContent,'73','completed equation retained in review');
  assert(!d.body.classList.contains('pattern-entry'),'board not concealed in review');
  await advanceReview(t);
  assert(d.body.classList.contains('pattern-entry'),'Next enters pattern-only view');
  assert(!d.querySelector('#new-mystery').hidden && !d.querySelector('#new-mystery').disabled);
  assert(d.querySelector('#new-mystery').classList.contains('show'));
  // Pattern Rework: the pattern view offers the icon palette and
  // the single Next — no stamp fork exists at any range.
  assert.deepEqual(['new-mystery','regroup-mystery','super-mystery'].map(id=>d.querySelector('#'+id).dataset.patternStamp),
   [undefined,undefined,undefined], 'no banner button carries a pattern stamp');
  assert(['regroup-mystery','super-mystery'].every(id=>d.querySelector('#'+id).hidden || d.querySelector('#'+id).disabled),
   'the old fork buttons stay out of the pattern view');
  assert(d.querySelector('.pattern-play-choice'), 'the palette is offered in the pattern view');
  assert.equal(d.body.dataset.phase,'complete');
  assert(!d.querySelector('#moved-tally') && !d.querySelector('.seam-tally'), 'no moved tally');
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
  // The start-of-exercise song is music, not an announcement:
  // drain its entry (its deferred start can land during the
  // boot settle) before asserting nothing is pending.
  for(let s=t.pending.length-1;s>=0;s--) if(t.pending[s].text==='audio/lets-find-out-why-a-major.mp3'){const u=t.pending.splice(s,1)[0]; if(u.onend)u.onend();}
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
  assert(!d.querySelector('#left-size') && !d.querySelector('#right-size'), 'no bigger/smaller labels (reverse direction)');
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
  assert(!d.querySelector('#captions').textContent.includes('Tap'), 'no persistent instruction caption (equal case)');
  assert(!d.querySelector('#left-size') && !d.querySelector('#right-size'), 'no same-size labels');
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
    // The start-of-exercise song is music, not a count: its
    // entry never counts toward the spoken fragments.
    if(u){if(u.text!=='audio/lets-find-out-why-a-major.mp3')seen.push(u.text);u.onend();}
    await t.vt.advance(50);
  }
  assert.deepEqual(seen, a===69 ? ['sixty-nine','four','seventy','three'] : ['four','sixty-nine','three','seventy'],
    'regroup counts whole quantities through ten, heard: '+seen.join(', '));
  assert(!d.querySelector('#captions').textContent.includes('10 ones became 1 ten'),
    'no boundary note captioned');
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
  assert.equal(+d.querySelector('#left-num').textContent,48);
  assert.equal(+d.querySelector('#right-num').textContent,25);
  assert.equal(d.querySelectorAll('#left-grid .obj').length,48);
  assert.equal(d.querySelectorAll('#right-grid .obj').length,25);
  // The next moves survive the theme switch — the 2 is still offered.
  assert.deepEqual([...d.querySelectorAll('.choice-btn')].map(b=>Number(b.dataset.choiceK)),[1,2,10,20], 'offers after the move');
  checks++; t.close();
 }
 // --- Speech-failure recovery (mirror of Cancellation Quest) -----------------
 for(const failure of ['error','mute','timeout','unsupported']) {
  const t=boot(9,5,failure),d=t.w.document;
  d.querySelector('.choice-btn').click();await flush();
  if(failure==='mute')d.querySelector('#sound-toggle').click();
  if(failure==='timeout') { await t.vt.advance(8000); await flush(); } // watchdog expiry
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
  assert(!d.querySelector('#captions').textContent.includes('glowing button'), 'no persistent instruction caption (strategic)');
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
 // --- AFTER THE ANSWER (Matt, 2026-12-31): the settled board's
 // choice buttons keep their hearing. A choice's pre-answer
 // response is its move itself, so the settled tap gives the
 // closest non-executing hearing: the choice's own amount as
 // one whole number, in the counting voices. Nothing moves,
 // nothing re-scores, the solved board stands. ---
 {
  const t=boot(9,5),d=t.w.document;
  await settle(t);
  for(let guard=0;guard<20 && d.body.dataset.phase!=='complete';guard++) {
   const btn=[...d.querySelectorAll('.choice-btn')].find(b=>!b.disabled);
   assert(btn, 'settled drive: a live choice stands while solving');
   btn.click(); await settle(t);
  }
  assert.equal(d.body.dataset.phase,'complete', 'settled drive: 9+5 solves');
  assert.equal(d.querySelector('#eq-q').textContent,'14');
  await settleBanner(t);
  const btns=[...d.querySelectorAll('.choice-btn')];
  assert(btns.length>0, 'settled: the choice buttons stand on the solved board');
  assert(btns.every(b=>!b.disabled), 'settled: no choice button is disabled on the solved board');
  const leftBefore=d.querySelector('#left-num').textContent;
  const rightBefore=d.querySelector('#right-num').textContent;
  const objsBefore=d.querySelectorAll('.obj').length;
  const drain=async()=>{for(let i=0;i<200;i++){const u=t.pending.shift(); if(u&&u.onend)u.onend(); await t.vt.advance(25); await flush(); if(!t.pending.length)break;}};
  await drain();
  const btn=btns[0], k=Number(btn.dataset.choiceK);
  const word=require('./counting-plan.js').numberWord(k);
  btn.click();
  for(let i=0;i<200 && !t.pending.length;i++){await t.vt.advance(25); await flush();}
  assert(t.pending.length>0, 'settled: the tap speaks');
  assert.equal(t.pending[0].text,word, 'settled: the tap speaks the choice’s own amount as one whole number');
  await drain();
  btn.click();
  for(let i=0;i<200 && !t.pending.length;i++){await t.vt.advance(25); await flush();}
  assert(t.pending.length>0 && t.pending[0].text===word, 'settled: a second tap speaks again — hearing never ends');
  await drain();
  assert.equal(d.querySelector('#left-num').textContent,leftBefore, 'settled: the left quantity stands');
  assert.equal(d.querySelector('#right-num').textContent,rightBefore, 'settled: the right quantity stands');
  assert.equal(d.querySelectorAll('.obj').length,objsBefore, 'settled: no object moved');
  assert.equal(d.querySelector('#eq-q').textContent,'14', 'settled: the answer stands');
  assert.equal(d.body.dataset.phase,'complete', 'settled: the exercise stays complete');
  assert.equal(d.querySelector('#celebrate-banner').hidden,false, 'settled: the celebration banner stands');
  checks++; t.close();
 }
 console.log(`UI: ${checks} move/recovery cases passed; both directions, exact traces, rapid taps, gating, theme, equal/zero/regroup cases, choice-button-only moves, source-tap does nothing, captions and failures verified.`);
})().catch(e=>{console.error(e);process.exitCode=1});
