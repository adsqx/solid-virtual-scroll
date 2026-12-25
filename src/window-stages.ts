/** Pure stages used by the component and the standalone CPU benchmarks. */
export type RowKey = string | number;

export function buildKeyIndex<T>(items: readonly T[], key: (item: T) => RowKey) {
  const keys = new Array<RowKey>(items.length);
  const lookup = new Map<RowKey, number>();
  for (let i = 0; i < items.length; i++) {
    const k = key(items[i]!);
    keys[i] = k;
    lookup.set(k, i);
  }
  if (lookup.size !== keys.length) throw new Error("VirtualList requires unique stable keys.");
  return {keys, lookup};
}

/** Typical height of freshly measured rows. A median ignores the odd very tall record. */
export const median = (sizes: number[]) => sizes.sort((a, b) => a - b)[sizes.length >> 1];

/** Only sparse mounted ranges (pinned focus, append-only jumps) need synthetic gaps. */
export function sparseGaps(keys: readonly RowKey[], lookup: ReadonlyMap<RowKey, number>) {
  let prev = -1;
  let gaps: Map<RowKey, number> | undefined;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!, n = lookup.get(k)!;
    if (i && n > prev + 1) (gaps ??= new Map()).set(k, prev + 1);
    prev = n;
  }
  return gaps;
}

/** One policy for every renderer. HeightIndex.range always includes all visible rows. */
export function windowBudget(tree: Pick<import('solid-variable-scroll-lab/height-index').HeightIndex, 'range'>,
  scroll: number, height: number, budget?: number, overscan?: number) {
  if (budget !== undefined) {
    return Number.isFinite(budget) && budget > 0 ? Math.max(1, Math.floor(budget)) : 16;
  }
  const [first, end] = tree.range(scroll, height, 0);
  const extra = overscan !== undefined && Number.isFinite(overscan) ? Math.max(0, Math.floor(overscan)) : 2;
  return end - first + 2 * extra;
}

/** Keys visited in append mode and a focus pin can create disjoint ranges. */
export function windowKeys(keys: readonly RowKey[], lookup: ReadonlyMap<RowKey, number>,
  first: number, end: number, pinned?: RowKey, visited?: Set<RowKey>, skipRetained = false) {
  let selected: RowKey[];
  if (visited) {
    const size = visited.size;
    for (let i = first; i < end; i++) visited.add(keys[i]!);
    if (skipRetained && size === visited.size) return;
    selected = Array.from(visited);
  } else selected = keys.slice(first, end);

  const index = pinned === undefined ? undefined : lookup.get(pinned);
  if (index !== undefined && (index < first || index >= end) && !visited?.has(pinned!)) {
    if (!visited && index < first) selected.unshift(pinned!);
    else selected.push(pinned!);
  }
  if (visited) selected.sort((a, b) => lookup.get(a)! - lookup.get(b)!);
  return selected;
}
