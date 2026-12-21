# Variable-height list: CPU stages and real browser rendering

**Historical placement data.** These three-arm tables were recorded on the original multi-arm build. From the single-renderer release onward, use `npx vite build --config bench/placement.vite.ts` then prefix each multi-arm command with `BENCH_BUILD=bench-dist`; the normal demo intentionally never selects an alternative layout. [Seven-arm comparison and finalists](results/placement-results.md).

The public Solid component was measured through its production demo. All browser arms use a **native** scroller. The comparison changes what is mounted and how it is placed, not touch physics. No manual row height is required; bounds from ResizeObserver correct estimates. A 40-row budget is a target, not a limit on the complete native baseline or an append-only list.

## Reproduce

Node 24.24.0, installed dependencies from package-lock, Chromium 158.0.8127.0 (headless Linux, AMD EPYC 9V45), three seeded shuffled blocks, 20 equal absolute pixel targets per trace and two cache states per context. Cold means a fresh context, **not** a fresh operating-system cache. Phone tests use a 390×844 mobile viewport with touch emulation and normal host CPU; no physical phone was attached. Run the suites sequentially without other builds or browser benchmarks:

    npm ci && npm run build:demo
    node --experimental-strip-types bench/stages.mjs
    CHROMIUM_PATH=/path/to/chromium node bench/dom-stages.mjs
    REPEATS=3 FRAMES=20 BENCH_TRACE=1 BENCH_MEMORY=1 CHROMIUM_PATH=/path/to/chromium node bench/run.mjs stages bench/results/stages-desktop.json
    REPEATS=3 FRAMES=20 BENCH_TRACE=1 BENCH_MEMORY=1 CHROMIUM_PATH=/path/to/chromium MOBILE=1 VIEW_WIDTH=390 VIEW_HEIGHT=844 node bench/run.mjs stages bench/results/stages-mobile.json

Set RESUME=1 with the same settings to resume checked-in runner checkpoints after an interrupted host; restore a matching frozen build. Dataset is 1000 mixed text rows; synthetic sweeps and large seeks are not a benchmark of arbitrarily long ordinary reading. Median of per-visit p95s is not a pooled percentile. Compare cold-to-cold and warm-to-warm for startup. Raw frame intervals expose variability. Frame-budget overruns are proxies, not hardware-presented-frame counts.

## What was measured independently

* Pure JS timings (21 alternating rounds): keys/indices for 5000 rows, coarse text estimation, Fenwick construction, 1000 point updates, 1000 offset reads, 1000 range searches, sparse retention gaps.
* DOM insertion and ResizeObserver callbacks: separate instrumented replay including clone/insert/append and removal operations. Inclusive durations and nested API calls must never be summed as an overall render time.
* Browser: first-row frame vs readiness, navigation and scroll main-thread task/script/layout/style durations, visible node census, frame gaps, heap and renderer PSS, dedicated workers separately when available.
* A separate untimed replay collects wall durations for browser Layout/Paint/RasterTask and compositing/worker events **where Chromium exposes them**. Missing trace events are unavailable, not zero. Raster wall time is not GPU time; JS heap is not total RAM. See the raw protocols.

## Findings

At 5000 items, single-pass key/index construction (no intermediate array of key/index pairs) took 0.410 ms vs 0.586 ms median. 1000 range queries took 0.164 ms. Improving that stage alone does not establish improved scroll FPS. With 1000 rows and budget 40, desktop timings commonly spent over 100 ms of main-thread task time over the full trace; native full DOM had cheaper **subsequent** scrolling, but retained all 1000 rows. The block transform did not consistently improve the whole trace. Keep the existing default (spacers; estimates on main). Explicit worker or append/block modes can suit different content, but are not universal optimizations.

For a fresh, same-build comparison against full DOM, TanStack Solid Virtual 3.14.4 and virtua 0.55.0, see the [96-sample peer report](results/stages-peers.md) and [raw JSON](results/stages-peers.json.gz). These software-rendered Chromium runs use each library’s real default buffer, not equal row counts. Reproduce in bench/peers with COUNTS=80,1000 REPEATS=3 FRAMES=20 CONTENT=mixed and the commands in its README. See BENCH-REPRODUCTION.md for older comparisons. These runs do not establish superiority over either competitor, hardware Android/iOS, or production Rynki. That integration has its own separate benchmark.

## Stage comparison (3 blocks, 96 visits per device profile)

Values are median of six per-visit observations for each arm (cold and warm shown together **for scroll only**). p95 is the frame interval in ms; task is main-thread task duration in ms over the 20-step scroll. The 25.0 ms median can be the midpoint between two different frame intervals. Peak retained rows for native/window/append are different metrics from JS heap.

| placement, estimator, execution | rows at finish | desktop p95 / task | emulated phone p95 / task |
|---|---:|---:|---:|
| native all DOM | 1000 | 16.7 / 52 | 16.8 / 129 |
| flow spacers, coarse, main | 40 | 16.7 / 128 | 25.0 / 237 |
| single block, coarse, main | 40 | 16.8 / 228 | 25.0 / 201 |
| per-row transforms, coarse, main | 40 | 25.1 / 197 | 25.1 / 221 |
| single block, canvas, main | 40 | 16.8 / 98 | 16.8 / 152 |
| single block, canvas, workers | 40 | 25.0 / 125 | 16.7 / 150 |

The snapshot at 96 sequential steps in that last arm measured ~1.5 MiB of worker isolate heap on each device profile, in addition to the page. These are unforced-GC snapshots; 40 mounted rows do **not** imply lower JS heap than the native arm. The stages toggling workers switch both text and geometry; earlier independent text/geometry tests remain in the final suite. The emulated run resumed from checkpoints after a host restart; do not treat tiny differences as definitive. Raw cold/warm visits, frame arrays, memory samples, trace summaries, append-only growth, and budgets 16/40/80: [desktop](results/stages-desktop.json.gz), [mobile](results/stages-mobile.json.gz), [DOM counters](results/stages-dom.json), [CPU microbenchmarks](results/stages-cpu.json).
