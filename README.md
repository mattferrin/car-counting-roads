# Car Counting Roads

A small, touch-friendly math playground for kids. Drive cars (Ayan) or mermaids (Aliya) between two sides, add and take away, and solve addition and subtraction quests.

Live: https://mattferrin.github.io/car-counting-roads/

## Games

- **Addition Play** (`addition-play.html`): the free-play map. Drive cars/mermaids between the Blue and Gold sides over connected roads and tunnels. Each side independently ranges from zero through the parent-configured upper bound. The landing page (`index.html`) holds the grown-up setup; the game list (`games.html`) links here.
- **Addition Quest** (`addition-quest.html`): move the smaller pile into the bigger one, tens first then ones, until one side is empty. The total never changes.
- **Subtraction Quest** (`cancellation-quest.html`): cancel the same amount from both sides until one side is empty. What is left is the answer.

Subtraction’s celebration starts with the difference revealed by cancellation.
The complementary design principle for future Addition Quest work is to
celebrate the sum revealed by combining the quantities.

Switch between cars and mermaids with the theme toggle in the equation bar; sound has its own separate toggle. Every object is one real car/mermaid in rows of ten; Quest counting speaks whole quantities in two alternating voices ("forty-seven, twenty-six, forty-eight, twenty-five") over aligned counting trails in stacked garages.

Moves are made by tapping a landmark — eight per theme in two strips hugging the panels (Castle, Magic Tree, Sunny Hill, Race Track above; Volcano, Car Wash, Gas Station, Bridge below; mermaids: Palace, Whirlpool, Turtle Rock, Dolphin Cove above; Coral Reef, Giant Shell, Shipwreck, Treasure Chest below).

Static HTML, SVG, CSS, and JavaScript. No dependencies, external images, analytics, or build step. Voices are local MP3 clips in `audio/boy/` and `audio/girl/`; whole-number counting 0–200 is one synthesized sprite per voice (content-hashed `numbers-<hash>.mp3`, manifest `counting-numbers.js`, regenerate with `scripts/generate-counting-numbers.py`), lazy-loaded and never gating play, with whole-number device speech as fallback.

## Run and check

From the repository root:

- `node test.cjs` and `node test-themes.cjs` — Addition Play engine and themes
- `node profiles.test.cjs` — quest profile resolution (pure Node, no jsdom)
- `node counting-layout.test.cjs` and `node counting-voice.test.cjs`
- `node addition-quest.test.cjs` and `node addition-layout.test.cjs`
- `node cancellation-quest.test.cjs` and `node cancellation-layout.test.cjs`
- `NODE_PATH=<jsdom install>/node_modules node addition-ui.test.cjs addition-rendered.test.cjs cancellation-ui.test.cjs cancellation-highlight.test.cjs cancellation-map.test.cjs cancellation-flight.test.cjs quest-super-mystery.test.cjs quest-audio-recovery.test.cjs cancellation-garage-ui.test.cjs holiday-effects.test.cjs no-zoom.test.cjs environment.test.cjs`

## Logical grouping transitions

`Grouping.groupingTransitions(before, after)` compares two logical snapshots.
Each snapshot is an array of `Grouping.groupsFor(count, ids)` trees, one per
explicit partition of stable object IDs. Use separate partitions for pools or
chunks that are logically separate. For an already opened group, supply its
remaining intact groups and loose objects as separate partitions. Each snapshot
must contain the same IDs, once each. For subtraction, include outgoing objects
in a separate partition after separation and compare each cancellation side
independently because the sides reuse numeric IDs.

```js
const tree = ids => Grouping.groupsFor(ids.length, ids);
const separate = [tree([0, 1, 2]), tree([3, 4])];
const grouped = [tree([0, 1, 2, 3, 4])];
const [event] = Grouping.groupingTransitions(separate, grouped);
// event.direction === 'compose', event.size === 5
// event.whole is { value: 5, ids: [0, 1, 2, 3, 4] }
// event.parts contains { value: 3, ids: [0, 1, 2] } and { value: 2, ids: [3, 4] }
```

Swapping the snapshots reverses each event's `direction` and preserves its
whole, parts and opaque `id`. Complete groups with identical membership survive
transfers and reorderings without an event. A part's `value` counts its actual
IDs. Each changed immediate child supplies a part with an `eventId` pointing to
that child's event. Other children are combined by their open-side partition
for relationships such as 20 + 30 → 50. If that would produce just one part,
the event uses the whole's immediate children.

Events appear in ascending boundary size for emphasis in both directions. The
links describe nested membership, and different events can refer to the same
objects. Geometry, physical execution order and cancellation belong to the
consumer. The comparison reports grouping changes observable in the supplied
snapshots. For a grouping that forms and opens within one move, supply the
intermediate logical snapshot in two comparisons. Run the focused checks with
`node grouping-transitions.test.cjs`.

The quests use `QuestGrouping` to build those snapshots from their layout IDs.
`QuantityAnnotations.show(event, first, grid)` starts with the relationship's
`parts` or `whole`. The same view follows the quest's existing motion and
`reveal(kind)` adds the other labels without replacing the first ones. Normal
addition leaves the complete relationship available until another action
changes the board. Cancellation holds the complete bond for about 1.5 seconds
before the outgoing objects leave. Compact rows can use the space below a
part's outline when a row above fills the preferred label position.
`QuestGrouping.relationshipSequence(events, movingIds)` selects a single
relationship or an ascending pair linked by `eventId`. The shared
`QuantityAnnotations.sequence(events, grid)` reserves one annotation lane for
the linked pair. The smaller bond follows the physical move, then the same
objects are read as the enclosing bond. A constituent that has separated
keeps its original IDs and is marked with a spanning bracket. The verified
fifty and hundred fixtures are the ten move in 90 + 10 and the offered ten
move in 100 − 20. Longer cascades, prepared tens and relationships without a
usable staging pose keep their existing presentation. Reduced motion keeps
its immediate swap.

## Quest slot geometry

`QuestGeometry.create(panelWidth, theme)` projects the logical positions from
AdditionLayout and CancellationLayout into pixels. Its `slot(x, y)` and
`bounds(slots)` methods describe object rectangles, while `rows(start, count)`
describes whole rows for the grid height and group outlines. Each ten has a
horizontal divider of 0.40 object widths. Each five-row block is separated
from the next by 0.34 row heights. Slots are 3.85% narrower than in a uniform
grid, with the same object and row heights. Pass `{ five: 0, fifty: 0 }` as
the third argument to recover the uniform coordinates.

Addition stages and lands the moving IDs in their projected slots. When their
spacing differs from the source, their offsets travel with the existing flight.
Cancellation keeps a fifty divider in the meeting pattern if either selected
group spans one, and draws the bonds from the paired objects' actual row
centres. Logical grouping and annotation membership still come from layout IDs.

## Parent configuration and Free Play limits

The landing page (`index.html`) holds one grown-up configuration:
what to practice (Addition / Subtraction), how to learn (guided
challenges / free exploration), whether to offer independent answers
for extra rewards, and a 0–100 starting-number range. Quest starts
with both positive numbers inside the selected range; Free Play
permits each number independently from zero through the upper bound.
The game list (`games.html`) shows only the enabled modes and
operations, retaining separate Addition Play / Subtraction Play
entries when both are enabled. There are no child-facing difficulty
or capacity selectors, and URLs cannot override the parent setup
(theme is the only URL entry choice).

Subtraction Play (`cancellation-garage.html?theme=cars|mermaids`)
uses stacked garages and mirrored matching pairs to show positive, zero and
negative differences. Eight roads let children add, remove and transfer ones
or tens. It is intentionally silent. Garages grow with their contents, with
a minimum height that keeps roads clear of neighboring buttons.

Current release status, verification, shared consumers and remaining work:
[HANDOFF.md](HANDOFF.md). The canonical source is the repo root; the site deploys it as production, test, Ayan and Aliya environments (see AGENTS.md).

Quest profiles (`profiles.js`): the quest a visit plays is decided by the
serving path alone — `/ayan/` plays Ayan's profile, `/aliya/` plays Aliya's,
everywhere else (including `/test/`) plays the default. Ayan defaults to
10–50 with independent answers; Aliya defaults to 2–20 guided-only and
never sees the mode picker (hidden at first paint, theme forced to
mermaids); a new general setup defaults to 0–20 with independent
answers off.

Additional checks: `node cancellation-garage.test.cjs`,
`NODE_PATH=<jsdom install>/node_modules node cancellation-garage-ui.test.cjs`,
and `node parent-config.test.cjs`.
