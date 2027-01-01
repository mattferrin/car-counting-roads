// Amendment run: the two-tier rates. Same stack and floor
// configuration as measure.mjs (web build, WASM, 1 thread).
// Attempt tier = post-gate transcript holds at least one
// real word (bracket tokens like [BLANK_AUDIO] / [Music]
// are the recognizer's non-speech labels and count EMPTY).
// Detection tier = Matt's token match for the clip's target.
import fs from 'node:fs';

const realRelease = process.release;
Object.defineProperty(process, 'release',
  { value: { ...realRelease, name: 'masked-for-wasm-spike' } });
const { pipeline, env } = await import(
  './node_modules/@huggingface/transformers/dist/transformers.js');
Object.defineProperty(process, 'release', { value: realRelease });
if (env.backends.onnx && env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.wasmPaths =
    new URL('./node_modules/@huggingface/transformers/dist/', import.meta.url).pathname;
}
env.remoteHost = 'http://127.0.0.1:8765/';

const GATE_MIN_SECONDS = 0.35, GATE_MIN_RMS = 0.01;
// [clip, target|null, class]
const clips = [
  ['cat', 'cat', 'clear'], ['cat-85', 'cat', 'clear'], ['cat-115', 'cat', 'clear'],
  ['cat-boy', 'cat', 'clear'], ['cat-girl', 'cat', 'clear'],
  ['mumble-cat', 'cat', 'mumble'], ['mumble-dog', 'dog', 'mumble'], ['mumble-sun', 'sun', 'mumble'],
  ['cats', 'cat', 'near'], ['cut', 'cat', 'near'], ['at', 'cat', 'near'],
  ['hum', null, 'nonword'], ['cough', null, 'nonword'], ['noise', null, 'nonword'],
  ['silence', null, 'empty'], ['babble', null, 'background'],
];

function loadClip(name) {
  const buf = fs.readFileSync(`clips/${name}.f32`);
  const a = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * a[i];
  return { audio: a, seconds: a.length / 16000, rms: Math.sqrt(sum / a.length) };
}
const words = (t) => t.toLowerCase().replace(/\[[^\]]*\]/g, ' ')
  .replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);

const asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { dtype: 'q8' });
for (const [name, target, cls] of clips) {
  const c = loadClip(name);
  const gated = c.seconds < GATE_MIN_SECONDS || c.rms < GATE_MIN_RMS;
  const out = await asr(c.audio);
  const toks = words(out.text);
  const attempt = !gated && toks.length > 0;
  const detected = target ? toks.includes(target) : false;
  console.log(JSON.stringify({
    clip: name, cls, gated, transcript: out.text.trim(),
    attempt, detected,
  }));
}
process.exit(0);
