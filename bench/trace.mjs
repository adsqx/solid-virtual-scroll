// A SECOND, untimed replay: tracing itself is not part of the scroll timing benchmark.
export async function costTrace(cdp,page,targets) {
 const events=[];const append=({value})=>events.push(...value);cdp.on('Tracing.dataCollected',append);
 try{
 await cdp.send('Tracing.start',{categories:'toplevel,devtools.timeline,blink.user_timing,cc',options:'record-until-full',transferMode:'ReportEvents'});
 await page.evaluate(async targets=>{
  const e=document.getElementById('viewport');
  await new Promise(resolve=>{let i=0;function tick(){if(i===0)performance.mark('lab.trace.begin');if(i>=targets.length){performance.mark('lab.trace.end');resolve();return}e.scrollTop=targets[i++];requestAnimationFrame(tick)}requestAnimationFrame(tick)});
 },targets);
 const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');await done;
 const begin=events.find(e=>e.name==='lab.trace.begin')?.ts,end=events.find(e=>e.name==='lab.trace.end')?.ts;
 if(!(begin<end))return {supported:false,reason:'Trace did not expose user-timing boundaries'};
 const threads=new Map(events.filter(e=>e.name==='thread_name'&&e.ph==='M').map(e=>[e.pid+':'+e.tid,e.args.name]));
 const group={},matched={};
 function account(label,e){const a=Math.max(begin,e.ts),b=Math.min(end,e.ts+e.dur);if(!(a<b))return;
  const id=e.pid+':'+e.tid; const map=group[label]??=new Map; const arr=map.get(id)??[];arr.push([a,b]);map.set(id,arr);(matched[label]??=new Set).add(threads.get(id)??'unlabeled');
 }
 for(const e of events){if(e.ph!=='X'||!Number.isFinite(e.dur))continue;
  if(['Paint','RasterTask','CompositeLayers','Layout','UpdateLayoutTree'].includes(e.name))account(e.name,e);
  const name=threads.get(e.pid+':'+e.tid)||'';
  if(/dedicatedworker|workerthread|dedicated.worker/i.test(name)&&/RunTask$/.test(e.name))account('WorkerRunTask',e);
 }
 const ms={};
 for(const [k,map] of Object.entries(group)){let total=0;for(const arcs of map.values()){arcs.sort((a,b)=>a[0]-b[0]);let lo=-1,hi=-1;for(const [a,b] of arcs){if(a>hi){if(hi>=0)total+=hi-lo;lo=a;hi=b}else hi=Math.max(hi,b)}if(hi>=0)total+=hi-lo}ms[k]=+(total/1000).toFixed(3)}
 return {supported:true,windowMs:(end-begin)/1000,measuredDurationsMs:ms,matchedThreads:Object.fromEntries(Object.entries(matched).map(([k,s])=>[k,[...s]])),note:'Union of duration events per named metric and thread in the marked window. Wall durations, not OS CPU or GPU time. Absent trace event = unavailable, not zero.'};
 }finally{cdp.off('Tracing.dataCollected',append)}
}
