# Same-fixture production scroll comparison

158.0.8127.0 · 840×720 · mixed corpus · 3 blocks · 20 updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](stages-peers.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.

## Continuous reading

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 80 | tanstack | 106.4 | 60.73 | 16.8 (16.7–16.8) | 0 | 31.88 (26.2–51.8) | 7.62 / 1.82 / 0.41 | 130 | 4–6 |
| 80 | native | 171.3 | 61.77 | 16.7 (16.7–33.3) | 0 | 29.43 (17.67–98.63) | 4.08 / 0 / 0 | 140 | 80–80 |
| 80 | virtua | 166.1 | 61.54 | 16.7 (16.7–16.8) | 0 | 37.1 (29.33–56.93) | 7.91 / 1.75 / 0.83 | 120 | 3–6 |
| 80 | own | 73.4 | 59.95 | 16.7 (16.7–16.7) | 0 | 24.12 (17.1–129.69) | 5.89 / 0 / 0 | 110 | 16–16 |
| 1000 | tanstack | 101.9 | 61.14 | 16.8 (16.7–33.3) | 0 | 54.11 (30.91–104.91) | 16.3 / 2.55 / 0.97 | 190 | 4–7 |
| 1000 | native | 352.5 | 61.5 | 16.7 (16.7–16.7) | 0 | 55.65 (53.86–77.7) | 8.04 / 0 / 0 | 210 | 1000–1000 |
| 1000 | virtua | 120.6 | 61.65 | 16.7 (16.7–16.8) | 0 | 26.74 (25.86–58.76) | 9.51 / 1.83 / 0.49 | 100 | 3–6 |
| 1000 | own | 117.1 | 61.5 | 16.7 (16.7–16.7) | 0 | 39.84 (19.79–44.87) | 8.27 / 0 / 0 | 120 | 16–16 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Mixed long seeks and reversals

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 80 | tanstack | 106.4 | 59.86 | 16.7 (16.7–16.7) | 0 | 79.66 (75.07–85.36) | 28.98 / 9.17 / 3.6 | 170 | 4–6 |
| 80 | native | 171.3 | 60.39 | 16.8 (16.7–33.3) | 0 | 47.95 (31.62–120.11) | 10.2 / 0 / 0 | 160 | 80–80 |
| 80 | virtua | 166.1 | 54.57 | 16.8 (16.7–16.8) | 0 | 167.39 (156.76–400.13) | 67.6 / 25.79 / 13.81 | 320 | 3–6 |
| 80 | own | 73.4 | 59.97 | 16.8 (16.7–33.2) | 0 | 113.94 (51.26–123.84) | 32.69 / 10.96 / 1.54 | 280 | 16–16 |
| 1000 | tanstack | 101.9 | 61.46 | 16.7 (16.7–16.8) | 0 | 68.83 (61.83–99.29) | 23.53 / 12.37 / 3.85 | 170 | 4–7 |
| 1000 | native | 352.5 | 60.06 | 16.7 (16.7–50) | 0 | 70.92 (45.51–234.09) | 2.8 / 0 / 0 | 220 | 1000–1000 |
| 1000 | virtua | 120.6 | 60.53 | 16.7 (16.7–16.8) | 0 | 111.68 (83.34–115.59) | 41.92 / 18.46 / 8.58 | 180 | 3–6 |
| 1000 | own | 117.1 | 59.93 | 16.8 (16.7–33.4) | 0 | 132.98 (102.8–157.11) | 33.63 / 28.61 / 6.52 | 260 | 16–16 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Other costs

| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |
|:--|--:|--:|:--|--:|:--|
| virtua:1000 | 167.3 | 2.03 | 4 / 5 / 6 / 6 | 90.77 | 16.11 / 31.77 |
| own:1000 | 192.2 | 1.87 | 16 / 16 / 16 / 16 | 91.12 | 17.46 / 40.91 |
| native:1000 | 408 | 1.74 | 1000 / 1000 / 1000 / 1000 | 139.47 | 34.38 / 27.62 |
| tanstack:1000 | 364.6 | 2.18 | 4 / 5 / 6 / 7 | 93.21 | 17.83 / 160.13 |

² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.
³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.

## Fairness and coverage

All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.

| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |
|:--|--:|--:|--:|--:|
| tanstack:80 | 0 / 21 | 0 | 379 | 0 |
| native:80 | 0 / 21 | 0 | 0 | 0 |
| virtua:80 | 2 / 21 | 0 | 0 | 0 |
| virtua:1000 | 1 / 21 | 0 | 0 | 0 |
| own:1000 | 0 / 21 | 0 | 0 | 0 |
| native:1000 | 0 / 21 | 0 | 0 | 0 |
| own:80 | 0 / 21 | 0 | 0 | 0 |
| tanstack:1000 | 0 / 21 | 0 | 9043 | 0 |

See [methodology and exact adapter settings](README.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.
