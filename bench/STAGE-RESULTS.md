# Variable-height list: CPU stages and real browser rendering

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

See BENCH-REPRODUCTION.md for older full-DOM/TanStack/Virtua comparisons. These runs do not establish superiority over either competitor, hardware Android/iOS, or production Rynki. That integration has its own separate benchmark.
