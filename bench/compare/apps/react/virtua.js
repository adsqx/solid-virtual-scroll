import { createElement as h, createRef } from 'react';
import { VList } from 'virtua-latest';
import { box, fixed, register } from '../shared.js';
import { start } from './app.js';

let set;
const ref = createRef();
const view = row => h('div', { key: row.id, className: 'row', 'data-id': row.id }, row.text);
register({
  mount(rows) {
    set = start(rows, state => h(VList, {
      ref, data: state.rows, shift: state.shift, itemSize: fixed ? 40 : undefined, style: { height: '100%' },
    }, view));
  },
  scroller: () => box().firstElementChild,
  setRows: (next, prepended) => set(next, prepended),
  scrollToIndex: index => ref.current.scrollToIndex(index),
});
