import { defineConfig, transformWithEsbuild } from "vite";
import solid from "vite-plugin-solid";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const file = (s) => readFileSync(new URL(s, import.meta.url), "utf8");
const source = file("../../demo/main.tsx");
const start = source.indexOf("const seed ="),
  end = source.indexOf("const emptyStats", start);
if (
  start < 0 ||
  end <= start ||
  !source.slice(start, end).includes("const rows =")
)
  throw Error("Demo corpus changed; review peer fixture.");
const corpus = source.slice(start, end);
const bytes = file("../../dist/index.js");
export default defineConfig({
  root,
  base: "./",
  plugins: [
    solid(),
    {
      name: "shared-scroll-fixture",
      resolveId(id) {
        if (id === "virtual:scroll-fixture") return "\0" + id;
      },
      async load(id) {
        if (id === "\0virtual:scroll-fixture")
          return (await transformWithEsbuild("export function makeRows(count,content){" + corpus + ";return rows;}", "fixture.ts", {loader:"ts"})).code;
      },
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "provenance.json",
          source: JSON.stringify({
            seedSourceSHA256: createHash("sha256").update(corpus).digest("hex"),
            libraryEntrySHA256: createHash("sha256")
              .update(bytes)
              .digest("hex"),
            rowCssSHA256: createHash("sha256")
              .update(file("../../demo/style.css"))
              .digest("hex"),
          }),
        });
      },
    },
  ],
  resolve: { dedupe: ["solid-js"] },
  worker: { format: "es" },
  build: { target: "es2022", outDir: "build", emptyOutDir: true },
});
