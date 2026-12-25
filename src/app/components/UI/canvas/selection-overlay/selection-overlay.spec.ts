import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../../../services/selection/selection';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { ViewportService } from '../../../../services/viewport/viewport';
import { SelectionOverlay } from './selection-overlay';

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

describe('SelectionOverlay', () => {
  it('should distinguish main vs secondary boxes and show center marker only for rotatable main', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const hc = doc.createHandconf(13, 0, 0, 30);
    const head = doc.createHead(200, 200, [2]);
    const loc = doc.createLocation(1, 0, 0);
    const nonRotMov = doc.createMovement(1, 0, 0);
    doc.appendGraphemes([hc, head, loc, nonRotMov]);

    const fixture = TestBed.createComponent(SelectionOverlay);
    selection.setSelection([hc.id, head.id], hc.id);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.main-selection').getAttribute('data-selection-id')).toBe(hc.id);
    expect(fixture.nativeElement.querySelector('.secondary-selection').getAttribute('data-selection-id')).toBe(head.id);
    expect(fixture.nativeElement.querySelector('.grapheme-center')).toBeTruthy();

    // Non-rotatable main selections hide the center marker.
    for (const item of [head, loc, nonRotMov]) {
      selection.selectOnly(item.id);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.grapheme-center')).toBeNull();
    }
  });

  it('should move unlocked grapheme and pan locked grapheme when dragging center marker', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 2048, 1024));
    viewport.panTo(0, 0);

    const hc = doc.createHandconf(13, 10, 20);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);

    const fixture = TestBed.createComponent(SelectionOverlay);
    fixture.detectChanges();
    const centerEl: HTMLElement = fixture.nativeElement.querySelector('.grapheme-center');

    centerEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    centerEl.dispatchEvent(makePointerEvent('pointermove', { clientX: 30, clientY: 40 }));
    centerEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 30, clientY: 40 }));
    expect(doc.getById(hc.id)).toMatchObject({ x: 40, y: 60 });

    doc.updateGrapheme(hc.id, (g) => ({ ...g, locked: true }));
    fixture.detectChanges();
    centerEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    centerEl.dispatchEvent(makePointerEvent('pointermove', { clientX: 50, clientY: 10 }));
    centerEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 50, clientY: 10 }));
    expect(doc.getById(hc.id)).toMatchObject({ x: 40, y: 60 });
    expect(viewport.offsetX()).toBeCloseTo(-50, 5);
    expect(viewport.offsetY()).toBeCloseTo(-10, 5);
  });
});
