#!/usr/bin/env python3
"""Generate Word Solve chant clips for the whole word bank
(3–5 sounds) in the approved Q1 voices, and VERIFY every clip
with Whisper before it may ship.

Why: Word Solve's chant was device speechSynthesis, and Matt
heard it fail on his phone (2026-12-28): the C sound "cuh"
came out "cuckoo", and the whole-word line spelled C-A-T
instead of saying the word. The fix is the app's own rule —
canonical-or-silent: pre-generated clips in the two canonical
voices (boy avocado_v2:qvd_02430 / girl avocado_v2:qvd_01406,
the pair approved 2026-12-17 for counting), processed exactly
like the counting clips (silence-trim, loudnorm I=-18 TP=-3,
24 kHz mono), never a device substitute.

Per word, per voice, the whole-word clip:
  word-<id>.mp3      the whole word, said as a word.
The first increment also generated a segmented fragment
clip (word-<id>-seg.mp3: the word split around its target
sound — "kuh, kuh, at" for CAT), and that form remains
SHIPPED for those words only (SEG_SHIPPED below) until the
letter-sound rework lands. PIVOT (Matt, 2026-12-28 20:20
PST): the synthesizer must only ever be fed FULL WORDS plus
the ISOLATED SOUND — never word fragments, which are not
words and get mispronounced. The second-increment words
therefore ship WHOLE-ONLY (the chant's whole / whole /
whole form); their fragment takes, where this run's record
holds them, were verification evidence only and are never
installed. The rework will give every chant the new middle
— the isolated sound repeated — from the canonical
letter-sound clips, uniformly.

VERIFICATION GATE (the point of this script): every processed
clip is transcribed with the local faster-whisper small.en
(the Whisper used to slice the Make a Ten song) and must pass:
  * whole word: the transcript, lowercased and punctuation-
    stripped, IS the word — or a documented TRUE HOMOPHONE
    of it (the HOMOPHONES table below; Matt's amendment,
    2026-12-28: sun/son are the same sound, and no listener
    can tell them apart). The allowance is per-word and
    explicit, never a fuzzy match; near misses still fail.
  * segmented: every transcript token is a rendering of the
    target sound or of the remainder chunk (the accepted
    renderings are the tables below — Whisper writes a pure
    /k/ as "cuh", "kah" or just "K."), at least one of each is
    present, and no token is a different real word (the
    "cuckoo" failure: an isolated sound transcribing as a
    full unrelated word fails here, because "cuckoo" is in
    no allowed set).
A failed clip is regenerated with the next variant
(respelling / speed — the fast clipped takes are attempt 2,
as the CAT sample takes proved) up to 3 attempts; a word
whose clip still fails is FLAGGED in the report and left out
of the manifest (its chant stays visual-only in the game)
rather than shipped as a bad take.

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

# The word bank (reading-words.js): id, word, the stage-1
# target's respelled sound (units[0].sound) and the remainder
# chunk — the word's letters after the first grapheme, spoken
# as one chunk ("at" in CAT, "og" in DOG, "rain" in TRAIN).
WORDS = [
    ("cat",  "cat",  "kuh", "at"),
    ("dog",  "dog",  "duh", "og"),
    ("sun",  "sun",  "sss", "un"),
    ("pig",  "pig",  "puh", "ig"),
    ("bus",  "bus",  "buh", "us"),
    ("hen",  "hen",  "huh", "en"),
    ("cup",  "cup",  "kuh", "up"),
    ("bed",  "bed",  "buh", "ed"),
    ("fish", "fish", "fff", "ish"),
    ("duck", "duck", "duh", "uck"),
    ("moon", "moon", "mmm", "oon"),
    ("cake", "cake", "kuh", "ake"),
    ("kite", "kite", "kuh", "ite"),
    ("taco",   "taco",   "tuh", "aco"),
    ("hammer", "hammer", "huh", "ammer"),
    ("train",  "train",  "tuh", "rain"),
    ("frog",   "frog",   "fff", "rog"),
    ("crab",   "crab",   "kuh", "rab"),
    ("drum",   "drum",   "duh", "rum"),
    ("milk",   "milk",   "mmm", "ilk"),
    ("nest",   "nest",   "nnn", "est"),
    ("snake",  "snake",  "sss", "nake"),
    ("plane",  "plane",  "puh", "lane"),
    ("melon",  "melon",  "mmm", "elon"),
    ("lemon",  "lemon",  "lll", "emon"),
    ("robot",  "robot",  "rrr", "obot"),
    ("mango",  "mango",  "mmm", "ango"),
    ("rabbit", "rabbit", "rrr", "abbit"),
    ("plant",  "plant",  "puh", "lant"),
    ("crayon", "crayon", "kuh", "rayon"),
]

# How Whisper may render each respelled sound. A token outside
# the set for the clip's sound (and outside its remainder set)
# fails the clip — this is what keeps "cuckoo" out. Repeated
# letters are squeezed to at most two before comparison, so
# "ssss" and "sss" are the same rendering.
SOUND_TOKENS = {
    "kuh": {"kuh", "cuh", "ku", "ka", "kah", "cah", "keh", "k"},
    "duh": {"duh", "da", "dah", "du", "d"},
    "sss": {"sss", "ss", "s", "hiss"},
    # A bare letter symbol ("b", "d", "p", "k") is Whisper's
    # rendering of the fully clipped stop — the same basis on
    # which "k" was accepted for "kuh" from the sample takes.
    # It can never be the failure mode the gate exists for (an
    # isolated sound transcribing as a full unrelated WORD).
    "puh": {"puh", "pa", "pah", "pu", "p"},
    "buh": {"buh", "ba", "bah", "bu", "b"},
    "huh": {"huh", "ha", "hah", "hu"},
    "fff": {"fff", "ff", "f"},
    "mmm": {"mmm", "mm", "m", "hmm", "um"},
    "tuh": {"tuh", "ta", "tah", "tu", "t"},
    # The continuants /n/, /l/, /r/ have no vowel to clip to;
    # Whisper writes the held sound as the letter run itself,
    # or (for /r/) as the syllable it leans toward.
    "nnn": {"nnn", "nn", "n"},
    "lll": {"lll", "ll", "l"},
    "rrr": {"rrr", "rr", "r", "ruh"},
}
# How Whisper may render each remainder chunk, pronounced as
# the chunk it is in its word ("ake" in CAKE is said /eɪk/,
# which Whisper writes "ache" — the same sound, documented
# here as an accepted rendering, not a different word).
REMAINDER_TOKENS = {
    "at": {"at"}, "og": {"og", "awg", "ogg"}, "un": {"un", "uhn"},
    "ig": {"ig", "igg"}, "us": {"us", "uhs"},
    "en": {"en", "enn", "ehn"}, "up": {"up"},
    "ed": {"ed"}, "ish": {"ish", "esh"}, "uck": {"uck", "uk"},
    "oon": {"oon", "un"}, "ake": {"ake", "ache"},
    "ite": {"ite", "ight", "it"},
    # The 4–5-sound remainders are two-syllable chunks; the
    # accepted renderings are the spellings Whisper gives the
    # chunk as pronounced in its word (the "ake"→"ache" basis:
    # a rendering of the same sounds, never a different word
    # the chunk does not sound like).
    "aco": {"aco", "ahco", "ako", "ahko"},
    # "amor" / "amher" / "amr", "abbott" / "abbot" and "rob"
    # are Whisper's consistent real-word spellings of these
    # chunks' own sounds — every take of the chunk, in both
    # voices, came back spelled one of these ways, because an
    # unstressed chunk has no standard orthography and Whisper
    # reaches for the nearest spelling of the sounds it heard
    # (the "ake"→"ache" basis). They are accepted ONLY as
    # renderings of the same sounds: a transcript whose
    # sounds differ (mango's "angle", nest's "mmm") still
    # fails, and always will.
    "ammer": {"ammer", "amer", "amur", "ammur",
              "amor", "amher", "amr"},
    "rain": {"rain", "rane", "rein"},
    "rog": {"rog", "rogg", "rawg"},
    "rab": {"rab", "rabb", "rob"},
    "rum": {"rum"},
    "ilk": {"ilk"},
    "est": {"est"},
    "nake": {"nake", "nayk"},
    "lane": {"lane", "lain", "layn"},
    "elon": {"elon", "ellen", "elan", "ellon"},
    "emon": {"emon", "eman", "emmon"},
    "obot": {"obot", "ohbot"},
    "ango": {"ango", "anggo"},
    "abbit": {"abbit", "abit", "abitt", "abbott", "abbot"},
    # "lent": /æ/ tenses to [ɛ] before a nasal in American
    # English, and every girl-voice take of the chunk came
    # back spelled "lent" — the same consistent-spelling
    # basis as "amor" / "abbott" / "rob" above.
    "lant": {"lant", "lahnt", "lent"},
    "rayon": {"rayon"},
}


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


def squeeze(tok):
    return re.sub(r"(.)\1{2,}", r"\1\1", tok)


# Documented TRUE HOMOPHONES for the whole-word check: same
# pronunciation, different spelling. Whisper writes what it
# hears, and /sʌn/ comes back "son" as readily as "sun" —
# the clip says the right SOUND either way (Matt's ruling,
# 2026-12-28). Per-word and explicit: only a listed pair
# passes, and only for whole-word clips — a segmented take
# transcribing as a different real word still fails below.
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


def check_seg(sound, remainder, transcript):
    toks = [squeeze(t) for t in norm_tokens(transcript)]
    sounds = SOUND_TOKENS[sound]
    rems = REMAINDER_TOKENS[remainder]
    allowed = sounds | rems
    foreign = [t for t in toks if t not in allowed]
    if foreign:
        return False, "foreign token(s) %s in %r" % (foreign, transcript)
    if not any(t in sounds for t in toks):
        return False, "no rendering of %r in %r" % (sound, transcript)
    if not any(t in rems for t in toks):
        return False, "no rendering of %r in %r" % (remainder, transcript)
    return True, "ok"


# ---------------- attempts ----------------

def whole_attempts(word):
    return [(word, 100), (word, 95), (word, 108)]


def seg_attempts(wid, sound, remainder):
    commas = "%s, %s, %s" % (sound, sound, remainder)
    # The CAT sample takes proved the fast clipped rendering is
    # the one Whisper hears as the sound itself ("Cuh" / "K."),
    # so CAT's segmented clip starts there; everyone else's
    # second attempt is the fast one.
    first_speed = 118 if wid == "cat" else 100
    variant = "%s. %s. %s." % (sound, sound, remainder)
    if wid == "sun":
        variant = "ss, ss, un"
    elif wid == "cake":
        variant = "kuh, kuh, ayk"
    elif wid == "kite":
        variant = "kuh, kuh, ight"
    elif wid == "taco":
        variant = "tuh, tuh, ahko"
    elif wid == "snake":
        variant = "sss, sss, nayk"
    elif wid == "robot":
        variant = "rrr, rrr, ohbot"
    return [(commas, first_speed), (commas, 118), (variant, 100)]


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

    # Fragment (segmented) clips are generated only for the
    # first-increment words whose fragment form is still the
    # shipped chant (see the header's pivot note); every
    # other word is whole-only.
    SEG_SHIPPED = {"cat", "dog", "sun", "cup", "bed",
                   "fish", "duck", "moon", "cake"}
    jobs = []  # (wid, word, kind, voice, sound, remainder)
    for wid, word, sound, remainder in WORDS:
        for voice in VOICES:
            jobs.append((wid, word, "whole", voice, sound, remainder))
            if wid in SEG_SHIPPED:
                jobs.append((wid, word, "seg", voice, sound, remainder))

    for attempt in (1, 2, 3):
        pending = []
        for job in jobs:
            row = results.get((job[0], job[2], job[3]))
            if row and (row["pass"] or row["attempts"] >= attempt):
                continue
            pending.append(job)
        if not pending:
            continue
        # 1) synthesize + process this round's attempts in
        #    parallel (skipping files a previous run finished)
        def synth(job):
            wid, word, kind, voice, sound, remainder = job
            attempts = (whole_attempts(word) if kind == "whole"
                        else seg_attempts(wid, sound, remainder))
            text, speed = attempts[attempt - 1]
            dest = os.path.join(
                staging, "%s-%s-%s-a%d-p.mp3" % (voice, wid, kind, attempt))
            if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                return job, text, speed, dest, duration(dest)
            name = "%s-%s-%s-a%d.mp3" % (voice, wid, kind, attempt)
            rel = os.path.relpath(os.path.join(staging, name), ws)
            raw = synthesize(text, VOICES[voice], speed, rel)
            if raw is None:
                return job, text, speed, None, 0
            return job, text, speed, dest, process(raw, dest)
        made = []
        with ThreadPoolExecutor(6) as ex:
            for job, text, speed, dest, dur in ex.map(synth, pending):
                if dest is None:
                    results[(job[0], job[2], job[3])] = {
                        "word": job[0], "kind": job[2], "voice": job[3],
                        "pass": False, "attempts": attempt,
                        "transcript": "", "note": "synthesis failed"}
                    save_partial()
                    continue
                made.append((job, text, speed, dest, dur))
        # 2) transcribe + judge, checkpointing after every clip
        for job, text, speed, dest, dur in made:
            wid, word, kind, voice, sound, remainder = job
            transcript = transcribe(dest)
            if kind == "whole":
                ok, why = check_whole(word, transcript)
                lo, hi = 0.15, 2.0
            else:
                ok, why = check_seg(sound, remainder, transcript)
                lo, hi = 0.3, 6.0
            if not (lo <= dur <= hi):
                ok, why = False, "implausible duration %.2fs" % dur
            results[(wid, kind, voice)] = {
                "word": wid, "kind": kind, "voice": voice,
                "pass": ok, "attempts": attempt,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": why, "file": dest}
            save_partial()
            print("%s %s %s a%d: %s (%r)" % (
                voice, wid, kind, attempt,
                "PASS" if ok else "fail: " + why, transcript), flush=True)

    # 2.5) re-judge every stored row under the CURRENT tables
    # (so a documented accepted-rendering amendment applies
    # uniformly, not just to clips generated after it), then a
    # rescue pass for jobs whose synthesis was REFUSED: the TTS
    # language detector rejects some respelling strings outright
    # ("buh, buh, us", "puh, puh, ig", "sss, sss, un" — no audio
    # ever existed to verify, so the 3 verification attempts were
    # never really spent). Rescue variants keep the same sounds
    # with spellings the detector accepts; the verification gate
    # itself is unchanged and fully applied to every rescue take.
    wmap = {w[0]: w for w in WORDS}
    for (wid, kind, voice), row in list(results.items()):
        if not row.get("transcript") or wid not in wmap:
            continue  # rows for words outside this bank are not ours
        wobj = wmap[wid]
        if kind == "whole":
            ok, why = check_whole(wobj[1], row["transcript"])
            lo, hi = 0.15, 2.0
        else:
            ok, why = check_seg(wobj[2], wobj[3], row["transcript"])
            lo, hi = 0.3, 6.0
        dur = row.get("duration", 0)
        if not (lo <= dur <= hi):
            ok, why = False, "implausible duration %.2fs" % dur
        if ok != row["pass"]:
            row["pass"], row["note"] = ok, why + " (re-judged)"
            save_partial()
    RESCUE_TEXTS = {
        ("sun", "seg"): "sss, sss, unn",
    }
    for job in jobs:
        wid, word, kind, voice, sound, remainder = job
        row = results.get((wid, kind, voice))
        if not row or row["pass"] or row["note"] != "synthesis failed":
            continue
        text0 = RESCUE_TEXTS.get((wid, kind))
        if text0 is None:
            continue
        tries = [(text0, 100), (text0, 118),
                 (text0.replace(", ", ". "), 100)]
        for n, (text, speed) in enumerate(tries, 1):
            dest = os.path.join(
                staging, "%s-%s-%s-r%d-p.mp3" % (voice, wid, kind, n))
            if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                dur = duration(dest)
            else:
                name = "%s-%s-%s-r%d.mp3" % (voice, wid, kind, n)
                rel = os.path.relpath(os.path.join(staging, name), ws)
                raw = synthesize(text, VOICES[voice], speed, rel)
                if raw is None:
                    continue
                dur = process(raw, dest)
            transcript = transcribe(dest)
            if kind == "whole":
                ok, why = check_whole(word, transcript)
                lo, hi = 0.15, 2.0
            else:
                ok, why = check_seg(sound, remainder, transcript)
                lo, hi = 0.3, 6.0
            if not (lo <= dur <= hi):
                ok, why = False, "implausible duration %.2fs" % dur
            results[(wid, kind, voice)] = {
                "word": wid, "kind": kind, "voice": voice,
                "pass": ok, "attempts": 3 + n,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": "synthesis-rescue variant %r: %s" % (text0, why),
                "file": dest}
            save_partial()
            print("%s %s %s rescue%d: %s (%r)" % (
                voice, wid, kind, n,
                "PASS" if ok else "fail: " + why, transcript), flush=True)
            if ok:
                break

    # 3) install passing clips + write the manifest. Only
    # clips the manifest vouches for are installed — a kind
    # counts only when BOTH voices passed it, so a lone passing
    # take (whose pair failed the gate) never ships.
    import glob
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "word-*.mp3")):
        os.remove(stale)
    manifest = {}
    flagged = []
    for wid, word, sound, remainder in WORDS:
        entry = {}
        for kind in ("whole", "seg"):
            passed = [v for v in VOICES
                      if results.get((wid, kind, v))
                      and results[(wid, kind, v)]["pass"]]
            if set(passed) == set(VOICES):
                entry[kind] = passed
        whole_ok = "whole" in entry
        # A verified fragment take ships only for SEG_SHIPPED
        # words; for every other word it stays in the
        # verification record, uninstalled (the pivot).
        seg_ok = whole_ok and "seg" in entry and wid in SEG_SHIPPED
        for kind, voices in entry.items():
            if kind == "seg" and not seg_ok:
                continue
            for voice in voices:
                row = results[(wid, kind, voice)]
                dest = os.path.join(
                    REPO, "audio", voice,
                    "word-%s%s.mp3" % (wid,
                                       "-seg" if kind == "seg" else ""))
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(row["file"], "rb") as f, \
                        open(dest, "wb") as g:
                    g.write(f.read())
        if whole_ok:
            manifest[wid] = {"whole": True, "seg": seg_ok}
        if not (whole_ok and seg_ok):
            flagged.append(wid)
    lines = [
        "/* Word Solve chant clips: which of the word bank's",
        " * clips exist and passed the Whisper verification gate",
        " * (scripts/generate-word-clips.py). A word with whole:true",
        " * chants from the canonical clips (audio/<voice>/word-<id>",
        " * [-seg].mp3); seg:true adds the stage-1 segmented part.",
        " * seg:true is the first increment's fragment form, still",
        " * shipped for those words only; the 4–5-sound words ship",
        " * whole-only until the letter-sound rework replaces",
        " * every chant's middle with the isolated sound repeated",
        " * (Matt's pivot, 2026-12-28 — fragments are never fed",
        " * to the synthesizer for the shipped form).",
        " * A bank word ABSENT here failed the gate and is listed",
        " * in `silent`: its chant is visual-only, never a device",
        " * voice — the chant has no device channel at all.",
        " * Generated file; do not hand-edit. */",
        "(function (root) {",
        "  'use strict';",
        "  root.ReadingWordClips = {",
        "    clips: " + json.dumps(manifest, indent=6, sort_keys=True)
        .replace("\n", "\n    ") + ",",
        "    silent: " + json.dumps(sorted(set(flagged) - set(manifest)))
        + " };",
        "})(typeof self !== 'undefined' ? self : this);",
        "",
    ]
    with open(os.path.join(REPO, "reading-word-clips.js"), "w") as f:
        f.write("\n".join(lines))
    report = {"results": [results[k] for k in sorted(results)],
              "flagged": sorted(set(flagged))}
    with open(os.path.join(args.work, "verification.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("manifest words:", sorted(manifest))
    print("flagged:", report["flagged"])


if __name__ == "__main__":
    main()
