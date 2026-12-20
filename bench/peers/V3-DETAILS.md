# Same-fixture production scroll comparison

158.0.8127.0 · 840×720 · mixed corpus · 3 blocks · 32 updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](v3-results.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.

## Continuous reading

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 1000 | previous | 97.3 | 60.29 | 16.8 (16.7–16.8) | 0 | 38.74 (33.22–82.66) | 7.8 / 0 / 0 | 150 | 16–16 |
| 1000 | virtua | 112.8 | 60.08 | 16.7 (16.7–33.4) | 0 | 80.36 (62.34–206.96) | 15.29 / 2.9 / 3.61 | 250 | 3–6 |
| 1000 | no-text | 118.4 | 60.85 | 16.8 (16.7–33.3) | 0 | 42.2 (30.57–145.35) | 11.99 / 5.37 / 0.63 | 180 | 5–7 |
| 1000 | own | 179.5 | 60.82 | 16.7 (16.7–16.8) | 0 | 65.92 (31.59–102.69) | 17.98 / 0 / 0 | 250 | 16–16 |
| 1000 | native | 250.3 | 59.96 | 16.8 (16.7–33.2) | 0 | 60.41 (36.97–103.28) | 8.51 / 0 / 0 | 300 | 1000–1000 |
| 1000 | tanstack | 64.4 | 53.07 | 33.4 (16.7–116.6) | 2 | 81.88 (75.3–302.69) | 22.15 / 5.38 / 0.58 | 310 | 4–7 |
| 5000 | previous | 163.2 | 60.35 | 16.8 (16.7–16.8) | 0 | 26.73 (23.5–38.66) | 8.12 / 0 / 0 | 140 | 16–16 |
| 5000 | virtua | 144.1 | 48.48 | 16.8 (16.7–50.1) | 1 | 171.23 (73.75–230.13) | 55.93 / 10.79 / 4.16 | 450 | 3–6 |
| 5000 | no-text | 135.1 | 59.94 | 16.8 (16.8–83.4) | 0 | 49.98 (34.85–349.05) | 9.46 / 4.06 / 0.58 | 200 | 5–7 |
| 5000 | own | 168.3 | 60.59 | 16.7 (16.7–16.8) | 0 | 31.37 (30.19–43.24) | 10.67 / 0 / 0 | 160 | 16–16 |
| 5000 | native | 808 | 61.31 | 16.8 (16.7–16.8) | 0 | 42.78 (31.47–53.22) | 4.43 / 0 / 0 | 150 | 5000–5000 |
| 5000 | tanstack | 152.3 | 59.75 | 16.8 (16.7–33.3) | 0 | 61.26 (47.32–118.67) | 16.86 / 2.93 / 0.67 | 210 | 4–7 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Mixed long seeks and reversals

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 1000 | previous | 97.3 | 47.9 | 16.8 (16.8–50) | 1 | 242.9 (126.95–404.18) | 53.38 / 28.39 / 11.87 | 490 | 16–16 |
| 1000 | virtua | 112.8 | 61.06 | 16.8 (16.7–16.8) | 0 | 151.38 (94.67–152.48) | 55.33 / 21.05 / 13.63 | 270 | 3–6 |
| 1000 | no-text | 118.4 | 50.49 | 50 (16.8–133.4) | 2 | 148.94 (105.24–487.99) | 50.52 / 17.98 / 4.54 | 400 | 5–7 |
| 1000 | own | 179.5 | 54.85 | 33.4 (16.8–50) | 2 | 145.77 (142.33–224.06) | 43.2 / 26.74 / 10.4 | 310 | 16–16 |
| 1000 | native | 250.3 | 59.79 | 16.8 (16.8–16.8) | 0 | 155.2 (105.46–197.05) | 7.81 / 0 / 0 | 390 | 1000–1000 |
| 1000 | tanstack | 64.4 | 61.48 | 16.7 (16.7–133.3) | 0 | 105.21 (83.27–456.27) | 34.05 / 15.26 / 6.68 | 260 | 4–7 |
| 5000 | previous | 163.2 | 61.03 | 16.7 (16.7–16.8) | 0 | 100.43 (95.63–138.74) | 27.97 / 26.44 / 3.44 | 260 | 16–16 |
| 5000 | virtua | 144.1 | 60.85 | 16.7 (16.7–16.8) | 0 | 153.04 (117.6–179.38) | 55.85 / 24.09 / 13.55 | 310 | 3–6 |
| 5000 | no-text | 135.1 | 59.24 | 16.8 (16.7–16.8) | 0 | 167.07 (147.93–215.56) | 45.33 / 27.58 / 5.64 | 390 | 5–7 |
| 5000 | own | 168.3 | 46.3 | 50 (16.7–66.6) | 2 | 148.65 (116.5–347.98) | 50.24 / 24.11 / 4.02 | 420 | 16–16 |
| 5000 | native | 808 | 60.37 | 16.7 (16.7–16.7) | 0 | 173.91 (134.7–192.88) | 3.7 / 0 / 0 | 330 | 5000–5000 |
| 5000 | tanstack | 152.3 | 50.45 | 16.8 (16.7–50.1) | 1 | 252.02 (146.72–387.05) | 63.51 / 32.09 / 7.75 | 470 | 4–7 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Other costs

| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |
|:--|--:|--:|:--|--:|:--|
| virtua:1000 | 186.3 | 2.03 | 4 / 5 / 6 / 6 | 101.08 | 4.29 / 24.03 |
| no-text:1000 | 203.3 | 1.88 | 5 / 5 / 6 / 7 | 87.79 | 9.37 / 74.48 |
| native:1000 | 265.6 | 1.73 | 1000 / 1000 / 1000 / 1000 | 147.03 | 37.63 / 48.29 |
| tanstack:1000 | 143.6 | 2.19 | 4 / 5 / 6 / 7 | 96.52 | 19.32 / 73.75 |
| own:1000 | 389.5 | 1.92 | 16 / 16 / 16 / 16 | 100.04 | 27.09 / 49.46 |
| previous:1000 | 312.2 | 1.92 | 16 / 16 / 16 / 16 | 104.17 | 17.89 / 60.91 |

² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.
³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.

## Fairness and coverage

All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.

| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |
|:--|--:|--:|--:|--:|
| previous:5000 | 0 / 33 | 0 | 0 | 0 |
| virtua:1000 | 13 / 33 | 0 | 0 | 0 |
| no-text:1000 | 0 / 33 | 0 | 8394 | 0 |
| own:5000 | 0 / 33 | 0 | 0 | 0 |
| native:1000 | 0 / 33 | 0 | 0 | 0 |
| tanstack:1000 | 0 / 33 | 0 | 8618 | 0 |
| tanstack:5000 | 3 / 33 | 0 | 47121 | 0 |
| own:1000 | 0 / 33 | 0 | 0 | 0 |
| virtua:5000 | 10 / 33 | 0 | 0 | 0 |
| no-text:5000 | 0 / 33 | 0 | 46053 | 0 |
| previous:1000 | 0 / 33 | 0 | 0 | 0 |
| native:5000 | 0 / 33 | 0 | 0 | 0 |

See [methodology and exact adapter settings](README.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.
