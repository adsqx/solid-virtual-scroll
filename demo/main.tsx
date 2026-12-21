import { For, onMount } from "solid-js";
import { render } from "solid-js/web";
import { VirtualScroll, type ListHandle } from "../src";
import "./style.css";
declare const __PLACEMENT_LAB__: boolean;
const labPlacements = typeof __PLACEMENT_LAB__!=="undefined" && __PLACEMENT_LAB__;
const q = new URLSearchParams(location.search);
const option = <T extends string>(key: string, values: readonly T[], d: T) => {
  const v = q.get(key) as T;
  return values.includes(v) ? v : d;
};
const mode = option("mode", ["native", "window", "append"] as const, "window"),
  kind = option(
    "estimator",
    ["coarse", "canvas", "pretext"] as const,
    "coarse",
  ),
  placement = option("placement", ["spacer", "transform", "block"] as const, "spacer"),
  content = option(
    "content",
    ["short", "mixed", "multilingual"] as const,
    "mixed",
  );
const count = Math.max(
    1,
    Math.min(50000, Number(q.get("count") ?? 800) || 800),
  ),
  budget = Math.max(1, Math.min(500, Number(q.get("budget") ?? 16) || 16)),
  execution = option("execution", ["main", "worker"] as const, "main"),
  geometry = option("geometry", ["main", "worker"] as const, execution),
  worker =
    q.has("worker") && q.get("worker") !== "auto"
      ? q.get("worker") === "1"
      : execution === "worker";
const seed = (i: number) => {
  let x = ((i + 1) * 2654435761) >>> 0;
  x ^= x >>> 15;
  return x >>> 0;
};
const clauses = [
  "The view follows the anchor, not the estimate.",
  "A small list of observations contains one idea per line.",
  "Some lines arrive after the initial paint; the document remains the source of truth.",
  "A wrapping label changes the shape of the row and shifts every offset below it.",
];
const langs = [
  "Obserwacja szerokości w różnych językach.",
  "長い文章には空白がありません。",
  "مرحبا بالعالم وخطوط متغيرة.",
  "한국어 텍스트 예시입니다.",
  "👩🏽‍💻 donnée mesurée — naïve.",
];
const rows = Array.from({ length: count }, (_, i) => {
  const n = seed(i),
    id = String(i + 1).padStart(4, "0"),
    w = content === "multilingual" ? langs : clauses;
  const line =
    content === "short"
      ? clauses[n % 4]
      : Array.from(
          { length: 1 + (n % 7) },
          (_, j) => w[(n + j) % w.length],
        ).join(i % 11 === 0 ? "\n" : " ");
  return { id: i, text: id + "  " + line };
});
const emptyStats = () => ({
  measureCount: 0,
  measureMs: 0,
  estimateMs: 0,
  estimateCount: 0,
  workerBatches: 0,
  fallbackBatches: 0,
  estimatedErrorCount: 0,
  estimatedErrorAbsSum: 0,
  peakMounted: count,
  geometryRequests: 0,
  geometryBatches: 0,
  geometryHits: 0,
  geometryFallbacks: 0,
  geometryMs: 0,
});
let handle: ListHandle | undefined;
const lab = {
  ready: false,
  stats: () => handle?.stats() ?? emptyStats(),
  invalidate: () => handle?.invalidate(),
  jump: (i: number) => {
    if (handle) handle.scrollToIndex(i);
    else {
      const v = document.querySelector<HTMLElement>("#viewport")!,
        row = v.querySelector<HTMLElement>('[data-index="' + i + '"]');
      if (row)
        v.scrollTop +=
          row.getBoundingClientRect().top - v.getBoundingClientRect().top;
    }
  },
};
Object.assign(window, { lab });
const Row = (props: { text: string }) => (
  <div class="rowtext">{props.text}</div>
);
const Select = (props: {
  label: string;
  name: string;
  current: string;
  values: readonly string[];
}) => (
  <label>
    {props.label}
    <select name={props.name} aria-label={props.label}>
      <For each={props.values}>
        {(v) => (
          <option value={v} selected={v === props.current}>
            {v}
          </option>
        )}
      </For>
    </select>
  </label>
);
function Demo() {
  onMount(() => {
    if (mode === "native") lab.ready = true;
  });
  return (
    <main>
      <header>
        <span>FIELD NOTES　/　01</span>
        <span>SOLID · DOM LAB</span>
      </header>
      <section class="intro">
        <p class="eyebrow">INTERFACE ENGINEERING</p>
        <h1>
          Scroll <em>studies.</em>
        </h1>
        <p>
          One native scroll surface. Three ways to manage its rows. Compare what
          stays mounted when the height of every entry is unknown.
        </p>
      </section>
      <div class="bench">
        <aside>
          <h2>Experiment</h2>
          <form>
            <Select
              name="mode"
              label="Mode"
              values={["native", "window", "append"]}
              current={mode}
            />
            {labPlacements && <Select
              name="placement"
              label="Placement"
              values={["spacer", "transform", "row-top", "block", "block-y", "block-top", "block-translate"]}
              current={q.get("placement")??placement}
            />}
            <Select
              name="estimator"
              label="Estimator"
              values={["coarse", "canvas", "pretext"]}
              current={kind}
            />
            <Select
              name="content"
              label="Content"
              values={["short", "mixed", "multilingual"]}
              current={content}
            />
            <label>
              Rows
              <input
                name="count"
                type="number"
                min="1"
                max="50000"
                value={count}
              />
            </label>
            <label>
              Window target
              <input
                name="budget"
                type="number"
                min="1"
                max="500"
                value={budget}
              />
            </label>
            <Select
              name="execution"
              label="Execution"
              values={["main", "worker"]}
              current={execution}
            />
            <label>
              Text worker
              <select aria-label="Text worker" name="worker">
                <option
                  value="auto"
                  selected={!q.has("worker") || q.get("worker") === "auto"}
                >
                  inherit
                </option>
                <option value="0" selected={q.get("worker") === "0"}>
                  off
                </option>
                <option value="1" selected={q.get("worker") === "1"}>
                  on
                </option>
              </select>
            </label>
            <label>
              Geometry
              <select name="geometry" aria-label="Geometry">
                <option
                  value="auto"
                  selected={!q.has("geometry") || q.get("geometry") === "auto"}
                >
                  inherit
                </option>
                <option value="main" selected={q.get("geometry") === "main"}>
                  main
                </option>
                <option
                  value="worker"
                  selected={q.get("geometry") === "worker"}
                >
                  worker
                </option>
              </select>
            </label>
            <button>Apply</button>
          </form>
        </aside>
        <article>
          <div class="meta">
            <span>LIVE SPECIMEN</span>
            <span>{count} RECORDS</span>
          </div>
          {mode === "native" ? (
            <div
              class="viewport"
              id="viewport"
              role="list"
              aria-label="Scroll specimen"
              tabindex={0}
            >
              <For each={rows}>
                {(r) => (
                  <div
                    role="listitem"
                    tabindex={-1}
                    data-vrow=""
                    data-index={r.id}
                    aria-posinset={r.id + 1}
                    aria-setsize={count}
                  >
                    <Row text={r.text} />
                  </div>
                )}
              </For>
            </div>
          ) : (
            <VirtualScroll
              id="viewport"
              class="viewport"
              label="Scroll specimen"
              items={rows}
              key={(r) => r.id}
              mode={mode}
              placement={placement}
              budget={budget}
              text={(r) => r.text}
              estimator={kind}
              execution={execution}
              geometry={geometry}
              worker={worker}
              font="14px Arial"
              lineHeight={20}
              paddingX={24}
              paddingY={24}
              onReady={(h) => {
                handle = h;
              }}
              onEstimatesSettled={() => {
                lab.ready = true;
              }}
            >
              {(item) => <Row text={item().text} />}
            </VirtualScroll>
          )}
          <div class="legend">
            <strong>
              {mode === "native"
                ? "Full DOM"
                : mode === "append"
                  ? "Keep visited rows"
                  : "Bounded DOM window"}
            </strong>
            <p>
              {mode === "native"
                ? "All records are mounted immediately; no estimates or worker."
                : mode === "append"
                  ? "Visited records stay mounted, even after a jump. Unvisited gaps stay empty."
                  : "Visible records are always rendered, even if they exceed the selected window."}
            </p>
          </div>
        </article>
      </div>
    </main>
  );
}
render(() => <Demo />, document.querySelector("#app")!);
