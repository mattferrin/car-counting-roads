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
 * USER's setting, never the system's verdict. */
(function (root) {
  'use strict';

  function create(deps) {
    var soundOn = true;
    /* The detector's verdict on the CURRENT exercise:
     * 'pending' | 'ready' | 'failed'. Pages that wire no
     * detector keep the standing 'ready', exactly the old
     * boolean's behaviour. */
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
      /* The icon paints the EFFECTIVE state: when the
       * current exercise's sound has failed, the corner
       * shows off too, though the user's own setting —
       * aria-pressed — is untouched. */
      var effective = soundOn && judged !== 'failed';
      btn.setAttribute('aria-label', effective ? 'Sound on' : 'Sound off');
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
    var btn = deps.button();
    if (btn) btn.addEventListener('click', function () {
      var st = state();
      if (st === 'failed') {
        /* The retry tap: re-judge the current exercise.
         * The verdict slot goes back to pending; the
         * detector's re-judgement lands the new verdict.
         * The user's preference is never touched here. */
        setJudged('pending');
        if (deps.retry) deps.retry();
        return;
      }
      if (st === 'loading') {
        /* The hurry tap: kick the loads, never mute. */
        if (deps.hurry) deps.hurry();
        return;
      }
      if (st === 'off') return;
      soundOn = !soundOn;
      if (!soundOn) {
        var voices = deps.voices();
        if (voices && voices.stop) voices.stop();
        deps.party().cancelAudio(); // the jingles stop with everything else
      }
      update();
      notify();
    });
    return {
      on: function () { return soundOn; }, update: update,
      state: state,
      /* effectiveMuted — the ONE shared derived state the
       * arrival controls (solve-framing.js) key their
       * muted rendering on: the user muted, OR the current
       * exercise's sound failed/unavailable. Never the raw
       * mute flag alone. */
      effectiveMuted: function () { return !soundOn || judged === 'failed'; },
      /* The detector's one landing slot (solve-sound-
       * judge.js): the per-exercise verdict, re-judged at
       * every deal. setSoundFailed is the boolean face of
       * the same slot, kept for the arrival-controls
       * guard's derivation pins. */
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
