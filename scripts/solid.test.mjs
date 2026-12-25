import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { JSDOM } from 'jsdom';

// Node would pick Solid's server build. The component is a client build.
const browserBuild = {
  'solid-js': new URL('../node_modules/solid-js/dist/solid.js', import.meta.url).href,
  'solid-js/web': new URL('../node_modules/solid-js/web/dist/web.js', import.meta.url).href,
};
registerHooks({
  resolve: (specifier, context, next) => browserBuild[specifier]
    ? { url: browserBuild[specifier], shortCircuit: true } : next(specifier, context),
});

const { window } = new JSDOM('<main></main>');
const observers = new Set();
window.ResizeObserver = class {
  targets = new Set();
  constructor(callback) { this.callback = callback; observers.add(this); }
  observe(element) { this.targets.add(element); }
  unobserve(element) { this.targets.delete(element); }
  disconnect() { this.targets.clear(); observers.delete(this); }
};
Object.defineProperties(window.HTMLElement.prototype, {
  clientWidth: { get: () => 300 },
  clientHeight: { get: () => 100 },
});
window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 0, height: 0 });
for (const name of ['window', 'document', 'Node', 'Element', 'ResizeObserver'])
  globalThis[name] = name === 'window' ? window : window[name];

const { createComponent, render } = await import('solid-js/web');
const { VirtualList } = await import('solid-variable-scroll-lab');
const items = Array.from({ length: 100 }, (_, id) => ({ id }));

function mount(t, props) {
  let handle;
  const root = window.document.querySelector('main');
  const dispose = render(() => createComponent(VirtualList, {
    items, key: item => item.id, children: item => item().id, onReady: value => { handle = value; }, ...props,
  }), root);
  t.after(dispose);
  const viewport = root.firstElementChild;
  const row = id => viewport.querySelector('[data-index="' + id + '"]');
  return {
    handle, viewport, row,
    height: () => [...viewport.querySelectorAll('[aria-hidden]')].reduce((sum, spacer) => sum + parseFloat(spacer.style.height), 0),
    mounted: () => [...viewport.querySelectorAll('[data-vrow]')].map(node => Number(node.dataset.index)),
    scroll(top) {
      viewport.scrollTop = top;
      viewport.dispatchEvent(new window.Event('scroll'));
    },
    // One ResizeObserver delivery for the given mounted rows.
    deliver(sizes) {
      const rows = [...observers].find(observer => [...observer.targets].some(node => node.hasAttribute('data-vrow')));
      rows.callback(sizes.map(([id, size]) => ({ target: row(id), borderBoxSize: [{ blockSize: size }] })));
    },
  };
}

test('Solid scrollToIndex holds its record while rows on arrival are taller than estimated', t => {
  const { handle, viewport, mounted, scroll, deliver } = mount(t, { estimate: 20 });
  handle.scrollToIndex(99);
  assert.equal(viewport.scrollTop, 1900);
  deliver([[99, 40]]);
  assert.equal(viewport.scrollTop, 1920);
  deliver([[97, 40], [98, 40]]);
  assert.equal(viewport.scrollTop, 1960);
  assert.equal(mounted().at(-1), 99);
  scroll(300);
  deliver([[15, 60]]);
  assert.ok(viewport.scrollTop < 400, 'a later measurement never pulls a user back to the old target');
});

test('Solid stays at an end reached by native scrolling while its rows are first measured', t => {
  const { viewport, scroll, deliver } = mount(t, { estimate: 20 });
  scroll(1900);
  deliver([[97, 40], [98, 40]]);
  assert.equal(viewport.scrollTop, 1940);
  deliver([[97, 90]]);
  assert.ok(viewport.scrollTop < 1990, 'expanding a row keeps the reading position');
});

test('Solid without a hint learns the height of unmeasured rows from the first measured ones', t => {
  const { viewport, deliver, height } = mount(t, {});
  deliver([[0, 100], [1, 100], [2, 130]]);
  assert.equal(viewport.scrollTop, 0);
  // Spacers plus the rows in the document add up to 99 rows of 100 px and one of 130.
  const rows = [...viewport.querySelectorAll('[data-vrow]')].length;
  assert.equal(height() + 100 * rows + 30, 10030);
});
