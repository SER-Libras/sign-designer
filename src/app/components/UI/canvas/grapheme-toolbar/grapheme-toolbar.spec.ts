import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../../../services/selection/selection';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { SvgAssetService } from '../../../../services/svg-asset/svg-asset';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { GraphemeToolbar, type AddAttachTriggerEvent } from './grapheme-toolbar';

function makePointerEvent(
  type: string,
  init: { pointerId?: number, clientX?: number, clientY?: number, shiftKey?: boolean } = {},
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
      shiftKey: init.shiftKey ?? false,
    });
  }

  const fallback = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    shiftKey: init.shiftKey ?? false,
  });
  Object.defineProperty(fallback, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(fallback, 'pointerType', { value: 'mouse' });
  return fallback as PointerEvent;
}

describe('GraphemeToolbar', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should hide when nothing is selected or during keyboard modal transform', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const transform = TestBed.inject(TransformService);
    const fixture = TestBed.createComponent(GraphemeToolbar);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.grapheme-toolbar')).toBeNull();

    const hc = doc.createHandconf(13);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.grapheme-toolbar')).toBeTruthy();

    transform.startKeyboardMove();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.grapheme-toolbar')).toBeNull();
    transform.cancelKeyboardTransform();
  });

  it('should render the exact button set for each grapheme type, locked state, and selected attachment', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const hc = doc.createHandconf(13);
    const plane = doc.createPlane();
    const head = doc.createHead(0, 0, [2]);
    const mov = doc.createMovement(1);
    const locked = doc.createHandconf(1, 0, 0, 0, false, true, true);
    doc.appendGraphemes([hc, plane, head, mov, locked]);

    const fixture = TestBed.createComponent(GraphemeToolbar);

    const getLabels = (id: typeof hc.id): (string | null)[] => {
      selection.selectOnly(id);
      fixture.detectChanges();
      return Array.from(fixture.nativeElement.querySelectorAll('button')).map(
        (btn) => (btn as HTMLButtonElement).getAttribute('aria-label'),
      );
    };

    expect(getLabels(hc.id)).toEqual([
      'Rotacionar grafema',
      'Virar grafema',
      'Bloquear grafema',
      'Duplicar grafema',
      'Excluir grafema',
    ]);
    expect(getLabels(plane.id)).toEqual([
      'Rotacionar grafema',
      'Bloquear grafema',
      'Duplicar grafema',
      'Excluir grafema',
    ]);
    expect(getLabels(head.id)).toEqual([
      'Adicionar anexo à cabeça',
      'Bloquear grafema',
      'Duplicar grafema',
      'Excluir grafema',
    ]);
    expect(getLabels(mov.id)).toEqual([
      'Bloquear grafema',
      'Duplicar grafema',
      'Excluir grafema',
    ]);
    expect(getLabels(locked.id)).toEqual(['Desbloquear grafema']);

    selection.selectAttachment(head.id, 2);
    fixture.detectChanges();
    expect(Array.from(fixture.nativeElement.querySelectorAll('button')).map(
      (btn) => (btn as HTMLButtonElement).getAttribute('aria-label'),
    )).toEqual(['Excluir anexo selecionado']);
  });

  it('should update flip icon for paired locations and anchor locked head to head instead of attachment', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    const assets = TestBed.inject(SvgAssetService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    assets.seedCache('icons/flip_unflipped.svg', '<svg data-icon="unflipped"></svg>');
    assets.seedCache('icons/flip_flipped.svg', '<svg data-icon="flipped"></svg>');

    const loc = doc.createLocation(2);
    const head = doc.createHead(0, 0, [27]);
    doc.appendGraphemes([loc, head]);

    const fixture = TestBed.createComponent(GraphemeToolbar);
    selection.selectOnly(loc.id);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg[data-icon="unflipped"]')).toBeTruthy();

    const flipBtn: HTMLButtonElement = fixture.nativeElement.querySelector('button[aria-label="Virar grafema"]');
    flipBtn.click();
    fixture.detectChanges();
    expect(doc.getById(loc.id)).toMatchObject({ specId: 3 });
    expect(fixture.nativeElement.querySelector('svg[data-icon="flipped"]')).toBeTruthy();

    // Unlocked head with selected attachment anchors above attachment.
    selection.selectAttachment(head.id, 27);
    fixture.detectChanges();
    const attachAnchorTop = (fixture.nativeElement.querySelector('.grapheme-toolbar') as HTMLElement).style.top;

    // Locking the head anchors the unlock button above the head itself, not the attachment.
    doc.updateGrapheme(head.id, (g) => ({ ...g, locked: true }));
    fixture.detectChanges();
    const headAnchorTop = (fixture.nativeElement.querySelector('.grapheme-toolbar') as HTMLElement).style.top;
    expect(headAnchorTop).not.toBe(attachAnchorTop);
  });

  it('should delegate toolbar actions to TransformService and emit addAttachRequested', () => {
    vi.useFakeTimers();
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const hc = doc.createHandconf(13, 0, 0, 0);
    const head = doc.createHead(0, 0, [2]);
    doc.appendGraphemes([hc, head]);
    selection.selectOnly(hc.id);

    const fixture = TestBed.createComponent(GraphemeToolbar);
    let attachEvent: AddAttachTriggerEvent | undefined;
    fixture.componentInstance.addAttachRequested.subscribe((event) => {
      attachEvent = event;
    });
    fixture.detectChanges();

    // Tap rotates +5 deg; Shift+tap rotates +45 deg; hold rotates +45 deg.
    const rotateBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.rotation-handle');
    rotateBtn.dispatchEvent(makePointerEvent('pointerdown'));
    rotateBtn.dispatchEvent(makePointerEvent('pointerup'));
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 5 });

    rotateBtn.dispatchEvent(makePointerEvent('pointerdown', { shiftKey: true }));
    rotateBtn.dispatchEvent(makePointerEvent('pointerup', { shiftKey: true }));
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 45 });

    rotateBtn.dispatchEvent(makePointerEvent('pointerdown'));
    vi.advanceTimersByTime(500);
    rotateBtn.dispatchEvent(makePointerEvent('pointerup'));
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 90 });

    // Duplicate & delete buttons.
    (fixture.nativeElement.querySelector('button[aria-label="Duplicar grafema"]') as HTMLButtonElement).click();
    expect(doc.graphemes().length).toBe(3);

    (fixture.nativeElement.querySelector('button[aria-label="Excluir grafema"]') as HTMLButtonElement).click();
    expect(doc.graphemes().length).toBe(2);

    // Head add-attach emits event; delete-attach removes attachment.
    selection.selectOnly(head.id);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.add-attach-button') as HTMLButtonElement).click();
    expect(attachEvent).toBeDefined();

    selection.selectAttachment(head.id, 2);
    fixture.detectChanges();
    const deleteAttachBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Excluir anexo selecionado"]',
    ) as HTMLButtonElement;
    deleteAttachBtn.click();
    expect(doc.getById(head.id)).toMatchObject({ attachmentIds: [] });
  });
});
