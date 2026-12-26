import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const parent = join(root, '.consumer');
await mkdir(parent, { recursive: true });
const dir = await mkdtemp(join(parent, 'smoke-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const options = { cwd: dir, encoding: 'utf8' };
// `node scripts/consumer.mjs 2` packs the same package into a page on Solid 2.
const two = process.argv[2] === '2';
const packedText = execFileSync(npm, ['pack', root, '--ignore-scripts', '--json'], options);
const [packed] = JSON.parse(packedText.slice(packedText.search(/^\[$/m)));
const library = packed.name;
const manifest = {
  name: 'clean-scroll-consumer', version: '0.0.0', private: true, type: 'module',
  dependencies: { [library]: 'file:./' + packed.filename, ...(two ? { 'solid-js': '2.0.6', '@solidjs/web': '2.0.6' } : { 'solid-js': '1.9.21' }) },
  devDependencies: { ...(two ? { 'vite': '8.4.6', '@solidjs/vite-plugin': '3.0.1' } : { 'vite': '7.3.8', 'vite-plugin-solid': '2.11.17' }), 'typescript': '5.9.3' }
};
await writeFile(join(dir,'package.json'), JSON.stringify(manifest,null,2));
if (two) execFileSync(npm, ['install','--prefer-offline','--ignore-scripts','--no-audit','--no-fund'], { cwd: dir, stdio: 'inherit' });
else {
// Reuse pinned transitive dependency resolutions, never files from root node_modules.
const lock = JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
const {peerDependencies,peerDependenciesMeta}=lock.packages[''];
lock.name = manifest.name;
lock.version = manifest.version;
lock.packages[''] = { name:manifest.name, version:manifest.version, dependencies:manifest.dependencies, devDependencies:manifest.devDependencies };
lock.packages['node_modules/' + library] = {version:packed.version, resolved:'file:' + packed.filename, integrity:packed.integrity, peerDependencies,peerDependenciesMeta};
delete lock.packages['node_modules/@chenglou/pretext'];
delete lock.packages['node_modules/playwright-core'];
delete lock.packages['node_modules/solid-js'].dev;
await writeFile(join(dir,'package-lock.json'), JSON.stringify(lock,null,2));
execFileSync(npm, ['ci','--prefer-offline','--ignore-scripts','--no-audit','--no-fund'], { cwd: dir, stdio: 'inherit' });
}

await writeFile(join(dir,'index.html'), '<!doctype html><meta charset="utf-8"><title>Clean package smoke test</title><div id="app"></div><script type="module" src="/main.tsx"></script>');
await writeFile(join(dir,'vite.config.mjs'), `import solid from '${two ? '@solidjs/vite-plugin' : 'vite-plugin-solid'}';
import { defaultClientConditions } from 'vite';
export default {plugins:[solid()],base:'/fixture/sub/',build:{target:'es2022'}${two ? ",resolve:{conditions:['solid-2',...defaultClientConditions]}" : ''}};
`);
await writeFile(join(dir,'main.tsx'), `import { render } from '${two ? '@solidjs/web' : 'solid-js/web'}';
import { createSignal } from 'solid-js';
import { VirtualList, HeightIndex, type ListHandle } from '${library}';
declare global { interface Window { consumer?: {handle: ListHandle; totalExample: number}; consumerSettled?: true; configure?: (mode:'auto'|'window',threshold:number)=>void; replaceFirst:(text:string)=>void } }
const items = Array.from({length: 120}, (_, id) => ({id, text: ['A short row.', 'Longer and longer text. '.repeat(39), 'Zażółć gęślą jaźń. 日本語で送る。 '.repeat(10)][id % 3]}));
const query = new URLSearchParams(location.search);
const estimator = query.get('estimator');
const selected = estimator === 'canvas' || estimator === 'pretext' ? estimator : 'coarse';
const geometry = query.has('geometry');
const [mode,setMode]=createSignal<'auto'|'window'>(geometry ? 'auto' : 'window');
const [threshold,setThreshold]=createSignal(geometry ? 150 : 40);
const [records,setRecords]=createSignal(items);
window.replaceFirst=text=>setRecords(rows=>rows.map((row,i)=>i===0?{...row,text}:row));
window.configure=(m,t)=>{setMode(m);setThreshold(t);};
render(() => <VirtualList
  id="consumer" mode={mode()} nativeThreshold={threshold()} items={records()} itemKey={item => item.id}
  text={item => item.text} label="Clean consumer"
  estimator={selected} worker={!!estimator} geometryWorker={geometry}
  style={{height:'360px', width:'460px', font:'14px/20px sans-serif'}}
  onReady={handle => { window.consumer = {handle, totalExample:new HeightIndex([13,15]).total}; }}
  onEstimatesSettled={() => { window.consumerSettled = true; }}
>{item => <div style={{padding:'5px 8px','overflow-wrap':'anywhere'}}>{item().text}</div>}</VirtualList>, document.getElementById('app')!);`);

const tsconf = { compilerOptions: { noEmit:true, strict:true, skipLibCheck:false, target:'ES2022', module:'ESNext', moduleResolution:'Bundler', jsx:'preserve', jsxImportSource: two ? '@solidjs/web' : 'solid-js', ...(two && { customConditions: ['solid-2'] }) }, include:['main.tsx'] };
await writeFile(join(dir,'tsconfig.json'), JSON.stringify(tsconf,null,2));
execFileSync(process.execPath,[join(dir,'node_modules/typescript/bin/tsc'), '--project', join(dir,'tsconfig.json')], { cwd: dir, stdio: 'inherit' });

const vite = await import(pathToFileURL(join(dir, 'node_modules/vite/dist/node/index.js')));
const config = join(dir,'vite.config.mjs');
await vite.build({root: dir, configFile: config});
const built = createServer(async (req, res) => {
  const relative = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/^\/fixture\/sub\//,'') || 'index.html';
  const base = join(dir,'dist');
  const path = resolve(base, relative);
  if (!path.startsWith(base + sep)) { res.writeHead(404).end(); return; }
  try {
    const file = await readFile(path);
    res.setHeader('content-type', path.endsWith('.html') ? 'text/html' : 'text/javascript');
    res.end(file);
  } catch { res.writeHead(404).end(); }
});
const dev = await vite.createServer({root: dir, configFile: config, server:{host:'127.0.0.1',port:0}});
let browser;
try {
  await new Promise(resolve => built.listen(0,'127.0.0.1',resolve));
  await dev.listen();
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,args:['--no-sandbox']});
  const hosts = [['bundle', built.address().port],['vite-dev',dev.httpServer.address().port]];
  const failures = [];
  console.log('Chromium', browser.version());
  for (const [mode, port] of hosts) {
    for (const [estimator, geometry] of [['',false],['canvas',false],['pretext',false],['',true]]) {
      const page = await browser.newPage();
      const pageErrors = [], assets404 = [], workers = [], scriptRequests = [];
      page.on('pageerror', e => pageErrors.push(String(e)));
      page.on('request', r => {if(r.resourceType() === 'script') scriptRequests.push(r.url())});
      page.on('response', r => {if(r.status() === 404) assets404.push(r.url())});
      page.on('worker', w => workers.push(w.url().slice(0,120)));
      const url = `http://127.0.0.1:${port}/fixture/sub/${estimator ? '?estimator=' + estimator : geometry ? '?geometry' : ''}`;
      try {
        await page.goto(url);
        if (geometry) {
          await page.waitForFunction(() => window.consumerSettled && document.querySelectorAll('[data-vrow]').length === 120);
          assert.equal(workers.length, 0, 'full DOM should not initialize a geometry Worker');
          await page.evaluate(() => window.configure('window',40));
        }
        await page.waitForFunction(() => window.consumerSettled === true && window.consumer?.handle.stats().estimateCount >= 120);
        if (geometry) await page.waitForFunction(() => window.consumer.handle.stats().geometryBatches > 0);
        const facts = await page.evaluate(() => ({
          reportedTotal: window.consumer.totalExample,
          height: document.querySelector('#consumer').clientHeight,
          actualRows: document.querySelectorAll('[data-vrow]').length,
          distinctHeights: new Set(Array.from(document.querySelectorAll('[data-vrow]'), row=>row.getBoundingClientRect().height)).size,
          stats: window.consumer.handle.stats()
        }));
        assert.equal(facts.reportedTotal,28);
        assert.equal(facts.height,360);
        assert.ok(facts.actualRows > 1 && facts.actualRows < 120);
        assert.ok(facts.distinctHeights > 1);
        assert.equal(facts.stats.fallbackBatches,0, JSON.stringify({mode, url, facts, workers, assets404}));
        if (estimator) {
          assert.ok(facts.stats.workerBatches > 0);
          assert.ok(workers.length > 0);
        } else {
          assert.equal(workers.length, geometry ? 1 : 0);
          assert.equal(facts.stats.workerBatches,0);
        }
        if (geometry) assert.equal(facts.stats.geometryFallbacks,0);
        if (estimator !== 'pretext') assert.ok(scriptRequests.every(url => !url.includes('pretext-')), 'unexpected Pretext chunk');
        if(!estimator&&!geometry){
          // A stable-size keyed row will not deliver another ResizeObserver entry.
          // An immutable field update must not turn its measured height back into an estimate.
          const checkNextRow = async (label) => {
            await page.evaluate(() => window.consumer.handle.scrollToIndex(1));
            const delta = await page.evaluate(() => {
              const view = document.querySelector('#consumer');
              return view.querySelector('[data-index="1"]').getBoundingClientRect().top -
                (view.getBoundingClientRect().top + view.clientTop);
            });
            assert.ok(Math.abs(delta) <= 1, label + ': next row offset ' + delta + 'px');
            await page.evaluate(() => window.consumer.handle.scrollToIndex(0));
          };
          const first = page.locator('#consumer [data-index="0"]');
          await checkNextRow('initial measurement');
          await page.evaluate(() => window.replaceFirst('A short edit.'));
          await first.getByText('A short edit.', {exact:true}).waitFor();
          await checkNextRow('same-height immutable update');
          const initialHeight = await first.evaluate(el=>el.getBoundingClientRect().height);
          await page.evaluate(() => window.replaceFirst('A longer update. '.repeat(50)));
          await page.waitForFunction(oldHeight=>document.querySelector('#consumer [data-index="0"]').getBoundingClientRect().height>oldHeight+30,initialHeight);
          await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          await checkNextRow('height-changing immutable update');
          const count=()=>document.querySelectorAll('[data-vrow]').length;
          for(const [strategy,threshold,all] of [['auto',150,true],['window',150,false],['auto',150,true],['auto',40,false]]){
            await page.evaluate(([mode,n])=>window.configure(mode,n),[strategy,threshold]);
            await page.waitForFunction(all=>all?document.querySelectorAll('[data-vrow]').length===120:document.querySelectorAll('[data-vrow]').length<20,all);
            await page.evaluate(()=>window.consumer.handle.scrollToIndex(46));
            await page.waitForFunction(()=>!!document.querySelector('[data-index="46"]'));
            const actual=await page.evaluate(count);
            assert.ok(all?actual===120:actual<20,"reactive mode or threshold retained the wrong row count");
          }
        }
        assert.deepEqual(pageErrors, []);
        assert.deepEqual(assets404, []);
        console.log('PASS',mode,geometry ? 'geometry worker' : estimator ? estimator + ' worker' : 'default', JSON.stringify(facts));
      } catch (error) {
        failures.push(error);
        console.error('FAIL',mode,geometry ? 'geometry worker' : estimator ? estimator + ' worker' : 'default',String(error));
      } finally { await page.close(); }
    }
  }
  assert.equal(failures.length,0,'clean-package checks failed');
} finally {
  await browser?.close();
  await dev.close();
  await new Promise(resolve => built.close(resolve));
}
