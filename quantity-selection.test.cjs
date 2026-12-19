'use strict';
/* Explore quantity selection must never offer a dead state: every selectable
 * quantity (wheels, drag, tap, keyboard, mouse wheel all share these stops)
 * has at least one enabled action, and the dynamic cap is maximal. Zero is
 * not selectable when cap>=1 because it enables no action; cap 0 is the
 * degenerate parent-upper-0 case and must not crash. */
const assert=require('node:assert/strict'),S=require('./quantity-selection.js'),M=require('./free-play-state.js');
let cases=0;
for(let cap=1;cap<=100;cap++)for(let q=1;q<=cap;q++)for(const step of [1,10]){
  const stops=S.stops(q,cap,step);
  assert(stops.includes(q),`q ${q} cap ${cap} step ${step}`);
  assert(stops.every((n,i)=>n>=1&&n<=cap&&(!i||n>stops[i-1])),`stops ${stops} q ${q} cap ${cap}`);
  assert.equal(S.select(q,cap,step,0),q);
  assert(stops.every(n=>step===1?Math.floor(n/10)===Math.floor(q/10):n===100||n===10&&cap===10||n===1||n%10===q%10));
  assert.equal(S.select(q,cap,step,-100),stops[0]);
  assert.equal(S.select(q,cap,step,100),stops.at(-1));
  cases++;
}
assert.deepEqual(S.stops(0,0,1),[0]);assert.deepEqual(S.stops(0,0,10),[0]);
assert.equal(S.select(0,0,10,1),0);
// Every quantity 1..cap is reachable through the two wheels (the tens
// wheel's zero stop lands on 1, so ones=0 quantities are not a trap).
for(let cap=1;cap<=100;cap++){
  const seen=new Set([1]),todo=[1];
  while(todo.length){const q=todo.pop();for(const step of [1,10])for(const v of S.stops(q,cap,step))if(!seen.has(v)){seen.add(v);todo.push(v);}}
  assert.equal(seen.size,cap,`capacity ${cap}`);
  for(let q=1;q<=cap;q++)assert(seen.has(q),`reach ${q}/${cap}`);
}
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
assert.deepEqual(S.stops(15,15,10),[5,15]);
assert.deepEqual(S.stops(15,15,1),[10,11,12,13,14,15]);
// 100 stays reachable exactly when feasible.
assert.equal(M.maxQuantity(M.create(0,0,100,'addition')),100);
assert.equal(M.maxQuantity(M.create(100,100,100,'subtraction')),100);
assert(S.stops(95,100,10).includes(100));
assert(!S.stops(50,50,10).includes(100));
assert.deepEqual(S.stops(5,10,10),[5,10]); // cap 10 terminal stop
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
console.log({selectorCases:cases,capacitiesReachable:100,deadStateStates:states,invalidBeatCases:5});
