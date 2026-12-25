/* Each operand independently ranges 0..max, where max is the parent-configured upper bound (0..100). Every pair is reachable. */
(function(root){
  'use strict';
  /* Movement engine: single source in explore-engine.js (loaded
   * before this file). This engine declares only its transfer
   * vocabulary — blue→gold is 'down', gold→blue is 'up' — and
   * re-exports the shared functions (capacity, valid, canMove,
   * move, initial). What stays here is this controller's own
   * geometry/position, which is intentionally unlike Addition
   * Explore's layout. */
  const ExploreEngine=root.ExploreEngine||(typeof require==='function'?require('./explore-engine.js'):null);
  if(!ExploreEngine)throw new Error('explore-engine.js must load before cancellation-garage-engine.js');
  const {capacity,valid,canMove,move,initial}=ExploreEngine.create({aToB:'down',bToA:'up'});
  function geometry(s){
    const matched=Math.min(s.blue,s.gold),rows=n=>Math.ceil(n/10),m=rows(matched);
    // Leave room for entry/exit bends and two clearly separated transfer loops.
    const half=count=>Math.max(230,58+22*(m+rows(count-matched))+(matched&&count>matched?24:0));
    const top=2,blueHeight=half(s.blue),goldHeight=half(s.gold),center=top+blueHeight,bottom=center+goldHeight;
    return {top,blueHeight,goldHeight,center,bottom,height:bottom+2};
  }
  function position(s,side,index,g=geometry(s)){
    const matched=Math.min(s.blue,s.gold),paired=index<matched;
    const slot=paired?index:index-matched,col=slot%10,row=Math.floor(slot/10),x=136+col*22+(col>=5?8:0);
    const y=paired?g.center+(side==='blue'?-1:1)*(17+row*22):side==='blue'?g.top+60+row*22:g.bottom-60-row*22;
    return {x,y,paired};
  }
  const api={capacity,valid,canMove,move,initial,geometry,position};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.CancellationGarage=api;
})(typeof window==='undefined'?globalThis:window);
