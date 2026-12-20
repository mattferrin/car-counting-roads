/* Explore-only quantity policy. All mathematical legality is delegated to
 * FreePlayState.can; no duplicate inventory or movement arithmetic. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExploreRoadControls=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
function maximum(M,state,kind){for(let n=state.max;n>0;n--)if(M.can(state,kind,n))return n;return 0;}
function clamp(n,cap){return cap?Math.max(1,Math.min(cap,Math.round(n))):0;}
function defaults(M,state){return Object.fromEntries(Object.keys(M.vectors).map(kind=>[kind,maximum(M,state,kind)]));}
// Visibility policy: a control exists only when its action is actually
// feasible (cap > 0 means some quantity 1..cap is legal, and every
// selectable quantity in that range is legal for these vectors). A cap
// of exactly 1 is a fixed readout, not an adjustable wheel.
function visible(caps){return Object.fromEntries(Object.keys(caps).map(kind=>[kind,caps[kind]>0]));}
function fixed(cap){return cap===1;}
// Gentle, distance-only drag curve (interim tuning, 2026-12-20): the first
// three stops are precise at 24px per step, then acceleration is hard-capped
// by a 3/2-power term — about 5 steps at 100px, 12 at 150px, 19 at 200px,
// 29 at 250px and 39 at 300px, so one swipe never crosses the whole 0-100
// range and landing on an exact number stays easy. Pure function of distance
// from the drag start: no velocity, no inertia after release, and reversing
// mid-drag retraces the same numbers with no jumps.
function dragSteps(distance){const x=Math.abs(distance)/24;return Math.sign(distance)*(x+0.9*Math.pow(Math.max(0,x-3),1.5));}
// Mouse-wheel/trackpad: accumulate delta so a flick of many small events
// cannot run away — one step per 50 accumulated delta units, remainder kept.
function wheelDelta(carry,delta){const total=carry+delta,steps=Math.trunc(total/50);return {steps,carry:total-steps*50};}
return {maximum,clamp,defaults,visible,fixed,dragSteps,wheelDelta};
});
