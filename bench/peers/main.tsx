import { render } from "solid-js/web";
import { makeRows } from "virtual:scroll-fixture";
import "../../demo/style.css";
const q = new URLSearchParams(location.search);
const variant = q.get("impl") || "native",
  content = q.get("content") || "mixed",
  count = Math.min(50000, Math.max(1, Number(q.get("count")) || 1000));
const rows = makeRows(count, content);
let stats = () => ({});
const lab = ((window as any).lab = { ready: false, stats: () => stats() });
const ready = (fn = () => ({})) => {
  stats = fn;
  lab.ready = true;
};
const app = await (
  {
    native: () => import("./native"),
    own: () => import("./own"),
    "after-paint": () => import("./after-paint"),
    "no-text": () => import("./no-text"),
    previous: () => import("./previous"),
    v3: () => import("./experimental-v3"),
    auto: () => import("./auto"),
    tanstack: () => import("./tanstack"),
    virtua: () => import("./virtua-adapter"),
  }[variant] ||
  (() => {
    throw Error("Unexpected implementation");
  })
)();
render(() => app.renderList(rows, ready), document.getElementById("app")!);
