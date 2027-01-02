'use strict';
/* Gate clear: arriving at the landing gate is a new human session.
 *
 * Matt's rule (2026-12-24): two kids share play, and each one must
 * start at zero — wins, stamp collection, the exercise in progress.
 * The durable mirrors (PR #68) made an unfinished exercise survive
 * a deliberate close/reopen, which also resurrected the whole
 * session snapshot it rode in on, and Explore's mirror restored
 * unconditionally; in practice a relaunched app kept accumulating
 * forever. The gate is the one hard session boundary: it is the
 * only screen a reopened app can land on (the installed app's
 * start URL is the gate, and Play is the only way past it), and
 * Parental settings live only there. So loading the gate clears
 * ALL gameplay state for this environment — the tab session
 * wholesale (journey, board/attempt records, Explore state, song
 * claims, the entered marker Play re-sets on the way out) and the
 * environment's durable localStorage mirrors plus the Power
 * observation history — while settings (parent config, theme,
 * sound, telemetry consent, test tooling) survive byte-for-byte,
 * and the OTHER environment's records are untouched.
 *
 * In-session resilience is deliberately not touched: reloads,
 * background-discard restores and idle returns happen on gameplay
 * pages, which never load this page (PRs #59/#62/#68 paths are
 * covered by their own suites).
 *
 * On the unfixed gate every gameplay assertion below fails: the
 * seeded journey, mirrors and observations are all still there
 * after the page loads. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const ENVS = ['/', '/test/'];
const journey = JSON.stringify({
  wins: 7, collection: ['shell', 'star'],
  journey: { active: { a: 8, b: 5 }, presentation: null },
  lastCompleted: { a: 3, b: 4 },
});

/* Every gameplay key one environment can hold, session side. */
function sessionGameplay(env) {
  const scope = 'quest-profile:' + env + ':default';
  return {
    ['mathachoo:entered:' + env]: '1',
    ['counting-worlds:' + scope]: journey,
    ['counting-worlds:' + scope + ':inverse']: journey,
    ['mathachoo:board:' + scope + ':ex-1']: '{"moves":[3,2]}',
    ['mathachoo:attempts:' + scope + ':ex-1']: '{"tries":2}',
    ['mathachoo:explore:' + scope]: '{"left":4,"right":2,"operation":"addition"}',
    ['mathachoo:look-again-played:' + env + '#ex-1']: '1',
    ['cq-release-sha:' + env]: 'deadbeef',
    ['cq-reloaded-for-sha:' + env]: 'deadbeef',
  };
}
/* Every gameplay key one environment can hold, local side: the
 * durable mirrors and the Power observation history. */
function localGameplay(env) {
  const scope = 'quest-profile:' + env + ':default';
  return {
    ['mathachoo:durable:counting-worlds:' + scope]: journey,
    ['mathachoo:durable:counting-worlds:' + scope + ':inverse']: journey,
    ['mathachoo:durable:mathachoo:board:' + scope + ':ex-1']: '{"moves":[3,2]}',
    ['mathachoo:durable:mathachoo:attempts:' + scope + ':ex-1']: '{"tries":2}',
    ['mathachoo:durable:mathachoo:explore:' + scope]:
      '{"left":4,"right":2,"operation":"addition"}',
    ['power-ten:addition:' + scope + ':regrouping']: '[true,false,true]',
    ['power-ten:cancellation:' + scope + ':other']: '[false]',
  };
}
/* Settings and other non-gameplay keys: never cleared, either
 * environment, byte-for-byte. */
const SETTINGS = {
  'quest-config:/:default': JSON.stringify({ version: 2, theme: 'mermaids' }),
  'quest-config:/test/:default': JSON.stringify({ version: 2, theme: 'cars' }),
  'aq-theme': 'mermaids',
  'cq-theme': 'cars',
  'aq-sound': 'off',
  'cq-sound': 'on',
  'cp-sound': 'off',
  'mathachoo:analytics-opt-out': '1',
  'mathachoo:analytics-probe': '1',
  'mathachoo:gpc-notice-ack': '1',
  'mathachoo:/test/:seasonalOffsetMs': '3600000',
  'aq-victory-voice-flip:default': '1',
  'cq-victory-voice-flip:default': '0',
  'mathachoo:attempt-voice-flip:quest-profile:/:default': '1',
  'mathachoo:attempt-voice-flip:quest-profile:/test/:default': '0',
};

function seedAll(window) {
  for (const env of ENVS) {
    for (const [k, v] of Object.entries(sessionGameplay(env)))
      window.sessionStorage.setItem(k, v);
    for (const [k, v] of Object.entries(localGameplay(env)))
      window.localStorage.setItem(k, v);
  }
  for (const [k, v] of Object.entries(SETTINGS))
    window.localStorage.setItem(k, v);
}

function boot(urlPath, seed) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  return new JSDOM(
    require('./scripts/assemble-pages.cjs').themeResolverInline(
      read('index.html'), __dirname), {
    url: 'https://example.test' + urlPath,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(window) { if (seed) seed(window); },
  });
}

function assertSettingsIntact(window, label) {
  for (const [k, v] of Object.entries(SETTINGS))
    eq(window.localStorage.getItem(k), v,
       label + ': settings key intact byte-for-byte: ' + k);
}

/* Production gate: this environment's gameplay is gone from both
 * stores, the test environment's durable records survive, settings
 * survive, and Play still forwards with a fresh entered marker. */
{
  const dom = boot('/index.html', seedAll);
  const { window } = dom;
  const w = window;
  for (const env of ENVS)
    for (const k of Object.keys(sessionGameplay(env)))
      eq(w.sessionStorage.getItem(k), null,
         'prod gate: session gameplay cleared: ' + k);
  for (const k of Object.keys(localGameplay('/')))
    eq(w.localStorage.getItem(k), null,
       'prod gate: local gameplay cleared: ' + k);
  for (const [k, v] of Object.entries(localGameplay('/test/')))
    eq(w.localStorage.getItem(k), v,
       'prod gate: other environment durable record intact: ' + k);
  assertSettingsIntact(w, 'prod gate');
  eq(w.document.body.dataset.theme, 'mermaids',
     'prod gate: saved config still read after the clear (theme)');
  w.document.querySelector('#gate-start').click();
  eq(w.__gateForward, 'games.html', 'prod gate: Play forwards to games.html');
  eq(w.sessionStorage.getItem('mathachoo:entered:/'), '1',
     'prod gate: Play sets the entered marker after the clear');
  eq(w.sessionStorage.getItem('mathachoo:entered:/test/'), null,
     'prod gate: Play marks only its own environment');
  dom.window.close();
}

/* Test gate: the mirror image — its own records clear, the
 * production records survive. */
{
  const dom = boot('/test/index.html', seedAll);
  const { window } = dom;
  const w = window;
  for (const env of ENVS)
    for (const k of Object.keys(sessionGameplay(env)))
      eq(w.sessionStorage.getItem(k), null,
         'test gate: session gameplay cleared: ' + k);
  for (const k of Object.keys(localGameplay('/test/')))
    eq(w.localStorage.getItem(k), null,
       'test gate: local gameplay cleared: ' + k);
  for (const [k, v] of Object.entries(localGameplay('/')))
    eq(w.localStorage.getItem(k), v,
       'test gate: other environment durable record intact: ' + k);
  assertSettingsIntact(w, 'test gate');
  w.document.querySelector('#gate-start').click();
  eq(w.__gateForward, 'games.html', 'test gate: Play forwards to games.html');
  eq(w.sessionStorage.getItem('mathachoo:entered:/test/'), '1',
     'test gate: Play sets the entered marker after the clear');
  eq(w.sessionStorage.getItem('mathachoo:entered:/'), null,
     'test gate: Play marks only its own environment');
  dom.window.close();
}

/* A genuinely fresh arrival (nothing stored): the gate paints
 * and Play shows, but Play does not forward — no world has been
 * chosen yet, and "no answer" never means cars (theme-consistency
 * redesign): the adult chooses a world in Parental Settings
 * first. */
{
  const dom = boot('/index.html');
  const { window } = dom;
  eq(window.document.querySelector('#gate-start-wrap').hidden, false,
     'fresh gate: Play shows with empty storage');
  eq(window.document.querySelector('#gate-start').disabled, true,
     'fresh gate: Play is disabled until a world is chosen');
  window.document.querySelector('#gate-start').click();
  eq(window.__gateForward, undefined, 'fresh gate: Play does not forward unconfigured');
  eq(window.sessionStorage.getItem('mathachoo:entered:/'), null,
     'fresh gate: no entered marker before a world is chosen');
  dom.window.close();
}

/* A legacy config that needs parent resolution survives the clear
 * (it is a setting) and still blocks Play — and the clear runs
 * anyway: the session boundary does not depend on Play being
 * pressable. */
{
  const legacy = JSON.stringify({ needsResolution: true });
  const dom = boot('/index.html', (window) => {
    window.localStorage.setItem('quest-config:/:default', legacy);
    for (const [k, v] of Object.entries(localGameplay('/')))
      window.localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(sessionGameplay('/')))
      window.sessionStorage.setItem(k, v);
  });
  const { window } = dom;
  eq(window.localStorage.getItem('quest-config:/:default'), legacy,
     'resolution gate: legacy config intact byte-for-byte');
  eq(window.document.querySelector('.parent-settings')
       .dataset.resolutionPending, 'true',
     'resolution gate: resolution still detected after the clear');
  eq(window.document.querySelector('#gate-start').disabled, true,
     'resolution gate: Play still blocked');
  for (const k of Object.keys(localGameplay('/')))
    eq(window.localStorage.getItem(k), null,
       'resolution gate: gameplay still cleared: ' + k);
  window.document.querySelector('#gate-start').click();
  eq(window.__gateForward, undefined,
     'resolution gate: blocked Play does not forward');
  dom.window.close();
}

console.log('gate-clear.test.cjs: ' + checks + ' checks passed');
