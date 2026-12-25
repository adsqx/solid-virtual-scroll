import { batch, createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { VList } from 'virtua/solid';
import { box, fixed, register } from '../shared.js';

let set, setShift, handle;
register({
  mount(rows) {
    const [list, setList] = createSignal(rows);
    const [shift, updateShift] = createSignal(false);
    set = setList;
    setShift = updateShift;
    render(() => <VList ref={h => { handle = h; }} data={list()} shift={shift()} itemSize={fixed ? 40 : undefined}
      style={{ height: '100%' }}>
      {row => <div class="row" data-id={row.id}>{row.text}</div>}
    </VList>, box());
  },
  scroller: () => box().firstElementChild,
  setRows(rows, prepended) { batch(() => { setShift(!!prepended); set(rows); }); },
  scrollToIndex: index => handle.scrollToIndex(index),
});
