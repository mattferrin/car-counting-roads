'use strict';
const assert=require('node:assert/strict'),M=require('./free-play-state.js'),R=require('./road-controls.js');
let checks=0;
for(const max of [0,1,9,20,37,50,100])for(let a=0;a<=max;a++)for(let b=0;b<=max;b++){
  // Legality is operation-independent, but explicitly check both policies.
  for(const op of ['addition','subtraction']){
    const s=M.create(a,b,max,op),d=R.defaults(M,s);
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
// Explicit px -> rounded steps so tuning changes are deliberate.
const curve=[[0,0],[12,1],[24,1],[48,2],[72,3],[100,5],[150,12],[200,19],[250,29],[300,39],[400,62]];
const ticks=v=>Math.sign(v)*Math.round(Math.abs(v)); // controller tick rounding
for(const [px,steps] of curve){
  assert.equal(ticks(R.dragSteps(px)),steps,`drag ${px}px`);
  assert.equal(ticks(R.dragSteps(-px)),-steps,`drag -${px}px`);
}
// One full swipe never crosses the whole range; exact landings stay easy.
assert(R.dragSteps(300)<40);assert(R.dragSteps(100)>=5&&R.dragSteps(100)<=8);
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
const visAt=(a,b,max)=>R.visible(R.defaults(M,M.create(a,b,max,'addition')));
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
assert.equal(R.defaults(M,M.create(99,0,100,'addition')).enterLeft,1);
assert.equal(R.defaults(M,M.create(99,0,100,'addition')).down,99);
console.log(`${checks} action-cap checks passed; clamp, gentle drag curve and visibility policy passed.`);
