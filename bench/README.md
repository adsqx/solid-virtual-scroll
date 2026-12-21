# Reproduce the Solid variable-height scroll benchmark

To compare **different placements**, build the isolated comparison fixture (`npx vite build --config bench/placement.vite.ts`) and pass `BENCH_BUILD=bench-dist`. The shipped component and normal demo have a single placement; the runner refuses to silently label identical layouts as different ones. See [positioning results](results/placement-results.md).

The runner uses the production-built demo, the actual library component and a headless Chromium renderer. The native baseline uses regular browser scrolling with every row mounted. It does not fake timings with array loops or compare Solid to an unrelated framework.

1. From the project root: `npm ci`, then `npm run build:demo`. The runner serves a frozen copy of that build using a local Vite preview in the same process, then removes that temporary copy.
2. With an installed Chromium/Chrome:
   ```sh
   CHROMIUM_PATH=/path/to/chromium node bench/run.mjs smoke
   CHROMIUM_PATH=/path/to/chromium node bench/run.mjs standard
   node bench/summarize.mjs bench/results/standard.json
   ```
   The default is Playwright's matching executable if already installed. No browser binary is bundled in the project. `BENCH_URL` (optional already-running *production build* URL; default is an isolated local preview), `REPEATS`, `FRAMES`, `SEED`, `VIEW_WIDTH`, `VIEW_HEIGHT` are overrideable. Use a fresh browser, keep the machine idle, and don't run other benchmarks in parallel. To render a report from any run, pass its raw JSON to `summarize.mjs`.

## What is compared

- **Smoke:** five integration checks, including canvas worker and Pretext. Not a speed study.
- **Standard:** native vs windows of 8/16/40 mounted rows for 8/16/40/80/250/1,000/5,000 mixed-height rows; seeded short and multilingual content at 80/1,000; at 80/1,000 also vary retained rows, spacer/transform placement, estimator, and requested worker on/off. Defaults: 3 independently shuffled repetitions × fresh browser context / warm reload; 48 rAF scroll steps.
- **Reading:** native vs bounded window 16 at the seven list sizes; continuous reader moves ~25 px per frame down and back, without deep jumps. Useful as a sensitivity check against the rapid-seek stress workload.
- **Full** (deliberately long, opt-in): 7 counts × 3 content shapes × (native + 72 virtual combinations), in 5 shuffled repetitions, paired fresh / warm. Do not equate this optional matrix with one that has actually run.
- A mounted budget is **not the number of input rows**. It is a target that must grow when necessary to cover the viewport. Append-only retains visited items. Fast jumps and linear reading have very different retention histories. See the retention policy test in the project's browser tests.

## Measurement protocol

- One real browser, one foreground tab; same viewport, font, pixel ratio and fixture for paired cases. Each block shuffles cases by a logged PRNG seed. Each case opens a **fresh browser context** then repeats a navigation in the **same context** (a warm browser cache, but a newly mounted app). The process, OS caches and preview server are already warm; this is *not* a machine cold boot. Warm always follows cold. Randomization applies to cases, not this cache order.
- **Startup** is time since navigation until the rAF after the app first reports ready following DOMContentLoaded. The demo sets 'ready' after estimation settles (including fallback); this is not the first visible frame. Initial visible row frame is recorded separately as 'firstRowsMs'. Look at both before recommending an estimator. Separate stats distinguish fallback work from successful worker batches. Warm caches depend on the server's actual HTTP policy; raw data retains resource transfer sizes. CDP navigation-task durations are diagnostic (Chromium may reset counters on navigation).
- Before timing, run the unrestricted native DOM once for each count/content. Record the **actual full-content pixel range**. Every matching case receives the exact same absolute scroll offsets, from small nearby moves to mid/far seeks and a return to the start. The separate census replay records approximate maximum clamp distance so a short estimated range cannot silently masquerade as equal work. Input is scripted writes to the actual scrollport's `scrollTop` once per animation frame, *not* simulated wheel latency, physical touch, smooth compositor fling, append-only infinite network fetching or a user-input benchmark.
- Timed trace: record actual rAF intervals, renderer-main task/script/layout/style duration deltas via Chromium CDP, and long tasks ≥50 ms (whose interval overlaps the trace). The script includes the cost of the same scroll harness in every case. The results are **not** per-row JS microbenchmarks, GPU counters, worker CPU or total CPU/power. A 16.7 ms p95 on two runs doesn't mean virtual scrolling made drawing faster.
- DOM census: replay the same trace once per configuration in a separate newly loaded page, sampling the actual mounted row wrappers on every rAF. Census cost is outside timed metrics. A sample need not see transient nodes created and deleted between frame boundaries. CDP node counts are *separate* renderer-process counters that may also include detached nodes awaiting GC; do not convert them to a heap size.
- Accuracy: app-level error is reported only where it was actually observed; the separate estimator oracle is preferable for testing line wrapping. Result rows distinguish requested worker from *observed* worker batches. Optional worker-off builds should issue no worker requests; browser correctness tests complement timing checks.
- Computational layout/event handling, DOM growth and startup are separate outcomes. Tiny lists may start and scroll more cheaply with normal DOM. If startup improves but steady main-thread tasks get more expensive, report that trade-off rather than a universal switch point. A headless desktop run with GPU disabled and local assets cannot set a production threshold for Android, iOS/WebKit, image-rich rows or arbitrary user widgets.

## Provenance and final-build checks

The early baseline and later timing study are distinct experiments; don't combine their samples. Each raw file records its tested entry module and SHA-256. For source reproduction see [the versioned benchmark workflow](../BENCH-REPRODUCTION.md).

- `final` targets the seven mixed list sizes with native/bounded-16, paired range computation on main/worker at 40, 80 and 1,000, and four combinations of text and geometry placement at 1,000 rows. `worker` selects **text estimation**; `geometry` selects **range/index work**, independently. A requested worker is not evidence that it served a given viewport; inspect the reported completed batches, hits, and fallback counts.
- `BENCH_TRACE=1` runs an extra, **untimed** 1,000-row replay separate from the timed table. Chromium trace returns per-thread unions of Paint/RasterTask/Layout/UpdateLayoutTree/CompositeLayers and matching dedicated-worker RunTask duration inside two explicit user-timing boundaries. Missing event names mean unavailable, not zero. Each category can overlap others and multiple threads; these are neither additive CPU percentages nor GPU wall time. JS-heap samples are V8 used bytes, not machine RSS; no forced GC or claims about retained heap are made.
- `STOP_AFTER_BLOCKS=1` provides a cooperative checkpoint at the end of one *complete* randomized pair block when testing competing candidates on the same host. The exported report says how many blocks were actually run, independently of planned blocks.

For the archived target run: `BENCH_TRACE=1 BENCH_MEMORY=1 REPEATS=3 FRAMES=32 CHROMIUM_PATH=/path/to/chrome node bench/run.mjs final`. The two optional profiles are outside timed frames. `node bench/summarize.mjs bench/results/final.json.gz` also accepts compressed raw results. Set `BENCH_PAUSE_FILE=/tmp/your-marker` before launch to allow another job to take the CPU slot: create that marker, wait for the runner to print SAFE-PAUSE, and remove it to resume between cases.

**Checked-in measurements:** [final results](results/final.md), [raw final samples](results/final.json.gz), [final memory chart](results/final-memory.svg), and the explicitly earlier [prototype sweep](results/prototype-block.md) with its [raw samples](results/prototype-block.json.gz). These are independent from the [accuracy corpus](ACCURACY.md) and [public-library comparison](peers/README.md). The optional `full` factorial run was not executed as part of these recorded results.
