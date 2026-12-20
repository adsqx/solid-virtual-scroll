# Lean default benchmark (guarded v2 compared with v3 and v4)

[224 timed samples](bench/peers/v4-results.json.gz) · [timings, trace and memory](bench/peers/V4-DETAILS.md).

5,000 deterministic mixed-height text rows, eight order-balanced blocks on the same Chromium 158 renderer, 24 scroll steps. Module entry + required default chunk shrank from 20.94 to 16.55 KB. Canvas, Pretext and text-worker loading now remains off the default path. A safely covered steady window reuses its prior keyed array.

| Variant | First row cold/warm, ms | All ready warm, ms | Seek UI/renderer CPU, ms | Renderer PSS, MiB |
|---|---:|---:|---:|---:|
| Guarded v2 | 287 / 124 | 124 | 100 / 235 | 117 |
| V3 startup trial | 219 / 117 | 117 | 132 / 270 | 116 |
| V4 immediate | 234 / 111 | 111 | 113 / 250 | 114 |
| V4 post-paint trial | 194 / 126 | 165 | 113 / 235 | 114 |
| Native | 697 / 827 | 827 | 145 / 255 | 248 |
| TanStack | 253 / 121 | 121 | 80 / 210 | 107 |
| virtua | 251 / 120 | 120 | 124 / 225 | 109 |

Paired v4-immediate differences versus guarded v2: first visible −12 ms warm and −32 ms cold; live seek main task −0.5 ms, renderer −20 ms, p95 essentially unchanged. Group medians differ from medians of ordered pair differences. Spreads are large: warm first-visible 79–205 ms guarded and 69–255 ms immediate; cold 162–617 and 121–478 ms. Consequently **smaller default JS is demonstrated; do not claim a decisive seek CPU win or universal faster startup**. PSS is one end-of-traversal Linux Chromium renderer process snapshot, not per-library memory or a second median.

All own variants kept the tested 16 rows, reached index 4,999 and had no uncovered sampled viewport or input clamp after readiness. Matching absolute pixel-to-row versus native only held at 30 of 75 points on this hard seek trace; unknown offscreen DOM heights had to be estimated. The 96px no-text equal-hint comparison is in the separate v3 run. TanStack's 96px hint hit temporary scroll-range clamping; virtua had six frames with transient missing probes; both reached the correct final row after settling. The probe verifies the first row's bounding box at paint opportunity; none of these numbers is actual compositor presentation.

Keep immediate estimation for the general default. In the separate pre-ready scroll probe, both guarded v2 and immediate v4 stayed at 180px and row 1 (same as native). Post-paint v4 responded while its predictions were unready but settled at median 448px and row 3. That trade is worse for early interaction, even if deferring can reduce cold ready-to-first-row latency. The post-paint arm is experimental and not a recommended public default.
