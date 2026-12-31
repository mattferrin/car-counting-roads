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
 * voice B, the name again in voice A. Every chain settles
 * its done exactly once — on completion, on a cut (the
 * token moved), and when no audio can sound at all — so
 * the shared commit contract (solve-party.js) can key the
 * celebration song off it. */
(function (root) {
  var Bank = root.ShapesBank || null;

  function create(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var transport = root.CountingVoices.transport({
      soundOn: soundOn,
      chantToken: getToken,
      onSound: deps.onSound || function () {},
      report: deps.report || function () {}
    });

    function alive(token) { return token === getToken() && soundOn(); }

    /* One canonical clip through the transport, or paced
     * silence when the clip is not on the device. Resolves
     * when the sound ends (or the pace elapses, or the
     * token moves on). */
    function playClip(token, voice, kind, onStart) {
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
     * for the value, or paced silence at the manifest's
     * length when the sprite is unavailable. */
    function playStep(token, voice, value, onStart) {
      if (!alive(token)) return Promise.resolve();
      var buf = transport.slice(voice, value);
      if (buf) return transport.playBuffer(token, buf, onStart);
      return new Promise(function (resolve) {
        transport.later(resolve, transport.manifestMs(voice, value));
      });
    }

    /* The name, spoken once — the prompt, the wrong-pick
     * response, and the name chips' exploration voice.
     * Unlocked: it answers the tap it came from and holds
     * nothing. done fires when the name has sounded (or
     * its pace has elapsed). */
    function speakShapeName(token, id, voice, done) {
      transport.ensureCtx();
      playClip(token, voice, 'shape-' + id, null)
        .then(function () { if (done) done(); });
    }

    /* The whole → counted → whole chant for a shape,
     * tracing each counted step through onStep(step) as
     * its number sounds. The counted steps are the plan's
     * step parts alone — the plan's whole parts are the
     * name clips this function itself frames the steps
     * with. (Found in the 2026-12-30 soft-lock diagnosis:
     * this called chantPlan(id) with the id STRING, where
     * the bank's plan takes the shape object, so the plan
     * came back with no steps at all and the counted
     * middle never sounded — the chain settled, but the
     * chant was silently missing its middle.) */
    function speakChant(token, id, voiceA, voiceB, cbs) {
      var shape = Bank && Bank.shape(id);
      cbs = cbs || {};
      if (!shape) { if (cbs.done) cbs.done(); return; }
      var steps = Bank.chantPlan(shape).filter(function (part) {
        return part.part === 'step';
      });
      var chain = playClip(token, voiceA, 'shape-' + id, null);
      steps.forEach(function (step) {
        chain = chain.then(function () {
          if (!alive(token)) return null;
          return playStep(token, voiceB, step.value, function () {
            if (cbs.onStep) cbs.onStep(step);
          });
        });
      });
      chain = chain.then(function () {
        if (!alive(token)) return null;
        return playClip(token, voiceA, 'shape-' + id, null);
      });
      chain.then(function () { if (cbs.done) cbs.done(); });
    }

    /* The one correct-answer response: praise (exclusive
     * to correct answers, the canonical pair), then the
     * chant. cbs.done settles the chain for the commit
     * contract. */
    function speakCorrectResponse(token, id, voiceA, voiceB, cbs) {
      cbs = cbs || {};
      if (cbs.begin) cbs.begin();
      playClip(token, voiceA, 'praise-good', null).then(function () {
        if (!alive(token)) return null;
        return playClip(token, voiceA, 'praise-right', null);
      }).then(function () {
        if (!alive(token)) { if (cbs.done) cbs.done(); return; }
        speakChant(token, id, voiceA, voiceB, cbs);
      });
    }

    function loadEssential(id, voiceA) {
    /* This subject's essential set for one encounter, as
     * the sound judge's probe (solve-sound-judge.js): both
     * number sprites (the chant's counted steps are sliced
     * from them) and the praise pair in the lead voice.
     * The shape's NAME clip is warmed here but deliberately
     * NOT judged: no name-clip files exist in the tree yet,
     * so the name's absence is this subject's declared
     * canonical-or-silent state — the name is also shown,
     * and the door paces its silence — not a load failure.
     * When the clips land they ride this same cache; a
     * subject that wants them judged declares so here. */
      if (!transport.capable()) return Promise.resolve(false);
      return Promise.all([
        transport.loadSprites(),
        transport.loadPhrase(voiceA, 'praise-good'),
        transport.loadPhrase(voiceA, 'praise-right'),
        transport.loadPhrase(voiceA, 'shape-' + id)
      ]).then(function (r) { return !!(r[0] && r[1] && r[2]); });
    }

    return {
      speakShapeName: speakShapeName,
      speakChant: speakChant,
      speakCorrectResponse: speakCorrectResponse,
      loadEssential: loadEssential,
      resetCtx: function () { transport.resetCtx(); },
      stop: function () { transport.stop(); },
      warm: function () { transport.warm(); },
      capable: function () { return transport.capable(); },
      spritesReady: function () { return transport.spritesReady(); },
      info: function () { return transport.info(); }
    };
  }

  root.ShapesVoices = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
