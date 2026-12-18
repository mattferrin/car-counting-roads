'use strict';
/* Shared theme switch: tap, keyboard, and finger-drag across cars/mermaids.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node theme-switch.test.cjs
 * Covers the Addition Play page: tap switches the world and URL, arrow
 * keys move the highlight, a drag previews the landing side (tint follows
 * the finger) without changing the theme until release, a click
 * synthesized after a drag cannot undo it, and a cancelled drag leaves
 * the theme alone. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const {seedParentConfig}=require('./quest-test-harness.cjs');
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const dom=new JSDOM(read('addition-play.html'),{url:'https://example.test/test/addition-play.html?theme=cars&max=100&a=100&b=100&level=big',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,d=w.document;
 let clock=0;w.requestAnimationFrame=cb=>{queueMicrotask(()=>cb(clock+=100));return clock;};
 w.matchMedia=()=>({matches:true});w.CountingVoice={createNarrator:()=>({isOn:()=>false,preload(){},stop(){},speakMove(){return Promise.resolve();}})};
 seedParentConfig(w,{path:'/test/',range:{lower:0,upper:20}});
 w.eval(read('play-controls.js'));w.eval(read('profiles.js'));w.eval(read('theme-switch.js'));w.eval(read('game.js'));
 assert.equal(new URL(w.location).search,'?theme=cars','boot strips inert max/a/b/level, theme is the only URL choice');
 assert.equal(d.querySelector('#left').textContent,'10','parent upper 20, not URL max, sets the board');
 assert.equal(d.querySelector('#play-capacity'),null,'no capacity picker');
 await tick();
 const sw=d.querySelector('.theme-switch');
 const cars=d.querySelector('.theme-pill[data-theme="cars"]'),mermaids=d.querySelector('.theme-pill[data-theme="mermaids"]');
 const step=()=>sw.style.getPropertyValue('--theme-step');
 const preview=()=>sw.style.getPropertyValue('--theme-preview');
 const theme=()=>new URL(w.location).searchParams.get('theme');
 assert.ok(d.querySelector('.theme-highlight'),'a sliding highlight sits behind the pills');
 assert.equal(step(),'0');assert.equal(sw.dataset.preview,'cars');
 assert.equal(cars.getAttribute('aria-pressed'),'true');assert.equal(mermaids.getAttribute('aria-pressed'),'false');
 assert.equal(d.body.dataset.theme,'cars');
 mermaids.click();await tick();
 assert.equal(theme(),'mermaids');assert.equal(step(),'1');assert.equal(sw.dataset.preview,'mermaids');
 assert.equal(d.body.dataset.theme,'mermaids');assert.equal(d.querySelector('#world-line').textContent,"Aliya's Mermaid World · Addition Play");
 assert.equal(mermaids.getAttribute('aria-pressed'),'true');assert.equal(cars.getAttribute('aria-pressed'),'false');
 sw.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));await tick();
 assert.equal(theme(),'cars');assert.equal(step(),'0');
 sw.dispatchEvent(new w.KeyboardEvent('keydown',{key:'End',bubbles:true}));await tick();
 assert.equal(theme(),'mermaids');assert.equal(step(),'1');
 // Drag back to cars with a finger: preview follows, theme waits for release.
 sw.getBoundingClientRect=()=>({left:0,width:210});
 const start=d.querySelector('.theme-pill[data-theme="mermaids"]');
 let captured;start.setPointerCapture=id=>{captured=id;};
 const pointer=(type,x,target)=>{const e=new w.Event(type,{bubbles:true});Object.assign(e,{button:0,pointerId:1,clientX:x,pointerType:'touch'});(target||start).dispatchEvent(e);};
 pointer('pointerdown',190);assert.equal(captured,1);
 pointer('pointermove',60);assert.equal(preview(),String(60/210*2-.5));assert.equal(sw.dataset.preview,'cars');
 assert.equal(theme(),'mermaids','drag preview leaves the theme unchanged');
 pointer('pointermove',30);assert.equal(preview(),'0');
 pointer('pointerup',30);await tick();
 assert.equal(theme(),'cars');assert.equal(step(),'0');assert.equal(preview(),'');
 assert.equal(d.querySelector('#world-line').textContent,"Ayan's Car World · Addition Play");
 start.dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail:1}));
 assert.equal(theme(),'cars','a click synthesized on the pressed button cannot undo the drag');
 pointer('pointerdown',20);pointer('pointermove',180);pointer('pointercancel',180);
 assert.equal(preview(),'');assert.equal(step(),'0');assert.equal(theme(),'cars');
 cars.click();await tick();
 assert.equal(theme(),'cars','tapping the current side is a no-op');
 mermaids.click();await tick();
 assert.equal(theme(),'mermaids','tapping still works after a cancelled drag');
 dom.window.close();
 // The same interaction is reusable for a future operation switch:
 // arbitrary two values on data-value buttons, same drag/tap/keys.
 const host=d.createElement('div');
 host.innerHTML='<span class="segment-highlight"></span>'+
  '<button type="button" data-value="addition">Addition</button>'+
  '<button type="button" data-value="cancellation">Subtraction</button>';
 d.body.appendChild(host);
 let operation='addition';
 const opControl=w.SegmentedToggle.create(host,{values:['addition','cancellation'],value:operation,
  onChange:v=>{operation=v;}});
 host.querySelector('[data-value="cancellation"]').click();
 assert.equal(operation,'cancellation','segmented toggle reuses for operations');
 assert.equal(host.dataset.preview,'cancellation');
 assert.equal(host.style.getPropertyValue('--segment-step'),'1');
 opControl.sync('addition');
 assert.equal(host.querySelector('[data-value="addition"]').getAttribute('aria-checked'),'true');
 console.log('Shared theme switch passed: tap, keyboard, and finger-drag switch cars/mermaids with a following highlight; drag previews without committing; cancelled drags and post-drag clicks cannot undo the choice.');
})().catch(e=>{console.error(e);process.exitCode=1;});
