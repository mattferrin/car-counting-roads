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
 * the rendering from both inputs separately.
 *
 * RESET RETRY (Repros 12/14/16/17, 2026-12-30): a retry
 * that re-asks the wedged thing is not a retry. retry
 * (true) — every user-gesture door (the failed tap, the
 * un-mute, the first tap on a failed exercise) — first
 * fires deps.onReset SYNCHRONOUSLY (the transport drops
 * its unlock latch, resumes, and replaces a context
 * that will not run; the voice channels drop theirs the
 * same way through the voices probe's reset flag), then
 * re-judges on demonstrated evidence only: the song
 * probe's running-clock rule below, never loads alone.
 *
 * SESSION PROOF + INHERITANCE (Repro 16): demonstrated
 * playback is a SESSION fact, not a per-page one. A
 * landed ready (or a playback heal) writes the proof to
 * sessionStorage; a page that boots with the proof
 * INHERITS it — its cold judgement may not convict the
 * session (a fresh page's song missing its window is a
 * local fact about that song), so a failed cold verdict
 * under a standing proof publishes ready and is demoted
 * only by observation: noteSilent (a real play on this
 * page settling silent) or the next deal's judgement.
 *
 * PLAYBACK HEAL (Repro 13): the verdict is re-derived
 * on evidence, not latched at the deal. notePlayback
 * (key) — a clip on this page measurably started on a
 * running context, fed by the voice channels' start
 * choke points — overturns the current key's failed
 * verdict immediately, mid-exercise, no user action:
 * a failed state coexisting with audible playback is a
 * stale state, full stop.
 *
 * THE VISIT JUDGEMENT (Matt's device report, 2026-12-31
 * 21:42 — open the app, tap Play, tap Solve, the pattern
 * page comes up; the icon sat grey about a second, then
 * turned WORKING over total silence, and the opening
 * song never played): before a page's first deal no
 * exercise key stands, so nothing judged the visit at
 * all and the toggle stood at its standing 'ready' —
 * the WORKING face over a visit whose song had died
 * against a locked context, an icon claiming
 * demonstrated sound the visit never produced.
 * judgeVisit(handle, party) closes that: the visit is
 * judged under a reserved key with the song probe
 * alone (the visit's essential set IS its song — the
 * same watchSong demonstrated-playback standard the
 * deal's arrival judgement applies), fed the handle
 * the visit's own attempt returned (the party's
 * playOpeningFresh reports it; never a scope lookup —
 * the Repro 9 rule), and only while no exercise key
 * stands, so a post-win or return visit leaves the
 * standing exercise verdict untouched. A failed visit
 * verdict does not inherit the session proof (see
 * publish): the failure is this page's own observation,
 * not a cold inference about the session. clearVisit()
 * — called from the visit song's own stop door, the
 * party's fadeOpening — forgets the judgement entirely
 * at the visit's leave, back to the pre-deal standing
 * state, so the arrival that follows reads the truth
 * it always read and judges its exercise itself: a
 * visit verdict never leaks into an exercise's muted
 * rendering or its arrival gate. */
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

  /* A retry's song evidence (Repro 10, 2026-12-30): a
   * load in hand is not playback — on a still-locked
   * context every load passes while nothing can sound,
   * and a load-only retry flipped a false failed to a
   * false ready. A retry (the failed toggle tap, or the
   * first-tap re-judgement solve-sound.js triggers)
   * therefore also requires the transport clock to be
   * RUNNING, polled up to 900 ms after the retry's own
   * unlock kick — the facade's reset + resume, the hurry
   * tap's semantics: the transport latches a refused
   * unlock, so a retry that only OBSERVED the clock
   * would find it suspended forever even though the
   * gesture could have run it. With no gesture behind
   * the kick the resume does not take and the poll says
   * so. A party with no clock surface (suite stubs)
   * keeps the load-only evidence it always had. */
  function loadWithRunningClock(loadFn, party) {
    if (!loadFn) return Promise.resolve(false);
    return loadFn().then(function (ok) {
      if (!ok) return false;
      if (!party || !party.openingClock) return true;
      var kicked = false;
      return new Promise(function (resolve) {
        var began = Date.now();
        (function poll() {
          var c = null;
          try { c = party.openingClock(); } catch (e) { c = null; }
          if (c && c.state === 'running') { resolve(true); return; }
          if (!kicked) {
            kicked = true;
            try {
              if (party.unlockAudio) party.unlockAudio();
            } catch (e) { /* the poll reports the outcome */ }
          }
          if (Date.now() - began > 900) { resolve(false); return; }
          setTimeout(poll, POLL_MS);
        })();
      });
    });
  }

  /* The session proof (Repro 16): one key, written by
   * any Solve page whose sound was DEMONSTRATED, read by
   * every Solve page in the same tab session. Storage
   * may be unavailable (private mode, file protocol) —
   * the proof then simply does not travel, and each page
   * judges cold as before. */
  var PROOF_KEY = 'mathachoo:sound-proven';
  function proofRead() {
    try { return !!root.sessionStorage.getItem(PROOF_KEY); }
    catch (e) { return false; }
  }
  function proofWrite() {
    try { root.sessionStorage.setItem(PROOF_KEY, '1'); }
    catch (e) { /* the proof is a courtesy, not a lock */ }
  }

/* The song probe's load: watch THIS deal's attempt
 * handle until it is actually playing (see the
 * header); the per-poll decision is pollVerdict. */
function watchSong(handle, clock, boundMs) {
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
 * A start that suspends — clock frozen — fails on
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
 * shared shape — the song probe and the voices probe,
 * one shape for every subject.
 *
 * THE NULL-HANDLE RULE (Repro 9, 2026-12-30): a null
 * opening handle at an ARRIVAL (deps.arrival) is a
 * FAILED song, never a substitute load — #346 judged
 * the CELEBRATION song's load in its place, so a
 * refused arrival attempt judged ready on another
 * song's bytes: icon on, silence. A later exercise's
 * null handle keeps the load judgement, and a caller
 * whose key already carries a song probe filters the
 * re-declaration out via hasProbe below. */
function exerciseProbesShared(deps, boundMs) {
  var probes = [];
  if (deps.opening) {
    probes.push({ name: 'song', load: function (isRetry) {
      if (isRetry) {
        return loadWithRunningClock(
          deps.party.songLoaded ? function () {
            return deps.party.songLoaded();
          } : null, deps.party);
      }
      return watchSong(deps.opening, function () {
        return deps.party.openingClock();
      }, boundMs);
    } });
  } else if (deps.arrival) {
    probes.push({ name: 'song', load: function () {
      return Promise.resolve(false);
    } });
  } else {
    probes.push({ name: 'song', load: function (isRetry) {
      var load = deps.party.celebrationSongLoaded
        ? function () { return deps.party.celebrationSongLoaded(); }
        : null;
      return isRetry ? loadWithRunningClock(load, deps.party)
        : load ? load() : Promise.resolve(false);
    } });
  }
  probes.push({ name: 'voices', load: function (isRetry, isReset) {
    return deps.loadVoices(isReset);
  } });
  return probes;
}

/* The clock heal (2026-12-31): a landed failed verdict
 * is also overturned when, after a real gesture on the
 * page, any of the page's audio clocks is observed
 * running AND advancing across a re-sample — whatever
 * channel made the sound. The clip-start heal
 * (notePlayback) only hears sounds that pass the voices
 * transport's choke point; the find-shape pop (an
 * oscillator blip on the shared context) and any future
 * off-transport sound were invisible to it, so on a page
 * whose re-judgement probes kept failing (Silk, the Fire
 * tablet: loads/timing the probes reject while the child
 * hears sound fine) the failed face stood over working
 * sound for the whole session. A frozen or suspended
 * clock heals nothing: the standard is the song probe's
 * own (running, advanced > 0.03 across >= 350ms),
 * observed after the gesture that could have unlocked
 * it. Its own unit, fed by hooks, so the judge's create
 * stays one readable unit. */
function createClockHeal(hooks) {
  var inFlight = false;
  function pushClock(out, fn) {
    if (!fn) return;
    try { out.push(fn()); } catch (e) { out.push(null); }
  }
  function sample() {
    var out = [];
    pushClock(out, hooks.sampleParty);
    pushClock(out, hooks.sampleVoices);
    return out;
  }
  function anyRunning(clocks) {
    return clocks.some(function (c) { return c && c.state === 'running'; });
  }
  function anyAdvanced(first, second) {
    for (var i = 0; i < first.length; i++) {
      var a = first[i], b = second[i];
      if (a && b && a.state === 'running' && b.state === 'running' &&
          b.currentTime > a.currentTime + 0.03) return true;
    }
    return false;
  }
  function settle(key, first) {
    inFlight = false;
    if (hooks.armed(key) && anyAdvanced(first, sample())) hooks.heal();
  }
  function onGesture() {
    var key = hooks.key();
    if (inFlight || !hooks.armed(key)) return;
    var first = sample();
    if (!anyRunning(first)) return;
    inFlight = true;
    setTimeout(function () { settle(key, first); }, 450);
  }
  return { onGesture: onGesture };
}

  function create(deps) {
    var toggle = deps.toggle;
    var boundMs = deps.boundMs || JUDGE_BOUND_MS; var partyClockSource = null; /* the songs transport's clock source, remembered from the last exerciseProbes declaration (the clock heal's other clock is deps.voicesClock) */
    var sessionProven = deps.sessionProven || proofRead;
    var noteProven = deps.noteProven || proofWrite;
    var currentKey = null;
    var declared = {};   // probe name -> load fn, for currentKey
    var results = {};    // probe name -> true | false
    var inFlight = {};   // probe name -> a run is in flight
    var runs = {};       // probe name -> latest run id
    var runSeq = 0;
    var settledCount = 0;
    /* Observation flags for this key (Repros 13/16) and
     * the boot-time inheritance flag (Repro 16). */
    var healed = false, demoted = false, landedFailed = false, observedSilent = false;
    var provenAtBoot = false;
    try { provenAtBoot = !!sessionProven(); } catch (e) { provenAtBoot = false; }

    function publish() {
      if (!currentKey) return;
      var names = Object.keys(declared);
      var failed = names.some(function (n) { return results[n] === false; });
      if (demoted) { landedFailed = true; toggle.setJudged('failed'); return; }
      if (healed) { toggle.setJudged('ready'); return; }
      if (failed) {
        /* Inheritance (Repro 16): a cold failure does not
         * convict a proven session; demotion is by
         * observation only (noteSilent, a later key). The
         * VISIT key is the exception (Matt's device
         * report, 2026-12-31 21:42): its failure is not a
         * cold inference but this page's own observation —
         * the visit's attempt ran here and produced no
         * sound — so the session's proof, earned on other
         * pages, must not dress this visit's silence in
         * the WORKING face. A standing silent observation
         * (Repro 19) tempers the inheritance the same way:
         * this exercise's presentation ran silent, so the
         * face reads LOADING until playback. */
        if (provenAtBoot && observedSilent) { toggle.setJudged('pending'); return; }
        if (provenAtBoot && currentKey !== 'visit') { toggle.setJudged('ready'); return; }
        landedFailed = true;
        toggle.setJudged('failed'); return;
      }
      /* A silent observation caps the face at LOADING (Repro 19). */
      if (observedSilent) { toggle.setJudged('pending'); return; }
      if (settledCount >= names.length && names.length) {
        noteProven();
        toggle.setJudged('ready');
      } else toggle.setJudged('pending');
    }

    /* Run one named probe under the bound; land its
     * result only while its key stands and it is still
     * the latest run of its name (a retry supersedes an
     * in-flight run; a new key supersedes everything). */
    function runProbe(name, key, isReset) {
      var load = declared[name];
      /* A re-run is a RETRY: the load hears so (true),
       * because a dead attempt handle can never be
       * re-watched into playing — only re-probed. A
       * reset run hears that too (second argument). */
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
      try { p = load(isRetry, !!isReset); } catch (e) { land(false); return; }
      if (p && typeof p.then === 'function') {
        p.then(function (ok) { land(ok); },
          function () { land(false); });
      } else land(!!p);
    }

    /* Declare (or re-declare) probes for an exercise.
     * A new key resets the set; the same key accumulates
     * by name, and a name's landed verdict is final for
     * the key until retry() or a new key. */
    function judge(key, probes) {
      if (key !== currentKey) {
        currentKey = key;
        declared = {}; results = {}; inFlight = {}; runs = {};
        settledCount = 0;
        healed = false; demoted = false; landedFailed = false; observedSilent = false;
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

    function judgeVisit(handle, party) {
      if (currentKey) return;
      judge('visit', exerciseProbes({ party: party, opening: handle, loadVoices: function () { return Promise.resolve(true); } }).filter(function (p) { return p.name === 'song'; }));
    }
    function clearVisit() {
      if (currentKey !== 'visit') return;
      currentKey = null; declared = {}; results = {}; inFlight = {}; runs = {};
      settledCount = 0; healed = false; demoted = false; landedFailed = false; observedSilent = false;
      toggle.setJudged('ready');
    }
    /* Re-judge the current exercise from scratch: every
     * declared probe re-runs. With reset=true (every
     * user-gesture door) the shared reset fires FIRST,
     * synchronously inside the gesture — deps.onReset
     * discards the wedged channel state before any probe
     * runs, so the re-judgement measures fresh channels. */
    function retry(reset) {
      if (!currentKey) {
        /* No exercise stands judged — the pattern visit
         * before a page's first deal is the standing
         * case (Matt's device report, 2026-12-31): the
         * toggle's un-mute there calls this retry, and
         * returning in silence left the toggle's state
         * at the 'pending' its un-mute set, wedged on
         * LOADING for the visit's whole length with the
         * reset never fired and the context still locked.
         * The gesture is still owed its reset door; and
         * with no verdict in existence the toggle lands
         * back on its standing state — 'ready' is this
         * module's name for "no failed verdict stands",
         * which is exactly the visit's truth. */
        if (reset && deps.onReset) {
          try { deps.onReset(); } catch (e) { /* the reset reports itself */ }
          if (toggle) toggle.setJudged('ready');
        }
        return;
      }
      if (reset && deps.onReset) {
        try { deps.onReset(); } catch (e) { /* probes report */ }
      }
      results = {};
      settledCount = 0;
      healed = false;
      demoted = false;
      landedFailed = false;
      observedSilent = false;
      publish();
      Object.keys(declared).forEach(function (name) {
        runProbe(name, currentKey, !!reset);
      });
    }

    /* Demonstrated playback on this page (Repro 13):
     * a voice clip measurably started on a running
     * context — hard evidence that overturns the current
     * key's failed verdict at once. Keyed, like
     * everything here, so a previous exercise's late
     * clip cannot heal the exercise now standing. */
    function notePlayback(key) {
      if (!currentKey || key !== currentKey) return;
      if (demoted) return;
      var wasObserved = observedSilent;
      observedSilent = false;
      /* The heal answers a LANDED verdict: playback in
       * flight is already the probes' own evidence, and
       * pre-empting the song would rob the arrival gate
       * of its failed exit. It still writes the proof.
       * Playback also retires a standing silent
       * observation (Repro 19), re-deriving the face. */
      if (!landedFailed) { noteProven(); if (wasObserved) publish(); return; }
      healed = true;
      noteProven();
      publish();
    }

    var clockHeal = createClockHeal({ key: function () { return currentKey; }, sampleParty: function () { return partyClockSource ? partyClockSource.openingClock() : null; }, sampleVoices: deps.voicesClock, armed: function (key) { return key === currentKey && landedFailed && !healed && !demoted; }, heal: function () { healed = true; observedSilent = false; noteProven(); publish(); } }); /* demonstrated playback by CLOCK (2026-12-31): createClockHeal, above */ if (typeof document !== 'undefined') document.addEventListener('pointerdown', clockHeal.onGesture);

    /* A real play on this page settled silent (Repro
     * 16's demotion-by-observation; Repro 19's reasons). */
    function noteSilent(key, reason) {
      /* 'dead' — the play demonstrably could not sound
       * (a missing recording, a wedged context) — demotes
       * outright, as every silent settle did before
       * reasons existed; a reason-less call keeps that
       * meaning. 'pending' — it could not sound YET
       * (loads in flight, or a context never yet running
       * on this page): the verdict caps at LOADING, and
       * the observation stands until demonstrated
       * playback on this key clears it. Loads landing do
       * not clear it (noteVoicesSettled, below). */
      if (!currentKey || key !== currentKey) return;
      if (reason === 'pending') {
        if (!demoted) { observedSilent = true; publish(); }
        return;
      }
      demoted = true;
      healed = false;
      observedSilent = false;
      publish();
    }
    function noteVoicesSettled(key) {
      /* The counting channel's loads settled under a
       * standing 'pending' observation: re-derive the
       * voices probe, so a genuine failure convicts to
       * OFF; a passing landing changes nothing visible. */
      if (!currentKey || key !== currentKey || demoted || !observedSilent) return;
      if (results.voices === undefined) return;
      delete results.voices;
      settledCount--;
      judge(currentKey, []);
    }

    function exerciseProbes(probeDeps) { if (probeDeps && probeDeps.party) partyClockSource = probeDeps.party; return exerciseProbesShared(probeDeps, boundMs); }

    return { judge: judge, retry: retry, judgeVisit: judgeVisit, clearVisit: clearVisit,
      watchSong: function (handle, clock) { return watchSong(handle, clock, boundMs); },
      exerciseProbes: exerciseProbes,
      notePlayback: notePlayback, noteSilent: noteSilent, noteVoicesSettled: noteVoicesSettled,
      /* Whether a probe name is already declared under
       * the current key (re-declaration guard). */
      hasProbe: function (key, name) {
        return key === currentKey && declared[name] !== undefined;
      },
      current: function () { return { key: currentKey, results: results }; } };
  }

  root.SolveSoundJudge = { create: create,
    JUDGE_BOUND_MS: JUDGE_BOUND_MS };
})(typeof window === 'undefined' ? globalThis : window);
