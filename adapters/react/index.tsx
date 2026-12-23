import {
  createElement, memo, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore,
  type CSSProperties, type ReactElement, type ReactNode, type Ref
} from "react";
import { createWindowController } from "../../src/window-controller.js";
import type { RowKey, WindowController, WindowFrame, WindowOptions } from "../../src/window-types.js";

export type { RowKey, WindowOptions } from "../../src/window-types.js";

export interface ListHandle {
  scrollToIndex(index: number): void;
}

export interface VirtualListProps<T> extends WindowOptions<T> {
  children: (item: T, index: number) => ReactNode;
  ref?: Ref<ListHandle>;
  id?: string;
  label?: string;
  className?: string;
  /** Give the viewport a definite height here or via CSS. */
  style?: CSSProperties;
}

interface RowProps<T> {
  item: T;
  rowKey: RowKey;
  index: number;
  total: number;
  gapBefore: number;
  observe: WindowController<T>["observe"];
  render: VirtualListProps<T>["children"];
}

function RowView<T>({ item, rowKey, index, total, gapBefore, observe, render }: RowProps<T>): ReactElement {
  const bind = useCallback((element: HTMLDivElement | null) => observe(rowKey, element), [observe, rowKey]);
  // Moving a spacer or updating the full set size alone needs no new row content.
  const content = useMemo(() => render(item, index), [render, item, index]);
  return createElement("div", {
    ref: bind,
    role: "listitem",
    tabIndex: -1,
    "data-vrow": "",
    "data-index": index,
    "aria-posinset": index + 1,
    "aria-setsize": total,
    style: {
      boxSizing: "border-box", display: "flow-root", flexShrink: 0, minWidth: 0,
      width: "100%", marginBlockStart: gapBefore
    }
  }, content);
}

const Row = memo(RowView) as typeof RowView;

/** React owns the keyed nodes. The shared controller owns all geometry,
 * native scroll/focus events, row measurements and optional worker lifetime. */
export function VirtualList<T>({
  items, itemKey, mode, budget, overscan, nativeThreshold, estimate, geometryWorker, buffered,
  children, ref, id, label = "Items", className, style
}: VirtualListProps<T>): ReactElement {
  const viewport = useRef<HTMLDivElement>(null);
  const controller = useRef<WindowController<T> | null>(null);
  // Both paths read the same latest snapshot. Ordinary measurements can be
  // batched by React. A jump outside the buffer needs a synchronous update
  // before the next paint, even if a normal render is already in flight.
  const [, schedule] = useReducer((version: number) => version + 1, 0);
  const [frames] = useState(() => {
    let current: WindowFrame<T> = { rows: [], after: 0, total: 0 };
    let notify = schedule;
    return {
      read: () => current,
      publish(next: WindowFrame<T>) { current = next; schedule(); },
      jump(next: WindowFrame<T>) { current = next; notify(); },
      subscribe(listener: () => void) {
        notify = listener;
        return () => { notify = schedule; };
      },
    };
  });
  const frame = useSyncExternalStore(frames.subscribe, frames.read, frames.read);

  useLayoutEffect(() => {
    const options = { items, itemKey, mode, budget, overscan, nativeThreshold, estimate, geometryWorker, buffered };
    if (controller.current) controller.current.update(options);
    else controller.current = createWindowController(viewport.current!, options, frames.publish, frames.jump);
  }, [items, itemKey, mode, budget, overscan, nativeThreshold, estimate, geometryWorker, buffered, frames]);

  // Keep the controller and measurements across prop updates. Strict Mode can
  // replay setup/cleanup, so the next setup must allocate a fresh controller.
  useLayoutEffect(() => () => {
    controller.current?.destroy();
    controller.current = null;
  }, []);
  const observe = useCallback((key: RowKey, element: HTMLElement | null) => {
    controller.current?.observe(key, element);
  }, []);
  useImperativeHandle(ref, () => ({
    scrollToIndex(index) { controller.current?.scrollToIndex(index); }
  }), []);

  return createElement("div", {
    ref: viewport, id, className, role: "list", "aria-label": label, tabIndex: 0,
    style: { ...style, overflowY: "auto", overflowX: "hidden", overflowAnchor: "none", scrollbarGutter: "stable" }
  }, createElement("div", {
    role: "presentation", "data-vwindow": "", style: { display: "flex", flexDirection: "column" }
  }, frame.rows.map(({ item, index, key, gapBefore }) => createElement(Row<T>, {
    // React stringifies keys. The controller distinguishes 1 from "1".
    key: typeof key === "number" ? "n" + key : "s" + key,
    rowKey: key, item, index, gapBefore, total: frame.total, observe, render: children
  })), createElement("div", {
    "aria-hidden": true, role: "presentation", style: { height: frame.after, flexShrink: 0 }
  })));
}

export { VirtualList as VirtualScroll };
