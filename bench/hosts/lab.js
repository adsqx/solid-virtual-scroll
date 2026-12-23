import { makeRows } from './fixture.js';

const $ = selector => document.querySelector(selector);
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
const labels = { native: 'Full list', window: 'VirtualList', tanstack: 'TanStack', virtua: 'virtua' };
const field = $('#host'), count = $('#count'), status = $('#status'), body = $('tbody');
let rows, host, adapter, view, unmount, reference;

function clean() {
  unmount?.();
  unmount = undefined;
  $('#mount').replaceChildren();
}

async function start(impl, override) {
  clean();
  $('#current').textContent = host + ' · ' + labels[impl];
  $('#mount').append(document.createElement('bench-host'));
  const start = performance.now();
  unmount = await adapter.mount(impl, rows, override);
  for (let i = 0; i < 100; i++) {
    await frame();
    view = $('#viewport');
    const first = view?.querySelector('[data-row="0"]');
    if (!first?.offsetHeight || first.textContent !== rows[0].text) continue;
    const rect = first.getBoundingClientRect(), box = view.getBoundingClientRect();
    if (rect.bottom <= box.top || rect.top >= box.bottom) continue;
    const firstMs = performance.now() - start;
    await frame();
    await frame();
    $('#size').textContent = view.clientWidth + ' × ' + view.clientHeight;
    return { firstMs, mounted: view.querySelectorAll('[data-row]').length };
  }
  throw Error('First row did not render for ' + impl);
}

async function prepare(framework, n) {
  host = framework;
  adapter = await (host === 'angular' ? import('./angular.js') : import('./react.js'));
  rows = makeRows(n);
  await start('native');
  const heights = Array.from(view.querySelectorAll('[data-row]'), el => el.offsetHeight);
  if (heights.length !== n || new Set(heights).size < 2) throw Error('Invalid native fixture');
  reference = { height: view.clientHeight, width: view.clientWidth, max: view.scrollHeight - view.clientHeight, heights };
  clean();
  return { height: reference.height, width: reference.width, max: reference.max };
}

// Absolute offsets come from the full DOM. They never depend on a virtualizer's estimated range.
function trajectory(mode, steps) {
  const max = reference.max;
  const near = Math.min(max * .3, 560);
  const points = mode === 'read' ? [0, Math.min(max, 25 * steps / 2), 0] :
    [0, near, near * .22, max * .51, max * .51 + near, max * .91, Math.min(max, max * .91 + near), near * .4, 0];
  return Array.from({ length: steps }, (_, i) => {
    const x = i / (steps - 1) * (points.length - 1);
    const j = Math.min(Math.floor(x), points.length - 2);
    return Math.round(points[j] + (points[j + 1] - points[j]) * (x - j));
  });
}

// Keep layout reads and validation out of the timed interval.
async function trace(mode, steps) {
  const targets = trajectory(mode, steps);
  let previous = await frame();
  const intervals = [];
  for (const offset of targets) {
    view.scrollTop = offset;
    const now = await frame();
    intervals.push(now - previous);
    previous = now;
  }
  await frame();
  await frame();
  const sorted = [...intervals].sort((a,b) => a - b);
  return { intervals, p95: sorted[Math.ceil(.95 * steps) - 1] };
}

function inspect() {
  const box = view.getBoundingClientRect();
  if (view.clientHeight !== reference.height || view.clientWidth !== reference.width) throw Error('Viewport mismatch');
  const ids = new Set(), visible = [];
  for (const node of view.querySelectorAll('[data-row]')) {
    const id = Number(node.dataset.row);
    if (ids.has(id) || node.textContent !== rows[id]?.text || node.offsetHeight !== reference.heights[id]) {
      throw Error('Row content, key or height mismatch at ' + id);
    }
    ids.add(id);
    const r = node.getBoundingClientRect();
    if (r.bottom > box.top && r.top < box.bottom) visible.push({ id, top: r.top, bottom: r.bottom });
  }
  visible.sort((a, b) => a.top - b.top);
  const first = visible[0], last = visible.at(-1);
  const covered = !!first && first.top <= box.top + 1 && last.bottom >= box.bottom - 1 &&
    visible.every((row, i) => !i || (row.id === visible[i-1].id + 1 && Math.abs(row.top - visible[i-1].bottom) <= 1));
  return { covered, mounted: ids.size, first: first?.id, last: last?.id };
}

async function verify() {
  const checkpoints = [];
  for (const ratio of [0, .18, .51, .91, 1]) {
    const target = Math.round(reference.max * ratio);
    view.scrollTop = target;
    const clamp = Math.abs(view.scrollTop - target);
    await frame();
    const early = inspect().covered;
    // Unseen heights may change the end of the range. Check the real last row separately.
    for (let i = 0; i < 5; i++) {
      if (ratio === 1) view.scrollTop = view.scrollHeight;
      await frame();
    }
    const result = inspect();
    const ok = result.covered && (ratio !== 0 || result.first === 0) && (ratio !== 1 || result.last === rows.length - 1);
    checkpoints.push({ ratio, target, clamp, actual: view.scrollTop, early, ...result, ok });
  }
  return {
    checkpoints, passed: checkpoints.filter(p => p.ok).length,
    peak: Math.max(...checkpoints.map(p => p.mounted)),
  };
}

window.lab = { prepare, start, trace, verify, clean };

async function run(compare) {
  for (const control of $('form').elements) control.disabled = true;
  body.replaceChildren();
  status.textContent = 'Preparing…';
  try {
    await prepare(field.value, Number(count.value));
    if (!compare) {
      await start('window');
      status.textContent = 'Ready';
      return;
    }
    let passed = 0;
    for (const impl of Object.keys(labels)) {
      status.textContent = 'Running ' + labels[impl] + '…';
      const { firstMs } = await start(impl);
      const read = await trace('read', 24), seek = await trace('seek', 24);
      const check = await verify();
      const tr = body.insertRow();
      tr.dataset.impl = impl;
      passed += check.passed;
      for (const value of [labels[impl], firstMs.toFixed(1), read.p95.toFixed(1), seek.p95.toFixed(1), check.peak, check.passed + '/5']) {
        tr.insertCell().textContent = value;
      }
    }
    status.textContent = passed + ' of 20 checks passed';
  } catch (error) {
    status.textContent = error.message;
    throw error;
  } finally {
    for (const control of $('form').elements) control.disabled = false;
  }
}
$('form').onsubmit = event => { event.preventDefault(); void run(true); };
field.onchange = count.onchange = () => run(false);
if (!new URLSearchParams(location.search).has('cli')) void run(false);
