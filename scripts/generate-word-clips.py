#!/usr/bin/env python3
"""Generate Word Solve chant clips for the 3-sound word bank in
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

Per word, per voice, two clips:
  word-<id>.mp3      the whole word, said as a word;
  word-<id>-seg.mp3  the segmented chant part for the word's
                     stage-1 (first-sound) target: the word
                     split around the target sound with the
                     sound repeated — CAT at C is
                     "kuh, kuh, at" (Matt's pattern: LOGGER at
                     G is "log — g — g — ger"). The chant in
                     the game is whole / segmented / whole,
                     the closing whole reusing the first clip.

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

The rival's moment (Matt, 2026-12-28) needs clips beyond the
bank: tapping a rival picture (decoding) or the rival key
(encoding) answers with praise — "Good job — almost!" — then
the RIVAL word's own chant. KITE and CAT are bank words;
CITY is not, so it is generated as an extra (EXTRA_WORDS,
manifest `rivals`), and the praise line as a phrase
(PHRASES, manifest `phrases`) — all through the same gate.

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

# The 3-sound bank (reading-words.js): id, word, the stage-1
# target's respelled sound (units[0].sound) and the remainder
# chunk — the word's letters after the first grapheme, spoken
# as one chunk ("at" in CAT, "og" in DOG).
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
    # The second increment (2026-12-28): the 4- and 5-sound
    # bank. Per Matt's pivot the same day, the synthesizer is
    # fed FULL WORDS plus the isolated sound only - never word
    # fragments - so these words ship WHOLE-ONLY (the chant's
    # interim whole / whole / whole form) until the
    # letter-sound rework supplies the sound-repeat middle.
    # Their sound/remainder pairs are recorded for the
    # re-judge tables; no segmented job is built for them
    # (SEG_WORDS below).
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

# Words whose segmented clip ships: the first increment's
# verified set (plus KITE, whose segmented take the rival
# response needs - see RETRY_TEXTS). Segmented jobs are built
# only for these; every other bank word ships whole-only.
SEG_WORDS = {"cat", "dog", "sun", "cup", "bed", "fish",
             "duck", "moon", "cake", "kite"}

# Non-bank words whose clips ship for the rival response:
# id, word, the stage-1 target's respelled sound and the
# remainder chunk, exactly as in WORDS. CITY is SUN's
# decoding rival (and SNAKE's encoding example word).
EXTRA_WORDS = [
    ("city", "city", "sss", "ity"),
]

# Spoken phrases, generated and gated like the word clips:
# id (also the clip's file stem) and the exact words the
# transcript must be. The praise is the rival tap's first
# beat, in each canonical voice.
PHRASES = [
    ("praise-almost", ["good", "job", "almost"]),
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
    "ig": {"ig", "igg"}, "us": {"us", "uhs"}, "en": {"en", "ehn", "enn"}, "up": {"up"},
    "ed": {"ed"}, "ish": {"ish", "esh"}, "uck": {"uck", "uk"},
    "oon": {"oon", "un"}, "ake": {"ake", "ache"},
    "ite": {"ite", "ight", "it"}, "ity": {"ity", "itty"},
    "aco": {"aco", "ako", "ahco", "ahko"},
    "ammer": {"ammer", "amer", "amur", "ammur", "amor", "amher", "amr"},
    "rain": {"rain", "rane", "rein"}, "rog": {"rog", "rogg", "rawg"},
    "rab": {"rab", "rabb", "rob"}, "rum": {"rum"}, "ilk": {"ilk"},
    "est": {"est"}, "nake": {"nake", "nayk"},
    "lane": {"lane", "layn", "lain"},
    "elon": {"elon", "elan", "ellon", "ellen"},
    "emon": {"emon", "eman", "emmon"}, "obot": {"obot", "ohbot"},
    "ango": {"ango", "anggo"},
    "abbit": {"abbit", "abit", "abitt", "abbot", "abbott"},
    "lant": {"lant", "lent", "lahnt"}, "rayon": {"rayon"},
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


def check_phrase(words, transcript):
    toks = norm_tokens(transcript)
    if toks == words:
        return True, "transcript %r is the phrase" % (transcript,)
    return (False, "transcript %r != phrase %r"
            % (transcript, " ".join(words)))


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


def phrase_attempts(pid):
    if pid == "praise-almost":
        return [("Good job — almost!", 100),
                ("Good job, almost!", 100),
                ("Good job! Almost!", 108)]
    return []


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

    jobs = []  # (wid, word, kind, voice, sound, remainder)
    for wid, word, sound, remainder in WORDS + EXTRA_WORDS:
        for voice in VOICES:
            jobs.append((wid, word, "whole", voice, sound, remainder))
            if wid in SEG_WORDS or (wid, word, sound, remainder) in EXTRA_WORDS:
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
    LOOKUP = {w[0]: w for w in WORDS + EXTRA_WORDS}
    for (wid, kind, voice), row in list(results.items()):
        if not row.get("transcript") or kind == "phrase":
            continue
        wobj = LOOKUP[wid]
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
        ("bus", "seg"): "buh, buh, uss",
        ("pig", "seg"): "puh, puh, ihg",
        ("sun", "seg"): "sss, sss, unn",
        ("city", "seg"): "sss, sss, itty",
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

    # 2.7) a documented RETRY family for a clip that failed
    #    its three attempts on real takes (not a synthesis
    #    refusal): KITE's segmented part — the girl passed,
    #    the boy's takes spelled the chunks out as letters
    #    ("K-K-I-T"). KITE is CAT's rival, and the rival tap
    #    chants the rival word anchored on the rival sound,
    #    so this take is the one the rival response needs.
    #    The variants lean on the fuller syllable renderings
    #    the gate already accepts ("kah" for the sound);
    #    the gate itself is unchanged and fully applied.
    #    At most three, then the word honestly stays
    #    whole-only and the rival chant falls back to
    #    whole / whole / whole.
    RETRY_TEXTS = {
        ("kite", "seg"): [("kah, kah, ite", 118),
                          ("kuh, kuh, ite", 108),
                          ("kah, kah, ight", 100)],
    }
    for (wid, kind), tries in sorted(RETRY_TEXTS.items()):
        wobj = LOOKUP[wid]
        word, sound, remainder = wobj[1], wobj[2], wobj[3]
        for voice in VOICES:
            row = results.get((wid, kind, voice))
            if not row or row["pass"] or \
                    row["note"] == "synthesis failed":
                continue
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
                    "note": "documented retry variant %r: %s" % (text, why),
                    "file": dest}
                save_partial()
                print("%s %s %s retry%d: %s (%r)" % (
                    voice, wid, kind, n,
                    "PASS" if ok else "fail: " + why, transcript), flush=True)
                if ok:
                    break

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
    # clips the manifest vouches for are installed — a kind
    # counts only when BOTH voices passed it, so a lone passing
    # take (whose pair failed the gate) never ships.
    import glob
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "word-*.mp3")):
        os.remove(stale)
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "praise-*.mp3")):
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
        seg_ok = whole_ok and "seg" in entry and wid in SEG_WORDS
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
    # The rival extras and the phrases install under their
    # own manifest sections, on the same both-voices rule.
    rivals = {}
    for wid, word, sound, remainder in EXTRA_WORDS:
        whole_ok = all(results.get((wid, "whole", v)) and
                       results[(wid, "whole", v)]["pass"] for v in VOICES)
        if not whole_ok:
            continue
        seg_ok = all(results.get((wid, "seg", v)) and
                     results[(wid, "seg", v)]["pass"] for v in VOICES)
        for kind, okk in (("whole", True), ("seg", seg_ok)):
            if not okk:
                continue
            for voice in VOICES:
                row = results[(wid, kind, voice)]
                dest = os.path.join(
                    REPO, "audio", voice,
                    "word-%s%s.mp3" % (wid,
                                       "-seg" if kind == "seg" else ""))
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(row["file"], "rb") as f, \
                        open(dest, "wb") as g:
                    g.write(f.read())
        rivals[wid] = {"whole": True, "seg": seg_ok}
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
        " * the canonical clips (audio/<voice>/word-<id>[-seg].mp3);",
        " * seg:true adds the stage-1 segmented part. A bank",
        " * word ABSENT there failed the gate and is listed in",
        " * `silent`: its chant is visual-only, never a device",
        " * voice. The 4-5-sound words ship whole-only for now",
        " * (Matt's pivot, 2026-12-28: the synthesizer is fed",
        " * full words plus the isolated sound, never word",
        " * fragments); the letter-sound rework adds their",
        " * sound-repeat middles. `rivals` holds the non-bank",
        " * rival words' clips (the rival tap's chant) and",
        " * `phrases` the gated spoken phrases (the rival tap's",
        " * praise), under the same both-voices rule.",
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
