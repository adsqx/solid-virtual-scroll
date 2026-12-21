# Same-node row placement comparison

One native viewport, identical Solid <For> and row subtree, one data fixture, coarse/main, 1,000 mixed-height rows, 40 mounted per virtual arm, 32 identical offsets. The full-DOM control retained 1,000 rows. Desktop Chromium and a 390×844 emulated phone; no physical phone or guaranteed GPU promotion. Raw cold/warm samples, DOM census, layout/paint events and memory snapshots accompany the broad comparison. The finalists replay uses a second seed, five blocks, no profiling in timed frames.

Warm medians: rAF p95 (ms) / renderer main TaskDuration (ms) / intervals >25ms. No CPU percentages, no p-value, no extrapolated universal win.

## comparison

| mode / placement | desktop | mobile emulation |
|---|---:|---:|
| native / spacer | 16.7 / 221 / 0 | 83.3 / 407 / 6 |
| window / spacer | 16.8 / 365 / 1 | 66.6 / 554 / 7 |
| window / transform | 33.4 / 589 / 4 | 16.7 / 225 / 0 |
| window / row-top | 16.8 / 280 / 1 | 16.8 / 294 / 1 |
| window / block | 33.4 / 326 / 3 | 16.8 / 334 / 1 |
| window / block-y | 66.6 / 431 / 5 | 33.4 / 414 / 5 |
| window / block-top | 16.8 / 359 / 1 | 50.0 / 454 / 7 |
| window / block-translate | 16.8 / 248 / 0 | 33.4 / 288 / 3 |

Raw: [desktop](placement-comparison-desktop.json.gz), [mobile emulation](placement-comparison-mobile.json.gz).

## finalists

| mode / placement | desktop | mobile emulation |
|---|---:|---:|
| window / spacer | 16.7 / 166 / 0 | 16.8 / 279 / 1 |
| window / row-top | 16.8 / 192 / 0 | 33.2 / 299 / 2 |
| window / block-translate | 16.8 / 234 / 1 | 33.4 / 386 / 4 |

Raw: [desktop](placement-finalists-desktop.json.gz), [mobile emulation](placement-finalists-mobile.json.gz).

Historical three-arm figures used a different build and/or shorter input sequence; read them separately, not as pooled repetitions. Choosing one placement does not change window vs append retention, main/worker calculation, or the dynamic DOM-height oracle.

## Release decision

Ship **one normal-flow spacer renderer**. In the first seven-positioning-arm sweep, per-row absolute top stood out on both viewports. In the larger five-block confirmation it did not retain that edge: spacers had desktop p95 16.7 vs 16.8 ms and main-thread duration 166 vs 192 ms, and emulated mobile p95 16.8 vs 33.2 ms and main-thread duration 279 vs 299 ms. The shared block's individual CSS translate measured 234/386 ms main-thread duration respectively. Sample spreads are large; this is a conservative default with accessibility/editorial benefits and a previously supported, unchanged API, not a guarantee of higher performance everywhere. No transforms are applied to rows or windows in the shipped component. Individual experiment code lives outside the distributed package.
