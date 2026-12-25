import { Component, viewChild } from '@angular/core';
import { VirtualList, VirtualItemDirective } from 'solid-variable-scroll-lab/angular';
import { fixed, key, register } from '../shared.js';
import { instance, rows, start, update } from './app.js';

@Component({
  selector: 'bench-root',
  imports: [VirtualList, VirtualItemDirective],
  template: `<virtual-list #list class="fill" [items]="rows()" [itemKey]="key" [estimate]="estimate">
    <ng-template [virtualItem]="list" let-row><div class="row" [attr.data-id]="row.id">{{row.text}}</div></ng-template>
  </virtual-list>`,
})
class App {
  rows = rows;
  key = key;
  estimate = fixed ? 40 : undefined;
  list = viewChild.required<VirtualList<any>>('list');
  constructor() { instance.list = this; }
}
register({
  mount: (data: any[]) => start(App, data),
  scroller: () => document.querySelector('virtual-list'),
  setRows: update,
  scrollToIndex: (index: number) => instance.list.list().scrollToIndex(index),
});
