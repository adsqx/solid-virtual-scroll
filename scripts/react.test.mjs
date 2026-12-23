import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<main></main>", { pretendToBeVisual: true });
for (const name of ["window", "document", "HTMLElement", "Element", "Node"]) globalThis[name] = window[name];
const host = document.querySelector("main");
Object.defineProperties(HTMLElement.prototype, {
  clientWidth: { get: () => 320 },
  clientHeight: { get() { return this.getAttribute("role") === "list" ? 100 : 20; } }
});

// jsdom has no layout. Feed a measured border box explicitly and keep track of
// subscriptions so even Strict Mode lifecycle bugs are visible.
const observers = new Set();
globalThis.ResizeObserver = window.ResizeObserver = class {
  targets = new Set();
  constructor(callback) { this.callback = callback; }
  observe(target) { this.targets.add(target); observers.add(this); }
  unobserve(target) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); observers.delete(this); }
};
let sequence = 0;
const frames = new Map();
globalThis.requestAnimationFrame = window.requestAnimationFrame = fn => {
  frames.set(++sequence, fn);
  return sequence;
};
globalThis.cancelAnimationFrame = window.cancelAnimationFrame = id => frames.delete(id);

const { createElement: h, createRef, StrictMode } = await import("react");
const { createRoot } = await import("react-dom/client");
const { flushSync } = await import("react-dom");
const { VirtualList, VirtualScroll } = await import("../dist/adapters/react/index.js");

function commit(action) {
  flushSync(action);
  for (let i = 0; i < 4 && frames.size; i++) {
    const work = [...frames.values()];
    frames.clear();
    flushSync(() => work.forEach(fn => fn(performance.now())));
  }
  assert.equal(frames.size, 0, "idle lists do not schedule animation frames");
}

const itemKey = item => item.id;
const items = Array.from({ length: 100 }, (_, id) => ({ id, text: "row " + id }));
const row = index => host.querySelector('[data-vrow][data-index="' + index + '"]');
const rows = () => [...host.querySelectorAll("[data-vrow]")];
const button = item => h("button", null, item.text);

function mount(t, props = {}, strict = false) {
  const app = createRoot(host);
  const ref = createRef();
  const render = overrides => commit(() => {
    const list = h(VirtualList, {
      ref, items, itemKey, label: "Messages", style: { height: 100 }, budget: 8, estimate: 20,
      children: button, ...props, ...overrides
    });
    app.render(strict ? h(StrictMode, null, list) : list);
  });
  t.after(() => {
    app.unmount();
    assert.equal(ref.current, null);
    assert.equal(observers.size, 0);
    assert.equal(frames.size, 0);
  });
  render();
  return { render, viewport: host.querySelector('[role="list"]'), jump: index => commit(() => ref.current.scrollToIndex(index)) };
}

test("React renders the measured window, keeps focus and disposes observers in Strict Mode", t => {
  assert.equal(VirtualList, VirtualScroll);
  const { viewport, jump } = mount(t, {}, true);
  assert.equal(viewport.getAttribute("aria-label"), "Messages");
  assert.equal(viewport.tabIndex, 0);
  assert.equal(viewport.style.height, "100px");
  assert.equal(rows().length, 8);
  assert.equal(row(0).getAttribute("aria-posinset"), "1");
  assert.equal(row(0).getAttribute("aria-setsize"), "100");
  assert.equal(row(0).getAttribute("role"), "listitem");
  const first = row(0);
  const observer = [...observers].find(o => o.targets.has(first));
  assert.ok(observer);
  commit(() => observer.callback([{target:first, borderBoxSize:[{blockSize:45}]}], observer));
  const focus = first.firstChild;
  commit(() => focus.focus());
  jump(60);
  assert.ok(row(60));
  assert.equal(row(0), first);
  assert.equal(document.activeElement, focus);
  commit(() => focus.blur());
  assert.equal(row(0), null);
  assert.equal(observer.targets.has(first), false);
  const start = rows()[0];
  assert.equal(parseFloat(start.style.marginBlockStart), Number(start.dataset.index) * 20 + 25);
  commit(() => {
    viewport.scrollTop = 500;
    viewport.dispatchEvent(new window.Event("scroll"));
  });
  assert.ok(row(24));
  assert.equal(row(60), null);
});

test("React append retains visited rows, skips unvisited gaps and removes deleted keys", t => {
  const { jump, render } = mount(t, {mode:"append"});
  const first = row(0);
  jump(90);
  assert.equal(row(0), first);
  assert.ok(row(90));
  assert.equal(row(50), null);
  assert.ok(rows().length <= 16);
  render({items:items.slice(1)});
  assert.equal(first.isConnected, false);
  assert.equal(host.querySelector("[data-vrow]").getAttribute("aria-setsize"), "99");
  render({items:[]});
  assert.equal(rows().length, 0);
});

test("React preserves keyed nodes on reorder and skips unchanged children on updates", t => {
  const a = {id:1, text:"one"}, b = {id:"1", text:"string"};
  const calls = [];
  const children = (item, index) => {
    calls.push(item.id);
    return h("span", null, index + ":" + item.text);
  };
  const {render} = mount(t, {mode:"auto", nativeThreshold:3, items:[a,b], children});
  const first = row(0), second = row(1);
  assert.equal(rows().length, 2);
  render({items:[b,a]});
  assert.equal(row(0), second);
  assert.equal(row(1), first);
  assert.equal(first.textContent, "1:one");
  calls.length = 0;
  render({items:[b,{...a, text:"edited"}]});
  assert.deepEqual(calls, [1]);
  assert.equal(row(1), first);
  assert.equal(first.textContent, "1:edited");
});

test("strict React consumer compiles the documented API and infers row and index types", async t => {
  const { mkdtempSync, readFileSync, writeFileSync, rmSync } = await import("node:fs");
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const folder = mkdtempSync("scripts/.react-");
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = folder + "/consumer.tsx";
  const sample = readFileSync("adapters/react/README.md", "utf8").match(/```tsx\s+([\s\S]*?)```/);
  assert.ok(sample);
  writeFileSync(file, sample[1] + `
    const rows: readonly Message[] = [];
    <VirtualList buffered items={rows} itemKey={item => item.id}>
      {(item, index) => {
        // @ts-expect-error Item is a Message.
        item.unknownField;
        // @ts-expect-error Index is a number.
        index.toUpperCase();
        return item.body + index.toFixed();
      }}
    </VirtualList>;
  `);
  execFileSync(process.execPath, [
    fileURLToPath(import.meta.resolve("typescript/bin/tsc")),
    "--strict", "--noEmit", "--skipLibCheck", "--target", "ES2022",
    "--module", "NodeNext", "--jsx", "react-jsx", file
  ], {stdio: "inherit"});
});

test('React commits a distant native scroll without waiting for a later task', async t => {
  const { viewport } = mount(t, {}, true);
  assert.equal(row(60), null);
  const focused = row(0).firstChild;
  commit(() => focused.focus());
  // A browser dispatches native scroll outside React's handlers. Do not mask
  // default-priority updates by using commit() or act() around this event.
  viewport.scrollTop = 1200;
  viewport.dispatchEvent(new window.Event('scroll'));
  await new Promise(resolve => queueMicrotask(resolve));
  assert.ok(row(60), 'a spacer should not cover the viewport on the upcoming paint');
  assert.equal(document.activeElement, focused);
  assert.equal(row(0).firstChild, focused);
  // Overlapping buffers can still expose new rows at the trailing edge.
  viewport.scrollTop = 1290;
  viewport.dispatchEvent(new window.Event('scroll'));
  await new Promise(resolve => queueMicrotask(resolve));
  assert.ok(row(69));
  assert.equal(document.activeElement, focused);
  assert.equal(frames.size, 0);
});

test('server output hydrates without measuring or subscribing on the server', async t => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const { act } = await import('react');
  const element = h(VirtualList, { items, itemKey, estimate: 20, budget: 8, children: button });
  const errors = [];
  host.innerHTML = renderToString(element);
  assert.equal(rows().length, 0);
  assert.equal(observers.size, 0);
  const old = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let app;
  t.after(() => {
    try { act(() => app?.unmount()); }
    finally { globalThis.IS_REACT_ACT_ENVIRONMENT = old; }
    assert.equal(observers.size, 0);
    assert.equal(frames.size, 0);
  });
  await act(async () => { app = hydrateRoot(host, element, { onRecoverableError: error => errors.push(error) }); });
  assert.deepEqual(errors, []);
  assert.equal(rows().length, 8);
  assert.equal(row(0).textContent, 'row 0');
});

test('React opt-in retains the whole buffer until a scroll or a shorter row exposes a gap', async t => {
  const { viewport } = mount(t, { buffered: true }, true);
  const focus = row(0).firstChild;
  commit(() => focus.focus());
  const before = rows();
  viewport.scrollTop = 60;
  viewport.dispatchEvent(new window.Event('scroll'));
  // Let an ordinary scheduled render finish before checking for DOM churn.
  await new Promise(resolve => setImmediate(resolve));
  const after = rows();
  assert.equal(after.length, before.length);
  before.forEach((node, i) => assert.equal(after[i], node));

  const edge = row(7);
  const observer = [...observers].find(o => o.targets.has(edge));
  observer.callback([{ target: edge, borderBoxSize: [{ blockSize: 5 }] }]);
  await new Promise(resolve => queueMicrotask(resolve));
  assert.ok(row(8), 'cover the gap from the smaller border box before paint');
  assert.equal(document.activeElement, focus);
  assert.equal(row(0), before[0]);
  assert.equal(row(2).style.marginBlockStart, '20px');
  assert.equal(rows().length, 9, 'eight contiguous rows plus the retained focus key');
});
