# Virtual Scroll for Solid, React and Angular

A list component which keeps only the visible rows in the document. Give it
records, a stable key per record and a row renderer. Row heights are not
needed: rows are measured, and may wrap, load images or change size later.
Scrolling is the browser's own.

| Framework | Import | Key | Row |
| --- | --- | --- | --- |
| Solid 1.9, 2 | `solid-variable-scroll-lab` | `key` or `itemKey` | accessor callback |
| [React 19](adapters/react/README.md) | `solid-variable-scroll-lab/react` | `itemKey` | child callback |
| [Angular 20.3 to 22](adapters/angular/README.md) | `solid-variable-scroll-lab/angular` | `[itemKey]` | typed template |

## Install

Install from Git, pinned to a commit you have reviewed (`prepare` builds the
package), or run `npm pack` here and install the `.tgz`. Frameworks are optional peer dependencies.

## Use

```tsx
import { VirtualList, type ListHandle } from 'solid-variable-scroll-lab';

type Message = { id: string; body: string };
export function Messages(props: { rows: readonly Message[] }) {
  let list: ListHandle | undefined;
  return <>
    <button onClick={() => list?.scrollToIndex(props.rows.length - 1)}>Latest</button>
    <VirtualList style={{ height: '65vh' }} label="Conversation"
      items={props.rows} key={row => row.id} onReady={handle => { list = handle; }}>
      {row => <article>{row().body}</article>}
    </VirtualList>
  </>;
}
```

The viewport needs a definite height; the rows do not. `VirtualScroll` is
another name for the same component. React and Angular examples are in the
adapter READMEs.

## Options

| Option | Meaning |
| --- | --- |
| `mode` | `window`: visible rows plus overscan. `append`: rows stay mounted once visited, so memory grows. `auto`: every row up to `nativeThreshold`, then a window. Default: `window` in Solid, `auto` in React and Angular. |
| `nativeThreshold` | Row count up to which `auto` renders everything. Default 40. |
| `overscan` | Extra rows on each side. Default 2. |
| `budget` | A soft target of mounted rows instead of `overscan`. Visible rows and the focused row always win. |
| `estimate` | Height hint in px for unmeasured rows. Without it they take the median of the first measured rows. |
| `geometryWorker` | Calculate ranges in a Worker. |
| `buffered` | React and Angular, experimental: refill only when the mounted rows are used up. See [measurements](bench/FRAMEWORKS.md#buffered-scrolling). |

The handle has `scrollToIndex(index)`. In Solid it also has `invalidate()`
(external CSS changed the fonts) and `stats()`.

### Solid only

On Solid 2 add the export condition `solid-2`: `resolve.conditions: ['solid-2', ...defaultClientConditions]` in Vite,
`customConditions: ['solid-2']` in `tsconfig.json`. Without it the build stops at an import Solid 2 no longer has.

| Option | Meaning |
| --- | --- |
| `text`, `estimator` | Predict heights from each record's text: `coarse` (default), `canvas`, or `pretext` (loads [Pretext 1.0.0](https://github.com/chenglou/pretext) on demand). |
| `font`, `lineHeight`, `paddingX`, `paddingY` | The text box the prediction should match. Paddings are totals in px. |
| `worker`, `geometry`, `execution` | Move text estimation, range calculation, or both (`execution="worker"`) off the main thread. |
| `onReady`, `onEstimatesSettled` | The handle, and the end of the first estimation. |
| `placement` | Deprecated. All values use the same in-flow spacers. |

Workers are created from Blob or data URLs, so a strict `worker-src` policy
blocks them; the list then works on the main thread. A Worker adds startup
and message cost and is not a speedup by itself. Estimator accuracy and cost:
[bench/ACCURACY.md](bench/ACCURACY.md).

## Behaviour

- The first visible record stays in place when records are prepended or rows
  above change height. At a scroll position of exactly 0 the list behaves like
  a plain scroll box: prepended records appear at the top. For chat history,
  load older messages shortly before the reader reaches the top.
- After `scrollToIndex`, the target stays put while rows are measured, until
  the user scrolls or the records change. An end reached by the End key or the
  scrollbar stays the end.
- Rows have `role="listitem"` with their position in the full list. A focused
  row stays mounted until focus leaves it. The browser's find and print see
  mounted rows only.
- Keys must be unique and stable. Replace a record object when it changes.
- Vertical element scrolling only: no window scrolling, horizontal lists,
  grids or masonry. Server rendering gives an empty viewport in React and
  Angular; the Solid entry is client-only (import it dynamically under SSR).
  Very tall lists hit the browser's maximum element height.

## Size

Bytes of a basic list, gzip -9 (brotli in [results](bench/compare/results/sizes.json)):
the symbols an application imports, minified by Vite 7, framework runtime and
RxJS external.

| Library | Solid | React | Angular |
| --- | ---: | ---: | ---: |
| **This library** | 6,225 | 5,290 | 6,308 |
| virtua | 4,703 | 4,245 | 5,770 |
| react-window | | 6,619 | |
| TanStack Virtual | 12,964 | 13,427 | 13,386 |
| react-virtuoso | | 20,836 | |
| Angular CDK scrolling (fixed heights) | | | 7,989 |
| @solid-primitives/virtual (fixed heights) | 689 | | |

virtua is 0.5 to 1.5 KB smaller. This library's figure includes Vite's preload
helper (about 0.6 KB), which its lazy chunks need and which an application
with any other lazy import already has. The Solid text estimators, up to 89 KB
gzip with Pretext, load only when used.

## Speed

Variable heights, main-thread milliseconds, lower is better: median (range).
`Mount` is all work until the list is up and idle. `Read` scrolls 90 frames at
120 px, `Fling` 90 frames at 1,500 px, both with the CPU throttled 4 times.
`all rows` is the framework rendering every row without a library.

| | Library | Mount 10,000 | Mount 100,000 | Heap, 100,000 | Read | Fling |
|---|---|---:|---:|---:|---:|---:|
| Solid | **this library** | 24 (19–31) | 52 (47–89) | 2.7 MB | 769 (531–1,178) | 1,182 (928–1,411) |
| Solid | TanStack Virtual | 37 (32–44) | 59 (47–109) | 0.9 MB | 1,230 (780–1,416) | 1,166 (856–1,258) |
| Solid | virtua | 24 (19–33) | 32 (21–49) | 1.3 MB | 1,212 (965–1,218) | 1,392 (1,318–1,582) |
| Solid | all rows | 352 (310–452) | — | — | 1,079 (860–1,314) | 3,059 (2,527–3,161) |
| React | **this library** | 41 (28–50) | 54 (43–72) | 2.6 MB | 1,279 (789–1,677) | 1,362 (1,091–1,377) |
| React | TanStack Virtual | 42 (38–47) | 57 (42–77) | 1.0 MB | 1,463 (1,073–1,801) | 1,272 (1,049–2,000) |
| React | virtua | 35 (23–59) | 37 (34–47) | 1.4 MB | 1,521 (1,128–1,661) | 1,930 (1,693–1,948) |
| React | react-virtuoso | 51 (34–65) | 46 (39–60) | 0.8 MB | 1,390 (1,193–1,771) | 1,938 (1,309–2,076) |
| React | react-window | 42 (29–78) | 52 (38–72) | 0.6 MB | 1,383 (1,103–1,874) | 2,430 (1,697–3,598) |
| React | all rows | 405 (293–535) | — | — | 1,139 (1,033–1,418) | 2,509 (2,220–3,625) |
| Angular | **this library** | 49 (31–70) | 54 (51–107) | 2.8 MB | 920 (797–1,652) | 1,640 (1,440–1,969) |
| Angular | TanStack Virtual | 46 (35–66) | 47 (40–49) | 1.1 MB | 1,748 (1,346–2,382) | 2,584 (1,547–2,635) |
| Angular | virtua | 45 (38–76) | 36 (35–52) | 1.7 MB | 2,636 (2,259–2,745) | 3,397 (2,678–3,612) |
| Angular | all rows | 474 (369–634) | — | — | 1,786 (1,340–2,134) | 2,514 (2,509–3,243) |

Where this library loses or only ties:

- Heap at 100,000 rows: about 1.5 to 4 times that of the others, because it
  keeps a key index and a height index for every record.
- Mounting 100,000 rows: virtua is faster in all three frameworks.
- Flings: level with TanStack Virtual in Solid and React.
- Fixed 40 px rows (below): libraries told the height can skip measuring, and
  several are cheaper there. This library always measures.

| | Library | Read | Fling |
|---|---|---:|---:|
| Solid | **this library** | 651 (648–1,851) | 1,808 (1,596–2,287) |
| Solid | TanStack Virtual | 1,481 (1,287–1,509) | 1,354 (967–1,390) |
| Solid | virtua | 1,944 (999–1,956) | 2,121 (1,394–2,548) |
| Solid | solid-primitives | 910 (682–1,455) | 843 (775–884) |
| React | **this library** | 1,203 (979–1,882) | 1,513 (1,031–1,784) |
| React | TanStack Virtual | 1,869 (1,179–2,451) | 2,028 (1,449–2,484) |
| React | virtua | 1,588 (1,173–1,820) | 1,995 (1,243–3,643) |
| React | react-virtuoso | 1,133 (907–2,353) | 1,121 (988–1,407) |
| React | react-window | 1,261 (1,074–1,379) | 1,462 (1,379–1,635) |
| Angular | **this library** | 1,277 (1,090–1,643) | 1,395 (1,290–1,994) |
| Angular | TanStack Virtual | 1,127 (949–1,358) | 1,079 (974–1,559) |
| Angular | virtua | 2,209 (1,425–2,519) | 2,951 (1,619–4,275) |
| Angular | Angular CDK | 1,686 (870–1,960) | 1,617 (1,055–2,084) |

The host was a shared 4-core VM (Xeon 2.10 GHz, Chromium 159) with other work
running, load up to 17. Treat differences inside the ranges as ties. Mount is
5 runs, scrolling 3, in rotating order.

At 1,500 px per frame, some frames were painted before their rows: Angular CDK
in all 90 (fixed heights, zoneless application; zone.js was not measured),
react-window in 17 (variable heights), virtua in 1. The other libraries, this one included, had none.

## Behaviour compared

10,000 rows of unknown height, the same in all three frameworks unless a range
is shown.

| Library | End key: rows short | Drag to end: rows short | Prepend mid-list | Prepend at top | Width 400 to 280 px: row shift | Scrollbar length error |
| --- | ---: | ---: | --- | --- | ---: | ---: |
| **This library** | 0 | 0 | held | moves | 20 px | -16% |
| virtua (`shift`) | 55 to 80 | 4 | held | held | 20 px | -36% |
| TanStack Virtual (`anchorTo: 'end'`) | 4,900 to 5,000 | 3 | held | held | 40 px | -32% |
| react-virtuoso (`firstItemIndex`) | 166 | 10 | held | held | 60 px | -58% |
| react-window | 0 | 4 | lost | lost | 254 px | -24% |

`scrollToIndex` landed within 1 px in every library. The End key row is the
real key in headless Chromium with smooth scrolling.

## Reproduce

```sh
npm ci && npm run build
cd bench/compare && npm ci
node sizes.mjs
node build.mjs
CHROMIUM_PATH=/path/to/chromium ./run-all.sh   # about 30 minutes, then prints every table
```

The compared versions are pinned in
[bench/compare/package.json](bench/compare/package.json): TanStack Virtual
core 3.22.2 (Solid 3.14.4, React 3.15.4, Angular 6.2.4), virtua 0.55.0 for
Solid and 0.56.1 for React and Angular, react-window 2.5.7, react-virtuoso
4.18.27, Angular CDK 20.2.14, @solid-primitives/virtual 0.2.7; Solid 1.9.21,
React 19.3.1, Angular 20.3.26. Raw results are in
[bench/compare/results](bench/compare/results). Each library uses its defaults
and documented dynamic-height setup; TanStack and react-window, which require
a size hint, get 60 px. The scrolling is scripted `scrollTop` in a headless
desktop browser, not a finger on a phone.

## Other entry points

- `solid-variable-scroll-lab/window-controller`: the DOM controller under the
  React and Angular adapters.
- `/height-index`: the measured height index alone.
- `/native-window`: range geometry for a scroller you already own.
  `new NativeWindow(count)` allocates nothing per item until a measured pitch
  differs; `.set(i, height)`, then `.range(scrollY, viewportHeight, budget)`.
- `/fixed-pitch-range`: `createFixedPitchRange(threshold, overscan)` for rows
  with one CSS pitch. `/fixed-pitch-range/default` is the 64/7 preset.

## Develop

Node 24.

```sh
npm ci
npm run typecheck
npm test
npm run test:adapters
npm run test:packed
CHROMIUM_PATH=/path/to/chromium node scripts/consumer.mjs
npm run demo
```

The browser checks run against the built demo: `npm run build:demo && npm run
preview`, then `CHROMIUM_PATH=/path/to/chromium node scripts/smoke.mjs`. With
npm 10.9, set `npm_config_foreground_scripts=false` for `test:packed` and
`consumer.mjs`, or the build output lands in `npm pack --json`.

Earlier studies of placement, window size, Workers, memory and chat rows:
[bench/README.md](bench/README.md), [framework hosts](bench/FRAMEWORKS.md),
[stages](bench/STAGE-RESULTS.md), [chat](bench/CHAT.md),
[peers](bench/peers/README.md), [final results](bench/results/final.md),
[iteration](PERFORMANCE-ITERATION.md), [release evidence](V4-FINDINGS.md) and
[how to repeat them](BENCH-REPRODUCTION.md).

Bundled optional third-party code: [Pretext license](THIRD-PARTY-NOTICES.txt).
