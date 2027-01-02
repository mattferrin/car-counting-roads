'use strict';
/* Game list under parent configuration. The list shows only enabled
 * modes/operations, mixed Quest when both operations are on,
 * world-silent links (no theme parameter — the world comes from
 * the configuration, resolved at the target), no capacity picker
 * anywhere, and an unresolved
 * legacy configuration forwards to the landing page.
 * (The per-operand upper-bound boots of the retired Play pages went
 * with those pages; Explore's bound lives in its movement model,
 * covered exhaustively by free-play.test.cjs.) */
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const {seedParentConfig}=require('./quest-test-harness.cjs');

(async()=>{
 // Game list reflects the configuration: only enabled
 // modes/operations, mixed Quest when both operations are on,
 // theme-only links, unresolved forwards to the landing page.
 function games(opts){
  const dom=new JSDOM(read('games.html'),{url:'https://example.test/test/games.html',runScripts:'outside-only'});
  const w=dom.window;
  if(opts)seedParentConfig(w,{path:'/test/',...opts});
  w.eval(read('profiles.js'));w.eval(read('word-quest-settings.js'));
  w.eval(read('solve-session.js'));w.eval(read('games.js'));
  const visible=[...w.document.querySelectorAll('[data-card]')]
   .filter(c=>!c.hidden).map(c=>[c.dataset.card,c.querySelector('h2').textContent]);
  return {w,d:w.document,visible,close:()=>w.close()};
 }
 const legacy={quest:{addition:true,cancellation:false},play:{addition:false,cancellation:true}};
 {
  const g=games(null);
  assert.deepEqual(g.visible,[['solve','Solve'],['free-play','Explore']],'both modes/operations: the one unified Solve + Explore');
  assert.equal(g.d.querySelector('[data-max]'),null,'no capacity picker on the game list');
  for(const link of g.d.querySelectorAll('.choose-world'))
   assert.match(link.getAttribute('href'),/^(free-play\.html|.+\.html)$/,'world-silent or Explore link: no theme rides the link — the target page resolves the world from the parent configuration (theme-consistency redesign)');
  g.close();
 }
 const wqSection=(numbers,words)=>({minSounds:3,maxSounds:3,
  decoding:{minSounds:3,maxSounds:4},categories:{numbers,words},
  operations:{decoding:true,encoding:true},
  sync:{numbers:false,words:false},numbersRanges:null});
 {
  const g=games({wordQuest:wqSection(false,true)});
  assert.deepEqual(g.visible,[['solve','Solve']],'Words only: Solve alone — Explore needs Numbers');
  g.close();
 }
 {
  const g=games({wordQuest:wqSection(false,false)});
  assert.deepEqual(g.visible,[],'no subjects: no games show');
  g.close();
 }
 {
  const g=games({operations:{addition:false,cancellation:true}});
  assert.deepEqual(g.visible,[['solve','Solve'],
   ['free-play','Explore']],'single operation: the unified Solve (entering that operation) and Explore');
  g.close();
 }
 {
  const g=games({needsResolution:legacy});
  assert.equal(g.w.__gamesForward,'index.html','unresolved config forwards to the landing page');
  g.close();
 }
 console.log('Game list parent config passed: the list derives from the enabled subjects, mixed Quest when both operations are on, world-silent links, no capacity picker, unresolved config forwards to the landing page.');
})().catch(e=>{console.error(e);process.exitCode=1;});
