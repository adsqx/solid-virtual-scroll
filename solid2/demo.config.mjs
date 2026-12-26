import { fileURLToPath } from "node:url";
import solid from "@solidjs/vite-plugin";
import { defaultClientConditions, defineConfig } from "vite";

const here = path => fileURLToPath(new URL(path, import.meta.url));
// The demo page on Solid 2, for scripts/smoke.mjs.
export default defineConfig({
  root: here(".."),
  plugins: [solid()],
  resolve: {
    conditions: ["solid-2", ...defaultClientConditions],
    alias: [
      { find: "solid-js/web", replacement: here("node_modules/@solidjs/web/dist/web.js") },
      { find: /^@solidjs\/web$/, replacement: here("node_modules/@solidjs/web/dist/web.js") },
      { find: /^solid-js$/, replacement: here("node_modules/solid-js/dist/solid.js") },
      { find: "solid-js/internal", replacement: here("node_modules/solid-js/dist/internal.js") },
    ],
  },
  worker: { format: "es", rolldownOptions: { output: { codeSplitting: false } } },
  build: { target: "es2022", outDir: "demo-dist" },
});
