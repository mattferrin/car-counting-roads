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

The SENTENCE family (added 2026-12-31, Matt's settled
tap-sound decision): the prompt side speaks the full
written sentence, so the prompts are clips too —
  tap-shape-<id>.mp3  "Tap <name>." — find-shape's prompt
                      sentence (arrival + Hear again);
  tap-the-name.mp3    "Tap the name." — find-name's prompt
                      sentence (arrival + Hear again).
Find-shape's choice taps speak NO name under that decision
(they answer with a non-verbal pop, built in the door), so
the sentence clips are the prompt's whole voice in that
direction; find-name's chips keep their name clips above.
Sentence gate: the transcript, lowercased and
punctuation-stripped, must be exactly the sentence's words
— nothing more, nothing else — and the duration must be
plausible for a two/three-word sentence (0.3–2.5 s). The
both-voices-or-neither install rule applies per clip,
exactly as for the names. --family selects which family
a run generates (name | sentence | all, default all).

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

# The sentence family: clip id -> the sentence spoken, word
# for word what the page writes. "Tap <name>." is find-shape's
# prompt (shape-quest.js writes 'Tap' + the name + '.');
# "Tap the name." is find-name's whole prompt.
SENTENCES = [("tap-shape-" + sid, "Tap " + word + ".")
             for sid, word in SHAPES] + [
    ("tap-the-name", "Tap the name."),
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


def check_text(text, transcript):
    """The gate, one shape for both families: the heard
    words, normalized, are exactly the intended words."""
    heard = " ".join(norm_tokens(transcript))
    want = " ".join(norm_tokens(text))
    if heard == want:
        return True, "transcript %r is the text" % (transcript,)
    return (False,
            "transcript %r != text %r" % (transcript, text))


def judge(text, transcript, dur, lo, hi):
    ok, why = check_text(text, transcript)
    if not (lo <= dur <= hi):
        ok, why = False, "implausible duration %.2fs" % dur
    return ok, why


# ---------------- attempts ----------------

def whole_attempts(text):
    return [(text, 100), (text, 95), (text, 108)]


def rescue_attempts(text, family):
    if family == "sentence":
        return [(text.rstrip("."), 100), (text, 90),
                (text.capitalize(), 100)]
    return [(text + ".", 100), (text.capitalize(), 100),
            (text, 90)]


DURATIONS = {"name": (0.15, 2.0), "sentence": (0.3, 2.5)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=os.path.expanduser(
        "~/workspace/shape-clips-work"))
    ap.add_argument("--family", choices=["name", "sentence", "all"],
                    default="all")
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

    # Jobs: (key, text, voice, stem, family). The key is the
    # results/report identity (shape id, or sentence clip
    # id); the stem names the staging files.
    jobs = []
    if args.family in ("name", "all"):
        for sid, word in SHAPES:
            for voice in VOICES:
                jobs.append((sid, word, voice, "shape-" + sid, "name"))
    if args.family in ("sentence", "all"):
        for clip_id, sentence in SENTENCES:
            for voice in VOICES:
                jobs.append((clip_id, sentence, voice, clip_id, "sentence"))

    def take(job, tag, text, speed):
        key, _text, voice, stem, _family = job
        dest = os.path.join(
            staging, "%s-%s-%s-p.mp3" % (voice, stem, tag))
        if os.path.exists(dest) and os.path.getsize(dest) > 2000:
            return dest, duration(dest)
        name = "%s-%s-%s.mp3" % (voice, stem, tag)
        rel = os.path.relpath(os.path.join(staging, name), ws)
        raw = synthesize(text, VOICES[voice], speed, rel)
        if raw is None:
            return None, 0
        return dest, process(raw, dest)

    def record(job, ok, attempt, transcript, text, speed, dur, why, dest):
        key, _text, voice, _stem, family = job
        results[(key, voice)] = {
            "shape": key, "voice": voice, "family": family,
            "pass": ok, "attempts": attempt,
            "transcript": transcript, "text": text,
            "speed": speed, "duration": round(dur, 2),
            "note": why, "file": dest}
        save_partial()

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
                    record(job, False, attempt, "", text, speed, 0,
                           "synthesis failed", "")
                    continue
                made.append((job, text, speed, dest, dur))
        for job, text, speed, dest, dur in made:
            transcript = transcribe(dest)
            lo, hi = DURATIONS[job[4]]
            ok, why = judge(job[1], transcript, dur, lo, hi)
            record(job, ok, attempt, transcript, text, speed, dur, why, dest)
            print("%s %s a%d: %s (%r)" % (
                job[2], job[0], attempt,
                "PASS" if ok else "fail: " + why, transcript), flush=True)

    # Rescue pass: the punctuation/speed variants, for jobs
    # still failing after the plain ladder — the gate itself
    # is unchanged and fully applied to every rescue take.
    for job in jobs:
        key, text0, voice, _stem, family = job
        row = results.get((key, voice))
        if not row or row["pass"]:
            continue
        for n, (text, speed) in enumerate(rescue_attempts(text0, family), 1):
            dest, dur = take(job, "r%d" % n, text, speed)
            if dest is None:
                continue
            transcript = transcribe(dest)
            lo, hi = DURATIONS[family]
            ok, why = judge(text0, transcript, dur, lo, hi)
            record(job, ok, 3 + n, transcript, text, speed, dur,
                   "rescue variant %r: %s" % (text, why), dest)
            print("%s %s rescue%d: %s (%r)" % (
                voice, key, n,
                "PASS" if ok else "fail: " + why, transcript), flush=True)
            if ok:
                break

    # Install: a clip counts only when BOTH voices passed
    # it; the pair lands at the transport's phrase path —
    # shape-<id>.mp3 for a name, <clip id>.mp3 for a
    # sentence.
    items = []
    if args.family in ("name", "all"):
        items += [(sid, "shape-%s.mp3" % sid) for sid, _w in SHAPES]
    if args.family in ("sentence", "all"):
        items += [(clip_id, clip_id + ".mp3") for clip_id, _s in SENTENCES]
    installed, flagged = [], []
    for key, filename in items:
        passed = [v for v in VOICES
                  if results.get((key, v)) and results[(key, v)]["pass"]]
        if set(passed) == set(VOICES):
            installed.append(key)
            for voice in passed:
                row = results[(key, voice)]
                dest = os.path.join(REPO, "audio", voice, filename)
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(row["file"], "rb") as f, \
                        open(dest, "wb") as g:
                    g.write(f.read())
        else:
            flagged.append(key)
    report = {"results": [results[k] for k in sorted(results)],
              "installed": installed, "flagged": flagged}
    with open(os.path.join(args.work, "verification.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("installed:", installed)
    print("flagged:", flagged)


if __name__ == "__main__":
    main()
