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

## Reproduce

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
