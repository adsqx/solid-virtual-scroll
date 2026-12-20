# End-to-end public Solid virtualizer comparison

This independent browser harness loads **real production builds**, not approximations of another library. Native means: every row mounted via Solid's keyed `For`, actual DOM plus browser overflow scrolling; it is not a virtual-DOM substitute. Every variant, including the native control, uses the *same* Solid, shell, viewport CSS, deterministic wrapped text, row element, font, padding, and scrollbar. The corpus generator and CSS come from the public demo at build time; a changed generator fails closed if its source cannot be found. A per-build SHA-256 manifest fingerprints the exact executable fixture and local library.

| Variant | Real adapter and dynamic sizing | Window policy |
|---|---|---|
| Native | All rows, browser does line wrapping and sizing | Full DOM |
| This library | Exported production package, coarse text estimator corrected using mounted DOM, main thread only. No Worker or Pretext in the baseline. | Spacer placement, soft 16-row budget |
| TanStack | [Solid Virtual](https://tanstack.com/virtual/latest/docs/framework/solid/solid-virtual), `@tanstack/solid-virtual@3.14.4`, `@tanstack/virtual-core@3.22.2`, `createVirtualizer`, required initial hint 96 px, [dynamic measureElement](https://tanstack.com/virtual/latest/docs/api/virtualizer#measureelement), absolute position, stable row keys. No oracle heights are given to the implementation. | Package default overscan (one additional item per side) |
| virtua | [virtua/solid](https://github.com/inokawa/virtua), `virtua@0.55.0`, `Virtualizer`, built-in auto-sizing, custom accessible row wrapper preserving the library's ref and style. No initial item-size hint. | Package default 200 px buffer |

There is one framework runtime: all four use `solid-js@1.9.21`. Do not silently use virtua's npm `latest`: version 0.56.1 targets Solid 2. Numbers, buffer pixels and our soft total-row target are not equivalent policies. Report actual mounted rows and gaps alongside timings; fewer rows alone is not a win. All adapters use the same accessible list/row attributes and the same 14px/20px Arial text with 12px padding. The browser verifies the first row's dimensions, contents, font and scroll surface for every timed navigation.

## Measured result

[Full timing and memory tables](RESULTS.md) · [Raw JSON, gzip](results.json.gz)

In this sample, full DOM was cheapest to start on small lists; do not turn on virtualization solely for 40 rows. At 5,000 wrapped records the warm-ready medians were **804 ms native, 380 ms here, 111 ms TanStack and 117 ms virtua**. All four had roughly 16.7–16.8 ms median p95 frame intervals during ordinary reading. Faster startup / smaller DOM is not the same as smoother scrolling. “Ready” in our adapter includes initial text-estimate completion; peers report their on-mount plus row-ready frames, not completion of estimates for every unseen row. It is not a physically observed first paint.

At 1,000 records, renderer PSS at the end of one traversal was **143 MiB native, 108 MiB here, 96 MiB TanStack and 96 MiB virtua**. The browser drew different row counts: our target held 16 rows; the competitors' defaults typically held 3–7. This is a practical comparison of actual defaults/normal dynamic adapters, **not an equal-overscan microbenchmark**. At 40 records our synthetic jump workload had worse frame-tail latency than native; at 5,000 on rapid seeks, virtua used less renderer CPU than our implementation. All libraries covered the viewport once settled; in the scripted rapid-seek probe ours had no transient coverage gaps at the sampled positions. The validated 96px hint used by the TanStack adapter underestimated this particular corpus' extent, so its largest seek requests were temporarily clamped. Do not rank seek CPU without that qualification. Users whose content has different height distributions should tune its hint/overscan and remeasure before selecting a library.

## Run

From the repository root, `npm ci && npm run build`. Then:

```sh
cd bench/peers
npm ci --ignore-scripts
npm run build
CHROMIUM_PATH=/path/to/chromium node run.mjs results.json
node report.mjs results.json RESULTS.md
```

Set `COUNTS=40,80,1000,5000`, `REPEATS=3`, `FRAMES=32`, `CONTENT=mixed` to reproduce the default targeted study. Run serially on an idle host. A short correctness smoke can use `COUNTS=80 REPEATS=1 FRAMES=12`. `build/` is disposable; the exact JavaScript/CSS/source digests and pinned dependency versions are in every results file. Fixture is also an interactive browser page after serving build/, e.g. `/?impl=tanstack&count=1000&content=multilingual`. The real application demo remains unchanged. This harness loads separate async adapter chunks so that using native does not execute competing libraries.

## What is actually measured

- An 840×720 headless Chromium process (software rendering flags). Each of three deterministically shuffled blocks visits every library/corpus size, in a fresh browser context for each group. First navigation is cold with respect to the HTTP cache, not a cold OS process. Warm is a second navigation/rebuilt list in the same context. First two ready frames and FCP are separate startup metrics; the repeatable scroll begins after 70 ms settling.
- A true native full list supplies a *pixel trajectory only*, never precomputed heights. Every implementation receives exactly the same scrollTop writes: continuous reading (25 px per step maximum) and a mix of small motion, long seeks, and reversals. These two workloads run on the same loaded list, in alternating order by block. One write per rAF, including slow frames; identical work count, not a fixed-time animation. These are scripted scrolls, not measured finger, wheel, compositor presentation, INP, or energy use.
- rAF sampling gives 50th/95th percentile frame intervals, number of slow intervals and elapsed time. It does **not** prove the display physically presented every sampled frame. CDP main-context task/script/style/layout durations and process CPU are separate. Script/style/layout may overlap and are **not** to be added to TaskDuration. Chromium process CPU uses cumulative counters for same PIDs immediately bracketing the script, in CPU milliseconds. OS clock resolution may yield zeros, and helpers can be scheduled in parallel. GPU process *CPU* is not GPU execution time.
- Retention, post-GC heap, real mounted row ranges and paint-trace samples are taken in **separate, untimed replays**, not by forcing GC, tracing, reading layout or sampling every node during the speed test. Window memory: 96 consecutive 234-px steps; checkpoints 0/24/48/96. `mainIsolate.usedSize` (V8) describes only the page JavaScript heap, not DOM/native memory; a separate GC at the end yields a retained-page-heap approximation. Worker target heaps are distinct (none expected in no-worker peer configurations). Linux process PSS/RSS use Chromium-enumerated PIDs; group overhead and unrelated idle helpers remain. RSS can double-count shared pages. A browser-wide “MB used” does not equal library overhead.
- The separate seek replay samples 3 viewport points after each scripted step; a missing point means **no visible row geometry covered that pixel at that instant**, not necessarily a user-visible blank frame. The final settled viewport must be covered and a sampled row's true text ID must match its position attribute. Changes in estimated content extent may temporarily clamp scrollTop; reported rather than silently discarded.
- CDP trace reports bounded durations when trace categories are available (paint/raster/layout/composite etc.). Missing events are **not** zero; these are traced wall durations, not GPU clock or a hardware performance claim. Foreground-only desktop Linux cannot establish behavior on Android/iOS with thermal throttling or low memory. See the parent study for append-only retention and separately measured Worker/no-Worker estimator and geometry paths. Only three independent blocks: show run ranges rather than imply universal winners or a statistically precise crossover.
