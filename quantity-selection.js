/* Explore quantity selection. The two wheels are independent place controls;
 * only their valid stops are shown. 100 is a terminal whole-quantity stop,
 * never a third wheel or an invalid 10-tens + nonzero-ones combination. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ExploreQuantity=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
function stops(q,max,step){if(!Number.isInteger(q)||!Number.isInteger(max)||q<0||q>max||max>100||![1,10].includes(step))throw RangeError('Invalid selector state');
 const tens=Math.floor(q/10),ones=q%10;
 if(step===1)return Array.from({length:Math.min(9,max-tens*10)+1},(_,i)=>tens*10+i);
 const out=Array.from({length:Math.floor((max-ones)/10)+1},(_,i)=>i*10+ones);
 // Expose 100 even when the current ones digit is nonzero. Its tens digit is 10,
 // and the whole-number endpoint resets ones visibly to zero.
 if(max===100&&out[out.length-1]!==100)out.push(100);
 return out;
}
function label(q,step){return step===10?String(Math.floor(q/10)):String(q%10);}
function select(q,max,step,delta){const values=stops(q,max,step),i=values.indexOf(q);return values[Math.max(0,Math.min(values.length-1,i+delta))];}
return {stops,label,select};
});
