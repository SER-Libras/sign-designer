import { Directive, ElementRef, inject, input, output } from '@angular/core';

/**
 * Enables Blender-style horizontal pointer scrubbing on numeric layer fields
 * while preserving normal click-to-focus keyboard entry.
 */
@Directive({
  selector: '[appScrubbableField]',
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel($event)',
    '(lostpointercapture)': 'onLostPointerCapture($event)',
  },
})
export class ScrubbableField {
  private static readonly SCRUB_THRESHOLD_PX = 3;

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Disables scrubbing when `true` (for example, when the target grapheme is locked). */
  public readonly scrubDisabled = input<boolean>(false);

  public readonly scrubStart = output<void>();
  public readonly scrubDelta = output<number>();
  public readonly scrubEnd = output<void>();

  private activePointerId: number | null = null;
  private startClientX = 0;
  private isScrubbing = false;

  protected onPointerDown(event: PointerEvent): void {
    if (this.scrubDisabled() || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }

    const activeElement = this.hostRef.nativeElement.ownerDocument.activeElement;
    if (activeElement && this.hostRef.nativeElement.contains(activeElement) && activeElement.tagName === 'INPUT') {
      return;
    }

    this.activePointerId = event.pointerId;
    this.startClientX = event.clientX;
    this.isScrubbing = false;

    const host = this.hostRef.nativeElement;
    if (typeof host.setPointerCapture === 'function') {
      try {
        host.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable.
      }
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    const totalDeltaX = event.clientX - this.startClientX;
    if (!this.isScrubbing && Math.abs(totalDeltaX) >= ScrubbableField.SCRUB_THRESHOLD_PX) {
      this.isScrubbing = true;
      this.scrubStart.emit();
    }

    if (this.isScrubbing) {
      event.preventDefault();
      event.stopPropagation();
      this.scrubDelta.emit(totalDeltaX);
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    this.finish(event.pointerId);
  }

  protected onPointerCancel(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    this.finish(event.pointerId);
  }

  protected onLostPointerCapture(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    this.finish(event.pointerId);
  }

  private finish(pointerId: number): void {
    const wasScrubbing = this.isScrubbing;
    this.activePointerId = null;
    this.isScrubbing = false;

    const host = this.hostRef.nativeElement;
    if (typeof host.releasePointerCapture === 'function' && typeof host.hasPointerCapture === 'function') {
      try {
        if (host.hasPointerCapture(pointerId)) {
          host.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if already released.
      }
    }

    if (wasScrubbing) {
      this.scrubEnd.emit();
    }
  }
}
