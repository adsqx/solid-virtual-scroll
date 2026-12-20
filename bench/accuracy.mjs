import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined, args:['--no-sandbox']});
const baseURL = process.argv[2] || 'http://127.0.0.1:4197';
try {
  const cases = [];
  let workerCount = 0;
  for (const kind of ['coarse','canvas','pretext']) for (const worker of [false,true]) {
    const trials = [];
    for (let trial = 0; trial < 5; trial++) {
      const page = await browser.newPage();
      await page.goto(baseURL + '/bench/accuracy.html');
      await page.waitForFunction(() => window.estimateBatch);
      trials.push(await page.evaluate(async ({kind,worker}) => {
        const families = {
          short:['BTC/USDT ticks up 0.39%', 'Rynek otwarty', 'Volume: 160k', 'Empty position', '', 'A single line\n', 'One heading\n\nOne paragraph'],
          wrapped:['A row whose contents wrap at smaller viewport widths, preserving scroll position instead of teleporting the visible results.', 
            'WWW and …... skinny glyphs and tabulated figures. Several spaces here:      varying width.', 'unbroken-expense-trajectory-'.repeat(7), 'A very short phrase followed by a very long   \t      margin.', 'Chat resumed.\nOrders filled\n2026-12-20'].map(x=>x.repeat(2)),
          multilingual:['春天到了。这个滚动演示包括多语言字符。'.repeat(5), 'بدأت الرحلة ويظهر النص العربي مع English 2026 🚀 من أكثر من اتجاه. '.repeat(3), 'การทดลองความสูงพร้อมอักษรภาษาไทยโดยไม่ต้องเว้นวรรค'.repeat(4), '🧑🏽‍🚀🚩🇵🇱🏳️‍🌈👨‍👩‍👧‍👦⚙️'.repeat(8), '한국어와 English 섞여 있는 문장 줄 바꿈입니다.'.repeat(5), 'Pchnąć w tę łódź jeża lub ośm skrzyń fig.'.repeat(5)]
        };
        const fixtures = [];
        for (const width of [144,280,480]) for (const [font,lineHeight] of [['14px Arial, sans-serif',20],['18px Arial, sans-serif',27]]) for (const [content,examples] of Object.entries(families)) {
          const texts = Array.from({length:84}, (_,i)=>examples[i%examples.length]);
          fixtures.push({ content, texts, font, lineHeight, width });
        }
        const ctrl = new AbortController();
        const results = [];
        for (const f of fixtures) {
          const padding = 16;
          const elements = f.texts.map(text => {
            const row = document.createElement('div');
            row.style.cssText = 'box-sizing:content-box;white-space:pre-wrap;overflow-wrap:break-word;min-height:'+f.lineHeight+'px;padding:8px 0;width:'+f.width+'px;font:'+f.font+';line-height:'+f.lineHeight+'px;';
            row.textContent = text; 
            document.body.append(row);
            return row;
          });
          const actual = elements.map(el => el.getBoundingClientRect().height);
          elements.forEach(el=>el.remove());
          let use;
          const t = performance.now();
          const est = await window.estimateBatch(f.texts, f.width, {kind,font:f.font,lineHeight:f.lineHeight,padding}, {worker,signal:ctrl.signal,onStats: x=> use=x});
          const ms = performance.now()-t;
          const errors = actual.map((height,i)=>Math.abs(height - est[i]));
          results.push({ content: f.content, width:f.width, font:f.font, lineHeight:f.lineHeight, ms, use,
            n:errors.length, exact:errors.filter(e=>e < .5).length, absolute:errors.reduce((s,n)=>s+n,0), max:Math.max(...errors),
            overBy:est.reduce((s,n,i)=>s+n-actual[i],0) });
        }
        return results;
      }, {kind,worker}));
      await page.close();
    }
    const representative=trials[0];
    const byContent=Object.fromEntries(['short','wrapped','multilingual'].map(name=>{
      const rows=representative.filter(r=>r.content===name);
      const n=rows.reduce((s,r)=>s+r.n,0);
      return [name,{n,exactPct:rows.reduce((s,r)=>s+r.exact,0)*100/n,mae:rows.reduce((s,r)=>s+r.absolute,0)/n,
        bias:rows.reduce((s,r)=>s+r.overBy,0)/n,max:Math.max(...rows.map(r=>r.max))}];
    }));
    const med=arr=>[...arr].sort((a,b)=>a-b)[Math.floor(arr.length/2)];
    const modes=[...new Set(trials.flat().map(r=>r.use?.mode+':'+r.use?.kind+':'+r.use?.fallback))];
    if (worker && modes.includes('worker:'+kind+':false')) workerCount++;
    cases.push({kind,worker,modes, firstBatchMedianMs:med(trials.map(t=>t[0].ms)), warmMedianMs:med(trials.flatMap(t=>t.slice(1).map(r=>r.ms))), byContent,trials});
  }
  if (workerCount !== 3 || !cases[4].modes.includes('main:pretext:false')) throw Error('A requested estimator was not actually executed: '+JSON.stringify(cases.map(({kind,worker,modes})=>({kind,worker,modes}))));
  const page = await browser.newPage();
  await page.goto(baseURL+'/bench/accuracy.html');
  await page.waitForFunction(() => window.estimateBatch);
  const lifecycle = await page.evaluate(async () => {
    const text=['One line','This long string repeats and wraps. '.repeat(14)];
    const font='16px sans-serif', lineHeight=23, padding=16, kind='canvas';
    const ctrl = new AbortController();
    const settings={kind,font,lineHeight,padding};
    const options={worker:true,signal:ctrl.signal};
    let status;
    const fallback=await window.estimateBatch(text,144,settings,{...options,createWorker(){throw Error('blocked by test CSP')},onStats:x=>status=x});
    if (status.mode!=='main' || !status.fallback) throw Error('No CSP constructor fallback');
    const pending=window.estimateBatch(text,144,settings,options);
    ctrl.abort();
    let abort;
    try{await pending}catch(error){abort=error.name}
    if(abort!=='AbortError') throw Error('Expected AbortError');
    const actual=await window.estimateBatch(text,288,settings,{worker:true,signal:new AbortController().signal,onStats:x=>status=x});
    if(status.mode!=='worker' || actual[1]>=fallback[1]) throw Error('Worker not usable after abort / width stale');
    return {fallback,abort,actual,status};
  });
  const result={ browser: browser.version(), system: process.platform+' '+process.arch, note:'First batch is first request on new page; warmed HTTP caches may persist. 5 trials per mode. Repeated deterministic text, 2 fonts/sizes, 3 widths, 84 rows/batch. DOM ground truth: plain text, white-space: pre-wrap, overflow-wrap: break-word, explicit line-height and minimum one line. CSS layout of measurement fixtures excluded from estimator timing. No Worker version measures DOM.', lifecycle, cases };
  const path = new URL('./accuracy.json',import.meta.url);
  await writeFile(path, JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({lifecycle,cases:cases.map(({trials,...rest})=>rest)},null,2));
} finally { await browser.close(); }
