# Seasonal calendar and decorations

The scheduler chooses today's celebration, then the nearest upcoming one.
An unillustrated holiday leaves the game in its permanent appearance.
Christmas and New Year are the implemented packs. Christmas runs from
the day after Thanksgiving through December 25. On December 26 the
schedule switches to New Year's (its celebration date is January 1),
and the New Year pack takes over with its own artwork, palette and
music; after January 1 the schedule moves on to the next holiday,
which has no pack, and the game returns to its default appearance.

## Calendar

`seasonal-calendar.js` has no clock, storage, DOM, network or pack dependency.
Call `schedule(year, month, day)` with the device's local Gregorian fields
and a one-based month. It returns the holiday ID, inclusive celebration
dates, next transition date and next ID. The transition is at local midnight.
It compares the previous, current and next civil years. UTC day numbers
are used only for date arithmetic. The runtime computes local midnight
from the effective time, without assuming a 24-hour day.

The table is in descending collision priority. Priority also breaks ties
while looking ahead. A losing single-day holiday has no window that year.

| Celebration | Rule |
| --- | --- |
| Christmas | December 25 |
| Halloween | October 31 |
| Lunar New Year | Chinese 1/1 |
| New Year's | January 1 |
| Valentine's | February 14 |
| Diwali | Lakshmi Puja in New Delhi |
| Holi | Rangwali Holi in New Delhi |
| Mid-Autumn | Chinese 8/15 |
| Carnival | Western Gregorian Easter minus 47 days |
| Thanksgiving | Fourth Thursday in November |
| Nowruz | March 20 approximation |
| Songkran | April 13–15 |
| Children's Day | May 5 in Japan |
| Onam | Thiruvonam in Thiruvananthapuram, Kerala |
| Tanabata | August 6–8 in Sendai |
| Day of the Dead | November 1–2 |
| Festa Junina | June 24 |
| Midsummer | Saturday in June 20–26 |
| St. Patrick's | March 17 |

**Indian coverage is 2024–2045 inclusive.** All 19 observances participate
in these years. Chinese lunar coverage is 2000–2099. The scheduler accepts
1583–9998 and omits each unavailable calendar outside its own range.
Dev Config shows the effective year's omissions. Calendar changes do not
install any artwork.

## Indian civil dates

Only the unprivileged verification job runs the offline generator. The
[festival API](https://dharmagya.app/docs/panchang/festivals) from
[panchang-ts](https://github.com/ishankgupta95/panchang) is pinned at
5.6.0 in `scripts/seasonal/india` with the npm integrity lock and MIT notice.
The package runs on Node 22 or later. Release CI uses Node 24.

| Festival key | Reference location | Coordinates | Options in addition to timezone 330 |
| --- | --- | --- | --- |
| holi, diwali | New Delhi | 28.6139, 77.2090 | purnimanta |
| onam | Thiruvananthapuram | 8.5241, 76.9366 | amanta, region kerala |

`computeFestivalsForYear(year, location, options)` returns entries containing
`festival.key` and a Date for regional midnight. The generator requires
one valid entry per key. It shifts the instant by 330 minutes before
reading its Gregorian fields. The only generated browser payload is a
first year and one string per year of three MMDD pairs in Holi, Onam,
Diwali order. The device compares those civil labels to its own local
date. No location permission, network lookup or runtime ephemeris is used.

### Validation and regional choices

The separate offline oracle `almanacs.csv` holds expected observations.
The generator checks it after calculation and never uses it to fill gaps.
A missing, extra or disagreeing result stops verification.

- New Delhi dates were checked against the city-specific Drik Panchang
  [Holi](https://www.drikpanchang.com/festivals/holi/festivals-holika-dahan-timings.html?geoname-id=1261481&year=2027)
  and [Lakshmi Puja](https://www.drikpanchang.com/festivals/lakshmipuja/festivals-lakshmipuja-timings.html?geoname-id=1261481&year=2024)
  listings where available through 2031, and AstroSage's Delhi
  [Holi](https://panchang.astrosage.com/festival/holi/holika-dahan?date=2040)
  and [Diwali](https://panchang.astrosage.com/festival/diwali/diwali-date-muhurat?date=2035)
  listings across the interval. Change the year in these links to inspect
  another year. When they differ, the specified New Delhi Drik observance
  takes precedence. Future dates are projections.
- Onam checks include [Prokerala](https://www.prokerala.com/when-is/onam.html)
  through 2033 and [Drik for Thiruvananthapuram](https://www.drikpanchang.com/festivals/onam/onam-thiruvonam-date.html?geoname-id=1254163&year=2029)
  for 2024–2031, 2036, 2040 and 2044. For later years, cross-check
  the [Shravana intervals](https://panchang.astrosage.com/festival/onam/thiruvonam?date=2034)
  against Kerala sunrise. A Delhi festival date alone cannot resolve a
  close Kerala sunrise boundary.

Two bounded adjustments reconcile the package with the reference convention.
Both require the exact raw date and an independent check of the relevant
evening conditions using the pinned library's daily and instant APIs.

- **Holi 2027.** The package and AstroSage move Dahan to March 22 under
  the extended Bhadra rule and return March 23 for colours. Drik observes
  Dahan on March 21 during Pradosh with Bhadra. Purnima ends before the
  next sunset. The generator checks that geometry and advances Rangwali
  Holi one day earlier to March 22. It keeps March 4 in 2026.
- **Diwali 2024.** Amavasya spans two sunsets. The package maximizes
  Pradosh overlap and returns October 31. Both Delhi references select
  November 1. The generator confirms Amavasya at both sunsets before
  moving to the second evening. In 2025 Drik selects October 20 despite
  a short second overlap. No blanket second-evening rule is applied.

Onam in 2032 has two Shravana passages in Chingam. The package selects
the later passage, September 16, matching Prokerala. In 2045 a single
passage spans two local sunrises. The first is August 25, confirmed by
the [city almanac](https://www.drikpanchang.com/tamil/tamil-day-panchangam.html?date=25%2F08%2F2045&time-format=24plushour).

### Reproduction and release gate

From the repository root, install once. Generation and checks then run offline.
The promotion tests use the same jsdom installation as the main suite in
AGENTS.md to parse snapshot HTML without running its scripts.

```sh
export NODE_PATH=/tmp/jsdom-deps/node_modules
npm ci --ignore-scripts --prefix scripts/seasonal/india
node scripts/seasonal/india/generate.cjs --write
node scripts/seasonal/india/generate.cjs --check
node --test scripts/seasonal/india/verify.test.cjs
```

Every release verification regenerates the full interval in memory. The
committed bytes must already agree. The current UTC year, ten complete
future years and one lookahead year must all match in the new source and
the proposed production snapshot. Promotion reads the latter as data via
Git, without importing its code. The unchanged pre-calendar production
commit alone may stay pinned while this feature is staged. Switching the
pointer to an uncovered commit fails. Prepare and deployment use the
existing immutable artifacts and trusted tools. The generator, fixtures,
license, lockfile and dependencies stay under excluded `scripts/`.

The current interval covers releases through 2034. Before the first 2035
release, extend the validated interval and reference checks in one batch,
regenerate and review. There is no yearly update. Investigate any mismatch
before expanding the interval. Never edit the generated rows by hand.

## Other movable dates

The Chinese calculations start on February 5, 2000 and accumulate
29/30-day months, including leap months. Only the first occurrence of
a repeated month is celebrated. The compact year codes derive from
[Hong Kong Observatory conversion tables](https://www.hko.gov.hk/en/gts/time/conversion.htm),
using the January 2100 boundary year as well. The tables represent the
Observatory's projections, including its uncertainty for future dates.
The independent check used lunar-javascript 1.7.9 Lunar.fromYmd for both
dates in each year. The Carnival reference uses Python dateutil's Western
Easter minus 47 days. The offline fixture in `scripts/seasonal/reference.csv`
holds the checked results. Only tests read it.

## Previewing a date

Serve an assembled site. Visit `/test/dev-config.html` (the Seasonal
clock is a dev surface only — it is not linked from Parental
settings). Apply a device-local
date and time. The test clock keeps advancing across reloads. Reset removes
the offset. For a DST gap choose a valid wall time, and for a repeated
time the device's standard Date parser chooses the earlier instant.

The only saved value is `mathachoo:/test/:seasonalOffsetMs`, calculated as
selected milliseconds minus Date.now(). Unavailable, invalid or out-of-range
storage falls back to the device clock. The test page reports pack availability
without fetching art. On a game page `HolidayFX.status` gives the actual
load state. Gameplay, sound, telemetry and release checks retain real time.

The explicit assembler slice flag controls the link, script and two files
under `scripts/seasonal/`. Production receives none of them, even on the
same origin and commit. The review and tooling pin process in AGENTS.md
applies. Review the isolated tooling commit before the workflow change.
Preserve its Git identity. Squashing or cherry-picking the tooling change
can leave the exact pinned commit unavailable to checkout.

The unprivileged verify job runs the pinned assembler and validator against
the proposed site in both slice positions, before publishing anything. It
checks the actual pages and re-verifies both slices against the source
contract. This rejects an older assembler that silently leaves seasonal
markers unexpanded or omits the test clock. Promotion also checks that the
eight candidate pages include the asset marker and load the scheduler
and registry before the loader using deferred classic scripts. The
candidate manifest must include Christmas. The
production snapshot is read as data. The dry run uses a temporary directory
and does not replace the final artifact assembled by the trusted job.

Raw source pages likewise have no assembled packs. Production promotion
remains a separate decision.

## Pack contract

1. Use the calendar ID. Put SVGs under `art/little-treasures/holidays/<id>/`.
   Run `node scripts/build-little-treasures.cjs` and check the art manifest
   and fidelity tests. Each generated script supplies its own inert artwork
   on document.currentScript under subset ID `holiday-<id>`.
2. Provide `holiday-<id>.css` and `holiday-<id>.js`. Christmas retains
   `holiday-effects.css`. There is ONE shared engine: `holiday-<id>.js`
   is data only (icon pools, fallback, topper, jingle/chime) and hands
   it to `holiday-engine.js` (`HolidayEngine.create`), which every page
   loads before the loader and which exposes the effects object on the
   requesting script with an idempotent init(id) returning true on
   success and init(null) for cleanup; a pack file whose engine is
   missing stays inert. Likewise `holiday-<id>.css` imports
   `holiday-shared.css` — every structural rule lives there once — and
   carries only the pack's colours (five garland/landmark light
   colours and the solved-state glow). Register the ID in `seasonal-packs.json` only
   when the pack is complete. The New Year pack (`holiday-new-year.js`,
   `holiday-new-year.css`) follows exactly this contract: its eleven
   approved icons are the pools, the firework is the fallback particle,
   the midnight clock is the answer topper, its garland/landmark palette
   is warm gold, soft blue, lavender, teal and muted rose with a gold
   selected-control flash and a gold-and-lavender celebration glow, and
   its music is a concise Auld Lang Syne melody with a two-note
   midnight-bell chime, all through the same synthesized-audio path,
   sound permissions and celebration sequencing as Christmas.
3. Keep decorations noninteractive, hidden from assistive technology and
   responsive to reduced motion. Christmas uses all eleven icons, garland,
   move bursts, topper and sound preferences. Quest music follows the victory
   motif. Removing the accent cancels only its particles, timers and notes,
   preserving core presentation and completion.

The assembler emits inert metadata containing slice-relative content hashes
and full SHA-256 integrity values. It verifies the transformed HTML, asset
bytes and test-only file set. Only the selected pack's three assets are
requested. Styles stay inactive until the artwork and effects also arrive.
A superseded load cannot register anything. Errors and a 15-second timeout
leave the plain game intact. When the browser comes online, a failed
pack gets a fresh attempt if it is still scheduled. The clock check never
retries downloads. Re-entry and reload also retry. Old cached assets can
remain. Legacy sprite files support previously served pages.

The runtime rechecks on launch, local midnight, resume, visibility, focus,
page restoration and test storage changes. A 30-second foreground check
covers unannounced device-clock and time-zone changes.

## Verification

Run the full suite as documented in AGENTS.md. The calendar test compares
36,525 daily winners and transitions with a backwards sweep from January 1
of the following year. Lifecycle tests use virtual time, failed and reordered
requests, DST and zone switches. Assembly tests use identical and distinct
release IDs and verify integrity metadata, isolation and containment.

Generate the standalone proportional timelines from daily scheduler output
outside the checkout.

```sh
node scripts/seasonal/timelines.cjs > /tmp/seasonal-timelines.html
```
