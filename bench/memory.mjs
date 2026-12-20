import {readFile} from 'node:fs/promises';
// Only read metrics for child processes reported by this *owned benchmark Chromium*.
async function processMemory(browserCDP){
 try{
 const infos=(await browserCDP.send('SystemInfo.getProcessInfo')).processInfo;
 const byType={},known=[];let rssReads=0,pssReads=0;
 for(const p of infos){if(!Number.isInteger(p.id)||p.id<=0)continue;
  const r={type:p.type,cpuSec:p.cpuTime};
  try{const roll=await readFile('/proc/'+p.id+'/smaps_rollup','utf8');
     const rss=roll.match(/^Rss:\s+(\d+) kB/m),pss=roll.match(/^Pss:\s+(\d+) kB/m);
     if(rss)r.rssKiB=+rss[1];if(pss)r.pssKiB=+pss[1];
  }catch{try{const status=await readFile('/proc/'+p.id+'/status','utf8'),rss=status.match(/^VmRSS:\s+(\d+) kB/m);if(rss)r.rssKiB=+rss[1]}catch{}}
  const bucket=byType[p.type]??={count:0,cpuSec:0,rssKiB:0,pssKiB:0,rssReads:0,pssReads:0};
  bucket.count++;bucket.cpuSec+=r.cpuSec||0;
  if(r.rssKiB!=null){bucket.rssKiB+=r.rssKiB;bucket.rssReads++;rssReads++}
  if(r.pssKiB!=null){bucket.pssKiB+=r.pssKiB;bucket.pssReads++;pssReads++}
  known.push(r);
 }
 return {count:known.length,rssSamples:rssReads,pssSamples:pssReads,rssKiB:rssReads?known.reduce((n,r)=>n+(r.rssKiB||0),0):null,pssKiB:pssReads?known.reduce((n,r)=>n+(r.pssKiB||0),0):null,byType};
 }catch(e){return {unsupported:true,error:String(e).split('\n')[0]}}
}
async function workerHeaps(bcdp,origin){let targetList;
 try{targetList=(await bcdp.send('Target.getTargets')).targetInfos.filter(t=>t.type==='worker'&&(t.url.startsWith(origin+'/')||t.url.startsWith('blob:'+origin+'/')))}
 catch(e){return {supported:false,reason:String(e).split('\n')[0]}}
 const rows=[];
 for(const t of targetList){let sessionId,callback,timer;
 const asset=t.url.includes('/assets/')?t.url.split('/').pop():'inline or blob worker';
 try{
 ({sessionId}=await bcdp.send('Target.attachToTarget',{targetId:t.targetId,flatten:false}));
 const response=new Promise((yes,no)=>{callback=e=>{if(e.sessionId!==sessionId)return;try{const m=JSON.parse(e.message);if(m.id===91){m.error?no(Error(m.error.message)):yes(m.result)}}catch(err){no(err)}};bcdp.on('Target.receivedMessageFromTarget',callback);timer=setTimeout(()=>no(Error('Worker heap request timed out')),750)});
 const [,heap]=await Promise.all([bcdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id:91,method:'Runtime.getHeapUsage'})}),response]);
 rows.push({asset,...heap});
 }catch(e){rows.push({asset,reason:String(e).split('\n')[0]})}
 finally{clearTimeout(timer);if(callback)bcdp.off('Target.receivedMessageFromTarget',callback);if(sessionId)await bcdp.send('Target.detachFromTarget',{sessionId}).catch(()=>{})}
 }
 return {supported:rows.every(r=>Number.isFinite(r.usedSize)),targetCount:targetList.length,isolates:rows,usedBytes:rows.every(r=>Number.isFinite(r.usedSize))?rows.reduce((s,r)=>s+r.usedSize,0):null};
}
export async function profileMemory(bcdp,cdp,page){
 const samples=[];let prev=0;const origin=new URL(page.url()).origin;
 for(const step of [0,24,48,96]){
 const geometry=await page.evaluate(async ({prev,step})=>{
  const e=document.getElementById('viewport');
  for(let i=prev+1;i<=step;i++){e.scrollTop=i*234;await new Promise(r=>requestAnimationFrame(r))}
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const list=e.querySelectorAll('[data-vrow]');const els=()=>[...list].reduce((n,row)=>n+1+row.getElementsByTagName('*').length,0);
  return {scrollTop:e.scrollTop,extent:e.scrollHeight-e.clientHeight,mountedRows:list.length,rowElementCount:els(),documentElements:document.getElementsByTagName('*').length,stats:window.lab?.stats?.()??null};
 },{prev,step});
 const heap=await cdp.send('Runtime.getHeapUsage');
 const workers=await workerHeaps(bcdp,origin);
 const chromiumProcesses=await processMemory(bcdp);
 samples.push({step,...geometry,mainIsolate:heap,workers,chromiumProcesses});
 prev=step;
 }
 return {protocol:'Fresh navigation. 96 sequential native scrollTop writes, 234 CSS px per rAF; samples at 0/24/48/96 frames with two settling frames. No collection forced. PSS/RSS covers only enumerated renderer/browser/helpers with readable /proc counters; RSS sum may double-count shared pages. CPU seconds are cumulative process usage, not isolated scroll CPU.',samples};
}
