'use strict';
/* Quest completion — final flights, surviving objects, restart.
 * Specific problems are seeded as already-committed active exercises
 * under a v2 parent configuration (guided + free, independent answers
 * on, single-operation pinning, range covering the problem); URLs
 * carry only the theme. The strategic-moves modules are omitted, so
 * play is guided one engine move at a time, as this suite drives it. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const {seedQuest,installVirtualTime}=require('./quest-test-harness.cjs');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const tick=()=>new Promise(setImmediate);
function boot(game,theme,a,b,range={lower:0,upper:100}){
 // pretendToBeVisual: the win presentation is acknowledged only after
 // a visible beat, which a hidden jsdom document would defer forever.
 const dom=new JSDOM(read(game+'-quest.html'),{url:`https://example.test/test/${game}-quest.html?theme=${theme}`,runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,d=w.document,pending=[];
 const vt=installVirtualTime(w);activeVt=vt;
 Object.defineProperty(d,'readyState',{value:'complete'});w.matchMedia=()=>({matches:true});
 w.HTMLElement.prototype.animate=()=>({finished:Promise.resolve()});
 // jsdom rects are all zero; the win presentation is acknowledged
 // only after a visible beat, so give the celebration stage a real
 // in-viewport rect (everything else keeps jsdom's zero rect).
 const zeroRect=w.HTMLElement.prototype.getBoundingClientRect;
 w.HTMLElement.prototype.getBoundingClientRect=function(){
  return this.classList&&this.classList.contains('qc-stage')
   ? {x:0,y:0,top:0,left:0,right:320,bottom:200,width:320,height:200}
   : zeroRect.call(this);
 };
 const style=d.createElement('style');style.textContent=read(game+'-quest.css')+'\n'+read('storybook.css');d.head.append(style);
 w.SpeechSynthesisUtterance=function(text){this.text=text;};
 w.speechSynthesis={getVoices:()=>[],cancel(){pending.length=0;},speak:u=>{pending.push(u);u.onstart?.();}};
 w.__questProfile='default';
 seedQuest(w,{path:'/test/',quest:game,range,active:{operation:game,a,b,mode:null}});
 for(const f of ['little-treasures.js','quest-celebration.js','profiles.js','quest-range.js','addition-engine.js','cancellation-engine.js',game+'-layout.js', ...(game === 'cancellation' ? ['cancellation-board.js'] : []), 'quest-geometry.js','theme-switch.js','prediction-engine.js','pattern-victories.js','quest-progression.js','pattern-units.js', 'pattern-state.js', 'pattern-play.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','quest-songs.js', 'quest-audio.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js',game+'-quest.js'])w.eval(read(f));
 return {w,d,pending,vt,close:()=>w.close()};
}
let activeVt=null;const sleep=ms=>activeVt.advance(ms); // virtual time, production TIMING intact
async function settle(t){
 activeVt=t.vt;
 for(let i=0;i<30000;i++){ // bounded virtual-time condition check
  await tick();
  if(['narrating','celebrating'].includes(t.d.body.dataset.phase)){
   // Addition hides its landmark strips; Subtraction hides its one
   // choice row — same rule, different element.
   for(const strip of t.d.querySelectorAll('.landmark-strip, .choice-row')){
    const style=t.w.getComputedStyle(strip);
    assert.equal(style.visibility,'hidden','audio wait hides destinations');
    assert.notEqual(style.display,'none','audio wait preserves destination space');
    assert.equal(style.pointerEvents,'none','invisible destinations cannot intercept taps');
   }
  }
  const u=t.pending.shift();if(u)u.onend();
  await sleep(100);
  if(t.d.body.dataset.phase==='ready'&&!t.pending.length)return;
  if(t.d.body.dataset.phase==='complete'&&!t.pending.length){
   // The win presentation gates New Mystery until it is
   // acknowledged after its visible beat; wait that out in
   // virtual time rather than declaring completion early.
   const review=t.d.querySelector('#review-next');
   if(!t.d.querySelector('#new-mystery').disabled ||
      (review&&!review.hidden&&!review.disabled))return;
   await sleep(50);
  }
 }
 throw Error('Quest failed to settle: '+t.d.body.dataset.phase);
}
function strips(t,hidden){for(const s of t.d.querySelectorAll('.landmark-strip, .choice-row')){const style=t.w.getComputedStyle(s);assert.equal(style.display==='none',hidden);if(!hidden)assert.equal(style.visibility,'visible','destinations visible when ready/moving');}}
(async()=>{
 let cases=0;
 for(const game of ['addition','cancellation'])for(const theme of ['cars','mermaids'])for(const [a,b]of [[47,26],[26,47],[10,10],[0,0],[7,0],[0,7],[99,99]]){
  if(game==='cancellation'&&b>a)continue;
  const t=boot(game,theme,a,b),d=t.d,E=require('./'+game+'-engine'),solution=E.solve(a,b);await settle(t);
  for(const [moveIndex,move]of solution.moves.entries()){
   strips(t,false);
   assert.equal(d.querySelectorAll('[data-flight-target]').length,0,'ready has no stale flight target');
   const buttons=[...d.querySelectorAll('.landmark, .choice-btn')],target=buttons[(cases+moveIndex)%buttons.length];
   target.click();strips(t,false);
   assert.equal(d.querySelectorAll('[data-flight-target]').length,1,'exactly one selected destination');
   assert(target.hasAttribute('data-flight-target'));
   for(const button of buttons){
    const style=t.w.getComputedStyle(button);
    assert.equal(style.visibility,button===target?'visible':'hidden','only selected destination stays visible during flight');
    assert.notEqual(style.display,'none','hidden destinations keep their layout slots');
    if(button!==target)assert.equal(style.pointerEvents,'none');
   }
   assert.equal(d.body.dataset.phase,'moving','strips remain during final flight');
   assert.ok([...d.querySelectorAll('.landmark, .choice-btn')].every(b=>b.disabled));
   if(moveIndex===0){
    d.querySelector('#sound-toggle').click();
    assert.equal(t.w.getComputedStyle(target).visibility,'visible','muting during flight retains its destination');
    d.querySelector('#sound-toggle').click();
   }
   await settle(t);
  }
  assert.equal(d.body.dataset.phase,'complete');strips(t,true);assert.equal(d.querySelectorAll('[data-flight-target]').length,0,'completion clears selection');
  assert.equal(Number(d.querySelector('#eq-q').textContent),solution.answer);
  const surviving=game==='addition'?a+b:Math.abs(a-b);
  assert.equal(d.querySelectorAll('.grid .obj').length,surviving,'every surviving object retained');
  assert.notEqual(t.w.getComputedStyle(d.querySelector('.equation')).display,'none');
  const review=d.querySelector('#review-next');
  if(review&&!review.hidden&&!review.disabled){
   assert.equal(d.querySelector('#new-mystery').disabled,true,'stamp choices wait behind review Next');
   assert(!d.body.classList.contains('pattern-entry'),'completed board retained in review');
   review.click();
   assert(d.body.classList.contains('pattern-entry'),'Next enters pattern-only view');
  }
  const next=d.querySelector('#new-mystery');assert.equal(next.hidden,false);assert.equal(next.disabled,false);assert.equal(d.querySelector('#celebrate-banner').hidden,false);
  strips(t,true);assert.equal(Number(d.querySelector('#eq-q').textContent),solution.answer,'final answer retained');
  t.w.Math.random=()=>.4;next.click();await settle(t);assert.equal(d.body.dataset.phase,'ready');
  // Pattern Rework: the exercise after a first win is the
  // rotation's Super Mystery — hidden, keypad open, destinations
  // disabled while hidden. Anything else is an ordinary ready.
  if(d.body.classList.contains('super-hidden')){
   assert.equal(d.querySelector('#keypad-sheet').hidden,false,'rotation Super opens its keypad');
   assert.ok([...d.querySelectorAll('.landmark, .choice-btn')].every(b=>b.disabled),'destinations disabled while hidden');
  }else{
   strips(t,false);assert.ok([...d.querySelectorAll('.landmark, .choice-btn')].every(b=>!b.disabled));
  }
  assert.equal(next.hidden,true);assert.equal(d.querySelector('#eq-q').textContent,'?');
  t.close();cases++;
 }
 for (const theme of ['cars', 'mermaids']) {
  // Range 0-20 covers 7-0 and keeps the repeated New Mystery draws
  // small, as the dance-variety loop expects.
  const t = boot('cancellation', theme, 7, 0, {lower: 0, upper: 20}), {d, w} = t;
  const stage = () => d.querySelector('#celebrate-banner .difference-stage');
  const actor = () => stage().querySelector('.difference-actor');
  try {
   const order = [];
   for (let i = 0; i < 7; i++) {
    /* One combined drive per win (one post-win screen,
     * 2027-01-02): solve by moves when a board stands
     * (a rotation Super is Peeked first — it cannot be
     * solved by moves), catch the celebration stage while
     * the win presents, and run until the win's screen
     * settles — the pattern visit standing on it, or the
     * review fallback. The stage pins below read the
     * caught element: after the settle, the visit stands
     * where the stage was and the stage has retired. (The
     * first win is the seeded 7 − 0, which completes at
     * boot: its presentation is caught the same way.) */
    let stageEl = null, peeked = false;
    const screenSettled = () =>
     d.body.classList.contains('pattern-entry') ||
     (() => { const r = d.querySelector('#review-next');
       return r && !r.hidden && !r.disabled; })();
    for (let guard = 0; guard < 2400 && !screenSettled(); guard++) {
     if (!peeked && d.body.classList.contains('super-hidden')) {
      d.querySelector('#super-peek-btn').click(); peeked = true;
     } else if (d.body.dataset.phase === 'ready') {
      d.querySelector('.choice-btn').click();
     }
     await tick();
     const u = t.pending.shift(); if (u) u.onend();
     await t.vt.advance(50);
     if (!stageEl) stageEl = stage();
    }
    assert(stageEl, 'the win presented its stage');
    assert.equal(stageEl.getAttribute('aria-hidden'), 'true');
    assert(!stageEl.closest('.grid') && !stageEl.querySelector('.obj'));
    assert(d.querySelector('#side-left.difference-found #left-num'));
    assert.equal(d.querySelectorAll('.stars').length, 0, 'ordinary wins use the stage performance instead of a particle burst');
    assert(stageEl.dataset.composition, 'stage carries a composition');
    assert(stageEl.dataset.motif, 'stage carries a musical motif');
    order.push(stageEl.dataset.discovery);
    if (i === 0) {
     assert.equal(order[0], theme === 'cars' ? 'wheelie' : 'leap',
       'each theme leads with its delightful discovery');
     assert(stageEl.querySelector('.difference-actor svg'), 'discovery actor is artwork in both themes');
     if (theme === 'mermaids') assert(stageEl.querySelector('use[href="#lt-worlds-dolphin"]'), 'mermaid opening delight is the dolphin asset');
    }
    /* The settled screen's Next clears the stage remains
     * and releases the stamp choices. */
    const review=d.querySelector('#review-next');
    if(review&&!review.hidden&&!review.disabled)review.click();
    assert.equal(d.querySelector('#new-mystery').disabled, false);
    w.Math.random = () => .4;
    d.querySelector('#new-mystery').click();
    assert(!d.querySelector('.difference-stage, .difference-found, .stars'));
   }
   assert(new Set(order).size >= 4, 'dance variety across wins: ' + order.join(','));
   assert(order.every((name, i) => i === 0 || name !== order[i - 1]), 'no immediate dance repeat');
  } finally { t.close(); }
 }
 console.log(`Quest completion passed: ${cases} game/theme/problem cases, both directions, equal/zero/99 boundaries, final flights, surviving objects/equation/answer, theme changes and restart.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
