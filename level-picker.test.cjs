/* Level picker — quest boot resolution (DOM integration tests).
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node level-picker.test.cjs
 * Covers, in both quests: the level a visit plays at follows the
 * settled precedence — the profile's hardcoded level (ayan Medium,
 * aliya Easy) > the stored parent choice (namespaced per environment)
 * > the ?level= URL param > Medium — so a ?level= link can never
 * override a kid's level, and a stored choice beats the URL. The
 * resolved level is exposed as window.__questLevel (mirroring
 * window.__questProfile) and reaches problem generation: a random
 * problem drawn at the resolved level stays inside that level's band.
 * The boot sets window.__questProfile before the quest script runs,
 * exactly as the first-paint inline script does; the path -> name
 * resolution itself is covered by profiles.test.cjs, and the gate that
 * writes the stored choice (level tap stores + moves forward to
 * games.html at once; a kid-profile tap on /test/ does the same) is
 * covered by environment.test.cjs and by the gate-forwarding section
 * below.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const tick = () => new Promise(setImmediate);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(game, opts) {
  const { profile, storedLevel, urlLevel, envPath = '', a, b } = opts || {};
  const query = (a !== undefined ? `a=${a}&b=${b}` : '') + (urlLevel ? `${a !== undefined ? '&' : ''}level=${urlLevel}` : '');
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test${envPath}/${game}-quest.html${query ? '?' + query : ''}`,
    runScripts: 'outside-only'
  });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion in tests
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read(game + '-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    getVoices: () => [], cancel() { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); }
  };
  // First paint resolved the profile before any game script ran.
  if (profile) w.__questProfile = profile;
  if (storedLevel !== undefined) {
    const key = envPath === '/test' ? 'quest-level:/test/'
      : envPath === '/ayan' ? 'quest-level:/ayan/'
      : envPath === '/aliya' ? 'quest-level:/aliya/' : 'quest-level:/';
    w.localStorage.setItem(key, storedLevel);
  }
  const moves = game === 'addition' ? 'addition-moves.js' : 'strategic-moves.js';
  for (const f of [game + '-engine.js', game + '-layout.js', ...(game === 'cancellation' ? ['cancellation-board.js'] : []), 'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js', 'profiles.js', moves, game + '-quest.js']) w.eval(read(f));
  return { w, d, pending, close: () => w.close() };
}

async function drive(t, maxMs) {
  const start = Date.now(), limit = maxMs || 30000;
  while (Date.now() - start < limit) {
    await sleep(30);
    const u = t.pending.shift();
    if (u) u.onend();
    await tick();
    const phase = t.d.body.dataset.phase;
    if ((phase === 'ready' || phase === 'complete') && !t.pending.length) return phase;
  }
  throw Error('Quest failed to settle: ' + t.d.body.dataset.phase);
}

function operands(t) {
  return {
    a: Number(t.d.querySelector('#eq-a').textContent),
    b: Number(t.d.querySelector('#eq-b').textContent),
  };
}

(async () => {
  let checks = 0;
  for (const game of ['addition', 'cancellation']) {
    const level = (opts) => {
      const t = boot(game, { a: 47, b: 26, ...opts });
      const got = t.w.__questLevel;
      t.close();
      return got;
    };
    // Hardcoded kid levels win over a stored choice and over ?level=.
    assert.equal(level({ profile: 'ayan', storedLevel: 'big', urlLevel: 'easy' }), 'medium',
      `${game}: ayan ignores a stored Big and ?level=easy`);
    assert.equal(level({ profile: 'aliya', storedLevel: 'medium', urlLevel: 'big' }), 'easy',
      `${game}: aliya ignores a stored Medium and ?level=big`);
    assert.equal(level({ profile: 'ayan', urlLevel: 'big' }), 'medium',
      `${game}: ayan ignores ?level=big with no stored choice`);
    // Stored parent choice beats the URL param; the URL beats nothing set.
    assert.equal(level({ profile: 'default', storedLevel: 'big', urlLevel: 'easy' }), 'big',
      `${game}: stored Big beats ?level=easy`);
    assert.equal(level({ profile: 'default', storedLevel: 'easy', urlLevel: 'big' }), 'easy',
      `${game}: stored Easy beats ?level=big`);
    assert.equal(level({ profile: 'default', urlLevel: 'easy' }), 'easy',
      `${game}: ?level=easy wins with no stored choice`);
    assert.equal(level({ profile: 'default' }), 'medium',
      `${game}: nothing set is Medium`);
    assert.equal(level({ profile: 'default', storedLevel: 'hard', urlLevel: 'hard' }), 'medium',
      `${game}: invalid stored and URL levels fall back to Medium`);
    // The namespaced stored key is read under /test/, and the kid
    // routes ignore a stored choice under their own key too.
    assert.equal(level({ profile: 'default', storedLevel: 'easy', envPath: '/test' }), 'easy',
      `${game}: /test/ reads the stored Easy under its own key`);
    assert.equal(level({ profile: 'ayan', storedLevel: 'easy', urlLevel: 'big', envPath: '/ayan' }), 'medium',
      `${game}: /ayan/ ignores a stored Easy and ?level=big`);
    checks++;

    // The resolved level reaches problem generation: a random problem
    // stays inside its band.
    const band = async (opts, min, max, label) => {
      const t = boot(game, opts);
      await drive(t);
      const { a, b } = operands(t);
      assert(a >= min && a <= max, `${game}: ${label} first operand ${a} is inside ${min}–${max}`);
      if (game === 'addition') {
        assert(b >= min && b <= max, `${game}: ${label} second operand ${b} is inside ${min}–${max}`);
      } else {
        assert(b >= 1 && b <= a, `${game}: ${label} subtrahend ${b} is within 1..${a}`);
      }
      t.close();
    };
    await band({ profile: 'default', storedLevel: 'easy' }, 2, 20, 'stored Easy');
    await band({ profile: 'default', storedLevel: 'big' }, 20, 100, 'stored Big');
    await band({ profile: 'aliya' }, 2, 20, 'aliya hardcoded Easy');
    await band({ profile: 'ayan' }, 10, 50, 'ayan hardcoded Medium');
    checks++;
  }

  // The gate forwards: a level tap stores the level and moves on to
  // games.html at once (recorded as window.__gateForward — jsdom
  // cannot perform the location.replace itself). There is no profile
  // picker on the gate: a stale stored kid profile on /test/ is
  // cleared and the level cards still show.
  // ?level= still never overrides a kid level (covered above).
  {
    const vc = new VirtualConsole();
    vc.on('jsdomError', () => {});
    const gate = (envPath, storedProfile) => new JSDOM(read('index.html'), {
      url: `https://example.test${envPath}/index.html`,
      runScripts: 'dangerously',
      virtualConsole: vc,
      beforeParse(window) {
        if (storedProfile !== undefined) window.localStorage.setItem('quest-profile:/test/', storedProfile);
      },
    });
    const dom = gate('');
    const d = dom.window.document;
    d.querySelector('#level-picker button[data-level="easy"]').click();
    assert.equal(dom.window.localStorage.getItem('quest-level:/'), 'easy',
      'gate: tapping Easy stores the level under the production key');
    assert.equal(dom.window.__gateForward, 'games.html', 'gate: tapping Easy moves forward to games.html');
    dom.window.close();
    const testDom = gate('/test', 'aliya');
    assert.equal(testDom.window.document.querySelector('#level-picker').hidden, false,
      'gate: a stale stored kid profile on /test/ still shows the level cards');
    assert.equal(testDom.window.localStorage.getItem('quest-profile:/test/'), null,
      'gate: a stale stored kid profile on /test/ is cleared');
    testDom.window.document.querySelector('#level-picker button[data-level="easy"]').click();
    assert.equal(testDom.window.localStorage.getItem('quest-level:/test/'), 'easy',
      'gate: tapping Easy on /test/ stores the level under the test key');
    assert.equal(testDom.window.__gateForward, 'games.html', 'gate: tapping Easy on /test/ moves forward to games.html');
    testDom.window.close();
    checks++;
  }

  console.log(`Level picker: ${checks} checks passed — quest boot follows profile > stored > ?level= > Medium, the resolved level reaches problem generation, and the gate stores + forwards on a tap.`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
