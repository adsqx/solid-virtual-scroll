import {
  For,
  batch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  type JSX,
  type Accessor,
} from "solid-js";
import { HeightIndex } from "./engine.js";
import {placementPolicy} from "./placement-policy.js";
import type { EstimateKind } from "./estimate.js";

import { createCoarseEstimator } from "./coarse.js";

import {buildKeyIndex, median, sparseGaps, windowBudget, windowKeys, type RowKey as Key} from "./window-stages.js";
export interface ListStats {
  measureMs: number;
  measureCount: number;
  estimateMs: number;
  estimateCount: number;
  workerBatches: number;
  fallbackBatches: number;
  estimatedErrorCount: number;
  estimatedErrorAbsSum: number;
  peakMounted: number;
  geometryRequests: number;
  geometryBatches: number;
  geometryHits: number;
  geometryFallbacks: number;
  geometryMs: number;
}
export interface ListHandle {
  scrollToIndex(index: number): void;
  invalidate(): void;
  stats(): ListStats;
}
export interface VirtualListProps<T> {
  items: readonly T[];
  key: (item: T) => Key;
  children: (item: Accessor<T>, index: Accessor<number>) => JSX.Element;
  mode?: "window" | "append" | "auto";
  /** Full DOM below this size when mode is auto. Default 40. */
  nativeThreshold?: number;
  /** Extra rows per side without an explicit budget. Default 2. */
  overscan?: number;
  /** @deprecated All legacy values now use one native in-flow spacer placement. No migration of callers required. */
  placement?: "spacer" | "transform" | "block";
  budget?: number;
  /** A hint, not a row height. Real DOM measurements always override estimates. */
  estimate?: number;
  text?: (item: T) => string;
  estimator?: EstimateKind;
  /** Select the execution backend for both text estimation and viewport math. */
  execution?: "main" | "worker";
  /** Optional independent overrides. */
  worker?: boolean;
  geometry?: "main" | "worker";
  geometryWorker?: boolean;
  font?: string;
  lineHeight?: number;
  paddingX?: number;
  paddingY?: number;
  id?: string;
  class?: string;
  label?: string;
  style?: JSX.CSSProperties;
  onReady?: (handle: ListHandle) => void;
  onEstimatesSettled?: () => void;
}
const finite = (n: unknown, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? n : fallback;
const equalKeys = (a: Key[], b: Key[]) =>
  a.length === b.length && a.every((k, i) => k === b[i]);

/** Local native scroll surface. Caller supplies a finite viewport height in CSS. */
export function VirtualList<T>(props: VirtualListProps<T> | (
  Omit<VirtualListProps<T>, 'key'> & { itemKey: (item: T) => Key }
)) {
  let viewport!: HTMLDivElement,
    tree = new HeightIndex([]),
    keys: Key[] = [],
    items: readonly T[] = [];
  let lookup = new Map<Key, number>(),
    measured = new Map<Key, number>(),
    visited = new Set<Key>();
  const nodes = new Map<Key, HTMLElement>();
  let rowObserver: ResizeObserver | undefined,
    viewObserver: ResizeObserver | undefined,
    active = false,
    job: AbortController | undefined;
  let width = 0,
    height = 0,
    lastMode = props.mode;
  // Without a hint or a text estimate, unmeasured rows take the height of the first rows measured.
  let learned: number | undefined;
  // The record scrollToIndex aimed at, held until the user scrolls or the records
  // change. Rows measured on arrival can otherwise leave it short, mostly at the end.
  let goal: Key | undefined, goalTop = 0;
  const unmeasured = () => finite(props.estimate, learned ?? 48);
  const [geo, bumpGeo] = createSignal(0),
    [data, bumpData] = createSignal(0),
    [scroll, setScroll] = createSignal(0),
    [focus, setFocus] = createSignal<Key | undefined>();
  const metrics: ListStats = {
    measureMs: 0,
    measureCount: 0,
    estimateMs: 0,
    estimateCount: 0,
    workerBatches: 0,
    fallbackBatches: 0,
    estimatedErrorCount: 0,
    estimatedErrorAbsSum: 0,
    peakMounted: 0,
    geometryRequests: 0,
    geometryBatches: 0,
    geometryHits: 0,
    geometryFallbacks: 0,
    geometryMs: 0,
  };
  const pulse = () => bumpGeo((x) => x + 1);
  const fullDOM=()=>props.mode==="auto"&&(data(),items.length<=finite(props.nativeThreshold,40));
  const budgetAt = (pos: number) => windowBudget(tree, pos, height, props.budget, props.overscan);

  type Planner = ReturnType<
    (typeof import("./geometry.js"))["createGeometryPlanner"]
  >;
  type Plan = Parameters<
    Parameters<(typeof import("./geometry.js"))["createGeometryPlanner"]>[0]
  >[0];
  let planner: Planner | undefined, accepted: Plan | undefined;
  let previousRange: [number, number] = [0, 0],
    pendingKey = "",
    setupGeneration = 0;
  const [plannerVersion, setPlannerVersion] = createSignal(0);
  const nativeMode = createMemo(fullDOM);
  const wantsGeometry = createMemo(() => {
    const requested = props.geometryWorker ?? ((props.geometry ?? props.execution ?? "main") === "worker");
    return requested && (data(), items.length > 0) && !nativeMode();
  });
  const changed = () => {
    accepted = undefined;
    pendingKey = "";
  };
  function resetGeometry() {
    changed();
    previousRange = [0, 0];
    if (planner) planner.reset(keys.map((_, i) => tree.height(i)));
  }
  function patchGeometry(changes: [number, number][]) {
    if (!planner || !changes.length) return;
    changed();
    planner.patch(changes);
  }
  function startPlanner() {
    const generation = ++setupGeneration;
    planner?.dispose();
    planner = undefined;
    changed();
    previousRange = [0, 0];
    pulse();
    if (!active || !wantsGeometry()) return;
    void import("./geometry.js")
      .then(({ createGeometryPlanner }) => {
        if (!active || generation !== setupGeneration) return;
        const failure = () => {
          metrics.geometryFallbacks++;
          if (generation !== setupGeneration) return;
          ++setupGeneration;
          planner?.dispose();
          planner = undefined;
          changed();
          pulse();
        };
        const next = createGeometryPlanner((plan) => {
          if (!active || generation !== setupGeneration) return;
          metrics.geometryBatches++;
          metrics.geometryMs += plan.computeMs;
          if (
            plan.scroll !== viewport.scrollTop ||
            plan.height !== height ||
            plan.budget !== budgetAt(plan.scroll)
          )
            return;
          accepted = plan;
          metrics.geometryHits++;
          setPlannerVersion((x) => x + 1);
        }, failure);
        if (generation !== setupGeneration) {
          next.dispose();
          return;
        }
        planner = next;
        resetGeometry();
        pulse();
      })
      .catch(() => {
        if (active && generation === setupGeneration) {
          metrics.geometryFallbacks++;
        }
      });
  }
  function viewportRange(pos: number, budget: number): [number, number] {
    if (!planner) return tree.range(pos, height, budget);
    plannerVersion();
    if (
      accepted?.scroll === pos &&
      accepted.height === height &&
      accepted.budget === budget
    ) {
      previousRange = accepted.range;
      return previousRange;
    }
    const tag = pos + ":" + height + ":" + budget;
    if (pendingKey !== tag) {
      pendingKey = tag;
      metrics.geometryRequests++;
      planner.request(pos, height, budget);
    }
    // The old mounted window is safe to keep while its native pixels cover every
    // visible row. For a thumb jump beyond it use the mirror immediately.
    const [a, b] = previousRange;
    if (
      a < b &&
      b <= tree.length &&
      tree.offset(a) <= pos &&
      tree.offset(b) >= Math.min(tree.total, pos + height)
    )
      return previousRange;
    return (previousRange = tree.range(pos, height, budget));
  }
  function rowOffset(i: number) {
    if (planner) {
      plannerVersion();
      if (accepted && i >= accepted.range[0] && i <= accepted.range[1])
        return accepted.offsets[i - accepted.range[0]];
    }
    return tree.offset(i);
  }
  /** Keeps the first visible key in place. A pending scrollToIndex, or an end
   * reached before its rows were measured, wins. */
  function mutate(fn: () => void, firstSizes = false) {
    const y=viewport?.scrollTop??0, i=tree.at(y), key=keys[i], inside=y-tree.offset(i);
    if(goal!==undefined&&Math.abs(y-goalTop)>1)goal=undefined;
    const ending=firstSizes&&y>0&&y>=tree.total-height-1&&!fullDOM();
    let nextY=y;
    batch(()=>{
      fn();pulse();
      const next=lookup.get(key), sought=goal===undefined?undefined:lookup.get(goal);
      if(sought!==undefined) nextY=goalTop=Math.max(0,Math.min(tree.offset(sought),tree.total-height));
      else if(ending) nextY=Math.max(0,tree.total-height);
      else if(active&&next!==undefined&&y>0){
        const target=tree.offset(next)+Math.min(Math.max(0,inside),Math.max(0,tree.height(next)-1));
        nextY=Math.max(0,Math.min(target,tree.total-height));
      }
      setScroll(nextY);
    });
    // Avoid reading scroll geometry immediately after writing DOM styles.
    if(active && Math.abs(nextY-y)>.5) viewport.scrollTop=nextY;
  }
  function reconcile(next: readonly T[]) {
    const previousLookup = lookup,
      prevItems = items,
      previous = measured,
      {keys: ks, lookup: byKey} = buildKeyIndex(next, "itemKey" in props ? props.itemKey : props.key);
    const pinned = focus();
    if (
      active &&
      pinned !== undefined &&
      !byKey.has(pinned) &&
      nodes.get(pinned)?.contains(document.activeElement)
    ) {
      viewport.focus({ preventScroll: true });
      setFocus(undefined);
    }
    goal = undefined;
    mutate(() => {
      measured = new Map();
      const hint = unmeasured();
      tree = new HeightIndex(
        ks.map((k, i) => {
          const p = previousLookup.get(k),
            h = previous.get(k);
          // A retained keyed DOM row stays observed across immutable record updates.
          // Its last measured height is more accurate than a hint. ResizeObserver
          // will update it if the new content actually changes the box size.
          if (p !== undefined && h !== undefined && (next[i] === prevItems[p] || nodes.has(k))) {
            measured.set(k, h);
            return h;
          }
          return hint;
        }),
      );
      keys = ks;
      items = next;
      lookup = byKey;
      resetGeometry();
      visited = new Set([...visited].filter((k) => byKey.has(k)));
      bumpData((x) => x + 1);
    });
  }
  // Prop-driven changes invalidate an in-flight batch even if keys remain the same.
  createEffect(
    on(
      () => Array.from(props.items),
      (rows) => {
        reconcile(rows);
        if (active) startEstimates();
      },
    ),
  );
  function startEstimates() {
    job?.abort();
    const ac = new AbortController();
    job = ac;
    const rows = items,
      keyset = keys,
      text = props.text,
      w = Math.max(1, width - (props.paddingX ?? 0));
    const settings = {
      kind: props.estimator ?? "coarse",
      font: props.font ?? "14px sans-serif",
      lineHeight: finite(props.lineHeight, 20),
      padding: Math.max(0, props.paddingY ?? 0),
    };
    const worker = props.worker ?? props.execution === "worker";
    if (!text || !rows.length || fullDOM()) {
      props.onEstimatesSettled?.();
      return;
    }
    if(settings.kind==="coarse"&&!worker&&rows.length<=8192) {
      // The cheap local estimator can complete in one indexed rebuild. Avoid
      // dozens of 4ms nested timer wakes and O(log n) point changes at startup.
      const t=performance.now(),predict=createCoarseEstimator(w,settings);
      try{
        const heights=rows.map((row,i)=>measured.get(keyset[i])??predict(text(row)));
        metrics.estimateCount+=heights.length;metrics.estimateMs+=performance.now()-t;
        mutate(()=>{tree=new HeightIndex(heights);resetGeometry();});
      }catch(error){console.warn("VirtualList: keeping estimates until measured.",error);}
      props.onEstimatesSettled?.();return;
    }
    (async () => {
      const {estimateBatch}=await import("./estimate.js");
      for (let start = 0; start < rows.length; start += 192) {
        if (ac.signal.aborted) return;
        const segment = rows.slice(start, start + 192).map(text);
        const t = performance.now();
        const values = await estimateBatch(segment, w, settings, {
          worker,
          signal: ac.signal,
          onStats(s) {
            if (s.mode === "worker") metrics.workerBatches++;
            if (s.fallback) metrics.fallbackBatches++;
          },
        });
        if (ac.signal.aborted) return;
        metrics.estimateMs += performance.now() - t;
        metrics.estimateCount += values.length;
        mutate(() => {
          const changes: [number, number][] = [];
          values.forEach((v, n) => {
            const i = start + n;
            if (!measured.has(keyset[i]) && tree.height(i) !== v) {
              tree.set(i, v);
              if (planner) changes.push([i, v]);
            }
          });
          patchGeometry(changes);
        });
        if (start + 192 < rows.length)
          await new Promise((resolve) => setTimeout(resolve, 0));
      }
    })()
      .catch((error) => {
        if (!ac.signal.aborted)
          console.warn("VirtualList: keeping estimates until measured.", error);
      })
      .finally(() => {
        if (!ac.signal.aborted) props.onEstimatesSettled?.();
      });
  }
  function measure(batch: [Key, number][]) {
    const t = performance.now();
    const changes: [Key, number][] = [], sizes: number[] = [];
    let resized = false;
    for (const [k, h] of batch) {
      const i = lookup.get(k);
      if (i === undefined || h <= 0) continue;
      metrics.measureCount++;
      if (!measured.has(k)) {
        metrics.estimatedErrorCount++;
        metrics.estimatedErrorAbsSum += Math.abs(tree.height(i) - h);
      }
      sizes.push(h);
      if (Math.abs(tree.height(i) - h) > 0.01) {
        changes.push([k, h]);
        if (measured.has(k)) resized = true;
      }
      measured.set(k, h);
    }
    const learn = learned === undefined && sizes.length > 0 && !props.text && !finite(props.estimate, 0);
    if (learn) learned = median(sizes);
    if (learn || changes.length)
      mutate(() => {
        if (learn) {
          tree = new HeightIndex(new Array<number>(keys.length).fill(learned!));
          for (const [k, h] of measured) tree.set(lookup.get(k)!, h);
          resetGeometry();
          return;
        }
        for (const [k, h] of changes) tree.set(lookup.get(k)!, h);
        if (planner)
          patchGeometry(changes.map(([k, h]) => [lookup.get(k)!, h]));
      }, !resized);
    metrics.measureMs += performance.now() - t;
  }
  function sampleMounted() {
    const t = performance.now();
    const rows = [...nodes].map(([key, node]): [Key, number] => [
      key,
      node.getBoundingClientRect().height,
    ]);
    metrics.measureMs += performance.now() - t;
    measure(rows);
  }
  function invalidate() {
    if (!active) return;
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    mutate(() => {
      measured.clear();
      tree = new HeightIndex(keys.map(unmeasured));
      resetGeometry();
      // Heights depend on the width and fonts: learn again from the mounted rows.
      learned = undefined;
    });
    sampleMounted();
    startEstimates();
  }
  function resize() {
    const w = viewport.clientWidth,
      h = viewport.clientHeight;
    if (!w || !h) return;
    if (w !== width) {
      invalidate();
    } else if (h !== height) {
      height = h;
      pulse();
    }
  }
  let localRange:[number,number]=[0,0],localEpoch=-1,lastNative=false;
  let previousKeys:Key[]=[],lastPinned:Key|undefined, lastRequestedBudget:number|undefined,lastOverscan:number|undefined;
  const renderKeys=createMemo<Key[]>(()=>{
    const epoch=geo(), pinned=focus(), mode=props.mode??"window",native=fullDOM();
    const requested=props.budget, overscan=props.overscan;
    const policyChanged=lastMode!==mode||lastNative!==native||requested!==lastRequestedBudget||overscan!==lastOverscan;
    if(lastMode!==mode){visited.clear();lastMode=mode;}
    lastNative=native;lastRequestedBudget=requested;lastOverscan=overscan;
    if(policyChanged){previousRange=[0,0];changed();}
    let [first,end]=localRange;
    if(native){
      if(!policyChanged&&lastPinned===pinned&&epoch===localEpoch)return previousKeys;
      first=0;end=keys.length;
    }else{
      const pos=scroll();
      const reusable=epoch===localEpoch&&!policyChanged&&!planner&&mode==="window"&&first<end&&
        (first===0||tree.offset(first+1)<=pos)&&
        (end===tree.length||tree.offset(end-1)>=Math.min(tree.total,pos+height));
      if(reusable && pinned===lastPinned)return previousKeys;
      if(!reusable){[first,end]=viewportRange(pos,budgetAt(pos));}
    }
    localEpoch=epoch;localRange=[first,end];lastPinned=pinned;
    const selected = windowKeys(keys, lookup, first, end, pinned, mode === "append" ? visited : undefined)!;
    metrics.peakMounted=Math.max(metrics.peakMounted,selected.length);
    return previousKeys=selected;
  },[],{equals:equalKeys});
  const firstOffset=()=>{geo();const key=renderKeys()[0];return key===undefined?0:rowOffset(lookup.get(key)!);};
  const gaps=createMemo(()=>{
    data();const all=renderKeys();
    return sparseGaps(all, lookup);
  });
  const flowing = () => !fullDOM() && placementPolicy.flow;
  const trailing = () => {
    geo(); const key = renderKeys().at(-1);
    return key === undefined ? tree.total : Math.max(0,tree.total - rowOffset(lookup.get(key)! + 1));
  };
  function scrollToIndex(n: number) {
    if (!active || !tree.length) return;
    if(fullDOM()){const key=keys[Math.max(0,Math.min(keys.length-1,Math.trunc(n)||0))],el=nodes.get(key);
      if(el)viewport.scrollTop+=el.getBoundingClientRect().top-viewport.getBoundingClientRect().top-viewport.clientTop;
      setScroll(viewport.scrollTop);return;
    }
    const i = Math.max(0, Math.min(tree.length - 1, Math.trunc(n) || 0));
    goal = keys[i];
    goalTop = Math.max(0, Math.min(tree.offset(i), tree.total - height));
    viewport.scrollTop = goalTop;
    setScroll(viewport.scrollTop);
  }
  const handle = { scrollToIndex, invalidate, stats: () => ({ ...metrics }) };
  onMount(() => {
    active = true;

    if (wantsGeometry()) startPlanner();
    rowObserver = new ResizeObserver((entries) => {
      const t = performance.now();
      const batch = entries.flatMap((e) => {
        const el = e.target as HTMLElement;
        const k = keys[Number(el.dataset.index)];
        if (k === undefined || nodes.get(k) !== el) return [];
        const h =
          e.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height;
        return [[k, h] as [Key, number]];
      });
      metrics.measureMs += performance.now() - t;
      measure(batch);
    });
    for (const n of nodes.values()) rowObserver.observe(n);
    viewObserver = new ResizeObserver(resize);
    viewObserver.observe(viewport);
    resize();
    document.fonts?.addEventListener("loadingdone", invalidate);
    document.fonts?.addEventListener("loadingerror", invalidate);
    props.onReady?.(handle);
  });
  createEffect(
    on(
      wantsGeometry,
      () => {
        if (active) startPlanner();
      },
      { defer: true },
    ),
  );
  // Functions/configs may change independently from the item array.
  createEffect(
    on(
      () => [
        nativeMode(),
        props.text,
        props.estimator,
        props.worker,
        props.execution,
        props.font,
        props.lineHeight,
        props.paddingX,
        props.paddingY,
        props.estimate,
      ],
      () => {
        if (active) invalidate();
      },
      { defer: true },
    ),
  );
  onCleanup(() => {
    active = false;
    ++setupGeneration;
    planner?.dispose();
    job?.abort();
    rowObserver?.disconnect();
    viewObserver?.disconnect();
    if (typeof document !== "undefined") {
      document.fonts?.removeEventListener("loadingdone", invalidate);
      document.fonts?.removeEventListener("loadingerror", invalidate);
    }
  });
  const innerHeight = () => {
    geo();
    return fullDOM()?"auto":tree.total + "px";
  };
  return (
    <div
      id={props.id}
      class={props.class}
      ref={viewport}
      role="list"
      aria-label={props.label ?? "Items"}
      tabindex={0}
      style={{
        ...props.style,
        "overflow-y": "auto",
        "overflow-x": "hidden",
        "overflow-anchor": "none",
        "scrollbar-gutter": "stable",
      }}
      onScroll={() => {
        const top = viewport.scrollTop;
        if (goal !== undefined && Math.abs(top - goalTop) > 1) goal = undefined;
        setScroll(top);
      }}
      onFocusOut={(e) => {
        const target = e.relatedTarget;
        if (
          !(target instanceof Element) ||
          !viewport.contains(target) ||
          !target.closest("[data-vrow]")
        )
          setFocus(undefined);
      }}
    >
      <div
        role="presentation"
        style={{
          height: flowing() ? "auto" : innerHeight(),
          position: "relative",
          display: "flex",
          "flex-direction": "column",
        }}
      >
        <div role="presentation" aria-hidden="true" style={{height:flowing()?firstOffset()+"px":"0px","flex-shrink":0}}/>
        <div role="presentation" data-vwindow="" style={placementPolicy.window(fullDOM(),firstOffset)}>
        <For each={renderKeys()}>
          {(key) => {
            const index = () => {
              data();
              return lookup.get(key)!;
            };
            const item = () => {
              data();
              return items[lookup.get(key)!];
            };
            function style(): JSX.CSSProperties {
              const common: JSX.CSSProperties = {
                "box-sizing": "border-box",
                display: "flow-root",
                "flex-shrink": 0,
                width: "100%",
                "min-width": 0,
              };
              const positioned=placementPolicy.row(fullDOM(),()=>{geo();return rowOffset(index());});
              if(positioned)return {...common,...positioned};
              const predecessor = gaps()?.get(key);
              if(predecessor===undefined)return common;
              geo();
              return {...common,"margin-block-start":Math.max(0,rowOffset(index())-rowOffset(predecessor))+"px"};
            }
            let node: HTMLDivElement | undefined;
            onCleanup(() => {
              if (node) {
                rowObserver?.unobserve(node);
                nodes.delete(key);
              }
            });
            return (
              <div
                ref={(el) => {
                  node = el;
                  nodes.set(key, el);
                  rowObserver?.observe(el);
                }}
                data-vrow=""
                data-index={index()}
                role="listitem"
                tabindex={-1}
                aria-posinset={index() + 1}
                aria-setsize={(data(), keys.length)}
                style={style()}
                onFocusIn={() => setFocus(key)}
              >
                {props.children(item, index)}
              </div>
            );
          }}
        </For>
        </div>
        <div role="presentation" aria-hidden="true" style={{height:flowing()?trailing()+"px":"0px","flex-shrink":0}}/>
      </div>
    </div>
  );
}
