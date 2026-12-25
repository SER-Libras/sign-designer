import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScrubbableField } from './scrubbable-field';

function makePointerEvent(
  type: string,
  init: { pointerId?: number, pointerType?: string, button?: number, clientX?: number } = {},
): PointerEvent {
  if (typeof PointerEvent === 'function') {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: init.pointerId ?? 1,
      pointerType: init.pointerType ?? 'mouse',
      button: init.button ?? 0,
      clientX: init.clientX ?? 0,
    });
  }

  const fallback = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
  });
  Object.defineProperty(fallback, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(fallback, 'pointerType', { value: init.pointerType ?? 'mouse' });
  return fallback as PointerEvent;
}

@Component({
  imports: [ScrubbableField],
  template: `
    <div
      class="field"
      appScrubbableField
      [scrubDisabled]="disabled()"
      (scrubStart)="starts = starts + 1"
      (scrubDelta)="deltas.push($event)"
      (scrubEnd)="ends = ends + 1"
    >
      <input type="number" class="inner-input" />
    </div>
  `,
})
class ScrubHost {
  public readonly disabled = signal(false);
  public starts = 0;
  public readonly deltas: number[] = [];
  public ends = 0;
}

describe('ScrubbableField', () => {
  it('should not start scrubbing below the 3px threshold', () => {
    const fixture = TestBed.createComponent(ScrubHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.field');

    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 50 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 52 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 52 }));

    expect(host.starts).toBe(0);
    expect(host.deltas).toEqual([]);
    expect(host.ends).toBe(0);
  });

  it('should emit scrubStart, cumulative scrubDelta, and scrubEnd across pointerup/cancel/lostcapture', () => {
    const fixture = TestBed.createComponent(ScrubHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.field');

    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 105 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 120 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 120 }));
    expect(host.starts).toBe(1);
    expect(host.deltas).toEqual([5, 20]);
    expect(host.ends).toBe(1);

    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 110 }));
    el.dispatchEvent(makePointerEvent('pointercancel', { clientX: 110 }));
    expect(host.ends).toBe(2);

    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 90 }));
    el.dispatchEvent(makePointerEvent('lostpointercapture', { clientX: 90 }));
    expect(host.ends).toBe(3);
  });

  it('should ignore scrubbing when inner input is focused, right-clicked, or disabled', () => {
    const fixture = TestBed.createComponent(ScrubHost);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const el: HTMLElement = fixture.nativeElement.querySelector('.field');
    const input: HTMLInputElement = fixture.nativeElement.querySelector('.inner-input');

    // Focused inner input prevents scrubbing.
    input.focus();
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 120 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 120 }));
    expect(host.starts).toBe(0);
    input.blur();

    // Right-click ignored.
    el.dispatchEvent(makePointerEvent('pointerdown', { button: 2, clientX: 100 }));
    el.dispatchEvent(makePointerEvent('pointermove', { button: 2, clientX: 120 }));
    el.dispatchEvent(makePointerEvent('pointerup', { button: 2, clientX: 120 }));
    expect(host.starts).toBe(0);

    // Disabled ignored.
    host.disabled.set(true);
    fixture.detectChanges();
    el.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100 }));
    el.dispatchEvent(makePointerEvent('pointermove', { clientX: 120 }));
    el.dispatchEvent(makePointerEvent('pointerup', { clientX: 120 }));
    expect(host.starts).toBe(0);
  });
});
