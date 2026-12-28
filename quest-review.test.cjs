'use strict';
// Exercise the actual presentation-boundary functions in isolation. The DOM
// integration suite must also cover these transitions with the real controllers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'power-of-ten.js'), 'utf8');
function extract(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a >= 0 && b > a, 'source anchors');
  return source.slice(a,b);
}
function element() {
  const classes = new Set();
  return {hidden:false, disabled:false, classList:{toggle(k,v){v?classes.add(k):classes.delete(k)},add(k){classes.add(k)},contains(k){return classes.has(k)}},addEventListener(){},focus(){this.focused=true}};
}
function setup() {
  const body=element(), button=element(), calls=[];
  const plans={star:{a:14,b:7},bridge:{a:12,b:8}};
  const ctx={doc:{body,createElement:element,querySelectorAll:()=>[]},banner:{appendChild(){}},root:{scrollTo(){},setTimeout:(fn,ms)=>{ctx.watchdog={fn,ms};return 1;},clearTimeout(){ctx.watchdog=null;}},hooks:{canStartChoice:()=>ctx.canStart,onReviewAdvance:()=>calls.push('advance')},parkSpeak:()=>calls.push('park'),canStart:true,waiting:true,completionShown:null,discoveryShown:null,fusionShown:null,collectedOverride:null,plannedChoices:plans,shelfAnimGen:0,awaitingPresentation:()=>ctx.waiting,gateButtons:()=>[button],renderBannerOffer:()=>calls.push('banner'),renderShelf:()=>calls.push('shelf'),renderFork:()=>calls.push('fork'),progression:{settle(id){if(id!=='win'||!ctx.waiting)return false;ctx.waiting=false;return true}},updateSession:()=>calls.push('receipt'),settlePresentation:()=>{calls.push('settle');ctx.collectedOverride=null;if(ctx.maybeReviewReady)ctx.maybeReviewReady();}};
  vm.createContext(ctx);
  vm.runInContext(extract("    var reviewPhase = '';",'    function gateButtons()')+extract('    function finishPresentation(id, status)', '    /* Present the win in the banner.'),ctx);
  return {ctx,body,button,plans,calls};
}
{
  const {ctx:c,body,button,plans,calls}=setup();
  assert(c.reviewNext.hidden);
  c.setReviewPhase('waiting');assert(c.reviewPending());assert(c.reviewNext.hidden);assert.equal(c.advanceReview(),false);
  assert.equal(c.finishPresentation('stale','presented'),false);assert(c.reviewNext.hidden);
  assert.equal(c.finishPresentation('win','presented'),true);assert(!c.reviewNext.hidden);assert(!c.reviewNext.disabled);assert(body.classList.contains('quest-review-ready'));
  assert.equal(c.finishPresentation('win','presented'),false);
  c.canStart=false;assert.equal(c.advanceReview(),false);c.canStart=true;
  assert.equal(c.advanceReview(),true);assert.equal(c.plannedChoices,plans);assert.deepEqual(c.plannedChoices,plans);assert(body.classList.contains('pattern-entry'));assert(c.reviewNext.hidden);assert(!c.reviewPending());assert(button.focused);assert.equal(c.advanceReview(),false);assert.equal(calls.filter(x=>x==='receipt').length,1);assert.equal(calls.filter(x=>x==='advance').length,1);assert.equal(calls.filter(x=>x==='park').length,1,'the speak button is parked exactly once, on the successful advance only');
}
{
  // A receipt during active regrouping beats must not settle/kill
  // them: review stays waiting until the beats settle, then Next.
  const {ctx:c,calls}=setup();c.setReviewPhase('waiting');c.collectedOverride=3;assert.equal(c.reviewHistoryOnly(),false);c.finishPresentation('win','fallback');assert(!calls.includes('settle'),'receipt does not kill active beats');assert.equal(c.shelfAnimGen,0);assert(c.reviewNext.hidden,'Next waits for beats to settle');assert(c.reviewPending());assert(c.watchdog&&c.watchdog.ms===20000,'stall watchdog armed');
  c.collectedOverride=null;assert.equal(c.maybeReviewReady(),true);assert(!c.reviewNext.hidden,'Next ready once beats settled');assert.equal(c.watchdog,null,'watchdog cleared on ready');
}
{
  // Stash model (2026-12-25): there is no deferred prize any
  // more — a win counts at its own completion and the stash
  // (pattern state only) never lags the collected display.
  // The only lag that holds the review is a live reward lag:
  // a collectedOverride still in flight.
  const {ctx:c}=setup();c.setReviewPhase('waiting');c.collectedOverride=3;assert.equal(c.reviewHistoryOnly(),false,'a live reward lag holds the review');c.collectedOverride=null;assert.equal(c.reviewHistoryOnly(),true,'once settled, the review is history-only');
}
{
  // Stall recovery: watchdog settles to committed totals and
  // promotes the review rather than stranding the child.
  const {ctx:c,calls}=setup();c.setReviewPhase('waiting');c.collectedOverride=3;c.finishPresentation('win','fallback');const wd=c.watchdog;assert(wd);c.collectedOverride=null;wd.fn();assert(calls.includes('settle'));assert.equal(c.shelfAnimGen,1);assert(!c.reviewNext.hidden);
}
{
  const {ctx:c}=setup();c.plannedChoices=null;c.finishPresentation('win','presented');assert(c.reviewNext.hidden);assert(!c.reviewPending());
}
console.log('PASS: review boundary, stale/duplicate receipt, blocked/duplicate tap, exact choice preservation, focus, fallback and no-choice path.');
