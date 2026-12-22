/* Explore-only quantity policy. All mathematical legality is delegated to
 * FreePlayState.can; no duplicate inventory or movement arithmetic. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExploreRoadControls=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const DEFAULT_QUANTITY=2;
/* Starting inventory by configured per-side maximum. At 15 and above the
 * recognizable 10 and 5 gives every control room to move two objects while
 * keeping all six controls available and bidirectionally adjustable, with a
 * positive subtraction result. The smaller entries are the exhaustive
 * optimum under, in order: most available controls, most bidirectionally
 * adjustable selectors (capacity at least 3 around the default 2), best
 * worst-case availability then adjustability after any first default move,
 * positive/nonnegative subtraction, then smallest inventory. The test suite
 * re-derives that optimum for every maximum below 15. */
const SMALL_STARTS=Object.freeze({
  0:[0,0],1:[1,0],2:[1,1],3:[1,1],4:[3,1],5:[3,1],6:[3,3],7:[4,3],
  8:[3,3],9:[4,3],10:[5,5],11:[6,5],12:[6,5],13:[6,5],14:[6,5]
});
function startingInventory(max){
  if(!Number.isInteger(max)||max<0||max>100)throw RangeError('Invalid maximum');
  return max>=15?[10,5]:SMALL_STARTS[max].slice();
}
function maximum(M,state,kind){for(let n=state.max;n>0;n--)if(M.can(state,kind,n))return n;return 0;}
/* Capacity is what could move; quantity is what the child selected. They
 * are deliberately separate: capacity never becomes the selection merely
 * because a move succeeded. */
function capacities(M,state){return Object.fromEntries(Object.keys(M.vectors).map(kind=>[kind,maximum(M,state,kind)]));}
function clamp(n,cap){return cap?Math.max(1,Math.min(cap,Math.round(n))):0;}
function defaultQuantity(cap){return cap?Math.min(DEFAULT_QUANTITY,cap):0;}
function initialQuantities(caps){return Object.fromEntries(Object.keys(caps).map(kind=>[kind,defaultQuantity(caps[kind])]));}
/* Preserve a feasible deliberate selection, clamp it when capacity falls,
 * and initialize a control that has just become available to 2 (or 1 at
 * capacity 1). An unavailable control carries no latent selection, so if it
 * later reappears it starts at the default rather than resurrecting an old
 * quantity the child can no longer see. */
function reconcileQuantities(previous,previousCaps,caps){
  return Object.fromEntries(Object.keys(caps).map(kind=>{
    const cap=caps[kind];
    if(!cap)return [kind,0];
    if(!previousCaps||!previousCaps[kind]||!previous||!(previous[kind]>0))
      return [kind,defaultQuantity(cap)];
    return [kind,clamp(previous[kind],cap)];
  }));
}
// Visibility policy: a control exists only when its action is actually
// feasible (cap > 0 means some quantity 1..cap is legal, and every
// selectable quantity in that range is legal for these vectors). A cap
// of exactly 1 is a fixed readout, not an adjustable wheel.
function visible(caps){return Object.fromEntries(Object.keys(caps).map(kind=>[kind,caps[kind]>0]));}
function fixed(cap){return cap===1;}
// Gentle, distance-only drag curve (Harmony ergonomics, 2026-12-22): the
// taller 120px selector gets a calmer hand — the first three stops are
// precise at 34px per step (was 24px, which a six-year-old overshot), then
// acceleration is hard-capped by a 3/2-power term — about 6 steps at 150px,
// 12 at 200px, 25 at 300px and 42 at 400px, so large quantities still take
// one long swipe (50 by ~450px) while landing on an exact number stays
// easy. Pure function of distance from the drag start: no velocity, no
// inertia after release, and reversing mid-drag retraces the same numbers
// with no jumps.
function dragSteps(distance){const x=Math.abs(distance)/34;return Math.sign(distance)*(x+1.15*Math.pow(Math.max(0,x-3),1.5));}
// Mouse-wheel/trackpad: accumulate delta so a flick of many small events
// cannot run away — one step per 50 accumulated delta units, remainder kept.
function wheelDelta(carry,delta){const total=carry+delta,steps=Math.trunc(total/50);return {steps,carry:total-steps*50};}
return {DEFAULT_QUANTITY,startingInventory,maximum,capacities,clamp,
  defaultQuantity,initialQuantities,reconcileQuantities,visible,fixed,
  dragSteps,wheelDelta};
});
