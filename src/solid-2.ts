// What VirtualList needs from Solid, for 2. The twin of solid-1.ts.
import { createEffect, createMemo, flush, onSettled, untrack } from "solid-js";
import type { Accessor } from "solid-js";

export { For, createMemo, createSignal, onCleanup, untrack } from "solid-js";
export type { Accessor } from "solid-js";
export type { JSX } from "@solidjs/web";

// Effects and onMount run inside a flush. It picks up their writes itself, and a flush of their own would be refused.
let inside = false;
function within(fn: () => void): void {
  const outer = inside;
  inside = true;
  try { untrack(fn); } finally { inside = outer; }
}

export function commit(fn: () => void): void {
  try { fn(); } finally { if (!inside) flush(); }
}

export const onMount = (fn: () => void): void => onSettled(() => within(fn));

export const watch = <T>(source: Accessor<T>, run: (value: T) => void, defer = false): void =>
  createEffect(source, value => within(() => run(value as T)), { defer });

export const memoWith = <T>(fn: () => T, _first: T, equals: (a: T, b: T) => boolean): Accessor<T> =>
  createMemo<T>(fn, { equals });
