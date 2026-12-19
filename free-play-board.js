/* Adapter over the shared production board primitives and geometry. No trail,
 * speech, number markup, or independent quantity arithmetic lives here. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FreePlayBoard=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
function create({board,presentation,geometry,cancellationBoard,theme}){
 const doc=board.ownerDocument, nodes=new Map(), sides=['left','right'], $=s=>board.querySelector(s), grids={left:$('#left-grid'),right:$('#right-grid')}, numbers={left:$('#left-num'),right:$('#right-num')}, corridor=$('#corridor-pairs');
 const view=presentation.createView({board,numbers,lanes:{left:$('#left-lane'),right:$('#right-lane')}});
 function el(cls){const n=doc.createElement('div');n.className=cls;return n;}
 function unit(id,side,paired){let n=nodes.get(id);if(!n){n=doc.createElement('span');n.className='obj';n.dataset.id=id;nodes.set(id,n);}if(n.dataset.side!==side){n.dataset.side=side;presentation.paintObject(n,theme==='mermaids'?(side==='left'?'mermaid-teal':'mermaid-pink'):(side==='left'?'car-blue':'car-gold'),null);}n.classList.toggle('cancelled',paired);return n;}
 function place(n,box){Object.assign(n.style,{position:'absolute',left:'0px',top:'0px',width:box.width+'px',height:box.height+'px',transform:`translate(${box.left}px,${box.top}px)`});}
 function layout(s){const paired=new Set(s.pairs.flat());for(const side of sides){const grid=grids[side],ids=s[side].filter(id=>!paired.has(id)),rows=Math.max(1,Math.ceil(ids.length/10));const g=geometry.create(grid.clientWidth||1,theme,{onesLabelRows:[]});grid.style.height=g.rows(0,rows).height+'px';const bands=[],hundreds=[];for(let i=0;i<ids.length;i+=10){const y=side==='left'?Math.floor(i/10):rows-1-Math.floor(i/10);bands.push({kind:ids.length-i>=10?'ten':'one',box:g.rows(y,1)});}if(ids.length===100)hundreds.push(g.rows(0,10));presentation.paintGarageDecorations(grid,theme,bands,hundreds);
 ids.forEach((id,i)=>{const n=unit(id,side,false);delete n.dataset.historyX;delete n.dataset.historyY;grid.appendChild(n);place(n,g.slot(i%10,side==='left'?Math.floor(i/10):rows-1-Math.floor(i/10)));});}
 // Use the exact same pair geometry, markings and group outlines as Quest.
 const count=s.pairs.length,rows=Math.ceil(count/10),metrics=cancellationBoard.corridorMetrics(corridor.clientWidth||grids.left.clientWidth||300,theme,rows,false);
 const slots=new Set(s.pairs.map((_,i)=>`${i%10},${Math.floor(i/10)}`));
 corridor.querySelectorAll('.pair-bond,.pair-cross').forEach(n=>{if(!slots.has(n.dataset.pair))n.remove();});
 s.pairs.forEach(([a,b],i)=>{const slot={x:i%10,y:Math.floor(i/10)};for(const [id,side] of [[a,'left'],[b,'right']]){const n=unit(id,side,true);n.dataset.historyX=slot.x;n.dataset.historyY=slot.y;corridor.appendChild(n);}cancellationBoard.markPairCancelled(corridor,slot);});
 corridor.setAttribute('aria-label',`${count} cancelled pairs`);
 const live=new Set([...s.left,...s.right]);for(const [id,node] of nodes)if(!live.has(id)){node.remove();nodes.delete(id);}
 cancellationBoard.layoutCorridor(corridor,metrics,false);
 for(const side of sides){numbers[side].innerHTML=presentation.digitSpans(s[side].length);numbers[side].setAttribute('aria-label',`${s[side].length} total, ${count} paired`);}
 }
 function animate(s){const previous=new Map([...nodes].map(([id,n])=>[id,n.getBoundingClientRect()]));layout(s);if(doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(const [id,n] of nodes){const a=previous.get(id),b=n.getBoundingClientRect();if(a&&n.animate){const dx=a.x-b.x,dy=a.y-b.y;if(Math.abs(dx)+Math.abs(dy)>1)n.animate([{translate:`${dx}px ${dy}px`},{translate:'0px 0px'}],{duration:260,easing:'ease-out'});}}}
 return {layout,animate,view,numbers,nodes};
}
return {create};
});
