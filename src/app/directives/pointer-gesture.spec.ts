import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PointerGesture } from './pointer-gesture';

@Component({
  imports: [PointerGesture],
  template: `
    <div
    class="target"
    appPointerGesture
    (gestureTap)="tapCount.set(tapCount() + 1)"
    (gestureDragStart)="dragStarts.set(dragStarts() + 1)"
    (gestureDragMove)="dragMoves.set(dragMoves() + 1)"
    (gestureDragEnd)="dragEnds.set(dragEnds() + 1)"
    ></div>
  `,
})
class TestHost {
  protected readonly tapCount = signal(0);
  protected readonly dragStarts = signal(0);
  protected readonly dragMoves = signal(0);
  protected readonly dragEnds = signal(0);
}

describe('PointerGesture', () => {
  it('should emit tap on quick press and release without movement', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    el.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, clientY: 10, button: 0, bubbles: true }));
    el.dispatchEvent(new MouseEvent('pointerup', { clientX: 10, clientY: 10, button: 0, bubbles: true }));

    expect(fixture.componentInstance['tapCount']()).toBe(1);
    expect(fixture.componentInstance['dragStarts']()).toBe(0);
  });

  it('should emit drag lifecycle when moving beyond drag slop', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement.querySelector('.target');

    el.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, clientY: 10, button: 0, bubbles: true }));
    el.dispatchEvent(new MouseEvent('pointermove', { clientX: 30, clientY: 15, bubbles: true }));
    el.dispatchEvent(new MouseEvent('pointerup', { clientX: 30, clientY: 15, button: 0, bubbles: true }));

    expect(fixture.componentInstance['dragStarts']()).toBe(1);
    expect(fixture.componentInstance['dragMoves']()).toBe(1);
    expect(fixture.componentInstance['dragEnds']()).toBe(1);
    expect(fixture.componentInstance['tapCount']()).toBe(0);
  });
});
