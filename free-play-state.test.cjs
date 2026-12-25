'use strict';
const assert=require('node:assert/strict'),M=require('./free-play-state.js');
// A contract fixture, not a replacement production CountingPlan. The actual
// CountingPlan differential tests are in the earlier cumulative increment.
const fixture={planMovement({left,right,direction,amount,operation}){let beats=[];for(const d of [100,10,1])while(amount>=d){const before={left,right};left+=d*direction.left;right+=d*direction.right;beats.push({before,after:{left,right},direction,denomination:d});amount-=d;}return {operation,beats,end:{left,right}};}};
let attempts=0,legal=0,beats=0,switches=0;const eq=(a,b)=>assert.deepEqual(a,b);function verify(s){const ids=[...s.left,...s.right];eq(new Set(ids).size,ids.length);eq(s.pairs.length,s.operation==='subtraction'?Math.min(s.left.length,s.right.length):0);const used=new Set(s.pairs.flat());eq(used.size,s.pairs.length*2);assert(s.pairs.every(([a,b])=>s.left.includes(a)&&s.right.includes(b)));assert(s.left.length<=s.max&&s.right.length<=s.max);}
for(const max of [0,1,9,20,37,100])for(let a=0;a<=max;a+=max>20?5:1)for(let b=0;b<=max;b+=max>20?5:1)for(const op of ['addition','subtraction']){const s=M.create(a,b,max,op);verify(s);let t=M.change(s,op==='addition'?'subtraction':'addition');eq(t.left,s.left);eq(t.right,s.right);eq(t.serial,s.serial);verify(t);switches++;
for(const [kind,[dl,dr]] of Object.entries(M.vectors))for(const n of [0,1,3,10,17,35,100]){attempts++;let p=M.plan(s,kind,n,fixture),ok=n>0&&a+dl*n>=0&&a+dl*n<=max&&b+dr*n>=0&&b+dr*n<=max;eq(!!p,ok);if(!p)continue;legal++;let t=s;for(const beat of p.beats){let old=t;t=M.applyBeat(t,beat);verify(t);for(const [l,r] of old.pairs)if(t.left.includes(l)&&t.right.includes(r))assert(t.pairs.some(([x,y])=>x===l&&y===r));beats++;}eq([t.left.length,t.right.length],[a+dl*n,b+dr*n]);eq(M.answer(t),a+dl*n+(op==='addition'?1:-1)*(b+dr*n));if(dl&&dr)eq([...t.left,...t.right].sort((a,b)=>a-b),[...s.left,...s.right].sort((a,b)=>a-b));}}
console.log(JSON.stringify({attempts,legal,beats,switches}));
/* Migrated from quantity-selection.test.cjs (deletion track D1): its
 * M.* assertions pin this module (free-play-state.js) — maxQuantity,
 * feasible, applyBeat, create — so they live here now, verbatim. Its
 * S.* assertions pinned the deleted quantity-selection.js and were
 * removed with it. Before: quantity-selection.test.cjs had 27 static
 * assert call sites (11 M.*, 16 S.*) and 23,025,905 dynamic assert
 * executions (22,960,147 M.*, 65,758 S.*); this file had 4 static
 * assert call sites and 2,228,330 dynamic executions. After: this
 * file has 15 static assert call sites (4 + 11 migrated) and
 * 25,188,477 dynamic executions (2,228,330 + 22,960,147) — the
 * combined total is preserved except the 16 static / 65,758 dynamic
 * S.* assertions removed with the dead module. */
// Exhaustive dead-state regression: for every parent upper bound and every
// operand pair, the cap derived from actual action feasibility equals the
// entry/exit bound, every selectable quantity has a feasible action, and
// cap+1 (when within the parent bound) has none.
let states=0;
for(let upper=0;upper<=100;upper++)for(let a=0;a<=upper;a++)for(let b=0;b<=upper;b++){
  const s={left:{length:a},right:{length:b},max:upper};
  const cap=M.maxQuantity(s);
  assert.equal(cap,Math.max(a,b,upper-a,upper-b),`cap ${a},${b},${upper}`);
  for(let q=1;q<=cap;q++)assert(M.feasible(s,q),`dead selectable ${q} at ${a},${b},${upper}`);
  if(cap<upper)assert(!M.feasible(s,cap+1),`cap not maximal ${a},${b},${upper}`);
  assert(!M.feasible(s,0));
  states++;
}
// Matt's example: upper 20, operands 10 and 5 -> cap 15, not 20.
const example=M.create(10,5,20,'addition');
assert.equal(M.maxQuantity(example),15);
assert(M.feasible(example,15));assert(!M.feasible(example,16));
// 100 stays reachable exactly when feasible.
assert.equal(M.maxQuantity(M.create(0,0,100,'addition')),100);
assert.equal(M.maxQuantity(M.create(100,100,100,'subtraction')),100);
// A completed move always leaves its reverse action, so the selected
// quantity is never dead afterwards (controller also clamps defensively
// after moves/toggles/interruptions).
for(const [a,b,upper] of [[10,5,20],[0,0,100],[100,100,100],[3,17,20],[20,20,20]])
  for(const kind of Object.keys(M.vectors)){
    const s=M.create(a,b,upper,'addition'),cap=M.maxQuantity(s);
    if(!M.can(s,kind,cap))continue;
    const d=M.vectors[kind],after={left:{length:a+d[0]*cap},right:{length:b+d[1]*cap},max:upper};
    assert(M.maxQuantity(after)>=cap,`post-move dead ${kind} ${a},${b},${upper}`);
  }
const s=M.create(8,5,20,'subtraction');
for(const [d,n] of [[{left:1,right:1},1],[{left:-1,right:-1},1],[{left:0,right:0},1],[{left:2,right:0},1],[{left:1,right:0},2]])
  assert.throws(()=>M.applyBeat(s,{direction:d,denomination:n,before:{left:8,right:5},after:{left:8+d.left*n,right:5+d.right*n}}),/Invalid movement beat/);
console.log({deadStateStates:states,invalidBeatCases:5});
