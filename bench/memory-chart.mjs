import {writeFile} from 'node:fs/promises';
// Static, reproducible plots from observed measurements; no interpolation between workloads.
export async function writeMemoryChart(stem,r){
 if(!r.memory||!Object.keys(r.memory).length)return;
 const chosen=[
 ['Native',c=>c.mode==='native','#505968'],
 ['Window 8',c=>c.mode==='window'&&c.budget===8&&c.geometry==='main'&&c.worker===0,'#4876ab'],
 ['Window 16',c=>c.mode==='window'&&c.budget===16&&c.geometry==='main'&&c.estimator==='coarse'&&c.worker===0,'#08785f'],
 ['Window 40',c=>c.mode==='window'&&c.budget===40&&c.geometry==='main'&&c.worker===0,'#8a54b7'],
 ['Append 16',c=>c.mode==='append'&&c.budget===16,'#ba4a28'],
 ['Window 16 + 2 workers',c=>c.mode==='window'&&c.budget===16&&c.geometry==='worker'&&c.worker===1,'#a96906'],
 ].flatMap(([label,test,color])=>{const c=r.cases.find(c=>r.memory[c.key]&&test(c));return c?[{label,color,s:r.memory[c.key].samples}]:[]});
 const xml=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const W=920,H=680,pad=75,w=800,h=120;
 const panels=[
 {title:'Connected row wrappers',v:x=>x.mountedRows,log:true,unit:'rows on log scale',top:100},
 {title:'Used JavaScript heap, page + observed worker isolates',v:x=>x.workers.supported?(x.mainIsolate.usedSize+x.workers.usedBytes)/1048576:null,unit:'MiB (no forced GC)',top:292},
 {title:'Chromium process-set proportional memory (PSS)',v:x=>x.chromiumProcesses.pssSamples===x.chromiumProcesses.count?x.chromiumProcesses.pssKiB/1024:null,unit:'MiB, not library-attributed',top:484}
 ];
 const line=(x,y,u,v,stroke,attributes='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+stroke+'" '+attributes+'/>';
 const txt=(x,y,s,size=12,weight=400)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'">'+xml(s)+'</text>';
 let el=txt(30,34,'1,000-row list: memory and retention while reading',24,700)+txt(30,58,'Four samples on the same 96-step forward path. This is a separate, untimed replay, not an average of the timing runs.',14);
 for(const p of panels){
 const all=chosen.flatMap(x=>x.s.map(p.v)).filter(Number.isFinite);if(!all.length)continue;
 const min=p.log?1:0,max=p.log?Math.max(1000,...all):Math.max(1,Math.ceil(Math.max(...all)/(p.top>400?50:5))*(p.top>400?50:5));const X=s=>pad+w*s/96,Y=v=>p.top+h-h*(p.log?Math.log10(Math.max(1,v))/Math.log10(max):(v-min)/(max-min));
 el+=txt(30,p.top-14,p.title+' · '+p.unit,16,650);
 const ticks=p.log?[1,10,100,1000]:[0,max/2,max];
 for(const t of ticks)el+=line(pad,Y(t),pad+w,Y(t),'#ddd')+txt(33,Y(t)+4,Math.round(t));
 for(const st of [0,24,48,96])el+=txt(X(st)-5,p.top+h+17,st);
 for(const set of chosen){const pts=set.s.map(s=>[X(s.step),p.v(s)]).filter(a=>Number.isFinite(a[1])).map(([x,y])=>[x,Y(y)]);
 el+='<polyline fill="none" stroke="'+set.color+'" stroke-width="2.5" points="'+pts.map(x=>x.join(',')).join(' ')+'"/>';for(const [x,y] of pts)el+='<circle cx="'+x+'" cy="'+y+'" r="3" fill="'+set.color+'"/>';}
 }
 let x=30;for(const set of chosen){el+=line(x,654,x+18,654,set.color,'stroke-width="3"')+txt(x+24,659,set.label);x+=45+set.label.length*7}
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-labelledby="title desc"><title id="title">Memory and mounted row measurements</title><desc id="desc">Native, bounded 8/16/40 rows, append-only and two-worker configurations along the same scroll trace; raw values available in the results.</desc><rect width="100%" height="100%" fill="#fff"/><g fill="#243040" font-family="system-ui,sans-serif">'+el+'</g></svg>';
 await writeFile(stem+'-memory.svg',svg);
}
