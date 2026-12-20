import { onMount } from "solid-js";
import { Virtualizer } from "virtua/solid";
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
      <Virtualizer
        data={rows}
        item={(p) => (
          <div ref={p.ref} style={p.style} {...rowAttrs(p.index, rows.length)}>
            {p.children}
          </div>
        )}
      >
        {(r) => <RowText text={r.text} />}
      </Virtualizer>
    </div>
  );
}
