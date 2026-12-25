# VirtualList for React 19

Import the React entry from the built package. Give the viewport a definite
height, use unique stable string or number keys, and supply a lazy row renderer.
The item and zero-based index arrive as ordinary React values.

```tsx
import { useRef } from "react";
import { VirtualList, type ListHandle } from "solid-variable-scroll-lab/react";

type Message = { id: string; body: string };
const keyOf = (message: Message) => message.id;
const renderMessage = (message: Message, index: number) =>
  <article>{index + 1}. {message.body}</article>;

export function Conversation({ messages }: { messages: readonly Message[] }) {
  const list = useRef<ListHandle>(null);
  return <>
    <button onClick={() => list.current?.scrollToIndex(messages.length - 1)}
      disabled={!messages.length}>Latest message</button>
    <VirtualList ref={list} label="Conversation" style={{ height: "65vh" }}
      items={messages} itemKey={keyOf} budget={16} estimate={48}>
      {renderMessage}
    </VirtualList>
  </>;
}
```

Replace the array and changed records on update. Keeping the same renderer and
unchanged item references lets React skip work on retained rows. Keyed nodes
survive reordering while mounted. A row outside the retained range can unmount,
so store persistent edits by item key. The component also exports the alias
`VirtualScroll`.

The shared window controller measures rendered rows with `ResizeObserver`.
By default, it starts refilling the window as the viewport enters the
last spare row. A scroll beyond the mounted range immediately signals the
new snapshot so React can cover the gap before paint. Measurements can
batch. A retained focus key beyond a spacer does not extend the buffer.

The experimental `buffered={true}` prop waits until the viewport leaves
the contiguous mounted rows. It reduced layout passes in a long reading
test but increased renderer task time during long seeks. Keep the default
for frequent jumps. With buffering on, a row shrinking during ordinary
reading can signal a gap immediately. After a distant jump the new height
estimates can still be corrected in a batch. `geometryWorker` takes
precedence over `buffered`.

The adapter needs only the React peer.
It renders an empty viewport during SSR and measures after hydration.
`estimate` is an initial height hint in pixels. Without it, unmeasured rows
take the median height of the first measured ones. A jump keeps its target row
in place while the rows around it are measured, until the user scrolls.
Native scrolling and keyboard focus stay on the page.
The viewport carries `role="list"`, and each mounted item exposes its position
and the full list size.

- `mode="window"` keeps visible rows, overscan and a focused row. `budget`
  is a soft target. Without it, `overscan` controls the rows on either side.
- `mode="append"` retains visited rows until their keys leave the data.
  Memory grows as the user explores the list.
- `mode="auto"` renders the full list up to `nativeThreshold` and uses the
  window beyond it. Browser find and print can only see mounted items.

`geometryWorker` opts into the shared geometry worker. React renders the DOM
on the main thread in both modes. Unmounting releases the controller and its
observers. Run `node --test scripts/react.test.mjs` after building the library
to check focus retention, measurement, sparse jumps, reorders and teardown.
