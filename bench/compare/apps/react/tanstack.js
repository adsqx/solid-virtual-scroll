import { createElement as h, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { box, chat, fixed, hint, register } from '../shared.js';
import { rowView, start } from './app.js';

let set, virtualizer;
function List({ rows }) {
  const scroller = useRef(null);
  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => hint,
    getItemKey: index => rows[index].id,
    anchorTo: chat ? 'end' : 'start',
  });
  virtualizer = list;
  const items = list.getVirtualItems();
  return h('div', { className: 'fill', ref: scroller },
    h('div', { style: { height: list.getTotalSize(), position: 'relative', width: '100%' } },
      h('div', { style: { position: 'absolute', top: 0, left: 0, width: '100%',
        transform: 'translateY(' + (items[0]?.start ?? 0) + 'px)' } },
      items.map(item => h('div', { key: item.key, 'data-index': item.index,
        ref: fixed ? undefined : list.measureElement }, rowView(rows[item.index]))))));
}
register({
  mount(rows) { set = start(rows, state => h(List, { rows: state.rows })); },
  scroller: () => box().firstElementChild,
  setRows: (next, prepended) => set(next, prepended),
  scrollToIndex: index => virtualizer.scrollToIndex(index, { align: 'start' }),
});
