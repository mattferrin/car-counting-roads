'use strict';
const assert=require('node:assert/strict'),M=require('./free-play-state.js'),R=require('./road-controls.js');
let checks=0;
for(const max of [0,1,9,20,37,50,100])for(let a=0;a<=max;a++)for(let b=0;b<=max;b++){
  // Legality is operation-independent, but explicitly check both policies.
  for(const op of ['addition','subtraction']){
    const s=M.create(a,b,max,op),d=R.capacities(M,s);
    const expected={enterLeft:max-a,leaveLeft:a,up:Math.min(b,max-a),down:Math.min(a,max-b),enterRight:max-b,leaveRight:b};
    for(const k of Object.keys(d)){
      assert.equal(d[k],expected[k]);
      if(d[k]){assert(M.can(s,k,d[k]));assert(M.can(s,k,1));}else assert(!M.can(s,k,1));
      assert(!M.can(s,k,d[k]+1));checks++;
    }
  }
}
assert.equal(R.clamp(0,100),1);assert.equal(R.clamp(1000,100),100);assert.equal(R.clamp(5,0),0);
// Gentle drag curve: precise first stops, hard-capped acceleration.
// Harmony ergonomics (2026-12-22): 34px per initial step (was 24px).
// Explicit px -> rounded steps so tuning changes are deliberate.
const curve=[[0,0],[17,1],[34,1],[68,2],[102,3],[150,6],[200,12],[250,18],[300,25],[400,42],[500,61]];
const ticks=v=>Math.sign(v)*Math.round(Math.abs(v)); // controller tick rounding
for(const [px,steps] of curve){
  assert.equal(ticks(R.dragSteps(px)),steps,`drag ${px}px`);
  assert.equal(ticks(R.dragSteps(-px)),-steps,`drag -${px}px`);
}
// One full swipe never crosses the whole range; exact landings stay easy,
// and a large quantity is still one long swipe away (50 by ~450px).
assert(R.dragSteps(300)<40);assert(R.dragSteps(102)===3);
assert(R.dragSteps(450)>=50&&R.dragSteps(450)<=55);
for(let d=1;d<=400;d++){
  assert(R.dragSteps(d)>=R.dragSteps(d-1),'monotonic');
  assert(R.dragSteps(d)-R.dragSteps(d-1)<0.25,'per-pixel step bound');
  assert.equal(R.dragSteps(-d),-R.dragSteps(d),'odd symmetry / reversible');
}
// Mouse-wheel accumulation: small trackpad deltas add up, flicks cannot run away.
assert.deepEqual(R.wheelDelta(0,100),{steps:2,carry:0});
assert.deepEqual(R.wheelDelta(0,10),{steps:0,carry:10});
assert.deepEqual(R.wheelDelta(40,10),{steps:1,carry:0});
assert.deepEqual(R.wheelDelta(0,-120),{steps:-2,carry:-20});
// Visibility policy: a control exists only when its action is feasible.
// 100+100 at max 100: transfers and enters absent, both leaves present.
const visAt=(a,b,max)=>R.visible(R.capacities(M,M.create(a,b,max,'addition')));
assert.deepEqual(visAt(100,100,100),
  {enterLeft:false,leaveLeft:true,up:false,down:false,enterRight:false,leaveRight:true});
assert.deepEqual(visAt(0,0,100),
  {enterLeft:true,leaveLeft:false,up:false,down:false,enterRight:true,leaveRight:false});
assert.deepEqual(visAt(0,100,100),
  {enterLeft:true,leaveLeft:false,up:true,down:false,enterRight:false,leaveRight:true});
assert.deepEqual(visAt(100,0,100),
  {enterLeft:false,leaveLeft:true,up:false,down:true,enterRight:true,leaveRight:false});
assert.deepEqual(visAt(0,0,0),
  {enterLeft:false,leaveLeft:false,up:false,down:false,enterRight:false,leaveRight:false});
// Transfer returns as soon as the destination has space.
assert.equal(visAt(99,100,100).up,true);assert.equal(visAt(100,99,100).down,true);
// Cap boundaries: 1 is the fixed readout, 99 stays adjustable.
assert.equal(R.fixed(1),true);assert.equal(R.fixed(0),false);
assert.equal(R.fixed(99),false);assert.equal(R.fixed(2),false);
assert.equal(R.capacities(M,M.create(99,0,100,'addition')).enterLeft,1);
assert.equal(R.capacities(M,M.create(99,0,100,'addition')).down,99);

/* Starting experience. Capacity and selected quantity are separate:
 * every available selector starts at 2 (1 only when that is its whole
 * capacity), never at its maximum merely because more could move. */
assert.equal(R.DEFAULT_QUANTITY,2);
assert.deepEqual(R.initialQuantities({a:0,b:1,c:2,d:3,e:100}),
  {a:0,b:1,c:2,d:2,e:2});
for(let max=15;max<=100;max++)assert.deepEqual(R.startingInventory(max),[10,5]);
assert.throws(()=>R.startingInventory(-1),RangeError);
assert.throws(()=>R.startingInventory(101),RangeError);
assert.throws(()=>R.startingInventory(2.5),RangeError);

/* For the standard and larger maxima, both operations start at 10 and 5:
 * all six controls available, every roller showing 1, 2, 3 with 2 selected
 * (capacity at least 3), and every first two-object movement preserves all
 * six controls, bidirectional adjustment, and a positive subtraction. */
for(const max of [15,20,21,50,100])for(const op of ['addition','subtraction']){
  const [a,b]=R.startingInventory(max),s=M.create(a,b,max,op),caps=R.capacities(M,s);
  assert.equal(M.answer(s),op==='addition'?15:5);
  assert.deepEqual(R.initialQuantities(caps),
    Object.fromEntries(Object.keys(M.vectors).map(k=>[k,2])));
  for(const [kind,[dl,dr]] of Object.entries(M.vectors)){
    assert(caps[kind]>=3,`${max} ${op} ${kind} roller can show 1, 2, 3`);
    const next=M.create(a+2*dl,b+2*dr,max,op),nextCaps=R.capacities(M,next);
    assert(Object.values(nextCaps).every(cap=>cap>=3),
      `${max} ${op} first ${kind} by 2 preserves six bidirectional controls`);
    assert(next.left.length-next.right.length>0,
      `${max} ${op} first ${kind} by 2 keeps subtraction positive`);
  }
}

/* Smaller maxima: independently re-derive the exhaustive optimum under
 * the stated priorities and compare it with the shipped table. Priority 3
 * is worst-case availability, then worst-case bidirectional adjustability,
 * after any first movement at that control's default quantity. */
const scoreStart=(a,b,max)=>{
  const caps=R.capacities(M,M.create(a,b,max,'addition'));
  const available=Object.values(caps).filter(cap=>cap>0).length;
  const bidirectional=Object.values(caps).filter(cap=>cap>=3).length;
  let worstAvailable=available,worstBidirectional=bidirectional;
  for(const [kind,[dl,dr]] of Object.entries(M.vectors)){
    if(!caps[kind])continue;
    const q=R.defaultQuantity(caps[kind]);
    const nextCaps=R.capacities(M,M.create(a+q*dl,b+q*dr,max,'addition'));
    worstAvailable=Math.min(worstAvailable,
      Object.values(nextCaps).filter(cap=>cap>0).length);
    worstBidirectional=Math.min(worstBidirectional,
      Object.values(nextCaps).filter(cap=>cap>=3).length);
  }
  return [available,bidirectional,worstAvailable,worstBidirectional,
    a>b?1:a===b?0:-1,-(a+b)];
};
const compareScore=(x,y)=>{
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
  return 0;
};
const expectedSmall={0:[0,0],1:[1,0],2:[1,1],3:[1,1],4:[3,1],5:[3,1],
  6:[3,3],7:[4,3],8:[3,3],9:[4,3],10:[5,5],11:[6,5],12:[6,5],13:[6,5],14:[6,5]};
for(let max=0;max<15;max++){
  assert.deepEqual(R.startingInventory(max),expectedSmall[max],`max ${max} start`);
  const chosen=scoreStart(...R.startingInventory(max),max);
  for(let a=0;a<=max;a++)for(let b=0;b<=max;b++)
    assert(compareScore(chosen,scoreStart(a,b,max))>=0,
      `max ${max}: ${R.startingInventory(max)} is not beaten by ${a},${b}`);
  // The configured maximum is never exceeded, and subtraction never starts
  // negative at these smaller maxima.
  const [a,b]=R.startingInventory(max);
  assert(a<=max&&b<=max&&a>=b);
}

/* Quantity reconciliation across repeated movements and boundaries:
 * deliberate selections persist where feasible, clamp when capacity falls,
 * do not spring back when capacity rises again, disappear without a latent
 * selection, and reappear at the default. Large deliberate quantities are
 * not restricted below their feasible capacity. */
assert.deepEqual(
  R.reconcileQuantities({a:7,b:7,c:7,d:0,e:1},{a:10,b:10,c:10,d:0,e:5},
    {a:10,b:3,c:0,d:1,e:100}),
  {a:7,b:3,c:0,d:1,e:1});
assert.deepEqual(
  R.reconcileQuantities({a:3,b:0},{a:3,b:0},{a:100,b:100}),
  {a:3,b:2},'clamped selection stays; reappearing control defaults to 2');
assert.deepEqual(
  R.reconcileQuantities({a:100},{a:100},{a:100}),{a:100});
assert.deepEqual(
  R.reconcileQuantities({a:2},{a:5},{a:5}),{a:2},
  'operation switching leaves feasible selections untouched');

/* Sequential state-level check: choosing 7, moving 7, then reconciling
 * keeps 7 on every control whose capacity still permits it, rather than
 * resetting each selector to its new maximum. */
{
  const s=M.create(10,5,20,'addition'),caps=R.capacities(M,s);
  const chosen=Object.fromEntries(Object.keys(caps).map(k=>[k,Math.min(7,caps[k])]));
  const next=M.create(17,5,20,'addition'); // enterLeft by the chosen 7
  const nextCaps=R.capacities(M,next);
  const kept=R.reconcileQuantities(chosen,caps,nextCaps);
  assert.equal(kept.enterLeft,3,'capacity fell to 3, so 7 clamps to 3');
  assert.equal(kept.leaveLeft,7,'feasible deliberate 7 is preserved');
  assert.equal(kept.down,7);
  assert.notDeepEqual(kept,nextCaps,'selections are not reset to capacity');
}

console.log(`${checks} action-cap checks passed; starting inventory, quantity reconciliation, clamp, gentle drag curve and visibility policy passed.`);
