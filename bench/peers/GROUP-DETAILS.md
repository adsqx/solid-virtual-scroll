# Same-fixture production scroll comparison

158.0.8127.0 · 840×720 · mixed corpus · 6 blocks · 24 updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](group-results.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.

## Continuous reading

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 5000 | per-row | 132.05 | 60.49 | 16.7 (16.7–16.8) | 0 | 29.47 (23.85–63.26) | 5.31 / 0 / 0 | 125 | 16–16 |
| 5000 | own | 196.25 | 61.1 | 16.7 (16.7–16.8) | 0 | 30.35 (25.29–59.11) | 6.73 / 0 / 0 | 135 | 16–16 |
| 5000 | previous | 122.75 | 61.3 | 16.75 (16.7–16.8) | 0 | 26.75 (20.02–40.02) | 6.32 / 0 / 0 | 125 | 16–16 |
| 5000 | group | 143.95 | 61.55 | 16.7 (16.7–16.8) | 0 | 33.11 (16.82–46.19) | 7.64 / 0 / 0 | 130 | 16–16 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Mixed long seeks and reversals

Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.

| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |
|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|
| 5000 | per-row | 132.05 | 60.85 | 16.7 (16.7–50) | 0 | 130.03 (115–192.75) | 34.72 / 25.35 / 6.19 | 280 | 16–16 |
| 5000 | own | 196.25 | 61.2 | 16.7 (16.7–16.8) | 0 | 88.06 (66.55–173.99) | 25.18 / 17.36 / 5.03 | 220 | 16–16 |
| 5000 | previous | 122.75 | 60.54 | 16.75 (16.7–50) | 0 | 108.52 (71.28–267.23) | 29.79 / 18.7 / 5.13 | 220 | 16–16 |
| 5000 | group | 143.95 | 60.54 | 16.7 (16.7–33.4) | 0 | 115.92 (69.63–384.16) | 30.34 / 19.21 / 7.83 | 280 | 16–16 |

¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.

## Other costs

| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |
|:--|--:|--:|:--|--:|:--|
| per-row:5000 | 202 | 3.21 | 16 / 16 / 16 / 16 | 118.81 | 11.15 / 57.02 |
| own:5000 | 202.5 | 3.21 | 16 / 16 / 16 / 16 | 113.98 | 9.96 / 44.5 |
| previous:5000 | 259.75 | 3.2 | 16 / 16 / 16 / 16 | 113.13 | 7.86 / 36.38 |
| group:5000 | 364.6 | 3.21 | 16 / 16 / 16 / 16 | 113.93 | 47.23 / 58.56 |

² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.
³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.

## Fairness and coverage

All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.

| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |
|:--|--:|--:|--:|--:|
| per-row:5000 | 1 / 25 | 0 | 0 | 0 |
| own:5000 | 0 / 25 | 0 | 0 | 0 |
| previous:5000 | 0 / 25 | 0 | 0 | 0 |
| group:5000 | 0 / 25 | 0 | 0 | 0 |

See [methodology and exact adapter settings](README.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.
