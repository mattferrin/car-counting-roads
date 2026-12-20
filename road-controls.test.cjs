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
assert.equal(R.dragSteps(24),1);assert.equal(R.dragSteps(-24),-1);assert.equal(R.dragSteps(48),2);assert(R.dragSteps(210)>=99);
for(let d=1;d<400;d++)assert(R.dragSteps(d)>=R.dragSteps(d-1));
console.log(`${checks} action-cap checks passed; clamp and acceleration passed.`);
