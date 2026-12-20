# Browser benchmark: standard

Completed; 104 timed navigations. Host: linux x64, AMD EPYC 9V45 96-Core Processor; Chromium 158.0.8127.0, headless, GPU disabled; viewport 840 × 720 (scrollport height from fixtures: 320 px); 32 rAF-paced steps per timed trace, 1 order-randomized block(s), seed 751388.

## Native versus bounded window (mixed content, budget 16, spacer, coarse, no worker)

| N | Mode / budget | Ready cold / warm (ms) | Main task (ms) | p95 frame (ms) | >25 ms (%) | Peak rows |
|---|---|---|---|---|---|---|
| 8 | native | 233.2 / 211.7 | 94.5 | 16.8 | 0.0 | 8 |
| 8 | window / 16 | 351.7 / 108.0 | 53.0 | 16.7 | 0.0 | 8 |
| 16 | native | 176.5 / 70.7 | 44.2 | 16.7 | 0.0 | 16 |
| 16 | window / 16 | 117.9 / 57.5 | 47.2 | 16.8 | 0.0 | 16 |
| 40 | native | 317.4 / 317.5 | 166.9 | 33.4 | 15.6 | 40 |
| 40 | window / 16 | 284.5 / 171.6 | 472.6 | 66.6 | 21.9 | 16 |
| 80 | native | 413.0 / 139.5 | 42.0 | 16.7 | 0.0 | 80 |
| 80 | window / 16 | 396.9 / 115.1 | 280.5 | 33.3 | 12.5 | 16 |
| 250 | native | 261.6 / 76.5 | 49.2 | 16.8 | 0.0 | 250 |
| 250 | window / 16 | 299.2 / 148.7 | 102.0 | 16.8 | 3.1 | 16 |
| 1000 | native | 574.8 / 251.4 | 90.8 | 16.8 | 0.0 | 1000 |
| 1000 | window / 16 | 376.8 / 154.4 | 156.8 | 16.7 | 0.0 | 16 |
| 5000 | native | 1520.4 / 1470.2 | 256.2 | 16.8 | 3.1 | 5000 |
| 5000 | window / 16 | 1072.5 / 483.1 | 281.4 | 33.4 | 6.3 | 16 |

## Paired observations, not a universal cutoff

Positive startup saving means window starts sooner. Negative steady task delta means window uses less main-thread time on the same trace. Differences near the vsync period or normal run-to-run spread are not meaningful speedups.

| N | Warm first-rows saving (ms) | Warm settled-ready saving (ms) | Median paired steady task Δ [min,max] (ms) | Lower task in pairs | Δ p95 frame (ms) |
|---|---|---|---|---|---|
| 8 | 103.6 | 103.7 | -41.4 [-41.4, -41.4] | 1/1 | -0.1 |
| 16 | 13.2 | 13.2 | 3.0 [3.0, 3.0] | 0/1 | 0.1 |
| 40 | 145.8 | 145.9 | 305.7 [305.7, 305.7] | 0/1 | 33.2 |
| 80 | 24.4 | 24.4 | 238.5 [238.5, 238.5] | 0/1 | 16.6 |
| 250 | -62.1 | -72.2 | 52.9 [52.9, 52.9] | 0/1 | 0.0 |
| 1000 | 143.7 | 97.0 | 66.0 [66.0, 66.0] | 0/1 | -0.1 |
| 5000 | 1242.3 | 987.1 | 25.2 [25.2, 25.2] | 0/1 | 16.6 |

## Mounted budget sweep (warm, same fixture)

| N | Mode / budget | Ready cold / warm (ms) | Main task (ms) | p95 frame (ms) | >25 ms (%) | Peak rows |
|---|---|---|---|---|---|---|
| 8 | window / 8 | 148.5 / 76.0 | 103.1 | 16.8 | 3.1 | 8 |
| 8 | window / 16 | 351.7 / 108.0 | 53.0 | 16.7 | 0.0 | 8 |
| 8 | window / 40 | 199.4 / 222.5 | 235.4 | 66.6 | 12.5 | 8 |
| 16 | window / 8 | 177.2 / 141.9 | 175.6 | 33.3 | 6.3 | 8 |
| 16 | window / 16 | 117.9 / 57.5 | 47.2 | 16.8 | 0.0 | 16 |
| 16 | window / 40 | 166.9 / 112.5 | 494.3 | 116.7 | 18.8 | 16 |
| 40 | window / 8 | 372.6 / 227.6 | 736.1 | 100.1 | 50.0 | 8 |
| 40 | window / 16 | 284.5 / 171.6 | 472.6 | 66.6 | 21.9 | 16 |
| 40 | window / 40 | 338.0 / 40.0 | 87.0 | 16.8 | 3.1 | 40 |
| 80 | window / 8 | 334.0 / 158.2 | 781.2 | 166.7 | 18.8 | 8 |
| 80 | window / 16 | 396.9 / 115.1 | 280.5 | 33.3 | 12.5 | 16 |
| 80 | window / 40 | 125.8 / 69.7 | 140.1 | 16.7 | 0.0 | 40 |
| 250 | window / 8 | 1182.0 / 360.3 | 277.6 | 16.8 | 3.1 | 8 |
| 250 | window / 16 | 299.2 / 148.7 | 102.0 | 16.8 | 3.1 | 16 |
| 250 | window / 40 | 127.3 / 67.5 | 152.9 | 16.7 | 0.0 | 40 |
| 1000 | window / 8 | 671.4 / 123.9 | 154.1 | 16.8 | 0.0 | 8 |
| 1000 | window / 16 | 376.8 / 154.4 | 156.8 | 16.7 | 0.0 | 16 |
| 1000 | window / 40 | 171.1 / 356.5 | 528.2 | 66.7 | 34.4 | 40 |
| 5000 | window / 8 | 1352.2 / 273.9 | 156.7 | 16.8 | 0.0 | 8 |
| 5000 | window / 16 | 1072.5 / 483.1 | 281.4 | 33.4 | 6.3 | 16 |
| 5000 | window / 40 | 363.3 / 343.3 | 750.8 | 200.1 | 6.3 | 40 |

## Placement, estimator and retaining rows (warm)

| N | Mode | Placement | Estimator | Geometry | Worker requested | Worker batches | Ready ms | Task ms | Layout ms | p95 frame ms | Peak rows | MAE px* |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 80 | append | spacer | coarse | main | 0 | 0 | 66.6 | 89.8 | 8.8 | 16.7 | 80 | 17.0 |
| 80 | append | transform | coarse | main | 0 | 0 | 130.3 | 147.0 | 15.0 | 16.8 | 80 | 17.0 |
| 80 | window | spacer | canvas | main | 0 | 0 | 99.4 | 251.6 | 14.2 | 16.8 | 16 | 0.0 |
| 80 | window | spacer | canvas | main | 1 | 1 | 175.2 | 355.2 | 33.9 | 83.3 | 16 | 16.7 |
| 80 | window | spacer | coarse | main | 0 | 0 | 115.1 | 280.5 | 45.5 | 33.3 | 16 | 17.0 |
| 80 | window | spacer | coarse | main | 1 | 1 | 373.0 | 441.2 | 91.7 | 50.1 | 16 | 29.9 |
| 80 | window | spacer | pretext | main | 0 | 0 | 282.4 | 217.4 | 27.2 | 33.4 | 16 | 16.7 |
| 80 | window | spacer | pretext | main | 1 | 1 | 1205.1 | 212.7 | 18.5 | 50.1 | 16 | 16.7 |
| 80 | window | transform | coarse | main | 0 | 0 | 74.1 | 103.3 | 12.5 | 16.8 | 16 | 17.0 |
| 1000 | append | spacer | coarse | main | 0 | 0 | 104.7 | 167.0 | 22.8 | 16.8 | 237 | 16.6 |
| 1000 | append | transform | coarse | main | 0 | 0 | 455.6 | 513.6 | 66.8 | 99.9 | 237 | 16.6 |
| 1000 | window | spacer | canvas | main | 0 | 0 | 534.2 | 352.9 | 89.1 | 33.4 | 16 | 0.0 |
| 1000 | window | spacer | canvas | main | 1 | 6 | 606.2 | 262.3 | 43.8 | 50.1 | 16 | 5.9 |
| 1000 | window | spacer | coarse | main | 0 | 0 | 154.4 | 156.8 | 24.9 | 16.7 | 16 | 16.8 |
| 1000 | window | spacer | coarse | main | 1 | 6 | 194.4 | 137.2 | 19.8 | 16.8 | 16 | 21.3 |
| 1000 | window | spacer | pretext | main | 0 | 0 | 310.4 | 726.0 | 177.8 | 83.4 | 16 | 5.9 |
| 1000 | window | spacer | pretext | main | 1 | 6 | 493.3 | 110.4 | 16.6 | 16.7 | 16 | 5.9 |
| 1000 | window | transform | coarse | main | 0 | 0 | 124.8 | 194.8 | 40.2 | 16.8 | 16 | 16.8 |

* MAE above is against observed rows at ResizeObserver time (a live app can initially use provisional estimates). The independent estimator oracle is more appropriate for measuring text-estimation accuracy alone. The sibling CSV includes both cache conditions, CDP metrics, long task counts, observed worker batches and scroll clamp distance. Raw frames, counters and the exact application entry hash are in the sibling JSON (or compressed JSON). The preliminary matrix also covers short and multilingual content; the final focused matrix uses mixed-height text.

Do not infer a 60-fps improvement from equal capped frame times. “Task” includes scripting, rendering and other renderer-main work; it does not sum worker CPU, GPU or memory footprint. Peak counts are live row wrappers from a separate replay, not bytes of memory. Archive timing is a sample from one headless computer, not a guarantee on a phone.
