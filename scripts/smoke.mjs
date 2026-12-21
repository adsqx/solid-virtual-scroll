import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const executablePath = process.env.CHROMIUM_PATH;
const base = process.env.LAB_URL || 'http://127.0.0.1:4189/';
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const failures = [];
const filter = process.env.SMOKE_FILTER;
const common = { count: 240, content: 'multilingual', budget: 16 };
const sel = '[data-vrow][data-index]';

async function open(page, choices = {}) {
  const url = new URL(base);
  for (const [k,v] of Object.entries({ ...common, ...choices })) url.searchParams.set(k, String(v));
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.lab?.ready === true);
  await page.waitForSelector(sel);
}
async function frames(page, count = 4) {
  await page.evaluate(async count => {
    for (let i=0; i<count; i++) await new Promise(resolve => requestAnimationFrame(resolve));
  }, count);
}
async function run(name, fn, options = {}) {
  if (filter && !name.includes(filter)) return;
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  try {
    await fn(page);
    assert.deepEqual(errors, [], 'uncaught browser errors');
    console.log('PASS', name);
  } catch (error) {
    failures.push(name);
    console.error('FAIL', name, error);
    if (errors.length) console.error({ pageErrors: errors });
  } finally { await context.close(); }
}
async function geometry(page) {
  return page.evaluate(selector => {
    const vp = document.querySelector('#viewport');
    const vpBox = vp.getBoundingClientRect();
    const top = vpBox.top + vp.clientTop;
    const bottom = top + vp.clientHeight;
    const rows = Array.from(vp.querySelectorAll(selector), row => {
      const r = row.getBoundingClientRect();
      return { index: Number(row.dataset.index), top: r.top, bottom: r.bottom, height: r.height };
    });
    const visible = rows.filter(r => r.height > 0 && r.bottom > top + 0.5 && r.top < bottom - 0.5);
    return { top, bottom, scroll: vp.scrollTop, max: vp.scrollHeight - vp.clientHeight, rows, visible };
  }, sel);
}
function coverage(g, label) {
  assert.ok(g.visible.length > 0, label + ': nothing rendered in viewport');
  assert.ok(g.visible[0].top <= g.top + 6, label + ': blank top');
  if (g.scroll < g.max - 6) assert.ok(g.visible.at(-1).bottom >= g.bottom - 6, label + ': blank bottom');
  for (let i=1;i<g.visible.length;i++) {
    assert.equal(g.visible[i].index, g.visible[i-1].index + 1, label + ': skipped row');
    assert.ok(Math.abs(g.visible[i].top - g.visible[i-1].bottom) < 6, label + ': overlap or gap');
  }
}
async function jump(page, n) {
  await page.evaluate(i => window.lab.jump(i), n);
  await frames(page, 8);
}

try {
  for (const placement of ['spacer', 'transform', 'block']) {
    await run(placement + ': varying heights, bounded window and fast jumps', async page => {
      await open(page, { mode: 'window', placement });
      assert.deepEqual(await page.evaluate(()=>{const row=document.querySelector('[data-vrow]'),block=document.querySelector('[data-vwindow]');return [getComputedStyle(row).position,getComputedStyle(row).transform,getComputedStyle(block).transform];}),['static','none','none'],'legacy spellings must use the single production renderer');
      for (const index of [0, 130, 23, 235, 0]) {
        await jump(page, index);
        const g = await geometry(page);
        coverage(g, placement + ': ' + index);
        assert.ok(g.visible.some(r => r.index === index), 'target not visible: ' + index);
        assert.ok(g.rows.length <= Math.max(16, g.visible.length + 2), 'window is not bounded: ' + g.rows.length);
        if (!index) assert.ok(new Set(g.rows.map(r => Math.round(r.height))).size > 1, 'fixed height rows');
      }
    });
  }

  await run('append-only: retains visited node identity across distant jumps', async page => {
    await open(page, { mode: 'append', placement: 'spacer', budget: 8 });
    await page.evaluate(selector => { window.initialRows = Array.from(document.querySelectorAll(selector)); }, sel);
    for (const index of [37, 127, 23, 199, 0]) {
      await jump(page, index);
      const g = await geometry(page);
      coverage(g, 'append: ' + index);
      assert.ok(g.visible.some(r => r.index === index));
      const retained = await page.evaluate(() => window.initialRows.every(row => row.isConnected));
      assert.ok(retained, 'initial rows were removed or replaced');
    }
    const originalCount = await page.evaluate(() => window.initialRows.length);
    assert.ok((await geometry(page)).rows.length > originalCount, 'append failed to retain added rows');
  });

  await run('live content/measurement + viewport width invalidation', async page => {
    await open(page, { mode: 'window', estimator: 'canvas', content: 'mixed' });
    await jump(page, 78);
    const before = await geometry(page);
    coverage(before, 'before live resize');
    const target = before.visible[1]?.index ?? before.visible[0].index;
    const initialHeight = before.rows.find(r => r.index === target).height;
    await page.locator(sel + '[data-index="' + target + '"]').evaluate(el => {
      const extra = document.createElement('div');
      extra.style.height = '96px';
      extra.dataset.smokeResize = '1';
      el.appendChild(extra);
    });
    await frames(page, 10);
    const changed = await geometry(page);
    const afterHeight = changed.rows.find(r => r.index === target)?.height;
    assert.ok(afterHeight > initialHeight + 80, 'live content not measured');
    coverage(changed, 'after live resize');
    const anchor = changed.visible[0].index;
    const count = await page.evaluate(() => window.lab.stats().measureCount);
    await page.setViewportSize({ width: 480, height: 780 });
    await frames(page, 20);
    const narrow = await geometry(page);
    coverage(narrow, 'after width resize');
    assert.ok(narrow.visible.some(r => r.index === anchor), 'viewport resize lost anchor');
    assert.ok(await page.evaluate(() => window.lab.stats().measureCount) > count, 'no measurements after resize');
  }, { viewport: { width: 1024, height: 780 } });

  await run('font layout invalidation preserves active row', async page => {
    await open(page, { mode: 'window', estimator: 'coarse', placement: 'transform', content: 'mixed' });
    await jump(page, 82);
    const before = await geometry(page);
    const anchor = before.visible[0].index;
    const count = await page.evaluate(() => window.lab.stats().measureCount);
    await page.addStyleTag({ content: '#viewport [data-vrow] { font-family: monospace !important; min-height: 120px !important; }' });
    await page.evaluate(() => window.lab.invalidate());
    await frames(page, 20);
    const after = await geometry(page);
    coverage(after, 'font layout');
    assert.ok(after.visible.some(r => r.index === anchor), 'font layout lost the current row');
    assert.ok(await page.evaluate(() => window.lab.stats().measureCount) > count, 'font layout did not remeasure');
  });

  await run('mobile keyboard, native scroll and no implicit worker', async page => {
    let spawned = 0;
    page.on('worker', () => spawned++);
    await open(page, { mode: 'window', content: 'mixed' });
    const vp = page.locator('#viewport');
    const first = await geometry(page);
    await vp.focus();
    await page.keyboard.press('PageDown');
    await frames(page, 20);
    const after = await geometry(page);
    assert.ok(after.scroll > first.scroll, 'PageDown did not scroll the native viewport');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'viewport');
    assert.equal(spawned, 0, 'default created a Worker');
    coverage(after, 'mobile keyboard');
  }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  await run('explicit worker and blocked Worker fallback', async page => {
    let workers = 0;
    page.on('worker', () => workers++);
    await open(page, { mode: 'window', estimator: 'canvas', worker: 1 });
    await page.waitForFunction(() => window.lab.stats().estimateCount > 0);
    assert.ok(workers > 0, 'normal opt-in did not spawn a Worker');
    await page.addInitScript(() => {
      window.Worker = class {
        constructor() { window.workerDenied = true; throw new Error('test: Worker blocked'); }
      };
    });
    await open(page, { mode: 'window', estimator: 'canvas', worker: 1 });
    await page.waitForFunction(() => window.lab.stats().estimateCount > 0);
    assert.ok(await page.evaluate(() => window.workerDenied), 'fallback path not exercised');
    await jump(page, 170);
    coverage(await geometry(page), 'blocked Worker');
  });

  await run('geometry Worker plans real ranges and falls back when blocked', async page => {
    let spawned = 0;
    page.on('worker', () => spawned++);
    const options = { mode: 'window', placement: 'transform', geometry: 'worker', worker: 0 };
    await open(page, options);
    await page.waitForFunction(() => window.lab.stats().geometryBatches > 0);
    assert.equal(spawned, 1, 'geometry-only mode should create just one Worker');
    await jump(page, 132);
    await page.waitForFunction(() => window.lab.stats().geometryHits > 0);
    coverage(await geometry(page), 'real geometry Worker');
    await page.addInitScript(() => {
      window.Worker = class {
        constructor() { throw new Error('test: Geometry Worker blocked'); }
      };
    });
    await open(page, options);
    await page.waitForFunction(() => window.lab.stats().geometryFallbacks === 1);
    await jump(page, 180);
    const after = await geometry(page);
    coverage(after, 'geometry fallback');
    assert.ok(after.visible.some(r => r.index === 180));
  });

  await run('public entry: title, native baseline parity and accessible list labels', async page => {
    await open(page, { mode: 'native', count: 40, content: 'short' });
    assert.ok((await page.title()).trim(), 'missing page title');
    assert.equal((await geometry(page)).rows.length, 40);
    assert.ok(await page.locator('#viewport').getAttribute('aria-label') ||
      await page.locator('#viewport').getAttribute('aria-labelledby'), 'viewport is unnamed');
    await page.getByLabel('Mode', { exact: true }).selectOption('window');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.waitForFunction(selector => window.lab?.ready && document.querySelectorAll(selector).length < 40, sel);
    await frames(page);
    const g = await geometry(page);
    coverage(g, 'default virtual');
    const row = page.locator(sel + '[data-index="' + g.visible[0].index + '"]');
    await row.focus();
    await frames(page);
    assert.ok(await row.evaluate(el => document.activeElement === el), 'could not focus visible row');
  });
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(failures.length + ' browser checks failed.');
  process.exitCode = 1;
}
