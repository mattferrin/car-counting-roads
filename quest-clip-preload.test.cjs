'use strict';
/* Early quest voice fetching: priority order, bounded concurrency,
 * muted/no-audio silence, and one-shot handoff to the quest decoder. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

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
  const pending = new Map();
  if (opts.audio !== false) w.AudioContext = function () {};
  if (opts.soundOff) {
    w.localStorage.setItem(
      page.startsWith('cancellation') ? 'cq-sound' : 'aq-sound', 'off');
  }
  w.fetch = url => {
    requests.push(url);
    if (opts.fail && url.includes(opts.fail)) {
      return Promise.reject(new Error('offline'));
    }
    if (opts.missing && url.includes(opts.missing)) {
      return Promise.resolve({ ok: false });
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
  w.eval(source);
  return { w, requests, pending, close: () => w.close() };
}

(async () => {
  {
    const t = boot('addition-quest.html', { hold: true });
    const preload = t.w.QuestClipPreload;
    assert.equal(preload.started, true);
    assert.equal(preload.order.length, 22, 'all 22 counting clips are queued');
    assert.equal(new Set(preload.order).size, 22, 'no clip is queued twice');
    assert.deepEqual(Array.from(preload.order.slice(0, 6)), [
      'boy:count-0', 'girl:count-0', 'boy:count-1',
      'girl:count-1', 'boy:count-2', 'girl:count-2'
    ], 'both voices interleave from the first fragments');
    assert.equal(preload.order[preload.order.length - 1], 'girl:count-10',
      'counting words run zero..ten in both voices');
    assert.equal(t.requests.length, 0,
      'clips do not compete with game scripts before release');
    preload.release();
    assert.equal(t.requests.length, 12,
      'fetch concurrency is bounded after release');
    const first = preload.take('boy', 'count-0');
    assert(first, 'quest can take an in-flight fetch');
    assert.equal(preload.take('boy', 'count-0'), null,
      'handoff is one-shot so buffers are not retained twice');
    t.pending.get('audio/boy/count-0.mp3')({
      ok: true, arrayBuffer: async () => ({ clip: 'boy:count-0' })
    });
    assert.equal((await first).buffer.clip, 'boy:count-0');
    await flush();
    assert.equal(t.requests.length, 13,
      'settling one fetch admits exactly one queued fetch');
    t.close();
  }

  {
    const t = boot('cancellation-quest.html', {
      fail: 'girl/count-3', missing: 'boy/count-4'
    });
    const preload = t.w.QuestClipPreload;
    preload.release();
    assert.equal((await preload.take('girl', 'count-3')).error, true,
      'transient failure is reported, not rejected');
    assert.equal((await preload.take('boy', 'count-4')).missing, true,
      'HTTP miss is distinguished from transient failure');
    await flush();
    assert.equal(t.requests.length, 22,
      'queue eventually fetches the complete clip set');
    t.close();
  }

  for (const opts of [{ soundOff: true }, { audio: false }]) {
    const t = boot('addition-quest.html', opts);
    assert.equal(t.w.QuestClipPreload.started, false);
    assert.equal(t.requests.length, 0,
      'muted or audio-less start fetches nothing');
    t.close();
  }

  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
    assert(html.indexOf('src="release-check.js') <
      html.indexOf('src="quest-clip-preload.js"'),
      page + ': release check still starts first');
    assert(html.indexOf('src="quest-clip-preload.js"') <
      html.indexOf('src="little-treasures-registry.js"'),
      page + ': clip queue is installed before deferred game scripts');
    assert(!html.includes('src="quest-clip-preload.js" defer'),
      page + ': early fetcher is not deferred');
  }

  console.log('quest clip preload: priority, bounded concurrency, ' +
    'failure shapes, muted silence and page wiring passed');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
