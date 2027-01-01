// Whisper-tiny.en in-browser feasibility spike — Node harness
// driving the SAME stack the browser page would use:
// @huggingface/transformers (transformers.js) on
// onnxruntime-web's WASM backend (onnxruntime-node removed
// from node_modules so the WASM path is the only one),
// single WASM thread, no proxy worker. Run pinned to one
// core (taskset -c 0) as the floor-CPU proxy.
// Make transformers.js take its WEB branch: it detects
// Node via process.release.name === 'node' and would then
// drive onnxruntime-node (native). Mask the name across
// the import and the library runs exactly what a browser
// runs — onnxruntime-web's WASM backend, 'wasm' device.
import fs from 'node:fs';

const realRelease = process.release;
Object.defineProperty(process, 'release',
  { value: { ...realRelease, name: 'masked-for-wasm-spike' } });
// The package's WEB build by path — the bundle a browser
// loads, with onnxruntime-web inside it.
const { pipeline, env } = await import(
  './node_modules/@huggingface/transformers/dist/transformers.js');
Object.defineProperty(process, 'release', { value: realRelease });

// The floor configuration, through the library's own
// browser config surface once the backend has populated
// it: WASM, ONE thread, no proxy worker, wasm binaries
// from the local package (never a CDN fetch in the
// measurement path). Note the library itself forces
// numThreads=1 whenever crossOriginIsolated is undefined,
// as it is here and on any non-isolated page.
if (env.backends.onnx && env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.wasmPaths =
    new URL('./node_modules/@huggingface/transformers/dist/', import.meta.url).pathname;
  console.log('WASM_CONFIGURED threads=1 local-paths');
} else {
  console.log('WASM_CONFIG_DEFERRED backends.onnx not yet populated');
}

// Model files come from a local static server (the direct
// hub fetch timed out through this VM's network); the byte
// counts and load behaviour are the hub files' own.
env.remoteHost = 'http://127.0.0.1:8765/';

const TARGET = 'cat';
const clips = ['cat', 'cats', 'cut', 'at', 'dog', 'sun', 'banana',
  'phrase-cat', 'silence', 'noise', 'cough'];

function loadClip(name) {
  const buf = fs.readFileSync(`clips/${name}.f32`);
  const a = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * a[i];
  return { audio: a, seconds: a.length / 16000, rms: Math.sqrt(sum / a.length) };
}

// The spike's gate: too short or too quiet never reaches
// the recognizer (Whisper invents text on silence).
const GATE_MIN_SECONDS = 0.35;
const GATE_MIN_RMS = 0.01;
const gated = (c) => c.seconds < GATE_MIN_SECONDS || c.rms < GATE_MIN_RMS;

// Matt's matching rule, two readings, reported separately:
// (a) token: the target appears as a whole recognized word;
// (b) substring: the normalized transcript contains it.
function verdicts(text) {
  const norm = text.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = norm.split(' ').filter(Boolean);
  return { norm, token: tokens.includes(TARGET), substring: norm.includes(TARGET) };
}

const t0 = performance.now();
const asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { dtype: 'q8' });
console.log(`LOAD_MS ${(performance.now() - t0).toFixed(0)}`);

for (const name of clips) {
  const c = loadClip(name);
  const times = [];
  let text = '';
  for (let r = 0; r < 3; r++) {
    const s = performance.now();
    const out = await asr(c.audio);
    times.push(performance.now() - s);
    text = out.text;
  }
  const v = verdicts(text);
  console.log(JSON.stringify({
    clip: name, seconds: +c.seconds.toFixed(2), rms: +c.rms.toFixed(4),
    gated: gated(c), ms: times.map((t) => Math.round(t)),
    transcript: text.trim(), norm: v.norm,
    match_token: v.token, match_substring: v.substring,
  }));
}
process.exit(0);
