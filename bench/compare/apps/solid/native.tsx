import { For, createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { box, register } from '../shared.js';

let set, scroller;
register({
  mount(rows) {
    const [list, setList] = createSignal(rows);
    set = setList;
    render(() => <div class="fill" ref={scroller}>
      <For each={list()}>{row => <div class="row" data-id={row.id}>{row.text}</div>}</For>
    </div>, box());
  },
  scroller: () => scroller,
  setRows: rows => set(rows),
  scrollToIndex(index) { scroller.scrollTop = scroller.children[index].offsetTop; },
});
