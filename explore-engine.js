/* Explore Engine — the shared pure movement engine of the two
 * legacy Explore controllers, extracted 2026-12-24:
 * Addition Explore (game.js) and Subtraction Explore
 * (cancellation-garage-engine.js). Single source for the functions
 * the two controllers previously held as hand-mirrored copies:
 * capacity (game.js called it normalizeUpper), valid, canMove,
 * move, and the initial-state construction.
 *
 * The engines were semantically identical except for the transfer
 * vocabulary: each controller moves units between the blue (first)
 * and gold (second) operand in both directions, but Addition names
 * blue→gold 'top' and gold→blue 'bottom', while Subtraction names
 * blue→gold 'down' and gold→blue 'up' (top≡down, bottom≡up). That
 * vocabulary is the one declared difference, following the
 * win-sequence.js pattern: create(transfers) is a factory and each
 * controller passes its transfer-kind pair {aToB, bToA} — aToB is
 * blue→gold, bToA is gold→blue — at its engine call site. 'entry'
 * (into blue) and 'exit' (out of gold) are spelled the same in
 * both. Translation happens only at the call sites; this module
 * never sees a controller's geometry, rendering, animation or
 * narration, which stay intentionally divergent per controller
 * (side-by-side vs stacked, narrated vs silent).
 *
 * Each operand independently ranges 0..max, where max is the
 * parent-configured upper bound (0..100). Every pair is reachable. */
(function(root){
  'use strict';
  function capacity(raw){return Number.isInteger(raw)&&raw>=0&&raw<=100?raw:20;}
  function valid(state){
    return !!state&&Number.isInteger(state.max)&&state.max>=0&&state.max<=100&&
      Number.isInteger(state.blue)&&Number.isInteger(state.gold)&&
      state.blue>=0&&state.gold>=0&&state.blue<=state.max&&state.gold<=state.max;
  }
  function create(transfers){
    if(!transfers||typeof transfers.aToB!=='string'||typeof transfers.bToA!=='string')
      throw new Error('ExploreEngine.create requires transfers {aToB, bToA}');
    const aToB=transfers.aToB,bToA=transfers.bToA;
    function canMove(state,kind,n){
      if(!valid(state)||![1,10].includes(n))return false;
      if(kind==='entry')return state.blue+n<=state.max;
      if(kind==='exit')return state.gold>=n;
      if(kind===aToB)return state.blue>=n&&state.gold+n<=state.max;
      if(kind===bToA)return state.gold>=n&&state.blue+n<=state.max;
      return false;
    }
    function move(state,kind,n){
      if(!canMove(state,kind,n))return state;
      return {...state,
        blue:state.blue+(kind==='entry'||kind===bToA?n:kind===aToB?-n:0),
        gold:state.gold+(kind===aToB?n:kind===bToA||kind==='exit'?-n:0)};
    }
    function initial(upper){
      const max=capacity(upper);
      return {blue:Math.min(10,max),gold:0,max};
    }
    return {capacity,normalizeUpper:capacity,valid,canMove,move,initial,transfers:{aToB,bToA}};
  }
  const api={create,capacity,normalizeUpper:capacity,valid};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.ExploreEngine=api;
})(typeof window==='undefined'?globalThis:window);
