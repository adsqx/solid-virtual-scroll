// Usage: node build.mjs && CHROMIUM_PATH=... node perf.mjs <mount|scroll|behaviour> [--fw solid,react,angular]
//   [--libs ours,virtua] [--reps 5] [--round 0] [--count 10000] [--throttle 4] [--fixed] [--out file.json]
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cpus } from 'node:os';
import { chromium } from 'playwright-core';
import { fixedOnly, frameworks, here } from './common.mjs';
import { serve } from './serve.mjs';

const { values: args, positionals: [scenario = 'mount'] } = parseArgs({ allowPositionals: true, options: {
  fw: { type: 'string', default: Object.keys(frameworks).join() },
  libs: { type: 'string' }, reps: { type: 'string', default: '5' }, round: { type: 'string', default: '0' }, count: { type: 'string', default: '10000' },
  throttle: { type: 'string', default: '4' }, fixed: { type: 'boolean', default: false }, out: { type: 'string' },
} });
const reps = Number(args.reps), first = Number(args.round), count = Number(args.count);
const flags = args.fixed ? '?fixed' : '';

const { server, url } = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const report = { scenario, count, reps, fixed: args.fixed, date: new Date().toISOString(),
  browser: browser.version(), cpu: cpus()[0].model, samples: [] };

async function open(framework, name, query = flags, throttle = 1) {
  const context = await browser.newContext({ viewport: { width: 800, height: 700 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
  });
  await page.goto(url + '/' + framework + '/' + name + query);
  await page.waitForFunction(() => window.lab, null, { timeout: 5000 }).catch(() => { throw Error(errors.join('\n') || 'no lab'); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  return { page, cdp, errors, close: () => context.close() };
}
async function metrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map(m => [m.name, m.value]));
}
const delta = (a, b, name) => (b[name] - a[name]) * 1000;
async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  return (await cdp.send('Runtime.getHeapUsage')).usedSize;
}

const scenarios = {
  async mount(framework, name) {
    const { page, cdp, close } = await open(framework, name);
    await page.evaluate(n => { window.data = window.makeRows(n); }, count);
    // The records exist before the baseline, so the heap delta is the list alone.
    await page.evaluate(() => { const rows = window.data; window.makeRows = () => rows; });
    const heapBefore = await heap(cdp);
    const before = await metrics(cdp);
    const first = await page.evaluate(n => window.probe.mount(n), count);
    // Includes work a library defers until after the first rows are visible.
    await page.evaluate(() => window.probe.sleep(600));
    const after = await metrics(cdp);
    const heapAfter = await heap(cdp);
    const dom = await page.evaluate(() => ({ nodes: window.probe.domNodes(), rows: window.probe.mountedRows() }));
    await close();
    return { firstPaint: first, task: delta(before, after, 'TaskDuration'), script: delta(before, after, 'ScriptDuration'),
      layout: delta(before, after, 'LayoutDuration'), heap: (heapAfter - heapBefore) / 1024 / 1024, ...dom };
  },

  async scroll(framework, name) {
    const result = {};
    // 120 px per frame reads quickly; 1500 px per frame replaces the whole window each time, like a dragged thumb.
    for (const [label, step] of [['read', 120], ['fling', 1500]]) {
      for (const check of [false, true]) {
        const { page, cdp, close } = await open(framework, name, flags, Number(args.throttle));
        await page.evaluate(n => window.probe.mount(n), count);
        await page.evaluate(() => window.probe.settle());
        const before = await metrics(cdp);
        const run = await page.evaluate(([s, c]) => window.probe.scroll(s, 90, c), [step, check]);
        const after = await metrics(cdp);
        if (check) {
          await page.evaluate(() => window.probe.settle());
          const end = await page.evaluate(() => window.probe.coverage());
          result[label + 'Blank'] = run.blanks.filter(x => x > 2).length;
          result[label + 'BlankPx'] = run.blanks.reduce((a, b) => a + b, 0) / run.blanks.length;
          result[label + 'Nodes'] = run.peakNodes;
          result[label + 'EndBlank'] = end.blank;
          result[label + 'EndOverlap'] = end.overlap;
        } else {
          result[label + 'Script'] = delta(before, after, 'ScriptDuration');
          result[label + 'Task'] = delta(before, after, 'TaskDuration');
          result[label + 'Long'] = run.intervals.filter(x => x > 25).length;
          result[label + 'Elapsed'] = run.intervals.reduce((a, b) => a + b, 0);
        }
        await close();
      }
    }
    return result;
  },

  async behaviour(framework, name) {
    const result = {};
    const ready = async query => {
      const session = await open(framework, name, query);
      await session.page.evaluate(n => window.probe.mount(n), count);
      await session.page.evaluate(() => window.probe.settle());
      return session;
    };
    // Unknown heights: jump around by pixels and look for holes and overlapping rows.
    {
      const { page, errors, close } = await ready(flags);
      let blank = 0, overlap = 0;
      // How far the scrollbar's extent is from that of the full list, before any scrolling.
      const extent = await page.evaluate(() => window.lab.scroller().scrollHeight / window.probe.naturalHeight(window.data) - 1);
      // Drag to the very end once, as the End key does. How many records are still below?
      await page.evaluate(() => { const p = window.lab.scroller(); p.scrollTop = p.scrollHeight; });
      await page.evaluate(() => window.probe.settle());
      const endShort = await page.evaluate(last => {
        const rows = window.probe.visible().rows;
        return rows.length ? last - rows[rows.length - 1].id : null;
      }, count - 1);
      for (const fraction of [0.13, 0.5, 0.87, 0.31, 0.3, 1]) {
        await page.evaluate(f => { const p = window.lab.scroller(); p.scrollTop = f * (p.scrollHeight - p.clientHeight); }, fraction);
        await page.evaluate(() => window.probe.settle());
        const state = await page.evaluate(() => window.probe.coverage());
        blank = Math.max(blank, state.blank);
        overlap = Math.max(overlap, state.overlap);
      }
      Object.assign(result, { jumpBlank: blank, jumpOverlap: overlap, extentError: extent, endShort, errors: errors.length });
      await close();
    }
    if (name !== 'primitives') {
      const { page, close } = await ready(flags);
      const offsets = [];
      for (const index of [500, 5000, 9000, 1234, 7777, count - 1].filter(i => i < count)) {
        await page.evaluate(i => window.lab.scrollToIndex(i), index);
        await page.evaluate(() => window.probe.settle());
        offsets.push(await page.evaluate(([i, last]) => {
          const { height, rows } = window.probe.visible();
          const row = rows.find(r => r.id === i);
          // Every row but the last should start at the top edge; the last one ends at the bottom edge.
          return row ? Math.abs(last ? row.bottom - height : row.top) : null;
        }, [index, index === count - 1]));
      }
      result.seek = offsets;
      result.seekMissed = offsets.filter(x => x === null).length;
      result.seekError = Math.max(0, ...offsets.filter(x => x !== null));
      await close();
    }
    // The End and Home keys, as a reader would press them.
    {
      const { page, close } = await ready(flags);
      await page.evaluate(() => { const p = window.lab.scroller(); p.tabIndex = 0; p.focus(); });
      for (const [key, label, wanted, edge] of [['End', 'endKeyShort', count - 1, -1], ['Home', 'homeKeyShort', 0, 0]]) {
        await page.keyboard.press(key);
        await page.evaluate(() => window.probe.sleep(700));
        await page.evaluate(() => window.probe.settle());
        const reached = await page.evaluate(edge => window.probe.visible().rows.at(edge)?.id, edge);
        result[label] = reached === undefined ? null : Math.abs(wanted - reached);
      }
      await close();
    }
    // Width change while reading in the middle.
    {
      const { page, close } = await ready(flags);
      await page.evaluate(() => { const p = window.lab.scroller(); p.scrollTop = 0.3 * p.scrollHeight; });
      await page.evaluate(() => window.probe.settle());
      const anchor = await page.evaluate(() => window.probe.visible().rows.find(r => r.top >= 0));
      for (const width of [280, 400]) {
        await page.evaluate(w => { document.getElementById('box').style.width = w + 'px'; }, width);
        await page.evaluate(() => window.probe.settle());
        const state = await page.evaluate(id => ({ ...window.probe.coverage(), row: window.probe.visible().rows.find(r => r.id === id) }), anchor.id);
        result['resize' + width + 'Shift'] = state.row ? Math.abs(state.row.top - anchor.top) : null;
        result['resize' + width + 'Blank'] = state.blank;
        result['resize' + width + 'Overlap'] = state.overlap;
      }
      await close();
    }
    // Older records arrive above the reading position (chat history).
    if (name !== 'primitives') for (const [label, fraction] of [['prepend', 0.3], ['prependTop', 0]]) {
      const { page, close } = await ready('?chat' + (args.fixed ? '&fixed' : ''));
      await page.evaluate(f => { const p = window.lab.scroller(); p.scrollTop = f * p.scrollHeight; }, fraction);
      await page.evaluate(() => window.probe.settle());
      Object.assign(result, await page.evaluate(async label => {
        const anchor = window.probe.visible().rows.find(r => r.top >= 0);
        const next = window.makeRows(50, -50).concat(window.data);
        const seen = [];
        window.lab.setRows(next, 50);
        for (let i = 0; i < 40; i++) {
          await window.probe.painted();
          const row = window.probe.visible().rows.find(r => r.id === anchor.id);
          seen.push(row ? Math.abs(row.top - anchor.top) : null);
        }
        await window.probe.settle();
        const row = window.probe.visible().rows.find(r => r.id === anchor.id);
        return {
          [label + 'Jump']: row ? Math.abs(row.top - anchor.top) : null,
          [label + 'Flashes']: seen.filter(x => x === null || x > 2).length,
        };
      }, label));
      await close();
    }
    return result;
  },
};

try {
  const wanted = args.libs?.split(',');
  const variants = args.fw.split(',').flatMap(framework => frameworks[framework]
    .filter(name => (!wanted || wanted.includes(name)) && (args.fixed || !fixedOnly.has(name)) &&
      (name !== 'native' || (count <= 10000 && scenario !== 'behaviour')))
    .map(name => [framework, name]));
  // Rotate the order each round so that no library always runs first or last.
  for (let round = first; round < first + reps; round++) {
    for (let i = 0; i < variants.length; i++) {
      const [framework, name] = variants[(i + round * 3) % variants.length];
      try {
        report.samples.push({ framework, name, round, ...await scenarios[scenario](framework, name) });
      } catch (error) {
        console.error(framework, name, String(error).slice(0, 400));
        report.samples.push({ framework, name, round, failed: String(error).slice(0, 400) });
      }
    }
  }
} finally {
  await browser.close();
  server.close();
  const out = resolve(here, args.out ?? 'results/' + [scenario, args.fw.replaceAll(',', '-'), count, args.fixed ? 'fixed' : 'variable', 'r' + first].join('-') + '.json');
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(report, null, 1) + '\n');
  console.log(out);
}
