import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  PointerGesture,
  type GestureDragEndEvent,
  type GestureDragMoveEvent,
  type GestureDragStartEvent,
  type GesturePinchMoveEvent,
  type GestureTapEvent,
} from './pointer-gesture';

function makePointerEvent(
  type: string,
  init: {
    pointerId?: number,
    pointerType?: string,
    button?: number,
    clientX?: number,
    clientY?: number,
    ctrlKey?: boolean,
    shiftKey?: boolean,
  } = {},
): PointerEvent {
  if (typeof PointerEvent === 'function') {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: init.pointerId ?? 1,
      pointerType: init.pointerType ?? 'mouse',
      button: init.button ?? 0,
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
      ctrlKey: init.ctrlKey ?? false,
      shiftKey: init.shiftKey ?? false,
    });
  }

  const fallback = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    ctrlKey: init.ctrlKey ?? false,
    shiftKey: init.shiftKey ?? false,
  });
  Object.defineProperty(fallback, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(fallback, 'pointerType', { value: init.pointerType ?? 'mouse' });
  return fallback as PointerEvent;
}

@Component({
  imports: [PointerGesture],
  template: `
    <div
      class="parent"
      (pointerdown)="parentDownCount = parentDownCount + 1"
    >
      <div
        class="target"
        appPointerGesture
        [gestureDisabled]="disabled()"
        [enablePinchZoom]="pinch()"
        [stopEventPropagation]="stopProp()"
        (gestureTap)="taps.push($event)"
        (gestureDoubleTap)="doubleTaps.push($event)"
        (gestureHold)="holds.push($event)"
        (gestureDragStart)="dragStarts.push($event)"
        (gestureDragMove)="dragMoves.push($event)"
        (gestureDragEnd)="dragEnds.push($event)"
        (gesturePinchMove)="pinchMoves.push($event)"
      ></div>
    </div>
  `,
})
class PointerGestureHost {
  public readonly disabled = signal(false);
  public readonly pinch = signal(false);
  public readonly stopProp = signal(false);
  public readonly taps: GestureTapEvent[] = [];
  public readonly doubleTaps: GestureTapEvent[] = [];
  public readonly holds: GestureTapEvent[] = [];
  public readonly dragStarts: GestureDragStartEvent[] = [];
  public readonly dragMoves: GestureDragMoveEvent[] = [];
  public readonly dragEnds: GestureDragEndEvent[] = [];
  public readonly pinchMoves: GesturePinchMoveEvent[] = [];
  public parentDownCount = 0;
}

describe('PointerGesture', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should detect tap, double-tap, and reject distant or slow double-taps', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(PointerGestureHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 10, clientY: 10 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 10, clientY: 10 }));
    expect(host.taps.length).toBe(1);

    vi.advanceTimersByTime(100);
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 15, clientY: 15 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 15, clientY: 15 }));
    expect(host.doubleTaps.length).toBe(1);

    // Distant tap (> 20px) is a single tap, not a double-tap.
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 10, clientY: 10 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 10, clientY: 10 }));
    vi.advanceTimersByTime(100);
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 60, clientY: 60 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 60, clientY: 60 }));
    expect(host.doubleTaps.length).toBe(1);

    // Slow tap (>= 350ms) is a single tap.
    vi.advanceTimersByTime(400);
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 60, clientY: 60 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 60, clientY: 60 }));
    expect(host.doubleTaps.length).toBe(1);
    expect(host.taps.length).toBe(4);
  });

  it('should emit gestureHold after 500ms and suppress tap; cancel hold on early up or drag', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(PointerGestureHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 20, clientY: 20 }));
    vi.advanceTimersByTime(500);
    expect(host.holds.length).toBe(1);

    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 20, clientY: 20 }));
    expect(host.taps.length).toBe(0);

    // Early lift cancels hold and emits tap.
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 20, clientY: 20 }));
    vi.advanceTimersByTime(200);
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 20, clientY: 20 }));
    vi.advanceTimersByTime(400);
    expect(host.holds.length).toBe(1);
    expect(host.taps.length).toBe(1);

    // Drag cancels hold.
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 10, clientY: 0 }));
    vi.advanceTimersByTime(600);
    expect(host.holds.length).toBe(1);
    expect(host.dragStarts.length).toBe(1);
  });

  it('should respect drag slop threshold and clean up on pointerup, pointercancel, and lostpointercapture', () => {
    const fixture = TestBed.createComponent(PointerGestureHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    // Move below 4px slop does not start drag.
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 2, clientY: 2 }));
    expect(host.dragStarts.length).toBe(0);

    // Crossing 4px starts drag; incremental dx/dy is relative to the prior move at (2, 2).
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 6, clientY: 2 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 16, clientY: 12 }));
    expect(host.dragStarts.length).toBe(1);
    expect(host.dragMoves.map((m) => [m.dx, m.dy])).toEqual([[4, 0], [10, 10]]);
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 16, clientY: 12 }));
    expect(host.dragEnds.length).toBe(1);

    // pointercancel terminates drag cleanly.
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 10, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointercancel', { clientX: 10, clientY: 0 }));
    expect(host.dragEnds.length).toBe(2);

    // lostpointercapture terminates drag cleanly.
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 10, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('lostpointercapture', { clientX: 10, clientY: 0 }));
    expect(host.dragEnds.length).toBe(3);
  });

  it('should emit pinch moves, cancel active drag on 2nd pointer, and suppress trailing tap after pinch', () => {
    const fixture = TestBed.createComponent(PointerGestureHost);
    fixture.componentInstance.pinch.set(true);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    el.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 0 }));
    expect(host.dragStarts.length).toBe(1);

    el.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 110, clientY: 0 }));
    expect(host.dragEnds.length).toBe(1);

    el.dispatchEvent(makePointerEvent('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 210, clientY: 0 }));
    expect(host.pinchMoves.length).toBe(1);
    expect(host.pinchMoves[0].scaleFactor).toBeCloseTo(2, 5);
    expect(host.pinchMoves[0].dx).toBeCloseTo(50, 5);

    // Lifting both fingers quickly must NOT emit a tap.
    el.dispatchEvent(makePointerEvent('pointerup', { pointerId: 2, pointerType: 'touch', clientX: 210, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 0 }));
    expect(host.taps.length).toBe(0);
    expect(host.doubleTaps.length).toBe(0);
  });

  it('should ignore disabled directive, right-click mouse events, and stop propagation when requested', () => {
    const fixture = TestBed.createComponent(PointerGestureHost);
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    host.disabled.set(true);
    fixture.detectChanges();
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 0, clientY: 0 }));
    expect(host.taps.length).toBe(0);

    host.disabled.set(false);
    host.stopProp.set(true);
    fixture.detectChanges();

    // Right-click ignored.
    el.dispatchEvent(makePointerEvent('pointerdown', { button: 2, clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointerup', { button: 2, clientX: 0, clientY: 0 }));
    expect(host.taps.length).toBe(0);

    const downCountBefore = host.parentDownCount;
    el.dispatchEvent(makePointerEvent('pointerdown', { button: 0, clientX: 0, clientY: 0 }));
    el.dispatchEvent(makePointerEvent('pointerup', { button: 0, clientX: 0, clientY: 0 }));
    expect(host.taps.length).toBe(1);
    expect(host.parentDownCount).toBe(downCountBefore);
  });
});
