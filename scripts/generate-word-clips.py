#!/usr/bin/env python3
"""Generate Word Solve WHOLE-WORD clips for the word bank in
the approved Q1 voices, and VERIFY every clip with Whisper
before it may ship.

Why: Word Solve's chant was device speechSynthesis, and Matt
heard it fail on his phone (2026-12-28): the C sound "cuh"
came out "cuckoo", and the whole-word line spelled C-A-T
instead of saying the word. The fix is the app's own rule —
canonical-or-silent: pre-generated clips in the two canonical
voices (boy avocado_v2:qvd_02430 / girl avocado_v2:qvd_01406,
the pair approved 2026-12-17 for counting), processed exactly
like the counting clips (silence-trim, loudnorm I=-18 TP=-3,
24 kHz mono), never a device substitute.

Per word, per voice, ONE clip:
  word-<id>.mp3      the whole word, said as a word.

The chant in the game is whole word / the target sound
repeated / whole word (Matt's corrected pattern, 2026-12-28):
the middle is the LETTER channel's clip for the isolated
sound (scripts/generate-letter-clips.py), repeated two or
three times by the player. The synthesizer is fed only full
words plus the isolated sound — never word fragments — so
this script has NO segmented/fragment generation path: an
earlier version generated "kuh, kuh, at"-style fragment
clips, and that path is deleted, not merely unused, so
fragments cannot return.

VERIFICATION GATE (the point of this script): every processed
clip is transcribed with the local faster-whisper small.en
(the Whisper used to slice the Make a Ten song) and must pass:
  * whole word: the transcript, lowercased and punctuation-
    stripped, IS the word — or a documented TRUE HOMOPHONE
    of it (the HOMOPHONES table below; Matt's amendment,
    2026-12-28: sun/son are the same sound, and no listener
    can tell them apart). The allowance is per-word and
    explicit, never a fuzzy match; near misses still fail.
  * phrase: the transcript IS the phrase's words, nothing
    more, nothing else.
A failed clip is regenerated with the next variant (speed —
the fast clipped takes are attempt 2, as the CAT sample takes
proved) up to 3 attempts; a word whose clip still fails is
FLAGGED in the report and left out of the manifest (its chant
stays visual-only in the game) rather than shipped as a bad
take.

The rival's moment (Matt, 2026-12-28) needs clips beyond the
bank: tapping a rival picture (decoding) or the rival key
(encoding) answers with praise — "Good job — almost!" — then
the RIVAL word's own chant. KITE and CAT are bank words;
CITY is not, so it is generated as an extra (EXTRA_WORDS,
manifest `rivals`), and the praise line as a phrase
(PHRASES, manifest `phrases`) — all through the same gate.
The correct answer's greater praise — "Great job. You're
right." (Matt, 2026-12-29) — is a second phrase through the
same gate, the rung above the rival's.
The rival chant's middle is the rival sound's letter clip,
like every chant's.

The run is RESUMABLE: transcripts are checkpointed to
<work>/transcripts.jsonl and judgments to
<work>/verification-partial.json as they land, and attempt
files already in <work>/staging are reused, so re-running
after an interruption picks up where the last run stopped.

Run with the Whisper venv python (faster-whisper lives there):
  ~/.venvs/nw/bin/python scripts/generate-word-clips.py [--work DIR]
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

# The word bank (reading-words.js): id and word. Only the
# whole word is ever synthesized — see the header.
WORDS = [
    ("cat",  "cat"),
    ("dog",  "dog"),
    ("sun",  "sun"),
    ("pig",  "pig"),
    ("bus",  "bus"),
    ("hen",  "hen"),
    ("cup",  "cup"),
    ("bed",  "bed"),
    ("fish", "fish"),
    ("duck", "duck"),
    ("moon", "moon"),
    ("cake", "cake"),
    ("kite", "kite"),
    ("taco",   "taco"),
    ("hammer", "hammer"),
    ("train",  "train"),
    ("frog",   "frog"),
    ("crab",   "crab"),
    ("drum",   "drum"),
    ("milk",   "milk"),
    ("nest",   "nest"),
    ("snake",  "snake"),
    ("plane",  "plane"),
    ("melon",  "melon"),
    ("lemon",  "lemon"),
    ("robot",  "robot"),
    ("mango",  "mango"),
    ("rabbit", "rabbit"),
    ("plant",  "plant"),
    ("crayon", "crayon"),
]

# Non-bank words whose clips ship for the rival response:
# id and word, exactly as in WORDS. CITY is SUN's decoding
# rival (and SNAKE's encoding example word).
EXTRA_WORDS = [
    ("city", "city"),
]

# Spoken phrases, generated and gated like the word clips:
# id (also the clip's file stem) and the exact words the
# transcript must be. The praise is the rival tap's first
# beat, in each canonical voice; the greater praise is the
# correct answer's (Matt, 2026-12-29: the right answer earns
# the MORE praising equivalent). The tokenizer splits
# apostrophes, so "you're" is expected as you + re.
PHRASES = [
    ("praise-almost", ["good", "job", "almost"]),
    ("praise-great", ["great", "job", "you", "re", "right"]),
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


# Documented TRUE HOMOPHONES for the whole-word check: same
# pronunciation, different spelling. Whisper writes what it
# hears, and /sʌn/ comes back "son" as readily as "sun" —
# the clip says the right SOUND either way (Matt's ruling,
# 2026-12-28). Per-word and explicit: only a listed pair
# passes, and only for whole-word clips.
HOMOPHONES = {
    "sun": {"son"},
    "plane": {"plain"},
}


def check_whole(word, transcript):
    toks = norm_tokens(transcript)
    heard = " ".join(toks)
    if heard == word:
        return True, "transcript %r is the word" % (transcript,)
    if heard in HOMOPHONES.get(word, ()):
        return (True, "transcript %r is a documented true "
                "homophone of %r" % (transcript, word))
    return (False,
            "transcript %r != word %r" % (transcript, word))


def check_phrase(words, transcript):
    toks = norm_tokens(transcript)
    if toks == words:
        return True, "transcript %r is the phrase" % (transcript,)
    return (False, "transcript %r != phrase %r"
            % (transcript, " ".join(words)))


# ---------------- attempts ----------------

def whole_attempts(word):
    return [(word, 100), (word, 95), (word, 108)]


def phrase_attempts(pid):
    if pid == "praise-almost":
        return [("Good job — almost!", 100),
                ("Good job, almost!", 100),
                ("Good job! Almost!", 108)]
    if pid == "praise-great":
        return [("Great job. You're right.", 100),
                ("Great job! You're right!", 100),
                ("Great job. You're right.", 108)]
    return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=os.path.expanduser(
        "~/workspace/word-clips-work"))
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
                results[(row["word"], row["kind"], row["voice"])] = row

    def save_partial():
        with open(partial_path, "w") as f:
            json.dump([results[k] for k in sorted(results)], f, indent=1)

    jobs = []  # (wid, word, voice) — whole-word clips only
    for wid, word in WORDS + EXTRA_WORDS:
        for voice in VOICES:
            jobs.append((wid, word, voice))

    for attempt in (1, 2, 3):
        pending = []
        for job in jobs:
            row = results.get((job[0], "whole", job[2]))
            if row and (row["pass"] or row["attempts"] >= attempt):
                continue
            pending.append(job)
        if not pending:
            continue
        # 1) synthesize + process this round's attempts in
        #    parallel (skipping files a previous run finished)
        def synth(job):
            wid, word, voice = job
            text, speed = whole_attempts(word)[attempt - 1]
            dest = os.path.join(
                staging, "%s-%s-whole-a%d-p.mp3" % (voice, wid, attempt))
            if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                return job, text, speed, dest, duration(dest)
            name = "%s-%s-whole-a%d.mp3" % (voice, wid, attempt)
            rel = os.path.relpath(os.path.join(staging, name), ws)
            raw = synthesize(text, VOICES[voice], speed, rel)
            if raw is None:
                return job, text, speed, None, 0
            return job, text, speed, dest, process(raw, dest)
        made = []
        with ThreadPoolExecutor(6) as ex:
            for job, text, speed, dest, dur in ex.map(synth, pending):
                if dest is None:
                    results[(job[0], "whole", job[2])] = {
                        "word": job[0], "kind": "whole", "voice": job[2],
                        "pass": False, "attempts": attempt,
                        "transcript": "", "note": "synthesis failed"}
                    save_partial()
                    continue
                made.append((job, text, speed, dest, dur))
        # 2) transcribe + judge, checkpointing after every clip
        for job, text, speed, dest, dur in made:
            wid, word, voice = job
            transcript = transcribe(dest)
            ok, why = check_whole(word, transcript)
            if not (0.15 <= dur <= 2.0):
                ok, why = False, "implausible duration %.2fs" % dur
            results[(wid, "whole", voice)] = {
                "word": wid, "kind": "whole", "voice": voice,
                "pass": ok, "attempts": attempt,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": why, "file": dest}
            save_partial()
            print("%s %s whole a%d: %s (%r)" % (
                voice, wid, attempt,
                "PASS" if ok else "fail: " + why, transcript), flush=True)

    # 2.5) re-judge every stored whole-word row under the
    # CURRENT tables (so a documented accepted-rendering
    # amendment — a new homophone pair — applies uniformly,
    # not just to clips generated after it). Rows for the
    # retired fragment clips are ignored here and dropped
    # from the manifest at install time.
    LOOKUP = {w[0]: w for w in WORDS + EXTRA_WORDS}
    for (wid, kind, voice), row in list(results.items()):
        if not row.get("transcript") or kind != "whole":
            continue
        ok, why = check_whole(LOOKUP[wid][1], row["transcript"])
        dur = row.get("duration", 0)
        if not (0.15 <= dur <= 2.0):
            ok, why = False, "implausible duration %.2fs" % dur
        if ok != row["pass"]:
            row["pass"], row["note"] = ok, why + " (re-judged)"
            save_partial()

    # 2.8) phrases: the rival tap's praise line, one clip per
    #    voice — synthesized, processed and gated exactly like
    #    a word clip (the gate is exact: the transcript IS the
    #    phrase's words, nothing more, nothing else).
    for pid, words in PHRASES:
        for voice in VOICES:
            row = results.get((pid, "phrase", voice))
            if row and row["pass"]:
                continue
            for n, (text, speed) in enumerate(phrase_attempts(pid), 1):
                dest = os.path.join(
                    staging, "%s-%s-phrase-a%d-p.mp3" % (voice, pid, n))
                if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                    dur = duration(dest)
                else:
                    name = "%s-%s-phrase-a%d.mp3" % (voice, pid, n)
                    rel = os.path.relpath(os.path.join(staging, name), ws)
                    raw = synthesize(text, VOICES[voice], speed, rel)
                    if raw is None:
                        continue
                    dur = process(raw, dest)
                transcript = transcribe(dest)
                ok, why = check_phrase(words, transcript)
                if not (0.4 <= dur <= 3.0):
                    ok, why = False, "implausible duration %.2fs" % dur
                results[(pid, "phrase", voice)] = {
                    "word": pid, "kind": "phrase", "voice": voice,
                    "pass": ok, "attempts": n,
                    "transcript": transcript, "text": text,
                    "speed": speed, "duration": round(dur, 2),
                    "note": why, "file": dest}
                save_partial()
                print("%s %s phrase a%d: %s (%r)" % (
                    voice, pid, n,
                    "PASS" if ok else "fail: " + why, transcript), flush=True)
                if ok:
                    break

    # 3) install passing clips + write the manifest. Only
    # clips the manifest vouches for are installed — a word
    # counts only when BOTH voices passed it, so a lone passing
    # take (whose pair failed the gate) never ships. The stale
    # sweep removes every word-*.mp3 first, so the retired
    # fragment clips (word-<id>-seg.mp3) never linger.
    import glob
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "word-*.mp3")):
        os.remove(stale)
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "praise-*.mp3")):
        os.remove(stale)
    manifest = {}
    flagged = []
    for wid, word in WORDS:
        whole_ok = all(results.get((wid, "whole", v)) and
                       results[(wid, "whole", v)]["pass"] for v in VOICES)
        if whole_ok:
            for voice in VOICES:
                row = results[(wid, "whole", voice)]
                dest = os.path.join(
                    REPO, "audio", voice, "word-%s.mp3" % wid)
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(row["file"], "rb") as f, \
                        open(dest, "wb") as g:
                    g.write(f.read())
            manifest[wid] = {"whole": True}
        else:
            flagged.append(wid)
    # The rival extras and the phrases install under their
    # own manifest sections, on the same both-voices rule.
    rivals = {}
    for wid, word in EXTRA_WORDS:
        whole_ok = all(results.get((wid, "whole", v)) and
                       results[(wid, "whole", v)]["pass"] for v in VOICES)
        if not whole_ok:
            continue
        for voice in VOICES:
            row = results[(wid, "whole", voice)]
            dest = os.path.join(
                REPO, "audio", voice, "word-%s.mp3" % wid)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(row["file"], "rb") as f, \
                    open(dest, "wb") as g:
                g.write(f.read())
        rivals[wid] = {"whole": True}
    phrases = {}
    for pid, words in PHRASES:
        if not all(results.get((pid, "phrase", v)) and
                   results[(pid, "phrase", v)]["pass"] for v in VOICES):
            continue
        for voice in VOICES:
            row = results[(pid, "phrase", voice)]
            dest = os.path.join(REPO, "audio", voice, pid + ".mp3")
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(row["file"], "rb") as f, open(dest, "wb") as g:
                g.write(f.read())
        phrases[pid] = True
    lines = [
        "/* Word Solve chant clips: which clips exist and passed",
        " * the Whisper verification gate",
        " * (scripts/generate-word-clips.py). `clips` is the",
        " * whole word bank: a word with whole:true chants from",
        " * its canonical whole-word clip",
        " * (audio/<voice>/word-<id>.mp3) — whole word, the",
        " * target sound's letter clip repeated, whole word",
        " * again (the middle is the letter channel's clip:",
        " * reading-letter-clips.js). The synthesizer is fed",
        " * only full words plus the isolated sound, never word",
        " * fragments, so there are no segmented clips. A bank",
        " * word ABSENT there failed the gate and is listed in",
        " * `silent`: its chant is visual-only, never a device",
        " * voice. `rivals` holds the non-bank rival words'",
        " * clips (the rival tap's chant) and `phrases` the",
        " * gated spoken phrases (the rival tap's praise),",
        " * under the same both-voices rule.",
        " * Generated file; do not hand-edit. */",
        "(function (root) {",
        "  'use strict';",
        "  root.ReadingWordClips = {",
        "    clips: " + json.dumps(manifest, indent=6, sort_keys=True)
        .replace("\n", "\n    ") + ",",
        "    rivals: " + json.dumps(rivals, indent=6, sort_keys=True)
        .replace("\n", "\n    ") + ",",
        "    phrases: " + json.dumps(phrases, indent=6, sort_keys=True)
        .replace("\n", "\n    ") + ",",
        "    silent: " + json.dumps(sorted(set(flagged) - set(manifest)))
        + " };",
        "})(typeof self !== 'undefined' ? self : this);",
        "",
    ]
    with open(os.path.join(REPO, "reading-word-clips.js"), "w") as f:
        f.write("\n".join(lines))
    report = {"results": [results[k] for k in sorted(results)],
              "flagged": sorted(set(flagged)),
              "rivals": rivals, "phrases": phrases}
    with open(os.path.join(args.work, "verification.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("manifest words:", sorted(manifest))
    print("flagged:", report["flagged"])
    print("rivals:", rivals)
    print("phrases:", phrases)


if __name__ == "__main__":
    main()
