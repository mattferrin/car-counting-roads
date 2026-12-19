/* Explore quantity selection. The two wheels are independent place controls;
 * only their valid stops are shown. The cap passed in is dynamic: the largest
 * quantity with at least one feasible action for the current operands (see
 * FreePlayState.maxQuantity), so no selectable stop is a dead state. Zero is
 * not selectable when the cap is at least 1 (it enables no action either);
 * the tens wheel's zero stop therefore lands on quantity 1. 100 is a terminal
 * whole-quantity stop, never a third wheel or an invalid 10-tens + nonzero
 * ones combination, and is reachable only when the cap actually allows it. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExploreQuantity=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
function stops(q,cap,step){if(!Number.isInteger(q)||!Number.isInteger(cap)||cap<0||cap>100||![1,10].includes(step)||(cap===0?q!==0:q<1||q>cap))throw RangeError('Invalid selector state');
 if(cap===0)return [0];
 const tens=Math.floor(q/10),ones=q%10;
 if(step===1){const out=[];for(let i=tens===0?1:0;i<=Math.min(9,cap-tens*10);i++)out.push(tens*10+i);return out;}
 const out=[];
 for(let i=0;i*10+ones<=cap;i++){const v=i*10+ones;out.push(v===0?1:v);}
 // Expose 100 even when the current ones digit is nonzero. Its tens digit is 10,
 // and the whole-number endpoint resets ones visibly to zero.
 if(cap===100&&out[out.length-1]!==100)out.push(100);
 // Cap exactly 10 would otherwise make 10 unreachable (no ones=0 quantity
 // below it to spin the tens wheel from); expose it as a terminal stop too.
 if(cap===10&&out[out.length-1]!==10)out.push(10);
 return out;
}
function label(q,step){return step===10?String(Math.floor(q/10)):String(q%10);}
function select(q,cap,step,delta){const values=stops(q,cap,step),i=values.indexOf(q);return values[Math.max(0,Math.min(values.length-1,i+delta))];}
return {stops,label,select};
});
