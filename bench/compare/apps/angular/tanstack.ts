import { Component, Directive, ElementRef, inject, input, viewChild, type AfterViewInit, type OnDestroy } from '@angular/core';
import { injectVirtualizer } from '@tanstack/angular-virtual';
import { chat, fixed, hint, register } from '../shared.js';
import { instance, rows, start, update } from './app.js';

@Directive({ selector: '[measure]' })
class Measure implements AfterViewInit, OnDestroy {
  measure = input.required<(node: HTMLElement | null) => void>();
  private element = inject(ElementRef<HTMLElement>).nativeElement;
  ngAfterViewInit() { if (!fixed) this.measure()(this.element); }
  ngOnDestroy() { if (!fixed) this.measure()(null); }
}

@Component({
  selector: 'bench-root',
  imports: [Measure],
  template: `<div #scroller class="fill">
    <div style="position:relative;width:100%" [style.height.px]="list.getTotalSize()">
      <div style="position:absolute;top:0;left:0;width:100%"
        [style.transform]="'translateY(' + (list.getVirtualItems()[0]?.start ?? 0) + 'px)'">
        @for (item of list.getVirtualItems(); track item.key) {
          <div [attr.data-index]="item.index" [measure]="list.measureElement">
            <div class="row" [attr.data-id]="rows()[item.index].id">{{rows()[item.index].text}}</div>
          </div>
        }
      </div>
    </div>
  </div>`,
})
class App {
  rows = rows;
  view = viewChild<ElementRef<HTMLDivElement>>('scroller');
  list = injectVirtualizer<HTMLDivElement, HTMLElement>(() => ({
    count: rows().length,
    scrollElement: this.view(),
    estimateSize: () => hint,
    getItemKey: (index: number) => rows()[index].id,
    anchorTo: chat ? 'end' : 'start',
  }));
  constructor() { instance.list = this; }
}
register({
  mount: (data: any[]) => start(App, data),
  scroller: () => document.querySelector('bench-root > .fill'),
  setRows: update,
  scrollToIndex: (index: number) => instance.list.list.scrollToIndex(index, { align: 'start' }),
});
