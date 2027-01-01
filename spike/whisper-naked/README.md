# Spike: real speech recognition for the naked word

Matt's ruling (2027-01-01, via the VCR chat): the parent-judged
"Say it" page is not good enough — the naked word needs REAL
in-browser speech recognition or it doesn't ship. This spike
measures the one candidate route: Whisper in the browser via
transformers.js / ONNX Runtime Web (WASM), fully on-device.
The Web Speech API is disqualified on its face (audio ships to
Apple/Google servers, absent in Firefox/Silk, poor with
children's voices) and was not tested.

Research code only: this branch never enters the merge train.
`index.html` is the device-test page (lazy model load, mic,
gate, matcher). The numbers below come from `measure.mjs`
(kept with the spike's working files): the library's WEB
build (the bundle a browser loads), WASM backend, one thread,
pinned to one core of an AMD EPYC server CPU — a best-case
proxy for the floor, NOT a Fire tablet. Read the latency
section with that deflator in mind.

## 1. Model size, first load, cache

whisper-tiny.en, quantized (q8) — the files transformers.js
actually fetches:

- encoder_model_quantized.onnx — 10,124,913 B
- decoder_model_merged_quantized.onnx — 30,727,382 B
- tokenizer.json — 2,128,494 B; configs ~5 KB
- **Total ≈ 43.0 MB** (fp32 would be ~151 MB; quantization is
  not optional). The ORT WASM binary adds 22.8 MB uncompressed
  (~6 MB gzipped) of runtime, shared with any future model.
- Next model up, whisper-base.en q8: ~79 MB total.

First load = download (network-bound: ~35 s at 10 Mbps,
~7 s at 50 Mbps, arithmetic) + init measured at 8.2 s cold /
6.9 s warm on the single server core (a tablet core is
slower). In the browser, transformers.js caches model files
in Cache Storage (`transformers-cache`), so the download is
one-time per device; the init cost repeats per visit.
LAZY-LOAD CONTRACT: the model is fetched and built only when
a naked-word encounter is dealt (the spike page loads it on
the Listen path, never at page open in the design) — nothing
touches the app's critical path.

## 2. Latency per utterance (the make-or-break number)

30 inferences over 11 clips, steady state **2.58–2.86 s each**
(first call after load 9.4 s — warm-up). Cost is flat: Whisper
pads every clip to a 30 s mel window, so a 0.6 s word costs
what a 2.5 s phrase costs. Hardware honesty: one thread, one
EPYC server core. A Fire tablet's Cortex-A53/A73-class core
runs this WASM roughly 2.5–4× slower per thread, putting a
verdict at an estimated **~7–12 s on the floor**. The one
untested lever: threaded WASM needs cross-origin isolation
(COOP/COEP) — with 4 threads the tablet number could fall to
~3–5 s, but isolation on this app's hosting and in Silk is
unverified, and this spike did not prove it on a device.

## 3. Short-clip behaviour (adult TTS voice probes)

Gate (before the recognizer): reject < 0.35 s or RMS < 0.01.

- silence (0.8 s) → recognizer alone says **"you"** (the
  classic hallucination); the gate rejects it (RMS 0).
- white-noise burst (0.3 s) → "[BLANK_AUDIO]"; gate rejects
  on duration.
- cough-like burst (0.75 s, synthetic) → "[Music]"; passes
  the gate, costs one inference, cannot match a word target.
  Safe failure.
- target "cat" → "Cat?" ✓; "dog" → "Dog?", "sun" → "Sun.",
  "banana" → "banana." — all clean, no false matches.

## 4. The matching layer

Matt's rule: the target appearing as a word in the recognized
series (case-insensitive) counts. Measured against target CAT:

- "the cat is here" → "The cat is here." → PASS ✓
- "cats" → "cats?" → token rule: NO; substring rule: yes.
  This is THE acceptance-set decision: a child who says the
  word with a plural slip is arguably right; biased-to-accept
  argues for counting it. Deliberately left for Matt.
- "cut" → "Cut." → no match ✓ (correctly rejected).
- "at" → "ads" — short function words are unstable in the
  recognizer itself; no matcher can accept a word the
  transcript never contains. The bank's targets are content
  CVC words (cat/dog/sun/pig…), which transcribed cleanly.

A false "no" to a child who said it right is the worst
outcome; every measured failure mode above fails SAFE (no
match) except transcript misses like "at"→"ads".

## 5. Browser matrix (honest)

- Desktop Chrome: everything works, incl. WebGPU (out of
  scope — floor rules are WASM-only).
- iOS Safari: getUserMedia ✓ (HTTPS + gesture), WASM +
  SIMD ✓ (16.4+), Cache Storage ✓. 43 MB one-time fetch on
  a phone is heavy but survivable.
- Silk on Fire: Chromium-based, WASM ✓ in principle;
  getUserMedia in Silk is the historical weak spot and is
  UNVERIFIED, and the CPU is the floor problem of section 2.
  A device round on the actual tablet is the only proof.
- Where it cannot run: the design consequence (wiring is
  out of scope here) is that the naked encounter is simply
  not dealt — the rotation skips stage-5 reads — rather
  than dealing a parent-judged page. Per Matt: the page
  waits or goes; it does not ship judged.

## Amendment (Matt's two-tier design, measured the same day)

Matt reframed the response: make it FUN to say the word. The
recognizer can never fail a child — ATTEMPT tier (any genuine
vocal attempt that transcribes into something → warm response,
move on happily) and DETECTION tier (target word detected →
the full celebration, a bonus). Only an empty transcript gets
a gentle "didn't hear you". The rates that now matter
(`measure2.mjs`, same stack; attempt = post-gate transcript
holding at least one real word — bracket labels like
[BLANK_AUDIO]/[Music] count EMPTY, they are non-speech
labels, not words):

- Clear target (CAT ×5: three speeds, both app voices):
  attempt 5/5, **detected 5/5**.
- Mumbled attempts (low-passed, quieted cat/dog/sun):
  attempt 2/3, transcripts held the target 3/3. The miss is
  a GATE calibration finding: mumble-cat transcribed as
  "Cat." but its RMS fell under the 0.01 energy floor, so
  the gate would have turned a real, correct attempt away.
  A shipped gate needs gain normalization before it (or a
  lower floor) — a quiet child is exactly who must not be
  gated out.
- Near-words (cats / cut / at): attempt 3/3 — under the
  two-tier design these are warm successes, never failures;
  detection 0/3, as the catalogue in section 4 describes.
- The empty boundary: silence → gated (the raw "you"
  hallucination never reaches the tiers; the gate is
  load-bearing). Noise burst → gated. Cough → "[Music]" =
  empty tier (a gentle retry — a cough is a vocal act but
  not speech; naming it, not hiding it). Hum →
  "[MUSIC PLAYING]" = empty tier likewise.
- Background babble (two overlapped adult sentences, low
  gain) → "Let weather go to the park. Nice today." =
  ATTEMPT. The recognizer cannot tell WHO spoke; in the
  real flow the mic window is short and encounter-bound,
  but a TV or a parent talking inside it reads as an
  attempt. Inherent to the design — and mostly harmless,
  since the attempt tier is deliberately generous and the
  celebration still requires the target word.

## Verdict

Size ✓ (43 MB, lazy, cached), privacy ✓ (nothing leaves the
device), accuracy on adult probes ✓, failure modes safe.
**Latency on the floor is the probable killer as specced**:
~2.7 s on a fast server core extrapolates to ~7–12 s on a
Fire-class core, single-threaded. The feature lives or dies
on the untested lever — threaded WASM under cross-origin
isolation, measured on the actual tablet. Child-voice
accuracy is likewise ultimately the kids' test, not this
spike's.
