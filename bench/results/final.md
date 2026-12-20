# Browser benchmark: final

Completed; 144 timed navigations. Host: linux x64, AMD EPYC 9V45 96-Core Processor; Chromium 158.0.8127.0, headless, GPU disabled; viewport 840 × 720 (scrollport height from fixtures: 320 px); 32 rAF-paced steps per timed trace, 3 order-randomized block(s), seed 751388.

## Native versus bounded window (mixed content, budget 16, spacer, coarse, no worker)

| N | Mode / budget | Ready cold / warm (ms) | Main task (ms) | p95 frame (ms) | >25 ms (%) | Peak rows |
|---|---|---|---|---|---|---|
| 8 | native | 159.0 / 94.5 | 41.1 | 16.7 | 0.0 | 8 |
| 8 | window / 16 | 492.1 / 67.1 | 55.4 | 16.8 | 0.0 | 8 |
| 16 | native | 133.5 / 145.7 | 147.2 | 66.6 | 11.5 | 16 |
| 16 | window / 16 | 208.5 / 99.0 | 44.9 | 16.7 | 0.0 | 16 |
| 40 | native | 172.4 / 108.7 | 75.0 | 16.8 | 7.3 | 40 |
| 40 | window / 16 | 142.3 / 77.3 | 100.6 | 16.7 | 0.0 | 16 |
| 80 | native | 209.2 / 86.8 | 44.7 | 16.7 | 3.1 | 80 |
| 80 | window / 16 | 121.8 / 125.1 | 157.4 | 16.8 | 1.0 | 16 |
| 250 | native | 303.1 / 90.0 | 57.1 | 16.7 | 2.1 | 250 |
| 250 | window / 16 | 192.6 / 80.5 | 122.9 | 16.8 | 0.0 | 16 |
| 1000 | native | 167.6 / 220.3 | 142.6 | 16.7 | 4.2 | 1000 |
| 1000 | window / 16 | 214.4 / 304.7 | 141.9 | 16.7 | 0.0 | 16 |
| 5000 | native | 525.3 / 883.6 | 224.6 | 16.8 | 1.0 | 5000 |
| 5000 | window / 16 | 640.0 / 293.0 | 163.0 | 16.8 | 5.2 | 16 |

## Paired observations, not a universal cutoff

Positive startup saving means window starts sooner. Negative steady task delta means window uses less main-thread time on the same trace. Differences near the vsync period or normal run-to-run spread are not meaningful speedups.

| N | Warm first-rows saving (ms) | Warm settled-ready saving (ms) | Median paired steady task Δ [min,max] (ms) | Lower task in pairs | Δ p95 frame (ms) |
|---|---|---|---|---|---|
| 8 | 27.3 | 27.4 | 27.4 [-5.5, 46.4] | 1/3 | 0.1 |
| 16 | 46.7 | 46.7 | -102.3 [-229.1, -24.2] | 3/3 | -49.9 |
| 40 | 31.4 | 31.4 | 10.9 [-86.1, 116.5] | 1/3 | -0.1 |
| 80 | -38.3 | -38.3 | 84.5 [-351.4, 147.9] | 1/3 | 0.1 |
| 250 | 25.4 | 9.5 | 65.8 [-97.3, 138.1] | 1/3 | 0.1 |
| 1000 | 136.0 | -84.4 | -5.2 [-16.2, 105.3] | 2/3 | 0.0 |
| 5000 | 750.6 | 590.6 | -36.8 [-117.9, 115.6] | 2/3 | 0.0 |

## Mounted budget sweep (warm, same fixture)

| N | Mode / budget | Ready cold / warm (ms) | Main task (ms) | p95 frame (ms) | >25 ms (%) | Peak rows |
|---|---|---|---|---|---|---|
| 8 | window / 16 | 492.1 / 67.1 | 55.4 | 16.8 | 0.0 | 8 |
| 16 | window / 16 | 208.5 / 99.0 | 44.9 | 16.7 | 0.0 | 16 |
| 40 | window / 16 | 142.3 / 77.3 | 100.6 | 16.7 | 0.0 | 16 |
| 80 | window / 16 | 121.8 / 125.1 | 157.4 | 16.8 | 1.0 | 16 |
| 250 | window / 16 | 192.6 / 80.5 | 122.9 | 16.8 | 0.0 | 16 |
| 1000 | window / 8 | 134.6 / 177.0 | 155.7 | 16.8 | 7.3 | 8 |
| 1000 | window / 16 | 214.4 / 304.7 | 141.9 | 16.7 | 0.0 | 16 |
| 1000 | window / 40 | 322.1 / 92.2 | 256.2 | 16.8 | 4.2 | 40 |
| 5000 | window / 16 | 640.0 / 293.0 | 163.0 | 16.8 | 5.2 | 16 |

## Placement, estimator and retaining rows (warm)

| N | Mode | Placement | Estimator | Geometry | Worker requested | Worker batches | Ready ms | Task ms | Layout ms | p95 frame ms | Peak rows | MAE px* |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 80 | window | spacer | coarse | main | 0 | 0 | 125.1 | 157.4 | 20.3 | 16.8 | 16 | 17.0 |
| 80 | window | spacer | coarse | worker | 0 | 0 | 162.1 | 172.8 | 17.9 | 16.8 | 16 | 17.0 |
| 1000 | append | spacer | coarse | main | 0 | 0 | 110.4 | 393.9 | 44.3 | 50.0 | 237 | 16.6 |
| 1000 | window | spacer | canvas | main | 0 | 0 | 529.1 | 152.1 | 20.6 | 16.8 | 16 | 0.0 |
| 1000 | window | spacer | canvas | worker | 0 | 0 | 860.0 | 92.9 | 17.7 | 16.7 | 16 | 0.0 |
| 1000 | window | spacer | canvas | main | 1 | 6 | 464.8 | 160.1 | 34.4 | 16.8 | 16 | 5.9 |
| 1000 | window | spacer | canvas | worker | 1 | 6 | 1176.5 | 138.2 | 15.0 | 16.8 | 16 | 6.1 |
| 1000 | window | spacer | coarse | main | 0 | 0 | 304.7 | 141.9 | 23.3 | 16.7 | 16 | 16.8 |
| 1000 | window | spacer | coarse | worker | 0 | 0 | 271.8 | 486.6 | 63.2 | 66.7 | 16 | 16.8 |

## Final 1,000-row worker/heap comparison (warm)

| Mode | Text | Text worker? | Geometry | Text batches | Geometry batches | Geometry hits | Geometry fallbacks | Heap start / end MiB | Task ms | Frame p95 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| native | coarse | 0 | main | 0 | 0 | 0 | 0 | 3.3 / 3.3 | 142.6 | 16.7 |
| window | coarse | 0 | main | 0 | 0 | 0 | 0 | 4.7 / 4.6 | 141.9 | 16.7 |
| window | coarse | 0 | worker | 0 | 30 | 21 | 0 | 3.8 / 5.1 | 486.6 | 66.7 |
| window | canvas | 0 | main | 0 | 0 | 0 | 0 | 4.2 / 5.0 | 152.1 | 16.8 |
| window | canvas | 1 | main | 6 | 0 | 0 | 0 | 4.0 / 3.8 | 160.1 | 16.8 |
| window | canvas | 0 | worker | 0 | 31 | 1 | 0 | 4.5 / 5.3 | 92.9 | 16.7 |
| window | canvas | 1 | worker | 6 | 37 | 7 | 0 | 4.2 / 4.0 | 138.2 | 16.8 |
| append | coarse | 0 | main | 0 | 0 | 0 | 0 | 4.3 / 6.3 | 393.9 | 50.0 |

## Separate marked trace replays (ms; — = unavailable)

| Configuration | Paint | RasterTask | Layout | UpdateLayoutTree | CompositeLayers | Worker RunTask |
|---|---|---|---|---|---|---|
| worker-mixed-window-spacer-canvas-1-16-1000 | 8.86 | 26.10 | 23.29 | 11.30 | — | 14.65 |
| main-mixed-window-spacer-canvas-0-16-1000 | 12.80 | 25.48 | 22.72 | 7.64 | — | — |
| worker-mixed-window-spacer-canvas-0-16-1000 | 11.08 | 26.99 | 44.47 | 5.33 | — | 35.49 |
| main-mixed-window-spacer-canvas-1-16-1000 | 14.59 | 31.19 | 25.01 | 5.60 | — | — |
| worker-mixed-window-spacer-coarse-0-16-1000 | 17.79 | 116.89 | 89.05 | 14.39 | — | 50.42 |
| main-mixed-window-spacer-coarse-0-16-1000 | 58.01 | 62.96 | 98.64 | 19.32 | — | — |
| main-mixed-native-spacer-coarse-0-16-1000 | 36.10 | 61.45 | — | — | — | — |

## Sequential reading: actual retention and memory

| Configuration | Mounted rows at 0 / 24 / 48 / 96 steps | Main JS heap MiB (start → end) | Worker isolates MiB (start → end) | Process PSS MiB (start → end) | Renderer process CPU ms, instrumented walk |
|---|---|---|---|---|---|
| worker-mixed-window-spacer-canvas-1-16-1000 | 16 / 16 / 16 / 16 | 7.03 → 6.02 | 1.17 → 1.25 | 264.86 → 271.01 | 1160 |
| main-mixed-window-spacer-coarse-0-8-1000 | 8 / 8 / 8 / 8 | 6.05 → 7.88 | 0.00 → 0.00 | 229.94 → 236.58 | 1700 |
| main-mixed-window-spacer-canvas-0-16-1000 | 16 / 16 / 16 / 16 | 4.01 → 3.07 | 0.00 → 0.00 | 300.80 → 300.00 | 1470 |
| worker-mixed-window-spacer-canvas-0-16-1000 | 16 / 16 / 16 / 16 | 2.78 → 2.55 | 0.35 → 0.44 | 309.63 → 307.96 | 1000 |
| main-mixed-window-spacer-canvas-1-16-1000 | 16 / 16 / 16 / 16 | 7.04 → 6.76 | 0.94 → 0.94 | 301.50 → 308.16 | 1390 |
| main-mixed-append-spacer-coarse-0-16-1000 | 16 / 59 / 107 / 207 | 8.50 → 9.16 | 0.00 → 0.00 | 239.69 → 252.72 | 1940 |
| worker-mixed-window-spacer-coarse-0-16-1000 | 16 / 16 / 16 / 16 | 8.08 → 8.42 | 0.35 → 0.47 | 235.87 → 245.47 | 1270 |
| main-mixed-window-spacer-coarse-0-16-1000 | 16 / 16 / 16 / 16 | 6.19 → 6.32 | 0.00 → 0.00 | 233.47 → 242.74 | 1550 |
| main-mixed-window-spacer-coarse-0-40-1000 | 40 / 40 / 40 / 40 | 6.69 → 6.99 | 0.00 → 0.00 | 249.13 → 258.92 | 1110 |
| main-mixed-native-spacer-coarse-0-16-1000 | 1000 / 1000 / 1000 / 1000 | 6.17 → 1.84 | 0.00 → 0.00 | 281.38 → 279.24 | 880 |

![Actual measured row and memory growth](final-memory.svg)

The browser process is reused: cache and GC history differ between cases. PSS covers the enumerated Chromium process set only; the worker-isolate measurements are direct CDP V8 readings, not a division of overall browser memory. No heap collection was forced. A lower last sample can be a GC, not evidence that the implementation freed a specific buffer. The last column is Chromium SystemInfo cumulative renderer-process CPU delta (includes renderer threads and workers, plus periodic CDP/DOM sampling overhead); do not conflate this 96-step quantity with the main-thread task elapsed in the 32-step timing table. It is not system-wide CPU utilization.

* MAE above is against observed rows at ResizeObserver time (a live app can initially use provisional estimates). The independent estimator oracle is more appropriate for measuring text-estimation accuracy alone. The sibling CSV includes both cache conditions, CDP metrics, long task counts, observed worker batches and scroll clamp distance. Raw frames, counters and the exact application entry hash are in the sibling JSON (or compressed JSON). The preliminary matrix also covers short and multilingual content; the final focused matrix uses mixed-height text.

Do not infer a 60-fps improvement from equal capped frame times. “Task” includes scripting, rendering and other renderer-main work; it does not sum worker CPU, GPU or memory footprint. Peak counts are live row wrappers from a separate replay, not bytes of memory. Archive timing is a sample from one headless computer, not a guarantee on a phone.
