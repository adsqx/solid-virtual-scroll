import { For, onMount } from "solid-js";
import {
  RowText,
  viewportProps,
  rowAttrs,
  type Row,
  type Ready,
} from "./shared";
export function renderList(rows: Row[], ready: Ready) {
  onMount(ready);
  return (
    <div {...viewportProps}>
      <For each={rows}>
        {(r) => (
          <div {...rowAttrs(r.id, rows.length)}>
            <RowText text={r.text} />
          </div>
        )}
      </For>
    </div>
  );
}
