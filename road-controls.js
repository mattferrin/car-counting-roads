/* Explore-only quantity policy. All mathematical legality is delegated to
 * FreePlayState.can; no duplicate inventory or movement arithmetic. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExploreRoadControls=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
function maximum(M,state,kind){for(let n=state.max;n>0;n--)if(M.can(state,kind,n))return n;return 0;}
function clamp(n,cap){return cap?Math.max(1,Math.min(cap,Math.round(n))):0;}
function defaults(M,state){return Object.fromEntries(Object.keys(M.vectors).map(kind=>[kind,maximum(M,state,kind)]));}
// First two stops are deliberately precise; a long drag accelerates smoothly.
// No inertial movement after release: the displayed number is the submitted one.
function dragSteps(distance){const x=Math.abs(distance)/24;return Math.sign(distance)*(x+Math.pow(Math.max(0,x-2),2)*2.2);}
return {maximum,clamp,defaults,dragSteps};
});
