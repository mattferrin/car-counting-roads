'use strict';
/* THE AUDIO ARBITRATION GUARD (Matt, 2026-12-29, systemic):
 * overlapping speech kept arriving as instances — a song
 * under a chant here, a replay over a celebration there —
 * and his question was structural: is there ONE door every
 * sound must go through, with one policy, or can the next
 * exercise wire its own timing and recreate the overlap?
 * This suite is the standing answer. It scans every shipped
 * game source (root *.js; suites and .cjs tooling are not
 * shipped game code) for the playback primitives — the only
 * ways a file can make a sound of its own — and fails when
 * a primitive appears in a file the registry below does not
 * declare for it, or a registry entry matches nothing (the
 * storage-registry discipline, both directions). A new
 * audio path therefore has exactly two legal shapes: route
 * through a registered door, or register a new door here,
 * with its reason, in the same change.
 *
 * THE DOORS (recorded speech and songs — one per surface
 * family, each serialising within itself: a new utterance
 * supersedes the sounding one, a stop settles every chain):
 *   quest-audio.js       the shared transport: the math
 *                        quests' speech and songs, and the
 *                        Solve pages' songs (through the
 *                        word-quest-celebration.js facade).
 *   counting-voices.js   Count Solve's speech door.
 *   shapes-voices.js     Shape Solve's speech door, composed
 *                        over CountingVoices.transport (the
 *                        shared transport factory above): the
 *                        subject's utterance policy over its
 *                        own transport instance, plus the one
 *                        registered effect below — the
 *                        find-shape tap pop, a little
 *                        synthesized sound on the transport's
 *                        context, subordinate to this door
 *                        exactly as quest-sounds.js is to the
 *                        transport (Matt, 2026-12-31: in
 *                        find-shape no choice tap may speak a
 *                        name, so the tap's answer is a pop).
 *   reading-voices.js    Word Solve's speech door.
 *   counting-voice.js    the legacy play page's narrator
 *                        (not a Solve surface; its own door
 *                        by the same canonical-or-silent law).
 * THE EFFECTS LAYERS (no recorded speech, no songs — little
 * synthesized sounds, each subordinate to a door):
 *   quest-celebration.js motifs on the quest's own context,
 *                        and its song ONLY through the
 *                        transport's celebrationSong hook.
 *   quest-sounds.js      the quests' little sounds, on the
 *                        transport's context.
 *   power-of-ten.js      the lesson's tones, on the shared
 *                        context, silenced while a song is
 *                        dominant (the transport decides).
 *   holiday-engine.js    the seasonal chimes: its own small
 *                        oscillator synth, no speech, no songs.
 * THE LOADERS AND PROBES (they hand audio TO a door and
 * play nothing themselves):
 *   quest-clip-preload.js decodes ahead on a context the
 *                        transport adopts; plays nothing.
 *   word-quest-celebration.js  the Solve song facade: owns
 *                        the one transport per Solve page;
 *                        its fallback context serves only
 *                        the celebration controller when the
 *                        transport is somehow absent.
 *   reading-letter-channel.js  a capability probe only.
 * DOOR CALLERS (they call a door's handle, never a media
 * element): inverse-quest.js plays its stage songs through
 * the transport's song hooks (songHooks.play).
 *
 * The framing between a song and a question is likewise
 * single-source: solve-framing.js is the one gate, armed by
 * reading-chant.js (Word) and count-arrival.js (Count) —
 * pinned structurally below, together with the pages'
 * script order. The negative controls at the end feed the
 * scanner deliberately bypassing fixtures: a future surface
 * wiring its own player MUST fail this suite. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* pattern -> the exact set of files allowed to carry it. */
const REGISTRY = [
  { name: 'media play (.play())', pattern: /\.play\s*\(/,
    files: ['inverse-quest.js', 'quest-audio.js', 'quest-celebration.js'] },
  { name: 'buffer source (createBufferSource)',
    pattern: /\.createBufferSource\s*\(/,
    files: ['counting-voice.js', 'counting-transport.js',
      'quest-audio.js', 'reading-voices.js'] },
  { name: 'oscillator (createOscillator)',
    pattern: /\.createOscillator\s*\(/,
    files: ['holiday-engine.js', 'power-of-ten.js',
      'quest-celebration.js', 'quest-sounds.js',
      'shapes-voices.js'] },
  { name: 'context creation (new AC/Ctor)',
    pattern: /new\s+(?:AC|Ctor)\s*\(/,
    files: ['counting-voice.js', 'counting-transport.js',
      'holiday-engine.js', 'power-of-ten.js', 'quest-audio.js',
      'quest-clip-preload.js', 'reading-voices.js',
      'word-quest-celebration.js'] },
  { name: 'media element (new Audio / <audio>)',
    pattern: /new\s+Audio\s*\(|createElement\(\s*['"]audio['"]\s*\)/,
    files: [] },
  { name: 'device speech (speechSynthesis)',
    pattern: /\bspeechSynthesis\b/, files: [] },
];

function gameSources() {
  return fs.readdirSync(__dirname)
    .filter((f) => f.endsWith('.js') && !f.endsWith('.test.cjs'))
    .sort();
}
function violationsFor(file, source) {
  const out = [];
  for (const entry of REGISTRY) {
    if (entry.pattern.test(source) && !entry.files.includes(file)) {
      out.push(entry.name);
    }
  }
  return out;
}

/* ---- the tree: every primitive lives only in its door ---- */
{
  const all = gameSources();
  for (const entry of REGISTRY) {
    const found = all.filter((f) =>
      entry.pattern.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
    eq(found, entry.files.slice().sort(),
      `arbitration: ${entry.name} appears in exactly its registered files`);
  }
  for (const f of all) {
    eq(violationsFor(f, fs.readFileSync(path.join(__dirname, f), 'utf8')), [],
      `arbitration: ${f} wires no playback around a door`);
  }
}

/* ---- the framing gate is the one gate, on both pages ---- */
{
  const framing = fs.readFileSync(path.join(__dirname, 'solve-framing.js'), 'utf8');
  ok(framing.includes('root.SolveFraming'),
    'framing: solve-framing.js is the shared gate module');
  const chant = fs.readFileSync(path.join(__dirname, 'reading-chant.js'), 'utf8');
  ok(chant.includes('SolveFraming.gate()'),
    'framing: Word\u2019s chant framing arms the shared gate');
  ok(!chant.includes('opening.promise.then(go, go)'),
    'framing: Word\u2019s private copy of the gate wait is gone');
  const arrival = fs.readFileSync(path.join(__dirname, 'count-arrival.js'), 'utf8');
  ok(arrival.includes('SolveFraming.gate()'),
    'framing: Count\u2019s arrival arms the shared gate');
  const facade = fs.readFileSync(path.join(__dirname, 'word-quest-celebration.js'), 'utf8');
  ok(facade.includes('openingPlaying: openingPlaying'),
    'framing: the song facade reports the opening song\u2019s playing state');
  const wordHtml = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
  ok(wordHtml.indexOf('src="solve-framing.js"') > -1 &&
     wordHtml.indexOf('src="solve-framing.js"') < wordHtml.indexOf('src="reading-chant.js"'),
    'framing: word-quest.html loads the gate ahead of the chant module');
  const countHtml = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
  ok(countHtml.indexOf('src="solve-framing.js"') > -1 &&
     countHtml.indexOf('src="solve-framing.js"') < countHtml.indexOf('src="count-quest.js"') &&
     countHtml.indexOf('src="count-arrival.js"') > -1 &&
     countHtml.indexOf('src="count-arrival.js"') < countHtml.indexOf('src="count-quest.js"'),
    'framing: count-quest.html loads the gate and the arrival ahead of its controller');
}

/* ---- negative controls: a bypass MUST be caught ---- */
{
  eq(violationsFor('future-quest.js',
    "var a = new Audio('song.mp3'); a.play();"),
    ['media play (.play())', 'media element (new Audio / <audio>)'],
    'guard: a surface wiring its own media element is caught');
  eq(violationsFor('future-quest.js',
    'ctx.createBufferSource(); src.start();'),
    ['buffer source (createBufferSource)'],
    'guard: a surface starting its own buffer source is caught');
  eq(violationsFor('future-quest.js',
    'speechSynthesis.speak(new SpeechSynthesisUtterance("six"));'),
    ['device speech (speechSynthesis)'],
    'guard: a surface substituting a device voice is caught');
  eq(violationsFor('quest-audio.js',
    'handle.play(); ctx.createBufferSource();'),
    [],
    'guard: the registered door itself passes');
}

console.log(`audio-arbitration: ${checks} checks passed`);
