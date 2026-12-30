/* Shapes — the chant's voices: canonical-or-silent, the
 * Solve subjects' one speech policy, through this subject's
 * one door.
 *
 * What this subject speaks, and where each part comes from:
 *   - Shape NAMES are whole words, fed to the synthesizer as
 *     whole names only (the Word Solve rule): the one new
 *     audio inventory this subject needs is the canonical
 *     whole-name clips, audio/{boy,girl}/shape-<name>.mp3,
 *     Whisper-verified through the standard generator gate.
 *     Until those clips exist, a name is SILENT — never a
 *     device voice, never a substitute (the clip is loaded
 *     and decoded; a missing or undecodable clip resolves to
 *     silence and the chant still marches, paced, exactly as
 *     Count Solve's chant marches when its sprites are not
 *     in hand).
 *   - The counted middle reuses the canonical counting
 *     recordings: a CountingVoices instance speaks each
 *     counted value (and the zero of the zero shapes) from
 *     the Quests' whole-number sprites. No new number clips.
 *   - The correct response's praise is the shared ladder —
 *     "Good job!" + "You're right." (praise-good /
 *     praise-right, the vouched slices every Solve subject
 *     speaks) — then the shape's own chant. Praise belongs
 *     to the correct answer alone.
 *   - A WRONG pick has no response of its own (the shared
 *     Count rule, post-#294): the picked shape's name speaks
 *     once, unlocked, through speakShapeName — no "Almost!",
 *     no fact, no chant, no lock.
 *
 * One utterance at a time: every public entry supersedes
 * whatever is sounding (it stops this door's sources and
 * the number door's), so no two sounds ever overlap; the
 * controller's token discipline rides on top, as on every
 * Solve page.
 */
(function (root) {
  'use strict';
  var Bank = root.ShapesBank;

  function create(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var report = deps.report || function () {};

    var numbers = root.CountingVoices ? root.CountingVoices.create({
      soundOn: soundOn,
      chantToken: getToken,
      report: function () {}
    }) : null;

    /* ----- own transport: name + praise phrase clips ----- */
    var ctx = null;
    var clips = {};      // voice:kind -> AudioBuffer | null
    var clipLoads = {};
    var sources = [];
    var timers = [];
    var session = 0;
    var info = { names: 'idle' };
    function note() { report({ names: info.names }); }

    function capable() {
      return !!(root.AudioContext || root.webkitAudioContext);
    }
    function ensureCtx() {
      if (!capable()) return null;
      if (!ctx) {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        try { ctx = new Ctor(); } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state !== 'running') {
        try { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
        catch (e) {}
      }
      return ctx;
    }
    function loadClip(voice, kind) {
      var key = voice + ':' + kind;
      if (clips[key] !== undefined) return Promise.resolve(clips[key]);
      if (clipLoads[key]) return clipLoads[key];
      var c = ensureCtx();
      if (!c || typeof root.fetch !== 'function') return Promise.resolve(null);
      info.names = 'loading'; note();
      clipLoads[key] = root.fetch('audio/' + voice + '/' + kind + '.mp3')
        .then(function (r) {
          if (!r.ok) throw new Error('clip missing');
          return r.arrayBuffer();
        })
        .then(function (buf) { return c.decodeAudioData(buf); })
        .then(function (decoded) {
          clips[key] = decoded; delete clipLoads[key];
          info.names = 'ready'; note();
          return decoded;
        })
        .catch(function () {
          clips[key] = null; delete clipLoads[key];
          if (info.names === 'loading') { info.names = 'missing'; note(); }
          return null;
        });
      return clipLoads[key];
    }
    function playBuffer(token, buffer) {
      return new Promise(function (resolve) {
        if (token !== getToken() || !soundOn() || !ctx ||
            ctx.state !== 'running' || !buffer) { resolve(); return; }
        var src = null, done = false;
        function finish() {
          if (done) return;
          done = true;
          if (src) {
            try { src.disconnect(); } catch (e) {}
            sources = sources.filter(function (s) { return s !== src; });
          }
          resolve();
        }
        try {
          src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(ctx.destination);
          sources.push(src);
          src.onended = finish;
          src.start();
        } catch (e) { finish(); }
      });
    }
    function later(fn, ms) {
      var entry = { id: null, fn: fn };
      entry.id = setTimeout(function () {
        timers = timers.filter(function (t) { return t !== entry; });
        fn();
      }, ms);
      timers.push(entry);
      return entry.id;
    }
    /* Stop everything sounding — and SETTLE everything paced,
     * the counting transport's rule: a silent chain's pending
     * steps run now, at the stop, so a done a lock waits on
     * still fires. */
    function stop() {
      session++;
      sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
      sources = [];
      var pending = timers;
      timers = [];
      pending.forEach(function (t) { clearTimeout(t.id); });
      pending.forEach(function (t) { t.fn(); });
      if (numbers && numbers.stop) numbers.stop();
    }
    function beginUtterance() {
      var s = ++session;
      sources.forEach(function (x) { try { x.stop(); } catch (e) {} });
      sources = [];
      var pending = timers;
      timers = [];
      pending.forEach(function (t) { clearTimeout(t.id); });
      pending.forEach(function (t) { t.fn(); });
      if (numbers && numbers.stop) numbers.stop();
      return s;
    }
    function alive(s, token) { return s === session && token === getToken(); }

    function warm() {
      if (numbers && numbers.warm) numbers.warm();
      if (!Bank) return;
      Bank.SHAPES.forEach(function (s) {
        loadClip('boy', 'shape-' + s.id);
        loadClip('girl', 'shape-' + s.id);
      });
    }

    /* One whole shape name, in one voice. Silent when the
     * canonical clip is not in hand — a name is feedback,
     * never a wait. Unlocked: the next tap cuts it at this
     * door. */
    function speakShapeName(token, shapeId, voice, done) {
      var finish = done || function () {};
      var s = beginUtterance();
      if (!capable()) { finish(); return; }
      ensureCtx();
      loadClip(voice, 'shape-' + shapeId).then(function (buffer) {
        if (!alive(s, token)) { finish(); return; }
        if (!buffer) { finish(); return; }
        playBuffer(token, buffer).then(finish);
      });
    }

    /* The chant: whole -> counted -> whole, over the bank's
     * plan. Name parts ride this door's clips (or their
     * silent pacing); counted steps ride the canonical
     * number sprites through the CountingVoices door, one at
     * a time, each firing onStep with its plan item so the
     * outline trace lights in step with the count. */
    function runChant(s, token, shape, voiceA, voiceB, cbs) {
      cbs = cbs || {};
      var plan = Bank.chantPlan(shape);
      var began = false;
      function begin() {
        if (!began) { began = true; if (cbs.begin) cbs.begin(); }
      }
      var i = 0;
      function next() {
        if (!alive(s, token)) { if (cbs.done) cbs.done(); return; }
        if (i >= plan.length) { if (cbs.done) cbs.done(); return; }
        var item = plan[i++];
        if (item.part === 'step') {
          if (cbs.onStep) cbs.onStep(item);
          begin();
          if (numbers && numbers.speakName) {
            numbers.speakName(token, item.value, voiceB, function () {
              if (alive(s, token)) next();
              else if (cbs.done) cbs.done();
            });
          } else later(next, soundOn() ? 450 : 60);
          return;
        }
        /* a whole-name part */
        begin();
        if (!capable()) { later(next, soundOn() ? 450 : 60); return; }
        ensureCtx();
        loadClip(voiceA, 'shape-' + shape.id).then(function (buffer) {
          if (!alive(s, token)) { if (cbs.done) cbs.done(); return; }
          if (!buffer) { later(next, soundOn() ? 450 : 60); return; }
          playBuffer(token, buffer).then(function () {
            if (alive(s, token)) next();
            else if (cbs.done) cbs.done();
          });
        });
      }
      next();
    }

    function speakChant(token, shape, voiceA, voiceB, cbs) {
      var s = beginUtterance();
      if (!Bank || !shape) { if (cbs && cbs.done) cbs.done(); return; }
      ensureCtx();
      runChant(s, token, shape, voiceA, voiceB, cbs);
    }

    /* The correct answer's response: the shared praise, then
     * the shape's own chant — and only when it ends does the
     * party present (the controller's done). */
    function speakCorrectResponse(token, shape, voiceA, voiceB, cbs) {
      var s = beginUtterance();
      cbs = cbs || {};
      if (cbs.begin) cbs.begin();
      if (!Bank || !shape) { if (cbs.done) cbs.done(); return; }
      ensureCtx();
      function phrase(kind) {
        return loadClip(voiceA, kind).then(function (buffer) {
          if (!alive(s, token) || !buffer) return null;
          return playBuffer(token, buffer);
        });
      }
      phrase('praise-good').then(function () {
        if (!alive(s, token)) { if (cbs.done) cbs.done(); return null; }
        return phrase('praise-right');
      }).then(function () {
        if (!alive(s, token)) { if (cbs.done) cbs.done(); return; }
        runChant(s, token, shape, voiceA, voiceB, cbs);
      });
    }

    return { capable: capable, warm: warm, stop: stop,
      speakShapeName: speakShapeName, speakChant: speakChant,
      speakCorrectResponse: speakCorrectResponse,
      info: function () { return info; } };
  }

  root.ShapesVoices = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
