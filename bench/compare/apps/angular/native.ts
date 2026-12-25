import { Component } from '@angular/core';
import { register } from '../shared.js';
import { rows, start, update } from './app.js';

@Component({
  selector: 'bench-root',
  template: `<div class="fill">@for (row of rows(); track row.id) {
    <div class="row" [attr.data-id]="row.id">{{row.text}}</div>
  }</div>`,
})
class App { rows = rows; }
const scroller = () => document.querySelector<HTMLElement>('bench-root > .fill')!;
register({
  mount: (data: any[]) => start(App, data),
  scroller,
  setRows: update,
  scrollToIndex(index: number) { scroller().scrollTop = (scroller().children[index] as HTMLElement).offsetTop; },
});
