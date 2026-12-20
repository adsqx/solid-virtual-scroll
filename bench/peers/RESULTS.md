# Same-fixture production scroll comparison

158.0.8127.0 · 840×720 · mixed corpus · 3 blocks · 32 updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](results.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.

## Continuous reading

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 40 | native | 65.6 | 60.91 | 16.7 (16.7–16.7) | 0 | 41.09 (26.73–127.83) | 9.11 / 0 / 0 | 190 | 40–40 |
| 40 | own | 82.8 | 60.49 | 16.8 (16.8–16.8) | 0 | 35.16 (31.83–53.83) | 10.18 / 0 / 0 | 140 | 16–16 |
| 40 | tanstack | 88.4 | 59.99 | 16.7 (16.7–33.4) | 0 | 81.57 (41.2–81.92) | 21.66 / 3.4 / 0.82 | 230 | 4–7 |
| 40 | virtua | 115.3 | 59.93 | 16.8 (16.7–16.8) | 0 | 59.57 (52.42–178.02) | 17.26 / 6.13 / 3.25 | 200 | 3–6 |
| 80 | native | 79.3 | 58.45 | 16.8 (16.8–150) | 1 | 63.69 (40.53–469.75) | 5.93 / 0 / 0 | 300 | 80–80 |
| 80 | own | 82.2 | 60.8 | 16.8 (16.7–33.3) | 0 | 62.08 (29.11–85.4) | 7.44 / 0 / 0 | 270 | 16–16 |
| 80 | tanstack | 98.7 | 60.32 | 16.7 (16.7–16.8) | 0 | 65.69 (44.72–100.73) | 26.96 / 2.42 / 1.15 | 230 | 4–7 |
| 80 | virtua | 568.1 | 59.69 | 16.8 (16.8–33.4) | 1 | 60.85 (43.57–200.33) | 24.21 / 2.87 / 1.12 | 270 | 3–7 |
| 1000 | native | 182.4 | 60.72 | 16.7 (16.7–233.3) | 0 | 43.42 (32.6–299.23) | 4.49 / 0 / 0 | 200 | 1000–1000 |
| 1000 | own | 136 | 60.07 | 16.7 (16.7–16.8) | 0 | 38.57 (36.29–49.91) | 8.68 / 0 / 0 | 180 | 16–16 |
| 1000 | tanstack | 115.7 | 60.69 | 16.7 (16.7–16.8) | 0 | 46.1 (36.52–133.3) | 12.06 / 3.42 / 2.48 | 210 | 4–7 |
| 1000 | virtua | 85.1 | 59.66 | 16.7 (16.7–16.7) | 0 | 57.83 (43.4–107.91) | 15.78 / 5.18 / 1.15 | 210 | 3–6 |
| 5000 | native | 803.8 | 61.07 | 16.8 (16.7–16.8) | 0 | 49.57 (34.07–52.92) | 7.3 / 0 / 0 | 210 | 5000–5000 |
| 5000 | own | 380.3 | 60.32 | 16.7 (16.7–16.8) | 0 | 45.98 (30.3–54.82) | 11.82 / 0 / 0 | 210 | 16–16 |
| 5000 | tanstack | 111 | 60.66 | 16.8 (16.7–33.3) | 0 | 52.73 (42.17–302) | 11.37 / 1.61 / 0.73 | 210 | 4–7 |
| 5000 | virtua | 116.8 | 60.48 | 16.8 (16.7–16.8) | 0 | 55.88 (48.7–121.09) | 15.21 / 3.31 / 1.29 | 180 | 3–6 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Mixed long seeks and reversals

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 40 | native | 65.6 | 54.66 | 16.8 (16.7–66.7) | 1 | 94.17 (21.45–289.89) | 13.58 / 0 / 0 | 280 | 40–40 |
| 40 | own | 82.8 | 42.67 | 50 (16.8–50.1) | 3 | 324.06 (135.45–391) | 71.26 / 47.63 / 13.08 | 690 | 16–16 |
| 40 | tanstack | 88.4 | 59.88 | 16.8 (16.7–33.3) | 0 | 106.79 (77.08–198.57) | 41.1 / 15.92 / 5.61 | 220 | 4–7 |
| 40 | virtua | 115.3 | 59.65 | 16.8 (16.7–33.3) | 0 | 193.47 (112.65–350.1) | 68.34 / 33.41 / 16.75 | 370 | 3–6 |
| 80 | native | 79.3 | 59.6 | 16.8 (16.8–16.8) | 0 | 94.61 (43.96–260.42) | 5.99 / 0 / 0 | 360 | 80–80 |
| 80 | own | 82.2 | 60.06 | 16.7 (16.7–33.3) | 0 | 76.62 (76.56–203.36) | 21.82 / 9.81 / 3.68 | 200 | 16–16 |
| 80 | tanstack | 98.7 | 60.38 | 16.8 (16.7–16.8) | 0 | 102.73 (87.58–232.3) | 35.54 / 12.57 / 6.87 | 230 | 4–7 |
| 80 | virtua | 568.1 | 60.62 | 16.8 (16.7–16.8) | 0 | 190.61 (110.1–482.34) | 65.36 / 28.78 / 15.89 | 370 | 3–7 |
| 1000 | native | 182.4 | 60.53 | 16.8 (16.7–100) | 0 | 142.02 (75.44–330.53) | 7.44 / 0 / 0 | 400 | 1000–1000 |
| 1000 | own | 136 | 59.99 | 16.7 (16.7–66.6) | 0 | 211.15 (160.21–219.38) | 52.29 / 44.31 / 9.87 | 450 | 16–16 |
| 1000 | tanstack | 115.7 | 60.05 | 16.7 (16.7–16.7) | 0 | 142.9 (101.07–199.4) | 51.33 / 21.62 / 7.15 | 330 | 4–7 |
| 1000 | virtua | 85.1 | 45.06 | 33.3 (16.7–33.3) | 2 | 357.28 (179.99–375.75) | 185.13 / 38.53 / 18.61 | 660 | 3–6 |
| 5000 | native | 803.8 | 60.53 | 16.7 (16.7–16.7) | 0 | 181.65 (174.76–220.66) | 4.77 / 0 / 0 | 320 | 5000–5000 |
| 5000 | own | 380.3 | 61.24 | 16.7 (16.7–16.7) | 0 | 185.76 (150.82–218.06) | 60.07 / 44.45 / 9.74 | 360 | 16–16 |
| 5000 | tanstack | 111 | 60.11 | 16.8 (16.8–33.4) | 0 | 159.3 (122.5–311.47) | 58.04 / 18.94 / 9.06 | 300 | 4–7 |
| 5000 | virtua | 116.8 | 61.01 | 16.7 (16.7–16.8) | 0 | 103.03 (102.24–159.67) | 43.64 / 18.51 / 8.24 | 220 | 3–6 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Other costs

| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |
|:--|--:|--:|:--|--:|:--|
| native:1000 | 259.1 | 1.73 | 1000 / 1000 / 1000 / 1000 | 142.99 | 74.58 / 59.51 |
| tanstack:1000 | 141.3 | 2.18 | 4 / 5 / 6 / 7 | 95.77 | 9.32 / 49.67 |
| virtua:1000 | 192.2 | 2.05 | 4 / 5 / 6 / 6 | 96.15 | 6.54 / 28.31 |
| own:1000 | 211.4 | 1.94 | 16 / 16 / 16 / 16 | 107.85 | 23.51 / 78.11 |

² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.
³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.

## Fairness and coverage

All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.

| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |
|:--|--:|--:|--:|--:|
| tanstack:80 | 0 / 33 | 0 | 0 | 0 |
| native:1000 | 0 / 33 | 0 | 0 | 0 |
| own:80 | 0 / 33 | 0 | 0 | 0 |
| tanstack:1000 | 0 / 33 | 0 | 8618 | 0 |
| virtua:1000 | 13 / 33 | 0 | 0 | 0 |
| virtua:40 | 0 / 33 | 0 | 0 | 0 |
| native:80 | 0 / 33 | 0 | 0 | 0 |
| tanstack:40 | 0 / 33 | 0 | 0 | 0 |
| virtua:80 | 3 / 33 | 0 | 0 | 0 |
| own:1000 | 0 / 33 | 0 | 0 | 0 |
| tanstack:5000 | 3 / 33 | 0 | 47121 | 0 |
| native:40 | 0 / 33 | 0 | 0 | 0 |
| native:5000 | 0 / 33 | 0 | 0 | 0 |
| virtua:5000 | 10 / 33 | 0 | 0 | 0 |
| own:40 | 0 / 33 | 0 | 0 | 0 |
| own:5000 | 0 / 33 | 0 | 0 | 0 |

See [methodology and exact adapter settings](README.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.
