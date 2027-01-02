/* Word Solve — the page's binding to the app's celebration
 * system.
 *
 * Word Solve has no arithmetic win receipts and no Power
 * obligations, so it cannot drive the Solve pages' win
 * sequence — but its completions celebrate through the same
 * system all the same:
 * this binding creates the shared QuestCelebration controller
 * over the page's banner, exactly as the quest controllers
 * create theirs, and presents an ordinary performance on it.
 * The banner carries no text on this page: the party's words
 * ride the page's speech, as the chant does.
 *
 * The app's shared jingles sing here too (Matt, 2026-12-28 —
 * the math songs, kept the same for now): this binding creates
 * the ONE shared QuestAudio transport over the same WebAudio
 * context the celebration controller runs on — no second
 * context, no copied song machinery. The opening song
 * (Let's Find Out Why) is attempted per encounter through
 * playOpening (the controller scopes it to the encounter and
 * calls it from nextTurn, the way Solve's startExerciseSong
 * works); the closing song (Look Again) reaches the
 * celebration through the controller's own celebrationSong
 * hook, exactly the hook the quest controllers pass theirs —
 * and present() pulls the controller's single trigger
 * (playCelebrationSong) once per completion, the way the
 * quest controllers' win path does, with the presentation
 * marked a final celebration so the song is its only music.
 * quest-clip-preload.js IS loaded on this page (since
 * the 2026-12-30 truthful-sound build): it fetches and
 * decodes both songs from the page's first parse — the
 * twin quests' boot discipline — and the transport adopts
 * its context and its decoded song buffers, so the
 * opening song no longer races a cold fetch+decode at
 * the arrival. It also warms the two counting sprites;
 * that cost is the price of the adoption, paid on the
 * game list already. The transport's own warm remains
 * the fallback (warmJingles, called once at boot).
 *
 * The page's audio framing duties live here too, as the one
 * facade every Solve page's shape shares: the per-tap unlock
 * (the Solve controllers' pointerdown duty — the transport's
 * shared unlockAudio, never a bare context ensure: a context
 * nobody resumes stays suspended and every deferred attempt
 * on it dies inside its window), the narration-begins fade
 * (fadeMusic: when the chant or a response begins, EVERY song
 * yields — the transport's own rule for new narration, so a
 * Hear again replay interrupts the celebration song instead
 * of duetting with it), and the interrupt guard (once a
 * presentation's audio has been stopped — Hear again, mute,
 * pagehide — its celebration song can never (re)start for
 * that presentation: the celebration controller retries a
 * failed song attempt once, and the retry must not sing over
 * a chant the child asked to hear; present() re-arms it).
 *
 * fadeMusic is also the TAP-YIELD door (Matt, 2026-12-31):
 * a tap's sound is intent, a song is ambience — whenever
 * she taps a button to hear a sound, any sounding song
 * fades out and stops through this one facade (150 ms;
 * the opening song's established tap fade is 400 ms),
 * the tapped sound starting as the fade begins, never
 * after a wait. Every Solve controller's tap-to-hear
 * dispatch calls it before its speech door speaks (Word's
 * letter/word/blend doors, Count's name/count-aloud/
 * prompt-name doors, Shapes' name/pop doors and Hear
 * again seat). Songs only: a speech CLIP is never faded
 * by this rule — clip cutting clip stays the speech
 * doors' own token supersession, and the praise/chant
 * clip sequences are not songs (a settled tap may speak
 * over the praise; the celebration song starts only
 * after that sequence ends, and there the tap yields it).
 * A song cut by a tap is never lost: the deliberate
 * replay path (the Sing work) can always bring it back.
 *
 * Reserves, in the win sequence's own order: if the controller
 * is somehow absent, the illustrated CelebrationFallback
 * presents; if that is absent too, QuestCelebration's own
 * presentFallback; failing everything, the banner alone —
 * Next, with the stage — still celebrates, so a completion
 * can never strand the page. */
(function () {
  'use strict';

  /* Point the transport's once-per-exercise jingle claim
   * at an exercise scope. (Count Solve once scoped only
   * its arrival, through the opening song, so every later
   * exercise's celebration attempt read the arrival
   * exercise's spent claim and was refused in silence —
   * the missing celebration song of Matt's 2026-12-30
   * report; the commit contract now scopes at every
   * committed answer, on both Solve pages.) */
  function scopeJingle(transport, id) {
    if (transport && id) transport.setJingleExercise(id);
  }

  /* The shared transport, when quest-audio.js is loaded:
   * created with only the page's sound state — every other
   * transport callback is optional and guarded inside the
   * factory. Its context is the page's one context. */
  function createTransport(soundOn) {
    if (!window.QuestAudio) return null;
    try {
      return window.QuestAudio.create({ isSoundOn: soundOn });
    } catch (e) { return null; }
  }

  /* A tap on any button fades the opening song — the math
   * controllers' tap-to-end listener, ported as-is: capture
   * phase (so it runs before the button's own handler and can
   * only ever fade the CURRENT encounter's song, never the
   * next one's), any button, the transport's own
   * fadeFindOutWhy; the sound toggle is exempt only while the
   * song is not sounding, exactly as in Solve (its own handler
   * decides the sound preference, and a genuine mute ends all
   * audio through the controller anyway). Speech — the chant,
   * the letter clips — is not music and is untouched; a tap
   * while nothing sounds is a no-op in the transport. */
  function bindTapToEndFade(transport) {
    document.addEventListener('click', function (e) {
      if (!transport) return;
      var t = e && e.target;
      if (t && t.closest && t.closest('button')) {
        if (t.closest('#sound-toggle') &&
            !(transport.findOutWhySounding &&
              transport.findOutWhySounding())) return;
        /* The Sing control is exempt for the mirror reason
         * (the Sing build, 2026-12-31): its own press doors
         * own the opening song's fate — a press while it
         * sounds is a deliberate stop, a press while quiet a
         * deliberate start. This capture fade runs BEFORE
         * the control's handler, so fading here would make
         * every stop read as a start: the handler would find
         * the song already faded and sing it again. */
        if (t.closest('.qc-sing')) return;
        transport.fadeFindOutWhy();
      }
    }, true);
  }

  /* The tap unlock handler create() installs: a refused
   * latch is cleared before asking, exactly as the Solve
   * controllers' and Explore's tap listeners do (Matt's
   * device report, 2026-12-31): a pattern visit's own song
   * attempt kicks a resume at presentation, before any
   * gesture — when that settles without running it latches
   * the refusal, and a listener that never cleared it left
   * the subject pages' owed song (and every later sound's
   * unlock) dead for the visit's whole length. A refusal
   * earned with no gesture behind it must not outlive the
   * first real tap. */
  function makeTapUnlock(transport, ensureAudioCtx) {
    return function () {
      if (transport && transport.unlockAudio) {
        try {
          if (transport.state && transport.state.unlockRefused &&
              transport.resetUnlock) transport.resetUnlock();
          transport.unlockAudio();
        } catch (e) { /* settles on its own */ }
        return;
      }
      ensureAudioCtx();
    };
  }

  /* The shared celebration controller over the page's
   * banner, created exactly as the quest controllers create
   * theirs. The song hook's play is guarded by the caller's
   * interrupt latch (isInterrupted): once a presentation's
   * audio has been stopped, its song refuses to (re)start —
   * the celebration controller retries a failed song attempt
   * once, and the retry must not sing over a chant the child
   * asked to hear, or over the encounter Next advanced to. */
  /* The binding's controller over its shared presentation
   * state: the interrupt guard reads the state's latch, and
   * the celebration Sing's replay resets the closing song's
   * claim and runs the binding's present again with the
   * standing presentation's own arguments, flagged a replay
   * (the controller re-stages its snapshot — the same
   * celebration, from the top). */
  function createBindingController(deps, transport, ensureAudioCtx, state, present) {
    return createController(deps, transport, ensureAudioCtx,
      function () { return state.interrupted; },
      function () {
        if (transport && transport.resetLookAgainClaim) {
          transport.resetLookAgainClaim();
        }
        if (state.args) present(state.args[0], Object.assign({}, state.args[1], { replay: true }));
      });
  }

  function createController(deps, transport, ensureAudioCtx, isInterrupted, replay) {
    if (!window.QuestCelebration) return null;
    return window.QuestCelebration.createController({
      banner: deps.banner,
      soundOn: deps.soundOn,
      audioContext: ensureAudioCtx,
      unlock: transport
        ? function () { return transport.unlockAudio(); }
        : ensureAudioCtx,
      /* The celebration Sing's replay door, supplied by
       * the binding below (its own present, re-armed,
       * through the controller's replay snapshot — the
       * party that returns is the party that stood). Its
       * presence is also what seats the party Sing on the
       * subject pages at all (the controller's ownership
       * gate): the arithmetic controllers offer no such
       * door and grow no second seat. */
      celebrationReplay: replay || null,
      celebrationSong: transport ? {
        play: function () {
          if (isInterrupted()) return null;
          return transport.playLookAgain();
        },
        isPlaying: function () { return transport.lookAgainPlaying(); },
        /* The celebration Sing's stop: fade the closing
         * song; the party visuals stand. */
        stop: function () { transport.fadeLookAgain(); }
      } : null,
      /* The celebration Sing's two-silences readings, from
       * the page's own sound state: singMuted is the soft
       * kinds (the kid's mute, a failed verdict — its
       * effectiveMuted), singHardMuted the parent's hard
       * silence alone, singUnmute the page's one
       * unmute/recovery door. */
      singMuted: function () {
        return !!(deps.songMuted && deps.songMuted());
      },
      singHardMuted: function () {
        return !!(deps.songHardMuted && deps.songHardMuted());
      },
      singUnmute: function () {
        if (deps.songUnmute) deps.songUnmute();
      },
      /* The party Sing start's speech preemption (Matt,
       * 2027-01-01): the page's one speech stopper, handed
       * down from the Solve party module beside the unmute
       * door — a Sing start silences a sounding Hear again
       * replay, the mirror of fadeMusic's song yield when
       * a replay begins. */
      singStopSpeech: function () {
        if (deps.stopSpeech) deps.stopSpeech();
      },
      /* One post-win screen (2027-01-02): the second song's doors. */
      celebrationSelectionSong: deps.celebrationSelectionSong || null,
      celebrationSelectionActive: deps.celebrationSelectionActive || null,
      reducedMotion: deps.reducedMotion,
      seed: 7
    });
  }

  /* The shared jingles + the sound judge's facade over
   * the transport: the opening song's doors and the
   * judge's probes, one factory for the binding. */
  function createSongDoor(transport, deps) {
  /* ---------- the shared jingles ----------
   * The opening attempt for one encounter (the claim
   * scoped to the exercise id); the handle is returned
   * for the first-tap rescue's re-attempt. */
  function playOpening(id) {
    if (!transport) return null;
    transport.setJingleExercise(id);
    return transport.playFindOutWhy();
  }
  /* The ARRIVAL's attempt (Repro 9): attempted fresh —
   * the claim a PREVIOUS document in this tab took must
   * not silence it (see solve-sound-judge.js). */
  function playOpeningFresh(id) {
    if (!transport) return null;
    transport.setJingleExercise(id);
    if (transport.resetFindOutWhyClaim) {
      transport.resetFindOutWhyClaim();
    }
    var handle = transport.playFindOutWhy();
    /* The visit judgement (Matt's device report,
     * 2026-12-31 21:42): the visit's attempt is
     * reported to the page's detector the moment it
     * is made, with the handle the attempt itself
     * returned — a pattern visit is a song attempt
     * through this door only (every subject page's
     * visitSong pair calls it), so the visit's face
     * is judged on the visit's own song here, once,
     * for all three pages. */
    if (deps.visitJudge) deps.visitJudge(handle);
    return handle;
  }
  /* The arrival attempt, still in flight: the rescue
   * gates on this handle when its re-attempt is refused. */
  function openingAttempt() {
    if (!transport || !transport.findOutWhyAttempt) return null;
    return transport.findOutWhyAttempt();
  }
  function openingPlaying() {
    if (!transport || !transport.findOutWhyPlaying) return false;
    return transport.findOutWhyPlaying();
  }
  /* The opening song's targeted stop (Arrival Phases,
   * 2026-12-31): leaving a pattern visit fades ONLY the
   * opening song — the visit's song — through the
   * transport's own fade, never the celebration family. */
  function fadeOpening() {
    /* The visit's judgement ends where its song does:
     * every visit leave (and the pick that silences
     * the visit) reaches this fade through the visit's
     * stop door, so the detector forgets the visit
     * here — before the page deals or resumes, and
     * the exercise that follows is judged on its own
     * (see solve-sound-judge.js clearVisit). */
    if (deps.visitJudgeClear) deps.visitJudgeClear();
    if (transport && transport.fadeFindOutWhy) {
      transport.fadeFindOutWhy();
    }
  }
  function songLoaded() {
    /* The judge's song probes: the opening song's load
     * (no play, no claim); celebrationSongLoaded is the
     * same for the celebration song; openingClock lets
     * the judge tell playing from a suspended start. */
    if (!transport || !transport.findOutWhyLoaded) {
      return Promise.resolve(false);
    }
    return transport.findOutWhyLoaded();
  }
  function celebrationSongLoaded() {
    if (!transport || !transport.lookAgainLoaded) {
      return Promise.resolve(false);
    }
    return transport.lookAgainLoaded();
  }
  function openingClock() {
    if (!transport || !transport.audioClock) {
      return { state: 'none', currentTime: 0, sounding: false };
    }
    return transport.audioClock();
  }
  /* The judge's retry kick: clear a latched refusal,
   * then resume (the sound tap's own semantics). */
  function unlockAudio() {
    if (!transport || !transport.unlockAudio) return null;
    if (transport.resetUnlock) transport.resetUnlock();
    return transport.unlockAudio();
  }
  /* The judge's reset door (Repros 12/14/16/17): the
   * transport's genuine reset, fired synchronously
   * inside the gesture. One facade for every Solve
   * page, so recovery is identical on all three. */
  function resetAudio() {
    if (!transport || !transport.resetAudio) return null;
    return transport.resetAudio();
  }
    return { playOpening: playOpening, playOpeningFresh: playOpeningFresh, openingAttempt: openingAttempt,
      openingPlaying: openingPlaying, fadeOpening: fadeOpening, songLoaded: songLoaded, celebrationSongLoaded: celebrationSongLoaded, openingClock: openingClock, unlockAudio: unlockAudio, resetAudio: resetAudio };
  }

  function create(deps) {
    var banner = deps.banner, cheer = deps.cheer, nextBtn = deps.next;
    var audioCtx = null;
    var fallbackCelebration = null;

    var transport = createTransport(deps.soundOn);
    function ensureAudioCtx() {
      if (transport) return transport.ensureAudioCtx();
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { try { audioCtx = new AC(); } catch (e) { audioCtx = null; } }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        try { audioCtx.resume(); } catch (e) { /* settles on its own */ }
      }
      return audioCtx;
    }
    /* The first tap anywhere is the page's audio unlock,
     * re-run on every tap, through the shared machinery. */
    document.addEventListener('pointerdown',
      makeTapUnlock(transport, ensureAudioCtx));
    bindTapToEndFade(transport);
    /* The presentation state the controller's guard and
     * replay closure share with this binding: interrupted
     * (the interrupt guard — latched when a presentation's
     * audio is stopped, cleared at the next present();
     * while latched, the song's play surface refuses) and
     * args (the standing presentation's own present
     * arguments, for the replay). */
    var state = { interrupted: false, args: null };
    var celebration = createBindingController(deps, transport,
      ensureAudioCtx, state, present);

    function showBanner() {
      banner.hidden = false;
      banner.classList.add('show');
      // The cheer is never unhidden here (the banner carries no text on this page).
      nextBtn.hidden = false;
      nextBtn.disabled = false;
      nextBtn.classList.add('show');
    }

    /* patternCompletion rides the ordinary presentation
     * (ordinary completions pass null). opts.quietSong —
     * an interrupted presentation: the song latch is set,
     * never cleared; the trigger never pulled. */
    function present(patternCompletion, opts) {
      state.args = [patternCompletion, opts];
      state.interrupted = false; // a new presentation re-arms its song
      showBanner();
      if (celebration) {
        celebration.present({ kind: 'ordinary', theme: deps.theme(),
          finalCelebration: true, ready: Promise.resolve(),
          replay: !!(opts && opts.replay),
          patternPlay: patternCompletion || null });
        if (opts && opts.quietSong) { state.interrupted = true; return; }
        /* Look Again, the celebration song: the controller's
         * one shared trigger, called once for this
         * completion as the presentation is staged.
         * Fire-and-forget; the song is the final
         * celebration's only music, as in Solve. */
        if (celebration.playCelebrationSong) celebration.playCelebrationSong();
        return;
      }
      var FB = window.CelebrationFallback;
      var QC = window.QuestCelebration;
      var presentFb = FB && FB.present ? function (opts) { return FB.present(document, opts); }
        : QC && QC.presentFallback ? function (opts) { return QC.presentFallback(document, opts); }
        : null;
      if (presentFb) {
        fallbackCelebration = presentFb({ banner: banner, before: null,
          achievement: null, theme: deps.theme(),
          still: deps.reducedMotion() });
      }
    }

    function scopeExercise(id) { scopeJingle(transport, id); }

    /* The two songs this page can start, faded per-song. */
    function fadeSongs() {
      if (!transport) return;
      transport.fadeFindOutWhy();
      transport.fadeLookAgain();
    }

    /* The exit choke point's audio duty: pagehide stops
     * the celebration's sound (and fades the jingles)
     * without touching the presentation. */
    function cancelAudio() {
      state.interrupted = true;
      if (celebration && celebration.cancelAudio) celebration.cancelAudio();
      fadeSongs();
    }

    function cancel() {
      state.interrupted = true;
      if (celebration) celebration.cancel();
      if (fallbackCelebration) {
        fallbackCelebration.cancel();
        fallbackCelebration = null;
      }
      fadeSongs();
      banner.hidden = true; banner.classList.remove('show');
      cheer.hidden = true;
      nextBtn.hidden = true; nextBtn.disabled = true;
      nextBtn.classList.remove('show');
    }

    function retireStage() { state.interrupted = true;
      if (celebration) celebration.cancel(); if (fallbackCelebration) { fallbackCelebration.cancel(); fallbackCelebration = null; } }
    function presentationDone() { return celebration && celebration.done ? celebration.done() : Promise.resolve(); }
    /* The performance's own finish line (2027-01-02): the
     * settle watcher's beat — the performance's end alone,
     * never the song's end or stop. */
    function presentationPerformanceDone() { return celebration && celebration.performanceDone ? celebration.performanceDone() : Promise.resolve(); }
    function seatStands() { return !!(celebration && celebration.hasSing && celebration.hasSing()); }

    var songDoor = createSongDoor(transport, deps);
    var playOpening = songDoor.playOpening, playOpeningFresh = songDoor.playOpeningFresh,
      openingAttempt = songDoor.openingAttempt, openingPlaying = songDoor.openingPlaying,
      fadeOpening = songDoor.fadeOpening, songLoaded = songDoor.songLoaded,
      celebrationSongLoaded = songDoor.celebrationSongLoaded, openingClock = songDoor.openingClock,
      unlockAudio = songDoor.unlockAudio, resetAudio = songDoor.resetAudio;
    /* Narration has begun: EVERY song yields (the
     * transport's rule — new narration fades the jingles
     * wholesale). fadeJingles, or the per-song fades. */
    function fadeMusic() {
      if (!transport) return;
      if (transport.fadeJingles) transport.fadeJingles();
      else fadeSongs();
    }
    /* Fetch and decode both songs ahead of their moments. */
    function warmJingles() {
      if (!transport) return;
      transport.warmFindOutWhy();
      transport.warmLookAgain();
    }

    return { present: present, cancel: cancel, cancelAudio: cancelAudio, scopeExercise: scopeExercise, done: presentationDone, performanceDone: presentationPerformanceDone, hasSing: seatStands, retireStage: retireStage,
      playOpening: playOpening, playOpeningFresh: playOpeningFresh, openingAttempt: openingAttempt,
      openingPlaying: openingPlaying, fadeOpening: fadeOpening, songLoaded: songLoaded, celebrationSongLoaded: celebrationSongLoaded, openingClock: openingClock, unlockAudio: unlockAudio, resetAudio: resetAudio, fadeMusic: fadeMusic, warmJingles: warmJingles };
  }

  window.WordQuestCelebration = { create: create };
})();
