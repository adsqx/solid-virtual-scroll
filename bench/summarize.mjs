import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {writeMemoryChart} from './memory-chart.mjs';
const filename=process.argv[2];if(!filename)throw Error('node bench/summarize.mjs bench/results/standard.json');
const bytes=await readFile(filename);const r=JSON.parse(filename.endsWith('.gz')?gunzipSync(bytes):bytes);const rows=r.rows;
const byKey=new Map(r.cases.map(c=>[c.key,c]));
const q=(xs,f=.5)=>{const a=xs.filter(Number.isFinite).sort((a,b)=>a-b); if(!a.length)return null;const p=f*(a.length-1),k=Math.floor(p);return a[k]+(a[k+1]-a[k]||0)*(p-k)};
const fmt=(x,d=1)=>Number.isFinite(x)?x.toFixed(d):'—';
const find=(f)=>r.cases.filter(f);
const bare=c=>c.placement==='spacer'&&c.estimator==='coarse'&&c.worker===0;
const canonical=c=>bare(c)&&c.budget===16&&(c.geometry??'main')==='main';
const sets=[];const map=new Map();
for(const c of r.cases)for(const cache of ['cold','warm']){
 const a=rows.filter(x=>x.key===c.key&&x.cache===cache);if(!a.length)continue;
 const native=r.cases.find(b=>b.mode==='native'&&b.content===c.content&&b.count===c.count);
 const paired=a.map(x=>[x,rows.find(y=>y.rep===x.rep&&y.key===native.key&&y.cache===cache)]).filter(x=>x[1]);
 const diffs=paired.map(([v,n])=>v.cdp.TaskDuration-n.cdp.TaskDuration);
 const obj={...c,cache,n:a.length,readyMs:q(a.map(v=>v.start.readyMs)),firstRowsMs:q(a.map(v=>v.start.firstRowsMs)),navTaskMs:q(a.map(v=>v.navCDP?.TaskDuration).filter(v=>v>=0)),frameP95:q(a.map(v=>v.frameP95)),frameP50:q(a.map(v=>v.frameP50)),frameWorstMax:Math.max(...a.map(v=>v.frameMax)),over25Pct:100*a.reduce((s,v)=>s+v.over25,0)/(a.length*r.frames),longTaskEvents:a.reduce((s,v)=>s+v.steadyLong.length,0),taskMs:q(a.map(v=>v.cdp.TaskDuration)),layoutMs:q(a.map(v=>v.cdp.LayoutDuration)),scriptMs:q(a.map(v=>v.cdp.ScriptDuration)),styleMs:q(a.map(v=>v.cdp.RecalcStyleDuration)),medianPairedTaskDeltaMs:q(diffs),minPairedTaskDeltaMs:Math.min(...diffs),maxPairedTaskDeltaMs:Math.max(...diffs),pairedLowerCount:diffs.filter(d=>d<0).length,pairedCount:diffs.length,observedPeakRows:r.census?.[c.key]?.sampledPeakRows??null,meanAbsErrorPx:q(a.map(v=>v.finish.stats.estimatedErrorAbsSum/v.finish.stats.estimatedErrorCount)),workerBatches:q(a.map(v=>v.finish.stats.workerBatches)),workerRequestCount:q(a.map(v=>v.workerRequests.length)),heapUsedStartMiB:q(a.map(v=>v.heapStart/1048576)),heapUsedEndMiB:q(a.map(v=>v.heapEnd/1048576)),geometryBatches:q(a.map(v=>v.finish.stats.geometryBatches)),geometryHits:q(a.map(v=>v.finish.stats.geometryHits)),geometryFallbacks:q(a.map(v=>v.finish.stats.geometryFallbacks)),geometryMs:q(a.map(v=>v.finish.stats.geometryMs)),maxClampedPx:r.census?.[c.key]?.maxTargetDiff??null};
 sets.push(obj);map.set(c.key+'/'+cache,obj);
}
const stem=filename.replace(/\.json(?:\.gz)?$/,'');const asCSV=v=>typeof v==='number'?+(v.toFixed(3)):v;
const keys=Object.keys(sets[0]??{});await writeFile(stem+'.csv',[keys.join(','),...sets.map(s=>keys.map(k=>asCSV(s[k])??'').join(','))].join('\n')+'\n');
const table=(heads,lines)=>['| '+heads.join(' | ')+' |','|'+heads.map(()=>'---').join('|')+'|',...lines.map(line=>'| '+line.join(' | ')+' |')].join('\n');
const filter=(f,cache='warm')=>sets.filter(s=>s.cache===cache&&f(s));
const get=(s,cache)=>map.get(s.key+'/'+cache);
const tab=(xs)=>table(['N','Mode / budget','Ready cold / warm (ms)','Main task (ms)','p95 frame (ms)','>25 ms (%)','Peak rows'],xs.map(d=>[d.count,d.mode+(d.mode==='native'?'':' / '+d.budget),fmt(get(d,'cold')?.readyMs)+' / '+fmt(d.readyMs),fmt(d.taskMs),fmt(d.frameP95),fmt(d.over25Pct),d.observedPeakRows??'—']));
const pr=filter(c=>c.content==='mixed'&&canonical(c)&&['window','native'].includes(c.mode)).sort((a,b)=>a.count-b.count||a.mode.localeCompare(b.mode));
const bu=filter(c=>c.content==='mixed'&&bare(c)&&(c.geometry??'main')==='main'&&c.mode==='window').sort((a,b)=>a.count-b.count||a.budget-b.budget);
const pf=filter(c=>c.content==='mixed'&&[80,1000].includes(c.count)&&c.budget===16&&c.mode!=='native').sort((a,b)=>a.count-b.count||a.mode.localeCompare(b.mode)||a.placement.localeCompare(b.placement)||a.estimator.localeCompare(b.estimator)||a.worker-b.worker);
const status=r.complete?'Completed':'Partial — not the whole suite';
const info='Host: '+r.host.platform+' '+r.host.arch+', '+r.host.cpu+'; Chromium '+r.browser+', headless, GPU disabled; viewport '+r.viewport.width+' × '+r.viewport.height+' (scrollport height from fixtures: '+[...new Set(Object.values(r.oracle).map(x=>x.viewHeight))].join('/')+' px); '+r.frames+' rAF-paced steps per timed trace, '+r.rounds+' order-randomized block(s), seed '+r.seed+'.';
const recommendation=pr.filter(s=>s.mode==='window').map(s=>{
 const n=pr.find(o=>o.count===s.count&&o.mode==='native');
 if(!n)return '';
 return '| '+s.count+' | '+fmt(n.firstRowsMs-s.firstRowsMs)+' | '+fmt(n.readyMs-s.readyMs)+' | '+fmt(s.medianPairedTaskDeltaMs)+' ['+fmt(s.minPairedTaskDeltaMs)+', '+fmt(s.maxPairedTaskDeltaMs)+']'+' | '+s.pairedLowerCount+'/'+s.pairedCount+' | '+fmt(s.frameP95-n.frameP95)+' |';
}).filter(Boolean).join('\n');
const advanced=filter(c=>c.content==='mixed'&&c.count===1000&&c.budget===16);
const traceRows=Object.entries(r.traces??{}).map(([k,t])=>[k,...['Paint','RasterTask','Layout','UpdateLayoutTree','CompositeLayers','WorkerRunTask'].map(l=>fmt(t.measuredDurationsMs?.[l],2))]);
const finalNotes=r.tier==='final'?['## Final 1,000-row worker/heap comparison (warm)',table(['Mode','Text','Text worker?','Geometry','Text batches','Geometry batches','Geometry hits','Geometry fallbacks','Heap start / end MiB','Task ms','Frame p95 ms'],advanced.map(s=>[s.mode,s.estimator,s.worker,s.geometry,s.workerBatches,s.geometryBatches??'—',s.geometryHits??'—',s.geometryFallbacks??'—',fmt(s.heapUsedStartMiB)+' / '+fmt(s.heapUsedEndMiB),fmt(s.taskMs),fmt(s.frameP95)])),...(traceRows.length?['## Separate marked trace replays (ms; — = unavailable)',table(['Configuration','Paint','RasterTask','Layout','UpdateLayoutTree','CompositeLayers','Worker RunTask'],traceRows)]:[])]:[];
if(r.memory){
 finalNotes.push('## Sequential reading: actual retention and memory',table(['Configuration','Mounted rows at 0 / 24 / 48 / 96 steps','Main JS heap MiB (start → end)','Worker isolates MiB (start → end)','Process PSS MiB (start → end)','Renderer process CPU ms, instrumented walk'],Object.entries(r.memory).map(([k,v])=>{const a=v.samples[0],z=v.samples.at(-1),pair=f=>fmt(f(a),2)+' → '+fmt(f(z),2);return [k,v.samples.map(s=>s.mountedRows).join(' / '),pair(s=>s.mainIsolate.usedSize/1048576),pair(s=>s.workers.supported?s.workers.usedBytes/1048576:NaN),pair(s=>s.chromiumProcesses.pssSamples===s.chromiumProcesses.count?s.chromiumProcesses.pssKiB/1024:NaN),fmt(1000*((z.chromiumProcesses.byType?.renderer?.cpuSec??NaN)-(a.chromiumProcesses.byType?.renderer?.cpuSec??NaN)),0)]})), '![Actual measured row and memory growth]('+stem.split('/').pop()+'-memory.svg)', 'The browser process is reused: cache and GC history differ between cases. PSS covers the enumerated Chromium process set only; the worker-isolate measurements are direct CDP V8 readings, not a division of overall browser memory. No heap collection was forced. A lower last sample can be a GC, not evidence that the implementation freed a specific buffer. The last column is Chromium SystemInfo cumulative renderer-process CPU delta (includes renderer threads and workers, plus periodic CDP/DOM sampling overhead); do not conflate this 96-step quantity with the main-thread task elapsed in the 32-step timing table. It is not system-wide CPU utilization.');
 await writeMemoryChart(stem,r);
}
const md=['# Browser benchmark: '+r.tier,status+'; '+rows.length+' timed navigations. '+info,
'## Native versus bounded window (mixed content, budget 16, spacer, coarse, no worker)',tab(pr),
'## Paired observations, not a universal cutoff','Positive startup saving means window starts sooner. Negative steady task delta means window uses less main-thread time on the same trace. Differences near the vsync period or normal run-to-run spread are not meaningful speedups.',
'| N | Warm first-rows saving (ms) | Warm settled-ready saving (ms) | Median paired steady task Δ [min,max] (ms) | Lower task in pairs | Δ p95 frame (ms) |\n|---|---|---|---|---|---|\n'+recommendation,
'## Mounted budget sweep (warm, same fixture)',tab(bu),
'## Placement, estimator and retaining rows (warm)',table(['N','Mode','Placement','Estimator','Geometry','Worker requested','Worker batches','Ready ms','Task ms','Layout ms','p95 frame ms','Peak rows','MAE px*'],pf.map(s=>[s.count,s.mode,s.placement,s.estimator,s.geometry??'main',s.worker,s.workerBatches,fmt(s.readyMs),fmt(s.taskMs),fmt(s.layoutMs),fmt(s.frameP95),s.observedPeakRows??'—',fmt(s.meanAbsErrorPx)])),
...finalNotes,
'\* MAE above is against observed rows at ResizeObserver time (a live app can initially use provisional estimates). The independent estimator oracle is more appropriate for measuring text-estimation accuracy alone. The sibling CSV includes both cache conditions, CDP metrics, long task counts, observed worker batches and scroll clamp distance. Raw frames, counters and the exact application entry hash are in the sibling JSON (or compressed JSON). The preliminary matrix also covers short and multilingual content; the final focused matrix uses mixed-height text.',
'Do not infer a 60-fps improvement from equal capped frame times. “Task” includes scripting, rendering and other renderer-main work; it does not sum worker CPU, GPU or memory footprint. Peak counts are live row wrappers from a separate replay, not bytes of memory. Archive timing is a sample from one headless computer, not a guarantee on a phone.'].join('\n\n');
await writeFile(stem+'.md',md+'\n');console.log(stem+'.md');
