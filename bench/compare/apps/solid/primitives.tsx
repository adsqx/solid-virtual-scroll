import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { VirtualList } from '@solid-primitives/virtual';
import { box, register } from '../shared.js';

// Fixed row heights only; no scrollToIndex API, and `each` is read once.
register({
  mount(rows) {
    const [list] = createSignal(rows);
    render(() => <VirtualList each={list()} rootHeight={600} rowHeight={40}>
      {row => <div class="row" data-id={row.id}>{row.text}</div>}
    </VirtualList>, box());
  },
  scroller: () => box().firstElementChild,
});
