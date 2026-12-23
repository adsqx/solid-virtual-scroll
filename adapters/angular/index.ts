import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy, ChangeDetectorRef, Component, contentChild, DestroyRef, Directive, ElementRef,
  inject, input, NgZone, PLATFORM_ID, TemplateRef, untracked,
  type OnChanges, type OnDestroy, type OnInit,
} from '@angular/core';
import { createWindowController } from '../../src/window-controller.js';
import type { RowKey, WindowController, WindowFrame, WindowOptions } from '../../src/window-types.js';

export type { RowKey, WindowOptions } from '../../src/window-types.js';

export interface ListHandle {
  scrollToIndex(index: number): void;
}

export interface VirtualItemContext<T> {
  $implicit: T;
  index: number;
  key: RowKey;
}

/** Attach to the projected template for strict `let-item` and `let-index` types. */
@Directive({ selector: 'ng-template[virtualItem]', standalone: true })
export class VirtualItemDirective<T> {
  readonly virtualItem = input.required<readonly T[] | VirtualList<T>>();

  static ngTemplateContextGuard<T>(
    _directive: VirtualItemDirective<T>, _context: unknown,
  ): _context is VirtualItemContext<T> { return true; }
}

/** A tracked key owns exactly one measurement target until its view leaves the window. */
@Component({
  selector: 'div[virtualRow]',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (template()) {
      <ng-container [ngTemplateOutlet]="template()"
        [ngTemplateOutletContext]="{ $implicit: item(), index: index(), key: virtualRow() }" />
    } @else {
      {{ item() }}
    }
  `,
})
export class VirtualRow<T> implements OnInit, OnDestroy {
  readonly virtualRow = input.required<RowKey>();
  readonly controller = input.required<WindowController<T>>();
  readonly item = input.required<T>();
  readonly index = input.required<number>();
  readonly template = input<TemplateRef<VirtualItemContext<T>>>();
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;

  ngOnInit(): void { this.controller().observe(this.virtualRow(), this.element); }
  ngOnDestroy(): void { this.controller().observe(this.virtualRow(), null); }
}

/** Native list viewport. Set a finite height on the host via CSS. */
@Component({
  selector: 'virtual-list',
  standalone: true,
  imports: [VirtualRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'list', tabindex: '0', '[attr.aria-label]': 'label()' },
  styles: `
    :host {
      display: block;
      overflow-y: auto;
      overflow-x: hidden;
      overflow-anchor: none;
      scrollbar-gutter: stable;
    }
    [data-vwindow] { display: flex; flex-direction: column; }
    [data-vrow] { display: flow-root; box-sizing: border-box; width: 100%; min-width: 0; flex-shrink: 0; }
    .virtual-tail { flex-shrink: 0; }
  `,
  template: `
    @let state = frame;
    <div role="presentation" data-vwindow>
      @for (row of state.rows; track row.key) {
        <div data-vrow role="listitem" tabindex="-1"
             [virtualRow]="row.key" [controller]="controller!"
             [item]="row.item" [index]="row.index" [template]="itemTemplate()"
             [attr.data-index]="row.index" [attr.aria-posinset]="row.index + 1"
             [attr.aria-setsize]="state.total" [style.margin-block-start.px]="row.gapBefore"></div>
      }
      <div class="virtual-tail" role="presentation" aria-hidden="true" [style.height.px]="state.after"></div>
    </div>
  `,
})
export class VirtualList<T> implements OnChanges, OnDestroy, ListHandle {
  readonly label = input('Items');
  readonly items = input.required<readonly T[]>();
  readonly itemKey = input.required<(item: T) => RowKey>();
  readonly mode = input<WindowOptions<T>['mode']>();
  readonly budget = input<number>();
  readonly overscan = input<number>();
  readonly nativeThreshold = input<number>();
  readonly estimate = input<number>();
  readonly geometryWorker = input<boolean>();
  readonly buffered = input<boolean>();

  protected readonly itemTemplate = contentChild<TemplateRef<VirtualItemContext<T>>>(TemplateRef);
  protected frame: WindowFrame<T> = { rows: [], after: 0, total: 0 };
  protected controller?: WindowController<T>;

  private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly zone = inject(NgZone);

  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly view = inject(ChangeDetectorRef);
  private readonly owner = inject(DestroyRef);
  private applyingInputs = false;
  private pending = false;

  ngOnChanges(): void {
    if (!this.browser) return;
    const options: WindowOptions<T> = {
      items: this.items(), itemKey: this.itemKey(), mode: this.mode(),
      budget: this.budget(), overscan: this.overscan(), nativeThreshold: this.nativeThreshold(),
      estimate: this.estimate(), geometryWorker: this.geometryWorker(), buffered: this.buffered(),
    };
    this.applyingInputs = true;
    try {
      untracked(() => this.zone.runOutsideAngular(() => {
        if (this.controller) this.controller.update(options);
        else this.controller = createWindowController(this.host, options, frame => this.publish(frame));
      }));
    } finally { this.applyingInputs = false; }
  }

  private publish(frame: WindowFrame<T>): void {
    this.frame = frame;
    // Input changes already run before this view's template. Native jumps,
    // resizes and Worker replies need one local pass before the next paint.
    if (this.applyingInputs || this.pending) return;
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      if (!this.owner.destroyed) this.view.detectChanges();
    });
  }

  scrollToIndex(index: number): void { this.controller?.scrollToIndex(index); }
  ngOnDestroy(): void { this.controller?.destroy(); }
}

export { VirtualList as VirtualScroll };
