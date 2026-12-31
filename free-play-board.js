/* Adapter over the shared production board primitives and geometry. No trail,
 * speech, number markup, or independent quantity arithmetic lives here. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FreePlayBoard=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
function create({board,presentation,geometry,cancellationBoard,theme}){
 const doc=board.ownerDocument, nodes=new Map(), boxes=new Map(), sides=['left','right'], $=s=>board.querySelector(s), grids={left:$('#left-grid'),right:$('#right-grid')}, numbers={left:$('#left-num'),right:$('#right-num')}, corridor=$('#corridor-pairs');
 const view=presentation.createView({board,numbers,lanes:{left:$('#left-lane'),right:$('#right-lane')}});
 function el(cls){const n=doc.createElement('div');n.className=cls;return n;}
 function unit(id,side,paired){let n=nodes.get(id);if(!n){n=doc.createElement('span');n.className='obj';n.dataset.id=id;nodes.set(id,n);}if(n.dataset.side!==side){n.dataset.side=side;presentation.paintObject(n,theme==='mermaids'?(side==='left'?'mermaid-teal':'mermaid-pink'):(side==='left'?'car-blue':'car-gold'),null);}if(n.classList.contains('cancelled')!==!!paired)n.classList.toggle('cancelled',paired);return n;}
 function place(n,box){Object.assign(n.style,{position:'absolute',left:'0px',top:'0px',width:box.width+'px',height:box.height+'px',transform:`translate(${box.left}px,${box.top}px)`});}
 const layoutCache={bands:{},nums:{},pairs:null};
 function layoutSide(s,side,paired){const grid=grids[side],ids=s[side].filter(id=>!paired.has(id)),rows=Math.max(1,Math.ceil(ids.length/10));const g=geometry.create(grid.clientWidth||1,theme,{onesLabelRows:[]});const gridH=g.rows(0,rows).height+'px';if(grid.style.height!==gridH)grid.style.height=gridH;const bands=[],hundreds=[];for(let i=0;i<ids.length;i+=10){const y=side==='left'?Math.floor(i/10):rows-1-Math.floor(i/10);bands.push({kind:ids.length-i>=10?'ten':'one',box:g.rows(y,1)});}if(ids.length===100)hundreds.push(g.rows(0,10));
 /* Decorations depend only on the side's count and row count:
  * repainting them rebuilds the garage artwork DOM, so skip the
  * rebuild on beats where the signature is unchanged (most
  * beats of a count). Same for the corridor below (pair set)
  * and the number spans (counts): a beat should only write
  * what it actually changed — every needless DOM write is
  * style-recalculation fuel on a weak tablet CPU (measured:
  * UpdateLayoutTree dominated the counting long tasks). */
 const bandSig=ids.length+'/'+rows;if(layoutCache.bands[side]!==bandSig){layoutCache.bands[side]=bandSig;presentation.paintGarageDecorations(grid,theme,bands,hundreds);}
 ids.forEach((id,i)=>{const n=unit(id,side,false);if(n.dataset.historyX!==undefined){delete n.dataset.historyX;delete n.dataset.historyY;}const box=g.slot(i%10,side==='left'?Math.floor(i/10):rows-1-Math.floor(i/10));const prev=boxes.get(id);const moved=!prev||prev.zone!==side;if(moved)grid.appendChild(n);if(moved||prev.x!==box.left||prev.y!==box.top||prev.w!==box.width||prev.h!==box.height)place(n,box);boxes.set(id,{zone:side,x:box.left,y:box.top,w:box.width,h:box.height});});}
 // Use the exact same pair geometry, markings and group outlines as Quest.
 function layoutPairs(s){const count=s.pairs.length,rows=Math.ceil(count/10),pairSig=s.pairs.map(p=>p[0]+','+p[1]).join(';');
 if(layoutCache.pairs===pairSig)return;layoutCache.pairs=pairSig;
 const metrics=cancellationBoard.corridorMetrics(corridor.clientWidth||grids.left.clientWidth||300,theme,rows,false);
 const slots=new Set(s.pairs.map((_,i)=>`${i%10},${Math.floor(i/10)}`));
 corridor.querySelectorAll('.pair-bond,.pair-cross').forEach(n=>{if(!slots.has(n.dataset.pair))n.remove();});
 s.pairs.forEach(([a,b],i)=>{const slot={x:i%10,y:Math.floor(i/10)};for(const [id,side] of [[a,'left'],[b,'right']]){const n=unit(id,side,true);n.dataset.historyX=slot.x;n.dataset.historyY=slot.y;corridor.appendChild(n);}cancellationBoard.markPairCancelled(corridor,slot);});
 corridor.setAttribute('aria-label',`${count} cancelled pairs`);
 cancellationBoard.layoutCorridor(corridor,metrics,false);
 corridor.querySelectorAll('.obj').forEach(n=>{const m=/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(n.style.transform||'');if(!m)return;boxes.set(Number(n.dataset.id),{zone:'corridor',x:parseFloat(m[1]),y:parseFloat(m[2]),w:parseFloat(n.style.width)||0,h:parseFloat(n.style.height)||0});});}
 function layoutNumbers(s){const count=s.pairs.length;for(const side of sides){const sig=s[side].length+'/'+count;if(layoutCache.nums[side]!==sig){layoutCache.nums[side]=sig;numbers[side].innerHTML=presentation.digitSpans(s[side].length);numbers[side].setAttribute('aria-label',`${s[side].length} total, ${count} paired`);}}}
 function layoutRaw(s){const paired=new Set(s.pairs.flat());for(const side of sides)layoutSide(s,side,paired);layoutPairs(s);const live=new Set([...s.left,...s.right]);for(const [id,node] of nodes)if(!live.has(id)){node.remove();nodes.delete(id);boxes.delete(id);}layoutNumbers(s);}
 /* Shared road motion: identity snapshot -> canonical layout ->
  * reconcile -> one road traveler per entered/exited/travelled unit
  * (aria-hidden clone in the transit layer, canonical node hidden
  * until arrival, destination skin revealed on parking), local FLIP
  * for same-zone survivors. Routes cross only the gates physically
  * between zones: down the left column, up the right column. */
 const network=board.closest?board.closest('.play-network'):null;
 const RoadMotion=(typeof window!=='undefined'?window:globalThis).RoadMotion;
 const RoadTransit=(typeof window!=='undefined'?window:globalThis).RoadTransit;
 let scene=null,transitLayer=null;
 if(network&&RoadTransit){
   const art={enterLeft:'top',leaveLeft:'top',down:'mid',up:'mid',leaveRight:'bottom',enterRight:'bottom'};
   const slots=[...network.querySelectorAll('.road-control')].map(control=>{
     const btn=control.querySelector('[data-action]');
     return btn?{key:btn.dataset.action,element:control,art:art[btn.dataset.action]}:null;
   }).filter(Boolean);
   scene=RoadTransit.createScene(network,slots);
   transitLayer=doc.createElement('div');
   transitLayer.className='road-transit-layer';
   transitLayer.setAttribute('aria-hidden','true');
   network.appendChild(transitLayer);
 }
 let activeJobs=[];
 function settle(){
   for(const job of activeJobs)job.finish();
   activeJobs=[];
 }
 function layout(s){settle();layoutRaw(s);if(scene)scene.sync();}
 function zoneOf(node){
   const parent=node.parentElement;
   if(parent===grids.left)return 'left';
   if(parent===grids.right)return 'right';
   if(parent===corridor)return 'corridor';
   return 'left';
 }
 /* Snapshot geometry is DERIVED, not measured (Matt's Fire
  * tablet, 2026-12-31): layoutRaw places every unit at
  * coordinates it computes itself — place() for the garages,
  * layoutCorridor for the corridor — and records each unit's
  * box in `boxes` as it does. A unit's viewport rect is its
  * zone element's origin plus its recorded box, so a snapshot
  * costs three zone measurements total instead of a
  * getBoundingClientRect per unit (up to ~180) two or three
  * times per counting beat. The old sweep made every beat's
  * cost scale with the whole board — long main-thread tasks
  * of ~200ms (small move) to ~1s (board of 90) at 6x CPU
  * throttle, freezing taps and scrolls behind the count —
  * to move a single car. Derivation verified exact against
  * getBoundingClientRect (max error <0.01px across garage
  * and corridor units, before and after moves) in a real
  * browser; a unit with no recorded box (never placed) still
  * falls back to measuring itself, so the snapshot stays
  * total. Clones are still taken per unit: they carry the
  * snapshot-time skin the travellers fly with. */
 function snapshot(){
   const origins={left:grids.left.getBoundingClientRect(),
     right:grids.right.getBoundingClientRect(),
     corridor:corridor.getBoundingClientRect()};
   const records=[];
   for(const [id,node] of nodes){
     if(!node.isConnected)continue;
     const box=boxes.get(id);
     if(box&&origins[box.zone]){
       const o=origins[box.zone];
       records.push({id,zone:box.zone,
         point:{x:o.left+box.x+box.w/2,y:o.top+box.y+box.h/2},
         rect:{left:o.left+box.x,top:o.top+box.y,width:box.w,height:box.h},
         clone:node.cloneNode(true)});
       continue;
     }
     const r=node.getBoundingClientRect();
     records.push({id,zone:zoneOf(node),point:{x:r.left+r.width/2,y:r.top+r.height/2},
       rect:{left:r.left,top:r.top,width:r.width,height:r.height},clone:node.cloneNode(true)});
   }
   return records;
 }
 const BAND={outsideTop:0,left:1,corridor:2,right:3,outsideBottom:4};
 /* Gates physically between two bands, by direction column. The
  * corridor-to-bottom-garage span has no gate: that approach travels
  * the visible corridor road without a manufactured tunnel. */
 function gatesBetween(fromBand,toBand,direction){
   const lo=Math.min(BAND[fromBand],BAND[toBand]),hi=Math.max(BAND[fromBand],BAND[toBand]);
   const gates=[];
   if(lo<1&&hi>=1)gates.push(direction==='down'?'enterLeft':'leaveLeft');
   if(lo<2&&hi>=2)gates.push(direction==='down'?'down':'up');
   if(lo<4&&hi>=4)gates.push(direction==='down'?'leaveRight':'enterRight');
   return gates;
 }
 function animate(s,context){
   const ctx=context||{};
   settle();
   const before=snapshot();
   const zoneRectsBefore={left:grids.left.getBoundingClientRect(),
     right:grids.right.getBoundingClientRect(),
     corridor:corridor.getBoundingClientRect()};
   const beforeHeights={left:grids.left.clientHeight,
     right:grids.right.clientHeight,corridor:corridor.clientHeight};
   layoutRaw(s);
   if(scene)scene.sync();
   const view2=doc.defaultView;
   if(!scene||!RoadMotion||!RoadTransit||
      view2.matchMedia('(prefers-reduced-motion: reduce)').matches){
     return Promise.resolve();
   }
   let after=snapshot();
   const reconcileNow=()=>RoadMotion.reconcile(
     before.map(r=>({id:r.id,zone:r.zone,point:r.point})),
     after.map(r=>({id:r.id,zone:r.zone,point:r.point})));
   let changes=reconcileNow();
   const beforeById=new Map(before.map(r=>[r.id,r]));
   let afterById=new Map(after.map(r=>[r.id,r]));
   /* Departure places (Matt playtest 2026-12-20): leaving must be as
    * obvious as entering. A departing unit's place stays marked
    * (empty dashed outline, same language as the entry destination)
    * and reserved — survivors do not reflow into it and the garage
    * does not collapse — until the traveller is through its arch,
    * the point a kid can perceive as "it left". Only then does the
    * place collapse and survivors slide in. Numbers/trails/voice
    * stay on the existing beat; canonical state is unchanged. */
   const zoneEl={left:grids.left,right:grids.right,corridor};
   const sourceZones=new Map();
   for(const change of changes){
     if(change.kind!=='exit'&&change.kind!=='travel')continue;
     const a=beforeById.get(change.id);
     if(!a)continue;
     if(!sourceZones.has(a.zone))sourceZones.set(a.zone,
       {clearLeft:0,finishLeft:0,exitOnly:true,held:[],heightHold:null,
        collapsed:false,heightDone:false});
     const entry=sourceZones.get(a.zone);
     entry.clearLeft++;entry.finishLeft++;
     if(change.kind!=='exit')entry.exitOnly=false;
   }
   /* Hold a shrinking garage/corridor at its old height so nothing
    * below jumps at beat onset; re-measure destinations against the
    * held layout so travellers land where the eye expects. */
   for(const [zone,entry] of sourceZones){
     const el2=zoneEl[zone];
     if(el2&&beforeHeights[zone]>el2.clientHeight+1){
       entry.heightHold={el:el2,before:beforeHeights[zone],
         after:el2.clientHeight};
       el2.style.height=beforeHeights[zone]+'px';
     }
   }
   if(sourceZones.size){
     if(scene)scene.sync();
     after=snapshot();
     afterById=new Map(after.map(r=>[r.id,r]));
     changes=reconcileNow();
   }
   /* One coordinate frame (Matt device bug 2026-12-20): before-points
    * were measured in the old layout, portals/destinations in the new
    * one. When the destination garage grows (transfer up 100 into an
    * empty top), the seam portal moves down past the source rows' old
    * positions, route validation throws, and the aborted move left
    * caps/visibility frozen on the previous state — feasible controls
    * hidden, infeasible ones pale. Shift each before-point by its
    * zone's layout delta so source, portal and destination all live
    * in the after-layout frame; the clone then starts where its
    * garage actually sits now and travels through the arch. */
   for(const zone of ['left','right','corridor']){
     const el2=zoneEl[zone];if(!el2)continue;
     const now=el2.getBoundingClientRect(),was=zoneRectsBefore[zone];
     const dx=now.left-was.left,dy=now.top-was.top;
     if(!dx&&!dy)continue;
     for(const record of before){
       if(record.zone!==zone)continue;
       record.point={x:record.point.x+dx,y:record.point.y+dy};
       record.rect={left:record.rect.left+dx,top:record.rect.top+dy,
         width:record.rect.width,height:record.rect.height};
     }
   }
   changes=reconcileNow();
   const networkRect=network.getBoundingClientRect();
   function releaseHeight(zone,instant){
     const entry=sourceZones.get(zone);
     if(!entry||entry.heightDone)return;
     entry.heightDone=true;
     const hold=entry.heightHold;
     if(!hold)return;
     if(!instant&&hold.el.animate)
       hold.el.animate([{height:hold.before+'px'},{height:hold.after+'px'}],
         {duration:390,easing:'ease-out'});
     hold.el.style.height=hold.after+'px';
   }
   function collapseZone(zone,instant){
     const entry=sourceZones.get(zone);
     if(!entry||entry.collapsed)return;
     entry.collapsed=true;
     for(const held of entry.held){
       if(!held.node.style.translate)continue;
       if(!instant&&held.node.animate)
         held.node.animate(
           [{translate:held.dx+'px '+held.dy+'px'},{translate:'0px 0px'}],
           {duration:390,easing:'ease-out'});
       held.node.style.translate='';
     }
     entry.held=[];
     /* Pure exits collapse fully at arch-clear. A transfer's garage
      * height waits for arrival so the destination below it does not
      * shift under the arriving traveller. */
     if(entry.exitOnly)releaseHeight(zone,instant);
   }
   for(const zone of sourceZones.keys())
     activeJobs.push({finish(){collapseZone(zone,true);
       releaseHeight(zone,true);}});
   const duration=ctx.duration||(ctx.denomination>=100?1425:ctx.denomination>=10?1200:975);
   const pendingMarks=new Map();
   function markPending(id){
     const index=s.pairs.findIndex(pair=>pair.includes(id));
     if(index<0)return null;
     const key=(index%10)+','+Math.floor(index/10);
     pendingMarks.set(key,(pendingMarks.get(key)||0)+1);
     corridor.querySelectorAll(
       '.pair-cross[data-pair="'+key+'"],.pair-bond[data-pair="'+key+'"]')
       .forEach(n=>n.classList.add('road-pending'));
     return key;
   }
   function unmarkPending(key){
     if(!key)return;
     const left=(pendingMarks.get(key)||1)-1;
     pendingMarks.set(key,left);
     if(left>0)return;
     corridor.querySelectorAll(
       '.pair-cross[data-pair="'+key+'"],.pair-bond[data-pair="'+key+'"]')
       .forEach(n=>n.classList.remove('road-pending'));
   }
   const jobs=[];
   /* Same-zone survivors reflow locally; they are not road transport.
    * Survivors in a departure zone hold their places until the
    * departing traveller clears its arch, then slide in. */
   for(const change of changes){
     if(change.kind!=='reflow')continue;
     const node=nodes.get(change.id);
     const a=beforeById.get(change.id),b=afterById.get(change.id);
     if(node&&a&&b){
       const dx=a.point.x-b.point.x,dy=a.point.y-b.point.y;
       if(Math.abs(dx)+Math.abs(dy)<=1)continue;
       const entry=sourceZones.get(b.zone);
       if(entry){
         node.style.translate=dx+'px '+dy+'px';
         entry.held.push({node,dx,dy});
         activeJobs.push({finish(){node.style.translate='';}});
       }else if(node.animate){
         node.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],
           {duration:390,easing:'ease-out'});
       }
     }
   }
   const travelers=changes.filter(c=>c.kind!=='reflow');
   /* Group by route shape so each convoy shares one lane/portals. */
   const groups=new Map();
   for(const change of travelers){
     const a=beforeById.get(change.id),b=afterById.get(change.id);
     let fromBand,toBand,direction;
     if(change.kind==='enter'){
       direction=ctx.action==='enterRight'?'up':'down';
       fromBand=direction==='down'?'outsideTop':'outsideBottom';
       toBand=b.zone;
     }else if(change.kind==='exit'){
       direction=ctx.action==='leaveRight'?'down':'up';
       fromBand=a.zone;
       toBand=direction==='down'?'outsideBottom':'outsideTop';
     }else{
       fromBand=a.zone;toBand=b.zone;
       direction=BAND[toBand]>BAND[fromBand]?'down':'up';
     }
     const gateKeys=gatesBetween(fromBand,toBand,direction);
     const groupKey=direction+'|'+gateKeys.join(',');
     if(!groups.has(groupKey))groups.set(groupKey,{direction,gateKeys,items:[]});
     groups.get(groupKey).items.push({change,a,b,fromBand,toBand});
   }
   for(const group of groups.values()){
     const portals=group.gateKeys.map(k=>scene.portal(k)).filter(Boolean);
     const lanePortal=scene.portal(group.direction==='down'?'down':'up');
     if(!lanePortal){
       for(const item of group.items)
         if(item.a){collapseZone(item.a.zone,true);
           releaseHeight(item.a.zone,true);}
       continue;
     }
     const laneX=lanePortal.x;
     const units=[];
     for(const item of group.items){
       const {change,a,b}=item;
       const canonical=nodes.get(change.id);
       const sourceRect=a?a.rect:b.rect;
       const clone=(a?a.clone:b.clone);
       clone.removeAttribute('id');
       clone.classList.add('road-traveler');
       clone.classList.remove('cancelled','speaking');
       clone.setAttribute('aria-hidden','true');
       let from,to;
       /* Enter/leave travel the full-height road extension to the
        * page edge (behind the garland at the top), never popping
        * in/out at the arch. Longer path inside the slowed
        * travel budget, visible the whole way to the page edge. */
       const view3=doc.defaultView;
       const pageTop=-(view3?view3.scrollY||0:0)-24;
       const pageBottom=(doc.documentElement?doc.documentElement.scrollHeight:0)
         -(view3?view3.scrollY||0:0)+24;
       if(change.kind==='enter'){
         from={x:laneX,y:group.direction==='down'?pageTop:pageBottom};
         to=b.point;
       }else if(change.kind==='exit'){
         from=a.point;
         to={x:laneX,y:group.direction==='down'?pageBottom:pageTop};
       }else{from=a.point;to=b.point;}
       const width=sourceRect.width||30,height=sourceRect.height||20;
       Object.assign(clone.style,{position:'absolute',margin:'0',
         left:(from.x-width/2-networkRect.left)+'px',
         top:(from.y-height/2-networkRect.top)+'px',
         width:width+'px',height:height+'px',transform:'none',visibility:'visible'});
       transitLayer.appendChild(clone);
       if(canonical&&change.kind!=='exit')canonical.style.visibility='hidden';
       const markKey=b&&b.zone==='corridor'?markPending(change.id):null;
       /* Marked departure place: empty dashed outline exactly where
        * the unit sat, removed when it clears its arch. */
       let departureMark=null;
       const sourceEntry=a?sourceZones.get(a.zone):null;
       if(a&&(change.kind==='exit'||change.kind==='travel')){
         departureMark=el('road-departure-mark');
         departureMark.dataset.departure=change.id;
         departureMark.setAttribute('aria-hidden','true');
         Object.assign(departureMark.style,{
           left:(a.rect.left-networkRect.left)+'px',
           top:(a.rect.top-networkRect.top)+'px',
           width:a.rect.width+'px',height:a.rect.height+'px'});
         transitLayer.appendChild(departureMark);
       }
       let finished=false,cleared=false;
       const job={
         clear(){
           if(cleared)return;cleared=true;
           if(departureMark)departureMark.remove();
           if(sourceEntry&&--sourceEntry.clearLeft<=0)
             collapseZone(a.zone,false);
         },
         finish(){
           if(finished)return;finished=true;
           clone.remove();
           if(canonical&&change.kind!=='exit')canonical.style.visibility='';
           unmarkPending(markKey);
           job.clear();
           if(sourceEntry&&--sourceEntry.finishLeft<=0){
             collapseZone(a.zone,false);
             releaseHeight(a.zone,false);
           }
         }};
       /* Mark sits under the traveller clone at the same place. */
       if(departureMark)transitLayer.insertBefore(departureMark,clone);
       activeJobs.push(job);
       units.push({node:clone,from,to,width,job});
     }
     const result=RoadTransit.animateUnits(units,{
       laneX,portals,direction:group.direction,duration,
       onClear:unit=>unit.job.clear(),
       onArrive:unit=>unit.job.finish()
     });
     jobs.push(result.finished);
   }
   return Promise.all(jobs).then(()=>{});
 }
return {layout,animate,settle,scene,view,numbers,nodes};
}
return {create};
});
