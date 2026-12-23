// Run from the repository root after building the library and sibling Chat Maker Core.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import * as os from 'node:os';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';

const smoke = process.argv.includes('--smoke');
const output = resolve(process.env.CHAT_OUTPUT || (smoke ? 'artifacts/chat-smoke.json' : 'artifacts/chat.json'));
const core = resolve(process.env.CHAT_CORE_DIR || '../chat-maker-core', 'dist/runtime.js');
const rounds = smoke ? 1 : Number(process.env.REPEATS || 3);
if (!Number.isSafeInteger(rounds) || rounds < 1) throw Error('Expected a positive REPEATS count');
const seed = 391047;
let state = seed;
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = Math.floor((i + 1) * state / 4294967296);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
const configs = [
  {device:'desktop', viewport:{width:1280, height:800}, cpu:1},
  {device:'mobile', viewport:{width:390, height:844}, cpu:4}
];
const cases = [];
for (const count of smoke ? [20,500] : [20,40,80,200,500]) {
  for (const mode of ['native', 'window', 'budget40']) cases.push({count,mode});
  if (count === 500) for (const mode of ['worker','append']) cases.push({count,mode});
}

const bundle = await build({
  entryPoints: {'chat':'bench/chat-page.tsx'}, outdir:'artifacts/chat-build', write:false,
  bundle:true, splitting:true, format:'esm', minify:true, target:'es2022',
  tsconfigRaw:{compilerOptions:{jsx:'react-jsx',jsxImportSource:'react'}},
  define:{'process.env.NODE_ENV':'"production"'},
  alias:{'@adsq/chat-maker-core/runtime':core}
});
const files = new Map(bundle.outputFiles.map(f => ['/' + basename(f.path), f.contents]));
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{margin:0;font:15px/1.36 sans-serif;color:#142930}
#chat{height:68vh;width:min(760px,100%);margin:0 auto;overflow-y:auto;overflow-x:hidden;overflow-anchor:none;scrollbar-gutter:stable;position:relative}
[data-vwindow]{display:flex;flex-direction:column}
[data-vrow]{display:flow-root;box-sizing:border-box;flex-shrink:0;min-width:0;width:100%}
article{border-radius:16px;background:#edf2f7;padding:10px 14px;margin:6px;max-width:76%;width:fit-content;overflow-wrap:anywhere}
article.user{background:#d3f4e3;margin-left:auto}
p,pre,ul,table{margin:4px 0}pre{white-space:pre-wrap}td,th{padding:0 6px}
</style><main></main><script type="module" src="/chat.js"></script>`;
const server = createServer((req,res) => {
  if(req.url === '/') { res.setHeader('content-type','text/html'); return res.end(html); }
  if(!files.has(req.url)) { res.writeHead(404); return res.end(); }
  res.setHeader('content-type','text/javascript');
  res.end(files.get(req.url));
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/tmp/chromium',
  headless:true,args:['--disable-dev-shm-usage','--no-sandbox']});
const report = {started:new Date().toISOString(), chromium:browser.version(), host:os.cpus()[0].model,
  node:process.version, configs, cases, seed, rounds,
  bundle:Object.fromEntries([...files].map(([path,data])=>[path,createHash('sha256').update(data).digest('hex')])),
  samples:[], complete:false};
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url = 'http://127.0.0.1:' + server.address().port;
const save = () => writeFile(output,JSON.stringify(report,null,2));
async function task(cdp) {
  const {metrics} = await cdp.send('Performance.getMetrics');
  return metrics.find(m=>m.name==='TaskDuration').value * 1000;
}
async function run(profile) {
  const {device, viewport, cpu} = profile;
  const page = await browser.newPage({viewport, deviceScaleFactor:1, isMobile:cpu>1, hasTouch:cpu>1});
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  const errors = [];
  let workerCount = 0;
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('worker',()=>workerCount++);
  await page.goto(url);
  await page.waitForFunction(()=>window.chat != null);
  async function trial(options) {
    const before = workerCount;
    const start = await page.evaluate(opts=>window.chat.start(opts),options);
    const t0 = await task(cdp);
    const seeks = await page.evaluate(()=>window.chat.scroll());
    const seekTaskMs = (await task(cdp)) - t0;
    const end = await page.evaluate(()=>window.chat.afterScroll());
    const tokenMs = await page.evaluate(()=>window.chat.tokens());
    await page.evaluate(()=>window.chat.verifyAndClear());
    const workers = workerCount - before;
    if (workers !== Number(options.mode==='worker')) throw Error('Unexpected worker count ' + workers);
    if (errors.length) throw Error(errors.join('\n'));
    return {...start, seeks, seekTaskMs, end, tokenMs, workers};
  }
  for(const mode of ['native','window','worker']) await trial({mode,count:80});
  for(let round=1;round<=rounds;round++) {
    for(const options of shuffle([...cases])) {
      try {
        const sample = await trial(options);
        report.samples.push({device,round,...options,...sample});
        await save();
      } catch(error) {
        throw Error(JSON.stringify({device,round,...options})+' '+error.message);
      }
    }
    console.log(device,round,'/',rounds, 'samples',report.samples.length);
  }
  await page.close();
}
function summarize() {
  const summary=[];
  for(const {device} of configs) for(const {mode,count} of cases) {
    const group = report.samples.filter(s=>s.device===device && s.mode===mode && s.count===count);
    function median(get) {
      const vs = group.map(get).sort((a,b)=>a-b);
      return +((vs[Math.floor(vs.length/2)] + vs[Math.floor((vs.length-1)/2)])/2).toFixed(2);
    }
    summary.push({device,count,mode, mount:median(s=>s.mountMs),ready:median(s=>s.readyMs),
      seekTask:median(s=>s.seekTaskMs), tokens:median(s=>s.tokenMs),
      rows:median(s=>s.initial.mounted), after:median(s=>s.end.mounted), elements:median(s=>s.end.elements)});
  }
  return summary;
}
try {
  await mkdir(dirname(output),{recursive:true});
  for(const profile of configs) await run(profile);
  report.summary=summarize();
  report.complete=true;
  console.table(report.summary);
  console.log(output);
} catch(error) {
  report.error=String(error);
  throw error;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  await save();
}
