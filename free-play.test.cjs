'use strict';
/* Explore against the real production CountingPlan/CountingPresentation:
 * every legal move's beats land exactly, identities stay unique, and the
 * unified page wires six actions, six independent wheels and existing assets. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=__dirname;
const M=require(path.join(root,'free-play-state.js')),P=require(path.join(root,'counting-plan.js')),V=require(path.join(root,'counting-presentation.js'));
assert.equal(typeof P.planMovement,'function');assert.equal(typeof V.runMove,'function');assert.equal(typeof V.paintObject,'function');assert.equal(typeof V.digitSpans,'function');assert.equal(typeof V.paintGarageDecorations,'function');
let moves=0,beats=0;
for(const max of [1,9,20,37,50,100])for(let a=0;a<=max;a+=max>20?5:1)for(let b=0;b<=max;b+=max>20?5:1)for(const op of ['addition','subtraction'])for(const kind of Object.keys(M.vectors))for(const n of [1,3,10,17,35,100]){let s=M.create(a,b,max,op);let p=M.plan(s,kind,n,P);if(!p)continue;moves++;for(const beat of p.beats){s=M.applyBeat(s,beat);beats++;}assert.equal(s.left.length,p.end.left);assert.equal(s.right.length,p.end.right);assert.equal(new Set([...s.left,...s.right]).size,s.left.length+s.right.length);}
let html=fs.readFileSync(path.join(root,'free-play.html'),'utf8');for(const id of ['left-grid','right-grid','left-lane','right-lane','left-num','right-num','corridor-pairs','eq-a','eq-b','eq-q','operation-switch'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);assert.equal((html.match(/data-action=/g)||[]).length,6);assert.equal((html.match(/class="play-wheel"/g)||[]).length,6);assert.equal((html.match(/class="road-control"/g)||[]).length,6);assert.ok(html.includes('src="road-controls.js"'));assert.ok(!html.includes('play-picker'));for(const [,url]of html.matchAll(/(?:src|href)="([^"#]+\.(?:js|css))(?:\?[^"#]*)?"/g))assert.ok(fs.existsSync(path.join(root,url)),`missing asset: ${url}`);
console.log({moves,beats,productionSource:'passed'});
