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

THE PRAISE REBALANCE (Matt, 2026-12-29, from his daughter's
play): she preferred the rival's "Good job — almost!" over
the correct answer's "Great job. You're right." — "Good
job" is the familiar phrase and its delivery sounds more
like praise, so she was gravitating to the almost-answer to
hear it. Word Solve's ladder is rebuilt so praise belongs
to the correct answer alone:
  * correct: "Good job!" + "You're right." — the two halves
    are SLICES of the vouched takes above (PHRASE_SLICES):
    "Good job" is cut from praise-almost's passing take and
    "You're right." from praise-great's, at the sentence
    gap (waveform-measured, never Whisper-timed), so the
    delivery she responds to is the very audio that was
    vouched — never regenerated. The staged slice files
    are installed byte-for-byte, like the letter gate's
    staged winning takes; a lost slice is re-derived from
    its source take by the same documented cut, and gated.
  * rival: NO praise. The answer is a teaching line —
    "Almost! Letter K can go ka too." (encoding: the rival
    letter and the sound it shares) or "Almost! Kite — K
    can go ka too." (decoding: the rival word's own form) —
    then the rival's chant, unchanged. The line validates
    the child's ear (the rival really does make that
    sound) while "Almost!" marks the outcome first.
praise-almost and praise-great stay in PHRASES as the
slices' vouched sources; no response in either subject
speaks them whole any more.

COUNT SOLVE'S REBALANCE (Matt, 2026-12-29, the same
observation, closed the same day): Count's responses still
spoke the old fused ladder after Word's shipped, so its
correct answer now speaks the very same praise-good /
praise-right slices, and its rival answers "Almost!" —
praise-almost's tail, sliced — plus the true fact in
Count's own vocabulary: the landed number's sprite name, a
rel-* phrase ("is one more than", "is one less than",
"is ten more than", "is ten less than", "swaps the digits
of") and the target's sprite name, then the rival's chant.
Only the rel-* glue is newly synthesized; every other unit
is an existing vouched recording.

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
# transcript must be. The tokenizer splits apostrophes, so
# "you're" is expected as you + re.
#   praise-almost / praise-great — the original ladder
#     ("Good job — almost!" / "Great job. You're right."):
#     neither response speaks them any more — Word's plans
#     dropped them in the rebalance and Count Solve's
#     responses followed (below) — but both stays generated
#     and vouched: they are the SLICE SOURCES the shipped
#     lines are cut from.
#   praise-good / praise-right — the correct answer in BOTH
#     subjects: "Good job!" + "You're right.", SLICED from
#     the two takes above (PHRASE_SLICES), never synthesized.
#   almost-* — Word Solve's rival teaching lines: the
#     letter forms (encoding) name the rival letter and the
#     sound it shares; the word forms (decoding) name the
#     rival word, its letter and the shared sound.
#   almost — Count Solve's rival opener: the bare "Almost!",
#     SLICED from praise-almost's tail (PHRASE_SLICES) — the
#     same vouched delivery, with the praise cut away.
#   rel-* — Count Solve's rival fact phrases, the glue of
#     "<landed> is one more than <target>": the number names
#     around them are the counting sprites' own slices, so
#     only the relation itself is a phrase clip. rel-swap's
#     line reads "<landed> swaps the digits of <target>".
# Two heard-spelling notes, both measured, not assumed:
#   * after "Letter C can go", Whisper spells the /ka/ sound
#     "cah" in every take (6 of 6, both voices, three
#     speeds) — the same sound the K line is heard as "ka"
#     for. almost-c-ka's gate therefore expects "cah": it
#     is the /ka/, spelled with the letter just named.
#   * a bare /s/ hiss is spelled by Whisper as a run of
#     s's of unstable length ("sss", "ssssss", "ss");
#     check_phrase squeezes any all-s token to "sss"
#     before comparing (the letter gate's ay y-run rule,
#     same reasoning). A lone "s" token — Whisper's letter
#     name rendering ("S-2") — still fails: a hiss is a
#     run, a letter name is not.
PHRASES = [
    ("praise-almost", ["good", "job", "almost"]),
    ("praise-great", ["great", "job", "you", "re", "right"]),
    ("praise-good", ["good", "job"]),
    ("praise-right", ["you", "re", "right"]),
    ("almost-k-ka", ["almost", "letter", "k", "can", "go", "ka", "too"]),
    ("almost-c-ka", ["almost", "letter", "c", "can", "go", "cah", "too"]),
    ("almost-c-ss", ["almost", "letter", "c", "can", "go", "sss", "too"]),
    ("almost-kite", ["almost", "kite", "k", "can", "go", "ka", "too"]),
    ("almost-city", ["almost", "city", "c", "can", "go", "sss", "too"]),
    ("almost", ["almost"]),
    ("rel-one-more", ["is", "one", "more", "than"]),
    ("rel-one-less", ["is", "one", "less", "than"]),
    ("rel-ten-more", ["is", "ten", "more", "than"]),
    ("rel-ten-less", ["is", "ten", "less", "than"]),
    ("rel-swap", ["swaps", "the", "digits", "of"]),
]

# The tap lines (Matt's go, 2027-01-01): "tap" alone is
# Count decoding's first prompt beat (counting-voices'
# speakPrompt loads audio/<voice>/tap.mp3 and collapses
# to the name alone until it lands); "tap-letter-<letter>"
# is Word decoding stage 4's spoken instruction, the line
# the guide's phrase door and its Hear again replay have
# been waiting on. The instruction names the letter —
# its job is pointing at the key — and a line that uses
# only the name gives it its title (Matt, 2027-01-01):
# "Tap letter C", never bare "Tap C".
PHRASES += [("tap", ["tap"])] + [
    ("tap-letter-" + c, ["tap", "letter", c])
    for c in "abcdefghijklmnopqrstuvwxyz"]

# Documented spelling variants of a phrase's gate tokens:
# pid -> further token lists check_phrase accepts, each one
# measured, never assumed (the phrase gate's counterpart of
# the letter gate's HOMOPHONES table).
#   almost-city: the letter name C is spelled "sea" by
#     Whisper in EVERY "can go" take — 11+ takes, both
#     voices, speeds 92-108, period/comma/dash shapes and
#     even a "Cee" feed (2027-01-01, the can-go
#     regeneration). "Sea" is the name's homophone: the
#     take was synthesized from the exact line, the sound
#     in the letter-name slot is the name itself, and no
#     listener can hear a difference. Under the old "says"
#     wording Whisper wrote "C"; the sentence-like "can
#     go" context is what tips its spelling to the word.
PHRASE_VARIANTS = {
    "almost-city": [["almost", "city", "sea", "can", "go",
                     "sss", "too"]],
}

# Phrases that are CUTS of another phrase's vouched take,
# never synthesized: pid -> (source pid, which end). The
# cut lands at the source's sentence gap — its longest
# internal silence (>= 0.2 s at the pipeline's -35 dB
# detector) — split at the gap's midpoint, so no speech is
# clipped and no boundary is ever taken from a transcript
# timestamp. "Good job" is praise-almost's head; "You're
# right." is praise-great's tail. The staged slice
# (<voice>-<pid>-slice-p.mp3) is the canonical artifact:
# installed byte-for-byte; re-derived by this same cut
# when missing, then gated like any phrase.
PHRASE_SLICES = {
    "praise-good": ("praise-almost", "head"),
    "praise-right": ("praise-great", "tail"),
    "almost": ("praise-almost", "tail"),
}

# Plausible-duration windows per phrase (seconds): the
# default fits the short praise lines; the almost lines
# run six words plus a held sound, and the slices are
# single beats of their sources.
PHRASE_WINDOWS = {
    "tap": (0.25, 1.2),
    "praise-good": (0.3, 1.6),
    "praise-right": (0.3, 1.6),
    "almost": (0.3, 1.6),
    "rel-one-more": (0.4, 2.5),
    "rel-one-less": (0.4, 2.5),
    "rel-ten-more": (0.4, 2.5),
    "rel-ten-less": (0.4, 2.5),
    "rel-swap": (0.4, 2.5),
    "almost-k-ka": (1.5, 4.5),
    "almost-c-ka": (1.5, 4.5),
    "almost-c-ss": (1.5, 4.5),
    "almost-kite": (1.5, 4.5),
    "almost-city": (1.5, 4.5),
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


def _silence_gaps(path):
    """(start, end) silence gaps at the pipeline's detector
    settings (-35 dB, >= 0.05 s) — the same ears process()
    trims with."""
    det = subprocess.run(
        ["ffmpeg", "-i", path, "-af",
         "silencedetect=noise=-35dB:d=0.05", "-f", "null", "-"],
        capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", det)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", det)]
    gaps = list(zip(starts, ends))
    if len(starts) > len(ends):
        # A silence that runs to the file's end has a start
        # but no end; pair it with the duration.
        gaps.append((starts[-1], duration(path)))
    return gaps


def slice_segment(src, end_wanted, dest):
    """Cut a PHRASE_SLICES segment (the head or the tail)
    out of a vouched phrase take at its sentence gap: the
    longest internal silence of >= 0.2 s, split at its
    midpoint — waveform-measured, never Whisper-timed, so
    no speech is clipped. The cut then gets a silence trim
    in process()'s spirit (20 ms of air kept, measured
    against the speech segments — a word-final stop's
    closure gap must not cost the word its burst) but NO
    loudnorm: the segment keeps its source's exact level
    and delivery — it is the vouched audio, shortened,
    nothing re-rendered."""
    total = duration(src)
    gaps = [(s, e) for (s, e) in _silence_gaps(src)
            if s > 0.05 and e < total - 0.05 and e - s >= 0.2]
    if not gaps:
        return None
    gs, ge = max(gaps, key=lambda g: g[1] - g[0])
    mid = (gs + ge) / 2.0
    lo, hi = (0.0, mid) if end_wanted == "head" else (mid, total)
    tmp = dest + ".tmp.mp3"
    run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af",
         f"atrim=start={lo:.3f}:end={hi:.3f},asetpts=PTS-STARTPTS",
         "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame",
         "-b:a", "48k", tmp])
    ttotal = duration(tmp)
    gaps = _silence_gaps(tmp)
    # The trim keeps 20 ms of air at each end — measured
    # against the SPEECH, not the last gap: a word-final
    # stop's closure is a genuine micro-silence inside the
    # word ("right" closes before its burst), and trimming
    # at the last gap's start would amputate the burst.
    # The finish is the end of the last speech segment:
    # the final gap's start when the cut ends in silence,
    # the file's end when it ends in speech.
    begin = max(0.0, gaps[0][1] - 0.02) \
        if gaps and gaps[0][0] <= 0.001 else 0.0
    finish = min(ttotal, gaps[-1][0] + 0.02) \
        if gaps and gaps[-1][1] >= ttotal - 0.03 else ttotal
    run(["ffmpeg", "-y", "-v", "error", "-i", tmp, "-af",
         f"atrim=start={begin:.3f}:end={finish:.3f},"
         "asetpts=PTS-STARTPTS,afade=t=in:d=0.005",
         "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame",
         "-b:a", "48k", dest])
    os.remove(tmp)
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
    # Whisper spells the word "ten" as the numeral "10" when
    # it feels like it (measured, 2026-12-29: girl rel-ten-less
    # 3 of 3 takes, boy rel-ten-less 2 of 3) — the clip says
    # the right SOUND; the numeral is the same word written
    # in digits, the HOMOPHONES reasoning one level down.
    # Only "10" is mapped: it is the one numeral Whisper
    # produced for a word in this inventory, and no gated
    # text in the script means anything else by it.
    text = re.sub(r"\b10\b", " ten ", text)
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


def check_phrase(words, transcript, alt=()):
    toks = norm_tokens(transcript)
    # A bare hiss is spelled as an s-run of unstable length;
    # squeeze any all-s token to the canonical "sss" (see
    # the PHRASES note). Nothing else is squeezed: "letter"
    # is not a run, and a lone "s" stays a letter name.
    toks = ["sss" if len(t) >= 2 and set(t) == {"s"} else t
            for t in toks]
    if toks == words:
        return True, "transcript %r is the phrase" % (transcript,)
    for variant in alt:
        if toks == variant:
            return (True, "transcript %r is the phrase under a "
                    "documented spelling variant" % (transcript,))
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
    if pid == "almost-k-ka":
        # The fourth rung is the can-go regeneration's
        # measured fix (2027-01-01): at 100-108 the girl's
        # /ka/ after "can go" is spelled "cah" by Whisper
        # (2 of 2); at 92 the same text is heard "ka".
        return [("Almost! Letter K can go ka too.", 100),
                ("Almost! Letter K can go ka too!", 108),
                ("Almost! Letter K can go ka, too.", 95),
                ("Almost! Letter K can go ka too.", 92)]
    if pid == "almost-c-ka":
        return [("Almost! Letter C can go ka too.", 100),
                ("Almost! Letter C can go ka too!", 108),
                ("Almost! Letter C can go ka, too.", 95)]
    if pid == "almost-c-ss":
        return [("Almost! Letter C can go sss too.", 100),
                ("Almost! Letter C can go ss too.", 100),
                ("Almost! Letter C can go sss too!", 108)]
    if pid == "almost-kite":
        # Fourth rung likewise: the boy's /ka/ after "can
        # go" is spelled "kah" at 100-108 (2 of 2); the
        # period text at 92 is heard "ka" (2027-01-01).
        return [("Almost! Kite — K can go ka too.", 100),
                ("Almost! Kite. K can go ka too.", 100),
                ("Almost! Kite — K can go ka too!", 108),
                ("Almost! Kite. K can go ka too.", 92)]
    if pid == "almost-city":
        # The period variant (a2) is the girl's passing rung
        # and the comma variant (a3) the boy's: after "City"
        # the bare hiss is the hardest render in the set —
        # Whisper lexicalizes it as a letter ("C-2"/"S-2")
        # on the plain dash rung in both voices.
        return [("Almost! City — C can go sss too.", 100),
                ("Almost! City. C can go sss too.", 100),
                ("Almost! City — C can go sss, too!", 108)]
    if pid == "tap":
        return [("Tap.", 100), ("Tap!", 100), ("Tap.", 108)]
    if pid.startswith("tap-letter-"):
        # "Tap letter C": the letter wears its title (see
        # the PHRASES note); the bare letter is fed as the
        # capital it is, at the family's three speeds.
        letter = pid[len("tap-letter-"):].upper()
        return [("Tap letter %s." % letter, 100),
                ("Tap letter %s!" % letter, 100),
                ("Tap letter %s." % letter, 108)]
    if pid.startswith("rel-"):
        # A relation fragment, fed as the fragment it is: in
        # play it sits between two sprite number names, so
        # the takes are the bare glue at three speeds.
        text = {"rel-one-more": "is one more than",
                "rel-one-less": "is one less than",
                "rel-ten-more": "is ten more than",
                "rel-ten-less": "is ten less than",
                "rel-swap": "swaps the digits of"}[pid]
        return [(text, 100), (text, 95), (text, 108)]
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

    # 2.8) phrases: the spoken lines, one clip per voice —
    #    synthesized, processed and gated exactly like a word
    #    clip (the gate is exact: the transcript IS the
    #    phrase's words, nothing more, nothing else), except
    #    the PHRASE_SLICES pair, which is cut from its vouched
    #    source take and gated on the cut bytes.
    for pid, words in PHRASES:
        for voice in VOICES:
            row = results.get((pid, "phrase", voice))
            if row and row["pass"]:
                continue
            if pid in PHRASE_SLICES:
                # A slice is never synthesized: the staged
                # slice installs byte-for-byte; a missing one
                # is re-derived from its source's vouched
                # take by the documented cut. Either way the
                # gate judges the exact bytes that would ship.
                src_pid, end = PHRASE_SLICES[pid]
                dest = os.path.join(
                    staging, "%s-%s-slice-p.mp3" % (voice, pid))
                if not (os.path.exists(dest)
                        and os.path.getsize(dest) > 2000):
                    src_row = results.get((src_pid, "phrase", voice))
                    if not src_row or not src_row.get("pass"):
                        print("%s %s slice: source %s not vouched"
                              % (voice, pid, src_pid), flush=True)
                        continue
                    if slice_segment(src_row["file"], end, dest) is None:
                        print("%s %s slice: no sentence gap in source"
                              % (voice, pid), flush=True)
                        continue
                dur = duration(dest)
                transcript = transcribe(dest)
                ok, why = check_phrase(words, transcript)
                lo, hi = PHRASE_WINDOWS.get(pid, (0.4, 3.0))
                if not (lo <= dur <= hi):
                    ok, why = False, "implausible duration %.2fs" % dur
                results[(pid, "phrase", voice)] = {
                    "word": pid, "kind": "phrase", "voice": voice,
                    "pass": ok, "attempts": 1,
                    "transcript": transcript,
                    "text": "slice of %s (%s)" % (src_pid, end),
                    "speed": 100, "duration": round(dur, 2),
                    "note": why, "file": dest}
                save_partial()
                print("%s %s slice: %s (%r)" % (
                    voice, pid,
                    "PASS" if ok else "fail: " + why, transcript),
                    flush=True)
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
                ok, why = check_phrase(words, transcript,
                                       PHRASE_VARIANTS.get(pid, ()))
                lo, hi = PHRASE_WINDOWS.get(pid, (0.4, 3.0))
                if not (lo <= dur <= hi):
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
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "almost-*.mp3")):
        os.remove(stale)
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "almost.mp3")):
        os.remove(stale)
    for stale in glob.glob(os.path.join(REPO, "audio", "*", "rel-*.mp3")):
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
        " * gated spoken phrases (the subjects' praise and",
        " * Word Solve's rival teaching lines), under the",
        " * same both-voices rule.",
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
