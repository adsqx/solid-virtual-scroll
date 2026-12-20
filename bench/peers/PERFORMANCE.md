# Same-fixture production scroll comparison

158.0.8127.0 · 840×720 · mixed corpus · 3 blocks · 32 updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](perf-results.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.

## Continuous reading

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 40 | virtua | 95.5 | 60.71 | 16.7 (16.7–16.8) | 0 | 44.58 (38.6–64.78) | 12.01 / 4.42 / 1.1 | 210 | 3–6 |
| 40 | tanstack | 127.8 | 43.82 | 83.3 (16.7–133.3) | 3 | 133.14 (42.68–631.58) | 38.68 / 5.24 / 3.01 | 460 | 4–7 |
| 40 | native | 65.9 | 60.56 | 16.8 (16.8–33.3) | 0 | 34.17 (28.2–165.98) | 8.67 / 0 / 0 | 160 | 40–40 |
| 40 | previous | 111.4 | 60.46 | 16.7 (16.7–16.8) | 0 | 42.52 (36.86–48.49) | 9.04 / 0 / 0 | 210 | 16–16 |
| 40 | auto | 98.5 | 61.41 | 16.8 (16.7–16.8) | 0 | 32.82 (31.24–35.54) | 8.38 / 0 / 0 | 160 | 40–40 |
| 40 | own | 91.5 | 58.92 | 16.8 (16.7–33.4) | 1 | 42.76 (40.83–151.05) | 17.38 / 0 / 0 | 210 | 16–16 |
| 80 | virtua | 75.7 | 58.12 | 16.8 (16.7–66.6) | 1 | 98.53 (86.33–186.01) | 33.88 / 7.05 / 5.38 | 340 | 3–7 |
| 80 | tanstack | 75.1 | 59.99 | 16.8 (16.7–16.8) | 0 | 57.63 (48.58–89.62) | 17.79 / 3.22 / 0.72 | 210 | 4–7 |
| 80 | native | 109.8 | 53.69 | 33.3 (16.8–66.7) | 3 | 153.26 (81.91–329.12) | 24.5 / 0 / 0 | 480 | 80–80 |
| 80 | previous | 79.5 | 58.51 | 16.8 (16.7–50) | 1 | 45.21 (31.54–114.85) | 10.22 / 0 / 0 | 200 | 16–16 |
| 80 | auto | 68.1 | 52.01 | 16.8 (16.8–33.3) | 1 | 144.97 (129.58–326.29) | 57.15 / 3.28 / 1 | 340 | 6–8 |
| 80 | own | 83.9 | 60.56 | 16.7 (16.7–16.7) | 0 | 35.85 (35.49–42.5) | 11.6 / 0 / 0 | 170 | 16–16 |
| 1000 | virtua | 114.4 | 60.78 | 16.8 (16.7–16.8) | 0 | 47.58 (42.78–57.8) | 15.6 / 3.49 / 1.08 | 170 | 3–6 |
| 1000 | tanstack | 174.8 | 60.93 | 16.7 (16.7–16.8) | 0 | 45.72 (41.09–55.83) | 14.53 / 3.47 / 0.52 | 220 | 4–7 |
| 1000 | native | 172.5 | 58.37 | 16.8 (16.7–16.8) | 1 | 73.39 (43.83–96.41) | 8.01 / 0 / 0 | 240 | 1000–1000 |
| 1000 | previous | 109.8 | 58.6 | 16.8 (16.8–49.9) | 1 | 32.24 (26.56–103.2) | 6.4 / 0 / 0 | 180 | 16–16 |
| 1000 | auto | 72.2 | 60.64 | 16.8 (16.7–83.3) | 0 | 50.71 (36.29–231.89) | 15.97 / 3.35 / 0.47 | 210 | 7–9 |
| 1000 | own | 94.7 | 60.62 | 16.7 (16.7–16.7) | 0 | 46.35 (35.09–48.68) | 11.13 / 0 / 0 | 220 | 16–16 |
| 5000 | virtua | 129.3 | 60.57 | 16.8 (16.8–50) | 0 | 65.51 (63.51–240.05) | 20.05 / 4.3 / 1.46 | 240 | 3–6 |
| 5000 | tanstack | 104 | 60.53 | 16.7 (16.7–16.8) | 0 | 36.33 (35.32–96.52) | 10.82 / 3.32 / 0.69 | 150 | 4–7 |
| 5000 | native | 683.2 | 60.61 | 16.7 (16.7–16.8) | 0 | 42.57 (34.58–45.63) | 4.3 / 0 / 0 | 160 | 5000–5000 |
| 5000 | previous | 297.2 | 60.81 | 16.8 (16.7–50) | 0 | 35.49 (27.66–141.92) | 9.18 / 0 / 0 | 180 | 16–16 |
| 5000 | auto | 128.3 | 60.94 | 16.8 (16.8–16.8) | 0 | 39.24 (36.65–47.92) | 10.3 / 2.73 / 1.08 | 180 | 6–9 |
| 5000 | own | 208.4 | 60.38 | 16.7 (16.7–16.7) | 0 | 33.55 (32.13–34.44) | 7.14 / 0 / 0 | 150 | 16–16 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Mixed long seeks and reversals

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 40 | virtua | 95.5 | 59.82 | 16.8 (16.7–50) | 0 | 159.72 (91.23–467.12) | 54.94 / 24.53 / 11.26 | 340 | 3–6 |
| 40 | tanstack | 127.8 | 61.28 | 16.7 (16.7–16.8) | 0 | 129.19 (101.95–192.05) | 43.46 / 23.42 / 7.67 | 260 | 4–7 |
| 40 | native | 65.9 | 61.42 | 16.7 (16.7–16.8) | 0 | 34.54 (32.4–35.21) | 6.67 / 0 / 0 | 170 | 40–40 |
| 40 | previous | 111.4 | 60.84 | 16.8 (16.8–16.8) | 0 | 218.17 (103.11–269.6) | 34.09 / 14.09 / 4.43 | 550 | 16–16 |
| 40 | auto | 98.5 | 61.31 | 16.7 (16.7–16.7) | 0 | 47.06 (37.5–48.08) | 10.67 / 0 / 0 | 180 | 40–40 |
| 40 | own | 91.5 | 58.83 | 16.7 (16.7–50.1) | 1 | 144.1 (69.22–238.93) | 35.32 / 9.21 / 5.18 | 320 | 16–16 |
| 80 | virtua | 75.7 | 59.15 | 16.7 (16.7–16.8) | 0 | 188.37 (98.47–219.3) | 93.89 / 15.73 / 8.65 | 400 | 3–7 |
| 80 | tanstack | 75.1 | 60.09 | 16.8 (16.8–50) | 0 | 134.03 (118.8–301.12) | 63.19 / 20.78 / 5.41 | 290 | 4–7 |
| 80 | native | 109.8 | 60.74 | 16.8 (16.8–16.8) | 0 | 45.54 (41.24–46.64) | 3.85 / 0 / 0 | 210 | 80–80 |
| 80 | previous | 79.5 | 60.41 | 16.7 (16.7–16.8) | 0 | 112.75 (109.59–169.43) | 28.69 / 17.82 / 5.86 | 290 | 16–16 |
| 80 | auto | 68.1 | 60.51 | 16.8 (16.7–16.8) | 0 | 105.45 (69.59–122.85) | 19.78 / 19.62 / 9.2 | 260 | 6–8 |
| 80 | own | 83.9 | 61.02 | 16.8 (16.7–16.8) | 0 | 125.56 (71.17–533.23) | 46.67 / 13.46 / 3.13 | 280 | 16–16 |
| 1000 | virtua | 114.4 | 57.44 | 16.8 (16.7–116.7) | 1 | 112.59 (109.08–354.92) | 46.17 / 20.98 / 6.97 | 220 | 3–6 |
| 1000 | tanstack | 174.8 | 50.66 | 33.3 (33.2–33.4) | 2 | 231.67 (198.08–233.39) | 86.33 / 20.26 / 8.84 | 450 | 4–7 |
| 1000 | native | 172.5 | 61.23 | 16.8 (16.8–83.3) | 0 | 158.24 (83.73–540.39) | 6.94 / 0 / 0 | 330 | 1000–1000 |
| 1000 | previous | 109.8 | 60.72 | 16.8 (16.8–16.8) | 0 | 125.9 (112.87–145.16) | 33.8 / 27.24 / 8.98 | 270 | 16–16 |
| 1000 | auto | 72.2 | 61.4 | 16.8 (16.7–16.8) | 0 | 108.72 (72.6–143.87) | 29.09 / 14.53 / 4.45 | 370 | 7–9 |
| 1000 | own | 94.7 | 60.2 | 16.7 (16.7–16.8) | 0 | 112.16 (90.79–152.2) | 24.99 / 17.88 / 5.99 | 240 | 16–16 |
| 5000 | virtua | 129.3 | 60.61 | 16.7 (16.7–16.8) | 0 | 129.42 (94.65–191.88) | 41.15 / 21.15 / 15.63 | 270 | 3–6 |
| 5000 | tanstack | 104 | 54.78 | 33.3 (16.7–33.3) | 2 | 158.25 (93.85–192.38) | 52 / 27.1 / 9.54 | 380 | 4–7 |
| 5000 | native | 683.2 | 60.69 | 16.8 (16.8–33.4) | 0 | 195.84 (177.14–244.96) | 4.02 / 0 / 0 | 350 | 5000–5000 |
| 5000 | previous | 297.2 | 60.94 | 16.7 (16.7–16.8) | 0 | 156.18 (119.42–189.6) | 44.71 / 29.54 / 8.01 | 350 | 16–16 |
| 5000 | auto | 128.3 | 58.76 | 16.8 (16.8–133.3) | 1 | 98.7 (95.32–627.81) | 22.16 / 17.68 / 3.53 | 270 | 6–9 |
| 5000 | own | 208.4 | 60.07 | 16.7 (16.7–16.7) | 0 | 106.33 (104.87–111.63) | 27.8 / 17.62 / 3.78 | 250 | 16–16 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Other costs

| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |
|:--|--:|--:|:--|--:|:--|
| tanstack:1000 | 208.9 | 2.18 | 4 / 5 / 6 / 7 | 93.87 | 7.04 / 31.26 |
| virtua:1000 | 140.3 | 2 | 4 / 5 / 6 / 6 | 97.77 | 6.82 / 33.18 |
| native:1000 | 249.3 | 1.73 | 1000 / 1000 / 1000 / 1000 | 142.28 | 47.04 / 46.87 |
| previous:1000 | 332.2 | 1.94 | 16 / 16 / 16 / 16 | 107.61 | 25.52 / 37.2 |
| own:1000 | 179.8 | 1.92 | 16 / 16 / 16 / 16 | 102.09 | 15.65 / 51.09 |
| auto:1000 | 420.3 | 1.87 | 7 / 7 / 8 / 9 | 94.13 | 15.83 / 52.27 |

² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.
³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.

## Fairness and coverage

All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.

| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |
|:--|--:|--:|--:|--:|
| virtua:80 | 3 / 33 | 0 | 0 | 0 |
| tanstack:1000 | 0 / 33 | 0 | 8618 | 0 |
| native:80 | 0 / 33 | 0 | 0 | 0 |
| virtua:1000 | 13 / 33 | 0 | 0 | 0 |
| previous:40 | 0 / 33 | 0 | 0 | 0 |
| native:5000 | 0 / 33 | 0 | 0 | 0 |
| native:1000 | 0 / 33 | 0 | 0 | 0 |
| previous:1000 | 0 / 33 | 0 | 0 | 0 |
| virtua:40 | 0 / 33 | 0 | 0 | 0 |
| auto:80 | 0 / 33 | 0 | 0 | 0 |
| previous:80 | 0 / 33 | 0 | 0 | 0 |
| previous:5000 | 0 / 33 | 0 | 0 | 0 |
| auto:40 | 0 / 33 | 0 | 0 | 0 |
| own:80 | 0 / 33 | 0 | 0 | 0 |
| tanstack:80 | 0 / 33 | 0 | 0 | 0 |
| tanstack:40 | 0 / 33 | 0 | 0 | 0 |
| own:1000 | 0 / 33 | 0 | 0 | 0 |
| auto:1000 | 0 / 33 | 0 | 0 | 0 |
| tanstack:5000 | 3 / 33 | 0 | 47121 | 0 |
| native:40 | 0 / 33 | 0 | 0 | 0 |
| auto:5000 | 0 / 33 | 0 | 0 | 0 |
| virtua:5000 | 10 / 33 | 0 | 0 | 0 |
| own:40 | 0 / 33 | 0 | 0 | 0 |
| own:5000 | 0 / 33 | 0 | 0 | 0 |

See [comparison methodology and tuned interpretation](../../PERFORMANCE-ITERATION.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.
