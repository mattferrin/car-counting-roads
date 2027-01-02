'use strict';
/* Shape Solve's speech door: the shapes subject's one
 * voice, composed over the SHARED counting transport
 * (CountingVoices.transport — the same machinery Count
 * Solve's door runs on; nothing here creates an audio
 * context, a buffer source, or a fetch of its own), with
 * the same call shape as Count's door: the page's chant
 * token, the subject's item, the two alternating voices,
 * and the callback set.
 *
 * Canonical-or-silent, exactly like every Solve door: the
 * shape's whole name is a canonical clip
 * (audio/<voice>/shape-<id>.mp3 — generated and Whisper-
 * verified in both voices by
 * scripts/generate-shape-clips.py) or it is silence —
 * paced, so the chant's rhythm survives a missing clip,
 * and never a device voice. The chant's counted steps are the
 * canonical counting number sprites through the transport's
 * slice(), and the praise pair is the canonical praise
 * phrases — no new number or praise inventory exists.
 *
 * The chant is whole → counted → whole, in Count's voice
 * pattern: the name in voice A, the counted steps in
 * voice B, the name again in voice A. The one exception
 * is a shape with NO counted steps (Circle, Oval, Heart):
 * there the two wholes would stand back to back in one
 * voice and read as a stutter, so a pause stands between
 * them and the closing whole sounds in voice B instead
 * (see speakChant). Every chain settles
 * its done exactly once — on completion, on a cut (the
 * token moved), and when no audio can sound at all — so
 * the shared commit contract (solve-party.js) can key the
 * celebration song off it.
 *
 * The prompt sentences are canonical clips through the
 * same door (tap-shape-<id> / tap-the-name — see
 * speakPromptSentence), and the door also owns the one
 * non-verbal sound on the page, the find-shape tap pop
 * (see tapPop): no second context, no device voice, for
 * either.
 *
 * THE POP (Matt's settled decision, 2026-12-31): in
 * find-shape the shape's name is the prompt's alone — a
 * choice tap speaking it would let the child match the
 * prompt's sound instead of recognising the shape — so
 * every find-shape choice tap BEFORE the answer is
 * settled answers with one identical non-verbal pop,
 * target, rivals and spent alike. That is the recorded,
 * named exception to hearing-never-ends, that direction
 * only: no tap is ever dead, but the name is not a tap's
 * to speak there — while it is still the unknown. Once
 * the correct submit settles the exercise the name is
 * the lesson's content, and a settled board's tap speaks
 * it through speakShapeName instead (shape-quest.js's
 * AFTER THE ANSWER rule). The pop is
 * built over the transport's OWN context (ensureCtx
 * returns it; no second context is created, no file is
 * fetched): the wood tick picked by ear on 2026-12-31
 * from locally synthesised candidates — a 90ms soft
 * wooden thock: sine partials at 210Hz (gain .198) and
 * 420Hz (gain .055) under one envelope (4ms
 * raised-cosine attack, 18ms exponential decay,
 * last-10ms fade; see WOOD_TICK_ENVELOPE below) —
 * gated by the door's soundOn like every sound this
 * door makes, and a safe no-op where no AudioContext
 * exists (jsdom). The math quests' popSound
 * (quest-sounds.js) carries the same synthesis as a
 * copy: the two doors run on different pages over
 * different transports, so no module is loaded by
 * both, and the copies are kept parameter-identical.
 * The approved render's faint smoothed-noise tick
 * layer is not reproduced: buffer sources are the
 * speech doors' registered primitive (see
 * audio-arbitration.test.cjs) and these effects doors
 * are oscillator-only — the pitched body and the
 * envelope, which carry the thock, are exact. */
(function (root) {
  var Bank = root.ShapesBank || null;

  /* The pause between two SUCCESSIVE sayings of one
   * name (Matt, 2026-12-31): an intentional repetition
   * gets a real pause and its second saying in the
   * other voice — call-and-response, never one voice
   * stuttering. It applies in exactly one place today:
   * the chant of a shape with NO counted steps (Circle,
   * Oval, Heart — countKind 'none'), whose two whole
   * names would otherwise stand back to back in one
   * voice and read as a glitch. A counting shape needs
   * none of it: its counted steps already separate the
   * wholes, and its closing whole stays in voice A,
   * Count's frame. 400ms is long enough to land as a
   * beat between two utterances (the door's own paced
   * silence for a missing clip is 450ms) and short
   * enough to keep the chant's march. Declared here,
   * outside the factory, so the rule has one home. */
  var SUCCESSIVE_WHOLE_PAUSE_MS = 400;

  /* ONE VOICE AT A TIME (Matt, 2027-01-01, from his
   * play on the pentagon page): the post-submit
   * narration — the correct response's praise + chant,
   * the wrong submit's one spoken name — is the
   * exercise's payoff, and taps on the choices were
   * speaking OVER it, a tap landing as the narration
   * said the name colliding into confusion. The rule:
   * a narration sequence HOLDS this door's voice from
   * its first clip until its chain settles, and
   * tap-originated speech (speakShapeName) yields at
   * the door while a hold stands — dropped, never
   * queued, and the narration is never interrupted to
   * make room; the tap's visual answer lives at the
   * card, so a yielded tap still lands. The hold
   * itself is single-sourced in narration-hold.js
   * (ONE home, consumed by all three Solve doors —
   * dedup is unconditional, Matt, 2027-01-01); this
   * door passes it a reader for its own bound knob:
   * the bound is the commit contract's own order of
   * bound (solve-party.js's COMMIT_BOUND_MS), read at
   * take time, exposed on ShapesVoices so suites can
   * shorten it the way SolveParty exposes its bound. */
  var NARRATION_HOLD_BOUND_MS = 20000;

  /* The wood tick's envelope, sampled from the approved
   * synthesis (the header's THE POP): each entry is
   * [milliseconds after the tap, gain], the gain being
   * attack(t) x exp(-t / 18ms) x fade(t) — a 4ms
   * raised-cosine attack, an 18ms exponential decay and
   * a linear fade over the last 10ms of the 90ms tick.
   * Exponential ramps between points that lie on an
   * exponential curve reproduce that curve, so the
   * table IS the envelope. quest-sounds.js carries the
   * identical table for the math quests' popSound. */
  var WOOD_TICK_ENVELOPE = [[1, 0.138], [2, 0.447], [3, 0.723],
    [4, 0.801], [10, 0.574], [20, 0.329], [40, 0.108],
    [60, 0.036], [80, 0.012], [85, 0.0045], [90, 0.0005]];
  /* The tick's two sine partials, [Hz, gain]: the
   * fundamental and its octave at the approved
   * synthesis's weights (0.9 and 0.25 of its 0.22 body
   * gain). */
  var WOOD_TICK_PARTIALS = [[210, 0.198], [420, 0.055]];

  /* The wood tick on a given context — the pop's only
   * machinery. Both partials sound together under the
   * one envelope; nothing is scheduled past 90ms. */
  function woodTick(ctx) {
    try {
      var t0 = ctx.currentTime;
      var master = ctx.createGain();
      master.gain.setValueAtTime(0.001, t0);
      WOOD_TICK_ENVELOPE.forEach(function (point) {
        master.gain.exponentialRampToValueAtTime(point[1], t0 + point[0] / 1000);
      });
      master.connect(ctx.destination);
      WOOD_TICK_PARTIALS.forEach(function (partial) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = partial[0];
        g.gain.setValueAtTime(partial[1], t0);
        o.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + 0.09);
      });
    } catch (e) {}
  }

  /* The whole → counted → whole chant for a shape,
   * composed over one door's pieces (its alive / playClip
   * / playStep / later, bundled by the factory), tracing
   * each counted step through onStep(step) as its number
   * sounds. The counted steps are the plan's step parts
   * alone — the plan's whole parts are the name clips
   * this function itself frames the steps with. (The
   * bank's plan takes the shape OBJECT, not the id
   * string — the 2026-12-30 soft-lock diagnosis.) Every
   * chain settles its done exactly once, on completion
   * and on a cut alike. */
  function chantWith(door, token, id, voiceA, voiceB, cbs) {
    var shape = Bank && Bank.shape(id);
    cbs = cbs || {};
    if (!shape) { if (cbs.done) cbs.done(); return; }
    var steps = Bank.chantPlan(shape).filter(function (part) {
      return part.part === 'step';
    });
    var chain = door.playClip(token, voiceA, 'shape-' + id, null);
    steps.forEach(function (step) {
      chain = chain.then(function () {
        if (!door.alive(token)) return null;
        return door.playStep(token, voiceB, step.value, function () {
          if (cbs.onStep) cbs.onStep(step);
        });
      });
    });
    chain = closeChant(chain, door, token, id, steps, voiceA, voiceB);
    chain.then(function () { if (cbs.done) cbs.done(); });
  }

  /* The chant's closing whole, on the chain so far.
   * With counted steps behind it, the whole answers in
   * voice A (Count's frame). With NONE — the successive
   * case — the pause stands first and the whole answers
   * in voice B (SUCCESSIVE_WHOLE_PAUSE_MS, above). The
   * pause follows the chain's alive() discipline:
   * reached with the token moved or the sound off, it
   * resolves at once, so muted play gains no stall and
   * the chain still settles. */
  function closeChant(chain, door, token, id, steps, voiceA, voiceB) {
    if (!steps.length) {
      chain = chain.then(function () {
        if (!door.alive(token)) return null;
        return new Promise(function (resolve) {
          door.later(resolve, SUCCESSIVE_WHOLE_PAUSE_MS);
        });
      });
      return chain.then(function () {
        if (!door.alive(token)) return null;
        return door.playClip(token, voiceB, 'shape-' + id, null);
      });
    }
    return chain.then(function () {
      if (!door.alive(token)) return null;
      return door.playClip(token, voiceA, 'shape-' + id, null);
    });
  }

  /* The one correct-answer response, composed over one
   * door's pieces (chantWith's pattern): praise
   * (exclusive to correct answers, the canonical pair),
   * then the chant. cbs.done settles the chain for the
   * commit contract. The response is the page's
   * post-submit narration, so it HOLDS the voice from
   * here until its done settles (the narration hold):
   * tap speech yields for exactly the praise + chant
   * window, and the wrapped done releases the hold on
   * every settle path the chain can take — completion,
   * a cut, or no audio at all — with the hold's bound
   * behind any path that never settles. */
  function correctResponseWith(door, token, id, voiceA, voiceB, cbs) {
    cbs = cbs || {};
    var release = door.hold();
    var held = { begin: cbs.begin, onStep: cbs.onStep,
      done: function () { release(); if (cbs.done) cbs.done(); } };
    if (held.begin) held.begin();
    door.playClip(token, voiceA, 'praise-good', null).then(function () {
      if (!door.alive(token)) return null;
      return door.playClip(token, voiceA, 'praise-right', null);
    }).then(function () {
      if (!door.alive(token)) { held.done(); return; }
      door.speakChant(token, id, voiceA, voiceB, held);
    });
  }

  /* The find-shape tap's pop (the factory header's THE
   * POP), one instance per door: the pop itself, and
   * its first-tap deferral state. deps: { transport,
   * soundOn, onSound }. */
  function createTapPop(deps) {
    var transport = deps.transport;
    var popPending = false, popStamp = 0;
    /* The pop itself, on a context known running. */
    function soundPop(ctx) {
      woodTick(ctx);
      /* Demonstrated playback, reported like any clip start (2026-12-31): the pop is real sound on the shared context, but as an oscillator sound it bypassed the transport's playBuffer choke point — the judge's heal feed — so a failed verdict never learned its commonest sound was working. On a RUNNING context the tick sounds by construction; a suspended context schedules silence and reports nothing. */
      if (deps.onSound) deps.onSound();
    }
    function tapPop() {
      /* On a running context the pop sounds at once.
       * While the context is still resuming — the
       * first-tap case, this tap being the unlocking
       * tap — the pop defers through the transport's
       * ONE wait (whenRunning, the first-tap rule in
       * counting-transport.js) instead of scheduling
       * the tick onto a suspended context as silence:
       * one pending pop stands for a whole burst, and
       * the door's stop / reset retires it through
       * retire(). */
      if (!deps.soundOn()) return;
      var ctx = transport.ensureCtx();
      if (!ctx) return;
      if (ctx.state === 'running') { soundPop(ctx); return; }
      if (popPending) return;
      popPending = true; var stamp = popStamp;
      transport.whenRunning().then(function (running) {
        popPending = false;
        if (!running || stamp !== popStamp || !deps.soundOn()) return;
        if (ctx.state === 'running') soundPop(ctx);
      });
    }
    return { tapPop: tapPop, retire: function () { popStamp++; } };
  }

  /* This subject's essential set for one encounter, as
   * the sound judge's probe (solve-sound-judge.js): both
   * number sprites (the chant's counted steps are sliced
   * from them) and the praise pair in the lead voice.
   * The name and prompt-sentence clips are warmed here
   * but deliberately NOT judged: their words are also
   * shown, and the door paces their silence. */
  function loadEssentialWith(transport, id, voiceA) {
    if (!transport.capable()) return Promise.resolve(false);
    return Promise.all([
      transport.loadSprites(),
      transport.loadPhrase(voiceA, 'praise-good'),
      transport.loadPhrase(voiceA, 'praise-right'),
      transport.loadPhrase(voiceA, 'shape-' + id),
      transport.loadPhrase(voiceA, 'tap-shape-' + id),
      transport.loadPhrase(voiceA, 'tap-the-name')
    ]).then(function (r) { return !!(r[0] && r[1] && r[2]); });
  }

  /* One canonical clip through the transport, or paced
   * silence when the clip is not on the device. Resolves
   * when the sound ends (or the pace elapses, or the
   * token moves on). */
  function playClipWith(transport, alive, token, voice, kind, onStart) {
    if (!alive(token)) return Promise.resolve();
    return transport.loadPhrase(voice, kind).then(function (buf) {
      if (!alive(token)) return null;
      if (buf) return transport.playBuffer(token, buf, onStart);
      return new Promise(function (resolve) {
        transport.later(resolve, 450);
      });
    });
  }

  /* One counted step: the canonical number sprite slice
   * for the value, or paced silence at its length. */
  function playStepWith(transport, alive, token, voice, value, onStart) {
    if (!alive(token)) return Promise.resolve();
    var buf = transport.slice(voice, value);
    if (buf) return transport.playBuffer(token, buf, onStart);
    return new Promise(function (resolve) {
      transport.later(resolve, transport.manifestMs(voice, value));
    });
  }

  /* The door's base, as its own factory: the dep
   * defaults, one transport instance over the Count
   * door's machinery, the narration hold, and the
   * tap pop every entry below is composed over. */
  function createDoorBase(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var transport = root.CountingVoices.transport({
      soundOn: soundOn,
      chantToken: getToken,
      onSound: deps.onSound || function () {},
      report: deps.report || function () {}
    });
    /* The narration hold: the shared module's one
     * instance for this door (narration-hold.js), its
     * bound read through this door's own knob. */
    var narration = root.NarrationHold.create({ boundMs: function () {
      return (root.ShapesVoices &&
        root.ShapesVoices.NARRATION_HOLD_BOUND_MS) ||
        NARRATION_HOLD_BOUND_MS;
    } });
    var pop = createTapPop({ transport: transport, soundOn: soundOn, onSound: deps.onSound || function () {} });
    return { soundOn: soundOn, getToken: getToken, transport: transport,
      narration: narration, pop: pop };
  }

  /* The name voice, as its own factory over a door's
   * pieces (the correctResponseWith pattern): the name
   * sounded once under both name entries, the wrong
   * submit's name, and the prompt sentence. door:
   * { transport, playClip, narration }. */
  function createNameVoice(door) {
    var transport = door.transport, narration = door.narration;

    /* The name, sounded once — one body under both name entries. */
    function playName(token, id, voice, done) {
      transport.ensureCtx();
      door.playClip(token, voice, 'shape-' + id, null)
        .then(function () { if (done) done(); });
    }

    /* The name, spoken once — the chips' exploration
     * voice and the settled board's revealed-name
     * answer. TAP-originated speech: while a narration
     * hold stands it yields at the door (settles at
     * once, sounds nothing, queues nothing); outside
     * the window it answers its tap, holding nothing. */
    function speakShapeName(token, id, voice, done) {
      if (narration.held()) { if (done) done(); return; }
      playName(token, id, voice, done);
    }

    /* The wrong submit's name — narration, not a tap:
     * it holds the voice while it sounds. */
    function speakSubmitName(token, id, voice, done) {
      var release = narration.hold();
      playName(token, id, voice, function () {
        release();
        if (done) done();
      });
    }

    /* The prompt sentence, spoken whole: the kind names
     * the clip (tap-shape-<id> / tap-the-name); done fires
     * when it has sounded (or its pace elapsed). The
     * sentence is a BEGIN through this door — the arrival
     * question, and Hear again's replay of it during Play
     * (the arrival/Sing contracts, 2027-01-01): a replay
     * landing while a narration holds SUPERSEDES it —
     * the transport stops (the audible cut: the held
     * narration's chain settles at its boundary) and the
     * hold's supersede duty releases the old hold exactly
     * once at the begin — never queued behind the bound,
     * never dropped, and never stacked under the replay. */
    function speakPromptSentence(token, kind, voice, done) {
      transport.stop();
      narration.supersede();
      transport.ensureCtx();
      door.playClip(token, voice, kind, null)
        .then(function () { if (done) done(); });
    }

    return { speakShapeName: speakShapeName, speakSubmitName: speakSubmitName,
      speakPromptSentence: speakPromptSentence };
  }

  function create(deps) {
    var base = createDoorBase(deps);
    var transport = base.transport, narration = base.narration, pop = base.pop;
    var soundOn = base.soundOn, getToken = base.getToken;

    function alive(token) { return token === getToken() && soundOn(); }

    /* The transport clips (module-level playClipWith /
     * playStepWith, over this door's transport + alive). */
    function playClip(token, voice, kind, onStart) {
      return playClipWith(transport, alive, token, voice, kind, onStart);
    }
    function playStep(token, voice, value, onStart) {
      return playStepWith(transport, alive, token, voice, value, onStart);
    }

    /* The name voice (module-level createNameVoice,
     * over this door's pieces): both name entries, the
     * wrong submit's name, and the prompt sentence. */
    var nameVoice = createNameVoice({ transport: transport, playClip: playClip, narration: narration });
    var speakShapeName = nameVoice.speakShapeName, speakSubmitName = nameVoice.speakSubmitName;
    var speakPromptSentence = nameVoice.speakPromptSentence;

    /* The chant (module-level chantWith, below): this
     * door's pieces, bundled once for it. */
    var chantDoor = { alive: alive, playClip: playClip,
      playStep: playStep, later: transport.later };
    function speakChant(token, id, voiceA, voiceB, cbs) {
      chantWith(chantDoor, token, id, voiceA, voiceB, cbs);
    }

    /* The one correct-answer response (module-level
     * correctResponseWith, over this door's pieces). */
    var responseDoor = { alive: alive, playClip: playClip,
      speakChant: speakChant, hold: narration.hold };
    function speakCorrectResponse(token, id, voiceA, voiceB, cbs) {
      correctResponseWith(responseDoor, token, id, voiceA, voiceB, cbs);
    }

    function loadEssential(id, voiceA) {
      return loadEssentialWith(transport, id, voiceA);
    }

    return {
      speakShapeName: speakShapeName,
      speakSubmitName: speakSubmitName,
      speakPromptSentence: speakPromptSentence,
      tapPop: pop.tapPop,
      speakChant: speakChant,
      speakCorrectResponse: speakCorrectResponse,
      loadEssential: loadEssential, audioClock: function () { return transport.audioClock(); },
      resetCtx: function () { pop.retire(); narration.releaseAll(); transport.resetCtx(); },
      stop: function () { pop.retire(); narration.releaseAll(); transport.stop(); },
      warm: function () { transport.warm(); },
      capable: function () { return transport.capable(); },
      spritesReady: function () { return transport.spritesReady(); },
      info: function () { return transport.info(); }
    };
  }

  root.ShapesVoices = { create: create,
    NARRATION_HOLD_BOUND_MS: NARRATION_HOLD_BOUND_MS };
})(typeof window === 'undefined' ? globalThis : window);
