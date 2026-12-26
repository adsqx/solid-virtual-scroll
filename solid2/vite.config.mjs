import { fileURLToPath } from "node:url";
import solid from "@solidjs/vite-plugin";
import { defaultClientConditions, defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  base: "./",
  plugins: [solid()],
  resolve: { conditions: ["solid-2", ...defaultClientConditions] },
  worker: { format: "es", rolldownOptions: { output: { codeSplitting: false } } },
  build: {
    target: "es2022",
    outDir: "dist/solid-2",
    lib: { formats: ["es"], entry: { index: "src/index.ts" }, fileName: (_, name) => name + ".js" },
    rolldownOptions: { external: ["solid-js", "@solidjs/web"] },
  },
});
