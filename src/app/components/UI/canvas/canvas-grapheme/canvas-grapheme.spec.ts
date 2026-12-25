import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../../../services/selection/selection';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { CanvasGrapheme } from './canvas-grapheme';

function makePointerEvent(
  type: string,
  init: { pointerId?: number, clientX?: number, clientY?: number, ctrlKey?: boolean } = {},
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
      ctrlKey: init.ctrlKey ?? false,
    });
  }

  const fallback = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    ctrlKey: init.ctrlKey ?? false,
  });
  Object.defineProperty(fallback, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(fallback, 'pointerType', { value: 'mouse' });
  return fallback as PointerEvent;
}

describe('CanvasGrapheme', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should render head hitbox and attachments, and compute flipped/rotated transforms', () => {
    const doc = TestBed.inject(SignDocumentService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const head = doc.createHead(0, 0, [2, 3]);
    const headFixture = TestBed.createComponent(CanvasGrapheme);
    headFixture.componentRef.setInput('grapheme', head);
    headFixture.detectChanges();

    expect(headFixture.nativeElement.querySelector('.head-hitbox')).toBeTruthy();
    expect(headFixture.nativeElement.querySelectorAll('.grapheme.attach').length).toBe(2);

    const hc = doc.createHandconf(13, 0, 0, 45, true);
    const hcFixture = TestBed.createComponent(CanvasGrapheme);
    hcFixture.componentRef.setInput('grapheme', hc);
    hcFixture.detectChanges();

    const hcEl: HTMLElement = hcFixture.nativeElement.querySelector('.grapheme');
    expect(hcEl.style.transform).toContain('rotate(45deg)');
    expect(hcEl.style.transform).toContain('scaleX(-1)');
  });

  it('should only toggle head attachments when head was already main selection and not multi-selecting', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const head = doc.createHead(0, 0, [2, 3]);
    const other = doc.createHandconf(13);
    doc.appendGraphemes([head, other]);

    const fixture = TestBed.createComponent(CanvasGrapheme);
    fixture.componentRef.setInput('grapheme', head);
    fixture.detectChanges();

    const attachEl: HTMLElement = fixture.nativeElement.querySelector('[data-attach-id="2"]');

    // Head not yet selected -> tapping attachment selects head without selecting attachment.
    attachEl.dispatchEvent(makePointerEvent('pointerdown'));
    attachEl.dispatchEvent(makePointerEvent('pointerup'));
    expect(selection.mainSelectedId()).toBe(head.id);
    expect(selection.selectedAttachmentId()).toBeNull();

    // Head is now main -> tapping attachment selects attachment 2.
    attachEl.dispatchEvent(makePointerEvent('pointerdown'));
    attachEl.dispatchEvent(makePointerEvent('pointerup'));
    expect(selection.selectedAttachmentId()).toBe(2);

    // Tapping attachment 2 again toggles it off.
    attachEl.dispatchEvent(makePointerEvent('pointerdown'));
    attachEl.dispatchEvent(makePointerEvent('pointerup'));
    expect(selection.selectedAttachmentId()).toBeNull();

    // Ctrl+tap on attachment of already-main head deselects head without selecting attachment.
    selection.setSelection([other.id, head.id], head.id);
    attachEl.dispatchEvent(makePointerEvent('pointerdown', { ctrlKey: true }));
    attachEl.dispatchEvent(makePointerEvent('pointerup', { ctrlKey: true }));
    expect(selection.selectedIds()).toEqual([other.id]);
    expect(selection.selectedAttachmentId()).toBeNull();
  });

  it('should ignore tap during keyboard modal mode and multi-select on hold', () => {
    vi.useFakeTimers();
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const transform = TestBed.inject(TransformService);
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    doc.appendGraphemes([a, b]);
    selection.selectOnly(a.id);

    const fixture = TestBed.createComponent(CanvasGrapheme);
    fixture.componentRef.setInput('grapheme', b);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement.querySelector('.grapheme');

    transform.startKeyboardMove();
    el.dispatchEvent(makePointerEvent('pointerdown'));
    el.dispatchEvent(makePointerEvent('pointerup'));
    expect(selection.mainSelectedId()).toBe(a.id);
    transform.cancelKeyboardTransform();

    el.dispatchEvent(makePointerEvent('pointerdown'));
    vi.advanceTimersByTime(500);
    el.dispatchEvent(makePointerEvent('pointerup'));
    expect(selection.selectedIds()).toEqual([a.id, b.id]);
  });

  it('should move unlocked grapheme on drag and pan viewport when dragging a locked grapheme', () => {
    const doc = TestBed.inject(SignDocumentService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 2048, 1024));
    viewport.panTo(0, 0);

    const unlocked = doc.createHandconf(13, 100, 100);
    const locked = doc.createHandconf(14, 0, 0, 0, false, true, true);
    doc.appendGraphemes([unlocked, locked]);

    const unlockedFixture = TestBed.createComponent(CanvasGrapheme);
    unlockedFixture.componentRef.setInput('grapheme', unlocked);
    unlockedFixture.detectChanges();
    const unlockedEl: HTMLElement = unlockedFixture.nativeElement.querySelector('.grapheme');

    unlockedEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    unlockedEl.dispatchEvent(makePointerEvent('pointermove', { clientX: 25, clientY: 15 }));
    unlockedEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 25, clientY: 15 }));
    expect(doc.getById(unlocked.id)).toMatchObject({ x: 125, y: 115 });

    const lockedFixture = TestBed.createComponent(CanvasGrapheme);
    lockedFixture.componentRef.setInput('grapheme', locked);
    lockedFixture.detectChanges();
    const lockedEl: HTMLElement = lockedFixture.nativeElement.querySelector('.grapheme');

    lockedEl.dispatchEvent(makePointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    lockedEl.dispatchEvent(makePointerEvent('pointermove', { clientX: 40, clientY: 20 }));
    lockedEl.dispatchEvent(makePointerEvent('pointerup', { clientX: 40, clientY: 20 }));
    expect(doc.getById(locked.id)).toMatchObject({ x: 0, y: 0 });
    expect(viewport.offsetX()).toBeCloseTo(-40, 5);
    expect(viewport.offsetY()).toBeCloseTo(-20, 5);
  });
});
