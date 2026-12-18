/* Shared two-stop segmented toggle: tap, arrow keys, or drag the
 * highlight across with a finger. The highlight tint follows the
 * finger: it takes the incoming stop's tint once the drag crosses
 * the midpoint, so the switch previews where it will land. A tap
 * still works exactly as before; a drag never commits until the
 * finger lifts past the midpoint.
 *
 * One reusable interaction, several controls: the Grown-ups world
 * choice uses it today (values
 * cars/mermaids, buttons carrying data-theme); a future operation
 * switch (addition/cancellation, buttons carrying data-value)
 * reuses the same create() with its own values. Styling lives with
 * each control; this module owns only the interaction, the sliding
 * highlight position (--segment-step / --segment-preview, mirrored
 * to the legacy --theme-* names), and radio semantics. */
(function(root){
  'use strict';
  var THEME_VALUES=['cars','mermaids'];
  function create(element,options){
    if(!element)return{refresh:function(){}};
    var values=(options.values&&options.values.length===2)?options.values.slice():THEME_VALUES.slice();
    var value=options.value,drag=null,suppressClick=false;
    var buttons=Array.from(element.querySelectorAll('[data-value],[data-theme]'));
    function buttonValue(b){return b.dataset.value||b.dataset.theme;}
    element.setAttribute('role','radiogroup');
    function refresh(){
      element.style.setProperty('--segment-step',values.indexOf(value));
      element.style.setProperty('--theme-step',values.indexOf(value));
      element.dataset.preview=value;
      buttons.forEach(function(b){
        var selected=buttonValue(b)===value;
        b.setAttribute('role','radio');b.setAttribute('aria-checked',String(selected));
        b.setAttribute('aria-pressed',String(selected));b.tabIndex=selected?0:-1;
        b.disabled=!!(options.isBusy&&options.isBusy());
      });
    }
    function choose(next){
      if(values.indexOf(next)<0||next===value||(options.isBusy&&options.isBusy()))return;
      var old=value;value=next;refresh();
      try{var pending=options.onChange(next);if(pending&&pending.catch)pending.catch(function(){value=old;refresh();});}catch(e){value=old;refresh();throw e;}
    }
    function sync(next){
      if(values.indexOf(next)<0)return;
      value=next;refresh();
    }
    buttons.forEach(function(b){b.addEventListener('click',function(){choose(buttonValue(b));});});
    element.addEventListener('keydown',function(e){
      var index=values.indexOf(value);
      if(e.key==='ArrowRight'||e.key==='ArrowDown')index=Math.min(1,index+1);
      else if(e.key==='ArrowLeft'||e.key==='ArrowUp')index=Math.max(0,index-1);
      else if(e.key==='Home')index=0;else if(e.key==='End')index=1;else return;
      e.preventDefault();choose(values[index]);buttons[index].focus();
    });
    function positionAt(clientX){
      var r=element.getBoundingClientRect();
      return Math.max(0,Math.min(values.length-1,(clientX-r.left)/r.width*values.length-.5));
    }
    function clearDrag(e){
      if(!drag||drag.id!==e.pointerId)return;
      drag=null;
      element.classList.remove('is-dragging');
      element.style.removeProperty('--segment-preview');
      element.style.removeProperty('--theme-preview');
      element.dataset.preview=value;
    }
    element.addEventListener('pointerdown',function(e){
      if(e.button!==0||e.isPrimary===false||drag)return;
      suppressClick=false;
      if(options.isBusy&&options.isBusy())return;
      drag={id:e.pointerId,x:e.clientX,moved:false};
      // Keep receiving moves outside the switch while preserving clicks on the pressed button.
      e.target.setPointerCapture&&e.target.setPointerCapture(e.pointerId);
    });
    element.addEventListener('pointermove',function(e){
      if(!drag||drag.id!==e.pointerId)return;
      if(!drag.moved){
        if(Math.abs(e.clientX-drag.x)<=6)return;
        drag.moved=true;
        element.classList.add('is-dragging');
      }
      var pos=positionAt(e.clientX);
      element.style.setProperty('--segment-preview',pos);
      element.style.setProperty('--theme-preview',pos);
      element.dataset.preview=values[Math.round(pos)];
    });
    element.addEventListener('pointerup',function(e){
      if(!drag||drag.id!==e.pointerId)return;
      var moved=drag.moved;
      clearDrag(e);
      if(!moved)return;
      suppressClick=true;
      choose(values[Math.round(positionAt(e.clientX))]);
    });
    element.addEventListener('pointercancel',clearDrag);
    element.addEventListener('lostpointercapture',clearDrag);
    element.addEventListener('click',function(e){
      if(!suppressClick||e.detail===0)return;
      suppressClick=false;
      e.preventDefault();
      e.stopPropagation();
    },true);
    refresh();return {refresh:refresh,sync:sync,value:function(){return value;}};
  }
  var api={VALUES:THEME_VALUES,create:create};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.SegmentedToggle=api;
  root.ThemeSwitch=api;
})(typeof window==='undefined'?globalThis:window);
