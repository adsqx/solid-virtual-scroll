import { createElement as h, createRef } from 'react';
import { VirtualList } from 'solid-variable-scroll-lab/react';
import { box, fixed, key, register } from '../shared.js';
import { rowView, start } from './app.js';

let set;
const ref = createRef();
register({
  mount(rows) {
    set = start(rows, state => h(VirtualList, {
      ref, className: 'fill', items: state.rows, itemKey: key, estimate: fixed ? 40 : undefined,
    }, rowView));
  },
  scroller: () => box().firstElementChild,
  setRows: (next, prepended) => set(next, prepended),
  scrollToIndex: index => ref.current.scrollToIndex(index),
});
