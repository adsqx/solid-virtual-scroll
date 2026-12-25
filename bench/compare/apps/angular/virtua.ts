import { Component, viewChild } from '@angular/core';
import { VList } from 'virtua-latest/angular';
import { fixed, key, register } from '../shared.js';
import { instance, rows, shift, start, update } from './app.js';

@Component({
  selector: 'bench-root',
  imports: [VList],
  template: `<virtua-vlist #list style="height:100%" [data]="rows()" [getKey]="key" [shift]="shift()" [itemSize]="size">
    <ng-template let-row><div class="row" [attr.data-id]="row.id">{{row.text}}</div></ng-template>
  </virtua-vlist>`,
})
class App {
  rows = rows;
  shift = shift;
  key = key;
  size = fixed ? 40 : undefined;
  list = viewChild.required<VList<any>>('list');
  constructor() { instance.list = this; }
}
register({
  mount: (data: any[]) => start(App, data),
  // virtua-vlist renders its scroll element inside its host.
  scroller: () => {
    const host = document.querySelector<HTMLElement>('virtua-vlist')!;
    return getComputedStyle(host).overflowY === 'auto' ? host : host.firstElementChild;
  },
  setRows: update,
  scrollToIndex: (index: number) => instance.list.list().scrollToIndex(index),
});
