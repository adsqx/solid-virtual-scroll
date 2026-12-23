# React chat bubbles with live Markdown

The browser benchmark imports the built React adapter and the sibling Chat Maker
Core renderer. Only the benchmark bundles Chat Maker. The library entry
has no chat dependency.

## Reproduce

Use Node 24, a local Chromium executable and a matching Chat Maker Core checkout.
The timed build used Core commit `9fa0bc7c682584bea5fa36f6a06fb1d42255e749`. Build that checkout first. Run these commands from the virtual list repository.

```sh
npm ci
npm run build
CHAT_CORE_DIR=../chat-maker-core CHROMIUM_PATH=/tmp/chromium node bench/chat.mjs
```

The runner uses loopback HTTP. It prints a summary and writes the raw data,
browser version and bundle hashes to `artifacts/chat.json`. Set `CHAT_OUTPUT`
to choose another path or `REPEATS` to change the number of rounds. Add
`--smoke` for one round at 20 and 500 messages.

## Protocol

- Each profile reuses a warmed production React root. One page renders at
  1280 × 800. The second uses a 390 × 844 touch viewport and CDP 4× CPU
  throttling on the same host. The scroll area is 68vh. Mobile emulation cannot
  establish performance on a physical phone.
- Seeded, shuffled rounds compare a complete React map, a window with two
  overscan rows per side and a window targeting 40 rows. At 500 messages two
  extra runs use the small window with a geometry worker or append retention.
  All windows start with a 138 px height hint and measure mounted rows.
- Every bubble uses the same Core `FieldRenderer`, multilingual text, lists,
  inline formatting, code and tables. Mount time includes the synchronous
  React commit, Markdown and first forced layout. Bundle loading and data
  generation precede timing. The raw `readyMs` also waits two animation frames.
- Seek task time is the CDP renderer `TaskDuration` delta over seven jumps to
  the same logical rows (1, 3, 5, 48%, last, 0, 63%). Two animation frames
  follow each jump. This excludes separate worker CPU and does not measure
  continuous wheel scrolling.
- Token time covers 32 synchronous updates to the visible bubble with eight
  layout reads. It excludes network latency. Every sample checks rendered
  Markdown, visibility of the target, preserved bubble and bold text nodes,
  the final text after scrolling away and back, worker count and teardown.

## Results

Medians from three rounds per configuration (102 verified samples) in headless
Chromium 158.0.8127.0, Node v24.24.0, AMD EPYC 9V74 80-Core Processor.
All times are milliseconds. Small differences are sensitive to host load.


### Mount including layout

| Messages | Desktop full | Desktop overscan 2 | Desktop budget 40 | Mobile full | Mobile overscan 2 | Mobile budget 40 |
|---:|---:|---:|---:|---:|---:|---:|
| 20 | 7.4 | 4.2 | 8.8 | 33.8 | 21.5 | 47.9 |
| 40 | 10.6 | 5.6 | 9.1 | 52.5 | 27.4 | 61.1 |
| 80 | 13.6 | 4.6 | 25.5 | 106.9 | 28.8 | 85.2 |
| 200 | 51.5 | 3.0 | 13.1 | 345.0 | 25.9 | 55.0 |
| 500 | 114.2 | 3.3 | 12.6 | 641.7 | 34.0 | 43.6 |

### Seven seeks and 32 tokens at 500 messages

| Profile | Mode | Seek task | Tokens | Mounted at start | Mounted after seeks | Elements after seeks |
|---|---|---:|---:|---:|---:|---:|
| Desktop | Full map | 24.3 | 8.6 | 500 | 500 | 5628 |
| Desktop | Overscan 2 | 35.1 | 1.5 | 9 | 10 | 115 |
| Desktop | Budget 40 | 145.3 | 3.0 | 40 | 40 | 454 |
| Desktop | Overscan 2 + worker | 64.9 | 1.8 | 9 | 10 | 115 |
| Desktop | Overscan 2 + append | 76.5 | 3.4 | 9 | 42 | 480 |
| Mobile | Full map | 201.2 | 87.5 | 500 | 500 | 5628 |
| Mobile | Overscan 2 | 168.8 | 10.2 | 8 | 9 | 101 |
| Mobile | Budget 40 | 387.2 | 18.7 | 40 | 40 | 456 |
| Mobile | Overscan 2 + worker | 305.5 | 22.8 | 8 | 9 | 101 |
| Mobile | Overscan 2 + append | 249.5 | 44.6 | 9 | 41 | 473 |

For this Markdown fixture, a small window saved startup work at each size sampled. At 40 and 80 messages the full list still needed less renderer task time for seven jumps on mobile. At 200 messages startup fell from 345 to 25.9 ms and the seven jumps cost 254.5 ms versus 100.6 ms for the full map. At 500 messages the window kept nine mounted after the jumps. A repeat on the previous build found a similar startup improvement but the opposite ranking for 500-message seeks. The jump and Worker timings vary with scheduling. Worker CPU is outside the foreground task metric.

Start with `mode="auto"` and a threshold of 40 for general use. When opening a long thread or prioritizing the first visible answer, use `mode="window"` with two extra rows on each side. In seek-heavy histories test a higher native threshold. The 40-row budget deliberately retains additional DOM. It does more work per jump with expensive Markdown, and append mode accumulates previously visited messages.

The fixture uses the Core renderer and a React subscription per message. It does not time the network or wrap an entire ChatMaker in a scroll container. Render a field per virtual row, keep data and tool state outside the view and use the same persistent key on remount. A focused row can remain mounted outside the budget.
