/* Solve sound state — one source for the Solve subject
 * pages (word-quest.js, count-quest.js, shape-quest.js):
 * the app's sound-button contract (aria-pressed, the lt
 * sound icons), session-only state (nothing is stored),
 * and the mute duties a click performs — stop the page's
 * voices and cancel the celebration's audio, so the
 * jingles stop with everything else. The hosting
 * controller passes its button and its live voices/party
 * through accessors, the QuestAudio.create deps pattern
 * the quest factories use, because both are created after
 * this block runs.
 *
 * THE STATE MODEL (Matt, 2026-12-30, the truthful-sound
 * build): this module holds the ONE per-exercise sound
 * state every Solve consumer reads — it replaced the bare
 * boolean toggle whose icon claimed "on" for exercises
 * that were silently dead. The state is derived, never
 * stored raw:
 *
 *   muted   — the USER turned sound off (their tap, below;
 *             the only input that is a preference).
 *   failed  — the SYSTEM's verdict on the CURRENT
 *             exercise's essential sound: the shared
 *             detector (solve-sound-judge.js) judged the
 *             dealt exercise's essential set — its
 *             opening song, its chant/question clips, its
 *             feedback clips — and something essential
 *             failed or hung past the judgement bound.
 *             Partial failure is failure of the whole
 *             exercise: one mode per exercise.
 *   loading — that judgement is still in flight for the
 *             exercise now dealt.
 *   ready   — the essential set is in hand for this
 *             exercise.
 *
 * effectiveMuted (muted || failed) is the ONE derived
 * state the arrival controls (solve-framing.js) key their
 * muted rendering on, so a failed exercise renders
 * exactly like a muted one — no Start, no Hear again, the
 * passive sound-off note in the lower seat — while the
 * user's own setting stays untouched underneath: recovery
 * from failure never un-mutes, and no auto-retry ever
 * overrides a user mute.
 *
 * THE TWO SILENCES (Matt, 2027-01-01): silence is two
 * kinds with opposite treatment. The PARENT's silence —
 * the Parental settings "Allow sound" choice, read
 * through deps.allowed — is HARD: it closes the one
 * sound gate (on()) over everything on the page, the
 * toggle hides, and noise affordances hide with it; no
 * play-surface tap lifts it. The KID's in-play mute
 * (muted, above) is SOFT: affordances stand in their
 * muted face, and a tap on one un-mutes globally through
 * unmuteOrRecover and does its job. FAILED is neither:
 * the recovery contract in unmuteOrRecover. The three
 * Solve pages wire deps.allowed from the parent config;
 * before that wiring the parent's choice was honoured
 * by the arithmetic pages and Explore but never read
 * here, so a parent's silence leaked on every Solve
 * page.
 *
 * THE TAP, decided by the state (the Dec 19 unavailable
 * behaviour, generalised): in failed, a tap RETRIES the
 * load (deps.retry — the detector re-judges the current
 * exercise; success restores normal rendering for that
 * exercise) and never toggles the preference; in
 * loading, a tap HURRIES (deps.hurry — kick the loads /
 * the unlock) and never mutes; in ready it mutes, in
 * muted it un-mutes, with the mute duties above. The
 * corner icon paints the EFFECTIVE state — off for muted
 * and failed alike (dataset.soundState keeps the two
 * distinguishable for suites and styling), on for ready
 * and loading — and aria-pressed always reports the
 * USER's setting, never the system's verdict.
 *
 * RE-JUDGEMENT ON THE FIRST TAP (Repro 10, 2026-12-30):
 * a failed verdict is a judgement made at deal time, on
 * a context no gesture on this page had yet unlocked —
 * it is not a latch for the exercise's life. The first
 * tap anywhere on a failed exercise IS the unlock
 * gesture the failed attempt never had, and the clips
 * that tap sets off are the exercise's real playback
 * test: the tap therefore re-judges the current exercise
 * through the same retry the toggle's failed tap runs
 * (below, in the document pointerdown listener), and
 * the retry's song evidence now requires a running
 * transport clock (solve-sound-judge.js), so the state
 * can clear only when playback genuinely can happen —
 * and must clear then: a "muted" rendering sitting over
 * demonstrably working tap sound is the same lie as an
 * icon-on silence, in the other direction. One mode per
 * exercise stands (no half-on rendering); what changes
 * is that the mode is re-derived on evidence, not held
 * from the deal. The arrival's song itself is NOT
 * replayed by a recovery: it is an arrival event, and
 * once the failed exit has opened the exercise the song
 * is spent as one — recovery restores the exercise's
 * sound state (icon, Hear again, the note), not the
 * moment that has passed. */
(function (root) {
  'use strict';

  /* The first-tap re-judgement (see the header): any
   * pointerdown on a failed exercise re-runs the
   * detector's retry — the tap is the unlock gesture,
   * and the verdict is re-derived on the evidence it
   * creates. beginRetry leaves 'failed' for 'pending',
   * so a burst of taps re-judges once per failure,
   * never per tap; a verdict that fails again earns
   * the next tap the same offer. */
  /* Whether a pointer event landed on the sound toggle
   * itself (the button or anything inside it). */
  function eventOnToggle(btn, event) {
    return !!(btn && event && event.target &&
      typeof btn.contains === 'function' && btn.contains(event.target));
  }

  function armFirstTapRejudge(hooks) {
    if (typeof document === 'undefined' ||
        !document.addEventListener) return;
    document.addEventListener('pointerdown', function (event) {
      /* The toggle's own pointerdown is NOT this listener's
       * business (2026-12-31): the toggle's click handler
       * owns the failed-tap retry, and a real tap is
       * pointerdown THEN click — if the re-judgement this
       * listener starts settles inside that gap (warm
       * loads, a running clock: exactly a mid-session
       * latched verdict), the click reads the healed
       * 'ready' state and MUTES, so a tap on the off face
       * became a mute after all, invisibly to click-only
       * test drives. The toggle tap stays atomic: one
       * handler, decided on the displayed state. */
      if (hooks.isToggle && hooks.isToggle(event)) return;
      if (!hooks.isFailed()) return;
      hooks.beginRetry();
    });
  }

  function create(deps) {
    var soundOn = true;
    /* The detector's verdict on the CURRENT exercise:
     * 'pending' | 'ready' | 'failed' (standing 'ready' if unwired). */
    var judged = 'ready';
    var subscribers = [];
    function notify() {
      subscribers.forEach(function (fn) {
        try { fn(); } catch (e) { /* a consumer's render never breaks the toggle */ }
      });
    }
    function allowed() {
      return !deps.allowed || deps.allowed();
    }
    function state() {
      if (!allowed()) return 'off';
      if (!soundOn) return 'muted';
      if (judged === 'failed') return 'failed';
      if (judged === 'pending') return 'loading';
      return 'ready';
    }
    function update() {
      var btn = deps.button();
      if (!btn) return;
      btn.hidden = !allowed();
      btn.setAttribute('aria-pressed', String(soundOn));
      /* The icon paints the EFFECTIVE state (aria-pressed
       * — the user's own setting — is untouched), in the
       * three faces (Repro 11): WORKING / LOADING / OFF. */
      var effective = soundOn && judged !== 'failed';
      btn.setAttribute('aria-label',
        soundOn && judged === 'pending' ? 'Getting sound ready'
          : effective ? 'Sound on' : 'Sound off');
      btn.dataset.soundState = state();
      var use = btn.querySelector('use');
      if (use) use.setAttribute('href',
        effective ? '#lt-controls-sound-on' : '#lt-controls-sound-off');
    }
    function setJudged(next) {
      if (next === judged) { update(); return; }
      judged = next;
      update();
      notify();
    }
    armFirstTapRejudge({
      isFailed: function () { return state() === 'failed'; },
      isToggle: function (event) { return eventOnToggle(deps.button(), event); },
      beginRetry: function () {
        setJudged('pending');
        if (deps.retry) deps.retry(true);
      } });
    /* Un-mute (Repro 11): NEVER straight to "on" — the
     * face goes to LOADING and the exercise is re-judged
     * on demonstrated playback; the verdict lands
     * WORKING or falls back to OFF, never unverified on. */
    function unmute() {
      soundOn = true;
      if (deps.retry && judged !== 'pending') {
        setJudged('pending');
        /* A RESET retry (Repros 12/16/17): the gesture
         * discards wedged channel state first. */
        deps.retry(true);
      } else update();
      notify();
    }
    /* The unmute/recovery door as ONE local function, so
     * the toggle, the arrival affordances (through the
     * returned API) and the Ruling A arm below all run the
     * same code: under a soft mute it un-mutes globally
     * (the one state, never partial); under a failed
     * verdict it runs the RESET retry, resolving only on
     * demonstrated playback; under the parent's hard
     * silence it does nothing — only the parent, in
     * settings, lifts that. */
    function unmuteOrRecover() {
      if (!allowed()) return;
      if (judged === 'failed') {
        setJudged('pending');
        if (deps.retry) deps.retry(true);
        return;
      }
      if (judged === 'pending') {
        if (deps.hurry) deps.hurry();
        return;
      }
      if (!soundOn) unmute();
    }
    /* RULING A (Matt, 2027-01-01): under a kid (soft)
     * mute, ANY tap on anything that would make noise
     * with sound on un-mutes — answer keys included, one
     * rule, no categories. The marker (data-sound-tap) is
     * set at each sound-making control's builder; this
     * ONE capture-phase arm runs the shared door before
     * the control's own handler, so the tap then makes
     * its sound. The arm fires only in the soft-mute
     * state itself: the parent's hard silence never
     * un-mutes from a play surface (allowed() closes the
     * arm), and a failed verdict already has its own
     * first-tap re-judgement above. */
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('click', function (event) {
        if (soundOn || !allowed()) return;
        if (!event || !event.target ||
            typeof event.target.closest !== 'function') return;
        var marked = event.target.closest('[data-sound-tap]');
        if (!marked || marked.disabled) return;
        unmuteOrRecover();
      }, true);
    }
    var btn = deps.button();
    if (btn) btn.addEventListener('click', function () {
      var st = state();
      if (st === 'failed') {
        /* The retry tap: a RESET re-judgement (Repros
         * 12/14) — the tap acts on the DISPLAYED state,
         * so a tap on the off face can never be a mute. */
        setJudged('pending');
        if (deps.retry) deps.retry(true);
        return;
      }
      if (st === 'loading') {
        /* The hurry tap: kick the loads, never mute. */
        if (deps.hurry) deps.hurry();
        return;
      }
      if (st === 'off') return;
      if (!soundOn) { unmute(); return; }
      soundOn = false;
      var voices = deps.voices();
      if (voices && voices.stop) voices.stop();
      deps.party().cancelAudio(); // the jingles stop with everything else
      update();
      notify();
    });
    return {
      /* on() is the ONE sound gate every consumer reads:
       * the parent's hard silence (deps.allowed — the
       * Parental settings "Allow sound" choice) closes it
       * over the session preference, so no voice, song or
       * affordance on the page can sound under it. */
      on: function () { return allowed() && soundOn; },
      update: update, state: state,
      /* effectiveMuted — the ONE shared derived state the
       * arrival controls key their muted rendering on:
       * the kid's soft mute, a failed verdict, or the
       * parent's hard silence. hardMuted separates the
       * hard kind: under it affordances hide; under the
       * soft kinds they stand in their muted face. */
      effectiveMuted: function () {
        return !soundOn || judged === 'failed' || !allowed();
      },
      hardMuted: function () { return !allowed(); },
      /* The unmute/recovery door the sound icon's own
       * tap runs, exposed for the other noise affordances
       * (Sing, Hear again): under a soft mute it un-mutes
       * globally (the one state, never partial); under a
       * failed verdict it runs the same RESET retry,
       * resolving only on demonstrated playback; under
       * the parent's hard silence it does nothing — only
       * the parent, in settings, lifts that. */
      unmuteOrRecover: unmuteOrRecover,
      /* The detector's one landing slot (solve-sound-
       * judge.js); setSoundFailed is its boolean face,
       * kept for the arrival-controls guard's pins. */
      setJudged: setJudged,
      judged: function () { return judged; },
      setSoundFailed: function (on) {
        setJudged(on ? 'failed' : 'ready');
      },
      soundFailed: function () { return judged === 'failed'; },
      subscribe: function (fn) { subscribers.push(fn); }
    };
  }

  root.SolveSound = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
