import { For, createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { createVirtualizer } from '@tanstack/solid-virtual';
import { box, chat, fixed, hint, register } from '../shared.js';

let set, virtualizer, scroller;
function List(props) {
  const list = createVirtualizer({
    get count() { return props.rows.length; },
    getScrollElement: () => scroller,
    estimateSize: () => hint,
    getItemKey: index => props.rows[index].id,
    anchorTo: chat ? 'end' : 'start',
  });
  virtualizer = list;
  return <div class="fill" ref={scroller}>
    <div style={{ height: list.getTotalSize() + 'px', position: 'relative', width: '100%' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%',
        transform: 'translateY(' + (list.getVirtualItems()[0]?.start ?? 0) + 'px)' }}>
        <For each={list.getVirtualItems()}>{item =>
          <div data-index={item.index} ref={el => { if (!fixed) queueMicrotask(() => list.measureElement(el)); }}>
            <div class="row" data-id={props.rows[item.index].id}>{props.rows[item.index].text}</div>
          </div>}
        </For>
      </div>
    </div>
  </div>;
}
register({
  mount(rows) {
    const [list, setList] = createSignal(rows);
    set = setList;
    render(() => <List rows={list()} />, box());
  },
  scroller: () => scroller,
  setRows: rows => set(rows),
  scrollToIndex: index => virtualizer.scrollToIndex(index, { align: 'start' }),
});
