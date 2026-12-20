# Plain-text estimator experiment

The production harness uses the exact pinned [Pretext 1.0.0](https://www.npmjs.com/package/@chenglou/pretext/v/1.0.0) dependency, via `prepare` and `layout` ([upstream documentation](https://github.com/chenglou/pretext#api)). Keep Pretext lazy; it is not part of the estimator's initial asset. In this build its optional chunk was 92,773 bytes (39.51 kB gzip as reported by Vite). The optional estimator worker module, excluding that shared lazy chunk, was 1,914 bytes.

## Results

Headless Chromium 158.0.8127.0 on Linux x64; 84 plain-text rows per batch, 18 batches per trial, 5 trials per mode. Controlled HTML row ground truth (no inserts of styled markup). Widths 144, 280, 480 px; Arial at 14 and 18 px; line-height 20 and 27 px respectively; CSS `white-space: pre-wrap` / `overflow-wrap: break-word`. Text fixtures repeat deterministically and include short copy, hard line breaks, long wrapping text, an unbroken token, Chinese, Arabic, Thai, Korean, Polish and stacked emoji. Each content category has 504 measured rows in the representative run. Final wrapped row height in the real component always comes from the DOM, not from these predictions.

| Estimator | Short exact / MAE | Wrapped exact / MAE | Multilingual exact / MAE |
|---|---:|---:|---:|
| Coarse | 100% / 0 px | 62.9% / 22.50 px | 16.7% / 50.00 px |
| Canvas `measureText` | 100% / 0 px | 86.5% / 19.33 px | 97.2% / 0.75 px |
| Pretext | 100% / 0 px | 100% / 0 px | 100% / 0 px |

MAE is mean absolute height error. The tested worker and main-thread implementations returned identical errors under this environment; the harness checks they actually took the requested code path. Identical results are not promised on other OS/browser/font combinations.

| Estimator | Main: first / later batch median | Worker: first / later batch median |
|---|---:|---:|
| Coarse | 2.0 / 0.2 ms | 77.9 / 1.1 ms |
| Canvas | 3.5 / 19.6 ms | 87.3 / 27.2 ms |
| Pretext | 318.3 / 13.6 ms | 112.6 / 11.6 ms |

Timing starts after the reference DOM has been measured and removed; it includes estimator import, boot and message latency. First batch is on a new page with short content; later batches include more complex text, so **do not read the table as a same-input speedup after warming**. Raw timings, dimensions, actual mode and errors are in `accuracy.json`. Inspect the spread; cloud scheduling, software rendering and loopback asset delivery do not represent a user's device or public download. Pretext's prepared text analysis and Canvas phrase breaks are compared as implemented, not as theoretical algorithm limits.

Use coarse estimates by default for short/card layouts and let observed heights converge, without giving every consumer an extra chunk or worker startup. Use Pretext when early height estimates for long or multilingual plain text matter. Canvas is an optional dependency-free compromise but its approximate line-break logic produced some large isolated errors on unbroken tokens. The worker helps move expensive computation off the UI thread; profile with real content before enabling it. Web fonts are page-scoped, so the default worker falls back to main when the configured font matches an installed page font face. This cannot tell whether a custom Worker has equivalent font state; callers supplying one own that contract.

Correctness checks exercised in this harness: blocked Worker constructor fell back to main-thread Canvas; canceling an in-flight batch produced `AbortError`; a fresh batch after cancellation succeeded in the Worker and respected the new width.

## Reproduce

From the repository root, after `npm ci`:

```sh
npx vite build --config bench/accuracy.vite.ts
npx vite preview --config bench/accuracy.vite.ts --host 127.0.0.1 --port 4197
# In another terminal, with an installed Chromium:
CHROMIUM=/path/to/chromium node bench/accuracy.mjs http://127.0.0.1:4197
```

This rewrites `bench/accuracy.json`. When running in a shell sandbox with separate network namespaces, use a single shell session for both commands.
