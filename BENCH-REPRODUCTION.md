# Reproduce the release and experimental benchmarks

The current library and demo build normally with `npm ci`, `npm run build` and
`npm run build:demo`. Optional browser test scripts use `CHROMIUM_PATH`. The basic
real-library comparison runs without old dependencies:

```sh
cd bench/peers
npm ci
npm run build
MODES=own,native,tanstack,virtua CHROMIUM_PATH=/path/to/chromium node run.mjs
```

All input fixtures are deterministic. Browser/OS/hardware affect timing. Read
the paired conclusions in [V4-FINDINGS.md](V4-FINDINGS.md), and the previous
same-budget comparison in [PERFORMANCE-ITERATION.md](PERFORMANCE-ITERATION.md).
The recorded experiments preserve raw measurements and hashed production assets.
No bundled third-party benchmark implementations are checked in.

## Exact historical source states

The [patches](bench/patches) reconstruct original v1, optimized v2, guarded v2,
startup v3, measured v4 (including the experimental post-paint arm), and the
grouped-transform trial from this checked-in source.

For the balanced 5,000-row run, build three disposable Git worktrees. Run from
the release checkout. Choose three new paths, not existing directories:

```sh
origin="$PWD"
for state in guard-v2 startup-v3 balanced-v4; do
  git worktree add --detach "../scroll-${state}" e8bac10112c9a582ba61adafb47585b5b081ed63
  (
    cd "../scroll-${state}"
    git apply "$origin/bench/patches/${state}.patch"
    npm ci
    npm run build
  )
done

cd ../scroll-balanced-v4/bench/peers
npm ci
mkdir -p reference-dist experimental-v3-dist
cp -R ../../../scroll-guard-v2/dist/. reference-dist/
cp -R ../../../scroll-startup-v3/dist/. experimental-v3-dist/
npm run build
MODES=previous,v3,own,after-paint,native,tanstack,virtua \
  COUNTS=5000 REPEATS=8 FRAMES=24 BALANCED=1 EARLY=1 \
  CHROMIUM_PATH=/path/to/chromium node run.mjs v4-reproduced.json
node report.mjs v4-reproduced.json V4-REPRODUCED.md
```

Do not benchmark post-paint using the release's immediate-only component.
The measured v4 patch re-enables that arm. For the optimized-v2 comparison,
apply that source patch and build `initial-v1` for `reference-dist`. For the
v3 startup comparison use `startup-v3` and the optimized-v2 build as the
reference. For the grouped-transform study use `group-trial`, and the
balanced-v4 build as reference; use modes `previous,own,per-row,group`, 5,000
rows, six balanced blocks and 24 steps. In all cases read the metrics and
limitations together, not a single speed rank.

## Controlled positioning comparison (not shipped in the runtime)

Run `npx vite build --config bench/placement.vite.ts`, then:
```sh
BENCH_BUILD=bench-dist CHROMIUM_PATH=/path/to/chrome BENCH_TRACE=1 BENCH_MEMORY=1 REPEATS=3 FRAMES=32 SEED=622589 node bench/run.mjs placements bench/results/placement-comparison-desktop.json
BENCH_BUILD=bench-dist CHROMIUM_PATH=/path/to/chrome BENCH_TRACE=1 BENCH_MEMORY=1 REPEATS=3 FRAMES=32 SEED=622589 MOBILE=1 VIEW_WIDTH=390 VIEW_HEIGHT=844 node bench/run.mjs placements bench/results/placement-comparison-mobile.json
```
Within a device the seven virtual arms use the same actual Solid controller, native viewport, row component, actual 1,000-row variable-height input, 40-row window, coarse/main estimator and trajectory. Compare normal flow + spacers; row absolute `top`; row `translateY`; and window absolute `top`, window `translateY`, window `translate3d`, or window individual CSS `translate`. The control mounts all 1,000 rows. Desktop Chromium and phone viewport emulation are not physical-phone or hardware-GPU measurements. The alternate placement policy is imported only by this benchmark's Vite configuration and is not included in the distributable library.

For the second, separately shuffled five-block crossover, use the same commands using `placement-finalists`, `SEED=744799 REPEATS=5 FRAMES=32`, and omit BENCH_TRACE and BENCH_MEMORY. Those profiles were collected in separate untimed replays of the broad matrix. [Raw results and the production choice](bench/results/placement-results.md).
