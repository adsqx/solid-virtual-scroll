// What VirtualList needs from Solid, for 1.9. The twin for Solid 2 is solid-2.ts; `#solid` in package.json picks one by the
// export condition `solid-2`.
import { createEffect, createMemo, on } from "solid-js";
import type { Accessor } from "solid-js";

export { For, createMemo, createSignal, onCleanup, onMount, untrack } from "solid-js";
/** All writes of `fn` at once; the DOM is up to date when it returns. */
export { batch as commit } from "solid-js";
export type { Accessor, JSX } from "solid-js";

/** Runs `run` after each change of what `source` reads. Nothing `run` reads is a dependency. */
export const watch = <T>(source: Accessor<T>, run: (value: T) => void, defer = false): void =>
  createEffect(on(source, value => run(value), { defer }));

/** A memo that keeps its previous value while `equals` holds. */
export const memoWith = <T>(fn: () => T, first: T, equals: (a: T, b: T) => boolean): Accessor<T> =>
  createMemo<T>(fn, first, { equals });
