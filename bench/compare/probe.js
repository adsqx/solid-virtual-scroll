// Page-side measurements, identical for every library. Reads only the DOM.
(() => {
  const scroller = () => window.lab.scroller();
  // Resolves after the next frame has been painted.
  const painted = () => new Promise(done => requestAnimationFrame(() => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => done();
    channel.port2.postMessage(0);
  }));
  const sleep = ms => new Promise(done => setTimeout(done, ms));

  /** Rows a user can see now, as pixel spans relative to the scroll port. */
  function visible() {
    const port = scroller();
    if (!port) return { height: 600, rows: [] };
    const frame = port.getBoundingClientRect(), height = port.clientHeight, rows = [];
    for (const node of port.querySelectorAll('.row')) {
      const rect = node.getBoundingClientRect();
      const top = rect.top - frame.top, bottom = rect.bottom - frame.top;
      if (bottom <= 0.5 || top >= height - 0.5 || rect.height === 0) continue;
      if (!node.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      rows.push({ id: Number(node.dataset.id), top, bottom });
    }
    rows.sort((a, b) => a.top - b.top);
    return { height, rows };
  }
  /** Uncovered and doubly covered pixels of the scroll port. */
  function coverage() {
    const { height, rows } = visible();
    let edge = 0, blank = 0, overlap = 0;
    for (const row of rows) {
      const top = Math.max(0, row.top), bottom = Math.min(height, row.bottom);
      if (top > edge) blank += top - edge;
      else overlap += Math.max(0, Math.min(edge, bottom) - top);
      edge = Math.max(edge, bottom);
    }
    blank += Math.max(0, height - edge);
    return { blank, overlap, rows: rows.length };
  }
  const domNodes = () => scroller().getElementsByTagName('*').length;
  const mountedRows = () => scroller().querySelectorAll('.row').length;

  async function mount(count) {
    const rows = window.data = window.makeRows(count);
    await sleep(100);
    const start = performance.now();
    window.lab.mount(rows);
    for (;;) {
      await painted();
      if (performance.now() - start > 30000) throw Error('mount timed out');
      const state = coverage();
      if (state.rows && state.blank < 2) return performance.now() - start;
    }
  }

  /** One scroll step per frame, like a finger or a dragged thumb. */
  async function scroll(step, steps, check) {
    const port = scroller(), intervals = [], blanks = [];
    let last = 0, peakNodes = 0;
    for (let i = 0; i < steps; i++) {
      const now = await new Promise(requestAnimationFrame);
      if (last) intervals.push(now - last);
      last = now;
      port.scrollTop += step;
      if (!check) continue;
      // The frame which applies this scroll position, after it has been painted.
      await painted();
      blanks.push(coverage().blank);
      peakNodes = Math.max(peakNodes, domNodes());
    }
    return { intervals, blanks, peakNodes, scrollTop: port.scrollTop };
  }

  /** Waits until the scroll position, extent and visible rows stop changing. */
  async function settle(quiet = 300, limit = 5000) {
    const start = performance.now();
    let previous = '', since = start;
    while (performance.now() - start < limit) {
      await painted();
      const port = scroller();
      const state = JSON.stringify([port.scrollTop, port.scrollHeight, visible().rows.map(r => [r.id, Math.round(r.top)])]);
      if (state !== previous) { previous = state; since = performance.now(); }
      else if (performance.now() - since >= quiet) return true;
    }
    return false;
  }

  /** The height the whole list would have if every record were in the document. */
  function naturalHeight(rows) {
    const all = document.createElement('div');
    all.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;width:' + scroller().clientWidth + 'px';
    for (const row of rows) {
      const node = all.appendChild(document.createElement('div'));
      node.className = 'row';
      node.textContent = row.text;
    }
    document.body.append(all);
    const height = all.offsetHeight;
    all.remove();
    return height;
  }

  window.probe = { painted, sleep, visible, coverage, domNodes, mountedRows, mount, scroll, settle, naturalHeight };
})();
