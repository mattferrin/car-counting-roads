#!/usr/bin/env python3
"""Generate whole-number counting sprites 0..200 in the approved Q1 voices.

Matt approved Q1 (2026-12-17) after listening to paired samples:
  * boy  (left/top operand)    avocado_v2:qvd_02430
        "Amiable Oak" — gentle deep masculine
  * girl (right/bottom operand) avocado_v2:qvd_01406
        "Nurturing Meadow" — gentle feminine
Parents hear these repeatedly: pleasant/soothing, clearly separate
counting patterns, no brightness/loudness excess. The earlier Piper
voices (pitch-shifted apart) were retired for counting — the shifted
voice was hard to understand and both irritated on repetition.

Approved sample: Q1-gentle-E1tempo — fixed beat grid, pair period
2.0 s, girl offbeat +0.85 s, pitch contour 0.7 semitone/step by
direction (increasing ascends, decreasing descends), pan boy 0.3 /
girl 0.7, loudnorm I=-18 TP=-3, silence-trimmed. Contour and pan are
applied at playback (detune/panner in the quest controllers and
counting-presentation.js), so NO pitch shift is baked into these
sprites: one clip per number serves both directions.

Each number is one utterance, spelled as words, synthesized with
  /opt/hatch/bin/tts speak --voice <id> --output <path> --text-stdin
(output paths resolve under ~/workspace), silence-trimmed,
loudnorm I=-18 TP=-3, packed into ONE content-hashed sprite per
voice (audio/<voice>/numbers-<md5[:8]>.mp3) with guard silence
around every clip. counting-numbers.js carries the per-number
[offset, duration] manifest; quest-clip-preload.js ORDER is
rewritten to match. Fixed catalog voices = continuity: future
phrases can be generated in the same pair.

Usage:
  python3 scripts/generate-counting-numbers.py [--clips DIR] [--generate]
  --clips DIR   directory holding boy/<n>.mp3 and girl/<n>.mp3
                (default ~/workspace/q1-numbers)
  --generate    synthesize any missing clips first (8-way parallel)
Requires ffmpeg/ffprobe on PATH.
"""
import argparse
import hashlib
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_NUMBER = 200
VOICES = {
    "boy": "avocado_v2:qvd_02430",   # Amiable Oak, gentle deep masculine
    "girl": "avocado_v2:qvd_01406",  # Nurturing Meadow, gentle feminine
}
PRE_PAD = 0.060    # guard silence before each clip in the sprite
POST_PAD = 0.090   # guard silence after each clip
SLICE_PRE = 0.025  # manifest slice starts this far before the word
SLICE_POST = 0.045

ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven",
        "eight", "nine", "ten", "eleven", "twelve", "thirteen",
        "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
        "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty",
        "seventy", "eighty", "ninety"]


def words(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ((" " + ONES[n % 10]) if n % 10 else "")
    return ONES[n // 100] + " hundred" + \
        ((" " + words(n % 100)) if n % 100 else "")


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, **kw)


def generate_missing(clips_dir):
    jobs = []
    for kind in VOICES:
        os.makedirs(os.path.join(clips_dir, kind), exist_ok=True)
        for n in range(MAX_NUMBER + 1):
            path = os.path.join(clips_dir, kind, f"{n}.mp3")
            if not (os.path.exists(path) and os.path.getsize(path) > 5000):
                jobs.append((kind, n))

    def job(args):
        kind, n = args
        rel = os.path.relpath(
            os.path.join(clips_dir, kind, f"{n}.mp3"),
            os.path.expanduser("~/workspace"))
        for _ in range(3):
            subprocess.run(
                ["/opt/hatch/bin/tts", "speak", "--voice", VOICES[kind],
                 "--output", rel, "--text-stdin"],
                input=words(n).encode(), capture_output=True, timeout=180)
            path = os.path.join(clips_dir, kind, f"{n}.mp3")
            if os.path.exists(path) and os.path.getsize(path) > 5000:
                return None
        return (kind, n)

    with ThreadPoolExecutor(8) as ex:
        fails = [r for r in ex.map(job, jobs) if r]
    if fails:
        sys.exit(f"generation failed for {fails}")


def duration(path):
    out = run(["ffprobe", "-v", "error", "-show_entries",
               "format=duration", "-of", "csv=p=0", path]).stdout
    return float(out)


def mean_volume_db(path):
    r = subprocess.run(
        ["ffmpeg", "-i", path, "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True)
    m = re.search(r"mean_volume: (-?[\d.]+) dB", r.stderr)
    return float(m.group(1)) if m else -99.0


def pack(kind, clips_dir, work_dir):
    """Trim + loudnorm each clip, concat with guard silence, encode."""
    os.makedirs(work_dir, exist_ok=True)
    entries = []
    parts = []
    cursor = 0.0
    for n in range(MAX_NUMBER + 1):
        src = os.path.join(clips_dir, kind, f"{n}.mp3")
        if not os.path.exists(src):
            sys.exit(f"missing clip {src} (run with --generate)")
        trimmed = os.path.join(work_dir, f"{kind}-{n}.wav")
        # Trim to actual speech bounds via silencedetect: TTS clips
        # carry ~60ms head and ~140ms tail silence, and silenceremove
        # alone leaves most of it, which would overrun the +0.85s
        # offbeat. Keep 20ms of air each side.
        det = subprocess.run(
            ["ffmpeg", "-i", src, "-af", "silencedetect=noise=-35dB:d=0.05",
             "-f", "null", "-"], capture_output=True, text=True).stderr
        starts = [float(x) for x in
                  re.findall(r"silence_start: ([\d.]+)", det)]
        ends = [float(x) for x in
                re.findall(r"silence_end: ([\d.]+)", det)]
        total = duration(src)
        begin = ends[0] if ends and starts and starts[0] == 0 else 0.0
        finish = starts[-1] if starts and starts[-1] > begin else total
        begin = max(0.0, begin - 0.02)
        finish = min(total, finish + 0.02)
        run(["ffmpeg", "-y", "-i", src, "-af",
             f"atrim=start={begin:.3f}:end={finish:.3f},asetpts=PTS-STARTPTS,"
             "loudnorm=I=-18:TP=-3,afade=t=in:d=0.005",
             "-ar", "24000", "-ac", "1", trimmed])
        dur = duration(trimmed)
        if dur < 0.15 or dur > 2.5:
            sys.exit(f"{kind} {n}: implausible duration {dur}")
        if mean_volume_db(trimmed) < -45:
            sys.exit(f"{kind} {n}: clip is silent")
        entries.append((cursor + PRE_PAD - SLICE_PRE,
                        dur + SLICE_PRE + SLICE_POST))
        parts.append((trimmed, PRE_PAD, POST_PAD))
        cursor += PRE_PAD + dur + POST_PAD
    # Concat with guard silence via filter graph.
    inputs, filters, labels = [], [], []
    idx = 0
    for path, pre, post in parts:
        for pad in (pre,):
            inputs += ["-f", "lavfi", "-t", str(pad),
                       "-i", "anullsrc=r=24000:cl=mono"]
            filters.append(f"[{idx}]anull[a{idx}]")
            labels.append(f"[a{idx}]")
            idx += 1
        inputs += ["-i", path]
        filters.append(f"[{idx}]anull[a{idx}]")
        labels.append(f"[a{idx}]")
        idx += 1
        inputs += ["-f", "lavfi", "-t", str(post),
                   "-i", "anullsrc=r=24000:cl=mono"]
        filters.append(f"[{idx}]anull[a{idx}]")
        labels.append(f"[a{idx}]")
        idx += 1
    fc = ";".join(filters) + ";" + "".join(labels) + \
        f"concat=n={len(labels)}:v=0:a=1[out]"
    sprite = os.path.join(work_dir, f"{kind}-sprite.mp3")
    run(["ffmpeg", "-y"] + inputs +
        ["-filter_complex", fc, "-map", "[out]",
         "-codec:a", "libmp3lame", "-b:a", "48k", sprite])
    digest = hashlib.md5(open(sprite, "rb").read()).hexdigest()[:8]
    name = f"numbers-{digest}"
    dest = os.path.join(REPO, "audio", kind, name + ".mp3")
    with open(sprite, "rb") as f, open(dest, "wb") as g:
        g.write(f.read())
    print(f"{kind}: {dest} ({os.path.getsize(dest)} bytes, "
          f"{cursor:.1f}s, 201 numbers)")
    return name, entries


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--clips", default=os.path.expanduser("~/workspace/q1-numbers"))
    ap.add_argument("--generate", action="store_true")
    args = ap.parse_args()
    if args.generate:
        generate_missing(args.clips)
    work = "/tmp/q1-sprite-work"
    files, manifests = {}, {}
    for kind in VOICES:
        files[kind], manifests[kind] = pack(kind, args.clips, work)
    lines = [
        "/* Whole-number counting clips 0..200: per-voice sprite",
        " * manifest [offsetSeconds, durationSeconds] into the",
        " * content-hashed sprite named in files below",
        " * (audio/<voice>/numbers-<md5[:8]>.mp3), so a regenerated sprite",
        " * can never be served stale against a new manifest. Generated by",
        " * scripts/generate-counting-numbers.py (approved Q1 voices",
        " * avocado_v2:qvd_02430 / avocado_v2:qvd_01406); do not hand-edit. */",
        "(function (root, factory) {",
        "  if (typeof module !== 'undefined' && module.exports) module.exports = factory();",
        "  else root.CountingNumbers = factory();",
        "})(typeof self !== 'undefined' ? self : this, function () {",
        "  'use strict';",
        "  return {",
        "    max: 200,",
        f"    files: {{ boy: '{files['boy']}', girl: '{files['girl']}' }},",
    ]
    for kind in VOICES:
        lines.append(f"    {kind}: [")
        entries = manifests[kind]
        for i in range(0, len(entries), 6):
            chunk = entries[i:i + 6]
            lines.append("      " + ", ".join(
                f"[{o:.4f},{d:.4f}]" for o, d in chunk) + ",")
        lines.append("    ],")
    lines += ["  };", "});", ""]
    with open(os.path.join(REPO, "counting-numbers.js"), "w") as f:
        f.write("\n".join(lines))
    preload = os.path.join(REPO, "quest-clip-preload.js")
    text = open(preload).read()
    text = re.sub(r"\['boy', 'numbers-[0-9a-f]{8}'\]",
                  f"['boy', '{files['boy']}']", text)
    text = re.sub(r"\['girl', 'numbers-[0-9a-f]{8}'\]",
                  f"['girl', '{files['girl']}']", text)
    open(preload, "w").write(text)
    print("manifest + preload updated:", files)


if __name__ == "__main__":
    main()
