# Virtual Scroll for Solid, React and Angular

Supply records, a stable key and a row renderer. A native scroll surface and
`ResizeObserver` handle wrapping, images and later size changes. No row height
is required. The same measured height index, budget, sparse gap and key
selection functions serve all three frameworks.

| Framework | Import | Stable key | Renderer |
| --- | --- | --- | --- |
| Solid 1.9 | `solid-variable-scroll-lab` | `key` or `itemKey` | accessor callback |
| [React 19](adapters/react/README.md) | `solid-variable-scroll-lab/react` | `itemKey` | child callback |
| [Angular 20.3](adapters/angular/README.md) | `solid-variable-scroll-lab/angular` | `[itemKey]` | typed projected template |

The root keeps the existing Solid API. React and Angular use a shared DOM
controller, also available at `solid-variable-scroll-lab/window-controller`.
Each adapter imports only its own framework. The packed consumer test installs
each entry in isolation with its own peers. With framework code external and
worker chunks deferred, the packed build measured 4,311 initial gzip
bytes for React, 5,792 for Angular and 5,349 for Solid.
Angular uses partial compilation.
Final application sizes depend on the linker and bundler.

Choose `mode="auto"` for the same behavior on every host. It keeps up to 40
rows mounted natively and windows larger lists. React and Angular default to
auto. Solid keeps its existing window default. All support `estimate` as a
hint, dynamic overscan of two per side by default, an explicit soft `budget`
such as 40, retained focus, `scrollToIndex`, append retention and on-demand
`geometryWorker`. Solid additionally exposes text estimation, invalidation and
diagnostic counters. For chat, keep message state outside the window and render
one field per mounted row. The [Markdown comparison](bench/CHAT.md) and
[placement and peer runs](bench/FRAMEWORKS.md) describe the tradeoffs.

## Compare React and Angular scroll performance

Run `npm run bench:hosts:browser` after installing the locked dependencies to compare native rows, VirtualList, TanStack Virtual and virtua on the same variable-height text. Run `CHROMIUM_PATH=/path/to/chromium npm run bench:hosts` for repeated renderer task and thread-time measurements. See the [interactive benchmark and protocol](bench/hosts/README.md) and [framework measurements](bench/FRAMEWORKS.md).

**React and Angular keep the one-row refill reserve by default.**
For reading-heavy lists, try the experimental `buffered={true}` prop in
React or `[buffered]="true"` in Angular. It waits until the viewport leaves
the mounted range. The geometry worker always uses the default policy.
In [React trials at 1,000 rows](bench/FRAMEWORKS.md#buffered-scrolling),
long reads required five layouts instead of nine, but long seeks took
more renderer task time. The host benchmark uses the default unless
you add `--buffered`.

To check for blank React frames during distant jumps, run
`CHROMIUM_PATH=/path/to/chromium npm run bench:hosts:jumps -- --compare`.
In the [React jump test](bench/FRAMEWORKS.md#react-jump-fix), 12 of 25
captured frames were blank before the change and none of 13 after it.

## Try it locally

Requires Node 24 (the unit runner uses native TypeScript stripping).

```sh
npm ci
npm test
npm run test:adapters
npm run test:packed
npm run typecheck
npm run demo
```

Open the loopback address printed by Vite. Try 80 and 5,000 records, switch between Native, Window and Append, and compare the same deterministic text. The demo never sends your data to an external service. To build both release artifacts:

```sh
npm run build
npm run build:demo
npm pack
```

Install the local `.tgz` with the matching framework. A Git install runs the build in `prepare`. Pin a reviewed commit when installing from Git.

## Use with Solid

```tsx
import { VirtualList, type ListHandle } from 'solid-variable-scroll-lab';

type Message = { id: string; body: string };
export function Messages(props: { rows: readonly Message[] }) {
  let list: ListHandle | undefined;
  return <>
    <button onClick={() => list?.scrollToIndex(120)}>Jump to record 121</button>
    <VirtualList
      style={{height: '65vh'}}
      label="Conversation"
      items={props.rows}
      key={row => row.id}
      budget={16}
      onReady={handle => { list = handle; }}
    >
      {row => <article>{row().body}</article>}
    </VirtualList>
  </>;
}
```

The **viewport**, not the items, needs a definite height. An ordinary DOM row is rendered, not a virtual DOM description. Solid's reactive accessors `row()` and `index()` let the same keyed node survive reorders. Use unique, stable keys; replace records when their offscreen content changes. Accessible list roles, full-list positions and set size are supplied. The viewport accepts normal keyboard scrolling. A focused row stays mounted until focus leaves it, even outside the window. Native browser find/print cannot see unmounted rows; use the full DOM for accessibility workflows that need the entire document.

### Choose retention; row placement is shared

| Option | What stays in the document |
| --- | --- |
| Native baseline (demo) | Every row, ordinary DOM, no observers/estimators/workers. |
| `mode="auto"` | When there are at most `nativeThreshold` rows (40 by default), mount all of them. Larger lists use the virtual window. |
| `mode="window"` (default) | Visible rows plus overscan up to a target of `budget` rows. The target is **soft**: all visible rows and the focused row win. |
| `mode="append"` | Every row that was mounted stays mounted until removed from the dataset. Jumping over unvisited rows does not materialize them. Memory grows with exploration. |

The production component keeps rows in normal flow with space for omitted rows. The legacy `placement` prop (including `"transform"` and `"block"`) still type-checks, but all spellings now select exactly the same renderer, not CSS transforms. If you styled absolute/translated internals, remove those overrides. There is no custom scrolling: pointer, wheel, touch and keyboard use the same native scroll surface. An update to the height index preserves the first visible **key** and its intra-row offset when possible. A Fenwick tree indexes measured heights in O(log n) per changed row or offset lookup. The full index uses O(n) memory even in window mode.

If you omit `budget`, the target is derived from the currently visible count and `overscan` (two additional rows on each side by default). An explicit `budget` remains a soft total row target. For deeper performance rationale, see [the tuned iteration](PERFORMANCE-ITERATION.md).

### Main thread or Worker

Leave `execution="main"` (default) or set `execution="worker"` for both text and viewport computation:

```tsx
<VirtualList execution="worker" items={records} key={r => r.id}
  text={r => r.description} estimator="pretext" style={{height: '65vh'}}>
  {r => <article>{r().description}</article>}
</VirtualList>
```

For experiments, `worker={false|true}` overrides **text estimation** only; `geometry="main"|"worker"` independently overrides range/position calculation. In worker mode a separate numeric planner mirrors the prefix index, coalesces range requests, and returns a row window and prefix offsets. A matching reply drives row selection and placement; outdated replies are discarded. While pending, the previous range can be reused only if it covers the viewport. After a large jump, resize or worker failure the main index can fill the viewport immediately. This trades an additional O(n) index and message transfers for the ability to move range calculations off the UI thread; it does **not** make an O(log n) operation intrinsically faster. DOM rendering, ResizeObserver, focus and scroll anchoring always remain on the main thread.

### Optional text estimators

Omit `text` for arbitrary JSX: the initial fallback is 48px, followed by authoritative DOM measurements. With a text projection, the default is `estimator="coarse"`, `worker={false}`. Configure predictions to match the *actual* text content box:

```tsx
<VirtualList
  items={messages} key={m => m.id} style={{height:'480px'}}
  text={m => m.body} estimator="pretext" worker
  font="14px Arial" lineHeight={20} paddingX={24} paddingY={24}
>
  {m => <div style={{
    font:'14px/20px Arial', padding:'12px',
    'white-space':'pre-wrap', 'overflow-wrap':'anywhere'
  }}>{m().body}</div>}
</VirtualList>
```

- **Coarse** estimates line count from character count, width and font size. It is intentionally imprecise, especially for variable glyph widths or complex scripts.
- **Canvas** approximates wrapping with `measureText`; it is not the browser's CSS layout algorithm.
- **Pretext** lazily loads the pinned [Pretext 1.0.0](https://github.com/chenglou/pretext) engine and calls `prepare` / `layout`. No Pretext payload or worker is requested on the default path. If a prediction fails, the DOM observer corrects the mounted row’s height.
- **Text Worker** is opt-in. This worker predicts batched text heights only (no worker reads DOM). Geometry uses a separate worker only when enabled. Cancellation/generation checks discard stale results after resizing or changing data. It falls back to main-thread prediction if unavailable or when server-provided web fonts are only installed in the document. An idle text worker terminates. The geometry worker is disposed with the list. The distributed worker factories create module workers from Blob/data URLs; a strict worker-src policy may block them. In that case the list stays functional on the main thread; do not weaken your CSP just to turn workers on. A worker does not make all processing free: startup, message transfer and updating the index still cost time.
- `paddingX` / `paddingY` are **totals**, in pixels. If a complex row includes arbitrary markup, asynchronously loaded media, trailing blank lines or fonts that differ from the prediction, expect errors before observation. Provide image dimensions when possible. On font load and width changes the geometry is re-estimated. Call `handle.invalidate()` when external CSS changes font metrics without a browser font-loading event.
- `handle.stats()` returns counters. Estimate elapsed time includes async waiting, not exclusively CPU. Measured-row error is sampled against the hint available on first observation (not a clean estimator-only oracle). See the separate accuracy benchmark.

## Validate and measure

In our controlled Chromium plain-text run, Pretext matched all tested row heights; the coarse estimate matched 63% of wrapped rows and 17% of multilingual rows. All three matched the short-text height. That is a reason to consider Pretext for precise jumps in text-heavy views, **not** to charge every small list for the dependency. See [accuracy, startup costs, exact corpus and raw results](bench/ACCURACY.md).

See [benchmark methodology](bench/README.md) for reproduction and interpretation. Run performance tests on a production build, not the Vite dev server. Use the same row markup, dimensions, dataset and trajectory for native and virtual lists. Compare first render, time to all estimates, retained mounts and steady frame intervals separately. A natural 60 Hz frame ceiling, cached fonts and a fast host can mask differences. There is no single correct threshold for all devices and row renderers. Append-only is a retention policy, **not** a memory optimization.

```sh
npm run build:demo
npm run preview
# In another terminal, with an installed Chrome/Chromium:
CHROMIUM_PATH=/path/to/chrome node scripts/smoke.mjs
CHROMIUM_PATH=/path/to/chrome node bench/run.mjs standard
# Build first; verify the packed artifact in isolated consumer apps too:
CHROMIUM_PATH=/path/to/chrome node scripts/consumer.mjs
```

### What the measurements actually support

The selected version uses the lean **immediate** path. Its default library
download is smaller, and sampled cold/warm startup improved without a clear
steady seek winner. We deliberately did not ship post-paint estimation or the
single transformed wrapper: the first distorted early input and the second did
not beat the spacer. See [balanced release evidence](V4-FINDINGS.md),
[full v3 details](bench/peers/V3-DETAILS.md), [grouped layout trial](bench/peers/GROUP-DETAILS.md)
and [reproduce the studies](BENCH-REPRODUCTION.md).

[Performance iteration and 288 matched measurements](PERFORMANCE-ITERATION.md): the tuned 16-row window reduced 5,000-row warm ready from **297 to 208 ms** and seek renderer CPU from **350 to 250 ms** without changing measured p95 frame interval. See the report for the native and peer trade-offs.

The links below are the original pre-tuning baseline experiments.

[Full final results](bench/results/final.md) · [CSV](bench/results/final.csv) · [raw frames and counters](bench/results/final.json.gz) · [retention and memory chart](bench/results/final-memory.svg) · [independent TanStack / virtua comparison harness](bench/peers/README.md)

The final production-built demo ran in Chromium 158, 840 × 720, with a 320 px scrollport. We tested 24 configurations in three shuffled blocks, once on a fresh context and once on reload: **144 timed navigations**, plus separate memory/paint replays. The rows below compare a true full-DOM list against the default bounded window (16 rows, coarse estimates, main thread). Values are warm-reload medians. Startup distinguishes the **first visible rows** from **all initial estimates settled**; “scroll task” is renderer-main work over the same 32-step seek trace, not total system CPU.

| Records | First visible rows: native / window | Estimates settled: native / window | Scroll task: native / window | Peak mounted: native / window |
|---:|---:|---:|---:|---:|
| 40 | 109 / 77 ms | 109 / 77 ms | 75 / 101 ms | 40 / 16 |
| 80 | 87 / 125 ms | 87 / 125 ms | 45 / 157 ms | 80 / 16 |
| 1,000 | 220 / 84 ms | 220 / 305 ms | 143 / 142 ms | 1,000 / 16 |
| 5,000 | 884 / 133 ms | 884 / 293 ms | 225 / 163 ms | 5,000 / 16 |

- **No universal “virtualize at 40/80” rule.** For short/simple lists, start with plain DOM. Use a bounded window when initial rendering cost or the number of connected rows is the actual bottleneck. For the 5,000-row warm case, the first rows appeared much sooner with a window; median p95 frame interval was still about 16.8 ms **for both**, and the per-pair scroll-task advantage changed sign between runs. On a fresh browser context, the median *all-estimates-settled* time at 5,000 was 525 ms native versus 640 ms window. Different costs can point in different directions.
- **Window size:** 16 is a starting point, not an automatic switch threshold. At 1,000 mixed records, windows of 8/16/40 mounted 8/16/40 rows in this viewport. Warm median scroll task was 156/142/256 ms, with p95 frame intervals of 16.8/16.7/16.8 ms. A taller viewport or shorter rows may legitimately exceed the requested budget. Use append-only to keep visited component state, not to conserve memory: its live rows grew **16 → 59 → 107 → 207** on a fixed 96-step forward read; the bounded 16-row list stayed at 16.
- **Workers are opt-in.** Both the text worker and the independent numeric geometry worker ran; the latter can return a cached range/offset plan but never blocks native scrolling waiting for a reply. With the coarse estimator at 1,000 records, enabling the geometry worker raised warm median main-thread task time from 142 to 487 ms on the seek trace; Canvas cases were mixed. The two-worker Canvas run exposed two distinct worker V8 heaps (1.17 → 1.25 MiB combined on the separate reading trace). See the report for returned/accepted plans, main and worker heaps, process PSS/RSS, renderer CPU and paint/raster trace scopes. Offloading is not a guaranteed speedup.

The [preliminary 52-configuration sweep](bench/results/prototype-block.md) compares spacer vs transform, budgets, append-only, three estimators and different text corpora, on the **earlier artifact** before optional geometry offload. It is one shuffled block (104 cold/warm runs), not an additional repetition of the final code. [Independent accuracy data](bench/ACCURACY.md) covers multilingual wrapping. These desktop measurements do not establish energy use, GPU utilization or performance on an actual mobile device.

### Scope

The UI entry is a client-side Solid build: SSR applications must use a client-only dynamic import instead of importing it on the server. This version targets vertical element scrolling in a modern browser with ResizeObserver. It does not provide window/document scrolling, horizontal lists, masonry, automatic network loading, server-rendered rows, or an exact offscreen DOM size oracle. `scrollToIndex` uses estimated offsets for unknown rows; after measuring it keeps the anchor where possible. If a key disappears, the browser may clamp the position. Very tall lists also inherit the browser's maximum layout dimension. Validate on your own Safari/iOS, Android hardware, assistive technology and actual row workload before shipping. No deployment, publishing or production change is required to run the lab.

Bundled optional third-party code: [Pretext license](THIRD-PARTY-NOTICES.txt).

### JSX composition and native flow

```tsx
import { VirtualScroll } from "solid-variable-scroll-lab";

<VirtualScroll items={messages()} key={message => message.id}
  text={message => message.body} budget={40} placement="spacer"
  style={{ height: "65dvh" }}>
  {(message, index) => <article>{index() + 1}. {message().body}</article>}
</VirtualScroll>
```

The child is a **lazy row renderer**: Solid creates its JSX only for mounted keys.
Passing an already evaluated array of DOM elements would defeat virtualization.
The height above constrains the **viewport**, not any row. Measured height wins
when text wraps, a font loads, or a child changes size. A budget (e.g. 16, 40
or 80) is a target, not a reason to clip the viewport or discard keyboard focus.
`VirtualList` is the same component and its existing API remains supported.

* `spacer` (default): real before/after spacers with ordinary in-flow rows.
* `spacer`, `block`, `transform`: compatible prop values for the same production renderer. Only the isolated positioning benchmark renders genuinely different layouts.

An existing document-level scroll owner (e.g. a terminal with sticky rails) can
import `NativeWindow` from `solid-variable-scroll-lab/native-window` without
mounting another scrolling container. `new NativeWindow(items.length)` is
allocation-free with respect to the item count while rows match the initial
estimate. Apply measured positive pitches with `.set(i, height)`, ask
`.range(relativeScrollY, viewportHeight, budget)` for a half-open range, and
render that range with Solid's `<For>`. This low-level stage intentionally
performs no DOM access, observation, anchoring, or key reconciliation itself.

Detailed CPU stages, browser measurements and reproduction commands: [stage benchmark](bench/STAGE-RESULTS.md).

### Already-uniform external lists

For an existing document scroller whose CSS guarantees one row pitch, `createFixedPitchRange(threshold, overscan)` from `solid-variable-scroll-lab/fixed-pitch-range` creates a pure pixel-to-index lookup. For example, Trading Lab's existing policy uses `createFixedPitchRange(64, 7)`; calling the result with `(count, offset, viewport, pitch)` returns `{start, end}` with an exclusive end. The threshold preserves normal DOM for small lists; overscan is a number of rows on each side. The caller retains its own DOM and focus handling. This is not a second renderer or an estimator: mixed/unknown row heights belong to the default `<VirtualScroll>` component, which still uses its single normal-flow spacer renderer.

For the existing 64/7 policy specifically, the optional `solid-variable-scroll-lab/fixed-pitch-range/default` ESM exports `rowWindow(count, offset, viewport, pitch)` and `windowThreshold`. It is generated from the exact same factory function, not another algorithm or layout strategy. In legacy hosts this allows retaining the original minified hot path, without even a factory invocation at start. The synchronization test fails if the generated body drifts. Use the other entry point for custom thresholds or overscan.
