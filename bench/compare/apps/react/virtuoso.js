import { createElement as h, createRef } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { box, fixed, register } from '../shared.js';
import { rowView, start } from './app.js';

let set;
const ref = createRef();
register({
  mount(rows) {
    set = start(rows, state => h(Virtuoso, {
      ref, data: state.rows, computeItemKey: (_, row) => row.id, itemContent: (_, row) => rowView(row),
      // The documented way to prepend: move the index of the first record down.
      firstItemIndex: 1_000_000 - state.prepended,
      fixedItemHeight: fixed ? 40 : undefined, style: { height: '100%' },
    }));
  },
  scroller: () => box().firstElementChild,
  setRows: (next, prepended) => set(next, prepended),
  scrollToIndex: index => ref.current.scrollToIndex(index),
});
