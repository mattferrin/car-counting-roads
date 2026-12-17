#!/usr/bin/env python3
"""Extract standalone counting words (zero..ten) from the existing
recorded voices, for synchronized mathematical counting.

The original clips are two-word place-value phrases ("five tens").
No standalone number words were recorded except "zero", and the
original generation settings are not in the repo (the clips carry
only an "AI Generated" comment tag), so the counting words are cut
from the phrases the children already know instead of replacing
both voices:

  * zero      <- the existing zero.mp3, silence-trimmed
  * one..nine <- the first word of the cleanest ones/tens/hundreds
                 take for that digit in that voice
  * ten       <- the second word of tens-1 ("one ten")

Cut points were chosen from 10 ms RMS envelopes of each source:
the start is just before the word's first energy (quiet fricatives
like the s in "six" included), the end is in the silence or energy
valley between the two words, after the word's tail. Each derived
clip gets a 5 ms fade-in and 40 ms fade-out so no cut clicks, and
is encoded like the originals (24 kHz mono MP3, 64 kbps). Originals
are never modified; derived clips are new files (count-N.mp3), so
no cached clip bytes change meaning.

Reproduce:  python3 scripts/extract-counting-clips.py
Requires ffmpeg on PATH. Run from anywhere; paths are repo-relative.
"""
import os
import re
import subprocess
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (voice, count, source clip, start ms, end ms)
CUTS = [
    ("boy", 0, "zero", 170, 680),
    ("boy", 1, "ones-1", 170, 610),
    ("boy", 2, "tens-2", 170, 440),
    ("boy", 3, "tens-3", 180, 480),
    ("boy", 4, "tens-4", 180, 420),
    ("boy", 5, "tens-5", 170, 540),
    ("boy", 6, "ones-6", 170, 550),
    ("boy", 7, "tens-7", 170, 690),
    ("boy", 8, "tens-8", 170, 380),
    ("boy", 9, "tens-9", 180, 650),
    ("boy", 10, "tens-1", 890, 1250),
    ("girl", 0, "zero", 170, 560),
    ("girl", 1, "hundreds-1", 170, 430),
    ("girl", 2, "tens-2", 160, 430),
    ("girl", 3, "tens-3", 170, 580),
    ("girl", 4, "ones-4", 190, 540),
    ("girl", 5, "ones-5", 180, 480),
    ("girl", 6, "tens-6", 190, 660),
    ("girl", 7, "tens-7", 180, 580),
    ("girl", 8, "tens-8", 170, 360),
    ("girl", 9, "tens-9", 170, 660),
    ("girl", 10, "tens-1", 1230, 1590),
]


def extract(voice, count, source, start_ms, end_ms):
    src = os.path.join(REPO, "audio", voice, source + ".mp3")
    dst = os.path.join(REPO, "audio", voice, "count-%d.mp3" % count)
    duration = (end_ms - start_ms) / 1000.0
    fade_out_start = max(0.0, duration - 0.04)
    # Peak-normalize to -6 dB so quiet takes ("two", "eight") sit at
    # the same level as the rest of the count.
    probe = subprocess.run(
        ["ffmpeg", "-i", src, "-af",
         "atrim=start=%.3f:end=%.3f,volumedetect" % (start_ms / 1000.0, end_ms / 1000.0),
         "-f", "null", "-"], capture_output=True, text=True)
    match = re.search(r"max_volume: (-?[\d.]+) dB", probe.stderr)
    gain = -6.0 - float(match.group(1)) if match else 0.0
    af = (
        "atrim=start=%.3f:end=%.3f,asetpts=PTS-STARTPTS,volume=%.2fdB,"
        "afade=t=in:st=0:d=0.005,afade=t=out:st=%.3f:d=0.04"
        % (start_ms / 1000.0, end_ms / 1000.0, gain, fade_out_start)
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", src, "-af", af,
         "-ac", "1", "-ar", "24000", "-b:a", "64k",
         "-metadata", "comment=Derived from %s.mp3 by "
         "scripts/extract-counting-clips.py" % source, dst],
        check=True)
    return dst


def main():
    for voice, count, source, start_ms, end_ms in CUTS:
        dst = extract(voice, count, source, start_ms, end_ms)
        print("%s <- %s.mp3 %d-%dms" % (os.path.relpath(dst, REPO),
                                        source, start_ms, end_ms))
    return 0


if __name__ == "__main__":
    sys.exit(main())
