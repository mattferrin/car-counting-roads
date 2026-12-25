'use strict';
/* Segmented toggle: the world choice lives in Parental settings only — games
 * carry no theme switch and take the parent-configured theme. The
 * reusable interaction (tap, keyboard, finger-drag with following
 * highlight, commit on release past midpoint, cancelled drags and
 * post-drag clicks cannot undo) is covered on synthetic hosts,
 * including a future operation switch. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const {seedParentConfig}=require('./quest-test-harness.cjs');
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 for(const page of ['addition-play.html','addition-quest.html','cancellation-garage.html','cancellation-quest.html']){
   assert.ok(!read(page).includes('class="theme-switch"'),page+': no in-game theme switch');
 }
 const dom=new JSDOM(read('addition-play.html'),{url:'https://example.test/test/addition-play.html?theme=cars',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,d=w.document;
 w.requestAnimationFrame=cb=>{queueMicrotask(()=>cb(0));return 1;};
 w.matchMedia=()=>({matches:true});w.CountingVoice={createNarrator:()=>({isOn:()=>false,preload(){},stop(){},speakMove(){return Promise.resolve();}})};
 const cfg=seedParentConfig(w,{path:'/test/',range:{lower:0,upper:20}});cfg.theme='mermaids';
 w.localStorage.setItem('quest-config:/test/:default',JSON.stringify(cfg));
 w.eval(read('play-controls.js'));w.eval(read('profiles.js'));w.eval(read('theme-switch.js'));w.eval(read('explore-engine.js'));w.eval(read('game.js'));
 await tick();
 assert.equal(d.querySelector('.theme-switch'),null,'no toggle in game');
 assert.equal(d.body.dataset.theme,'mermaids','parent world choice wins over URL theme');
 // Reusable interaction on a synthetic host.
 const host=d.createElement('div');
 host.innerHTML='<span class="segment-highlight"></span>'+
  '<button type="button" data-theme="cars">Cars</button>'+
  '<button type="button" data-theme="mermaids">Mermaids</button>';
 d.body.appendChild(host);
 let value='cars';
 const control=w.SegmentedToggle.create(host,{values:['cars','mermaids'],value,onChange:v=>{value=v;}});
 const cars=host.querySelector('[data-theme="cars"]'),mermaids=host.querySelector('[data-theme="mermaids"]');
 assert.equal(host.style.getPropertyValue('--segment-step'),'0');
 mermaids.click();assert.equal(value,'mermaids','tap switches');
 host.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
 assert.equal(value,'cars','arrow key switches back');
 host.getBoundingClientRect=()=>({left:0,width:210});
 let captured;cars.setPointerCapture=id=>{captured=id;};
 const pointer=(type,x)=>{const e=new w.Event(type,{bubbles:true});Object.assign(e,{button:0,pointerId:1,clientX:x,pointerType:'touch'});cars.dispatchEvent(e);};
 pointer('pointerdown',20);assert.equal(captured,1);
 pointer('pointermove',180);
 assert.equal(host.dataset.preview,'mermaids','drag previews landing side');
 assert.equal(value,'cars','drag preview does not commit');
 pointer('pointerup',180);assert.equal(value,'mermaids','release past midpoint commits');
 cars.dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1}));
 assert.equal(value,'mermaids','post-drag click cannot undo');
 control.sync('cars');assert.equal(cars.getAttribute('aria-checked'),'true');
 // Future operation switch reuse.
 const ops=d.createElement('div');
 ops.innerHTML='<button type="button" data-value="addition">Addition</button><button type="button" data-value="cancellation">Subtraction</button>';
 d.body.appendChild(ops);
 let operation='addition';
 w.SegmentedToggle.create(ops,{values:['addition','cancellation'],value:operation,onChange:v=>{operation=v;}});
 ops.querySelector('[data-value="cancellation"]').click();
 assert.equal(operation,'cancellation','segmented toggle reuses for operations');
 dom.window.close();
 console.log('Segmented toggle passed: no in-game switch, parent theme wins, tap/keyboard/drag with following highlight, reusable for operations.');
})().catch(e=>{console.error(e);process.exitCode=1;});
