import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { VirtualList } from 'solid-variable-scroll-lab';
import { box, fixed, key, register } from '../shared.js';

let set, handle;
register({
  mount(rows) {
    const [list, setList] = createSignal(rows);
    set = setList;
    render(() => <VirtualList class="fill" items={list()} key={key} estimate={fixed ? 40 : undefined}
      onReady={h => { handle = h; }}>
      {row => <div class="row" data-id={row().id}>{row().text}</div>}
    </VirtualList>, box());
  },
  scroller: () => box().firstElementChild,
  setRows: rows => set(rows),
  scrollToIndex: index => handle.scrollToIndex(index),
});
