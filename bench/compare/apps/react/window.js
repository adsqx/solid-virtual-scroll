import { createElement as h, createRef } from 'react';
import { List, useDynamicRowHeight } from 'react-window';
import { box, fixed, hint, register } from '../shared.js';
import { rowView, start } from './app.js';

let set;
const ref = createRef();
function Row({ index, style, ariaAttributes, rows }) {
  return h('div', { style, ...ariaAttributes }, rowView(rows[index]));
}
function View({ rows }) {
  const measured = useDynamicRowHeight({ defaultRowHeight: hint });
  return h(List, { listRef: ref, rowComponent: Row, rowCount: rows.length, rowProps: { rows },
    rowHeight: fixed ? 40 : measured, style: { height: '100%' } });
}
register({
  mount(rows) { set = start(rows, state => h(View, { rows: state.rows })); },
  scroller: () => box().firstElementChild,
  setRows: (next, prepended) => set(next, prepended),
  scrollToIndex: index => ref.current.scrollToRow({ index, align: 'start' }),
});
