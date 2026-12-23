import {
  Component, Directive, ElementRef, InjectionToken, inject, input, viewChild,
  provideZonelessChangeDetection, type AfterViewInit, type OnDestroy,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { injectVirtualizer } from '@tanstack/angular-virtual';
import { Virtualizer } from 'virtua/angular';
import { VirtualList, VirtualItemDirective } from 'solid-variable-scroll-lab/angular';
import { type Implementation, type Row, buffered, estimate, key, overscan } from './shared.js';

const source = new InjectionToken<Row[]>('Mixed-height records');

@Component({
  selector: 'bench-host',
  template: `
    <div id="viewport" class="viewport" tabindex="0">
      @for (row of rows; track row.id) {
        <div class="rowtext" [attr.data-row]="row.id">{{row.text}}</div>
      }
    </div>
  `,
})
class Native { rows = inject(source); }

@Component({
  selector: 'bench-host',
  imports: [VirtualList, VirtualItemDirective],
  template: `
    <virtual-list #list id="viewport" class="viewport" mode="window" [items]="rows"
      [itemKey]="key" [estimate]="estimate" [overscan]="overscan" [buffered]="buffered">
      <ng-template [virtualItem]="list" let-row>
        <div class="rowtext" [attr.data-row]="row.id">{{row.text}}</div>
      </ng-template>
    </virtual-list>
  `,
})
class Windowed {
  rows = inject(source);
  key = key;
  estimate = estimate;
  overscan = overscan;
  buffered = buffered;
}

@Directive({ selector: '[measure]' })
class Measure implements AfterViewInit, OnDestroy {
  measure = input.required<(node: HTMLElement | null) => void>();
  private element = inject(ElementRef<HTMLElement>).nativeElement;
  ngAfterViewInit() { this.measure()(this.element); }
  ngOnDestroy() { this.measure()(null); }
}

@Component({
  selector: 'bench-host',
  imports: [Measure],
  template: `
    <div #viewport id="viewport" class="viewport" tabindex="0">
      <div style="position:relative" [style.height.px]="list.getTotalSize()">
        @for (item of list.getVirtualItems(); track item.key) {
          <div class="positioned" [attr.data-index]="item.index" [measure]="list.measureElement"
            [style.transform]="'translateY(' + item.start + 'px)'">
            <div class="rowtext" [attr.data-row]="item.index">{{rows[item.index].text}}</div>
          </div>
        }
      </div>
    </div>
  `,
})
class TanStack {
  rows = inject(source);
  view = viewChild<ElementRef<HTMLDivElement>>('viewport');
  list = injectVirtualizer<HTMLDivElement, HTMLElement, number>(() => ({
    count: this.rows.length, scrollElement: this.view(), estimateSize: () => estimate,
    getItemKey: i => this.rows[i].id, overscan,
  }));
}

@Component({
  selector: 'bench-host',
  imports: [Virtualizer],
  template: `
    <div id="viewport" class="viewport" tabindex="0">
      <virtua-virtualizer [data]="rows" [getKey]="key" [itemSize]="estimate" [bufferSize]="buffer">
        <ng-template let-row>
          <div class="rowtext" [attr.data-row]="row.id">{{row.text}}</div>
        </ng-template>
      </virtua-virtualizer>
    </div>
  `,
})
class Virtua {
  rows = inject(source);
  key = key;
  estimate = estimate;
  buffer = estimate * overscan;
}

export async function mount(impl: Implementation, rows: Row[]) {
  const components = { native: Native, window: Windowed, tanstack: TanStack, virtua: Virtua };
  const app = await bootstrapApplication(components[impl], {
    providers: [provideZonelessChangeDetection(), { provide: source, useValue: rows }],
  });
  return () => app.destroy();
}
