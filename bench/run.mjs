// Run only against the production-built demo. It uses exactly the public browser entry point.
import {mkdir, writeFile, cp, mkdtemp, rm, access, readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {costTrace} from './trace.mjs';
import {profileMemory} from './memory.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href : 'playwright-core');
// The process owns the preview server, including on runners isolating localhost per exec.
// Freeze the exact compiled app for the duration; do not time Vite dev mode or HMR.
let base=process.env.BENCH_URL, server, snapshot;
if(!base){
 const {preview}=await import('vite');
 snapshot=await mkdtemp(os.tmpdir()+'/solid-scroll-bench-');
 await cp(process.env.BENCH_BUILD?resolve(process.env.BENCH_BUILD):resolve(here,'../demo-dist'),snapshot,{recursive:true});
 server=await preview({configFile:false,root:resolve(here,'..'),logLevel:'error',build:{outDir:snapshot},preview:{host:'127.0.0.1',port:0}});
 base='http://127.0.0.1:'+server.httpServer.address().port+'/';
}

const tier=process.argv[2]||'standard', out=resolve(process.argv[3]||here+'/results/'+tier+'.json');
const seed=Number(process.env.SEED||751388);
let rng=seed;
const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const defs={geometry:'main',content:'mixed',mode:'window',placement:'spacer',estimator:'coarse',worker:0,budget:16};
const cases=new Map();
function add(o){const c={...defs,...o}; if(c.mode==='native')Object.assign(c,{geometry:'main',placement:'spacer',worker:0,estimator:'coarse',budget:16}); const k=Object.values(c).join('-');cases.set(k,{key:k,...c})}
const counts=[8,16,40,80,250,1000,5000];
if(tier==='placement-finalists'){
 for(const placement of ['spacer','row-top','block-translate'])add({count:1000,budget:40,placement});
}
else if(tier==='placements'){
 add({count:1000,mode:'native'});
 for(const placement of ['spacer','transform','row-top','block','block-y','block-top','block-translate'])add({count:1000,budget:40,placement});
}
else if(tier==='stages') {
 add({count:1000,mode:'native'});
 for (const placement of ['spacer','transform','block']) for(const budget of [16,40,80]) add({count:1000,budget,placement});
 for (const execution of ['main','worker']) for(const placement of ['spacer','block']) add({count:1000,budget:40,estimator:'canvas',geometry:execution,worker:Number(execution==='worker'),placement});
 for(const placement of ['spacer','block']) add({count:1000,mode:'append',placement,budget:40});
}
else if(tier==='smoke'){for(const mode of ['native','window','append'])add({count:80,mode});add({count:80,worker:1,estimator:'canvas'});add({count:80,estimator:'pretext',placement:'transform'});}
else if(tier==='final'){
 for(const count of counts){add({count,mode:'native'});add({count,budget:16});}
 for(const count of [40,80,1000])add({count,geometry:'worker'});
 for(const geometry of ['main','worker'])for(const worker of [0,1])add({count:1000,estimator:'canvas',geometry,worker});
 for(const budget of [8,40])add({count:1000,budget});add({count:1000,mode:'append'});
}
else if(tier==='reading'){for(const count of counts){add({count,mode:'native'});add({count,budget:16});}}
else if(tier==='standard'){
 for(const count of counts){add({count,mode:'native'});for(const budget of [8,16,40])add({count,budget});}
 for(const count of [80,1000])for(const mode of ['window','append'])for(const placement of ['spacer','transform'])add({count,mode,placement});
 for(const count of [80,1000])for(const estimator of ['canvas','pretext','coarse'])for(const worker of [0,1])add({count,estimator,worker});
 for(const content of ['short','multilingual'])for(const count of [80,1000])for(const mode of ['native','window'])add({content,count,mode});
}
else if(tier==='full'){for(const count of counts)for(const content of ['short','mixed','multilingual']){
 add({count,content,mode:'native'});
 for(const mode of ['window','append'])for(const placement of ['spacer','transform'])for(const estimator of ['coarse','canvas','pretext'])for(const worker of [0,1])for(const budget of [8,16,40])add({count,content,mode,placement,estimator,worker,budget});
}}else throw Error('Use smoke, reading, standard, final, or full');
const allCases=[...cases.values()];
const laboratoryPlacements=tier.startsWith("placement")||allCases.some(c=>c.mode!=="native"&&c.placement!=="spacer");
const viewport={width:Number(process.env.VIEW_WIDTH||840),height:Number(process.env.VIEW_HEIGHT||720)};
const rounds=Number(process.env.REPEATS||(tier==='smoke'?1:tier==='full'?5:3));
const frames=Number(process.env.FRAMES||(tier==='smoke'?20:48));
const phone=process.env.MOBILE==='1';
const ctxOptions={viewport,deviceScaleFactor:1,isMobile:phone,hasTouch:phone};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--no-sandbox',...(['stages','placements','placement-finalists'].includes(tier)?[]:['--disable-gpu'])]});
const bcdp=await browser.newBrowserCDPSession();
const bver=browser.version(),origin=new URL(base).origin;
function url(c){const u=new URL(base); for(const k of Object.keys({...defs,count:0}))u.searchParams.set(k,c[k]); return u.href}
const report={schema:1,tier,seed,rounds,frames,browser:bver,base:origin,workload:tier==='reading'?'continuous-reading':'mixed-sweeps-and-seeks',viewport,started:new Date().toISOString(),host:{platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,availableCPUs:os.availableParallelism(),node:process.version},options:{headless:true,gpuDisabled:!["placements","stages","placement-finalists"].includes(tier),mobileEmulated:phone,throttle:1,cold:'fresh browser context, shared browser process',warm:'second navigation in same browser context'},cases:allCases,rows:[],oracle:{},complete:false};
await mkdir(dirname(out),{recursive:true});
if(process.env.RESUME==='1'){
 const old=JSON.parse(await readFile(out,'utf8'));
 for(const key of ['tier','seed','rounds','frames','browser','viewport','cases','options'])if(JSON.stringify(old[key])!==JSON.stringify(report[key]))throw Error('Mismatched resume '+key);
 Object.assign(report,old);delete report.error;
}
function init(){
 window.__bench={readyTs:null,tasks:[]};
 if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
 const ob=new PerformanceObserver(l=>{for(const x of l.getEntries())window.__bench.tasks.push([x.startTime,x.duration]);});ob.observe({type:'longtask',buffered:true})}
 // Mark a frame boundary after the first ready frame, independent of Playwright navigation IPC.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 function start(){let seen=false,rowsSeen=false; const check=()=>{if(!window.__bench.rowFrame && document.querySelector('#viewport [data-vrow]')){if(rowsSeen)window.__bench.rowFrame=performance.now();rowsSeen=true;}if(window.lab?.ready&&document.getElementById('viewport')){if(seen){window.__bench.readyTs=performance.now();return}seen=true}requestAnimationFrame(check)};requestAnimationFrame(check)}
}
function grab(){const buildScripts=Array.from(document.querySelectorAll('script[type=module][src]'),e=>new URL(e.src).pathname);const e=document.getElementById('viewport');const t=performance.getEntriesByType('resource'); return {buildScripts,readyMs:window.__bench.readyTs,firstRowsMs:window.__bench.rowFrame,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,extent:e.scrollHeight-e.clientHeight,viewHeight:e.clientHeight,mounted:e.querySelectorAll('[data-vrow]').length,stats:window.lab.stats(),assets:t.filter(x=>['script','link'].includes(x.initiatorType)).length,transfer:t.reduce((s,x)=>s+x.transferSize,0),decoded:t.reduce((s,x)=>s+x.decodedBodySize,0)}}
function percentile(a,p){if(!a.length)return 0;return a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.ceil(a.length*p)-1)]}
function deltas(a,b){const names=['ScriptDuration','TaskDuration','LayoutDuration','RecalcStyleDuration','LayoutCount','RecalcStyleCount'];const metrics=x=>Object.fromEntries(x.metrics.map(({name,value})=>[name,value]));a=metrics(a);b=metrics(b);return Object.fromEntries(names.map(n=>[n,(b[n]-a[n])*(n.endsWith('Duration')?1000:1)]));}
function trajectory(max,n){
 if(tier==='reading'){const near=Math.min(max,Math.floor(n/2)*25);return Array.from({length:n},(_,i)=>Math.round(near*(1-Math.abs(2*i/(n-1)-1))));}

 // Same absolute px input, using the native baseline's true extent as the oracle, never the estimate.
 const near=Math.min(560,max*.30), mid=max*.51,far=max*.91;
 const knots=[0,near,near*.22,mid,Math.min(max,mid+near),far,Math.min(max,far+near),near*.40,0];
 return Array.from({length:n},(_,i)=>{const j=i/(n-1)*(knots.length-1),k=Math.min(knots.length-2,Math.floor(j)),t=j-k;return Math.round(knots[k]+(knots[k+1]-knots[k])*t)});
}
async function run(){
 const p=await browser.newPage(ctxOptions);
 for(const c of allCases){
 const k=c.content+':'+c.count;if(k in report.oracle)continue;
 await p.goto(url({...c,mode:'native'}));await p.waitForFunction(()=>window.lab?.ready);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 report.oracle[k]=await p.evaluate(()=>{const e=document.getElementById('viewport'); return {extent:e.scrollHeight-e.clientHeight,viewHeight:e.clientHeight,rendered:e.querySelectorAll('[data-vrow]').length}});
 if(report.oracle[k].rendered!==c.count)throw Error('Native baseline did not render every requested row: '+JSON.stringify({c,oracle:report.oracle[k]}));
 }
 await p.close();await writeFile(out,JSON.stringify(report));
 for(let rep=1;rep<=rounds;rep++){let index=0;
 for(const c of shuffle([...allCases])){index++;if(report.rows.some(r=>r.rep===rep&&r.key===c.key&&r.cache==='warm'))continue;
 // Optional cooperative scheduling, checked strictly between cases, never during a trace.
 if(process.env.BENCH_PAUSE_FILE){
  let notice=false;while(await access(process.env.BENCH_PAUSE_FILE).then(()=>true,()=>false)){
   if(!notice){console.log('SAFE-PAUSE',rep,index);notice=true}await new Promise(r=>setTimeout(r,200));
  }
 }
 const oracle=report.oracle[c.content+':'+c.count], targets=trajectory(oracle.extent,frames);
 const ctx=await browser.newContext(ctxOptions);
 try{
 await ctx.addInitScript(init);
 const page=await ctx.newPage(); page.setDefaultTimeout(15000);
 let pageErrors=[];page.on('pageerror',err=>pageErrors.push(String(err)));
 const cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');
 for(const cache of ['cold','warm']){
 pageErrors=[];
 const navBefore=await cdp.send('Performance.getMetrics');
 await page.goto(url(c),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__bench?.readyTs!=null);
 if(laboratoryPlacements&&await page.evaluate(()=>window.__placementBenchArm)!==c.placement)throw Error('Use comparison-only build: npx vite build --config bench/placement.vite.ts and BENCH_BUILD=bench-dist');
 const navAfter=await cdp.send('Performance.getMetrics');
 const start=await page.evaluate(grab);
 if(!report.build){report.build={};for(const path of start.buildScripts){const res=await ctx.request.get(new URL(path,base).href);if(!res.ok())throw Error('Missing built module');report.build[path]=createHash('sha256').update(await res.body()).digest('hex')}}
 if(Object.keys(report.build).sort().join()!==start.buildScripts.sort().join())throw Error('Rebuilt entry point during benchmark; results cannot be combined');
 // Fixed settling budget; startup excludes this quiet period. Worker completions are counted separately.
 await page.evaluate(()=>new Promise(r=>setTimeout(r,70)));
 const before=await cdp.send('Performance.getMetrics');
 const memStart=await cdp.send('Memory.getDOMCounters');
 const heapStart=await cdp.send('Runtime.getHeapUsage');
 const trace=await page.evaluate(async targets=>{
 const e=document.getElementById('viewport');const frames=[];let last,begin,end,ix=0;
 await new Promise(resolve=>{function tick(ts){if(last!=null)frames.push(ts-last);else begin=performance.now();last=ts;
 if(ix<targets.length){e.scrollTop=targets[ix++]; requestAnimationFrame(tick)}
 else {end=performance.now();resolve()}}requestAnimationFrame(tick)});
 return {frames,begin,end};
 },targets);
 const after=await cdp.send('Performance.getMetrics');
 const memEnd=await cdp.send('Memory.getDOMCounters');
 const heapEnd=await cdp.send('Runtime.getHeapUsage');
 await page.evaluate(()=>new Promise(r=>setTimeout(r,50)));
 const finish=await page.evaluate(grab);
 const tasks=await page.evaluate(()=>window.__bench.tasks);
 const delta=deltas(before,after);
 const f=trace.frames;
 const result={rep,index,key:c.key,cache,start,finish,navCDP:deltas(navBefore,navAfter),cdp:delta,nodesStart:memStart.nodes,nodesEnd:memEnd.nodes,heapStart:heapStart.usedSize,heapEnd:heapEnd.usedSize,scrollMs:trace.end-trace.begin,frameP50:percentile(f,.5),frameP95:percentile(f,.95),frameMax:Math.max(...f),over25:f.filter(x=>x>25).length,over50:f.filter(x=>x>50).length,frames:f,startupLong:tasks.filter(([s])=>s<start.readyMs),steadyLong:tasks.filter(([s,d])=>s<trace.end&&s+d>trace.begin),maxTarget:Math.max(...targets),workerRequests:await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname).filter(s=>/worker/i.test(s))),errors:[...pageErrors]};
 if(c.mode!=='native'&&c.worker===0&&result.finish.stats.workerBatches>0)throw Error('Worker contamination '+c.key);
 if(result.errors.length)throw Error('pageerror '+JSON.stringify(result.errors));
 report.rows.push(result); }
 // Do not instrument every frame in the timed trace. Replay separately with a DOM census
 // on each frame (real mounted rows, not process-wide CDP detached-node counters).
 if(rep===1){await page.goto(url(c),{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__bench?.readyTs!=null);
 const census=await page.evaluate(async targets=>{
 const e=document.getElementById('viewport');let peak=0,min=Infinity,maxTargetDiff=0;const unique=new Set();
 const read=()=>{const rows=e.querySelectorAll('[data-vrow]');peak=Math.max(peak,rows.length);min=Math.min(min,rows.length);
 for(const row of rows)unique.add(row.getAttribute('data-index'))};
 await new Promise(resolve=>{let i=0;function tick(){read();if(i===targets.length){resolve();return}const target=targets[i++];e.scrollTop=target;maxTargetDiff=Math.max(maxTargetDiff,Math.abs(target-e.scrollTop));requestAnimationFrame(tick)}requestAnimationFrame(tick)});read();
 return {sampledPeakRows:peak,minRows:min,maxTargetDiff,uniqueObservedRows:unique.size,stats:window.lab.stats()};},targets);
 (report.census??={})[c.key]=census;
 if(process.env.BENCH_MEMORY==='1'&&c.count===1000&&c.content==='mixed'&&(c.mode==='native'||c.budget===40)){
 await page.goto(url(c),{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__bench?.readyTs!=null);
 (report.memory??={})[c.key]=await profileMemory(bcdp,cdp,page);
 }
 if(process.env.BENCH_TRACE==='1'&&c.count===1000&&c.content==='mixed'&&c.mode!=='append'&&(c.mode==='native'||c.budget===40)){
 await page.goto(url(c),{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__bench?.readyTs!=null);
 (report.traces??={})[c.key]=await costTrace(cdp,page,targets);
 }
 }
 }finally{await ctx.close()}
 {console.log('rep',rep,'case',index,'/',allCases.length,'samples',report.rows.length);await writeFile(out,JSON.stringify(report));}
 }if(process.env.STOP_AFTER_BLOCKS&&rep>=Number(process.env.STOP_AFTER_BLOCKS)){report.rounds=rep;report.plannedRounds=rounds;break}}report.complete=true; report.finished=new Date().toISOString();await writeFile(out,JSON.stringify(report));console.log('saved',out,report.rows.length);
}
try{await run()}catch(e){report.error=String(e);await writeFile(out,JSON.stringify(report));throw e}finally{await browser.close();if(server){await server.close();await rm(snapshot,{recursive:true,force:true})}}
