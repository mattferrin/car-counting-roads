/* Free Play policy: one physical inventory; the operation only changes pairing.
 * CountingPlan owns denomination decomposition, whole-number beats and speech. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FreePlayState=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const sides=['left','right'];
const vectors=Object.freeze({enterLeft:[1,0],leaveLeft:[-1,0],up:[1,-1],down:[-1,1],enterRight:[0,1],leaveRight:[0,-1]});
function pair(s,previous=[]){if(s.operation==='addition')return [];const l=new Set(s.left),r=new Set(s.right),out=[];for(const [a,b] of previous){if(l.has(a)&&r.has(b)){out.push([a,b]);l.delete(a);r.delete(b);}}const la=[...l],ra=[...r];for(let i=0;i<Math.min(la.length,ra.length);i++)out.push([la[i],ra[i]]);return out;}
function create(a,b,max,operation){if(!Number.isInteger(max)||max<0||max>100||![a,b].every(n=>Number.isInteger(n)&&n>=0&&n<=max)||!['addition','subtraction'].includes(operation))throw RangeError('Invalid inventory');const s={left:Array.from({length:a},(_,i)=>i+1),right:Array.from({length:b},(_,i)=>a+i+1),serial:a+b,max,operation,pairs:[]};s.pairs=pair(s);return s;}
function can(s,kind,n){const d=Object.prototype.hasOwnProperty.call(vectors,kind)&&vectors[kind];return !!d&&Number.isInteger(n)&&n>0&&sides.every((side,i)=>s[side].length+d[i]*n>=0&&s[side].length+d[i]*n<=s.max);}
function feasible(s,n){return Object.keys(vectors).some(kind=>can(s,kind,n));}
/* Largest selectable quantity: derived from actual action feasibility so a
 * child can never select a quantity with every action disabled. Every
 * quantity from 1 through this cap has at least one feasible action. */
function maxQuantity(s){for(let n=s.max;n>0;n--)if(feasible(s,n))return n;return 0;}
function change(s,operation){if(!['addition','subtraction'].includes(operation))throw Error('Unknown operation');if(s.operation===operation)return s;const t={...s,operation};t.pairs=pair(t);return t;}
function plan(s,kind,amount,counting){if(!can(s,kind,amount))return null;const [left,right]=vectors[kind];return counting.planMovement({operation:s.operation,left:s.left.length,right:s.right.length,amount,direction:{left,right}});}
function applyBeat(s,beat){const d=beat.direction,n=beat.denomination;if(!d||![1,10,100].includes(n)||!Object.values(vectors).some(v=>v[0]===d.left&&v[1]===d.right))throw Error('Invalid movement beat');for(const side of sides){if(s[side].length!==beat.before[side]||beat.after[side]!==beat.before[side]+d[side]*n||beat.after[side]<0||beat.after[side]>s.max)throw Error('Invalid or stale beat');}const t={...s,left:s.left.slice(),right:s.right.slice()};const from=sides.find(k=>d[k]===-1),to=sides.find(k=>d[k]===1);let ids=[];if(from){const a=t[from];ids=n>=10?a.splice(0,n):a.splice(a.length-n,n);}if(to){if(!from)ids=Array.from({length:n},()=>++t.serial);const a=t[to];if(n>=10)a.splice(Math.floor(a.length/10)*10,0,...ids);else a.push(...ids);}t.pairs=pair(t,s.pairs);return t;}
function answer(s){return s.left.length+(s.operation==='addition'?1:-1)*s.right.length;}
return {create,can,feasible,maxQuantity,change,plan,applyBeat,answer,vectors};
});
