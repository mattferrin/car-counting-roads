'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const tick=()=>new Promise(setImmediate);
function boot(game,theme,a,b){
 const dom=new JSDOM(read(game+'-quest.html'),{url:`https://example.test/${game}-quest.html?theme=${theme}&a=${a}&b=${b}`,runScripts:'outside-only'}),w=dom.window,d=w.document,pending=[];
 Object.defineProperty(d,'readyState',{value:'complete'});w.matchMedia=()=>({matches:true});
 w.HTMLElement.prototype.animate=()=>({finished:Promise.resolve()});
 const style=d.createElement('style');style.textContent=read(game+'-quest.css')+'\n'+read('storybook.css');d.head.append(style);
 w.SpeechSynthesisUtterance=function(text){this.text=text;};
 w.speechSynthesis={getVoices:()=>[],cancel(){pending.length=0;},speak:u=>{pending.push(u);u.onstart?.();}};
 for(const f of ['little-treasures.js','quest-celebration.js',game+'-engine.js',game+'-layout.js', ...(game === 'cancellation' ? ['cancellation-board.js'] : []), 'quest-geometry.js','theme-switch.js','prediction-engine.js',game+'-quest.js'])w.eval(read(f));
 return {w,d,pending,close:()=>w.close()};
}
async function settle(t){
 for(let i=0;i<80;i++){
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
  if(['ready','complete'].includes(t.d.body.dataset.phase)&&!t.pending.length)return;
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
  const next=d.querySelector('#new-mystery');assert.equal(next.hidden,false);assert.equal(next.disabled,false);assert.equal(d.querySelector('#celebrate-banner').hidden,false);
  d.querySelector('.theme-pill:not([aria-pressed="true"])').click();strips(t,true);assert.equal(Number(d.querySelector('#eq-q').textContent),solution.answer,'theme switch retains final answer');
  t.w.Math.random=()=>.4;next.click();await settle(t);assert.equal(d.body.dataset.phase,'ready');strips(t,false);assert.ok([...d.querySelectorAll('.landmark, .choice-btn')].every(b=>!b.disabled));assert.equal(next.hidden,true);assert.equal(d.querySelector('#eq-q').textContent,'?');
  t.close();cases++;
 }
 for (const theme of ['cars', 'mermaids']) {
  const t = boot('cancellation', theme, 7, 0), {d, w} = t;
  const stage = () => d.querySelector('#celebrate-banner .difference-stage');
  const actor = () => stage().querySelector('.difference-actor');
  try {
   const order = [];
   for (let i = 0; i < 7; i++) {
    await settle(t);
    while (d.body.dataset.phase !== 'complete') {
     d.querySelector('.choice-btn').click();
     await settle(t);
    }
    assert(stage());
    assert.equal(stage().getAttribute('aria-hidden'), 'true');
    assert(!stage().closest('.grid') && !stage().querySelector('.obj'));
    assert(d.querySelector('#side-left.difference-found #left-num'));
    assert.equal(d.querySelectorAll('.stars').length, 0, 'ordinary wins use the stage performance instead of a particle burst');
    assert(stage().dataset.composition, 'stage carries a composition');
    assert(stage().dataset.motif, 'stage carries a musical motif');
    assert.equal(d.querySelector('#new-mystery').disabled, false);
    order.push(stage().dataset.discovery);
    if (i === 0) {
     assert.equal(order[0], theme === 'cars' ? 'wheelie' : 'leap',
       'each theme leads with its delightful discovery');
     assert(actor().querySelector('svg'), 'discovery actor is artwork in both themes');
     if (theme === 'mermaids') assert(actor().querySelector('use[href="#lt-worlds-dolphin"]'), 'mermaid opening delight is the dolphin asset');
     const other = theme === 'cars' ? 'mermaids' : 'cars';
     d.querySelector('.theme-pill[data-theme="' + other + '"]').click();
     assert(stage().classList.contains('difference-stage--still'), 'switching themes does not replay the stunt');
     assert(actor().querySelector('svg'), 'theme switch keeps artwork actor');
     assert(stage().dataset.composition, 'theme switch keeps a composition');
     assert.notEqual(stage().dataset.actor, theme === 'cars' ? 'truck' : 'dolphin',
       'theme switch re-renders in the other world');
     d.querySelector('.theme-pill[data-theme="' + theme + '"]').click();
    }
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
