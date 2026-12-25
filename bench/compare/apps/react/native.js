import { createElement as h } from 'react';
import { box, register } from '../shared.js';
import { rowView, start } from './app.js';

let set;
const scroller = () => box().firstElementChild;
register({
  mount(rows) {
    set = start(rows, state => h('div', { className: 'fill' },
      state.rows.map(row => h('div', { key: row.id, className: 'row', 'data-id': row.id }, row.text))));
  },
  scroller,
  setRows: (rows, prepended) => set(rows, prepended),
  scrollToIndex(index) { scroller().scrollTop = scroller().children[index].offsetTop; },
});
