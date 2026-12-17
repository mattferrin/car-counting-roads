#!/usr/bin/env python3
"""Synthesize whole-number counting clips 0..200 in two voices.

Whole-number speech (Matt, 2026-12-17): counting speaks the whole
quantities fluidly — "eighteen, twelve, nineteen, eleven" — not
tens/ones separately. The recorded voices never said whole numbers
and cannot be composed into them, so the numbers are synthesized
locally with Piper (open TTS) in two distinct opposite-gender
voices, matched for loudness and timing:

  * boy  (left/top operand)   en_US-ryan-high   (male)
  * girl (right/bottom)       en_US-lessac-high (female)

Each number is synthesized as one utterance (no intra-number seam)
at length_scale 0.85 (Piper's default pace made a spoken pair take
~2.6 s; 0.85 keeps counting fluid), silence-trimmed, RMS-normalized
to a shared target with a peak cap, given 5 ms edge fades, and
packed into ONE sprite per voice
(audio/<voice>/numbers-<md5[:8]>.mp3 — content-hashed filename, so
a regenerated sprite is never served stale against a new manifest)
with guard silence around every clip. The manifest's files map and
quest-clip-preload.js's ORDER are rewritten to the new names here.
counting-numbers.js carries the per-number [offset, duration]
manifest (seconds) the quests slice with WebAudio. Two binary files
total instead of 402 clips; sprites lazy-load (see quest JS) and
are never on the boot critical path.

Register contrast (measured, scripts/analyze-counting-numbers.py):
the raw voices sit close — median F0 ~176 Hz (ryan) vs ~192 Hz
(lessac), ratio 1.09 — too close to tell operands apart by ear.
The sprites are therefore pitch-shifted apart with ffmpeg
rubberband (duration preserved exactly): boy -4 semitones,
girl +3 semitones, for a target F0 ratio ~1.6 with matched
durations and RMS. Prosody: clips are neutral; continuation
(first voice, slight rise) vs closure (second voice, slight fall)
plus subtle stereo placement are applied at playback via
detune/panner, so one clip per number serves both roles.

Reproduce (models are NOT in the repo, ~115 MB each):
  python3 -m venv /tmp/piper-venv && /tmp/piper-venv/bin/pip install piper-tts
  # download en_US-ryan-high.onnx(.json) and en_US-lessac-high.onnx(.json)
  # from https://huggingface.co/rhasspy/piper-voices (en/en_US/...)
  /tmp/piper-venv/bin/python scripts/generate-counting-numbers.py --models DIR
Requires ffmpeg on PATH. Deterministic given the same models.
"""
import argparse
import glob
import hashlib
import re
import json
import math
import os
import statistics
import struct
import subprocess
import sys
import wave

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_NUMBER = 200
# (sprite name, Piper model, pitch shift in semitones)
VOICES = [
    ("boy", "en_US-ryan-high", -4),
    ("girl", "en_US-lessac-high", 3),
]
LENGTH_SCALE = 0.85
# Guard silence inside the sprite around each clip: absorbs MP3
# encoder priming/decoder shift so manifest slices never clip a word.
PRE_PAD_MS = 60
POST_PAD_MS = 90
# Manifest slice starts this far before the word and ends this far
# after it, inside the guard pads.
SLICE_PRE_MS = 25
SLICE_POST_MS = 45
TARGET_RMS = 0.16
PEAK_CAP = 0.92

ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven",
        "eight", "nine", "ten", "eleven", "twelve", "thirteen",
        "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
        "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty",
        "seventy", "eighty", "ninety"]


def number_word(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        rest = n % 10
        return TENS[n // 10] + ("-" + ONES[rest] if rest else "")
    tail = n % 100
    return ONES[n // 100] + " hundred" + (" " + number_word(tail) if tail else "")


def trim_and_normalize(samples, rate):
    """Trim leading/trailing near-silence, RMS-normalize, fade edges."""
    threshold = 0.012
    start = 0
    while start < len(samples) and abs(samples[start]) < threshold:
        start += 1
    end = len(samples)
    while end > start and abs(samples[end - 1]) < threshold:
        end -= 1
    # Keep a breath of the natural onset/offset.
    pad = int(rate * 0.015)
    start = max(0, start - pad)
    end = min(len(samples), end + pad)
    clip = samples[start:end]
    if not clip:
        raise ValueError("empty synthesis")
    rms = math.sqrt(sum(s * s for s in clip) / len(clip))
    peak = max(abs(s) for s in clip)
    gain = min(TARGET_RMS / rms if rms else 1.0, PEAK_CAP / peak if peak else 1.0)
    fade = max(1, int(rate * 0.005))
    out = []
    for i, s in enumerate(clip):
        g = gain
        if i < fade:
            g *= i / fade
        if i >= len(clip) - fade:
            g *= (len(clip) - i) / fade
        out.append(max(-1.0, min(1.0, s * g)))
    return out


def synthesize_voice(model_path):
    from piper import PiperVoice  # piper-tts; renamed piper_tts in 2.0
    from piper.config import SynthesisConfig

    voice = PiperVoice.load(model_path)
    config = SynthesisConfig(length_scale=LENGTH_SCALE)
    rate = voice.config.sample_rate
    clips = []
    for n in range(MAX_NUMBER + 1):
        samples = []
        for chunk in voice.synthesize(number_word(n), syn_config=config):
            raw = chunk.audio_int16_bytes
            ints = struct.unpack("<%dh" % (len(raw) // 2), raw)
            samples.extend(v / 32768.0 for v in ints)
        clips.append(trim_and_normalize(samples, rate))
        if n % 50 == 0:
            print("  %d/%d" % (n, MAX_NUMBER), flush=True)
    return rate, clips


def write_sprite(voice_name, rate, clips, semitones):
    pre = int(rate * PRE_PAD_MS / 1000)
    post = int(rate * POST_PAD_MS / 1000)
    sprite = []
    manifest = []
    for clip in clips:
        word_start = len(sprite) + pre
        sprite.extend([0.0] * pre)
        sprite.extend(clip)
        sprite.extend([0.0] * post)
        offset = (word_start - int(rate * SLICE_PRE_MS / 1000)) / rate
        duration = (len(clip) + int(rate * (SLICE_PRE_MS + SLICE_POST_MS) / 1000)) / rate
        manifest.append([round(offset, 4), round(duration, 4)])
    wav_path = os.path.join(REPO, "audio", voice_name, "numbers.wav")
    mp3_path = os.path.join(REPO, "audio", voice_name, "numbers-tmp.mp3")
    with wave.open(wav_path, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        frames = b"".join(
            struct.pack("<h", int(max(-1.0, min(1.0, s)) * 32767))
            for s in sprite)
        wav.writeframes(frames)
    # Pitch-shift the whole sprite apart (rubberband preserves
    # duration exactly, so manifest offsets stay valid), then encode.
    shifted_path = wav_path.replace(".wav", "-shifted.wav")
    pitch = 2 ** (semitones / 12.0)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", wav_path,
         "-af", "rubberband=pitch=%.9f" % pitch, shifted_path],
        check=True)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", shifted_path,
         "-codec:a", "libmp3lame", "-b:a", "48k", "-ac", "1",
         "-ar", str(rate), mp3_path],
        check=True)
    os.remove(wav_path)
    os.remove(shifted_path)
    # Content-hashed final name; drop any previous sprite.
    digest = hashlib.md5(open(mp3_path, "rb").read()).hexdigest()[:8]
    frag = "numbers-" + digest
    final_path = os.path.join(REPO, "audio", voice_name, frag + ".mp3")
    for stale in glob.glob(os.path.join(
            REPO, "audio", voice_name, "numbers*.mp3")):
        if stale != final_path:
            os.remove(stale)
    os.replace(mp3_path, final_path)
    mp3_path = final_path
    durations = [len(c) / rate for c in clips]
    print("%s: %d clips, word duration min %.2fs mean %.2fs max %.2fs, "
          "sprite %.1fs, %d bytes" % (
              voice_name, len(clips), min(durations),
              statistics.mean(durations), max(durations),
              len(sprite) / rate, os.path.getsize(mp3_path)))
    return manifest, frag


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", required=True,
                        help="directory holding the .onnx voice models")
    args = parser.parse_args()
    manifests = {}
    frags = {}
    for voice_name, model, semitones in VOICES:
        print("synthesizing %s (%s)" % (voice_name, model), flush=True)
        rate, clips = synthesize_voice(
            os.path.join(args.models, model + ".onnx"))
        manifests[voice_name], frags[voice_name] = write_sprite(
            voice_name, rate, clips, semitones)
    lines = [
        "/* Whole-number counting clips 0..200: per-voice sprite",
        " * manifest [offsetSeconds, durationSeconds] into the",
        " * content-hashed sprite named in files below",
        " * (audio/<voice>/numbers-<md5[:8]>.mp3), so a regenerated sprite",
        " * can never be served stale against a new manifest. Generated by",
        " * scripts/generate-counting-numbers.py (Piper voices",
        " * en_US-ryan-high / en_US-lessac-high); do not hand-edit. */",
        "(function (root, factory) {",
        "  if (typeof module !== 'undefined' && module.exports) module.exports = factory();",
        "  else root.CountingNumbers = factory();",
        "})(typeof self !== 'undefined' ? self : this, function () {",
        "  'use strict';",
        "  return {",
        "    max: %d," % MAX_NUMBER,
        "    files: { boy: '%s', girl: '%s' }," % (frags["boy"], frags["girl"]),
    ]
    for voice_name, _, _ in VOICES:
        entries = manifests[voice_name]
        lines.append("    %s: [" % voice_name)
        for i in range(0, len(entries), 6):
            chunk = entries[i:i + 6]
            lines.append("      " + ", ".join(
                "[%s,%s]" % (o, d) for o, d in chunk) +
                ("," if i + 6 < len(entries) else ""))
        lines.append("    ]" + ("," if voice_name == "boy" else ""))
    lines += ["  };", "});", ""]
    out = os.path.join(REPO, "counting-numbers.js")
    with open(out, "w") as fh:
        fh.write("\n".join(lines))
    print("wrote", out, os.path.getsize(out), "bytes")
    # Keep the early-fetch ORDER on the same hashed names.
    preload = os.path.join(REPO, "quest-clip-preload.js")
    src = open(preload).read()
    src = re.sub(r"\['boy', 'numbers[^']*'\]",
                 "['boy', '%s']" % frags["boy"], src)
    src = re.sub(r"\['girl', 'numbers[^']*'\]",
                 "['girl', '%s']" % frags["girl"], src)
    open(preload, "w").write(src)
    print("updated", preload)


if __name__ == "__main__":
    sys.exit(main())
