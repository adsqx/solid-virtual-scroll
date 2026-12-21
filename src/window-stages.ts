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
