import { readFile, writeFile } from "node:fs/promises";
const [src = "results.json", dest = "RESULTS.md"] = process.argv.slice(2);
const d = JSON.parse(await readFile(src, "utf8"));
if (!d.complete) throw Error("Refusing to summarize incomplete measurements.");
const median = (a) => {
  const s = [...a].sort((a, b) => a - b),
    k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
};
const quant = (a, p) =>
  [...a].sort((a, b) => a - b)[
    Math.min(a.length - 1, Math.ceil(a.length * p) - 1)
  ];
const f = (n, d = 2) =>
  Number.isFinite(n) ? Number(n.toFixed(d)).toString() : "n/a";
const range = (a) =>
  f(median(a)) + " (" + f(Math.min(...a)) + "–" + f(Math.max(...a)) + ")";
const result = [
  "# Same-fixture production scroll comparison",
  "",
  d.browser +
    " · " +
    d.viewport.width +
    "×" +
    d.viewport.height +
    " · " +
    d.content +
    " corpus · " +
    d.repeats +
    " blocks · " +
    d.frames +
    " updates/replay. All units milliseconds unless stated. [Raw JSON, gzip](results.json.gz) includes hashes, every sample, per-process CPU, heaps and untimed traces.",
  "",
];
for (const work of ["read", "seek"]) {
  result.push(
    "## " +
      (work === "read"
        ? "Continuous reading"
        : "Mixed long seeks and reversals"),
    "",
    "Warm-navigation group medians. Parentheses are min–max of independent per-block results, not confidence intervals. rAF Hz is callbacks per second, not displayed frames; p95 is sampled once per update. Renderer CPU is process time, not UI-thread wall duration.",
    "",
    "| Rows | Implementation | Ready ms | rAF Hz | p95 frame interval | Frames >25ms / run | UI task ms | Script / layout / style ms | Renderer CPU ms | Mounted min–peak¹ |",
    "|--:|:--|--:|--:|--:|--:|--:|:--|--:|:--|",
  );
  for (const n of Object.keys(d.oracle).map(Number))
    for (const impl of [...new Set(d.rows.map(row=>row.impl))]) {
      const a = d.rows.filter(
        (r) =>
          r.count === n &&
          r.impl === impl &&
          r.cache === "warm" &&
          r.workload === work,
      );
      const med = (fn) => f(median(a.map(fn)));
      const integ = d.integrity[impl + ":" + n];
      result.push(
        "| " +
          [
            n,
            impl,
            med((r) => r.nav.readyMs),
            med((r) => (r.frameIntervals.length * 1000) / r.elapsed),
            range(a.map((r) => quant(r.frameIntervals, 0.95))),
            med((r) => r.frameIntervals.filter((x) => x > 25).length),
            range(a.map((r) => r.cdp.TaskDuration)),
            ["ScriptDuration", "LayoutDuration", "RecalcStyleDuration"]
              .map((k) => med((r) => r.cdp[k]))
              .join(" / "),
            med((r) => {
              const cpu = r.processCpu?.ms;
              return (
                cpu &&
                Object.entries(cpu)
                  .filter(([k]) => k.toLowerCase() === "renderer")
                  .map(([, v]) => v)
                  .at(0)
              );
            }),
            integ.minRows + "–" + integ.peakRows,
          ].join(" | ") +
          " |",
      );
    }
  result.push(
    "",
    "¹ Measured in a separate mixed-seek replay (same counts for both tables), not forced equal to optimistic overscan settings.",
    "",
  );
}
result.push(
  "## Other costs",
  "",
  "| Impl / rows | Cold ready ms (median) | JS main isolate after GC (MiB)² | Mounted after 0 / 24 / 48 / 96 steps | Last renderer PSS (MiB)³ | Paint / raster traced ms (one replay) |",
  "|:--|--:|--:|:--|--:|:--|",
);
for (const [key, mem] of Object.entries(d.memory)) {
  const [impl, count] = key.split(":"),
    a = d.rows.filter(
      (r) =>
        r.count === +count &&
        r.impl === impl &&
        r.cache === "cold" &&
        r.workload === "read",
    ),
    last = mem.samples.at(-1),
    render = Object.entries(last.chromiumProcesses.byType || {}).find(
      ([k]) => k.toLowerCase() === "renderer",
    )?.[1],
    tr = d.trace[key].measuredDurationsMs || {};
  result.push(
    "| " +
      [
        key,
        f(median(a.map((r) => r.nav.readyMs))),
        f(mem.postGCMainAtEnd.usedSize / 1048576),
        mem.samples.map((s) => s.mountedRows).join(" / "),
        render?.pssReads ? f(render.pssKiB / 1024) : "n/a",
        f(tr.Paint) + " / " + f(tr.RasterTask),
      ].join(" | ") +
      " |",
  );
}
result.push(
  "",
  "² One end-of-traversal snapshot in the *page* V8 isolate, including runtime and array. Not total process memory or bytes due to the component. All compared implementations use the main thread. The parent study separately reports Worker memory.",
  "³ Linux PSS includes engine, DOM, styles, native raster and allocator effects; shared pages are proportionally accounted for. Renderer values only where readable.",
  "",
  "## Fairness and coverage",
  "",
  "All native checks rendered the requested rows. Starting first-row font, text, dimensions and viewport were verified at every navigation. The separate replay samples three points each step; a miss denotes a momentary coverage gap, not confirmed presentation to a display.",
  "",
  "| Impl / rows | Frames with any missed point / probes | Final gaps | Input clamp max px | Wrong row ID/text samples |",
  "|:--|--:|--:|--:|--:|",
);
for (const [k, v] of Object.entries(d.integrity))
  result.push(
    "| " +
      [
        k,
        v.framesWithAnyMissing + " / " + v.frames,
        v.settledBlank,
        f(v.maxClamp, 0),
        v.indexTextMismatches,
      ].join(" | ") +
      " |",
  );
result.push(
  "",
  "See [methodology and exact adapter settings](README.md). Nothing here establishes a universal native-to-virtual break-even or an OS-independent winner.",
);
await writeFile(dest, result.join("\n") + "\n");
