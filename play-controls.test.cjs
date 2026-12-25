'use strict';
/* Play route-visibility policy under parent configuration.
 * Bounds are per-operand 0..upper from the seeded parent config;
 * URL max/a/b are inert. Route visibility/tabindex/hit-area must
 * follow the mathematical validity oracle at boundary states, and
 * busy moves retain the last settled visibility. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const {seedParentConfig}=require('./quest-test-harness.cjs');
const tick=()=>new Promise(setImmediate);
function app(sub,theme,upper){
 const page=sub?'cancellation-garage.html':'addition-play.html';
 const dom=new JSDOM(read(page),{url:`https://example.test/test/${page}?theme=${theme}&max=999&a=100&b=100`,runScripts:'outside-only'}),w=dom.window,d=w.document,frames=[];
 let time=0,release,unlocks=0;
 w.matchMedia=()=>({matches:true});w.requestAnimationFrame=cb=>{frames.push(()=>cb(time+=3000));return frames.length;};
 w.SVGElement.prototype.getTotalLength=()=>300;w.SVGElement.prototype.getPointAtLength=n=>({x:n,y:n});
 w.CountingVoice={createNarrator:()=>({isOn:()=>false,unlock(){unlocks++;},preload(){},stop(){},speakMove:()=>new Promise(r=>{release=r;})})};
 seedParentConfig(w,{path:'/test/',theme,range:{lower:0,upper},...(upper===0?{modes:{guided:false,free:true}}:{})});
 for(const f of ['play-controls.js','profiles.js','theme-switch.js',...(sub?['explore-engine.js','cancellation-garage-engine.js','cancellation-garage.js']:['explore-engine.js','game.js'])])w.eval(read(f));
 const controls=()=>[...d.querySelectorAll(sub?'.garage-route':'.route')];
 const shown=()=>controls().map(n=>n.getAttribute('aria-hidden'));
 const state=()=>({blue:Number(d.querySelector('#left').textContent),gold:Number(d.querySelector('#right').textContent)});
 const check=()=>{
  const {blue,gold}=state(),max=upper;
  assert.ok(blue>=0&&blue<=max&&gold>=0&&gold<=max,`state ${blue},${gold} within 0..${max}`);
  for(const c of controls()){
   const kind=c.dataset.kind,n=Number(c.dataset.amount);
   const valid=kind==='entry'?blue+n<=max:kind==='exit'?gold>=n:(kind==='top'||kind==='down')?blue>=n&&gold+n<=max:gold>=n&&blue+n<=max;
   const visual=sub?c:c.querySelector('.route-sign'),hit=sub?d.querySelectorAll('.garage-road-hit')[Number(c.dataset.route)]:c.querySelector('.road-hit');
   assert.equal(c.getAttribute('aria-hidden'),String(!valid),`${kind}${n} at ${blue},${gold}/${max}`);
   assert.equal(c.getAttribute('tabindex'),valid?'0':'-1');
   assert.equal(visual.style.display,valid?'':'none');assert.equal(hit.style.display,valid?'':'none');
   assert.equal(hit.style.pointerEvents,valid?'':'none');
  }
  assert.equal(d.querySelectorAll(sub?'.garage-road':'.road').length,8,'all useful roads retained');
  for(const road of d.querySelectorAll(sub?'.garage-road,.garage-edge':'.road,.edge'))assert.equal(road.getAttribute('pointer-events'),'none');
  assert.equal(d.querySelector('[data-max]'),null,'no capacity picker');
 };
 const drive=async(kind,n)=>{
  const c=controls().find(c=>c.dataset.kind===kind&&Number(c.dataset.amount)===n),before=shown();
  const priorUnlocks=unlocks;c.dispatchEvent(new w.MouseEvent('click'));if(!sub)assert.equal(unlocks,priorUnlocks+1,'audio unlock occurs in the initiating tap');assert.deepEqual(shown(),before,'busy start retains controls');
  for(const c of controls())assert.equal(c.getAttribute('tabindex'),'-1','busy controls cannot focus');
  for(let i=0;i<10;i++){while(frames.length)frames.shift()();await tick();if(!sub&&release)break;}
  if(!sub){assert.deepEqual(shown(),before,'post-animation narration retains controls');release();release=null;await tick();}
  check();
 };
 return {w,d,check,drive,state,close:()=>w.close()};
}
(async()=>{
 let cases=0;
 // Initial clamp for every shape of upper bound, both pages/themes.
 for(const theme of ['cars','mermaids'])for(const sub of [false,true])for(const upper of [0,1,9,10,37,100]){
  const a=app(sub,theme,upper);
  assert.deepEqual(a.state(),{blue:Math.min(10,upper),gold:0},`initial clamp upper=${upper}`);
  assert.equal(new URL(a.w.location).search,`?theme=${theme}`,'inert URL values stripped');
  a.check();a.close();cases++;
 }
 // Addition tour at upper 37: per-operand bound, total may exceed it.
 for(const theme of ['cars','mermaids']){
  const a=app(false,theme,37);a.check();
  await a.drive('top',10);            // 0,10
  await a.drive('entry',10);await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);   // 37,10
  assert.deepEqual(a.state(),{blue:37,gold:10});
  await a.drive('top',10);await a.drive('top',10); // 17,30
  for(let i=0;i<7;i++)await a.drive('top',1);     // 10,37
  assert.deepEqual(a.state(),{blue:10,gold:37});
  await a.drive('entry',10);await a.drive('entry',10); // 30,37 total 67 > upper
  for(let i=0;i<7;i++)await a.drive('entry',1);   // 37,37
  assert.deepEqual(a.state(),{blue:37,gold:37});
  await a.drive('exit',10);await a.drive('top',10);await a.drive('exit',10);await a.drive('bottom',10);await a.drive('exit',1);
  a.close();cases++;
 }
 // Subtraction tour at upper 37, including 37/37 and negative difference.
 for(const theme of ['cars','mermaids']){
  const a=app(true,theme,37);a.check();
  await a.drive('down',10);           // 0,10
  await a.drive('entry',10);await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);   // 37,10
  await a.drive('down',10);await a.drive('down',10); // 17,30
  for(let i=0;i<7;i++)await a.drive('down',1);    // 10,37
  assert.deepEqual(a.state(),{blue:10,gold:37});
  await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);   // 37,37
  assert.deepEqual(a.state(),{blue:37,gold:37});
  await a.drive('exit',10);await a.drive('down',10);await a.drive('exit',10);await a.drive('up',10);await a.drive('exit',1);
  a.close();cases++;
 }
 console.log(`Play controls passed: ${cases} tours/initial states, both themes, per-operand parent bounds, empty/full/source/destination limits, animation and narration visibility, keyboard/pointer removal, roads retained.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
