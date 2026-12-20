import { For, onMount } from "solid-js";
import { createVirtualizer } from "@tanstack/solid-virtual";
import {
  RowText,
  viewportProps,
  rowAttrs,
  type Row,
  type Ready,
} from "./shared";
export function renderList(rows: Row[], ready: Ready) {
  let viewport!: HTMLDivElement;
  const v = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: rows.length,
    getScrollElement: () => viewport,
    estimateSize: () => 96,
    getItemKey: (i) => rows[i].id,
  });
  onMount(ready);
  return (
    <div {...viewportProps} ref={viewport}>
      <div style={{ height: v.getTotalSize() + "px", position: "relative" }}>
        <For each={v.getVirtualItems()}>
          {(item) => (
            <div
              {...rowAttrs(item.index, rows.length)}
              ref={(el) => {
                queueMicrotask(() => {
                  if (el.isConnected) v.measureElement(el);
                });
              }}
              style={{
                position: "absolute",
                top: "0",
                left: "0",
                width: "100%",
                transform: "translateY(" + item.start + "px)",
              }}
            >
              <RowText text={rows[item.index].text} />
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
