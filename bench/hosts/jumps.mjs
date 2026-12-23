import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { revision, serve } from './serve.mjs';

const compare = process.argv.includes('--compare');
const buffered = process.argv.includes('--buffered');
const { server, url } = await serve(0, compare);
const targets = [.18, .51, .91, .21, .73, .02, .38, .68, .01, .59, .24, 0];
const viewport = { width: 1080, height: 760 };
let browser;

async function capture(page, cdp, mode, max) {
  await page.evaluate(mode => window.lab.start(mode === 'native' ? 'native' : 'window',
    mode === 'baseline' ? window.baseline : undefined), mode);
  const box = await page.locator('#viewport').boundingBox();
  const images = [];
  function receive({ data, sessionId }) {
    images.push(data);
    void cdp.send('Page.screencastFrameAck', { sessionId });
  }
  cdp.on('Page.screencastFrame', receive);
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await page.waitForTimeout(150);
  const samples = await page.evaluate(async ({targets, max}) => {
    const view = document.querySelector('#viewport');
    const rect = view.getBoundingClientRect();
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const covered = () => [.08, .5, .92].every(r =>
      document.elementFromPoint(rect.x + 60, rect.y + r * rect.height)?.closest('.rowtext'));
    const result = [];
    for (const ratio of targets) {
      // Write from a task between animation frames, allowing native scroll dispatch.
      await new Promise(resolve => setTimeout(resolve, 5));
      view.scrollTop = Math.round(ratio * max);
      await frame();
      const first = covered();
      for (let i = 0; i < 5; i++) await frame();
      result.push({ first, stable: covered() });
    }
    return result;
  }, { targets, max });
  await page.waitForTimeout(120);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', receive);

  // Count ink in the light-theme scrollport, excluding borders and the scrollbar.
  // Decode only after the replay. Images are never written to disk.
  const ink = await page.evaluate(async ({ images, box }) => {
    const canvas = document.createElement('canvas');
    const width = canvas.width = Math.floor(box.width) - 42;
    const height = canvas.height = Math.floor(box.height) - 20;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const ink = [];
    for (const data of images) {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      ctx.drawImage(image, -Math.round(box.x) - 10, -Math.round(box.y) - 10);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      let n = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] < 128 && pixels[i+1] < 128 && pixels[i+2] < 128) n++;
      }
      ink.push(n);
    }
    return ink;
  }, { images, box });
  await page.evaluate(() => window.lab.clean());
  return {
    mode, firstGaps: samples.filter(x => !x.first).length, settledGaps: samples.filter(x => !x.stable).length,
    blankFrames: ink.filter(x => x === 0).length, frames: ink.length, ink,
  };
}

try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport, colorScheme: 'light', deviceScaleFactor: 1 });
  await page.goto(url + (buffered ? '/?cli&buffered' : '/?cli'));
  const cdp = await page.context().newCDPSession(page);
  const { max } = await page.evaluate(() => window.lab.prepare('react', 1000));
  if (compare) await page.evaluate(async () => { window.baseline = (await import('/baseline.js')).VirtualList; });
  const rows = [];
  for (const mode of compare ? ['native', 'baseline', 'current'] : ['native', 'current']) {
    rows.push(await capture(page, cdp, mode, max));
  }
  console.table(rows.map(({ ink, ...metrics }) => metrics));
  await mkdir('artifacts', { recursive: true });
  const report = { browser: browser.version(), baseline: compare ? revision : null, buffered, viewport, targets, rows };
  await writeFile('artifacts/host-jumps.json', JSON.stringify(report, null, 2) + '\n');
  if (rows.some(x => x.frames < 2 || x.settledGaps || (x.mode !== 'baseline' && x.blankFrames))) {
    throw Error('Inspect the captured frame counts in artifacts/host-jumps.json');
  }
} finally {
  await browser?.close();
  server.close();
}
