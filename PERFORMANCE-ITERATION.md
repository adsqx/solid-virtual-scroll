# Performance iteration

Separate initial release and optimizer. The previous deployed-in-test package
has entry SHA-256 `4d435173cbde9a2866d78b0d58797f38bcbe7a98df0b9b51182823257324c1a4`.
This experimental package's initial build has entry SHA-256
`fdc6053252cb5fd2c917c7d575d9913c71bdb520bcf2feee2fb722d449d1efec`.

## Measurement-driven changes

- The former warm-ready time at 5,000 rows included all estimated rows,
  many timer yields and reactive index updates, rather than only first paint.
  The cheap local estimator now makes identical mathematical predictions
  without copying each string into an array of lines. Up to 8,192 records
  use one linear index rebuild. Larger inputs and explicit Canvas, Pretext,
  or Worker modes avoid a potentially long one-shot main-thread job.
- Contiguous windows now use a single leading spacer. Sparse append/focus
  cases still position each gap. Virtual size corrections no longer write
  styles and synchronously read scroll geometry again in the same mutation.
- Window hysteresis retains a safe mounted range until the viewport approaches
  its margin; the window always covers visible rows when an initial
  estimate is corrected. The default overscan when a caller omits its
  budget is now two rows each side; explicit budget remains a soft total
  (8/16/40 remains available).
- Explicit `mode="auto"` uses the full DOM for at most 40 rows (override
  via `nativeThreshold`). This is not a universal crossover. The ordinary
  explicit modes retain their semantics. DOM measurement remains authoritative.

## Results

[Complete run and memory/coverage tables](bench/peers/PERFORMANCE.md) ·
[288 raw timed samples, gzip](bench/peers/perf-results.json.gz).
Headless Chromium 158, Linux, three interleaved blocks, same generated content and native scroll inputs. Each timed navigation captures both continuous reading and a seek-heavy trace. Ready is the first row plus two scheduled frames after initial estimates are ready, **not an eye-observed first paint**.

| 5,000 mixed-height rows | Warm ready | Seek UI tasks | Seek renderer CPU | Seek p95 | Mounted rows |
|---|---:|---:|---:|---:|---:|
| Previous, fixed 16 | 297 ms | 156 ms | 350 ms | 16.7 ms | 16 |
| Tuned, fixed 16 | 208 ms | 106 ms | 250 ms | 16.7 ms | 16 |
| Tuned auto/adaptive | 128 ms | 99 ms | 270 ms | 16.8 ms | 6–9 |
| Native | 683 ms | 196 ms | 350 ms | 16.8 ms | 5,000 |
| TanStack | 104 ms | 158 ms | 380 ms | 33.3 ms | 4–7 |
| virtua | 129 ms | 129 ms | 270 ms | 16.7 ms | 3–6 |

At 5,000 rows, the tuned library with the *same* 16 mounted rows brought startup down 30%, seek UI task time down 32%, and seek renderer CPU down 29%. It did not raise frame rate on this 60 Hz replay. The adaptive mode reached 128 ms, close to virtua, and used 6–9 elements. The first-visit advantage wasn't uniform: at 1,000 rows with the same 16 mounted rows, cold ready improved from 332 to 180 ms, seek renderer CPU from 270 to 240 ms, and one traversal ended with 102 vs 108 MiB renderer PSS; virtua took 220 ms on the same renderer CPU measure. Auto used 7–9 rows and 94 MiB PSS but took 370 ms seek renderer CPU in this run.

Both tuned modes showed no sampled coverage gap, stale index or clamped input across the 40/80/1,000/5,000 fixtures. On the long seeks, the TanStack adapter underestimated its initial scroll extent and clamped large seeks, while virtua showed transient sampled gaps that settled. These differences prevent treating the amounts of completed work as identical in every replay.

For small lists, start with ordinary DOM: at 40 rows, native startup was 66 ms versus 99 ms for the auto wrapper and 92 ms for the explicit tuned window. At 80 rows native used 46 ms seek UI-task time versus 105 ms adaptive. At thousands of elements, use `budget={16}` as a measured, stable choice for this corpus, or try adaptive for tighter DOM/memory and run your own tests. There is no single winner across sizes, metrics and workloads; this is not physical-phone, Safari or compositor-frame certification.

## Matched comparator

The benchmark tests the actual previous build, the optimized build with the
same explicit 16-row budget, optimized adaptive mode, native, pinned TanStack
and pinned virtua. Both own versions receive the same wrap estimator input
and complete all initial coarse hints before being marked ready; exact
monotone native scroll and mixed seeks use the same seeded text and pixel
trace for the four policies, including competitors. Startup, latency,
coverage and memory are reported individually. Header/viewport styling is unchanged.

### Reproduce the two-build comparison from Git

Use the detached original audited source commit (the parent of the tuning
commit), or the matching `baseline` branch if available.
Set `BASELINE_REF` to that commit SHA or verified branch before running. Build with the locked dependencies from
that checkout. `bench/peers/reference-dist` is a generated input, not a stored
dependency:

```sh
git worktree add --detach ../solid-scroll-reference "$BASELINE_REF"
(
  cd ../solid-scroll-reference
  npm ci
  npm run build
)
mkdir -p bench/peers/reference-dist
cp -R ../solid-scroll-reference/dist/. bench/peers/reference-dist/
sha256sum bench/peers/reference-dist/index.js
npm ci
npm run build
cd bench/peers
npm ci
npm run build
CHROMIUM_PATH=/path/to/chromium node run.mjs perf-results.json
node report.mjs perf-results.json PERFORMANCE.md
```

The previous library binary and generated peer build are excluded from source
control. Use an otherwise idle host. `COUNTS`, `REPEATS` and `FRAMES` can
shorten a smoke run; the full matrix uses 40, 80, 1,000 and 5,000 rows,
three repeats and 32 steps, with reading and rapid seek workloads.
