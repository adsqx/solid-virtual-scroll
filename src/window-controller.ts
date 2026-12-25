import { HeightIndex } from './engine.js';
import { buildKeyIndex, median, sparseGaps, windowBudget, windowKeys } from './window-stages.js';
import type { GeometryPlanner, GeometryResult } from './geometry.js';
import type { RowKey, WindowController, WindowFrame, WindowOptions, WindowRow } from './window-types.js';

export type * from './window-types.js';

const positive = (n: number | undefined, fallback: number) =>
  n !== undefined && Number.isFinite(n) && n > 0 ? n : fallback;

/** A native scroll surface with framework-owned keyed rows and in-flow spacers.
 * Publish is synchronous. Only structure, item references and gaps affect a frame.
 * A host may prioritize jumps that expose a gap outside the previous scroll range. */
export function createWindowController<T>(
  viewport: HTMLElement, options: WindowOptions<T>, publish: (frame: WindowFrame<T>) => void,
  publishJump: (frame: WindowFrame<T>) => void = publish
): WindowController<T> {
  const doc = viewport.ownerDocument, view = doc.defaultView;
  const nodes = new Map<RowKey, HTMLElement>();
  const reverse = new WeakMap<Element, RowKey>();
  const measured = new Map<RowKey, number>(), visited = new Set<RowKey>();
  let keys: RowKey[] = [], lookup = new Map<RowKey, number>();
  let tree = new HeightIndex([]);
  let width = viewport.clientWidth, height = viewport.clientHeight;
  let active: WindowOptions<T> | undefined;
  let frame: WindowFrame<T> | undefined, previous = new Map<RowKey, WindowRow<T>>();
  let pinned: RowKey | undefined, first = 0, end = 0;
  // Only the contiguous slice counts. Focus pins and disjoint append ranges
  // must never hide an uncovered viewport behind a spacer.
  let bufferTop = 0, bufferBottom = 0;
  // A distant scroll mounts a fresh set of estimates. Let their measurements
  // recenter the range in an ordinary batch until the next scroll event.
  let buffered = false, jumpedAway = false;
  let destroyed = false, native = false, sampling = false;
  let planner: GeometryPlanner | undefined, planning = false, generation = 0;
  // Without a hint, unmeasured rows take the height of the first rows measured.
  let learned: number | undefined;
  // The record scrollToIndex aimed at, held until the user scrolls or the records
  // change. Rows measured on arrival can otherwise leave it short, mostly at the end.
  let goal: RowKey | undefined, goalTop = 0;
  const unmeasured = (hint: number | undefined) => positive(hint, learned ?? 48);

  const budgetAt = (top: number) => windowBudget(tree, top, height, active!.budget, active!.overscan);

  function draw(start: number, stop: number, force = false, plan?: GeometryResult, jumped = false) {
    if (!force && frame && start === first && stop === end) return;
    first = start;
    end = stop;
    bufferTop = plan?.startOffset ?? tree.offset(first);
    bufferBottom = plan ? plan.offsets[stop - start] : tree.offset(end);
    const append = active!.mode === 'append';
    const selected = windowKeys(keys, lookup, start, stop, pinned, append ? visited : undefined, !force);
    if (!selected) return;
    const gaps = append || pinned !== undefined ? sparseGaps(selected, lookup) : undefined;
    function offset(index: number) {
      if (index === first) return bufferTop;
      if (index === end) return bufferBottom;
      return plan && index > start && index < stop ? plan.offsets[index - start] : tree.offset(index);
    }
    const next = new Map<RowKey, WindowRow<T>>();
    let changed = !frame || frame.total !== keys.length || frame.rows.length !== selected.length;
    const rows = selected.map((key, position) => {
      const index = lookup.get(key)!, item = active!.items[index]!;
      const gap = gaps?.get(key);
      const gapBefore = !position ? offset(index) : gap === undefined ? 0 : Math.max(0, offset(index) - offset(gap));
      const old = previous.get(key);
      const row = old && old.index === index && Object.is(old.item, item) && old.gapBefore === gapBefore
        ? old : { item, key, index, gapBefore };
      if (row !== frame?.rows[position]) changed = true;
      next.set(key, row);
      return row;
    });
    const after = rows.length ? Math.max(0, tree.total - offset(rows[rows.length - 1].index + 1)) : 0;
    if (!changed && after === frame?.after) return;
    previous = next;
    frame = { rows, after, total: keys.length };
    (jumped ? publishJump : publish)(frame);
  }

  function render(top = viewport.scrollTop, cause: 'scroll' | 'refresh' | 'measurement' = 'scroll') {
    if (destroyed) return;
    const force = cause !== 'scroll';
    if (native || !keys.length) {
      if (cause !== 'measurement') draw(0, keys.length, force);
      return;
    }
    const bottom = Math.min(tree.total, top + height);
    // Browser layout already absorbed size changes inside the slice. Neither
    // spacer changes. Keep the keys when the new viewport fits and the slice
    // is still within its budget, even if a fresh range would recenter it.
    if (cause === 'measurement') bufferBottom = tree.offset(end);
    const covered = first < end && bufferTop <= top && bufferBottom >= bottom;
    if (!force && buffered) jumpedAway = top >= bufferBottom || bottom <= bufferTop;
    if (!force && covered) {
      // By default, refill one row before the edge at ordinary priority.
      // Only opt-in main-thread windows wait for the full buffer to run out.
      if (buffered || ((!first || tree.offset(first + 1) <= top) &&
          (end === tree.length || tree.offset(end - 1) >= bottom))) return;
      if (planner) {
        planner.request(top, height, budgetAt(top));
        return;
      }
    }
    const budget = budgetAt(top);
    if (cause === 'measurement' && covered && end - first <= budget) return;
    planner?.request(top, height, budget);
    const [a, b] = tree.range(top, height, budget);
    draw(a, b, force, undefined, cause !== 'refresh' && first < end && !covered);
  }

  function configurePlanner(rebuilt: boolean) {
    const wanted = !!active!.geometryWorker && !native && !!keys.length;
    if (wanted === planning) {
      if (rebuilt && planner) planner.reset(keys.map((_, i) => tree.height(i)));
      return;
    }
    planning = wanted;
    const ticket = ++generation;
    planner?.dispose();
    planner = undefined;
    if (!wanted) return;
    const fallback = () => { if (ticket === generation) planner = undefined; };
    void import('./geometry.js').then(({ createGeometryPlanner }) => {
      if (ticket !== generation) return;
      planner = createGeometryPlanner(plan => {
        if (ticket !== generation || plan.scroll !== viewport.scrollTop ||
            plan.height !== height || plan.budget !== budgetAt(plan.scroll)) return;
        draw(plan.range[0], plan.range[1], false, plan);
      }, fallback);
      planner.reset(keys.map((_, i) => tree.height(i)));
      planner.request(viewport.scrollTop, height, budgetAt(viewport.scrollTop));
    }).catch(fallback);
  }

  // A framework may commit its new spacers after publish() returns. If the old
  // scroll extent clips a requested position, retry once after that commit.
  let pending: { target: number; clipped: number; frame?: number } | undefined;
  function cancelSeek() {
    if (pending?.frame !== undefined) view?.cancelAnimationFrame(pending.frame);
    pending = undefined;
  }
  function seek(target: number) {
    cancelSeek();
    viewport.scrollTop = target;
    const clipped = viewport.scrollTop;
    if (Math.abs(target - clipped) <= 0.5) return;
    const request = pending = { target, clipped };
    const retry = () => {
      if (request !== pending) return;
      pending = undefined;
      // A newer native scroll always wins.
      if (viewport.scrollTop === clipped) viewport.scrollTop = target;
      render();
    };
    if (view?.requestAnimationFrame) pending.frame = view.requestAnimationFrame(retry);
    else queueMicrotask(retry);
  }

  /** Preserve the first visible key and position within it across data and height changes.
   * A pending scrollToIndex, or an end reached before its rows were measured, wins. */
  function anchored(change: () => void, measuredInside = false, firstSizes = false) {
    const actual = viewport.scrollTop;
    const top = pending?.clipped === actual ? pending.target : actual;
    if (goal !== undefined && Math.abs(top - goalTop) > 1) goal = undefined;
    const ending = firstSizes && !native && top > 0 && top >= tree.total - height - 1;
    const i = tree.at(top), key = keys[i], inside = top - tree.offset(i);
    change();
    const sought = goal === undefined ? undefined : lookup.get(goal);
    const index = lookup.get(key);
    const target = sought !== undefined ? tree.offset(sought)
      : ending ? tree.total
      : top > 0 && index !== undefined
        ? tree.offset(index) + Math.max(0, Math.min(inside, tree.height(index) - 1))
        : top;
    const next = Math.max(0, Math.min(target, tree.total - height));
    if (sought !== undefined) goalTop = next;
    render(next, measuredInside ? 'measurement' : 'refresh');
    if (Math.abs(next - actual) > 0.5) seek(next);
    else cancelSeek();
  }

  function update(next: WindowOptions<T>) {
    if (destroyed) return;
    const rebuild = !active || next.items !== active.items || next.items.length !== keys.length ||
      next.itemKey !== active.itemKey || next.estimate !== active.estimate;
    if (!rebuild && active && active.mode === next.mode && active.budget === next.budget &&
        active.overscan === next.overscan && active.nativeThreshold === next.nativeThreshold &&
        active.geometryWorker === next.geometryWorker && active.buffered === next.buffered) return;
    const index = rebuild ? buildKeyIndex(next.items, next.itemKey) : undefined;
    if (index && pinned !== undefined && !index.lookup.has(pinned)) {
      const node = nodes.get(pinned);
      pinned = undefined;
      if (node?.contains(doc.activeElement)) viewport.focus({ preventScroll: true });
    }
    if (next.items !== active?.items) goal = undefined;
    anchored(() => {
      if (next.mode !== active?.mode) visited.clear();
      if (index) {
        for (const key of visited) if (!index.lookup.has(key)) visited.delete(key);
        for (const key of measured.keys()) {
          const i = index.lookup.get(key);
          if (i === undefined || (!nodes.has(key) && next.items[i] !== active?.items[lookup.get(key)!]))
            measured.delete(key);
        }
        keys = index.keys;
        lookup = index.lookup;
        const estimate = unmeasured(next.estimate);
        tree = new HeightIndex(keys.map(key => measured.get(key) ?? estimate));
      }
      active = { ...next };
      buffered = !!next.buffered && !next.geometryWorker;
      jumpedAway = false;
      native = (next.mode ?? 'auto') === 'auto' && keys.length <= positive(next.nativeThreshold, 40);
      configurePlanner(rebuild);
    });
    if (!observer) sample();
  }

  function measure(entries: readonly ResizeObserverEntry[]) {
    if (destroyed) return;
    const changes: [number, number][] = [], sizes: number[] = [];
    let resized = false;
    function record(key: RowKey, size: number) {
      const i = lookup.get(key);
      if (i === undefined || !Number.isFinite(size) || size <= 0) return;
      sizes.push(size);
      if (Math.abs(tree.height(i) - size) > 0.01) {
        changes.push([i, size]);
        if (measured.has(key)) resized = true;
      }
      measured.set(key, size);
    }
    if (!observer) {
      for (const [key, element] of nodes) record(key, element.getBoundingClientRect().height);
    } else for (const entry of entries) {
      const key = reverse.get(entry.target);
      if (key !== undefined && nodes.get(key) === entry.target)
        record(key, entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height);
    }
    const learn = learned === undefined && sizes.length > 0 && !positive(active!.estimate, 0);
    if (learn) learned = median(sizes);
    if (learn || changes.length) anchored(() => {
      if (learn) {
        tree = new HeightIndex(new Array<number>(keys.length).fill(learned!));
        for (const [key, size] of measured) tree.set(lookup.get(key)!, size);
        planner?.reset(keys.map((_, i) => tree.height(i)));
      } else {
        for (const [i, size] of changes) tree.set(i, size);
        planner?.patch(changes);
      }
    }, !learn && buffered && !jumpedAway && changes.every(([i]) => i >= first && i < end), !resized);
  }

  // Without ResizeObserver sample on mount, explicit updates and resize, never on a timer.
  function sample() {
    if (sampling) return;
    sampling = true;
    queueMicrotask(() => { sampling = false; measure([]); });
  }

  function resize() {
    if (destroyed) return;
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (w !== width) {
      width = w;
      height = h;
      anchored(() => {
        for (const key of measured.keys()) if (!nodes.has(key)) measured.delete(key);
        // Heights depend on the width; what is mounted has been laid out again.
        if (measured.size) learned = median([...measured.values()]);
        tree = new HeightIndex(keys.map(key => measured.get(key) ?? unmeasured(active!.estimate)));
        configurePlanner(true);
      });
    } else if (h !== height) {
      height = h;
      render(viewport.scrollTop, 'refresh');
    }
    if (!observer) sample();
  }

  const Observer = view?.ResizeObserver ?? globalThis.ResizeObserver;
  const observer = Observer && new Observer(measure);
  const viewObserver = Observer && new Observer(resize);
  function observe(key: RowKey, element: HTMLElement | null) {
    if (destroyed) return;
    const old = nodes.get(key);
    if (old === element) return;
    if (old) {
      observer?.unobserve(old);
      reverse.delete(old);
      nodes.delete(key);
    }
    if (!element) return;
    nodes.set(key, element);
    reverse.set(element, key);
    // A framework may autofocus a child before it connects the row ref.
    if (element.contains(doc.activeElement) && lookup.has(key)) pinned = key;
    if (observer) observer.observe(element, { box: 'border-box' });
    else sample();
  }

  function focus(target: EventTarget | null) {
    let element = target as Element | null;
    while (element && element !== viewport && !reverse.has(element)) element = element.parentElement;
    const key = element ? reverse.get(element) : undefined;
    if (key === pinned || (key !== undefined && !lookup.has(key))) return;
    pinned = key;
    render(viewport.scrollTop, 'refresh');
  }
  const focusIn = (event: FocusEvent) => focus(event.target);
  const focusOut = (event: FocusEvent) => focus(event.relatedTarget);
  function scroll() {
    const top = viewport.scrollTop;
    if (pending) {
      if (pending.clipped === top) return;
      cancelSeek();
    }
    if (goal !== undefined && Math.abs(top - goalTop) > 1) goal = undefined;
    render(top);
  }

  update(options);
  viewport.addEventListener('scroll', scroll, { passive: true });
  viewport.addEventListener('focusin', focusIn);
  viewport.addEventListener('focusout', focusOut);
  if (viewObserver) viewObserver.observe(viewport);
  else view?.addEventListener('resize', resize);

  return {
    update, observe,
    scrollToIndex(index) {
      if (destroyed || !tree.length) return;
      const i = Math.max(0, Math.min(tree.length - 1, Math.trunc(index) || 0));
      const target = Math.max(0, Math.min(tree.offset(i), tree.total - height));
      goal = keys[i];
      goalTop = target;
      render(target);
      seek(target);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      generation++;
      cancelSeek();
      planner?.dispose();
      observer?.disconnect();
      viewObserver?.disconnect();
      view?.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', scroll);
      viewport.removeEventListener('focusin', focusIn);
      viewport.removeEventListener('focusout', focusOut);
      nodes.clear();
      measured.clear();
      visited.clear();
      previous.clear();
      active = frame = undefined;
      keys = [];
      lookup.clear();
      tree = new HeightIndex([]);
    }
  };
}
