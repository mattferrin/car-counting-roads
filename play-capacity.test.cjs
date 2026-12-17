'use strict';
/* Free Play parent configuration (formerly the capacity picker).
 * The parent upper bound is the only capacity: each operand ranges
 * independently 0..upper, there is no child-facing picker, URL
 * max/a/b/level values are inert and stripped, and direct entry to
 * a disabled mode/operation redirects (unresolved legacy choices
 * go back to the landing page). */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const {seedParentConfig}=require('./quest-test-harness.cjs');
const tick=()=>new Promise(r=>setImmediate(r));

function boot(page,query,configOpts){
 const dom=new JSDOM(read(page),{url:`https://example.test/test/${page}${query}`,runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document;
 let clock=0,spoken=0;
 w.requestAnimationFrame=cb=>{queueMicrotask(()=>cb(clock+=100));return clock;};
 w.matchMedia=()=>({matches:true});
 w.SVGElement.prototype.getTotalLength=()=>300;
 w.SVGElement.prototype.getPointAtLength=n=>({x:n,y:n});
 w.CountingVoice={createNarrator:()=>({isOn:()=>false,preload(){},stop(){},speakMove(){spoken++;return Promise.resolve();}})};
 if(configOpts)seedParentConfig(w,{path:'/test/',...configOpts});
 const scripts=page==='addition-play.html'
  ?['play-controls.js','profiles.js','theme-switch.js','game.js']
  :['play-controls.js','profiles.js','theme-switch.js','cancellation-garage-engine.js','cancellation-garage.js'];
 for(const f of scripts)w.eval(read(f));
 const drive=async(kind,n)=>{
  d.querySelector(`[data-kind="${kind}"][data-amount="${n}"]`)
   .dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  for(let i=0;i<40;i++){await tick();
   if(page==='cancellation-garage.html'&&!w.CancellationGarageView.snapshot().busy)break;
   if(page==='addition-play.html'&&i>4)break;}
 };
 const state=()=>({blue:Number(d.querySelector('#left').textContent),
  gold:Number(d.querySelector('#right').textContent),
  total:d.querySelector('#total').textContent});
 return {w,d,drive,state,spoken:()=>spoken,close:()=>w.close()};
}

(async()=>{
 // Addition at upper 37: URL overrides inert, no picker, each
 // operand independently reaches 37 (total 74).
 {
  const a=boot('addition-play.html','?theme=mermaids&max=100&a=100&b=100&level=big',
   {range:{lower:0,upper:37}});
  assert.deepEqual(a.state(),{blue:10,gold:0,total:'10'});
  assert.equal(new URL(a.w.location).search,'?theme=mermaids','inert URL values stripped');
  assert.equal(a.d.querySelector('#play-capacity'),null);
  assert.equal(a.d.querySelector('[data-max]'),null,'no capacity picker');
  assert.equal(a.d.querySelector('#game').hidden,false);
  await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);
  assert.deepEqual(a.state(),{blue:37,gold:0,total:'37'});
  await a.drive('entry',1);
  assert.deepEqual(a.state(),{blue:37,gold:0,total:'37'},'entry stops at the parent upper bound');
  await a.drive('top',10);await a.drive('top',10);await a.drive('top',10);
  for(let i=0;i<7;i++)await a.drive('top',1);
  assert.deepEqual(a.state(),{blue:0,gold:37,total:'37'});
  await a.drive('entry',10);await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);
  assert.deepEqual(a.state(),{blue:37,gold:37,total:'74'},'operands are independent: total may reach upper+upper');
  assert.ok(a.spoken()>0,'normal addition moves retain narration');
  a.close();
 }
 // Upper below the usual starting count clamps; zero is valid.
 for(const [upper,blue] of [[7,7],[1,1],[0,0]]){
  const modes=upper===0?{modes:{guided:false,free:true}}:{};
  const a=boot('addition-play.html','?theme=cars&max=100',{range:{lower:0,upper},...modes});
  assert.deepEqual(a.state(),{blue,gold:0,total:String(blue)},`addition initial clamp upper=${upper}`);
  await a.drive('entry',1);
  assert.equal(a.state().blue,blue,'entry cannot pass a small upper bound');
  a.close();
  const b=boot('cancellation-garage.html','?theme=cars&max=100&a=50&b=50',{range:{lower:0,upper},...modes});
  assert.deepEqual(b.state(),{blue,gold:0,total:String(blue)},`subtraction initial clamp upper=${upper}`);
  assert.equal(b.w.CancellationGarageView.snapshot().max,upper);
  assert.equal(b.d.querySelector('#game').hidden,false,'main unhidden after the gate');
  b.close();
 }
 // Subtraction at upper 37 reaches 37/37; difference stays bounded.
 {
  const a=boot('cancellation-garage.html','?theme=cars&max=20&a=100&b=100',
   {range:{lower:0,upper:37}});
  assert.deepEqual(a.state(),{blue:10,gold:0,total:'10'});
  assert.equal(new URL(a.w.location).search,'?theme=cars');
  assert.equal(a.d.querySelector('[data-max]'),null);
  await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);
  await a.drive('down',10);await a.drive('down',10);await a.drive('down',10);
  for(let i=0;i<7;i++)await a.drive('down',1);
  await a.drive('entry',10);await a.drive('entry',10);await a.drive('entry',10);
  for(let i=0;i<7;i++)await a.drive('entry',1);
  assert.deepEqual(a.state(),{blue:37,gold:37,total:'0'});
  assert.equal(a.w.CancellationGarageView.snapshot().difference,0);
  await a.drive('entry',1);await a.drive('down',1);
  assert.deepEqual(a.state(),{blue:37,gold:37,total:'0'},'both operands stop at the upper bound');
  a.close();
 }
 // Direct entry to a disabled mode/operation redirects to the game
 // list; an unresolved legacy draft redirects to the landing page.
 // The board never unhides.
 const legacy={quest:{addition:true,cancellation:false},play:{addition:false,cancellation:true}};
 for(const [page,opts,forward] of [
  ['addition-play.html',{modes:{guided:true,free:false}},'games.html'],
  ['cancellation-garage.html',{modes:{guided:true,free:false}},'games.html'],
  ['addition-play.html',{operations:{addition:false,cancellation:true}},'games.html'],
  ['cancellation-garage.html',{operations:{addition:true,cancellation:false}},'games.html'],
  ['addition-play.html',{needsResolution:legacy},'index.html'],
  ['cancellation-garage.html',{needsResolution:legacy},'index.html'],
 ]){
  const a=boot(page,'?theme=cars',opts);
  assert.equal(a.w.__playForward,forward,`${page} direct entry forwards to ${forward}`);
  assert.equal(a.d.querySelector('#game').hidden,true,`${page} board stays hidden when gated`);
  a.close();
 }
 // Game list reflects the same configuration: only enabled
 // modes/operations, mixed Quest when both operations are on,
 // theme-only links, unresolved forwards to the landing page.
 function games(opts){
  const dom=new JSDOM(read('games.html'),{url:'https://example.test/test/games.html',runScripts:'outside-only'});
  const w=dom.window;
  if(opts)seedParentConfig(w,{path:'/test/',...opts});
  w.eval(read('profiles.js'));w.eval(read('games.js'));
  const visible=[...w.document.querySelectorAll('[data-card]')]
   .filter(c=>!c.hidden).map(c=>[c.dataset.card,c.querySelector('h2').textContent]);
  return {w,d:w.document,visible,close:()=>w.close()};
 }
 {
  const g=games(null);
  assert.deepEqual(g.visible,[['addition-quest','Quest'],['addition-play','Addition Play'],
   ['cancellation-play','Subtraction Play']],'both modes/operations: mixed Quest + both Play entries');
  assert.equal(g.d.querySelector('[data-max]'),null,'no capacity picker on the game list');
  for(const link of g.d.querySelectorAll('.choose-world'))
   assert.match(link.getAttribute('href'),/\.html\?theme=(cars|mermaids)$/,'theme-only link');
  g.close();
 }
 {
  const g=games({modes:{guided:true,free:false}});
  assert.deepEqual(g.visible,[['addition-quest','Quest']],'guided only hides Play');
  g.close();
 }
 {
  const g=games({modes:{guided:false,free:true}});
  assert.deepEqual(g.visible,[['addition-play','Addition Play'],
   ['cancellation-play','Subtraction Play']],'free only hides Quest, keeps both Play entries');
  g.close();
 }
 {
  const g=games({operations:{addition:false,cancellation:true}});
  assert.deepEqual(g.visible,[['cancellation-quest','Subtraction Quest'],
   ['cancellation-play','Subtraction Play']],'single operation shows only its Quest and Play');
  g.close();
 }
 {
  const g=games({needsResolution:legacy});
  assert.equal(g.w.__gamesForward,'index.html','unresolved config forwards to the landing page');
  g.close();
 }
 console.log('Free Play parent config passed: per-operand upper bound (37/37, total 74), small/zero clamp, inert URL overrides stripped, no picker, disabled/unresolved direct-entry redirects, game list shows only enabled modes/operations.');
})().catch(e=>{console.error(e);process.exitCode=1;});
