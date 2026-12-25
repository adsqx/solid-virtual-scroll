import { Component, viewChild } from '@angular/core';
import { CdkFixedSizeVirtualScroll, CdkVirtualForOf, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { key, register } from '../shared.js';
import { instance, rows, start, update } from './app.js';

// Fixed row heights only (autosize lives in @angular/cdk-experimental).
@Component({
  selector: 'bench-root',
  imports: [CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll, CdkVirtualForOf],
  template: `<cdk-virtual-scroll-viewport #list itemSize="40" style="height:100%">
    <div *cdkVirtualFor="let row of rows(); trackBy: track" class="row" [attr.data-id]="row.id">{{row.text}}</div>
  </cdk-virtual-scroll-viewport>`,
})
class App {
  rows = rows;
  track = (_: number, row: any) => key(row);
  list = viewChild.required<CdkVirtualScrollViewport>('list');
  constructor() { instance.list = this; }
}
register({
  mount: (data: any[]) => start(App, data),
  scroller: () => document.querySelector('cdk-virtual-scroll-viewport'),
  setRows: update,
  scrollToIndex: (index: number) => instance.list.list().scrollToIndex(index),
});
