(function(root){
  const names=Object.freeze(['game.opened','addition.quest.started','addition.quest.resumed','addition.quest.completed','addition.quest.replaced','addition.quest.assisted','subtraction.quest.started','subtraction.quest.resumed','subtraction.quest.completed','subtraction.quest.replaced','subtraction.quest.assisted','pattern.completed','audio.decode.failed','audio.playback.failed','release.stale','runtime.error','quest.exited','movement.invalid']);
  if(typeof module==='object'&&module.exports) module.exports=names; else root.MathachooEventNames=names;
})(globalThis);
