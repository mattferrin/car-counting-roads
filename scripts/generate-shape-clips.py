#!/usr/bin/env python3
"""Generate Shape Solve SHAPE-NAME clips — the nine Stage 1
shape names in the approved Q1 voices, VERIFIED with
Whisper before they may ship.

Why: Shape Solve shipped (2026-12-30) canonical-or-silent
with its name clips ungenerated — no clip pipeline had
been run for them — so every shape name on the page was
paced silence even with sound working: a choice tap, a
wrong submit and the chant's name steps all attempted the
name and produced nothing. Matt's hearing-never-ends rule
(2026-12-30, the same day: every option speaks its name on
every tap — before submit, at submit, and after it is
spent) is inaudible until the clips exist. This script is
the word clips' door (scripts/generate-word-clips.py)
carried over unchanged: the same two canonical voices
(boy avocado_v2:qvd_02430 / girl avocado_v2:qvd_01406,
approved 2026-12-17 for counting), the same processing
(silence-trim, loudnorm I=-18 TP=-3, 24 kHz mono), the
same whole-word Whisper gate — never a device substitute.

Per shape, per voice, ONE clip:
  shape-<id>.mp3    the shape's name, said as a word.
The page resolves it by the counting transport's phrase
path (audio/<voice>/shape-<id>.mp3, counting-voices.js's
loadPhrase) — phrases carry no manifest, so installing the
file IS the registration, exactly like the praise phrases.

VERIFICATION GATE (the word script's, verbatim in
spirit): every processed clip is transcribed with the
local faster-whisper small.en and must pass:
  * the transcript, lowercased and punctuation-stripped,
    IS the shape's name — nothing more, nothing else;
  * the duration is plausible for one spoken word
    (0.15–2.0 s, the word script's whole-word window).
A failed clip is regenerated with the next variant
(speed, then the rescue pass's punctuation variants) up
to 3 attempts plus rescue; a name that still fails in
either voice is FLAGGED in the report and NOT installed —
a shape counts only when BOTH voices passed it, so a lone
passing take never ships (the word manifest's rule) and
the shape's name stays paced silence, honestly.

The run is RESUMABLE: transcripts are checkpointed to
<work>/transcripts.jsonl and judgments to
<work>/verification-partial.json as they land, and attempt
files already in <work>/staging are reused.

Run with the Whisper venv python (faster-whisper lives
there):
  ~/.venvs/nw/bin/python scripts/generate-shape-clips.py [--work DIR]
Requires /opt/hatch/bin/tts and ffmpeg/ffprobe on PATH.
"""
import argparse
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICES = {
    "boy": "avocado_v2:qvd_02430",   # Amiable Oak, gentle deep masculine
    "girl": "avocado_v2:qvd_01406",  # Nurturing Meadow, gentle feminine
}

# The Stage 1 bank (shapes-bank.js): id -> the spoken name.
SHAPES = [
    ("circle", "circle"), ("square", "square"),
    ("triangle", "triangle"), ("rectangle", "rectangle"),
    ("oval", "oval"), ("diamond", "diamond"),
    ("heart", "heart"), ("star", "star"),
    ("pentagon", "pentagon"),
]


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, **kw)


def duration(path):
    out = run(["ffprobe", "-v", "error", "-show_entries",
               "format=duration", "-of", "csv=p=0", path]).stdout
    return float(out)


def synthesize(text, voice_id, speed, rel_out):
    """One TTS call; rel_out resolves under ~/workspace."""
    for _ in range(3):
        subprocess.run(
            ["/opt/hatch/bin/tts", "speak", "--voice", voice_id,
             "--speed", str(speed), "--output", rel_out, "--text-stdin"],
            input=text.encode(), capture_output=True, timeout=180)
        path = os.path.expanduser(os.path.join("~/workspace", rel_out))
        if os.path.exists(path) and os.path.getsize(path) > 2000:
            return path
    return None


def process(src, dest):
    """Silence-trim (20 ms of air kept) + loudnorm, 24 kHz mono
    mp3 — the counting clips' exact processing."""
    det = subprocess.run(
        ["ffmpeg", "-i", src, "-af", "silencedetect=noise=-35dB:d=0.05",
         "-f", "null", "-"], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", det)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", det)]
    total = duration(src)
    begin = ends[0] if ends and starts and starts[0] == 0 else 0.0
    finish = starts[-1] if starts and starts[-1] > begin else total
    begin = max(0.0, begin - 0.02)
    finish = min(total, finish + 0.02)
    run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af",
         f"atrim=start={begin:.3f}:end={finish:.3f},asetpts=PTS-STARTPTS,"
         "loudnorm=I=-18:TP=-3,afade=t=in:d=0.005",
         "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame",
         "-b:a", "48k", dest])
    return duration(dest)


# ---------------- Whisper verification ----------------

_model = None
_transcript_cache = {}
_transcript_log = None


def _load_transcript_cache(work):
    global _transcript_log
    path = os.path.join(work, "transcripts.jsonl")
    if os.path.exists(path):
        with open(path) as f:
            for line in f:
                try:
                    row = json.loads(line)
                    _transcript_cache[row["file"]] = row["transcript"]
                except Exception:
                    pass
    _transcript_log = open(path, "a")


def transcribe(path):
    key = os.path.basename(path)
    if key in _transcript_cache:
        return _transcript_cache[key]
    global _model
    if _model is None:
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        from faster_whisper import WhisperModel
        _model = WhisperModel("small.en", device="cpu",
                              compute_type="int8")
    import numpy as np
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "f32le",
         "-ac", "1", "-ar", "16000", "-"],
        check=True, capture_output=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32)
    segs, _info = _model.transcribe(
        audio, language="en", beam_size=1, vad_filter=False,
        condition_on_previous_text=False, without_timestamps=True)
    text = " ".join(s.text.strip() for s in segs).strip()
    _transcript_cache[key] = text
    if _transcript_log:
        _transcript_log.write(json.dumps(
            {"file": key, "transcript": text}) + "\n")
        _transcript_log.flush()
        os.fsync(_transcript_log.fileno())
    return text


def norm_tokens(text):
    text = text.lower().replace("-", " ")
    text = re.sub(r"[^a-z ]", " ", text)
    return [t for t in text.split() if t]


def check_word(word, transcript):
    heard = " ".join(norm_tokens(transcript))
    if heard == word:
        return True, "transcript %r is the word" % (transcript,)
    return (False,
            "transcript %r != word %r" % (transcript, word))


def judge(word, transcript, dur):
    ok, why = check_word(word, transcript)
    if not (0.15 <= dur <= 2.0):
        ok, why = False, "implausible duration %.2fs" % dur
    return ok, why


# ---------------- attempts ----------------

def whole_attempts(word):
    return [(word, 100), (word, 95), (word, 108)]


def rescue_attempts(word):
    return [(word + ".", 100), (word.capitalize(), 100),
            (word, 90)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=os.path.expanduser(
        "~/workspace/shape-clips-work"))
    args = ap.parse_args()
    staging = os.path.join(args.work, "staging")
    os.makedirs(staging, exist_ok=True)
    ws = os.path.expanduser("~/workspace")
    _load_transcript_cache(args.work)

    partial_path = os.path.join(args.work, "verification-partial.json")
    results = {}
    if os.path.exists(partial_path):
        with open(partial_path) as f:
            for row in json.load(f):
                results[(row["shape"], row["voice"])] = row

    def save_partial():
        with open(partial_path, "w") as f:
            json.dump([results[k] for k in sorted(results)], f, indent=1)

    jobs = []  # (id, word, voice)
    for sid, word in SHAPES:
        for voice in VOICES:
            jobs.append((sid, word, voice))

    def take(job, tag, text, speed):
        sid, word, voice = job
        dest = os.path.join(
            staging, "%s-shape-%s-%s-p.mp3" % (voice, sid, tag))
        if os.path.exists(dest) and os.path.getsize(dest) > 2000:
            return dest, duration(dest)
        name = "%s-shape-%s-%s.mp3" % (voice, sid, tag)
        rel = os.path.relpath(os.path.join(staging, name), ws)
        raw = synthesize(text, VOICES[voice], speed, rel)
        if raw is None:
            return None, 0
        return dest, process(raw, dest)

    for attempt in (1, 2, 3):
        pending = []
        for job in jobs:
            row = results.get((job[0], job[2]))
            if row and (row["pass"] or row["attempts"] >= attempt):
                continue
            pending.append(job)
        if not pending:
            continue

        def synth(job):
            text, speed = whole_attempts(job[1])[attempt - 1]
            dest, dur = take(job, "a%d" % attempt, text, speed)
            return job, text, speed, dest, dur
        made = []
        with ThreadPoolExecutor(6) as ex:
            for job, text, speed, dest, dur in ex.map(synth, pending):
                if dest is None:
                    results[(job[0], job[2])] = {
                        "shape": job[0], "voice": job[2],
                        "pass": False, "attempts": attempt,
                        "transcript": "", "note": "synthesis failed"}
                    save_partial()
                    continue
                made.append((job, text, speed, dest, dur))
        for job, text, speed, dest, dur in made:
            sid, word, voice = job
            transcript = transcribe(dest)
            ok, why = judge(word, transcript, dur)
            results[(sid, voice)] = {
                "shape": sid, "voice": voice,
                "pass": ok, "attempts": attempt,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": why, "file": dest}
            save_partial()
            print("%s %s a%d: %s (%r)" % (
                voice, sid, attempt,
                "PASS" if ok else "fail: " + why, transcript), flush=True)

    # Rescue pass: the punctuation/speed variants, for jobs
    # still failing after the plain ladder — the gate itself
    # is unchanged and fully applied to every rescue take.
    for job in jobs:
        sid, word, voice = job
        row = results.get((sid, voice))
        if not row or row["pass"]:
            continue
        for n, (text, speed) in enumerate(rescue_attempts(word), 1):
            dest, dur = take(job, "r%d" % n, text, speed)
            if dest is None:
                continue
            transcript = transcribe(dest)
            ok, why = judge(word, transcript, dur)
            results[(sid, voice)] = {
                "shape": sid, "voice": voice,
                "pass": ok, "attempts": 3 + n,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": "rescue variant %r: %s" % (text, why),
                "file": dest}
            save_partial()
            print("%s %s rescue%d: %s (%r)" % (
                voice, sid, n,
                "PASS" if ok else "fail: " + why, transcript), flush=True)
            if ok:
                break

    # Install: a shape counts only when BOTH voices passed
    # it; its two clips land at the transport's phrase path.
    installed, flagged = [], []
    for sid, word in SHAPES:
        passed = [v for v in VOICES
                  if results.get((sid, v)) and results[(sid, v)]["pass"]]
        if set(passed) == set(VOICES):
            installed.append(sid)
            for voice in passed:
                row = results[(sid, voice)]
                dest = os.path.join(
                    REPO, "audio", voice, "shape-%s.mp3" % sid)
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(row["file"], "rb") as f, \
                        open(dest, "wb") as g:
                    g.write(f.read())
        else:
            flagged.append(sid)
    report = {"results": [results[k] for k in sorted(results)],
              "installed": installed, "flagged": flagged}
    with open(os.path.join(args.work, "verification.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("installed:", installed)
    print("flagged:", flagged)


if __name__ == "__main__":
    main()
