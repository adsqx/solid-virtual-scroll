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
  const targets = new Map(), frames = [], jumps = [];
  if (observe) window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(element) { targets.set(element, this); }
    unobserve(element) { targets.delete(element); }
    disconnect() { for (const [el, observer] of targets) if (observer === this) targets.delete(el); }
  };
  const controller = createWindowController(viewport, options, value => frames.push(value), value => {
    jumps.push(value);
    frames.push(value);
  });
  t.after(() => {
    controller.destroy();
    assert.equal(targets.size, 0);
    window.close();
  });
  return {
    viewport, controller, box, targets, frames, jumps,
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
    const options = { ...defaults, geometryWorker: true, buffered: true, budget: 8 };
    const { frame, controller, scroll, jumps, observe, targets } = mount(t, { ...options, items: items.slice(0, 3) });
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
    scroll(80); // Covered by the worker's range [20, 180).
    const edge = observe(8, 5);
    targets.get(edge).callback([{ target: edge, borderBoxSize: [{ blockSize: 5 }] }]);
    assert.ok(frame().rows.some(row => row.index === 9));
    assert.equal(jumps.length, 0, 'worker measurements remain ordinary updates');
    scroll(1220);
    assert.ok(frame().rows.some(row => row.index === 61), 'a jump never waits for the worker');
    assert.equal(jumps.length, 1);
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

test('default refills use ordinary priority and buffered mode can change at runtime', t => {
  const options = { ...defaults, budget: 8 };
  const { frame, scroll, jumps, controller } = mount(t, options);
  scroll(60);
  assert.equal(frame().rows[0].index, 2, 'default refills at the edge');
  assert.equal(jumps.length, 0);
  scroll(0);
  assert.equal(jumps.length, 1, 'returning to row zero exposes a gap above the mounted range');
  controller.update({ ...options, buffered: true });
  scroll(60);
  assert.equal(frame().rows[0].index, 0, 'opt-in keeps all mounted keys');
  controller.update(options);
  assert.equal(frame().rows[0].index, 2, 'turning buffering off restores the reserve');
  assert.equal(jumps.length, 1, 'switching policies does not trigger a priority update');
  scroll(1200);
  assert.equal(jumps.length, 2, 'a distant jump still gets immediate priority');
});

test('buffer edges include exact fits in both directions and read scrollTop only once', t => {
  const { frame, scroll, viewport } = mount(t, { ...defaults, buffered: true, budget: 8 });
  let top = 0, reads = 0;
  Object.defineProperty(viewport, 'scrollTop', {
    get() { reads++; return top; },
    set(value) { top = value; }
  });
  const first = frame();
  scroll(60); // [60, 160) fits eight 20px rows exactly.
  assert.equal(first, frame());
  assert.equal(reads, 1);
  scroll(60.25);
  const second = frame();
  assert.equal(second.rows[0].index, 2);
  assert.equal(second.rows[0].gapBefore, 40);
  assert.equal(second.rows.at(-1).index, 9);
  scroll(40);
  assert.equal(frame(), second);
  scroll(39.75);
  assert.equal(frame().rows[0].index, 0);
  assert.equal(reads, 4);
});

test('measurements preserve covered keys, update pixel bounds and trim bad estimates', t => {
  const { frame, scroll, viewport, observe, targets, controller } = mount(t, { ...defaults, buffered: true, budget: 8 });
  const measure = (key, blockSize) => {
    const target = observe(key, blockSize);
    targets.get(target).callback([{ target, borderBoxSize: [{ blockSize }] }]);
  };
  const initial = frame();
  scroll(59);
  measure(0, 40.5);
  assert.equal(viewport.scrollTop, 79.5);
  assert.equal(frame(), initial);
  scroll(80.5); // Last pixel is at 180.5 after the first row grew.
  assert.equal(frame(), initial);
  measure(7, 5);
  assert.equal(viewport.scrollTop, 80.5);
  assert.ok(frame().rows.some(row => row.index === 8));
  assert.equal(frame().rows[0].gapBefore, 60.5);

  controller.update({ ...defaults, buffered: true, estimate: 2, items: items.map(r => ({ id: r.id + 1000 })) });
  scroll(0);
  assert.equal(frame().rows.length, 54);
  const entries = Array.from({ length: 54 }, (_, i) =>
    ({ target: observe(1000 + i, 20), borderBoxSize: [{ blockSize: 20 }] }));
  targets.get(entries[0].target).callback(entries);
  assert.equal(frame().rows.length, 9);
  assert.equal(frame().after, 45 * 20 + 46 * 2);
});

test('resizing an earlier append range shifts both buffer edges across a spacer', t => {
  const { frame, viewport, observe, targets, scroll } = mount(t, { ...defaults, buffered: true, mode: 'append', budget: 8 });
  const target = observe(0, 20);
  scroll(1200);
  const distant = frame();
  assert.equal(distant.rows[8].index, 59);
  targets.get(target).callback([{ target, borderBoxSize: [{ blockSize: 30.5 }] }]);
  assert.equal(viewport.scrollTop, 1210.5);
  assert.equal(frame(), distant, 'growing an earlier mounted row leaves the gap unchanged');
  scroll(1250.5);
  assert.equal(frame(), distant);
  scroll(1250.75);
  assert.ok(frame().rows.some(row => row.index === 67));
  scroll(1190.25);
  assert.ok(frame().rows.some(row => row.index === 58), 'retained rows do not cover the spacer');
  assert.equal(frame().rows[8].gapBefore, (frame().rows[8].index - 8) * 20);
});

test('a distant scroll commits immediately but batches corrections to the new estimates', t => {
  const { frame, targets, observe, scroll, jumps } = mount(t, { ...defaults, buffered: true, budget: 8 });
  scroll(1200);
  assert.equal(jumps.length, 1);
  assert.equal(jumps[0], frame());
  const entries = frame().rows.map(({ key }) =>
    ({ target: observe(key, 10), borderBoxSize: [{ blockSize: 10 }] }));
  targets.get(entries[0].target).callback(entries);
  assert.ok(frame().rows.some(row => row.index === 68), 'shorter rows expose additional records');
  assert.equal(jumps.length, 1, 'measurement can use the ordinary host queue');
  scroll(200);
  assert.equal(jumps.length, 2, 'a distant reverse jump is immediate too');
});

for (const buffered of [false, true]) test(`fractional changes preserve coverage and spacers with buffered=${buffered}`, t => {
  const { frame, viewport, observe, targets, scroll, controller } = mount(t, { ...defaults, buffered });
  const heights = items.map(() => 20);
  let seed = 321;
  const pick = limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };
  function check() {
    // Use linear sums, independent of the controller's prefix index.
    const { rows, after } = frame();
    const first = rows[0].index, end = rows.at(-1).index + 1;
    const offsets = [0];
    heights.forEach(h => offsets.push(offsets.at(-1) + h));
    assert.deepEqual(rows.map(row => row.index), Array.from({ length: end - first }, (_, i) => first + i));
    assert.equal(rows[0].gapBefore, offsets[first]);
    assert.equal(after, offsets.at(-1) - offsets[end]);
    assert.ok(offsets[first] <= viewport.scrollTop);
    assert.ok(offsets[end] >= viewport.scrollTop + 100);
  }
  for (let step = 0; step < 300; step++) {
    const max = heights.reduce((a, b) => a + b) - 100;
    const y = step % 5 ? viewport.scrollTop + (pick(180) - 90) / 4 : pick(max * 4) / 4;
    scroll(Math.min(max, Math.max(0, y)));
    check();
    const rows = frame().rows;
    const { key } = rows[pick(rows.length)];
    const blockSize = heights[key] = (1 + pick(300)) / 4;
    const target = observe(key, blockSize);
    targets.get(target).callback([{ target, borderBoxSize: [{ blockSize }] }]);
    controller.observe(key, null);
    target.remove();
    check();
  }
});

// One ResizeObserver delivery for freshly connected or resized rows.
function deliver({ observe, targets }, sizes) {
  const entries = sizes.map(([key, size]) => {
    const target = observe(key, size);
    return { target, borderBoxSize: [{ blockSize: size }] };
  });
  targets.get(entries[0].target).callback(entries);
  return entries;
}

test('scrollToIndex holds its record while rows on arrival are taller than estimated', t => {
  const list = mount(t);
  const { controller, viewport, scroll, frame, targets } = list;
  controller.scrollToIndex(99);
  assert.equal(viewport.scrollTop, 1900);
  deliver(list, [[99, 40]]);
  assert.equal(viewport.scrollTop, 1920, 'the last record ends at the bottom edge');
  deliver(list, [[97, 40], [98, 40]]);
  assert.equal(viewport.scrollTop, 1960);
  assert.equal(frame().rows.at(-1).key, 99);
  scroll(300);
  const [{ target }] = deliver(list, [[15, 60]]);
  assert.ok(viewport.scrollTop < 400, 'a later measurement never pulls a user back to the old target');
  targets.get(target).callback([{ target, borderBoxSize: [{ blockSize: 61 }] }]);
  assert.ok(viewport.scrollTop < 400);
});

test('a native jump to the end stays there while the last rows are first measured', t => {
  const list = mount(t);
  const { viewport, scroll, targets } = list;
  scroll(1900);
  const [{ target }] = deliver(list, [[97, 40], [98, 40]]);
  assert.equal(viewport.scrollTop, 1940);
  // Expanding a row which already had a height keeps the reading position instead.
  targets.get(target).callback([{ target, borderBoxSize: [{ blockSize: 90 }] }]);
  assert.ok(viewport.scrollTop < 1990);
});

test('without a hint, unmeasured rows take the median of the first measured ones', t => {
  const list = mount(t, { items, itemKey });
  const { frame, viewport } = list;
  const height = () => frame().rows.reduce((sum, row) => sum + row.gapBefore, 0);
  deliver(list, [[0, 100], [1, 100], [2, 130]]);
  assert.equal(viewport.scrollTop, 0);
  assert.equal(frame().after + height() + frame().rows.reduce((sum, row) => sum + (row.index === 2 ? 130 : 100), 0), 10030);
});
