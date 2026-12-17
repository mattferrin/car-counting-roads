#!/usr/bin/env python3
"""Measure the counting sprites: duration, F0, RMS per voice.

Measurable proxies for the vocal-contrast requirement (two clearly
different voices, matched loudness/timing, clean onsets): slices
each sprite by the counting-numbers.js manifest and reports word
duration, median F0 (autocorrelation over voiced frames), and RMS,
overall and by number range. Ears remain the gate; these numbers
catch a register/loudness mismatch before anyone listens.

Usage: python3 scripts/analyze-counting-numbers.py
Requires ffmpeg and numpy.
"""
import json
import os
import statistics
import subprocess
import sys
import tempfile
import wave

import numpy as np

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def manifest():
    out = subprocess.run(
        ["node", "-e",
         "console.log(JSON.stringify(require(%s)))" %
         json.dumps(os.path.join(REPO, "counting-numbers"))],
        capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def decode(voice, frag, tmp):
    wav_path = os.path.join(tmp, voice + ".wav")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i",
         os.path.join(REPO, "audio", voice, frag + ".mp3"),
         "-ac", "1", "-ar", "22050", wav_path], check=True)
    with wave.open(wav_path) as wav:
        rate = wav.getframerate()
        frames = wav.readframes(wav.getnframes())
    return rate, np.frombuffer(frames, dtype="<i2").astype(float) / 32768.0


def f0_median(samples, rate):
    frame = int(rate * 0.04)
    hop = int(rate * 0.02)
    values = []
    for start in range(0, max(1, len(samples) - frame), hop):
        chunk = samples[start:start + frame].astype(float)
        chunk -= chunk.mean()
        if np.sqrt((chunk ** 2).mean()) < 0.02:
            continue
        corr = np.correlate(chunk, chunk, "full")[len(chunk) - 1:]
        if corr[0] <= 0:
            continue
        lo, hi = int(rate / 400), int(rate / 60)
        lag = lo + int(np.argmax(corr[lo:hi]))
        if corr[lag] / corr[0] > 0.45:
            values.append(rate / lag)
    return statistics.median(values) if values else float("nan")


def main():
    man = manifest()
    with tempfile.TemporaryDirectory() as tmp:
        for voice in ("boy", "girl"):
            rate, samples = decode(voice, man["files"][voice], tmp)
            durations, rms_values, f0_values = [], [], []
            for offset, duration in man[voice]:
                seg = samples[int(offset * rate):int((offset + duration) * rate)]
                durations.append(duration)
                rms_values.append(float(np.sqrt((seg ** 2).mean())))
                f0_values.append(f0_median(seg, rate))
            size = os.path.getsize(
                os.path.join(REPO, "audio", voice, man["files"][voice] + ".mp3"))
            print("%s: %d bytes, sprite %.1fs" % (voice, size, len(samples) / rate))
            for label, idx in [("all", range(201)), ("0-20", range(21)),
                               ("21-99", range(21, 100)),
                               ("100-200", range(100, 201))]:
                idx = list(idx)
                print("  %-7s duration mean %.3fs median %.3fs | "
                      "F0 median %.0f Hz | RMS mean %.3f" % (
                          label,
                          statistics.mean(durations[i] for i in idx),
                          statistics.median(durations[i] for i in idx),
                          statistics.median(f0_values[i] for i in idx),
                          statistics.mean(rms_values[i] for i in idx)))
            print("  F0 quartiles %s Hz, duration min %.2fs max %.2fs" % (
                [round(float(q)) for q in np.nanpercentile(f0_values, [25, 50, 75])],
                min(durations), max(durations)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
