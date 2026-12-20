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
console.log(`${checks} action-cap checks passed; clamp and gentle drag curve passed.`);
