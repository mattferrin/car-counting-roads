#!/usr/bin/env python3
"""Generate Word Solve LETTER clips — the letter SOUNDS the
decoding keyboard speaks on a key tap, and the letter NAMES
the encoding keyboard speaks on a minor-key tap and as the
wrong-pick's minimal feedback — in the approved Q1 voices,
and VERIFY every clip with Whisper before it may ship.

Why: those taps were the word page's last device-speech
paths (Matt, 2026-12-28: the machine text-to-speech voice
is not good enough anywhere in Word Solve). The fix is the
app's own rule — canonical-or-silent: pre-generated clips in
the two canonical voices (boy avocado_v2:qvd_02430 / girl
avocado_v2:qvd_01406, the pair approved 2026-12-17 for
counting), processed exactly like the counting and word
clips (silence-trim, loudnorm I=-18 TP=-3, 24 kHz mono),
never a device substitute. A sound or name whose clips fail
the gate in either voice is left out of the manifest and
its tap is SILENT in the game. One declared exception: a
sound in SOUND_SINGLE_VOICE (ay, the boy's alone — see its
ladder below) counts on its one voice, and its manifest
entry names that voice so the app resolves every slot to
that voice's clip.

The sound set is every sound string the page can speak:
the 26 letters' default sounds (reading-words.js
LETTER_SOUNDS) plus every unit sound in the word bank
(a word's own letters speak the sound they make IN that
word — sh in FISH, oo in MOON...). The name set is the 26
letters.

VERIFICATION GATE (the point of this script, the word
script's gate carried over): every processed clip is
transcribed with the local faster-whisper small.en and must
pass:
  * sound: every transcript token is an accepted rendering
    of that sound (the tables below — Whisper writes a pure
    /k/ as "cuh", "kah" or just "K."), at least one token is
    present, and no token is a different real word (the
    "cuckoo" failure). A bare letter symbol is Whisper's
    rendering of the fully clipped stop — the same basis on
    which "k" was accepted for "kuh" in the word clips.
  * name: the whole transcript, lowercased and punctuation-
    stripped, IS one of the letter name's accepted
    renderings ("bee", "B", "be" for B) — the whole-word
    rule, with the name's own spellings documented per
    letter.
A failed clip is regenerated with the next variant
(respelling / speed) up to 3 attempts, plus a rescue pass
for strings the TTS language detector refuses outright
(no audio ever existed to verify, so the attempts were
never really spent — the word script's rescue rule). A
sound or name that still fails is FLAGGED in the report
and left out of the manifest rather than shipped as a bad
take.

The run is RESUMABLE: transcripts are checkpointed to
<work>/transcripts.jsonl and judgments to
<work>/verification-partial.json as they land, and attempt
files already in <work>/staging are reused.

Run with the Whisper venv python (faster-whisper lives
there):
  ~/.venvs/nw/bin/python scripts/generate-letter-clips.py [--work DIR]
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

# Every sound string the word page can speak (see the
# header): the respelling is the synthesis text, and the
# set is how Whisper may render that sound — a token
# outside the set fails the clip, which is what keeps a
# different real word out. Repeated letters are squeezed
# to at most two before comparison, so "ssss" and "sss"
# are the same rendering.
SOUND_TOKENS = {
    "ah":  {"ah", "aah", "a"},
    "aw":  {"aw", "aww"},
    "ay":  {"ay", "a", "ey", "ayy"},
    "bbb": {"bbb", "bb", "buh", "ba", "bah", "bu", "b"},
    "buh": {"buh", "ba", "bah", "bu", "b"},
    "duh": {"duh", "da", "dah", "du", "d"},
    "eh":  {"eh", "ehh", "e"},
    "er":  {"er", "err", "ur"},
    "eye": {"eye", "i"},
    "fff": {"fff", "ff", "f"},
    "guh": {"guh", "ga", "gah", "gu", "g"},
    "huh": {"huh", "ha", "hah", "hu"},
    "ih":  {"ih", "i"},
    "juh": {"juh", "ja", "jah", "ju", "j"},
    "kuh": {"kuh", "cuh", "ku", "ka", "kah", "cah", "keh", "k"},
    "kwuh": {"kwuh", "kwa", "kwah", "kwu"},
    "ks":  {"ks", "kss", "x", "ecks", "eks", "ex"},
    "lll": {"lll", "ll", "l", "el", "ell"},
    "mmm": {"mmm", "mm", "m", "hmm", "um"},
    "ng":  {"ng", "nng", "ing"},
    "nnn": {"nnn", "nn", "n", "en"},
    "oh":  {"oh", "o", "owe"},
    "ooo": {"ooo", "oo", "ooh", "u"},
    "puh": {"puh", "pa", "pah", "pu", "p"},
    "rrr": {"rrr", "rr", "r"},
    "shh": {"shh", "sh"},
    "sss": {"sss", "ss", "s", "hiss"},
    "tuh": {"tuh", "ta", "tah", "tu", "t"},
    "uh":  {"uh", "uhh", "a"},
    "vvv": {"vvv", "vv", "v", "vuh", "va", "vah", "vu"},
    "wuh": {"wuh", "wa", "wah", "wu", "w"},
    "yuh": {"yuh", "ya", "yah", "yu", "y"},
    "zzz": {"zzz", "zz", "z"},
}
# Directed attempt families for sounds whose plain
# respelling produces the wrong SOUND, not just a wrong
# take. sss (Matt, 2026-12-29): fed "sss", the TTS sustains
# the fricative for 2.4 s (boy) / 3.0 s (girl) — a long,
# intense hiss that lands twice in every S-anchored chant
# and reads as disconcerting, not as the short, kind
# phonics s. Fed "ss" it gives the short light s instead
# (0.89 s boy / 0.50 s girl as shipped — the stop family's
# neighbourhood is kuh 0.38, tuh 0.34, puh 0.45, and a
# fricative runs somewhat longer), and Whisper renders it
# as the bare letter "S", the accepted bare-letter basis.
# Brevity is part of this sound's
# correctness, so SOUND_MAX_DUR caps its gate window: a
# take over a second is the defect returning and fails
# however clean its transcript is.
SOUND_ATTEMPTS = {
    "sss": [("ss", 100), ("ss", 118), ("s", 118)],
    # vvv (Matt's ear, 2026-12-30): fed "vvv", the
    # synthesizer reads the letter NAME three times —
    # "vee, vee, vee" — not the /v/ phoneme. It shipped
    # because Whisper writes the name-trio "VVV.", which
    # the accepted bare-run token could not tell apart
    # from a sustained buzz (the boy take runs 1.83 s,
    # the girl 1.45 s, against the stop family's ~0.4 s).
    # The fix is the stop family's own form: the
    # dictionary respelling "vuh" (kuh / tuh / puh …) on
    # the same speed ladder. "vee" is not in vvv's
    # accepted set, so a take that still renders the name
    # fails the gate on its transcript; SOUND_MAX_DUR
    # below is the second guard — three name syllables
    # cannot fit under a second, so an over-long take is
    # the defect returning and fails however clean its
    # transcript looks.
    "vvv": [("vuh", 100), ("vuh", 118), ("vuh", 90)],
    # ks (Matt's ear, 2026-12-30): the shipped pair was
    # the "kss" family's — boy 1.69 s ("KSS."), girl
    # 1.86 s of sustained hiss ("KSSSSSSSS") — the set's
    # longest, and unreliable in the way those numbers
    # hint: fresh "kss" renders swing between a clean
    # cluster, z-hiss blowouts and foreign words, and on
    # the X key it did not reliably read as the X sound.
    # His own hypothesis "ehcs" reads as the four letter
    # NAMES in both voices (1.3–2.5 s) — the spelled-out
    # failure, not a cluster. The audition that replaced
    # it (~/workspace/x-sound-audition) ran the ladder's
    # whole /ks/ family in both voices; the winner is
    # the single-syllable respelling "ecks" at speed
    # 118: 11 of 12 takes the clipped cluster at
    # 0.46–0.68 s, no hiss tails, no foreign words —
    # boy take 0.50 s, girl take 0.46 s, both rendering
    # as the bare letter basis "X.", and his ear picked
    # it outright ("completely reliable... perfect").
    # The honest subtlety, recorded rather than hidden:
    # /ɛks/ IS the letter's name sound, so Whisper
    # cannot tell a clipped cluster from a clipped name
    # reading — the transcripts prove a single syllable
    # at isolated-sound duration, and SOUND_MAX_DUR
    # below is the guard that keeps it one (the
    # drawn-out name readings ran 1.29–2.51 s).
    "ks": [("ecks", 118), ("ecks", 100), ("ecks", 90)],
}
SOUND_MAX_DUR = {"sss": 1.0, "vvv": 1.0, "ks": 1.0}

# Attempt-3 synthesis variants for the sounds whose plain
# respelling is the likeliest to be refused or misread.
SOUND_VARIANTS = {
    "ng": ("nnng", 100), "ooo": ("ooh", 100),
    "er": ("errr", 100), "shh": ("shhh", 100), "ay": ("ay", 90),
    "eye": ("eye", 90), "uh": ("uh", 90), "ah": ("ah", 90),
}

# The 26 letter names: the synthesis spelling (attempt 2 —
# attempt 1 is the letter character itself, attempt 3 the
# character slower) and the accepted whole transcripts.
NAME_SPELLING = {
    "a": "ay", "b": "bee", "c": "cee", "d": "dee", "e": "ee",
    "f": "eff", "g": "jee", "h": "aitch", "i": "eye", "j": "jay",
    "k": "kay", "l": "el", "m": "em", "n": "en", "o": "oh",
    "p": "pee", "q": "cue", "r": "ar", "s": "ess", "t": "tee",
    "u": "you", "v": "vee", "w": "double you", "x": "ex",
    "y": "why", "z": "zee",
}
NAME_TOKENS = {
    "a": {"a", "ay"}, "b": {"b", "bee", "be"},
    "c": {"c", "see", "sea"}, "d": {"d", "dee"},
    "e": {"e", "ee"}, "f": {"f", "ef", "eff"},
    "g": {"g", "gee", "jee"}, "h": {"h", "aitch", "haitch"},
    "i": {"i", "eye"}, "j": {"j", "jay"}, "k": {"k", "kay"},
    "l": {"l", "el", "ell", "elle"}, "m": {"m", "em"},
    "n": {"n", "en"}, "o": {"o", "oh", "owe"},
    "p": {"p", "pee", "pea"}, "q": {"q", "cue", "queue", "cu"},
    "r": {"r", "ar", "are"}, "s": {"s", "ess", "es"},
    "t": {"t", "tee", "tea"}, "u": {"u", "you", "yu"},
    "v": {"v", "vee"}, "w": {"w", "double u", "double you"},
    "x": {"x", "ex", "eks"}, "y": {"y", "why"},
    "z": {"z", "zee", "zed"},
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
        # A very short raw take can be a few hundred bytes;
        # the floor only screens out empty refusals.
        if os.path.exists(path) and os.path.getsize(path) > 600:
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


def check_sound(sound, transcript):
    toks = [squeeze(t) for t in norm_tokens(transcript)]
    if not toks:
        return False, "empty transcript"
    allowed = SOUND_TOKENS[sound]
    foreign = [t for t in toks if t not in allowed]
    if foreign:
        return False, "foreign token(s) %s in %r" % (foreign, transcript)
    return True, "ok"


def check_name(letter, transcript):
    heard = " ".join(norm_tokens(transcript))
    if heard in NAME_TOKENS[letter]:
        return True, "transcript %r is the name" % (transcript,)
    return (False,
            "transcript %r != name %r" % (transcript, letter))


# A documented RETRY family for the four bank-relevant
# sounds the first rounds left silent (Matt's chant rework,
# 2026-12-28): the chant's sound-repeat middle made ay, ih,
# uh and er load-bearing (cake/train/snake anchor on ay,
# pig/fish/milk on ih, sun/bus/drum on uh, hammer on er),
# so each gets ONE bounded fresh round — new respelling
# families, both voices, at most three attempts, the gate
# itself unchanged and fully applied. A unit whose retry
# still fails stays silent, honestly. ay's entry was
# RETIRED 2026-12-29: its winning rung ("ey", 100) passed
# this gate but failed Matt's ear (see SOUND_EDGE below),
# so the family no longer runs. (A long-A recipe has
# since passed AND his ear accepted it — the boy voice
# only; see the ay bullet at SOUND_EDGE. This family
# still does not run for ay.)
SOUND_RETRY = {
    "ih": [("ihh", 85), ("ih", 118), ("ihh", 108)],
    "uh": [("uhh", 118), ("uh", 118), ("uhh", 85)],
    "er": [("err", 100), ("urr", 100), ("er", 85)],
}

# The EDGE-CASE EXPERIMENT pass (Matt, 2026-12-29): the
# variant SPACE worked deliberately for the sounds the
# earlier rounds left silent — respelling families, speeds,
# punctuation/capitalization prosody variants, the article
# "a" for the schwa, and the sss brevity lever for zzz —
# at most six attempts per sound x voice, every attempt
# logged, the gate unchanged. The ladders below are that
# experiment's, verbatim, for the four sounds it moved and
# kept; the winning takes it found are staged under the
# pass's own e-file names, so a re-run reuses the exact
# verified bytes (fresh takes at earlier rungs are gated
# the same way if a staged file is ever lost):
#   ay  — WON then REVOKED, then WON BOY-ONLY (Matt's
#         ear, 2026-12-29): both voices first passed on
#         ("ey", 100) (boy "A", girl "EY") and the win
#         shipped, but in CAKE's chant the take articulates
#         the letter NAMES — "E Y. A. E Y" — not the long-A
#         vowel the word makes. The ear overruled the gate,
#         the win was reverted, and the "ey" recipe stays
#         RETIRED: it is not in this ladder and must never
#         be re-added. The one bounded retry the revocation
#         allowed failed on the merits in both voices:
#         "ai" renders the wrong vowel outright ("AI",
#         /aɪ/) at speeds 100 and 118, "eigh" renders
#         "EHH." (boy) / "E A H." (girl); with "ay" itself
#         rendering "I" and "ayy" rendering "Aiiii", every
#         spelling family for a bare long-A was on record
#         as tried. (Retry log: ~/workspace/letter-clips-
#         work/ay-retry-results.json.) What finally passed
#         is a different construction, auditioned as
#         candidates only: the whole-word input "eh" at
#         speed 118 in the BOY voice — the gate heard "A."
#         and Matt's ear accepted it the same day ("the
#         only one that's really good is the boy's"). The
#         girl voice has NO passing take: her "eh" family
#         is the hesitation vowel at every speed tried,
#         the macron input returns no audio at all, and
#         slices of her "eight" / "sleigh" never earned
#         his pass. He DEFERRED her ay — a whole-word
#         extraction idea of his, parked, not pursued —
#         and his mechanism call was that the boy take
#         serves BOTH voice slots wherever ay sounds. So
#         ay is declared in SOUND_SINGLE_VOICE below: its
#         only ladder is the boy's one rung, ("eh", 118);
#         the staged e1 file holds the exact audition
#         bytes his ear passed (~/workspace/ay-audition/
#         ay-eh-boy-v1.mp3, 0.85 s), so a re-run reuses
#         them verbatim. Whisper renders those very bytes
#         two ways — the audition's pass heard "A.", this
#         script's pass hears a sustained y-run
#         ("ayyyyy…", squeezed "ayy") — both are its
#         renderings of the same bare long-A, so the
#         squeezed y-run stands in ay's accepted set; the
#         articulation itself is vouched by the ear, as
#         always (the gate cannot judge articulation).
#         No girl take is ever synthesized
#         for ay; and the manifest entry names the boy, so
#         the app resolves both chant slots and every key
#         tap to his clip by construction. ay leaves the
#         silent set: cake / train / snake / plane /
#         crayon middles voice it (the boy in both slots)
#         and its key taps speak.
#   uh  — boy ("uhh", 100); girl on the article ("a", 100)
#         -> "A": the article IS the schwa, the clever
#         route around her open "Ahhh" rendering. (The
#         pair is uneven — boy 1.05 s, girl 0.42 s.)
#   zzz — BOTH voices on ("zz", 100) -> "ZZ": the brevity
#         lever from the sss fix; "zzz" sustained 4-5.7 s
#         buzzes in the boy voice and never passed.
#   ks  — RETIRED from this pass 2026-12-30: the takes
#         this ladder shipped (boy "kss" @100, 1.69 s,
#         "KSS."; girl "kss" @100, 1.86 s of sustained
#         hiss) were the set's longest and, per Matt's
#         ear on the X key, unreliable — fresh "kss"
#         renders would not hold the cluster. The
#         replacement is a directed family, not an edge
#         ladder (see SOUND_ATTEMPTS): the respelling
#         "ecks" at speed 118, auditioned against fresh
#         "kss", plain "ks" and "cks" in both voices and
#         picked by his ear as completely reliable. The
#         old ladder is removed rather than kept as a
#         fallback: if "ecks" ever fails everywhere, ks
#         goes silent instead of resurrecting "kss".
#   er  — boy only, ("urr", 118) -> "...er."; the girl
#         voice's r-colored schwa collapses to "Ugh." or
#         expands to the phrase "You are" on every recipe,
#         so er stays silent under the both-voices rule
#         and this entry keeps the boy take on record.
# ih and kwuh won nothing in either voice and carry no
# entry: ih's direct spellings ("ih", "ih.", "Ih") are
# refused by the synthesizer outright and "ihh" renders
# as other sounds ("Eek", "Ew", "ICH"); kwuh renders only
# as "Qua" / "Cool" and its k-spellings are refused. The
# experiment log (~/workspace/letter-clips-experiment) is
# their record; the design avoidance stands — whole /
# whole chants on ih anchors, silent key taps. The silent
# set is {ih, kwuh}: ay left it, boy-only (see its bullet
# above).
SOUND_EDGE = {
    "ay": [("eh", 118)],
    "uh": [("uhh", 100), ("uh", 118), ("a", 100),
           ("a", 85), ("uh", 85), ("Uh", 100)],
    "er": [("err", 118), ("ur", 118), ("err", 85),
           ("er.", 100), ("urr", 118), ("Er", 100)],
    "zzz": [("zz", 100), ("zz", 118), ("z", 118),
            ("zzz", 118), ("zz", 85), ("Zzz", 100)],
}

# Declared SINGLE-VOICE sounds: a sound here counts on its
# one named voice alone — the both-voices install rule is
# waived for it by Matt's explicit decision, recorded at
# its ladder above — and its manifest entry names the
# voice instead of true, so the app resolves every slot
# (chant alternation, blends, key taps, warming) to that
# voice's clip by construction. Only the named voice ever
# gets a job for the sound: no take is synthesized for the
# other voice, and a stray passing row for it (the revoked
# "ey" girl row still sits in the checkpoint) never
# installs.
SOUND_SINGLE_VOICE = {"ay": "boy"}

# Clips produced by the 'says' FRAME instead of the
# isolated ladder: the voice utters the sound as its own
# standalone element after 'says', primed by the frame to
# be the sound as it occurs in the carrier word ("S in
# such says suh" \u2014 the frame's final element is the
# harvest; nothing is cut out of the carrier word). The
# isolated ladder could not make these: the girl's sss
# ladder takes said the NAME ("ess"), the same failure
# class as the flat name-A (the spelling gate cannot hear
# it). A regeneration vouches a frame-produced (sound,
# voice) on this record and leaves its file untouched \u2014
# the harvest is re-made by the frame, never by the
# ladder.
#
# ("sss", "girl"): Matt's ear passed the shipped cut
# outright (2027-01-02: "nearly perfect \u2014 or as perfect
# as I know. This is good."). The cut enters the element's
# real S at its steady portion; the first harvests carried
# a /z/ remnant of "says" and a false-start S, both
# removed before the pass.
#
# ("lll", both voices): the same frame in "lucky". The
# ladder's L takes were the continuant family's excess in
# miniature \u2014 the girl's a 0.99s single hold, the boy's
# a 1.44s 4-burst take; the harvests are single short
# utterances (girl 0.49s, boy 0.41s), the stop family's
# neighbourhood. Matt's ear passed both outright
# (2027-01-02: "This is perfect. The contenders are
# working. You can run with them.").
FRAME_PRODUCED = {("sss", "girl"): "S in such says suh.",
                  ("lll", "girl"): "L in lucky says luh.",
                  ("lll", "boy"): "L in lucky says luh."}

# The name twin of SOUND_SINGLE_VOICE: a letter NAME only
# one voice says truly. The girl's name-A is a flat vowel,
# not the name "ay" — the spelling gate cannot hear it
# (NAME_TOKENS lets "a" pass for a flat take, the same
# blindness as the sounds above) — but Matt's ear caught
# it on the CAKE page (2027-01-01): after a correct
# submit, the sequence's lead name sounded wrong whenever
# the girl led. The boy's take is a true "ay"; the name
# resolves to his voice alone, and the girl's file is not
# part of the bank.
NAME_SINGLE_VOICE = {"a": "boy"}


def sound_voices(key):
    only = SOUND_SINGLE_VOICE.get(key)
    return [only] if only else list(VOICES)


def name_voices(key):
    only = NAME_SINGLE_VOICE.get(key)
    return [only] if only else list(VOICES)


# ---------------- attempts ----------------

def sound_attempts(sound):
    if sound in SOUND_ATTEMPTS:
        return SOUND_ATTEMPTS[sound]
    variant = SOUND_VARIANTS.get(sound, (sound, 90))
    return [(sound, 100), (sound, 118), variant]


def name_attempts(letter):
    return [(letter.upper(), 100), (NAME_SPELLING[letter], 100),
            (letter.upper(), 95)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=os.path.expanduser(
        "~/workspace/letter-clips-work"))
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
                results[(row["kind"], row["key"], row["voice"])] = row

    def save_partial():
        with open(partial_path, "w") as f:
            json.dump([results[k] for k in sorted(results)], f, indent=1)

    jobs = []  # (kind, key, voice) — kind: sound | name
    for sound in SOUND_TOKENS:
        for voice in sound_voices(sound):
            jobs.append(("sound", sound, voice))
    for letter in NAME_SPELLING:
        for voice in name_voices(letter):
            jobs.append(("name", letter, voice))

    def judge(kind, key, transcript, dur):
        if kind == "sound":
            ok, why = check_sound(key, transcript)
            lo, hi = 0.08, 3.0
            if key in SOUND_MAX_DUR:
                hi = min(hi, SOUND_MAX_DUR[key])
        else:
            ok, why = check_name(key, transcript)
            lo, hi = 0.15, 2.5
        if not (lo <= dur <= hi):
            ok, why = False, "implausible duration %.2fs" % dur
        return ok, why

    def attempts_for(kind, key):
        return (sound_attempts(key) if kind == "sound"
                else name_attempts(key))

    for attempt in (1, 2, 3):
        pending = []
        for job in jobs:
            row = results.get(job)
            if row and (row["pass"] or row["attempts"] >= attempt):
                continue
            pending.append(job)
        if not pending:
            continue

        def synth(job):
            kind, key, voice = job
            text, speed = attempts_for(kind, key)[attempt - 1]
            dest = os.path.join(
                staging, "%s-%s-%s-a%d-p.mp3" % (voice, kind, key, attempt))
            if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                return job, text, speed, dest, duration(dest)
            name = "%s-%s-%s-a%d.mp3" % (voice, kind, key, attempt)
            rel = os.path.relpath(os.path.join(staging, name), ws)
            raw = synthesize(text, VOICES[voice], speed, rel)
            if raw is None:
                return job, text, speed, None, 0
            return job, text, speed, dest, process(raw, dest)
        made = []
        with ThreadPoolExecutor(6) as ex:
            for job, text, speed, dest, dur in ex.map(synth, pending):
                if dest is None:
                    results[job] = {
                        "kind": job[0], "key": job[1], "voice": job[2],
                        "pass": False, "attempts": attempt,
                        "transcript": "", "note": "synthesis failed"}
                    save_partial()
                    continue
                made.append((job, text, speed, dest, dur))
        for job, text, speed, dest, dur in made:
            kind, key, voice = job
            transcript = transcribe(dest)
            ok, why = judge(kind, key, transcript, dur)
            results[job] = {
                "kind": kind, "key": key, "voice": voice,
                "pass": ok, "attempts": attempt,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": why, "file": dest}
            save_partial()
            print("%s %s %s a%d: %s (%r)" % (
                voice, kind, key, attempt,
                "PASS" if ok else "fail: " + why, transcript), flush=True)

    # Rescue pass for jobs whose synthesis was REFUSED (the
    # TTS language detector rejects some respelling strings
    # outright — no audio ever existed to verify, so the 3
    # attempts were never really spent). Rescue variants keep
    # the same sound or name with spellings the detector
    # accepts; the gate itself is unchanged and fully applied.
    for job in jobs:
        kind, key, voice = job
        row = results.get(job)
        if not row or row["pass"] or row["note"] != "synthesis failed":
            continue
        base = key if kind == "sound" else NAME_SPELLING[key]
        tries = [(base + ".", 100), (base.capitalize(), 100),
                 (base, 95)]
        for n, (text, speed) in enumerate(tries, 1):
            dest = os.path.join(
                staging, "%s-%s-%s-r%d-p.mp3" % (voice, kind, key, n))
            if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                dur = duration(dest)
            else:
                name = "%s-%s-%s-r%d.mp3" % (voice, kind, key, n)
                rel = os.path.relpath(os.path.join(staging, name), ws)
                raw = synthesize(text, VOICES[voice], speed, rel)
                if raw is None:
                    continue
                dur = process(raw, dest)
            transcript = transcribe(dest)
            ok, why = judge(kind, key, transcript, dur)
            results[job] = {
                "kind": kind, "key": key, "voice": voice,
                "pass": ok, "attempts": 3 + n,
                "transcript": transcript, "text": text,
                "speed": speed, "duration": round(dur, 2),
                "note": "synthesis-rescue variant %r: %s" % (text, why),
                "file": dest}
            save_partial()
            print("%s %s %s rescue%d: %s (%r)" % (
                voice, kind, key, n,
                "PASS" if ok else "fail: " + why, transcript), flush=True)
            if ok:
                break

    # Retry pass (SOUND_RETRY above): one bounded fresh
    # round for the four silent bank-relevant sounds, on
    # real takes that failed the gate — new respelling
    # families, at most three attempts each, the gate fully
    # applied to every take.
    for key, tries in sorted(SOUND_RETRY.items()):
        for voice in sound_voices(key):
            job = ("sound", key, voice)
            row = results.get(job)
            if row and row["pass"]:
                continue
            for n, (text, speed) in enumerate(tries, 1):
                dest = os.path.join(
                    staging, "%s-sound-%s-x%d-p.mp3" % (voice, key, n))
                if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                    dur = duration(dest)
                else:
                    name = "%s-sound-%s-x%d.mp3" % (voice, key, n)
                    rel = os.path.relpath(os.path.join(staging, name), ws)
                    raw = synthesize(text, VOICES[voice], speed, rel)
                    if raw is None:
                        continue
                    dur = process(raw, dest)
                transcript = transcribe(dest)
                ok, why = judge("sound", key, transcript, dur)
                results[job] = {
                    "kind": "sound", "key": key, "voice": voice,
                    "pass": ok, "attempts": 90 + n,
                    "transcript": transcript, "text": text,
                    "speed": speed, "duration": round(dur, 2),
                    "note": "chant-rework retry variant %r: %s"
                            % (text, why),
                    "file": dest}
                save_partial()
                print("%s sound %s retry%d: %s (%r)" % (
                    voice, key, n,
                    "PASS" if ok else "fail: " + why, transcript),
                    flush=True)
                if ok:
                    break

    # Edge-case experiment pass (SOUND_EDGE above): the
    # sounds the 2026-12-29 experiment moved and kept
    # (ks retired out of it 2026-12-30 — see its bullet),
    # on its own ladders — staged winning takes (e-file
    # names) are reused byte-for-byte, fresh takes at any
    # rung are gated exactly like every other pass.
    for key, tries in sorted(SOUND_EDGE.items()):
        for voice in sound_voices(key):
            job = ("sound", key, voice)
            row = results.get(job)
            if row and row["pass"]:
                continue
            for n, (text, speed) in enumerate(tries, 1):
                dest = os.path.join(
                    staging, "%s-sound-%s-e%d-p.mp3" % (voice, key, n))
                if os.path.exists(dest) and os.path.getsize(dest) > 2000:
                    dur = duration(dest)
                else:
                    name = "%s-sound-%s-e%d.mp3" % (voice, key, n)
                    rel = os.path.relpath(os.path.join(staging, name), ws)
                    raw = synthesize(text, VOICES[voice], speed, rel)
                    if raw is None:
                        continue
                    dur = process(raw, dest)
                transcript = transcribe(dest)
                ok, why = judge("sound", key, transcript, dur)
                results[job] = {
                    "kind": "sound", "key": key, "voice": voice,
                    "pass": ok, "attempts": 60 + n,
                    "transcript": transcript, "text": text,
                    "speed": speed, "duration": round(dur, 2),
                    "note": "edge-case experiment variant %r: %s"
                            % (text, why),
                    "file": dest}
                save_partial()
                print("%s sound %s edge%d: %s (%r)" % (
                    voice, key, n,
                    "PASS" if ok else "fail: " + why, transcript),
                    flush=True)
                if ok:
                    break

    # Install passing clips + write the manifest. A sound or
    # name counts only when BOTH voices passed it, so a lone
    # passing take never ships (the word manifest's rule) —
    # except a declared SOUND_SINGLE_VOICE sound, which
    # counts on its named voice alone, installs only that
    # voice's clip, and is entered in the manifest under the
    # voice's name instead of True.
    import glob
    for stale in glob.glob(os.path.join(
            REPO, "audio", "*", "letter-*.mp3")):
        os.remove(stale)
    manifest = {"sounds": {}, "names": {}}
    flagged = {"sounds": [], "names": []}
    for kind, table, keys in (
            ("sound", "sounds", sorted(SOUND_TOKENS)),
            ("name", "names", sorted(NAME_SPELLING))):
        for key in keys:
            required = (sound_voices(key) if kind == "sound"
                        else name_voices(key))
            passed = [v for v in required
                      if results.get((kind, key, v))
                      and results[(kind, key, v)]["pass"]]
            if kind == "sound":
                passed += [v for v in required
                           if (key, v) in FRAME_PRODUCED
                           and v not in passed]
            if set(passed) == set(required):
                manifest[table][key] = (
                    True if len(required) == len(VOICES)
                    else required[0])
                for voice in passed:
                    if (key, voice) in FRAME_PRODUCED:
                        continue  # the frame harvest stays
                    row = results[(kind, key, voice)]
                    dest = os.path.join(
                        REPO, "audio", voice,
                        "letter-%s-%s.mp3" % (kind, key))
                    os.makedirs(os.path.dirname(dest), exist_ok=True)
                    with open(row["file"], "rb") as f, \
                            open(dest, "wb") as g:
                        g.write(f.read())
            else:
                flagged[table].append(key)
    lines = [
        "/* Word Solve letter clips: which letter SOUNDS (the",
        " * decoding keyboard's key taps) and letter NAMES (the",
        " * encoding keyboard's minor-key taps and wrong-pick",
        " * feedback) exist as canonical clips and passed the",
        " * Whisper verification gate",
        " * (scripts/generate-letter-clips.py). A sound or name",
        " * listed true plays from audio/<voice>/letter-<kind>-",
        " * <key>.mp3 in the two canonical voices; one listed",
        " * under a voice name (\"boy\") is vouched for that",
        " * voice alone, and every slot the alternation deals",
        " * it resolves to that voice's clip; one listed in",
        " * silentSounds / silentNames failed the gate and its",
        " * tap is SILENT — device speech is never substituted.",
        " * Generated file; do not hand-edit. */",
        "(function (root) {",
        "  'use strict';",
        "  root.ReadingLetterClips = {",
        "    sounds: " + json.dumps(manifest["sounds"], indent=6,
                                 sort_keys=True).replace("\n", "\n    ")
        + ",",
        "    names: " + json.dumps(manifest["names"], indent=6,
                                sort_keys=True).replace("\n", "\n    ")
        + ",",
        "    silentSounds: " + json.dumps(flagged["sounds"]) + ",",
        "    silentNames: " + json.dumps(flagged["names"]) + " };",
        "})(typeof self !== 'undefined' ? self : this);",
        "",
    ]
    with open(os.path.join(REPO, "reading-letter-clips.js"), "w") as f:
        f.write("\n".join(lines))
    report = {"results": [results[k] for k in sorted(results)],
              "flagged": flagged}
    with open(os.path.join(args.work, "verification.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("manifest sounds:", sorted(manifest["sounds"]))
    print("manifest names:", sorted(manifest["names"]))
    print("flagged:", flagged)


if __name__ == "__main__":
    main()
