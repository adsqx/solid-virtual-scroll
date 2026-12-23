# React and Angular peer comparison

Run the package’s measured `VirtualList` alongside native keyed rows, TanStack Virtual and virtua. All comparisons use the [demo’s mixed text](../../demo/main.tsx) and [row styles](../../demo/style.css). The test exercises actual variable-height rows with a single native scrollport. A fixed-size list would need a different fixture.

## Run locally

From the repository root with Node 24 and npm, install the locked dependencies and launch the browser page.

```sh
npm ci
npm run bench:hosts:browser
```

Open [the comparison page](http://127.0.0.1:4191). Select React or Angular and 40, 1,000 or 5,000 rows. Click **Compare all four**. Keep the tab visible and let it control the scroll position. The page measures one pass in a fixed order. It displays the first visible row time, p95 animation frame interval, peak mounted rows across five sampled stops and the number of successful settled checks.

The CLI adds Chromium renderer metrics and balanced repetitions. Set `CHROMIUM_PATH` to an installed browser or install Playwright’s matching Chromium with `npx playwright-core install chromium`.

```sh
npm run bench:hosts -- --smoke
npm run bench:hosts
```

The smoke pass runs eight configurations with 1,000 rows and eight steps. The regular run covers two hosts, two counts, four implementations and four rounds. Each command builds the package and compiles the example hosts before measurement. JSON is written to `artifacts/hosts-smoke.json` or `artifacts/hosts.json`. To repeat an already compiled benchmark with different settings, use the following command.

```sh
COUNTS=40,1000,5000 REPEATS=4 FRAMES=32 HOST_OUTPUT=artifacts/long.json node bench/hosts/run.mjs
```

By default VirtualList uses the usual one-row refill reserve. Add
`--buffered` to any host CLI, or open [the buffered comparison page](http://127.0.0.1:4191/?buffered),
to try the experimental policy for the current VirtualList. Historical
adapters, native rows and other virtualizers keep their own policies.
The timing, mutation and jump reports record the flag as `buffered`.

## What is held constant

- React uses a production build. Angular uses strict AOT templates, linked partial declarations and zoneless change detection. Each framework loads all four options before sampling. The CLI uses one page per host, mounts each list from scratch and runs one untimed warm-up per configuration.
- Native rows, the local adapter, TanStack and virtua receive the same stable IDs and strings. The full DOM provides the pixel range and each reference height. Every virtual list receives a 128 px initial hint. VirtualList and TanStack request two extra rows on each side. Virtua’s buffer uses pixels, so it receives 256 px. The actual number of retained rows can differ.
- The CLI uses a 1,280 × 800 window with a 443 × 320 CSS pixel scrollport, including a stable scrollbar gutter. The interactive page allows a narrower scrollport on phones. A viewport or range mismatch across CLI hosts is an error.
- The four rounds rotate a balanced order so each implementation occupies each position once and follows every other implementation once. The browser stays warm. First-row timing begins at mount and ends at the first animation-frame check with visible, correct row-zero text. This excludes downloads, bundle parsing and corpus preparation.
- For reading, scripted `scrollTop` writes advance approximately 25 px per frame and return. The seek trace moves between nearby offsets and 51% and 91% of the native pixel range, then returns. Each implementation receives the same requested offsets. Estimated heights can change which row is visible at a given offset. Both traces include two settling frames after the final write in their CDP interval.
- The CLI takes deltas of Chromium’s `TaskDuration` and `ThreadTime` counters in milliseconds around each trace. The former tracks renderer main-thread task duration. The latter measures thread CPU time when available and is reported as null when absent. Task time can include waiting. The counters overlap and include harness work. They do not measure total process CPU, GPU time or energy. A p95 frame interval near the refresh period does not establish a performance lead.

## Correctness checks

Outside the timed traces, the harness samples five stops at 0%, 18%, 51%, 91% and the end. At each stop it checks mounted row identity, text and height, verifies contiguous coverage of the viewport, and checks for the first and last records at the endpoints. It samples once on the next animation frame and again five frames later. The end check follows the actual scroll limit as unseen heights are measured. Early coverage gaps can occur before a framework commits its next update. These are diagnostic samples, not a count of blank frames a user saw. Failed settled checks make the CLI exit with an error.

The JSON includes every interval, native range, target and actual offset, immediate scroll clamp, sampled first and last indices, peak mounted counts, package versions and hashes of the served assets. Real wheel, touch and keyboard latency, resizing during scrolling, image loading and live record updates require separate measurements.

## Diagnose React jumps

Run these commands from a checkout containing baseline commit `961d117`. The two builds share the same controller, React runtime and fixture. The comparison compiles the older React adapter directly from Git history.

```sh
npm run bench:hosts:jumps -- --compare
REPEATS=6 npm run bench:hosts -- --compare
```

The first command runs a separate, untimed compositor check. It jumps between 12 distant positions in the 1,000-row list. Chromium streams PNG frames over CDP. The harness counts dark text pixels in the light viewport interior, excluding the borders and scrollbar. A capture with zero dark pixels is blank. The full DOM provides a control. Capture delivery can skip frames, so counts refer to the received images only. The output `artifacts/host-jumps.json` stores pixel counts and DOM probes. No image is saved. Omit `--compare` to test only the current adapter and native control without Git history.

The second command alternates the old and current React adapters with the same reading and seek traces as the peer comparison. The separate output `artifacts/host-pair.json` includes the old revision, framework versions, hashes and all timing samples. Screen capture is disabled during timing.

## Compare complete controllers

The default `--compare` swaps only the historical React adapter. To include a
different controller, point `HOST_BASELINE` at a built checkout. The server
loads both React adapters and their controllers with a shared React runtime.
It records the checkout's HEAD, so build it from a clean tree. Start with
the locked dependencies in the current repository.

```sh
npm run build:hosts
git worktree add --detach artifacts/previous 7125e34
npm --prefix artifacts/previous ci
export HOST_BASELINE=artifacts/previous
REPEATS=6 node bench/hosts/run.mjs --compare --buffered
COUNTS=1000 FRAMES=96 REPEATS=6 HOST_OUTPUT=artifacts/host-long.json node bench/hosts/run.mjs --compare --buffered
node bench/hosts/jumps.mjs --compare --buffered
node bench/hosts/mutations.mjs --compare
mv artifacts/host-mutations.json artifacts/default-mutations.json
node bench/hosts/mutations.mjs --compare --buffered
unset HOST_BASELINE
git worktree remove artifacts/previous
```

The timing JSON now also includes renderer script, layout and style duration
deltas in milliseconds, plus layout and style recalculation counts where
Chromium exposes them. The counters can overlap. Do not sum them.

The separate DOM replay observes only additions and removals directly
under the measured window. It runs each 1,000-row route from a fresh mount.
The 24-step read moves to about 300 px and back. The 96-step read reaches
about 1,200 px at the same pace. A batch is one MutationObserver delivery,
which can include several row changes. It cannot count React renders that
leave the DOM unchanged. The observer is disconnected before the five
settled checks. See `artifacts/host-mutations.json` for the results.
