import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { box } from '../shared.js';

export const rowView = row => h('div', { className: 'row', 'data-id': row.id }, row.text);

/** Holds the records in React state, so updates take the ordinary scheduler path. */
export function start(rows, view) {
  let update;
  function App() {
    const [state, setState] = useState({ rows, prepended: 0 });
    update = setState;
    return view(state);
  }
  createRoot(box()).render(h(App));
  return (next, prepended = 0) => update(old => ({ rows: next, prepended: old.prepended + prepended, shift: prepended > 0 }));
}
