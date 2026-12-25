import { TestBed } from '@angular/core/testing';
import { ResizablePanel } from './resizable-panel';

function makePointerEvent(
  type: string,
  init: { pointerId?: number, clientX?: number, clientY?: number, button?: number } = {},
): PointerEvent {
  if (typeof PointerEvent === 'function') {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: init.pointerId ?? 1,
      pointerType: 'mouse',
      button: init.button ?? 0,
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
    });
  }

  const fallback = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  Object.defineProperty(fallback, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(fallback, 'pointerType', { value: 'mouse' });
  return fallback as PointerEvent;
}

describe('ResizablePanel', () => {
  it('should toggle hidden state when clicking the collapse button', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.show-panel-button');
    expect(fixture.componentInstance.hidden()).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Ocultar painel de camadas');

    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.hidden()).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Mostrar painel de camadas');

    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.hidden()).toBe(false);
  });

  it('should use relative percentage units instead of hardcoded pixels', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement.querySelector('.layout-root');
    const panelSize = root.style.getPropertyValue('--panel-size');
    expect(panelSize.endsWith('%')).toBe(true);
    expect(panelSize.endsWith('px')).toBe(false);
  });

  it('should resize panel via keyboard arrows, Shift steps, Home, and End in landscape and portrait', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    const comp = fixture.componentInstance;
    comp.orientation.set('landscape');
    comp.panelSizePercent.set(30);
    fixture.detectChanges();

    const sep: HTMLElement = fixture.nativeElement.querySelector('[role="separator"]');
    sep.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(comp.panelSizePercent()).toBe(31);

    sep.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    expect(comp.panelSizePercent()).toBe(26);

    sep.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    const minPercent = comp.panelSizePercent()!;
    expect(minPercent).toBeLessThan(10);

    sep.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(comp.panelSizePercent()).toBeCloseTo(100 - minPercent, 3);

    // Portrait orientation uses ArrowUp/ArrowDown.
    comp.orientation.set('portrait');
    comp.panelSizePercent.set(40);
    fixture.detectChanges();

    sep.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true }));
    expect(comp.panelSizePercent()).toBe(45);

    sep.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(comp.panelSizePercent()).toBe(44);
  });

  it('should resize on pointer drag, hide on tap, and restore size after drag-collapse', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    const comp = fixture.componentInstance;
    vi.spyOn(fixture.nativeElement, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 600));
    fixture.detectChanges();

    const sep: HTMLElement = fixture.nativeElement.querySelector('[role="separator"]');
    const initial = comp.panelSizePercent()!;

    // Drag left by 100px (10% of 1000px) increases panel size by 10%.
    sep.dispatchEvent(makePointerEvent('pointerdown', { clientX: 700 }));
    sep.dispatchEvent(makePointerEvent('pointermove', { clientX: 600 }));
    sep.dispatchEvent(makePointerEvent('pointerup', { clientX: 600 }));
    expect(comp.panelSizePercent()).toBeCloseTo(initial + 10, 1);

    // Tap (< 3px drag) collapses panel.
    sep.dispatchEvent(makePointerEvent('pointerdown', { clientX: 600 }));
    sep.dispatchEvent(makePointerEvent('pointerup', { clientX: 601 }));
    expect(comp.hidden()).toBe(true);

    // Dragging past collapse threshold hides panel and restores previous size on release.
    comp.hidden.set(false);
    const beforeCollapse = comp.panelSizePercent()!;
    sep.dispatchEvent(makePointerEvent('pointerdown', { clientX: 600 }));
    sep.dispatchEvent(makePointerEvent('pointermove', { clientX: 1100 }));
    expect(comp.hidden()).toBe(true);
    sep.dispatchEvent(makePointerEvent('pointerup', { clientX: 1100 }));
    expect(comp.panelSizePercent()).toBe(beforeCollapse);
  });

  it('should reset default percentage when host orientation changes to portrait', () => {
    const fixture = TestBed.createComponent(ResizablePanel);
    const hostEl: HTMLElement = fixture.nativeElement;
    vi.spyOn(hostEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 900));
    fixture.detectChanges();

    expect(fixture.componentInstance.orientation()).toBe('portrait');
    expect(fixture.componentInstance.panelSizePercent()).toBe(40);
  });
});
