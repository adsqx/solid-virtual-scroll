// Fixed, production-built adapters. No development server, cache disabled tricks, or mocks.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile, readdir, stat } from "node:fs/promises";
import { dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { costTrace } from "../trace.mjs";
import { profileMemory } from "../memory.mjs";
const root = dirname(fileURLToPath(import.meta.url)),
  build = resolve(root, "build");
const resultFile = resolve(process.argv[2] || root + "/results.json");
const names = (process.env.MODES||"own,native,tanstack,virtua").split(","),
  countList = (process.env.COUNTS || "40,80,1000,5000").split(",").map(Number);
const repeats = Number(process.env.REPEATS || 3),
  frames = Number(process.env.FRAMES || 32),
  viewport = { width: 840, height: 720 };
const content = process.env.CONTENT || "mixed",
  seed = 42719;
const files = {};
async function freeze(dir) {
  for (const name of await readdir(build + dir)) {
    const f = dir + "/" + name;
    if ((await stat(build + f)).isDirectory()) await freeze(f);
    else files[f] = await readFile(build + f);
  }
}
await freeze("");
const report = {
  schema: 1,
  started: new Date().toISOString(),
  repeats,
  frames,
  seed,
  content,
  viewport,
  complete: false,
  modes:names,
  host:{cpu:(await import("node:os")).cpus()[0]?.model},
  provenance: JSON.parse(files["/provenance.json"]),
  versions: Object.fromEntries(
    Object.entries(
      JSON.parse(await readFile(root + "/package-lock.json", "utf8")).packages,
    )
      .filter(([k]) => k)
      .map(([k, v]) => [k.replace("node_modules/", ""), v.version]),
  ),
  assets: Object.fromEntries(
    Object.entries(files).map(([k, b]) => [
      k,
      { sha256: createHash("sha256").update(b).digest("hex"), bytes: b.length },
    ]),
  ),
  oracle: {},
  rows: [],
  memory: {},
  trace: {},
  integrity: {},
  earlyInput: [],
};
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".map": "application/json",
};
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname,
    key = path === "/" ? "/index.html" : path;
  if (!files[key]) {
    res.writeHead(404).end();
    return;
  }
  res
    .writeHead(200, {
      "Content-Type": mime[extname(key)] || "application/octet-stream",
      "Cache-Control": key.startsWith("/assets/")
        ? "public,max-age=3600"
        : "no-cache",
    })
    .end(files[key]);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/";
const chrome = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--disable-dev-shm-usage", "--disable-gpu"],
});
const bcdp = await chrome.newBrowserCDPSession();
report.browser = chrome.version();
report.gpuDisabled = true;
const src = (impl, count) =>
  base + "?impl=" + impl + "&count=" + count + "&content=" + content;
let rand = seed;
const random = () =>
  (rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0) / 4294967296;
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function trajectory(max, n, reading = false) {
  if (reading)
    return Array.from({ length: n }, (_, i) =>
      Math.round(
        Math.min(max, Math.floor(n / 2) * 25) *
          (1 - Math.abs((2 * i) / (n - 1) - 1)),
      ),
    );
  const near = Math.min(560, max * 0.3),
    mid = max * 0.51,
    far = max * 0.91,
    k = [
      0,
      near,
      near * 0.22,
      mid,
      Math.min(max, mid + near),
      far,
      Math.min(max, far + near),
      near * 0.4,
      0,
    ];
  return Array.from({ length: n }, (_, i) => {
    const j = (i / (n - 1)) * (k.length - 1),
      l = Math.min(k.length - 2, Math.floor(j));
    return Math.round(k[l] + (k[l + 1] - k[l]) * (j - l));
  });
}
function cpuDelta(a, b) {
  if (!a || !b) return null;
  const p = new Map(a.processInfo.map((x) => [x.id, x]));
  const totals = {};
  let changed = 0;
  for (const x of b.processInfo) {
    const prev = p.get(x.id);
    if (!prev) {
      changed++;
      continue;
    }
    const diff = x.cpuTime - prev.cpuTime;
    if (Number.isFinite(diff))
      totals[x.type] = (totals[x.type] || 0) + diff * 1000;
  }
  return {
    ms: totals,
    changedProcessCount:
      changed +
      a.processInfo.filter((x) => !b.processInfo.some((y) => x.id === y.id))
        .length,
  };
}
function dMetrics(before, after) {
  const m = (x) =>
      Object.fromEntries(x.metrics.map(({ name, value }) => [name, value])),
    a = m(before),
    b = m(after);
  return Object.fromEntries(
    [
      "TaskDuration",
      "ScriptDuration",
      "LayoutDuration",
      "RecalcStyleDuration",
      "LayoutCount",
      "RecalcStyleCount",
    ].map((k) => [k, (b[k] - a[k]) * (k.endsWith("Duration") ? 1000 : 1)]),
  );
}
const pcpu = () => bcdp.send("SystemInfo.getProcessInfo").catch(() => null);
function setup() {
  window.benchTasks = [];
  if (PerformanceObserver.supportedEntryTypes.includes("longtask"))
    new PerformanceObserver((l) => {
      for (const t of l.getEntries())
        window.benchTasks.push([t.startTime, t.duration]);
    }).observe({ type: "longtask", buffered: true });
  document.addEventListener("DOMContentLoaded",()=>requestAnimationFrame(function test(){
    const view=document.querySelector("#viewport");
    const row=view?.querySelector('[data-vrow][data-index="0"]');
    if(!window.firstVisibleRow&&row&&row.textContent.startsWith("0001")){
      const a=row.getBoundingClientRect(),b=view.getBoundingClientRect();
      if(a.width>0&&a.height>0&&a.bottom>b.top&&a.top<b.bottom){
        window.firstVisibleRow=performance.now();
        if(new URLSearchParams(location.search).has("early")){
          const begin=performance.now(),readyBefore=!!window.lab?.ready;
          view.scrollTop=180;
          requestAnimationFrame(()=>requestAnimationFrame(()=>{
            const vr=view.getBoundingClientRect();
            const top=[...view.querySelectorAll("[data-vrow]")].find(el=>{const r=el.getBoundingClientRect();return r.top<=vr.top+2 && r.bottom>vr.top+2;});
            window.earlyResult={elapsed:performance.now()-begin,readyBefore,readyAtSample:!!window.lab?.ready,scrollTop:view.scrollTop,row:top?Number(top.dataset.index):null};
          }));
        }
        requestAnimationFrame(()=>{window.firstVisibleOpportunity=performance.now()});
      }
    }
    if(!window.readyTs&&window.lab?.ready&&row){
      requestAnimationFrame(()=>{window.readyTs=performance.now()});
    }
    if(!window.firstVisibleOpportunity||!window.readyTs)requestAnimationFrame(test);
  }),{once:true});

}
async function go(page, impl, n) {
  await page.goto(src(impl, n), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.readyTs > 0 && window.firstVisibleOpportunity > 0, {}, { timeout: 10000 });
  return page.evaluate(() => ({
    readyMs: window.readyTs,
    firstVisibleMs: window.firstVisibleRow,
    firstVisibleOpportunityMs: window.firstVisibleOpportunity,
    fcp:
      performance.getEntriesByName("first-contentful-paint")[0]?.startTime ??
      null,
  }));
}
async function replay(page, targets) {
  return page.evaluate(async (targets) => {
    const el = document.querySelector("#viewport"),
      intervals = [];
    let start,
      end,
      last,
      i = 0;
    await new Promise((r) =>
      requestAnimationFrame(function tick(t) {
        if (last != null) intervals.push(t - last);
        else start = performance.now();
        last = t;
        if (i < targets.length) {
          el.scrollTop = targets[i++];
          requestAnimationFrame(tick);
        } else {
          end = performance.now();
          r();
        }
      }),
    );
    return { start, end, intervals };
  }, targets);
}
async function inspect(page, targets,oracle) {
  return page.evaluate(async ({ts,oracle}) => {
    const v = document.querySelector("#viewport"),
      counts = [],
      blank = [],
      hashErr = [];
    let maxClamp = 0,
      settledBlank = 0,
      compared=0,exactPixelRow=0,indexAbsSum=0,maxIndexDeviation=0,requestedPixel=0;
    const expected=(pixel)=>{
      let low=0,high=oracle.bottoms.length;
      while(low<high){const mid=(low+high)>>>1;if(oracle.bottoms[mid]<=pixel)low=mid+1;else high=mid;}
      return Math.min(oracle.bottoms.length-1,low);
    };
    const vr = v.getBoundingClientRect(),
      at = [0.04, 0.5, 0.96];
    const take = () => {
      const r = v.querySelectorAll("[data-vrow]"),
        x = vr.left + Math.min(50, v.clientWidth / 2);
      // Some scroll engines intentionally disable hit testing during motion.
      // Test actual row geometry/visibility; pointer-events:none is not a blank frame.
      const hits=at.map(f=>vr.top+f*v.clientHeight).map(y=>({y,seen:false,idx:-1}));
      for(const row of r){
        const rect=row.getBoundingClientRect();
        if(rect.bottom<=vr.top||rect.top>=vr.bottom||rect.left>x||rect.right<=x)continue;
        const css=getComputedStyle(row);
        if(css.visibility!=="visible"||css.display==="none"||css.opacity==="0")continue;
        for(const h of hits)if(h.y>=rect.top&&h.y<rect.bottom){h.seen=true;h.idx=Number(row.dataset.index);}
      }
      for(const h of hits)if(h.seen){
        const nativeIndex=expected(Math.min(oracle.extent,requestedPixel)+h.y-vr.top);
        const delta=Math.abs(h.idx-nativeIndex);compared++;exactPixelRow+=Number(delta===0);indexAbsSum+=delta;maxIndexDeviation=Math.max(maxIndexDeviation,delta);
      }
      const missing=hits.filter(h=>!h.seen).length;
      counts.push(r.length);
      blank.push(missing);
      for (const row of r) {
        if (
          row.textContent.slice(0, 4) !==
          String(Number(row.dataset.index) + 1).padStart(4, "0")
        )
          hashErr.push(row.dataset.index);
      }
      return missing;
    };
    for (const t of ts) {
      requestedPixel=t;v.scrollTop = t;
      maxClamp = Math.max(maxClamp, Math.abs(v.scrollTop - t));
      await new Promise((r) => requestAnimationFrame(r));
      take();
    }
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
    settledBlank = take();
    for(let i=0;i<5;i++){v.scrollTop=v.scrollHeight;await new Promise(r=>requestAnimationFrame(r));}
    const bottom=v.getBoundingClientRect().bottom;
    const last=[...v.querySelectorAll("[data-vrow]")].findLast(row=>{const b=row.getBoundingClientRect();return b.top<bottom&&b.bottom>bottom-v.clientHeight;});
    return {
      compared,exactPixelRow,indexAbsSum,maxIndexDeviation,
      endIndex:last?Number(last.dataset.index):null,endExpected:oracle.bottoms.length-1,

      frames: blank.length,
      minRows: Math.min(...counts),
      peakRows: Math.max(...counts),
      missingSamplePoints: blank.reduce((a, b) => a + b, 0),
      framesWithAnyMissing: blank.filter(Boolean).length,
      settledBlank,
      maxClamp,
      indexTextMismatches: hashErr.length,
    };
  }, {ts:targets,oracle});
}
async function save() {
  await mkdir(dirname(resultFile), { recursive: true });
  await writeFile(resultFile, JSON.stringify(report));
}
try {
  for (const n of countList) {
    const ctx = await chrome.newContext({ viewport });
    await ctx.addInitScript(setup);
    const p = await ctx.newPage();
    await go(p, "native", n);
    report.oracle[n] = await p.evaluate(() => {
      const e = document.querySelector("#viewport"),
        rr = [...e.querySelectorAll("[data-vrow]")];
      return {
        extent: e.scrollHeight - e.clientHeight,
        bottoms:rr.map(n=>n.getBoundingClientRect().bottom-e.getBoundingClientRect().top),
        width: e.clientWidth,
        height: e.clientHeight,
        rows: rr.length,
        first: rr[0].textContent,
        last: rr.at(-1).textContent,
        heights: rr.slice(0, 4).map((n) => n.getBoundingClientRect().height),
        css: getComputedStyle(rr[0].firstElementChild).font,
      };
    });
    if (report.oracle[n].rows !== n)
      throw Error("Native fixture did not render all records");
    await ctx.close();
  }
  const balanced=process.env.BALANCED==="1"?shuffle(countList.flatMap(count=>names.map(impl=>({count,impl})))):null;
  for (let rep = 1; rep <= repeats; rep++) {
    let cases;
    if(balanced){
      const offset=Math.floor((rep-1)/2)%balanced.length;
      cases=[...balanced.slice(offset),...balanced.slice(0,offset)];
      if(rep%2===0)cases.reverse();
    }else{
      cases=shuffle(countList.flatMap(count=>names.map(impl=>({impl,count}))));
    }
    let i = 0;
    for (const { impl, count } of cases) {
      const ctx = await chrome.newContext({ viewport, deviceScaleFactor: 1 });
      try {
        await ctx.addInitScript(setup);
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Performance.enable");
        const oracle = report.oracle[count];
        for (const cache of ["cold", "warm"]) {
          const nav = await go(page, impl, count);
          if (errors.length) throw Error(errors.join(";"));
          const shape = await page.evaluate(() => {
            const v = document.querySelector("#viewport"),
              row = v.querySelector("[data-vrow]");
            return {
              width: v.clientWidth,
              height: v.clientHeight,
              first: row.textContent,
              firstIndex: Number(row.dataset.index),
              firstHeight: row.getBoundingClientRect().height,
              css: getComputedStyle(row.querySelector(".rowtext")).font,
              mounted: v.querySelectorAll("[data-vrow]").length,
            };
          });
          if (
            shape.firstIndex !== 0 ||
            shape.first !== oracle.first ||
            shape.firstHeight !== oracle.heights[0] ||
            shape.width !== oracle.width ||
            shape.height !== oracle.height ||
            shape.css !== oracle.css
          )
            throw Error(
              "Row parity failed " + JSON.stringify({ impl, shape, oracle }),
            );
          await page.waitForTimeout(70);
          for (const workload of rep % 2
            ? ["seek", "read"]
            : ["read", "seek"]) {
            const t = trajectory(oracle.extent, frames, workload === "read");
            const a = await pcpu(),
              m = await cdp.send("Performance.getMetrics");
            const timed = await replay(page, t);
            const m2 = await cdp.send("Performance.getMetrics"),
              b = await pcpu();
            await page.waitForTimeout(35);
            const long = await page.evaluate(
              ({ start, end }) =>
                window.benchTasks.filter(([t, d]) => t < end && t + d > start),
              timed,
            );
            if (errors.length) throw Error(errors.join(";"));
            report.rows.push({
              rep,
              impl,
              count,
              cache,
              workload,
              nav,
              shape,
              frameIntervals: timed.intervals,
              elapsed: timed.end - timed.start,
              cdp: dMetrics(m, m2),
              processCpu: cpuDelta(a, b),
              long,
            });
          }
        }
        if(process.env.EARLY==="1"&&count===countList.at(-1)){
          const early=await ctx.newPage();
          try{
            await early.goto(src(impl,count)+"&early=1",{waitUntil:"domcontentloaded"});
            await early.waitForFunction(()=>window.earlyResult!==undefined);
            report.earlyInput.push({rep,impl,count,...await early.evaluate(()=>window.earlyResult)});
          }finally{await early.close();}
        }
        if (rep === 1) {
          const t = trajectory(oracle.extent, frames),
            key = impl + ":" + count;
          report.integrity[key] = await inspect(page, t, oracle);
          if (
            report.integrity[key].settledBlank ||
            report.integrity[key].indexTextMismatches
          )
            throw Error(
              "Invalid settled viewport " +
                key +
                " " +
                JSON.stringify(report.integrity[key]),
            );
          if (count === (countList.includes(1000) ? 1000 : countList[0])) {
            await go(page, impl, count);
            report.trace[key] = await costTrace(cdp, page, t);
            await go(page, impl, count);
            report.memory[key] = await profileMemory(bcdp, cdp, page);
            await cdp.send("HeapProfiler.collectGarbage");
            report.memory[key].postGCMainAtEnd = await cdp.send(
              "Runtime.getHeapUsage",
            );
          }
        }
      } finally {
        await ctx.close();
      }
      i++;
      if (i % 4 === 0 || i === cases.length) {
        await save();
        console.log("peer rep", rep, "configuration", i, "/", cases.length);
      }
    }
  }
  report.complete = true;
  report.finished = new Date().toISOString();
  await save();
} catch (e) {
  report.error = String(e);
  await save();
  throw e;
} finally {
  await chrome.close();
  await new Promise((r) => server.close(r));
}
