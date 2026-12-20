# Same-fixture production scroll comparison

158.0.8127.0 · 840×720 · mixed corpus · 8 blocks · 24 updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](v4-results.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.

## Continuous reading

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 5000 | v3 | 116.7 | 60.58 | 16.8 (16.7–100) | 0 | 37.63 (27–180.47) | 8.26 / 0 / 0 | 150 | 16–16 |
| 5000 | own | 111.35 | 60.18 | 16.75 (16.7–83.3) | 0 | 23.42 (18.28–234.9) | 5.35 / 0 / 0 | 125 | 16–16 |
| 5000 | virtua | 119.95 | 60.42 | 16.8 (16.7–116.6) | 0 | 43.44 (33.58–269.5) | 13.52 / 4.56 / 0.81 | 140 | 3–6 |
| 5000 | after-paint | 164.95 | 60.68 | 16.7 (16.7–83.3) | 0 | 27.26 (20.27–191) | 5.95 / 0 / 0 | 125 | 16–16 |
| 5000 | native | 827.15 | 61.4 | 16.7 (16.7–16.8) | 0 | 32.06 (22.13–41.25) | 5.33 / 0 / 0 | 130 | 5000–5000 |
| 5000 | previous | 123.65 | 59.82 | 16.7 (16.7–116.7) | 0 | 36.86 (31.09–371.77) | 9.99 / 0 / 0 | 175 | 16–16 |
| 5000 | tanstack | 121.4 | 60.88 | 16.75 (16.7–116.6) | 0 | 47.01 (22.68–409.97) | 12.55 / 1.51 / 0.67 | 165 | 4–7 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Mixed long seeks and reversals

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 5000 | v3 | 116.7 | 59.56 | 16.8 (16.7–50) | 0.5 | 132.25 (71.11–372.49) | 30.91 / 30.34 / 5.76 | 270 | 16–16 |
| 5000 | own | 111.35 | 60.36 | 16.8 (16.7–50) | 0 | 113.21 (73.87–370.28) | 26.7 / 19.29 / 5.27 | 250 | 16–16 |
| 5000 | virtua | 119.95 | 61.39 | 16.75 (16.7–83.3) | 0 | 123.96 (65.37–475.64) | 47.93 / 24.81 / 10.42 | 225 | 3–6 |
| 5000 | after-paint | 164.95 | 60.99 | 16.7 (16.7–16.8) | 0 | 112.73 (86.51–160.93) | 31.55 / 19.28 / 4.84 | 235 | 16–16 |
| 5000 | native | 827.15 | 60.47 | 16.8 (16.7–16.8) | 0 | 145.17 (111.09–216.43) | 3.54 / 0 / 0 | 255 | 5000–5000 |
| 5000 | previous | 123.65 | 60.72 | 16.8 (16.7–33.3) | 0 | 99.94 (80.48–143.71) | 24.46 / 19.42 / 4.83 | 235 | 16–16 |
| 5000 | tanstack | 121.4 | 60.7 | 16.7 (16.7–300) | 0 | 80.3 (62.8–778.14) | 31.03 / 11.85 / 6.79 | 210 | 4–7 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Other costs

| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |
|:--|--:|--:|:--|--:|:--|
| v3:5000 | 218.75 | 3.3 | 16 / 16 / 16 / 16 | 116.04 | 12.54 / 32.87 |
| own:5000 | 234.05 | 3.21 | 16 / 16 / 16 / 16 | 114.3 | 38.17 / 408.44 |
| virtua:5000 | 251.4 | 3.31 | 4 / 5 / 6 / 6 | 109.43 | 5.87 / 143.21 |
| after-paint:5000 | 220.05 | 3.21 | 16 / 16 / 16 / 16 | 113.53 | 6.65 / 26.2 |
| native:5000 | 697.25 | 3.2 | 5000 / 5000 / 5000 / 5000 | 248.28 | 184.57 / 49.96 |
| previous:5000 | 287.3 | 3.23 | 16 / 16 / 16 / 16 | 116.61 | 19.86 / 45.09 |
| tanstack:5000 | 253.5 | 3.46 | 4 / 5 / 6 / 7 | 106.63 | 2.63 / 42.67 |

² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.
³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.

## Fairness and coverage

All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.

| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |
|:--|--:|--:|--:|--:|
| v3:5000 | 0 / 25 | 0 | 0 | 0 |
| own:5000 | 0 / 25 | 0 | 0 | 0 |
| virtua:5000 | 6 / 25 | 0 | 0 | 0 |
| after-paint:5000 | 0 / 25 | 0 | 0 | 0 |
| native:5000 | 0 / 25 | 0 | 0 | 0 |
| previous:5000 | 0 / 25 | 0 | 0 | 0 |
| tanstack:5000 | 0 / 25 | 0 | 47328 | 0 |

See [paired interpretation and release guidance](../../V4-FINDINGS.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.
