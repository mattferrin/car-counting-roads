'use strict';
/* Early voice acquisition: eager fetch + decode, force-cache for
 * the content-hashed sprites, muted/no-audio silence, per-page
 * sound preference, and one-shot handoff to the game transport.
 * The songs are acquired the same way, after the sprites
 * (audio-preload.test.cjs pins their adoption by the transport;
 * here the request shape is pinned alongside the sprites'). */
const SONG_URLS = require('./quest-songs').map((s) => s.url);
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const MANIFEST = require('./counting-numbers');
const source = fs.readFileSync(
  path.join(__dirname, 'quest-clip-preload.js'), 'utf8');
const flush = async () => {
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);
};

function boot(page, opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://example.test/test/' + page,
    runScripts: 'outside-only'
  });
  const w = dom.window;
  const requests = [];
  const inits = [];
  const pending = new Map();
  if (opts.audio !== false) {
    w.AudioContext = function () {
      this.state = 'suspended';
      this.decodeAudioData = async (bytes) => ({ decodedFrom: bytes });
    };
  }
  if (opts.soundDisallowed) {
    w.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify({ version: 2, soundAllowed: false }));
  }
  if (opts.soundOff) {
    w.localStorage.setItem(
      page.startsWith('cancellation') ? 'cq-sound'
        : page.startsWith('free-play') ? 'cp-sound' : 'aq-sound', 'off');
  }
  w.fetch = (url, init) => {
    requests.push(url);
    inits.push(init);
    if (opts.fail && url.includes(opts.fail)) {
      return Promise.reject(new Error('offline'));
    }
    if (opts.missing && url.includes(opts.missing)) {
      return Promise.resolve({ ok: false, status: opts.missingStatus || 404 });
    }
    if (opts.hold) {
      return new Promise(resolve => pending.set(url, resolve));
    }
    return Promise.resolve({
      ok: true,
      arrayBuffer: async () => ({ url })
    });
  };
  // The real script is classic at the end of <body>: readyState is
  // still 'loading' and release waits for the quest script/DCL.
  Object.defineProperty(w.document, 'readyState', { value: 'loading' });
  w.eval(fs.readFileSync(path.join(__dirname, 'quest-songs.js'), 'utf8'));
  w.eval(source);
  return { w, requests, inits, pending, close: () => w.close() };
}

(async () => {
  {
    const t = boot('addition-quest.html', { hold: true });
    const preload = t.w.QuestClipPreload;
    assert.equal(preload.started, true);
    assert.deepEqual(Array.from(preload.order), ['boy:' + MANIFEST.files.boy, 'girl:' + MANIFEST.files.girl],
      'one whole-number sprite per voice is queued');
    assert.deepEqual(t.requests,
      ['audio/boy/' + MANIFEST.files.boy + '.mp3',
       'audio/girl/' + MANIFEST.files.girl + '.mp3'].concat(SONG_URLS),
      'both sprites fetch eagerly at page load, then all the songs');
    const first = preload.take('boy', MANIFEST.files.boy);
    assert(first, 'quest can take an in-flight fetch');
    assert.equal(preload.take('boy', MANIFEST.files.boy), null,
      'handoff is one-shot so buffers are not retained twice');
    t.pending.get('audio/boy/' + MANIFEST.files.boy + '.mp3')({
      ok: true, arrayBuffer: async () => ({ clip: 'boy:numbers' })
    });
    assert.equal((await first).decoded.decodedFrom.clip, 'boy:numbers',
      'sprite is decoded early, before the game scripts run');
    assert(t.inits.every((init) => init && init.cache === 'force-cache'),
      'hashed sprites reuse version-matched cached bytes');
    assert(t.w.QuestClipPreload.context(),
      'the decoding context is exposed for the game to adopt');
    t.close();
  }

  {
    const t = boot('cancellation-quest.html', {
      fail: 'girl/numbers', missing: 'boy/numbers'
    });
    const preload = t.w.QuestClipPreload;
    preload.release();
    assert.equal((await preload.take('girl', MANIFEST.files.girl)).error, true,
      'transient failure is reported, not rejected');
    assert.equal((await preload.take('boy', MANIFEST.files.boy)).missing, true,
      'HTTP 404 miss is distinguished from transient failure');
    await flush();
    assert.equal(t.requests.length, 2 + SONG_URLS.length,
      'queue fetches exactly the two sprites and every song in the table');
    t.close();
  }

  {
    const t = boot('addition-quest.html', {
      missing: 'boy/numbers', missingStatus: 503
    });
    const preload = t.w.QuestClipPreload;
    preload.release();
    assert.equal((await preload.take('boy', MANIFEST.files.boy)).error, true,
      'HTTP 503 is transient and retryable, never cached as missing');
    t.close();
  }

  for (const opts of [{ soundOff: true }, { audio: false },
                      { soundDisallowed: true }]) {
    const t = boot('addition-quest.html', opts);
    assert.equal(t.w.QuestClipPreload.started, false);
    assert.equal(t.requests.length, 0,
      'muted, parent-disallowed, or audio-less start fetches nothing');
    t.close();
  }

  for (const page of ['addition-quest.html', 'cancellation-quest.html',
                      'free-play.html', 'games.html']) {
    const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
    assert(html.indexOf('src="release-check.js') <
      html.indexOf('src="quest-clip-preload.js"'),
      page + ': release check still starts first');
    assert(html.indexOf('src="quest-clip-preload.js"') <
      html.indexOf('src="little-treasures-registry.js"'),
      page + ': early acquisition is installed before deferred game scripts');
    assert(!html.includes('src="quest-clip-preload.js" defer'),
      page + ': early fetcher is not deferred');
  }

  {
    // Explore reads its own cp-sound preference.
    const off = boot('free-play.html', { soundOff: true });
    assert.equal(off.w.QuestClipPreload.started, false,
      'Explore muted start fetches nothing');
    assert.equal(off.requests.length, 0);
    off.close();
    const on = boot('free-play.html', {});
    assert.equal(on.w.QuestClipPreload.started, true,
      'Explore acquires both sprites early like Solve');
    assert.deepEqual(on.requests,
      ['audio/boy/' + MANIFEST.files.boy + '.mp3',
       'audio/girl/' + MANIFEST.files.girl + '.mp3'].concat(SONG_URLS));
    on.close();
  }

  {
    // Game list warms the byte cache at low priority, without
    // decoding (that work would be discarded on navigation).
    const t = boot('games.html', {});
    assert.equal(t.w.QuestClipPreload.started, true,
      'game list warms both sprites while the child chooses');
    assert.deepEqual(t.requests,
      ['audio/boy/' + MANIFEST.files.boy + '.mp3',
       'audio/girl/' + MANIFEST.files.girl + '.mp3'].concat(SONG_URLS));
    assert(t.inits.every((init) => init && init.priority === 'low' &&
      init.cache === 'force-cache'), 'warming is low priority, force-cache');
    await flush();
    const taken = t.w.QuestClipPreload.take('boy', MANIFEST.files.boy);
    assert.equal(taken, null, 'warmed bytes are released, cache keeps them');
    t.close();
  }

  console.log('quest clip preload: eager fetch+decode, force-cache, ' +
    'failure shapes, muted silence and page wiring passed');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
