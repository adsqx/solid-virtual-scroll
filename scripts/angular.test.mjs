import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '@angular/compiler';
import { Component, ViewChild, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { VirtualList, VirtualItemDirective, VirtualScroll } from '../dist/adapters/angular/index.js';

function setupDom(t) {
  const dom = new JSDOM('<!doctype html><virtual-host></virtual-host>', {
    url: 'http://localhost/', pretendToBeVisual: true,
  });
  const { window } = dom;
  const observed = new Map();
  class ResizeObserver {
    constructor(callback) { this.callback=callback; }
    targets = new Set();
    observe(element) { this.targets.add(element); observed.set(element,this.callback); }
    unobserve(element) { this.targets.delete(element); observed.delete(element); }
    disconnect() { for (const element of this.targets) this.unobserve(element); }
  }
  window.ResizeObserver = ResizeObserver;
  const globals = ['window', 'document', 'HTMLElement', 'Element', 'Node', 'ResizeObserver',
    'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle'];
  const originals = globals.map(name => Object.getOwnPropertyDescriptor(globalThis,name));
  for (const name of globals) {
    Object.defineProperty(globalThis,name,{value:window[name],configurable:true,writable:true});
  }
  t.after(() => {
    window.close();
    globals.forEach((name, index) => {
      if (originals[index]) Object.defineProperty(globalThis,name,originals[index]);
      else delete globalThis[name];
    });
  });
  Object.defineProperties(window.HTMLElement.prototype,{
    clientHeight: { get() { return this.matches('virtual-list') ? 120 : 30; }},
    clientWidth: { get() { return 480; }},
  });
  return observed;
}

test('Angular list keeps keyed row nodes, follows native scroll and releases observations', async t => {
  const observed = setupDom(t);
  assert.equal(VirtualList,VirtualScroll);
  class Host {
    rows = signal(Array.from({length:1000},(_,id)=>({id,title:'Row '+id})));
    byId = row => row.id;
    mode = signal('window');
    buffered = signal(false);
  }
  ViewChild(VirtualList)(Host.prototype,'list');
  Component({
    selector:'virtual-host', standalone:true, imports:[VirtualList,VirtualItemDirective],
    template:`
      <virtual-list [items]="rows()" [itemKey]="byId" [mode]="mode()" [budget]="8"
                    [estimate]="30" [buffered]="buffered()" label="Examples" style="height:120px">
        <ng-template [virtualItem]="rows()" let-row let-index="index" let-key="key">
          <button>{{index}}/{{key}} {{row.title}}</button>
        </ng-template>
      </virtual-list>`,
  })(Host);
  const app = await bootstrapApplication(Host,{providers:[provideZonelessChangeDetection()]});
  const owner = app.components[0].instance;
  const settle = async () => {
    await new Promise(resolve=>requestAnimationFrame(resolve));
    await app.whenStable();
  };
  try {
    await settle();
    const viewport = document.querySelector('virtual-list');
    const rows = () => [...viewport.querySelectorAll('[data-vrow]')];
    const row = index => viewport.querySelector('[data-index="'+index+'"]');
    assert.equal(viewport.getAttribute('aria-label'),'Examples');
    assert.equal(viewport.getAttribute('role'),'list');
    assert.equal(rows().length,8);
    assert.ok(observed.has(row(0)));
    const first = row(0);
    assert.equal(first.getAttribute('aria-setsize'),'1000');
    assert.equal(first.getAttribute('aria-posinset'),'1');
    assert.equal(first.textContent.trim(),'0/0 Row 0');

    owner.rows.update(items => items.with(0,{id:0,title:'Updated'}));
    await settle();
    assert.equal(row(0),first);
    assert.equal(first.textContent.trim(),'0/0 Updated');

    owner.buffered.set(true);
    await settle();
    viewport.scrollTop = 120;
    viewport.dispatchEvent(new window.Event('scroll'));
    await settle();
    assert.equal(row(0),first, 'the full buffer still covers the viewport');
    owner.buffered.set(false);
    await settle();
    assert.equal(row(0),null, 'the default restores the leading reserve');
    owner.list.scrollToIndex(0);
    await settle();
    const remounted = row(0);
    observed.get(remounted)([{target:remounted,borderBoxSize:[{blockSize:45}]}]);
    owner.list.scrollToIndex(500);
    await settle();
    assert.ok(row(500));
    assert.equal(rows().length,8);
    assert.equal(row(500).getAttribute('aria-posinset'),'501');
    assert.equal(observed.has(remounted),false);
    const start = rows()[0];
    assert.equal(parseFloat(start.style.marginBlockStart),Number(start.dataset.index)*30+15);
    assert.ok(parseFloat(viewport.querySelector('[aria-hidden]').style.height)>0);

    const focused = row(500).querySelector('button');
    focused.focus();
    viewport.scrollTop = 3000;
    viewport.dispatchEvent(new window.Event('scroll'));
    await settle();
    assert.equal(document.activeElement,focused);
    assert.ok(row(100));
    assert.ok(rows().length<=9);
    focused.blur();
    await settle();
    assert.equal(row(500),null);

    owner.mode.set('append');
    await settle();
    const retained = row(100);
    owner.list.scrollToIndex(900);
    await settle();
    assert.equal(row(100),retained);
    assert.ok(row(900));
    assert.equal(row(500),null);
    assert.ok(rows().length<=16);

    owner.mode.set('auto');
    owner.rows.update(items => items.slice(0,12));
    await settle();
    assert.equal(rows().length,12);
    const a = {id:1,title:'Number'}, b = {id:'1',title:'String'};
    owner.rows.set([a,b]);
    await settle();
    const numberNode = row(0), stringNode = row(1);
    owner.rows.set([b,a]);
    await settle();
    assert.equal(row(0),stringNode);
    assert.equal(row(1),numberNode);
    assert.equal(numberNode.textContent.trim(),'1/1 Number');
    owner.rows.set([]);
    await settle();
    assert.equal(rows().length,0);
  } finally { app.destroy(); }
  assert.equal(observed.size,0);
});

test('strict Angular consumer infers row, key and index through both template bindings', async t => {
  const {mkdtempSync,writeFileSync,rmSync} = await import('node:fs');
  const {resolve,join} = await import('node:path');
  const {performCompilation,readConfiguration} = await import('@angular/compiler-cli');
  const {default:ts} = await import('typescript');
  const folder = mkdtempSync(resolve('scripts','.virtual-'));
  t.after(() => rmSync(folder,{recursive:true,force:true}));
  const file = join(folder,'host.ts');
  writeFileSync(file, `
    import { Component } from '@angular/core';
    import { VirtualItemDirective, VirtualList } from 'solid-variable-scroll-lab/angular';
    interface Row { id: string; meta: { title: string }; }

    @Component({
      selector: 'consumer-app', imports: [VirtualItemDirective, VirtualList],
      template: \`
        <virtual-list #list [items]="rows" [itemKey]="key" [estimate]="48" [buffered]="true">
          <ng-template [virtualItem]="list" let-row let-index="index" let-id="key">
            {{ index.toFixed() }} {{ id.toString() }} {{ row.meta.title.toUpperCase() }}
            {{ row.meta.unknownTitle }}
          </ng-template>
        </virtual-list>
        <virtual-list [items]="rows" [itemKey]="key">
          <ng-template [virtualItem]="rows" let-row>{{ row.unknownField }}</ng-template>
        </virtual-list>
        <button (click)="list.scrollToIndex(3)">Jump</button>
      \`
    })
    export class Consumer {
      readonly rows: readonly Row[] = [];
      readonly key = (row: Row) => row.id;
    }
  `);
  const {options} = readConfiguration(resolve('tsconfig.adapters.json'));
  const {diagnostics} = performCompilation({rootNames:[file],options:{...options,noEmit:true}});
  const errors = diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error)
    .map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n'));
  assert.equal(errors.length,2,errors.join('\n'));
  for (const property of ['unknownTitle','unknownField']) {
    assert.ok(errors.some(e=>e.includes("Property '"+property+"' does not exist")),errors.join('\n'));
  }
});
