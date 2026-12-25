import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { InlineSvg } from '../../common/inline-svg/inline-svg';

export type PanelOrientation = 'landscape' | 'portrait';

/**
 * Responsive split shell placing the canvas and a collapsible, resizable side/bottom drawer.
 * Uses relative percentage sizing (`30%` landscape, `40%` portrait) with CSS orientation media
 * queries before hydration so SSR matches the final client layout without jumping.
 */
@Component({
  selector: 'app-resizable-panel',
  imports: [InlineSvg],
  templateUrl: './resizable-panel.html',
  styleUrl: './resizable-panel.scss',
})
export class ResizablePanel {
  private static readonly DEFAULT_LANDSCAPE_PERCENT = 30;
  private static readonly DEFAULT_PORTRAIT_PERCENT = 40;
  private static readonly MIN_PANEL_SIZE_PX = 10;
  private static readonly DRAG_SLOP_PX = 3;

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  /** Accessible label for the panel resize separator. */
  public readonly resizeAriaLabel = input<string>('Redimensionar painel de camadas');

  /** Active layout orientation (`null` during SSR so CSS media queries drive layout). */
  public readonly orientation = signal<PanelOrientation | null>(null);

  /** Whether the side/bottom drawer is currently collapsed. */
  public readonly hidden = signal<boolean>(false);

  /** Current preferred drawer dimension as a percentage of the container axis (`null` during SSR). */
  public readonly panelSizePercent = signal<number | null>(null);

  /** Total available container dimension along the active axis in CSS pixels. */
  private readonly containerExtentPx = signal<number>(0);

  /** Effective panel size percentage (`0` when collapsed, `null` during SSR default). */
  protected readonly effectivePanelSizePercent = computed<number | null>(() => {
    if (this.hidden()) {
      return 0;
    }

    return this.panelSizePercent();
  });

  protected readonly minPanelSizePercent = computed<number>(() => {
    const extent = this.containerExtentPx();
    if (extent <= 0) {
      return 1;
    }

    return Math.min(49, (ResizablePanel.MIN_PANEL_SIZE_PX / extent) * 100);
  });

  protected readonly maxPanelSizePercent = computed<number>(() => 100 - this.minPanelSizePercent());

  protected readonly ariaValueNow = computed<number>(() => {
    const size = this.panelSizePercent();
    if (size !== null) {
      return Math.round(size * 10) / 10;
    }

    return ResizablePanel.DEFAULT_LANDSCAPE_PERCENT;
  });

  protected readonly toggleButtonAriaLabel = computed<string>(() => (
    this.hidden() ? 'Mostrar painel de camadas' : 'Ocultar painel de camadas'
  ));

  protected readonly toggleIconTransform = computed<string | null>(() => {
    const orientation = this.orientation();
    if (orientation === null) {
      return null;
    }

    const hidden = this.hidden();
    if (orientation === 'portrait') {
      return `scaleX(1) scaleY(${hidden ? -1 : 1}) rotate(90deg)`;
    }

    return `scaleX(${hidden ? -1 : 1}) scaleY(1) rotate(0deg)`;
  });

  private activePointerId: number | null = null;
  private startClientPos = 0;
  private startSizePercent = ResizablePanel.DEFAULT_LANDSCAPE_PERCENT;
  private didDrag = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const isPortrait = window.innerHeight > window.innerWidth;
      this.orientation.set(isPortrait ? 'portrait' : 'landscape');
      this.containerExtentPx.set(isPortrait ? window.innerHeight : window.innerWidth);
      this.panelSizePercent.set(
        isPortrait
          ? ResizablePanel.DEFAULT_PORTRAIT_PERCENT
          : ResizablePanel.DEFAULT_LANDSCAPE_PERCENT,
      );
    }

    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      this.measureHost();

      if (typeof ResizeObserver === 'function') {
        this.resizeObserver = new ResizeObserver(() => this.measureHost());
        this.resizeObserver.observe(this.hostRef.nativeElement);
      }

      this.destroyRef.onDestroy(() => {
        this.resizeObserver?.disconnect();
      });
    });
  }

  protected toggleHidden(): void {
    this.hidden.update((value) => !value);
  }

  protected onResizePointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    const orientation = this.orientation() ?? (window.innerHeight > window.innerWidth ? 'portrait' : 'landscape');
    this.activePointerId = event.pointerId;
    this.startClientPos = orientation === 'portrait' ? event.clientY : event.clientX;
    this.startSizePercent = this.panelSizePercent() ?? (
      orientation === 'portrait'
        ? ResizablePanel.DEFAULT_PORTRAIT_PERCENT
        : ResizablePanel.DEFAULT_LANDSCAPE_PERCENT
    );
    this.didDrag = false;

    const target = event.currentTarget as HTMLElement | null;
    if (target && typeof target.setPointerCapture === 'function') {
      try {
        target.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable.
      }
    }

    event.preventDefault();
    event.stopPropagation();
  }

  protected onResizePointerMove(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    const orientation = this.orientation() ?? 'landscape';
    const currentPos = orientation === 'portrait' ? event.clientY : event.clientX;
    const deltaPx = currentPos - this.startClientPos;
    if (!this.didDrag && Math.abs(deltaPx) < ResizablePanel.DRAG_SLOP_PX) {
      return;
    }

    const extent = this.containerExtentPx();
    if (extent <= 0) {
      return;
    }

    this.didDrag = true;
    const nextPercent = this.startSizePercent - (deltaPx / extent) * 100;

    if (nextPercent <= this.minPanelSizePercent()) {
      this.hidden.set(true);
    } else {
      this.hidden.set(false);
      this.panelSizePercent.set(Math.min(nextPercent, this.maxPanelSizePercent()));
    }
  }

  protected onResizePointerUp(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    const wasDrag = this.didDrag;
    this.releasePointer(event);

    if (!wasDrag) {
      this.hidden.set(true);
    } else if (this.hidden()) {
      this.panelSizePercent.set(this.startSizePercent);
    }
  }

  protected onResizePointerCancel(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    this.releasePointer(event);
    if (this.hidden()) {
      this.panelSizePercent.set(this.startSizePercent);
    }
  }

  protected onResizeKeyDown(event: KeyboardEvent): void {
    const isPortrait = this.orientation() === 'portrait';
    const increaseKey = isPortrait ? 'ArrowUp' : 'ArrowLeft';
    const decreaseKey = isPortrait ? 'ArrowDown' : 'ArrowRight';
    const stepPercent = event.shiftKey ? 5 : 1;
    const current = this.panelSizePercent() ?? (
      isPortrait
        ? ResizablePanel.DEFAULT_PORTRAIT_PERCENT
        : ResizablePanel.DEFAULT_LANDSCAPE_PERCENT
    );

    if (event.key === increaseKey) {
      event.preventDefault();
      this.panelSizePercent.set(Math.min(current + stepPercent, this.maxPanelSizePercent()));
    } else if (event.key === decreaseKey) {
      event.preventDefault();
      this.panelSizePercent.set(Math.max(current - stepPercent, this.minPanelSizePercent()));
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.panelSizePercent.set(this.minPanelSizePercent());
    } else if (event.key === 'End') {
      event.preventDefault();
      this.panelSizePercent.set(this.maxPanelSizePercent());
    }
  }

  private releasePointer(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement | null;
    if (
      target &&
      typeof target.releasePointerCapture === 'function' &&
      typeof target.hasPointerCapture === 'function'
    ) {
      try {
        if (target.hasPointerCapture(event.pointerId)) {
          target.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore if already released.
      }
    }

    this.activePointerId = null;
    this.didDrag = false;
  }

  private measureHost(): void {
    const rect = this.hostRef.nativeElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const nextOrientation: PanelOrientation = rect.height > rect.width ? 'portrait' : 'landscape';
    const previousOrientation = this.orientation();
    this.orientation.set(nextOrientation);
    this.containerExtentPx.set(nextOrientation === 'portrait' ? rect.height : rect.width);

    if (this.panelSizePercent() === null || previousOrientation !== nextOrientation) {
      this.panelSizePercent.set(
        nextOrientation === 'portrait'
          ? ResizablePanel.DEFAULT_PORTRAIT_PERCENT
          : ResizablePanel.DEFAULT_LANDSCAPE_PERCENT,
      );
      return;
    }

    const current = this.panelSizePercent()!;
    const clamped = Math.min(Math.max(current, this.minPanelSizePercent()), this.maxPanelSizePercent());
    if (clamped !== current) {
      this.panelSizePercent.set(clamped);
    }
  }
}
