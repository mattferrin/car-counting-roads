/* Candidate entry point; old Free Play routes are intentionally untouched. */
(function(root){'use strict';const doc=root.document,$=s=>doc.querySelector(s),P=root.CountingPresentation,M=root.FreePlayState,Q=root.QuestProfiles,config=Q.loadConfig(root.location.pathname).config;
if(config.needsResolution||!config.modes.free){root.__questForward=config.needsResolution?'index.html':'games.html';root.location.replace(root.__questForward);return;}
const enabled=Q.enabledOperations(config).map(o=>o==='cancellation'?'subtraction':o);if(!enabled.length){root.__questForward='games.html';root.location.replace(root.__questForward);return;}
/* The world is the resolver's verdict (theme-consistency
 * redesign): the inline resolver already read this same
 * configuration before first paint and set <body data-theme>;
 * an unconfigured world never reaches this line — the
 * resolver forwarded to the gate, and needsResolution above
 * is the second door. */
const theme=root.__theme||config.theme,max=config.range.upper;
const requested=new URLSearchParams(root.location.search).get('operation');const initialOperation=enabled.includes(requested)?requested:enabled[0];
const Road=root.ExploreRoadControls,[startLeft,startRight]=Road.startingInventory(max);
let state=M.create(startLeft,startRight,max,initialOperation),busy=false,gesture=null,continuation=null,executing=null;
/* Session board persistence: Explore state used to live only in
 * memory, so any reload (a discarded idle tab, a crash) reset it
 * to the starting inventory, undoing everything the child had
 * built. The side quantities and operation now persist in
 * sessionStorage — the same session lifetime as Quest progress —
 * and a reload in the same session restores them. Because iOS
 * discards backgrounded tabs wholesale, session storage
 * included, the record is also mirrored durably in localStorage
 * (the same 'mathachoo:durable:' rule as the Quest journey and
 * board records): a return after the tab was discarded restores
 * from the mirror, which means a deliberate close/reopen also
 * restores the Explore board as left. Object ids are
 * page-lifetime labels; the quantities are the kid-visible
 * state, so a restored state is rebuilt through M.create with
 * the saved lengths. */
const exploreKey='mathachoo:explore:'+Q.storageKeyFor(root.location.pathname)+':default';
function persistExplore(){try{const value=JSON.stringify({left:state.left.length,right:state.right.length,operation:state.operation});root.sessionStorage.setItem(exploreKey,value);try{root.localStorage.setItem('mathachoo:durable:'+exploreKey,value);}catch(e){}}catch(e){}}
(function restoreExplore(){try{let raw=null;try{raw=root.sessionStorage.getItem(exploreKey);}catch(e){}if(raw==null){try{raw=root.localStorage.getItem('mathachoo:durable:'+exploreKey);}catch(e){}}const saved=JSON.parse(raw);if(saved&&Number.isInteger(saved.left)&&Number.isInteger(saved.right)&&saved.left>=0&&saved.right>=0&&saved.left<=max&&saved.right<=max&&enabled.includes(saved.operation))state=M.create(saved.left,saved.right,max,saved.operation);}catch(e){}})();const board=$('.stacked-garages'),B=root.FreePlayBoard.create({board,presentation:P,geometry:root.QuestGeometry,cancellationBoard:root.CancellationBoard,theme});
// Same recording transport as both Quests; parent restriction wins over saved preference.
const soundAllowed=config.soundAllowed!==false;let soundOn=soundAllowed;try{soundOn=soundAllowed&&root.localStorage.getItem('cp-sound')!=='off';}catch(e){}
const soundBtn=$('#sound-toggle');let speakingNode=null;
function clearEmphasis(){doc.querySelectorAll('.voice-wave').forEach(n=>n.remove());if(speakingNode){speakingNode.classList.remove('speaking','speak-left','speak-right');speakingNode=null;}}
/* The waveform strip under the number being spoken: seven small bars
 * in the speaking side's colour, animated while the fragment really
 * plays — the identical indicator Solve builds in its emphasize().
 * It is attached in emphasize() (clip start) and removed by
 * clearEmphasis() (clip end / stop), so it is exactly synchronized
 * with the audio, never on a timer. It lives as a child of the
 * bignum itself: the counting view re-seats that node per beat
 * without rewriting it, and layoutRaw's digitSpans rewrite drops it
 * with the digits, after which the next fragment's emphasize()
 * re-attaches it — it can never leak into the digit markup or
 * persist past the end of speech. */
function attachWave(numEl,side){if(!numEl||numEl.querySelector('.voice-wave'))return;const wave=doc.createElement('span');wave.className='voice-wave';wave.classList.add('speak-'+side);wave.setAttribute('aria-hidden','true');for(let i=0;i<7;i++)wave.appendChild(doc.createElement('i'));numEl.appendChild(wave);}
function paintSound(){if(!soundBtn)return;audio.paintSoundButton(soundBtn,icon=>root.LittleTreasures&&root.LittleTreasures.has(icon)?root.LittleTreasures.html(icon,'lt-inline'):null);if(!soundBtn.innerHTML)soundBtn.textContent=soundOn?'Sound':'Sound off';}
const audio=root.QuestAudio.create({isSoundOn:()=>soundOn,isSoundAllowed:()=>soundAllowed,updateSoundToggle:paintSound,clearEmphasis,emphasize:p=>{clearEmphasis();if(p.attribution&&p.attribution.side){speakingNode=B.numbers[p.attribution.side];speakingNode.classList.add('speaking','speak-'+p.attribution.side);attachWave(speakingNode,p.attribution.side);}}});
soundBtn.addEventListener('click',()=>{if(!soundAllowed)return;continuation=null;const tap=audio.soundTap();if(tap==='hurry'||tap==='retry'){paintSound();return;}soundOn=!soundOn;try{root.localStorage.setItem('cp-sound',soundOn?'on':'off');}catch(e){}if(soundOn){audio.recoverSound();}else{audio.stopSpeech();}paintSound();});
let caps=Road.capacities(M,state),quantities=Road.initialQuantities(caps);
function refreshCaps(){const previousCaps=caps;caps=Road.capacities(M,state);quantities=Road.reconcileQuantities(quantities,previousCaps,caps);}
const reduced=()=>root.matchMedia('(prefers-reduced-motion: reduce)').matches, destinations={enterLeft:'left',up:'left',down:'right',enterRight:'right'};
function equation(){const sub=state.operation==='subtraction';doc.body.dataset.operation=state.operation;$('#eq-a').innerHTML=P.digitSpans(state.left.length);$('#eq-b').innerHTML=P.digitSpans(state.right.length);$('#eq-q').innerHTML=P.digitSpans(M.answer(state));P.paintOperationSign($('.op-sign'),state.operation);$('.plus-badge').hidden=sub;$('.minus-badge').hidden=!sub;$('.equation').setAttribute('aria-label',`${state.left.length} ${sub?'minus':'plus'} ${state.right.length} equals ${M.answer(state)}`);}
const toggle=enabled.length===2?root.SegmentedToggle.create($('#operation-switch'),{values:['addition','subtraction'],value:state.operation,isBusy:()=>busy||!!gesture,onChange:change}):null;$('#operation-switch').hidden=!toggle;
// Visibility freezes for the whole move: feasibility is judged at idle,
// never from busy/gesture alone, so the executing arrow (and every other
// control) stays put while objects travel, then refreshes on completion.
let frozenVisibility=null,lastFocused=null;
doc.addEventListener('focusin',e=>{
  lastFocused=e.target.closest&&e.target.closest('.road-control')?e.target:null;
});
function refresh(){
  if(!busy||!frozenVisibility)frozenVisibility=Road.visible(caps);
  const vis=frozenVisibility;
  doc.querySelectorAll('[data-action]').forEach(n=>{
    const kind=n.dataset.action,q=quantities[kind];
    n.disabled=busy||!!gesture||!M.can(state,kind,q);
    n.setAttribute('aria-label',`${n.dataset.label}: ${q}`);
    n.hidden=!vis[kind];
    n.closest('.road-control').dataset.available=String(vis[kind]);
  });
  doc.querySelectorAll('.play-wheel').forEach(w=>{
    const kind=w.dataset.kind,cap=caps[kind];
    w.hidden=!vis[kind];
    w.classList.toggle('is-fixed',Road.fixed(cap));
    w.tabIndex=cap>1?0:-1;
    w.setAttribute('aria-disabled',String(busy||cap<=1));
  });
  // If the focused control just disappeared, hand focus to the next
  // visible control in DOM order (wrapping) without scrolling. The
  // busy-disable drops focus to <body> mid-move, so remember the last
  // focused control and rescue from it at the idle refresh.
  const active=doc.activeElement;
  const stranded=active&&active.hidden?active:
    (lastFocused&&lastFocused.hidden&&(!active||active===doc.body)?lastFocused:null);
  if(stranded&&!busy){
    const controls=[...doc.querySelectorAll('.road-control .play-wheel,.road-control button')];
    const start=controls.indexOf(stranded);
    for(let i=1;i<=controls.length;i++){
      const next=controls[(start+i)%controls.length];
      if(!next.hidden&&next.tabIndex>=0&&!next.disabled){next.focus({preventScroll:true});break;}
    }
  }
  if(toggle)toggle.refresh();board.setAttribute('aria-busy',String(busy));
}
function render(){B.layout(state);equation();refresh();}
function updateWheels(active,offset=0){
  doc.querySelectorAll('.play-wheel').forEach(w=>{
    const kind=w.dataset.kind,cap=caps[kind],q=quantities[kind];
    w.setAttribute('aria-valuemin',String(cap?1:0));w.setAttribute('aria-valuemax',String(cap));
    w.setAttribute('aria-valuenow',String(q));w.setAttribute('aria-valuetext',String(q));
    const strip=w.querySelector('.wheel-strip');strip.replaceChildren();
    for(let i=-2;i<=2;i++){
      const n=q+i;if(n<(cap?1:0)||n>cap)continue;
      const digit=doc.createElement('span'),d=i-(active===w?offset:0);
      digit.className='wheel-digit'+(i===0?' selected-digit':'');
      digit.style.top=(50+d*100/3)+'%';digit.style.fontSize='22px';
      digit.style.opacity='1';digit.style.fontWeight='800';
      if(i===0)digit.innerHTML=P.digitSpans(n);else digit.textContent=String(n);
      strip.appendChild(digit);
    }
  });refresh();
}
function adjust(kind,q){quantities[kind]=Road.clamp(q,caps[kind]);updateWheels();}
// While a selector drag owns the gesture, no other touch may scroll the
// page out from under it: the selector itself is touch-action:none, but a
// stabilising touch resting on scrollable ground is not, and its drift
// would move the selector mid-drag. Outside a drag, scrolling is untouched.
doc.addEventListener('touchmove',e=>{if(gesture)e.preventDefault();},{passive:false});
// A second touch landing on a button mid-drag must not execute a move.
// move()/change() already refuse while a gesture is active, but a press
// that starts during the drag and releases after it would click into an
// idle page; remember such presses and swallow exactly their click.
// Top navigation is never a board press: Back, Privacy and the sound
// toggle live in <nav> and must stay live whatever the board is doing,
// so their presses are never recorded and their clicks never swallowed.
let strayPress=null,gestureEnder=null;
doc.addEventListener('pointerdown',e=>{
  if(!gesture)return;
  if(e.target.closest&&e.target.closest('nav'))return;
  if(e.target.closest&&e.target.closest('button,a,#operation-switch'))
    strayPress={id:e.pointerId,until:Infinity};
},true);
for(const type of ['pointerup','pointercancel'])
  doc.addEventListener(type,e=>{
    if(strayPress&&strayPress.id===e.pointerId)strayPress.until=Date.now()+600;
  },true);
doc.addEventListener('click',e=>{
  if(!strayPress)return;
  if(e.target.closest&&e.target.closest('nav'))return;
  if(Date.now()>strayPress.until){strayPress=null;return;}
  if(e.detail===0)return; // keyboard activation is never a stray touch
  strayPress=null;e.preventDefault();e.stopPropagation();
},true);
for(const w of doc.querySelectorAll('.play-wheel')){
  const kind=w.dataset.kind;let drag=null;
  w.addEventListener('pointerdown',e=>{
    // No isPrimary gate: a child may rest a stabilising touch elsewhere
    // first, making the selector touch the second one. Ownership is
    // exclusive instead — one active selector gesture (gesture/drag id),
    // and every other pointer is ignored until it ends.
    if(busy||gesture||caps[kind]<=1||e.button!==0)return;
    const strip=w.querySelector('.wheel-strip');
    if(strip.getAnimations)strip.getAnimations().forEach(animation=>animation.cancel());
    gesture=w;drag={id:e.pointerId,y:e.clientY,q:quantities[kind],moved:false};
    gestureEnder={id:e.pointerId,up:ev=>finish(ev,false),cancel:()=>{if(drag)finish({pointerId:drag.id,clientY:drag.y},true);}};
    try{w.setPointerCapture(e.pointerId);}catch(err){/* inactive pointer: the document-level pointerup/pointercancel below still ends the drag */}
    refresh();
  });
  w.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dy=drag.y-e.clientY;if(Math.abs(dy)>5)drag.moved=true;if(!drag.moved)return;
    const delta=Math.max(1-drag.q,Math.min(caps[kind]-drag.q,Road.dragSteps(dy)));
    const ticks=Math.sign(delta)*Math.round(Math.abs(delta));quantities[kind]=Road.clamp(drag.q+ticks,caps[kind]);
    updateWheels(w,delta-ticks);
  });
  function finish(e,cancel){
    if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;gesture=null;
    /* A stray press recorded during this gesture whose own pointerup
     * was dropped would otherwise keep until:Infinity and swallow
     * the next genuine tap whenever it arrives: gesture end caps
     * every recorded stray press at the designed 600ms window. */
    if(strayPress&&strayPress.until===Infinity)strayPress.until=Date.now()+600;
    if(gestureEnder&&gestureEnder.id===d.id)gestureEnder=null;
    if(cancel)adjust(kind,d.q);
    else if(!d.moved){
      const rect=w.getBoundingClientRect(),y=e.clientY-rect.top;
      const before=quantities[kind];
      const step=y<rect.height/3?-1:y>2*rect.height/3?1:0;
      adjust(kind,before+step);
      const change=quantities[kind]-before;
      // The newly selected neighboring number visibly slides into place.
      // No inertia, no change to legality, no movement action from a tap.
      const strip=w.querySelector('.wheel-strip');
      if(change&&!root.matchMedia('(prefers-reduced-motion: reduce)').matches&&strip.animate){
        strip.animate([{transform:`translateY(${change*100/3}%)`},{transform:'translateY(0)'}],
          {duration:150,easing:'cubic-bezier(.2,.8,.2,1)'});
      }
    }
    else updateWheels();
  }
  w.addEventListener('pointerup',e=>finish(e,false));
  for(const type of ['pointercancel','lostpointercapture'])w.addEventListener(type,e=>finish(e,true));
  w.addEventListener('keydown',e=>{
    if(busy||gesture||caps[kind]<=1||!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key))return;
    e.preventDefault();const q=quantities[kind];adjust(kind,e.key==='Home'?1:e.key==='End'?caps[kind]:q+({ArrowUp:1,ArrowDown:-1,PageUp:10,PageDown:-10}[e.key]||0));
  });
  let wheelCarry=0,wheelTimer=null;
  w.addEventListener('wheel',e=>{
    if(busy||gesture||caps[kind]<=1||!e.deltaY)return;
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);
    const r=Road.wheelDelta(wheelCarry,delta);wheelCarry=r.carry;
    if(r.steps)adjust(kind,quantities[kind]+r.steps);
    root.clearTimeout(wheelTimer);wheelTimer=root.setTimeout(()=>{wheelCarry=0;},300);
  },{passive:false});
}
/* A selector gesture must never strand the page. The wheel's own
 * pointerup/pointercancel only fire for a pointer the wheel actually
 * captured; if iOS drops that pointer (capture refused, a system
 * gesture/interruption, an up outside the wheel) the wheel never
 * hears the end and `gesture` would stay set forever — every control
 * disabled, and the stray-press guard above swallowing later clicks.
 * Document-level handlers are the backstop: any pointerup/cancel for
 * the owning pointer finishes/cancels the drag wherever it lands,
 * and hiding or leaving the page cancels it outright. */
doc.addEventListener('pointerup',e=>{if(gestureEnder&&e.pointerId===gestureEnder.id)gestureEnder.up(e);});
doc.addEventListener('pointercancel',e=>{if(gestureEnder&&e.pointerId===gestureEnder.id)gestureEnder.cancel();});
function cancelGesture(){if(gestureEnder)gestureEnder.cancel();gesture=null;strayPress=null;}
const delay=ms=>new Promise(r=>root.setTimeout(r,ms));let token=0;doc.addEventListener('visibilitychange',()=>{if(doc.hidden){token++;cancelGesture();B.settle();audio.stopSpeech();continuation=null;refresh();}else{/* A gesture never legitimately spans a hide/show cycle: one that began during the transition has untrustworthy end events, so showing the page is a recovery sweep too. */cancelGesture();refresh();if(soundOn){audio.state.audioDegradedShown=false;if(audio.state.unlockRefused)audio.resetUnlock();audio.unlockAudio();audio.retrySpritesNow();}}});root.addEventListener('pagehide',()=>{token++;cancelGesture();B.settle();audio.stopSpeech();continuation=null;});root.addEventListener('online',()=>{if(soundOn){audio.unlockAudio();audio.retrySpritesNow();}});doc.addEventListener('pointerdown',()=>{if(soundOn){if(audio.state.unlockRefused)audio.resetUnlock();audio.unlockAudio();if(!audio.state.spritesReady)audio.retrySpritesNow();}});
async function change(op){if(busy||gesture||!enabled.includes(op)||op===state.operation)return;busy=true;refresh();try{state=M.change(state,op);continuation=null;B.view.reset(state.left.length,state.right.length);const road=B.animate(state,{duration:1050});equation();await road;}finally{busy=false;refreshCaps();updateWheels();persistExplore();}}
async function move(kind){if(busy||gesture)return;const plan=M.plan(state,kind,quantities[kind],root.CountingPlan);if(!plan)return;executing=kind;const execBtn=doc.querySelector('[data-action="'+kind+'"]');if(execBtn)execBtn.classList.add('is-executing');const dest=destinations[kind],destSide=dest?$('#side-'+dest):null;if(destSide)destSide.classList.add('is-receiving');busy=true;refresh();let road=Promise.resolve();const stamp=++token;audio.beginMove();const speechToken=audio.state.speechToken,voiced=soundOn&&!doc.hidden;try{B.view.beginMove(plan);B.view.setDirections(plan,B.numbers.left,B.numbers.right);const ok=await P.runMove({plan,mode:voiced?(reduced()?'reduced':'voice'):'muted',speechEvents:root.CountingPlan.speech(plan,continuation),speak:(side,count,denomination,opts)=>{if(!soundOn||doc.hidden)return Promise.resolve();return audio.playFragment({kind:side==='left'?'boy':'girl',countSide:side,denomination,value:count,detuneCents:opts?.detuneCents,pan:opts?.pan,attribution:{side},onStart:opts?.onStart},'num-'+count,speechToken);},isCancelled:()=>stamp!==token,cancelSpeech:()=>audio.stopSpeech(),onSpeechFailure:()=>{continuation=null;audio.markSequenceSpeechFailed();},onInitial:seg=>B.view.revealInitial(seg,plan),onBeat:(beat,recovering)=>{state=M.applyBeat(state,beat);B.view.revealBeat(beat);if(recovering)B.layout(state);else road=B.animate(state,{action:kind,denomination:beat.denomination});equation();}});await road;refreshCaps();continuation=ok&&!doc.hidden&&(!voiced||(soundOn&&!audio.state.audioDegraded&&!audio.state.sequenceSpeechFailed))?plan.continuation:null;/* muted continuation retained: previous pair visually established the quantities; sound toggle clears it */}catch(error){continuation=null;B.layout(state);B.view.reset(state.left.length,state.right.length);equation();throw error;}finally{clearEmphasis();B.view.clearDirections(B.numbers.left,B.numbers.right);if(execBtn)execBtn.classList.remove('is-executing');if(destSide)destSide.classList.remove('is-receiving');executing=null;busy=false;/* Caps/visibility must describe the state actually reached even if the move threw mid-beat: a skipped refreshCaps froze the previous state's controls (feasible hidden, infeasible pale) on device. Reconciliation is idempotent, so this second call preserves the quantities the success path settled. */refreshCaps();updateWheels();persistExplore();}}
doc.querySelectorAll('[data-action]').forEach(n=>n.addEventListener('click',()=>move(n.dataset.action)));root.addEventListener('resize',()=>B.layout(state));doc.body.hidden=false;if(root.__mathachooStartup)root.__mathachooStartup.ready();B.view.reset(state.left.length,state.right.length);render();updateWheels();if(soundOn)audio.preloadClips();paintSound();
// Read-only testing receipt; no profile/config mutation and no telemetry.
root.FreePlayView={snapshot:()=>JSON.parse(JSON.stringify({state,quantities,caps,visible:frozenVisibility,busy,executing,continuation,trail:B.view.snapshot()}))};
})(window);
