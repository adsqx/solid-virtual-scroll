# VirtualList for Angular 20.3

Import the standalone component from the built Angular entry. Give the
`virtual-list` host a finite height and supply a stable, unique string or
number key for every item. The host is the native scroll viewport.

The peer range for `@angular/core` and `@angular/common` is `>=20.3.0 <23`.
The package is compiled with Angular 20.3 in partial mode. It is tested on
20.3.26, and was checked on 22.3.4 with TypeScript 6.0.3: the adapter tests
and the browser behaviour checks pass. Angular 21 has not been run.

```ts
import { Component, input } from '@angular/core';
import { VirtualList, VirtualItemDirective } from 'solid-variable-scroll-lab/angular';

interface Message { id: string; body: string }

@Component({
  selector: 'conversation-list',
  imports: [VirtualList, VirtualItemDirective],
  template: `
    <button [disabled]="!messages().length"
            (click)="list.scrollToIndex(messages().length - 1)">Latest message</button>
    <virtual-list #list label="Conversation" style="height: 65vh"
                  [items]="messages()" [itemKey]="key" [estimate]="48" [budget]="16">
      <ng-template [virtualItem]="list" let-message let-index="index" let-id="key">
        <article [attr.data-message]="id">{{ index + 1 }}. {{ message.body }}</article>
      </ng-template>
    </virtual-list>
  `
})
export class ConversationList {
  readonly messages = input.required<readonly Message[]>();
  readonly key = (message: Message) => message.id;
}
```

With `strictTemplates`, `[virtualItem]="list"` infers the item type from the
list reference. `[virtualItem]="messages()"` can instead use the typed array.
The template receives the item, zero-based index and stable key. A plain
`ng-template` works without the directive. For primitive items, omit the
template to use Angular interpolation. `VirtualScroll` aliases `VirtualList`.

Use a new array and new objects for changed records. Angular tracks rows by
key, so a retained row keeps its DOM through reorders. Keep persistent edits
outside the row as an offscreen row can unmount. The host exposes
`role="list"`, and each list item exposes its position and full list size.

- `mode="auto"` renders all rows up to `nativeThreshold` (40 by default).
- `mode="window"` renders a measured range and retains a focused row.
  `budget` is a soft target. Without it, `overscan` defaults to two rows per side.
- `mode="append"` retains visited rows until their keys leave the data.
  Memory grows as more rows are visited.

The shared controller observes row and viewport sizes. `estimate` is a
height hint in pixels for unseen rows; without it they take the median height
of the first measured ones. `[geometryWorker]="true"` opts into
the shared geometry Worker. Angular owns the DOM in both modes. During
server rendering the viewport is empty until a browser can measure it.
Browser search and printing only see mounted items.

The default window starts refilling as the viewport enters the last
spare row. Experimental `[buffered]="true"` waits until the viewport
leaves the contiguous mounted rows. This shared controller policy reduced
layout passes in a React reading trace but increased task time on long
seeks. Measure your own Angular workload before enabling it.
`[geometryWorker]="true"` keeps the default refill policy.

After building, run `node --test scripts/angular.test.mjs` to check the
compiled Angular entry, typed templates, native scroll, measured jumps,
keyed reorders, retained focus, sparse windows and teardown.
