# Browser measurements for framework adapters

This is a small headless Chromium 158 sample on Linux x64 and an AMD EPYC 9V74.
Use the same viewport, fixtures, motion and browser for comparisons.
[The chat workload](CHAT.md) measures rich Markdown separately, including a
390 × 844 profile with a fourfold CPU slowdown. The placement run below uses
a mobile viewport without CPU throttling. Neither profile measures a physical phone.

## Placement

The reference Solid build held 40 rows from 1,000 variable-height records.
For each placement the table gives the median of two rounds with a fresh
navigation and a warm reload each. It covers 24 steps per trace, with mixed
scrolling and jumps. The task column is renderer task duration across the
trace. Frame p95 is the median of the four per-run p95 intervals.

| Placement | Ready ms | Task ms | Frame p95 ms |
| --- | ---: | ---: | ---: |
| Full list | 117.5 | 85.4 | 16.8 |
| In-flow spacers | 47.4 | 95.3 | 16.8 |
| Row translateY | 63.3 | 109.8 | 16.8 |
| Row top | 65.1 | 111.5 | 16.7 |
| Block translate3d | 58.5 | 141.4 | 16.8 |
| Block translateY | 64.1 | 120.2 | 16.7 |
| Block top | 58.5 | 109.7 | 16.8 |
| Block translate | 60.0 | 297.9 | 50.0 |

The single production placement uses normal flow with spacers. The laboratory
implementations are excluded from the package. A separate stage run with the
same screen size measured 80, 127 and 150 ms of renderer work for spacer
targets of 16, 40 and 80 rows respectively. Append mode retained 429 of 1,000
after the jumps. With canvas text estimates, opting into both Workers changed
ready time from 222 to 468 ms and scroll task time from 90 to 87 ms. Keep both
opt-in. There is substantial run-to-run variance at this sample size.

## Solid peers

The production peer fixture uses a 443 × 320 scrollport on an 840 × 720 screen.
Two balanced rounds measured 40 and 1,000 records. The warm 1,000-record means
are shown here. Each trace uses 20 steps. Ready includes initial estimation
in this library. A peer can signal readiness before estimating unseen rows.

| Implementation | Ready ms | Initially mounted | Reading task ms | Seek task ms |
| --- | ---: | ---: | ---: | ---: |
| Native keyed list | 98.6 | 1000 | 123.5 | 45.7 |
| Solid VirtualList | 61.9 | 16 | 29.4 | 59.5 |
| TanStack Solid Virtual 3.14.4 | 51.9 | 4 | 35.9 | 50.7 |
| virtua 0.55.0 | 66.1 | 4 | 51.0 | 190.8 |

All four had zero settled blank samples and matching text at the observed
indices. TanStack's initial size hint caused a maximum scroll clamp of 9,043 px
and virtua showed one transient missing sample. The estimators, mounted buffers
and effective seek distances differ. Use this as a diagnostic sample. At 40
records the native list used 15.2 ms for seeks against 35.2 ms for VirtualList.

## Buffered scrolling

React and Angular keep the earlier one-row refill reserve by default.
Both policies read the native scroll position once and exclude disjoint
retained rows when checking coverage. Experimental `buffered` mode uses
the full mounted range before refilling. It corrects the height index and
anchor on resize and can retain the same keys while the viewport fits.
A distant jump still gets immediate priority. Subsequent corrections to
the new estimates can batch. Enabling the geometry worker always uses
the default refill policy. Solid uses a separate controller.

The [initial paired samples](hosts/buffered-pairs.json.gz) compare React
19.3.1 at `7125e34` against the first full-buffer prototype in `82fdde9`
on Chromium 158.0.8127.0. This prototype also prioritized measurement
gaps after a distant jump.
Both use the same production React runtime, 128 px estimate, overscan of
two and forced window mode. Each run alternates order over six pairs.
The first short run predates layout counters. The repeat includes them.
Each cell shows the previous and buffered medians. Durations are renderer
task milliseconds per trace. Layout counts and style recalculation counts
matched in the instrumented runs.

| Rows | Steps | Run | Read layouts | Seek layouts | Read task ms | Seek task ms |
|---:|---:|---|---:|---:|---:|---:|
| 40 | 24 | First | — | — | 29.15 → 17.21 | 45.38 → 77.25 |
| 40 | 24 | Repeat | 0 → 0 | 13 → 11 | 23.47 → 18.51 | 105.61 → 71.84 |
| 1,000 | 24 | First | — | — | 17.22 → 17.46 | 46.55 → 50.63 |
| 1,000 | 24 | Repeat | 0 → 0 | 16 → 14 | 21.38 → 18.36 | 71.22 → 55.46 |
| 1,000 | 96 | First | 9 → 5 | 47 → 45 | 125.29 → 224.14 | 278.49 → 324.11 |
| 1,000 | 96 | Repeat | 9 → 5 | 47 → 45 | 238.83 → 233.35 | 378.60 → 401.07 |

All 12 pairs of 96-step reads showed four fewer layouts. Renderer time
varied enough to reverse the reading result on repeat. Both long seek
runs took more task time with buffering. These measurements support a
reduction in layout passes only. The first-frame and settled checks
passed at all 360 stops across the paired samples.

A [third six-pair run](hosts/buffered-hybrid.json.gz) tested the revised
policy with batched corrections after distant jumps, before adding the
public opt-in switch. At 1,000 rows and 96 steps, median read task time
went from 196.51 to 116.13 ms and seek task time from 257.71 to
297.06 ms. Layouts again went from nine to five on reads and from 47
to 45 on seeks. All 60 stops passed both checks. Long seeks took more
median task time in all three runs, so full buffering remains opt-in.

**Final build checks.** The [default replay](hosts/default-mutations.json)
matched the original controller in all three traces. The [opt-in replay](hosts/buffered-mutations.json)
kept the same seven rows on the 24-step read. Over 96 steps, both policies
added and removed 11 rows each, grouped into nine observer deliveries by
default and five with buffering. The 24-step seek went from 102 insertions
and 102 removals in 16 deliveries to 97 of each in 14. These counts describe
direct changes to the window's children. They exclude renders that leave
the DOM untouched. These final replays were untimed.

The [opt-in jump capture](hosts/buffered-jumps.json) saw no blank frames
across 13 images per implementation for the previous controller, buffered
controller and full DOM. The [earlier four-round peer run](hosts/buffered-peers.json.gz)
used the initial prototype from `82fdde9` and passed all 320 settled checks. VirtualList covered the viewport on the
first frame at all 80 sampled stops across React and Angular. At 1,000
rows its median read / seek task times were 23.22 / 51.64 ms in React
and 15.01 / 84.35 ms in Angular. This peer run has no earlier Angular
controller as a baseline.

[Reproduce the controller checks](hosts/README.md#compare-complete-controllers)
or [run the peer comparison](hosts/README.md#run-locally).

## React jump fix

The peer comparison below exposed a delay between native scrolling and
React committing new rows. The controller now checks whether the contiguous
buffer covers the new viewport. A jump outside it signals the latest frame
through `useSyncExternalStore`. Ordinary measurements and buffered moves
can still batch. A focused row retained elsewhere does not count towards
coverage. The public list props and runtime peers are unchanged.

The [compositor capture](hosts/react-jumps.json) used 12 distant jumps
at 1,000 records. In Chromium 158, 12 of 25 captured frames from the
previous React adapter had a completely blank text area. There were
zero blank captures in 13 frames from the updated adapter and zero in
13 from the full-list control. Capture delivery can omit frames. This
check covers this scripted fixture only.

The [paired timing run](hosts/react-pair.json.gz) alternated the React
adapter from `961d117` with the one in `7125e34` for six rounds. Both ran
on the same built controller. These results come from a separate run
with screen capture off. All 120 settled checks passed. Early gaps count
incomplete first-frame viewport checks across five stops per round.

| Rows | React adapter | Early gaps | Read task / thread ms | Seek task / thread ms | Read / seek p95 ms |
|---|---|---:|---:|---:|---:|
| 40 | Previous | 24/30 | 36.76 / 37.74 | 109.17 / 108.29 | 16.80 / 16.75 |
| 40 | Jump fix | 0/30 | 15.96 / 17.02 | 48.80 / 50.62 | 16.70 / 16.70 |
| 1,000 | Previous | 24/30 | 19.17 / 21.84 | 62.34 / 59.14 | 16.80 / 16.80 |
| 1,000 | Jump fix | 0/30 | 22.65 / 25.04 | 59.32 / 60.00 | 16.75 / 16.70 |

At 1,000 rows, median reading task time increased by 3.48 ms over 24 steps
while median seek task time fell by 3.02 ms. Timings varied considerably.
For example, the old adapter’s 40-row seek samples ranged from 37 to 587 ms.
The reason to adopt this change is the removal of observed blank captures.
[Reproduce both checks](hosts/README.md#diagnose-react-jumps).

## React and Angular peers before the React jump fix

[Run the interactive comparison or CLI](hosts/README.md) to compare the
production host adapters against native keyed lists, TanStack Virtual and
virtua. The [raw JSON](hosts/results.json.gz) covers React 19.3.1 and
Angular 20.3.26 on Chromium 158.0.8127.0, Linux x64 and AMD EPYC 9V74.
The package adapters are from `961d117`. TanStack React Virtual 3.15.4 and
Angular Virtual 6.2.4 both resolved Virtual Core 3.22.2. Virtua is 0.55.0.

Each entry below is a median of four balanced warm rounds. Each trace uses
24 steps and the same absolute pixel targets within a given row count.
The 443 × 320 scrollport had 428 px available for text and padding.
Times are milliseconds. Read and seek each show renderer task duration
followed by thread CPU time. First row starts at mount, after code loading.
Mounted counts are initial row counts. The local adapter used window mode
at both sizes to expose the cost of overriding its 40-row auto threshold.

| Host | Rows | Implementation | First row | Mounted | Read task / thread | Seek task / thread |
|---|---:|---|---:|---:|---:|---:|
| React | 40 | Native | 12.90 | 40 | 15.57 / 17.65 | 13.69 / 15.72 |
| React | 40 | VirtualList | 11.45 | 7 | 13.74 / 14.05 | 41.27 / 34.83 |
| React | 40 | TanStack | 10.05 | 5 | 28.68 / 30.95 | 58.70 / 59.50 |
| React | 40 | virtua | 25.10 | 4 | 23.31 / 25.68 | 193.52 / 194.51 |
| React | 1,000 | Native | 43.65 | 1,000 | 22.49 / 37.57 | 49.77 / 50.74 |
| React | 1,000 | VirtualList | 9.50 | 7 | 12.81 / 14.36 | 34.70 / 36.42 |
| React | 1,000 | TanStack | 11.55 | 5 | 48.50 / 50.08 | 43.05 / 45.08 |
| React | 1,000 | virtua | 29.15 | 4 | 30.40 / 32.49 | 56.70 / 58.93 |
| Angular | 40 | Native | 14.70 | 40 | 13.62 / 15.97 | 14.90 / 17.07 |
| Angular | 40 | VirtualList | 10.95 | 7 | 12.79 / 14.74 | 36.74 / 39.02 |
| Angular | 40 | TanStack | 12.20 | 5 | 21.50 / 24.48 | 59.16 / 60.88 |
| Angular | 40 | virtua | 28.15 | 4 | 29.17 / 31.75 | 74.35 / 77.17 |
| Angular | 1,000 | Native | 43.45 | 1,000 | 14.51 / 16.51 | 39.35 / 41.93 |
| Angular | 1,000 | VirtualList | 10.10 | 7 | 13.33 / 15.47 | 48.77 / 51.08 |
| Angular | 1,000 | TanStack | 12.70 | 5 | 27.72 / 30.75 | 43.80 / 46.76 |
| Angular | 1,000 | virtua | 24.35 | 4 | 27.30 / 29.43 | 60.37 / 61.34 |

Native lists used the least seek time at 40 rows on both hosts. At 1,000,
VirtualList used the least reading task time in this sample. Angular’s
native list and TanStack both used less seek task time than VirtualList.
Median per-run p95 frame intervals were 16.7–16.8 ms except for the
40-row React virtua seeks at 50.05 ms. The two counts and small number
of rounds do not establish a general crossover or ranking.

All 320 settled checkpoints passed, including every last-row check.
At 1,000 rows, the *first* animation-frame sample had incomplete viewport
coverage at 16 of 20 React VirtualList stops and 0 of 20 Angular VirtualList
stops. Both peers had 8 of 20 on each host. These observations precede paint.
All variants reached the final record. Height estimates changed final
scroll offsets by up to 5,308 px versus the full DOM. The same requested
motion therefore need not expose exactly the same records.

## Reproduce the Solid and placement measurements

Use Node 24, install development dependencies and build the package first.
The peer harness reuses the demo corpus and its own locked dependencies.
The placement sample preceded extraction of the shared window helpers.
The chat and peer samples used the shared helpers before the final Solid
change that defers geometry Workers for a native list.

```sh
export CHROMIUM_PATH=/path/to/chromium
npm ci
npm test
npm run test:adapters
npm run test:packed
node scripts/consumer.mjs
node_modules/.bin/vite build --config bench/placement.vite.ts
for tier in placements stages; do
  BENCH_BUILD=bench-dist VIEW_WIDTH=390 VIEW_HEIGHT=844 MOBILE=1 REPEATS=2 FRAMES=24 \
    node bench/run.mjs "$tier" "artifacts/$tier.json"
done
cd bench/peers
npm ci
npm run build
BALANCED=1 COUNTS=40,1000 REPEATS=2 FRAMES=20 node run.mjs ../../artifacts/peers.json
```
