// Separate instrumented replay: do not use patched timings as frame benchmarks.
import {preview} from 'vite';
import {chromium} from 'playwright-core';
import {writeFile} from 'node:fs/promises';
const server=await preview({configFile:false,logLevel:'error',build:{outDir:'demo-dist'},preview:{host:'127.0.0.1',port:0}}), base='http://127.0.0.1:'+server.httpServer.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox','--disable-dev-shm-usage']});
const report={schema:1,browser:browser.version(),note:'Inclusive wall time per instrumented DOM API (not additive). ResizeObserver callback includes user JS, not browser measurement. Untimed census separates list changes from page startup. No physical mobile device.',samples:[]};
try{
for(const phone of [false,true])for(const layout of ['native','spacer','block','transform']){
 const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:800},isMobile:phone,hasTouch:phone});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await ctx.addInitScript(()=>{let data={};const tap=(name,fn)=>function(...args){const s=performance.now();try{return Reflect.apply(fn,this,args);}finally{const d=data[name]??=[0,0];d[0]++;d[1]+=performance.now()-s;}};
  for(const n of ['insertBefore','appendChild','removeChild','replaceChild','cloneNode'])Node.prototype[n]=tap(n,Node.prototype[n]);
  Document.prototype.importNode=tap('importNode',Document.prototype.importNode);
  const RO=window.ResizeObserver;window.ResizeObserver=class extends RO{constructor(cb){super(tap('resizeObserverCallback',cb));}};
  window.readStages=()=>{const snapshot=data;data={};return snapshot;};
 });
 await page.goto(base+'/?count=1000&content=mixed&budget=40&mode='+(layout==='native'?'native':'window')+'&placement='+layout);
 await page.waitForFunction(()=>window.lab?.ready);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const startup=await page.evaluate(()=>window.readStages());
 const scroll=await page.evaluate(async()=>{const e=document.getElementById('viewport'),f=()=>new Promise(r=>requestAnimationFrame(r));for(const y of [0,320,640,3600,11000,26000,6000,100,0]){e.scrollTop=y;await f();await f();}return {dom:window.readStages(),stats:window.lab.stats(),mounted:e.querySelectorAll('[data-vrow]').length};});
 report.samples.push({layout,phone,startup,scroll,errors});await ctx.close();if(errors.length)throw Error(errors.join(','));
}
}finally{await browser.close();await server.close();}
await writeFile(process.argv[2]??'bench/results/stages-dom.json',JSON.stringify(report,null,2)+'\n');
