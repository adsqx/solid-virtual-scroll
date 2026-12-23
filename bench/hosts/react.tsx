import { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Virtualizer } from 'virtua';
import { VirtualList } from 'solid-variable-scroll-lab/react';
import { type Implementation, type Row, buffered, estimate, key, overscan } from './shared.js';

const content = (row: Row) => <div key={row.id} className="rowtext" data-row={row.id}>{row.text}</div>;
const viewport = { id: 'viewport', className: 'viewport', tabIndex: 0 };

const keyAt = (index: number) => index; // Fixture keys are stable zero-based row IDs.

function TanStack({ rows }: { rows: Row[] }) {
  const view = useRef<HTMLDivElement>(null);
  const list = useVirtualizer({
    count: rows.length, getScrollElement: () => view.current,
    estimateSize: () => estimate, getItemKey: keyAt, overscan,
  });
  return <div {...viewport} ref={view}>
    <div style={{ position: 'relative', height: list.getTotalSize() }}>
      {list.getVirtualItems().map(item =>
        <div key={item.key} ref={list.measureElement} data-index={item.index} className="positioned"
          style={{ transform: 'translateY(' + item.start + 'px)' }}>
          {content(rows[item.index])}
        </div>
      )}
    </div>
  </div>;
}

export function mount(impl: Implementation, rows: Row[], List = VirtualList) {
  const root = createRoot(document.querySelector('bench-host')!);
  switch (impl) {
    case 'native': root.render(<div {...viewport}>{rows.map(content)}</div>); break;
    case 'window': root.render(
      <List {...viewport} mode="window" buffered={List === VirtualList && buffered} items={rows} itemKey={key} estimate={estimate} overscan={overscan}>
        {content}
      </List>
    ); break;
    case 'tanstack': root.render(<TanStack rows={rows}/>); break;
    case 'virtua': root.render(
      <div {...viewport}>
        <Virtualizer data={rows} itemSize={estimate} bufferSize={estimate * overscan}>{content}</Virtualizer>
      </div>
    ); break;
  }
  return () => root.unmount();
}
