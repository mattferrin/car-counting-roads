'use strict';
/* Shape Solve's speech door: the shapes subject's one
 * voice, composed over the SHARED counting transport
 * (CountingVoices.transport — the same machinery Count
 * Solve's door runs on; nothing here creates an audio
 * context, a buffer source, or a fetch of its own).
 *
 * Canonical-or-silent, exactly like every Solve door: the
 * shape's whole name is a canonical clip
 * (audio/<voice>/shape-<id>.mp3) or it is silence — paced,
 * so the chant's rhythm survives a missing clip, and never
 * a device voice. The chant's counted steps are the
 * canonical counting number sprites through the transport's
 * slice(), and the praise pair is the canonical praise
 * phrases — no new number or praise inventory exists.
 *
 * Serialising like every door: a new utterance supersedes
 * the sounding one (the token moves; the transport stops
 * its sources and settles its timers), and stop() ends
 * everything this door started. */
(function (root) {
  var Bank = root.ShapesBank || null;

  function create(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var token = 0;
    var transport = root.CountingVoices.transport({
      soundOn: soundOn,
      chantToken: function () { return token; }
    });

    function beginUtterance() {
      token++;
      transport.stop();
      return token;
    }
    function alive(t) { return t === token && soundOn(); }

    /* One canonical clip through the transport, or paced
     * silence when the clip is not on the device. Resolves
     * when the sound ends (or the pace elapses). */
    function playClip(t, voice, kind, onStart) {
      if (!alive(t)) return Promise.resolve();
      return transport.loadPhrase(voice, kind).then(function (buf) {
        if (!alive(t)) return null;
        if (buf) return transport.playBuffer(t, buf, onStart);
        return new Promise(function (resolve) {
          transport.later(resolve, 450);
        });
      });
    }

    /* One counted step: the canonical number sprite slice
     * for the value, or paced silence at the manifest's
     * length when the sprite is unavailable. */
    function playStep(t, voice, value, onStart) {
      if (!alive(t)) return Promise.resolve();
      var buf = transport.slice(voice, value);
      if (buf) return transport.playBuffer(t, buf, onStart);
      return new Promise(function (resolve) {
        transport.later(resolve, transport.manifestMs(voice, value));
      });
    }

    /* The name, spoken once — the wrong-pick and
     * exploration response. Unlocked: it answers the tap it
     * came from and holds nothing. */
    function speakShapeName(voice, id) {
      var t = beginUtterance();
      transport.ensureCtx();
      return playClip(t, voice, 'shape-' + id, null);
    }

    /* The whole → counted → whole chant for a shape,
     * tracing each counted step through onStep(stepIndex)
     * as its number sounds. */
    function speakChant(voice, id, cbs) {
      var shape = Bank && Bank.byId(id);
      var t = beginUtterance();
      transport.ensureCtx();
      cbs = cbs || {};
      if (!shape) { if (cbs.done) cbs.done(); return Promise.resolve(); }
      var steps = Bank.chantPlan(id);
      var chain = playClip(t, voice, 'shape-' + id, null);
      steps.forEach(function (step, i) {
        chain = chain.then(function () {
          if (!alive(t)) return null;
          return playStep(t, voice, step.value, function () {
            if (cbs.onStep) cbs.onStep(i);
          });
        });
      });
      chain = chain.then(function () {
        if (!alive(t)) return null;
        return playClip(t, voice, 'shape-' + id, null);
      });
      return chain.then(function () { if (cbs.done) cbs.done(); });
    }

    /* The one correct-answer response: praise (exclusive to
     * correct answers, the canonical pair), then the chant. */
    function speakCorrectResponse(voice, id, cbs) {
      var t = beginUtterance();
      transport.ensureCtx();
      cbs = cbs || {};
      if (cbs.begin) cbs.begin();
      return playClip(t, voice, 'praise-good', null).then(function () {
        if (!alive(t)) return null;
        return playClip(t, voice, 'praise-right', null);
      }).then(function () {
        if (!alive(t)) { if (cbs.done) cbs.done(); return null; }
        return speakChant(voice, id, cbs);
      });
    }

    return {
      speakShapeName: speakShapeName,
      speakChant: speakChant,
      speakCorrectResponse: speakCorrectResponse,
      beginUtterance: beginUtterance,
      stop: function () { token++; transport.stop(); },
      warm: function () { transport.warm(); },
      capable: function () { return transport.capable(); },
      spritesReady: function () { return transport.spritesReady(); },
      info: function () { return transport.info(); }
    };
  }

  root.ShapesVoices = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
