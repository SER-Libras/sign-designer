import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../../services/selection/selection';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { TransformService } from '../../../services/transform/transform';
import { ViewportService } from '../../../services/viewport/viewport';
import { Canvas } from './canvas';

function makePointerEvent(
  type: string,
  init: { pointerId?: number, clientX?: number, clientY?: number } = {},
): PointerEvent {
  if (typeof PointerEvent === 'function') {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: init.pointerId ?? 1,
      pointerType: 'mouse',
      button: 0,
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
    });
  }

  const fallback = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  Object.defineProperty(fallback, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(fallback, 'pointerType', { value: 'mouse' });
  return fallback as PointerEvent;
}

describe('Canvas', () => {
  it('should keep rendered grapheme DOM order synchronized across reorders without remounting', () => {
    const doc = TestBed.inject(SignDocumentService);
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    const fixture = TestBed.createComponent(Canvas);
    fixture.detectChanges();

    const getOrderIds = (): (string | null)[] => Array.from(
      fixture.nativeElement.querySelectorAll('.canvas-graphemes-layer .grapheme'),
    ).map((el) => (el as HTMLElement).getAttribute('data-grapheme-id'));

    const nodeA = fixture.nativeElement.querySelector(`[data-grapheme-id="${a.id}"]`);
    expect(getOrderIds()).toEqual([a.id, b.id, c.id]);

    doc.reorderGraphemes([c.id, a.id, b.id]);
    fixture.detectChanges();

    expect(getOrderIds()).toEqual([c.id, a.id, b.id]);
    const nodeAAfter = fixture.nativeElement.querySelector(`[data-grapheme-id="${a.id}"]`);
    expect(nodeAAfter).toBe(nodeA);
  });

  it('should handle wheel zoom, shift-wheel horizontal pan, plain wheel 2D pan, and ignore when menuOpen', () => {
    const viewport = TestBed.inject(ViewportService);
    const fixture = TestBed.createComponent(Canvas);
    fixture.detectChanges();

    viewport.updateCanvasRect(new DOMRect(0, 0, 2048, 1024));
    viewport.panTo(0, 0);
    const canvasEl: HTMLElement = fixture.nativeElement.querySelector('.designer-canvas');

    const initialScale = viewport.scale();
    canvasEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, cancelable: true }));
    expect(viewport.scale()).toBeCloseTo(initialScale * 1.05, 5);

    viewport.zoomAtGraphemePoint(1 / viewport.scale());
    viewport.panTo(0, 0);
    canvasEl.dispatchEvent(new WheelEvent('wheel', { deltaY: 50, shiftKey: true, cancelable: true }));
    expect(viewport.offsetX()).toBeCloseTo(50, 5);
    expect(viewport.offsetY()).toBeCloseTo(0, 5);

    canvasEl.dispatchEvent(new WheelEvent('wheel', { deltaX: 10, deltaY: 20, cancelable: true }));
    expect(viewport.offsetX()).toBeCloseTo(60, 5);
    expect(viewport.offsetY()).toBeCloseTo(20, 5);

    fixture.componentRef.setInput('menuOpen', true);
    fixture.detectChanges();
    canvasEl.dispatchEvent(new WheelEvent('wheel', { deltaX: 100, deltaY: 100, cancelable: true }));
    expect(viewport.offsetX()).toBeCloseTo(60, 5);
    expect(viewport.offsetY()).toBeCloseTo(20, 5);
  });

  it('should pan viewport on middle-mouse drag and stop on mouseup', () => {
    const viewport = TestBed.inject(ViewportService);
    const fixture = TestBed.createComponent(Canvas);
    fixture.detectChanges();

    viewport.updateCanvasRect(new DOMRect(0, 0, 2048, 1024));
    viewport.panTo(0, 0);
    const canvasEl: HTMLElement = fixture.nativeElement.querySelector('.designer-canvas');

    canvasEl.dispatchEvent(new MouseEvent('mousedown', { button: 1, clientX: 100, clientY: 100, bubbles: true }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 140, clientY: 130, bubbles: true }));
    expect(viewport.offsetX()).toBeCloseTo(-40, 5);
    expect(viewport.offsetY()).toBeCloseTo(-30, 5);

    document.dispatchEvent(new MouseEvent('mouseup', { button: 1, bubbles: true }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 240, clientY: 230, bubbles: true }));
    expect(viewport.offsetX()).toBeCloseTo(-40, 5);
    expect(viewport.offsetY()).toBeCloseTo(-30, 5);
  });

  it('should deselect on background tap (unless modal) and pan on background drag (when idle)', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const transform = TestBed.inject(TransformService);
    const viewport = TestBed.inject(ViewportService);
    const fixture = TestBed.createComponent(Canvas);
    fixture.detectChanges();

    viewport.updateCanvasRect(new DOMRect(0, 0, 2048, 1024));
    viewport.panTo(0, 0);

    const hc = doc.createHandconf(13);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);

    const canvasEl: HTMLElement = fixture.nativeElement.querySelector('.designer-canvas');

    // Keyboard modal blocks background deselect.
    transform.startKeyboardMove();
    canvasEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 10, clientY: 10 }));
    canvasEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 10, clientY: 10 }));
    expect(selection.hasSelection()).toBe(true);
    transform.cancelKeyboardTransform();

    // Idle tap deselects all.
    canvasEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 10, clientY: 10 }));
    canvasEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 10, clientY: 10 }));
    expect(selection.hasSelection()).toBe(false);

    // Idle drag pans viewport.
    canvasEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100, clientY: 100 }));
    canvasEl.dispatchEvent(makePointerEvent('pointermove', { clientX: 120, clientY: 150 }));
    canvasEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 120, clientY: 150 }));
    expect(viewport.offsetX()).toBeCloseTo(-20, 5);
    expect(viewport.offsetY()).toBeCloseTo(-50, 5);
  });
});
