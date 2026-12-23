import { chromium } from 'playwright-core';
import { cpus } from 'node:os';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { revision, serve } from './serve.mjs';

const compare = process.argv.includes('--compare');
const buffered = process.argv.includes('--buffered');
const smoke = process.argv.includes('--smoke');
const output = process.env.HOST_OUTPUT || (compare ? 'artifacts/host-pair.json' : smoke ? 'artifacts/hosts-smoke.json' : 'artifacts/hosts.json');
const counts = smoke ? [1000] : (process.env.COUNTS || '40,1000').split(',').map(Number);
const repeats = smoke ? 1 : Number(process.env.REPEATS || 4);
const steps = smoke ? 8 : Number(process.env.FRAMES || 24);
if (!counts.length || counts.some(n => !Number.isInteger(n) || n < 20 || n > 10000) ||
    !Number.isInteger(repeats) || repeats < 1 || !Number.isInteger(steps) || steps < 8) {
  throw Error('Expected integer COUNTS from 20–10000, REPEATS >= 1 and FRAMES >= 8.');
}

const modes = compare ? ['baseline', 'window'] : ['native', 'window', 'tanstack', 'virtua'];
const versions = JSON.parse(await readFile('package-lock.json', 'utf8')).packages;
const packages = ['react', 'react-dom', '@angular/core', '@angular/compiler-cli', '@tanstack/react-virtual',
  '@tanstack/angular-virtual', '@tanstack/virtual-core', 'virtua', 'esbuild', 'playwright-core'];
const viewport = { width: 1280, height: 800 };
const report = {
  complete: false, baseline: compare ? revision : null, buffered, node: process.version, cpu: cpus()[0]?.model, platform: process.platform,
  versions: Object.fromEntries(packages.map(name => [name, versions['node_modules/' + name].version])),
  viewport, steps, repeats, counts, native: [], samples: [],
};

async function metrics(cdp) {
  const {metrics} = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map(m => [m.name, m.value]));
}

async function timed(page, cdp, mode) {
  const a = await metrics(cdp);
  const frames = await page.evaluate(([mode, n]) => window.lab.trace(mode, n), [mode, steps]);
  const b = await metrics(cdp);
  const delta = (name, scale = 1000) => Number.isFinite(b[name] - a[name]) ? (b[name] - a[name]) * scale : null;
  return {
    ...frames, taskMs: delta('TaskDuration'), threadMs: delta('ThreadTime'),
    scriptMs: delta('ScriptDuration'), layoutMs: delta('LayoutDuration'), styleMs: delta('RecalcStyleDuration'),
    layouts: delta('LayoutCount', 1), styleRecalculations: delta('RecalcStyleCount', 1),
  };
}

function median(values) {
  if (values.some(v => v == null)) return null;
  values.sort((a,b) => a - b);
  return +((values[Math.floor(values.length / 2)] + values[Math.floor((values.length - 1) / 2)]) / 2).toFixed(2);
}

function summaries() {
  const groups = Object.groupBy(report.samples, x => [x.host, x.count, x.impl].join('/'));
  return Object.entries(groups).map(([name, list]) => {
    const mid = get => median(list.map(get));
    const checks = list.flatMap(x => x.checkpoints);
    return {
      name, firstMs: mid(x => x.firstMs), mounted: mid(x => x.mounted),
      readTask: mid(x => x.read.taskMs), readThread: mid(x => x.read.threadMs),
      seekTask: mid(x => x.seek.taskMs), seekThread: mid(x => x.seek.threadMs),
      readP95: mid(x => x.read.p95), seekP95: mid(x => x.seek.p95),
      peak: Math.max(...list.map(x => x.peak)),
      earlyGaps: checks.filter(x => !x.early).length, failed: checks.filter(x => !x.ok).length,
    };
  });
}

async function measure(browser, url, host) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(url + (buffered ? '/?cli&buffered' : '/?cli'));
  if (compare) await page.evaluate(async () => { window.baseline = (await import('/baseline.js')).VirtualList; });
  const start = impl => page.evaluate(m => m === 'baseline'
    ? window.lab.start('window', window.baseline) : window.lab.start(m), impl);
  const clean = () => page.evaluate(() => window.lab.clean());
  for (const count of counts) {
    const native = await page.evaluate(([h, n]) => window.lab.prepare(h, n), [host, count]);
    const peer = report.native.find(record => record.count === count);
    if (peer && (peer.width !== native.width || peer.height !== native.height || peer.max !== native.max)) {
      throw Error('Host fixture dimensions differ');
    }
    report.native.push({ host, count, ...native });
    for (const mode of modes) {
      await start(mode);
      await page.evaluate(() => window.lab.trace('seek', 8));
      await clean();
    }
    for (let round = 0; round < repeats; round++) {
      // Four rotations balance order and which implementation each one follows.
      for (const offset of compare ? [0, 1] : [0, 1, 3, 2]) {
        const impl = modes[(round + offset) % modes.length];
        const initial = await start(impl);
        const read = await timed(page, cdp, 'read');
        const seek = await timed(page, cdp, 'seek');
        const check = await page.evaluate(() => window.lab.verify());
        await clean();
        if (errors.length) throw Error(errors.join('\n'));
        if ((impl === 'native') !== (initial.mounted === count)) throw Error('Unexpected mounted range for ' + impl);
        report.samples.push({ host, count, impl, round, ...initial, read, seek, ...check });
      }
      console.log(host, count, 'round', round + 1, '/', repeats);
    }
  }
  await page.close();
}

const { server, url, files } = await serve(0, compare);
report.hashes = Object.fromEntries([...files].map(([path, bytes]) =>
  [path, createHash('sha256').update(bytes).digest('hex')]));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  report.browser = browser.version();
  for (const host of compare ? ['react'] : ['react', 'angular']) await measure(browser, url, host);
  report.summary = summaries();
  report.complete = true;
  console.table(report.summary);
  if (report.summary.some(x => x.failed)) throw Error('Settled row checks failed. See the JSON checkpoints.');
} finally {
  await browser?.close();
  server.close();
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(output);
}
