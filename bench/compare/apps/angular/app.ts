import { signal, provideZonelessChangeDetection, type Type } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

export const rows = signal<any[]>([]);
export const shift = signal(false);
export const instance: { list?: any } = {};

export function start(component: Type<unknown>, data: any[]) {
  rows.set(data);
  const host = document.createElement('bench-root');
  host.className = 'fill';
  document.getElementById('box')!.append(host);
  return bootstrapApplication(component, { providers: [provideZonelessChangeDetection()] });
}
export function update(next: any[], prepended = 0) {
  shift.set(prepended > 0);
  rows.set(next);
}
