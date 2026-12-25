import {
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

export interface GestureTapEvent {
  readonly clientX: number,
  readonly clientY: number,
  readonly ctrlKey: boolean,
  readonly metaKey: boolean,
  readonly shiftKey: boolean,
  readonly altKey: boolean,
  readonly pointerType: string,
  readonly target: EventTarget | null,
  readonly originalEvent: PointerEvent,
}

export interface GestureDragStartEvent {
  readonly clientX: number,
  readonly clientY: number,
  readonly ctrlKey: boolean,
  readonly metaKey: boolean,
  readonly shiftKey: boolean,
  readonly altKey: boolean,
  readonly pointerType: string,
  readonly target: EventTarget | null,
  readonly originalEvent: PointerEvent,
}

export interface GestureDragMoveEvent {
  readonly clientX: number,
  readonly clientY: number,
  readonly dx: number,
  readonly dy: number,
  readonly ctrlKey: boolean,
  readonly metaKey: boolean,
  readonly shiftKey: boolean,
  readonly altKey: boolean,
  readonly pointerType: string,
  readonly originalEvent: PointerEvent,
}

export interface GestureDragEndEvent {
  readonly clientX: number,
  readonly clientY: number,
  readonly pointerType: string,
  readonly originalEvent: PointerEvent,
}

export interface GesturePinchMoveEvent {
  readonly dx: number,
  readonly dy: number,
  readonly scaleFactor: number,
  readonly centerX: number,
  readonly centerY: number,
}

interface TrackedPointer {
  startX: number,
  startY: number,
  lastX: number,
  lastY: number,
  startTime: number,
  pointerType: string,
  target: EventTarget | null,
}

/**
 * Native Pointer Events gesture recognizer replacing `interactjs`.
 * Supports tap, double-tap, hold (500ms), drag with pointer capture,
 * and optional two-pointer pinch-zoom + pan.
 */
@Directive({
  selector: '[appPointerGesture]',
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel($event)',
    '(lostpointercapture)': 'onLostPointerCapture($event)',
  },
})
export class PointerGesture {
  private static readonly HOLD_THRESHOLD_MS = 500;
  private static readonly DOUBLE_TAP_THRESHOLD_MS = 350;
  private static readonly DRAG_SLOP_PX = 4;

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  /** Disables gesture recognition when `true`. */
  public readonly gestureDisabled = input<boolean>(false);

  /** Enables two-pointer pinch-zoom and midpoint pan recognition. */
  public readonly enablePinchZoom = input<boolean>(false);

  /** Calls `stopPropagation()` on handled pointerdown/tap/drag events. */
  public readonly stopEventPropagation = input<boolean>(false);

  public readonly gestureTap = output<GestureTapEvent>();
  public readonly gestureDoubleTap = output<GestureTapEvent>();
  public readonly gestureHold = output<GestureTapEvent>();
  public readonly gestureDragStart = output<GestureDragStartEvent>();
  public readonly gestureDragMove = output<GestureDragMoveEvent>();
  public readonly gestureDragEnd = output<GestureDragEndEvent>();
  public readonly gesturePinchMove = output<GesturePinchMoveEvent>();

  private readonly pointers = new Map<number, TrackedPointer>();
  private draggingPointerId: number | null = null;
  private holdTimerId: number | null = null;
  private holdFired = false;
  private pinchActive = false;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;
  private lastPinchDistance = 0;
  private lastPinchCenterX = 0;
  private lastPinchCenterY = 0;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearHoldTimer();
    });
  }

  protected onPointerDown(event: PointerEvent): void {
    if (this.gestureDisabled() || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }

    if (this.stopEventPropagation()) {
      event.stopPropagation();
    }

    const host = this.hostRef.nativeElement;
    if (typeof host.setPointerCapture === 'function') {
      try {
        host.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable for synthetic events or detached elements.
      }
    }

    this.pointers.set(event.pointerId, {
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      startTime: Date.now(),
      pointerType: event.pointerType,
      target: event.target,
    });

    if (this.pointers.size === 1) {
      this.holdFired = false;
      this.clearHoldTimer();
      this.holdTimerId = window.setTimeout(() => {
        const tracked = this.pointers.get(event.pointerId);
        if (tracked && this.draggingPointerId === null && this.pointers.size === 1) {
          this.holdFired = true;
          this.gestureHold.emit({
            clientX: tracked.lastX,
            clientY: tracked.lastY,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            shiftKey: event.shiftKey,
            altKey: event.altKey,
            pointerType: tracked.pointerType,
            target: tracked.target,
            originalEvent: event,
          });
        }
      }, PointerGesture.HOLD_THRESHOLD_MS);
    } else if (this.pointers.size === 2 && this.enablePinchZoom()) {
      this.pinchActive = true;
      this.clearHoldTimer();
      if (this.draggingPointerId !== null) {
        this.gestureDragEnd.emit({
          clientX: event.clientX,
          clientY: event.clientY,
          pointerType: event.pointerType,
          originalEvent: event,
        });
        this.draggingPointerId = null;
      }

      const pinch = this.measurePinch();
      if (pinch) {
        this.lastPinchDistance = pinch.distance;
        this.lastPinchCenterX = pinch.centerX;
        this.lastPinchCenterY = pinch.centerY;
      }
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    const tracked = this.pointers.get(event.pointerId);
    if (!tracked) {
      return;
    }

    const dx = event.clientX - tracked.lastX;
    const dy = event.clientY - tracked.lastY;
    tracked.lastX = event.clientX;
    tracked.lastY = event.clientY;

    if (this.pointers.size >= 2 && this.enablePinchZoom()) {
      const pinch = this.measurePinch();
      if (pinch && this.lastPinchDistance > 0) {
        this.gesturePinchMove.emit({
          dx: pinch.centerX - this.lastPinchCenterX,
          dy: pinch.centerY - this.lastPinchCenterY,
          scaleFactor: pinch.distance / this.lastPinchDistance,
          centerX: pinch.centerX,
          centerY: pinch.centerY,
        });
        this.lastPinchDistance = pinch.distance;
        this.lastPinchCenterX = pinch.centerX;
        this.lastPinchCenterY = pinch.centerY;
      }
      return;
    }

    if (this.draggingPointerId === null) {
      const totalDist = Math.hypot(event.clientX - tracked.startX, event.clientY - tracked.startY);
      if (totalDist >= PointerGesture.DRAG_SLOP_PX) {
        this.clearHoldTimer();
        this.draggingPointerId = event.pointerId;
        this.gestureDragStart.emit({
          clientX: tracked.startX,
          clientY: tracked.startY,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          pointerType: tracked.pointerType,
          target: tracked.target,
          originalEvent: event,
        });
      }
    }

    if (this.draggingPointerId === event.pointerId) {
      if (this.stopEventPropagation()) {
        event.stopPropagation();
      }

      this.gestureDragMove.emit({
        clientX: event.clientX,
        clientY: event.clientY,
        dx,
        dy,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        pointerType: tracked.pointerType,
        originalEvent: event,
      });
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    const tracked = this.pointers.get(event.pointerId);
    if (!tracked) {
      return;
    }

    this.clearHoldTimer();
    this.releaseCapture(event.pointerId);
    this.pointers.delete(event.pointerId);

    if (this.draggingPointerId === event.pointerId) {
      this.draggingPointerId = null;
      this.gestureDragEnd.emit({
        clientX: event.clientX,
        clientY: event.clientY,
        pointerType: tracked.pointerType,
        originalEvent: event,
      });
      if (this.pointers.size === 0) {
        this.pinchActive = false;
      }
      return;
    }

    const wasPinch = this.pinchActive;
    if (this.pointers.size === 0) {
      this.pinchActive = false;
    }

    const elapsed = Date.now() - tracked.startTime;
    if (!wasPinch && !this.holdFired && elapsed < PointerGesture.HOLD_THRESHOLD_MS && this.pointers.size === 0) {
      if (this.stopEventPropagation()) {
        event.stopPropagation();
      }

      const tapEvent: GestureTapEvent = {
        clientX: event.clientX,
        clientY: event.clientY,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        pointerType: tracked.pointerType,
        target: tracked.target,
        originalEvent: event,
      };

      const now = Date.now();
      const sinceLastTap = now - this.lastTapTime;
      const distFromLastTap = Math.hypot(event.clientX - this.lastTapX, event.clientY - this.lastTapY);

      this.lastTapTime = now;
      this.lastTapX = event.clientX;
      this.lastTapY = event.clientY;

      if (sinceLastTap < PointerGesture.DOUBLE_TAP_THRESHOLD_MS && distFromLastTap < 20) {
        this.gestureDoubleTap.emit(tapEvent);
        this.lastTapTime = 0;
      } else {
        this.gestureTap.emit(tapEvent);
      }
    }
  }

  protected onPointerCancel(event: PointerEvent): void {
    this.cleanupPointer(event.pointerId, event);
  }

  protected onLostPointerCapture(event: PointerEvent): void {
    this.cleanupPointer(event.pointerId, event);
  }

  private cleanupPointer(pointerId: number, event: PointerEvent): void {
    const tracked = this.pointers.get(pointerId);
    if (!tracked) {
      return;
    }

    this.clearHoldTimer();
    this.pointers.delete(pointerId);
    if (this.pointers.size === 0) {
      this.pinchActive = false;
    }

    if (this.draggingPointerId === pointerId) {
      this.draggingPointerId = null;
      this.gestureDragEnd.emit({
        clientX: event.clientX,
        clientY: event.clientY,
        pointerType: tracked.pointerType,
        originalEvent: event,
      });
    }
  }

  private measurePinch(): { distance: number, centerX: number, centerY: number } | null {
    const values = Array.from(this.pointers.values());
    if (values.length < 2) {
      return null;
    }

    const p1 = values[0];
    const p2 = values[1];
    return {
      distance: Math.hypot(p2.lastX - p1.lastX, p2.lastY - p1.lastY),
      centerX: (p1.lastX + p2.lastX) / 2,
      centerY: (p1.lastY + p2.lastY) / 2,
    };
  }

  private releaseCapture(pointerId: number): void {
    const host = this.hostRef.nativeElement;
    if (typeof host.releasePointerCapture === 'function' && typeof host.hasPointerCapture === 'function') {
      try {
        if (host.hasPointerCapture(pointerId)) {
          host.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if pointer capture was already released.
      }
    }
  }

  private clearHoldTimer(): void {
    if (this.holdTimerId !== null) {
      window.clearTimeout(this.holdTimerId);
      this.holdTimerId = null;
    }
  }
}
