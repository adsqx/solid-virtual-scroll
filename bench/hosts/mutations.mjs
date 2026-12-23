import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { revision, serve } from './serve.mjs';

// Keep DOM observation out of the timing runs. Count child-list deliveries,
// not React renders, speculative updates or individual style writes.
async function countChanges({ mode, steps }) {
  const list = document.querySelector('[data-vwindow]');
  let batches = 0, added = 0, removed = 0, peak = list.querySelectorAll('[data-vrow]').length;
  const observer = new MutationObserver(records => {
    batches++;
    for (const record of records) {
      for (const node of record.addedNodes) if (node.matches?.('[data-vrow]')) added++;
      for (const node of record.removedNodes) if (node.matches?.('[data-vrow]')) removed++;
    }
    peak = Math.max(peak, list.querySelectorAll('[data-vrow]').length);
  });
  observer.observe(list, { childList: true });
  try {
    await window.lab.trace(mode, steps);
    return { batches, added, removed, peak };
  } finally { observer.disconnect(); }
}

const compare = process.argv.includes('--compare');
const buffered = process.argv.includes('--buffered');
const { server, url } = await serve(0, compare);
const viewport = { width: 1280, height: 800 };
const samples = [];
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  await page.goto(url + (buffered ? '/?cli&buffered' : '/?cli'));
  const native = await page.evaluate(() => window.lab.prepare('react', 1000));
  if (compare) await page.evaluate(async () => { window.baseline = (await import('/baseline.js')).VirtualList; });
  for (const [mode, steps] of [['read', 24], ['read', 96], ['seek', 24]]) {
    for (const impl of compare ? ['baseline', 'current'] : ['current']) {
      await page.evaluate(m => window.lab.start('window', m === 'baseline' ? window.baseline : undefined), impl);
      const changes = await page.evaluate(countChanges, { mode, steps });
      const { passed } = await page.evaluate(() => window.lab.verify());
      samples.push({ mode, steps, impl, ...changes, passed });
      await page.evaluate(() => window.lab.clean());
    }
  }
  console.table(samples);
  await mkdir('artifacts', { recursive: true });
  const report = { browser: browser.version(), baseline: compare ? revision : null, buffered, viewport, native, samples };
  await writeFile('artifacts/host-mutations.json', JSON.stringify(report, null, 2) + '\n');
  if (samples.some(x => x.passed !== 5)) throw Error('Settled row checks failed');
} finally {
  await browser?.close();
  server.close();
}
