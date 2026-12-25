'use strict';
/* Segmented toggle: the world choice lives in Parental settings only —
 * the quest pages carry no theme switch. The reusable interaction
 * (tap, keyboard, finger-drag with following highlight, commit on
 * release past midpoint, cancelled drags and post-drag clicks cannot
 * undo) is covered on synthetic hosts, including a future operation
 * switch. (The retired Play pages' boot wiring — the parent theme
 * applied over the URL theme by their own controllers — went with
 * those pages; the surviving pages resolve the parent theme in
 * their own controllers.) */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
(async()=>{
 for(const page of ['addition-quest.html','cancellation-quest.html']){
   assert.ok(!read(page).includes('class="theme-switch"'),page+': no in-game theme switch');
 }
 const dom=new JSDOM('<!DOCTYPE html><html><body></body></html>',{runScripts:'outside-only'}),w=dom.window,d=w.document;
 w.eval(read('theme-switch.js'));
 assert.equal(d.querySelector('.theme-switch'),null,'no toggle in game');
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
 console.log('Segmented toggle passed: no in-game switch on the quest pages, tap/keyboard/drag with following highlight, reusable for operations.');
})().catch(e=>{console.error(e);process.exitCode=1;});
