import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createWindowController } from 'solid-variable-scroll-lab/window-controller';
import { HeightIndex } from 'solid-variable-scroll-lab/height-index';

const itemKey = item => item.id;
const items = Array.from({ length: 100 }, (_, id) => ({ id }));
const defaults = { items, itemKey, estimate: 20 };

function mount(t, options = defaults, observe = true) {
  const { window } = new JSDOM('<div tabindex="0"></div>');
  const viewport = window.document.querySelector('div');
  const box = { width: 300, height: 100 };
  Object.defineProperties(viewport, {
    clientWidth: { get: () => box.width },
    clientHeight: { get: () => box.height }
  });
  const targets = new Map(), frames = [];
  if (observe) window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(element) { targets.set(element, this); }
    unobserve(element) { targets.delete(element); }
    disconnect() { for (const [el, observer] of targets) if (observer === this) targets.delete(el); }
  };
  const controller = createWindowController(viewport, options, value => frames.push(value));
  t.after(() => {
    controller.destroy();
    assert.equal(targets.size, 0);
    window.close();
  });
  return {
    viewport, controller, box, targets, frames,
    frame: () => frames.at(-1),
    scroll(top) {
      viewport.scrollTop = top;
      viewport.dispatchEvent(new window.Event('scroll'));
    },
    observe(key, height) {
      const row = window.document.createElement('button');
      row.getBoundingClientRect = () => ({ height });
      viewport.append(row);
      controller.observe(key, row);
      return row;
    }
  };
}

test('auto mounts 40 rows, default estimates are optional and visible rows override budget', t => {
  const { frame, controller, frames, targets, viewport, box } = mount(t, { items: items.slice(0, 40), itemKey });
  assert.equal(frame().rows.length, 40);
  assert.equal(frame().after, 0);
  controller.update({ items, itemKey });
  assert.equal(frame().rows.length, 7); // ceil(100 / 48) plus two rows each side
  assert.equal(frame().after, 93 * 48);
  controller.update({ ...defaults, budget: 1 });
  assert.equal(frame().rows.length, 5);
  box.height = 211;
  targets.get(viewport).callback([]);
  assert.equal(frame().rows.length, 11);
  const before = frames.length;
  controller.update({ ...defaults, budget: 1, items: items.slice() });
  assert.equal(frames.length, before);
  assert.throws(() => controller.update({ ...defaults, items: [items[0], items[0]] }), /unique/);
  assert.equal(frame().total, 100);
  controller.update({ ...defaults, items: [] });
  assert.deepEqual(frame(), { rows: [], after: 0, total: 0 });
});

test('one frame per visible change, keyed anchor after prepend and late measurements', t => {
  const { frame, frames, controller, observe, targets, viewport, scroll } = mount(t);
  scroll(1);
  assert.equal(frames.length, 1, 'one-pixel native scroll stays inside overscan');
  scroll(405);
  const old = frame();
  assert.ok(old.rows.some(row => row.key === 20));
  const row = observe(19, 40);
  const observer = targets.get(row);
  observer.callback([{ target: row, borderBoxSize: [{ blockSize: 41.5 }] }]);
  assert.equal(viewport.scrollTop, 426.5);
  const next = [{ id: 'new' }, ...items];
  controller.update({ ...defaults, items: next });
  assert.equal(viewport.scrollTop, 446.5);
  assert.ok(frame().rows.some(row => row.key === 20 && row.index === 21));
  const snapshot = frame();
  controller.observe(19, null);
  observer.callback([{ target: row, borderBoxSize: [{ blockSize: 1 }] }]);
  assert.equal(frame(), snapshot);
  assert.equal(viewport.scrollTop, 446.5);
  controller.update({ ...defaults, items: next.with(21, { id: 20, changed: true }) });
  assert.equal(frame().rows.find(row => row.key === 20).item.changed, true);
  assert.equal(frame().rows[0], snapshot.rows[0]);
});

test('append retains disjoint visits, and focus survives a jump until the key is removed', t => {
  const { frame, controller, observe, viewport, scroll, frames } = mount(t, { ...defaults, mode: 'append', budget: 8 });
  controller.scrollToIndex(70);
  assert.equal(frame().rows.length, 16);
  assert.equal(frame().rows[8].gapBefore, (frame().rows[8].index - 8) * 20);
  assert.equal(frame().rows.reduce((sum, row) => sum + row.gapBefore + 20, frame().after), 2000);
  controller.update({ ...defaults, mode: 'window', budget: 8 });
  assert.equal(frame().rows.length, 8);
  const button = observe(70, 20);
  controller.observe(70, null);
  button.focus(); // autofocus may happen before a framework connects its ref
  controller.observe(70, button);
  scroll(0);
  assert.equal(frame().rows.at(-1).key, 70);
  controller.update({ ...defaults, items: items.filter(item => item.id !== 70) });
  assert.equal(viewport.ownerDocument.activeElement, viewport);
  button.focus(); // late event from the previous DOM before unmount
  assert.ok(frame().rows.every(row => row.key !== 70));
  const count = frames.length;
  controller.destroy();
  scroll(500);
  controller.scrollToIndex(20);
  controller.update(defaults);
  assert.equal(frames.length, count);
});

test('without ResizeObserver a mount samples the box once and keeps the anchor', async t => {
  const { controller, observe, viewport } = mount(t, defaults, false);
  controller.scrollToIndex(20);
  observe(19, 31);
  await Promise.resolve();
  assert.equal(viewport.scrollTop, 411);
});

test('geometry worker receives numeric data only, plans covered movement and disposes on native switch',
  { timeout: 5000 }, async t => {
    const original = globalThis.Worker;
    const ready = Promise.withResolvers();
    let worker, tree, request;
    globalThis.Worker = class extends EventTarget {
      closed = false;
      constructor() { super(); worker = this; }
      postMessage(command) {
        if (command.kind === 'reset') {
          assert.deepEqual(command.heights, Array(100).fill(20));
          tree = new HeightIndex(command.heights);
        }
        if (command.kind === 'request') { request = command; ready.resolve(); }
      }
      reply() {
        const { scroll, height, budget } = request;
        const range = tree.range(scroll, height, budget);
        const offsets = Float64Array.from({ length: range[1] - range[0] + 1 }, (_, i) => tree.offset(range[0] + i));
        this.dispatchEvent(new MessageEvent('message', { data: {
          ...request, kind: 'result', range, offsets, startOffset: offsets[0], computeMs: 1
        } }));
      }
      terminate() { this.closed = true; }
    };
    t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
    const options = { ...defaults, geometryWorker: true, budget: 8 };
    const { frame, controller, scroll } = mount(t, { ...options, items: items.slice(0, 3) });
    assert.equal(worker, undefined);
    controller.update(options);
    await ready.promise;
    worker.reply();
    scroll(45);
    assert.equal(frame().rows[0].index, 0);
    await Promise.resolve();
    assert.equal(request.scroll, 45);
    worker.reply();
    assert.equal(frame().rows[0].index, 1);
    scroll(1220);
    assert.ok(frame().rows.some(row => row.index === 61), 'a jump never waits for the worker');
    controller.update({ ...options, items: items.slice(0, 3) });
    assert.equal(worker.closed, true);
    assert.equal(frame().rows.length, 3);
  });

test('a late spacer commit preserves the tail anchor without overriding newer native input', async t => {
  const { controller, viewport, frame, scroll } = mount(t);
  let top = 0, extent = 1900;
  Object.defineProperty(viewport, 'scrollTop', {
    get: () => top, set: value => { top = Math.min(value, extent); }
  });
  controller.scrollToIndex(99);
  const added = Array.from({ length: 25 }, (_, id) => ({ id: id - 25 }));
  const prepended = [...added, ...items];
  controller.update({ ...defaults, items: prepended });
  assert.equal(top, 1900);
  extent = 2400;
  await Promise.resolve();
  assert.equal(top, 2400);
  assert.equal(frame().rows.at(-1).key, 99);
  controller.update({ ...defaults, items: [{ id: -26 }, ...prepended] });
  scroll(300);
  extent += 20;
  await Promise.resolve();
  assert.equal(top, 300);
});
