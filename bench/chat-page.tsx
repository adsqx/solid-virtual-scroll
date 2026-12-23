import React, { createRef, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { VirtualList, type ListHandle } from 'solid-variable-scroll-lab/react';
import { FieldRenderer } from '@adsq/chat-maker-core/runtime';

type Mode = 'native' | 'window' | 'budget40' | 'worker' | 'append';
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
async function settle() { await frame(); await frame(); }
const check = (condition: unknown, detail: string) => {
  if (!condition) throw Error(detail);
};

function message(index: number, live: number) {
  const part = [
    'A short reply.',
    'Zażółć gęślą jaźń. A [link](https://example.test/) and an `inline example` wrap naturally. ',
    'A variable-width sentence about signals, observers and incremental updates. ',
    'Unicode 👋, 日本語 and **emphasis** with ~~old text~~. '
  ][index % 4]!;
  const extra = index % 8 === 1 ? '\n\n- red\n- green\n- blue' :
    index % 8 === 3 ? '\n\n```js\nconst delta = 1;\n```' :
    index % 8 === 6 ? '\n\n| key | value |\n| --- | --- |\n| size | 42 |' : '';
  let content = '**Message ' + index + '**\n\n' + part.repeat(1 + index % 3) + extra;
  if (index === live) content += '\n\nStreaming answer';
  const listeners = new Set<() => void>();
  return {
    index, complete: index !== live,
    read: () => content,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    append(text: string) {
      content += text;
      for (const listener of listeners) listener();
    }
  };
}
type Message = ReturnType<typeof message>;
function Bubble({ value }: { value: Message }) {
  const host = useRef<HTMLElement>(null);
  const renderer = useRef<FieldRenderer | null>(null);
  const text = useSyncExternalStore(value.subscribe, value.read);
  useLayoutEffect(() => {
    renderer.current ??= new FieldRenderer(host.current!);
    renderer.current.projectValue(text, 'content', value.complete);
  }, [text, value]);
  return <article ref={host} className={value.index % 3 === 0 ? 'user' : 'assistant'} />;
}

const keyOf = (item: Message) => item.index;
const bubble = (item: Message) => <Bubble value={item} />;
const root = createRoot(document.querySelector('main')!);
let viewport: HTMLElement;
let items: Message[], live: number;
const list = createRef<ListHandle>();
const row = (index: number) => viewport.querySelector<HTMLElement>('[data-index="' + index + '"]');
const census = () => ({
  mounted: viewport.querySelectorAll('[data-vrow]').length,
  elements: viewport.getElementsByTagName('*').length
});
async function seek(index: number) {
  if (list.current) list.current.scrollToIndex(index);
  else viewport.scrollTop = (viewport.firstElementChild!.children[index] as HTMLElement).offsetTop;
  await settle();
}
function verify(index: number) {
  const node = row(index);
  check(node?.querySelector('strong')?.textContent === 'Message ' + index, 'Missing Markdown for ' + index);
  const bounds = node!.getBoundingClientRect();
  const box = viewport.getBoundingClientRect();
  check(bounds.bottom > box.top && bounds.top < box.bottom, 'Target outside viewport ' + index);
}

const chat = {
  async start({ count, mode }: { count: number; mode: Mode }) {
    live = Math.floor(count * 0.63);
    items = Array.from({length: count}, (_, i) => message(i, live));
    await frame();
    const start = performance.now();
    flushSync(() => root.render(mode === 'native' ?
      <div id="chat" role="list" aria-label="Conversation" tabIndex={0}>
        <div data-vwindow="" role="presentation">
          {items.map(item => <div data-vrow="" data-index={item.index} role="listitem"
            aria-posinset={item.index + 1} aria-setsize={count} tabIndex={-1} key={item.index}>{bubble(item)}</div>)}
          <div aria-hidden="true" role="presentation" />
        </div>
      </div> :
      <VirtualList id="chat" label="Conversation" items={items} itemKey={keyOf} ref={list}
        mode={mode === 'append' ? 'append' : 'window'} overscan={2} estimate={138}
        budget={mode === 'budget40' ? 40 : undefined} geometryWorker={mode === 'worker'}>
        {bubble}
      </VirtualList>
    ));
    viewport = document.getElementById('chat')!;
    check(viewport.scrollHeight > 0, 'No layout');
    const mountMs = performance.now() - start;
    await settle();
    const readyMs = performance.now() - start;
    verify(0);
    const initial = census();
    if (mode === 'native') check(initial.mounted === count, 'Incomplete native map');
    return {mountMs, readyMs, initial};
  },
  async scroll() {
    const targets = [1, 3, 5, Math.floor(items.length * 0.48), items.length - 1, 0, live];
    const elapsed: number[] = [];
    for (const index of targets) {
      const t = performance.now();
      await seek(index);
      elapsed.push(performance.now() - t);
    }
    return elapsed;
  },
  afterScroll() {
    verify(live);
    return census();
  },
  async tokens() {
    const node = row(live)!;
    const strong = node.querySelector('strong');
    const target = items[live]!;
    const start = performance.now();
    for (let i = 0; i < 32; i++) {
      flushSync(() => target.append(i === 31 ? ' FINISHED' : ' słowo'));
      // Model eight layout reads by a host keeping the active reply in view.
      if (i % 4 === 3) void node.offsetHeight;
    }
    const tokenMs = performance.now() - start;
    await settle();
    check(node === row(live) && strong === node.querySelector('strong'), 'Rebuilt active bubble');
    check(node.textContent?.endsWith(' FINISHED'), 'Lost token');
    return tokenMs;
  },
  async verifyAndClear() {
    await seek(0);
    verify(0);
    await seek(live);
    verify(live);
    check(row(live)!.textContent?.endsWith(' FINISHED'), 'Lost tokens after revisit');
    flushSync(() => root.render(null));
    check(!document.querySelector('[data-vrow]'), 'Rows after teardown');
  }
};
Object.assign(window, { chat });
