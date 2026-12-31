/* Solve sound judge — the ONE per-exercise sound
 * detector for the Solve subject pages (Matt, 2026-12-30,
 * the truthful-sound build). It owns WHEN and HOW an
 * exercise's sound is judged; the subject declares only
 * WHAT is essential (solve-sound.js holds the state the
 * verdict lands in; every consumer reads that one state —
 * no page grows a second detector, and the twin quests'
 * paintSoundButton keeps its own honest state in
 * quest-audio.js, fed by this same transport layer).
 *
 * THE ESSENTIAL SET, declared by the subject for the
 * exercise it just dealt: the opening-song key (the
 * quest-songs.js table, through the transport's load and
 * attempt surfaces), the exercise's chant/question voice
 * clips, and its feedback clips — each declared as a
 * named probe, { name, load } with load() returning a
 * promise of boolean (true = the sound is in hand). A
 * probe that resolves false, rejects, or has not settled
 * within JUDGE_BOUND_MS fails the exercise: partial
 * failure is failure of the whole exercise, one mode per
 * exercise, no Start for a song that isn't there.
 *
 * WHEN: at EVERY exercise transition/deal, never
 * latched — judge() is called by the dealing code with
 * the dealt exercise's OWN identity (a key the caller
 * builds from its encounter state, e.g. 'cq-3-7'), and
 * the verdict is keyed to that identity alone. The
 * judge NEVER reads the transport's jingle scope: when
 * this detector was designed, the session's forced first
 * deal (the specimen) claimed that scope at every page
 * entry, page-global and last-writer-wins, so a
 * scope-keyed judgement during the arrival window would
 * have judged the specimen, not the exercise being
 * played. The Solve Stage build (#342) has since deleted
 * the specimen channel and scopes claims to the dealt
 * exercise — the judge's keying is unchanged either way:
 * it trusts only the identity its caller dealt. Probes
 * for the same key may be
 * declared in more than one call (Word's arrival
 * declares the song; its encounter opening declares the
 * voices): results accumulate BY NAME under the key, a
 * failure by any name fails the key, and only a new key
 * (a new deal) or an explicit retry resets the set. A
 * verdict from a superseded key never lands — the key
 * guard in runProbe discards it — so a transiently
 * flashed exercise (the transition flash) can fill
 * caches through its probes' loads but can never land a
 * state: judgement results belong to the dealt exercise
 * only, and this module is invoked from deal paths
 * alone, never from a render or paint path.
 *
 * THE SONG PROBE (watchSong): "started loading" is not
 * "playing". The probe watches the attempt handle the
 * DEALING call itself returned (never a scope lookup):
 * the attempt's promise resolving false fails it; an
 * attempt that has not started by the bound fails it; a
 * started attempt passes only when playback is actually
 * advancing — the transport clock (quest-audio.js's
 * audioClock: context state + currentTime) running and
 * moving between two samples a poll apart. A start that
 * suspends indefinitely — context frozen, clock still —
 * therefore fails on the bound even though nothing ever
 * errors, and the arrival takes its failed exit instead
 * of standing behind a silent song.
 *
 * RETRY: retry() re-runs every probe declared for the
 * current key (the sound toggle's failed-state tap calls
 * it through the controller). It touches loads only —
 * never the user's mute: a muted exercise stays muted
 * whatever the verdict, because solve-sound.js derives
 * the rendering from both inputs separately. */
(function (root) {
  'use strict';

  /* The judgement deadline: inside the loaders' own
   * settle bounds (the counting loader's 3000 ms race,
   * the word channel's 4000 ms clip race, the song
   * loader's 10000 ms race capped by its defer window),
   * and inside the arrival gate's 6000 ms bound, so a
   * failed verdict lands while the arrival can still
   * take its failed exit — and a healthy set, warmed at
   * boot, judges in well under it. */
  var JUDGE_BOUND_MS = 4500;
  var POLL_MS = 100;

  function create(deps) {
    var toggle = deps.toggle;
    var boundMs = deps.boundMs || JUDGE_BOUND_MS;
    var currentKey = null;
    var declared = {};   // probe name -> load fn, for currentKey
    var results = {};    // probe name -> true | false
    var inFlight = {};   // probe name -> a run is in flight
    var runs = {};       // probe name -> latest run id
    var runSeq = 0;
    var settledCount = 0;

    function publish() {
      if (!currentKey) return;
      var names = Object.keys(declared);
      var failed = names.some(function (n) { return results[n] === false; });
      if (failed) { toggle.setJudged('failed'); return; }
      if (settledCount >= names.length && names.length) {
        toggle.setJudged('ready');
      } else toggle.setJudged('pending');
    }

    /* Run one named probe under the bound; land its
     * result only while its key stands and it is still
     * the latest run of its name (a retry supersedes an
     * in-flight run; a new key supersedes everything). */
    function runProbe(name, key) {
      var load = declared[name];
      /* A re-run of a name that already ran once is a
       * RETRY of its load: the probe hears so (its load
       * receives true), because what a retry can prove is
       * that the sound now LOADS — a song attempt handle
       * from the failed deal is dead and can never be
       * re-watched into playing. */
      var isRetry = runs[name] !== undefined;
      var runId = ++runSeq;
      runs[name] = runId;
      inFlight[name] = true;
      var done = false;
      var timer = setTimeout(function () { land(false); }, boundMs);
      function land(ok) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (key !== currentKey || runs[name] !== runId) return;
        delete inFlight[name];
        if (results[name] === undefined) settledCount++;
        results[name] = !!ok;
        publish();
      }
      var p;
      try { p = load(isRetry); } catch (e) { land(false); return; }
      if (p && typeof p.then === 'function') {
        p.then(function (ok) { land(ok); },
          function () { land(false); });
      } else land(!!p);
    }

    /* Declare (or re-declare) probes for an exercise.
     * A new key resets the set; the same key accumulates
     * by name. A name's landed verdict is final for the
     * key — a later declaration of the same name (Word's
     * encounter opening re-declaring the song its arrival
     * already watched) updates the load fn a retry would
     * use but never re-runs or overwrites the verdict:
     * a failure stays failed, a pass stays passed, until
     * retry() or a new key. */
    function judge(key, probes) {
      if (key !== currentKey) {
        currentKey = key;
        declared = {};
        results = {};
        inFlight = {};
        runs = {};
        settledCount = 0;
      }
      (probes || []).forEach(function (probe) {
        if (!probe || !probe.name) return;
        declared[probe.name] = probe.load;
      });
      publish();
      Object.keys(declared).forEach(function (name) {
        if (results[name] === undefined && !inFlight[name]) {
          runProbe(name, key);
        }
      });
    }

    /* Re-judge the current exercise from scratch: every
     * declared probe re-runs (the failed tap's retry, and
     * the recovery path when a late load lands). */
    function retry() {
      if (!currentKey) return;
      results = {};
      settledCount = 0;
      publish();
      Object.keys(declared).forEach(function (name) {
        runProbe(name, currentKey);
      });
    }

    /* The song probe's load: watch THIS deal's attempt
     * handle until it is actually playing (see the
     * header). clock() returns the transport clock
     * { state, currentTime, sounding } sampled live. The
     * per-poll decision lives in pollVerdict below, so
     * this watcher stays a plain promise + interval. */
    function watchSong(handle, clock) {
      return new Promise(function (resolve) {
        if (!handle || !handle.promise) { resolve(false); return; }
        var state = { beganAt: Date.now(), sample: null, started: false, promiseOk: false };
        var done = false;
        var poll = setInterval(function () {
          var c = null;
          try { c = clock ? clock() : null; } catch (e) { c = null; }
          var v = pollVerdict(handle, c, state, boundMs);
          if (v !== null) finish(v);
        }, POLL_MS);
        function finish(ok) {
          if (done) return;
          done = true;
          clearInterval(poll);
          resolve(!!ok);
        }
        handle.promise.then(function (ok) {
          state.promiseOk = !!ok;
          if (!ok) finish(false);
        }, function () { finish(false); });
      });
    }

    /* One poll of the song watch: true = playing (or
     * played out), false = failed, null = keep watching.
     * A started attempt passes only when playback is
     * actually advancing — the clock running and moving
     * between two samples a poll apart. A start that
     * suspends — context frozen, clock still — fails on
     * the bound though nothing ever errors. */
    function pollVerdict(handle, c, state, boundMs) {
      if (handle.started) state.started = true;
      var now = Date.now();
      if (now - state.beganAt > boundMs) return false;
      if (!state.started) return null;
      if (!c) return false;
      /* The song already ended on its own (a short song,
       * or the poll's first look after its natural end):
       * it played — that is a pass. The transport's
       * handles always carry startedAt and durationMs. */
      if (state.promiseOk && !c.sounding &&
          now > handle.startedAt + handle.durationMs) return true;
      if (!state.sample) {
        state.sample = { at: now, t: c.currentTime, state: c.state };
        return null;
      }
      if (now - state.sample.at < 350) return null;
      var advanced = c.currentTime > state.sample.t + 0.03;
      if (c.state === 'running' && advanced) return true;
      /* Frozen: the start suspended and the clock is not
       * moving — failed-to-load, on the bound. */
      return false;
    }

    /* exerciseProbes: THE essential-set declaration's
     * shared shape — the song probe (the arrival's attempt
     * watched until it is actually playing; a retry, and
     * every later exercise, judged on the load of the song
     * that exercise will play — the opening song at the
     * arrival, the celebration song after) and the voices
     * probe (the subject's own loadVoices: its chant/
     * question clips and its feedback clips). One shape for
     * every subject, so the declaration cannot drift per
     * page. */
    function exerciseProbes(deps) {
      var probes = [];
      if (deps.opening) {
        probes.push({ name: 'song', load: function (isRetry) {
          if (isRetry) {
            return deps.party.songLoaded ? deps.party.songLoaded()
              : Promise.resolve(false);
          }
          return watchSong(deps.opening, function () {
            return deps.party.openingClock();
          });
        } });
      } else {
        probes.push({ name: 'song', load: function () {
          return deps.party.celebrationSongLoaded
            ? deps.party.celebrationSongLoaded()
            : Promise.resolve(false);
        } });
      }
      probes.push({ name: 'voices', load: function () {
        return deps.loadVoices();
      } });
      return probes;
    }

    return { judge: judge, retry: retry, watchSong: watchSong, exerciseProbes: exerciseProbes,
      current: function () { return { key: currentKey, results: results }; } };
  }

  root.SolveSoundJudge = { create: create,
    JUDGE_BOUND_MS: JUDGE_BOUND_MS };
})(typeof window === 'undefined' ? globalThis : window);
