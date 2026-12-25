import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../../../services/selection/selection';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { SvgAssetService } from '../../../../services/svg-asset/svg-asset';
import { UndoRedoService } from '../../../../services/undo/undo-redo';
import { ViewportService } from '../../../../services/viewport/viewport';
import { LayerItem } from './layer-item';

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

describe('LayerItem', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render unique input IDs per grapheme and selection classes', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const a = doc.createHandconf(13, 10, 20, 45);
    const b = doc.createHandconf(14, 30, 40, 90);
    doc.appendGraphemes([a, b]);
    selection.setSelection([a.id, b.id], a.id);

    const fixtureA = TestBed.createComponent(LayerItem);
    fixtureA.componentRef.setInput('grapheme', a);
    fixtureA.detectChanges();

    const fixtureB = TestBed.createComponent(LayerItem);
    fixtureB.componentRef.setInput('grapheme', b);
    fixtureB.detectChanges();

    const idA = fixtureA.nativeElement.querySelector('input').getAttribute('id');
    const idB = fixtureB.nativeElement.querySelector('input').getAttribute('id');
    expect(idA).not.toBe(idB);
    expect(fixtureA.nativeElement.querySelector('.panel-layer-main-selection')).toBeTruthy();
    expect(fixtureB.nativeElement.querySelector('.panel-layer-secondary-selection')).toBeTruthy();
  });

  it('should make inputs readOnly and show only unlock button when locked', () => {
    const doc = TestBed.inject(SignDocumentService);
    const locked = doc.createHandconf(13, 10, 20, 0, false, true, true);
    doc.appendGraphemes([locked]);

    const fixture = TestBed.createComponent(LayerItem);
    fixture.componentRef.setInput('grapheme', locked);
    fixture.detectChanges();

    const inputs: HTMLInputElement[] = Array.from(fixture.nativeElement.querySelectorAll('input'));
    expect(inputs.every((input) => input.readOnly)).toBe(true);

    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    expect(buttons.length).toBe(1);
    expect(buttons[0].getAttribute('aria-label')).toContain('Desbloquear');
  });

  it('should ignore empty numeric input and create separate undo steps across edit sessions', () => {
    const doc = TestBed.inject(SignDocumentService);
    const undoRedo = TestBed.inject(UndoRedoService);
    const hc = doc.createHandconf(13, 10, 20, 30);
    doc.appendGraphemes([hc]);

    const fixture = TestBed.createComponent(LayerItem);
    fixture.componentRef.setInput('grapheme', hc);
    fixture.detectChanges();

    const xInput: HTMLInputElement = fixture.nativeElement.querySelector(`#layer-x-${hc.id}`);
    const rotInput: HTMLInputElement = fixture.nativeElement.querySelector(`#layer-rot-${hc.id}`);

    // Session 1: clearing input must NOT reset x to 0; typing 40 then 50 coalesces into 1 undo step.
    xInput.dispatchEvent(new FocusEvent('focus'));
    xInput.value = '';
    xInput.dispatchEvent(new Event('input'));
    expect(doc.getById(hc.id)?.x).toBe(10);

    xInput.value = '40';
    xInput.dispatchEvent(new Event('input'));
    xInput.value = '50';
    xInput.dispatchEvent(new Event('change'));
    expect(doc.getById(hc.id)?.x).toBe(50);
    expect(undoRedo.undoStack().length).toBe(1);

    // Session 2: a fresh focus->change session creates a second distinct undo step.
    fixture.componentRef.setInput('grapheme', doc.getById(hc.id)!);
    fixture.detectChanges();
    xInput.dispatchEvent(new FocusEvent('focus'));
    xInput.value = '80';
    xInput.dispatchEvent(new Event('change'));
    expect(doc.getById(hc.id)?.x).toBe(80);
    expect(undoRedo.undoStack().length).toBe(2);

    // Rotation clamps & rounds on change.
    fixture.componentRef.setInput('grapheme', doc.getById(hc.id)!);
    fixture.detectChanges();
    rotInput.dispatchEvent(new FocusEvent('focus'));
    rotInput.value = '375.4';
    rotInput.dispatchEvent(new Event('change'));
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 15 });
  });

  it('should coalesce scrub edits and restore start position when scrubbed back to delta 0', () => {
    const doc = TestBed.inject(SignDocumentService);
    const viewport = TestBed.inject(ViewportService);
    const undoRedo = TestBed.inject(UndoRedoService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 2048, 1024));

    const hc = doc.createHandconf(13, 100, 200, 0);
    doc.appendGraphemes([hc]);

    const fixture = TestBed.createComponent(LayerItem);
    fixture.componentRef.setInput('grapheme', hc);
    fixture.detectChanges();

    const xForm: HTMLElement = fixture.nativeElement.querySelectorAll('form')[0];
    xForm.dispatchEvent(makePointerEvent('pointerdown', { clientX: 100 }));
    xForm.dispatchEvent(makePointerEvent('pointermove', { clientX: 150 }));
    expect(doc.getById(hc.id)?.x).toBe(150);

    // Scrub back to origin restores x = 100 and keeps single coalesced undo entry.
    xForm.dispatchEvent(makePointerEvent('pointermove', { clientX: 100 }));
    expect(doc.getById(hc.id)?.x).toBe(100);
    xForm.dispatchEvent(makePointerEvent('pointerup', { clientX: 100 }));
    expect(undoRedo.undoStack().length).toBe(1);
  });

  it('should render paired location flip icon state and emit addAttachRequested on head', () => {
    const doc = TestBed.inject(SignDocumentService);
    const assets = TestBed.inject(SvgAssetService);
    assets.seedCache('icons/flip_large_unflipped.svg', '<svg data-flip="primary"></svg>');
    assets.seedCache('icons/flip_large_flipped.svg', '<svg data-flip="secondary"></svg>');

    const loc = doc.createLocation(2);
    doc.appendGraphemes([loc]);
    const locFixture = TestBed.createComponent(LayerItem);
    locFixture.componentRef.setInput('grapheme', loc);
    locFixture.detectChanges();
    expect(locFixture.nativeElement.querySelector('svg[data-flip="primary"]')).toBeTruthy();

    (locFixture.nativeElement.querySelector('button[title="Virar"]') as HTMLButtonElement).click();
    locFixture.componentRef.setInput('grapheme', doc.getById(loc.id)!);
    locFixture.detectChanges();
    expect(locFixture.nativeElement.querySelector('svg[data-flip="secondary"]')).toBeTruthy();

    const head = doc.createHead(0, 0, []);
    doc.appendGraphemes([head]);
    const headFixture = TestBed.createComponent(LayerItem);
    headFixture.componentRef.setInput('grapheme', head);
    let emitted = false;
    headFixture.componentInstance.addAttachRequested.subscribe(() => {
      emitted = true;
    });
    headFixture.detectChanges();
    (headFixture.nativeElement.querySelector('button[title="Adicionar anexo"]') as HTMLButtonElement).click();
    expect(emitted).toBe(true);
  });

  it('should guard double-tap lookAt after button press and ignore double-tap on input/button', () => {
    vi.useFakeTimers();
    const doc = TestBed.inject(SignDocumentService);
    const viewport = TestBed.inject(ViewportService);
    const lookAtSpy = vi.spyOn(viewport, 'lookAtGrapheme');

    const hc = doc.createHandconf(13, 0, 0);
    doc.appendGraphemes([hc]);
    const fixture = TestBed.createComponent(LayerItem);
    fixture.componentRef.setInput('grapheme', hc);
    fixture.detectChanges();

    const card: HTMLElement = fixture.nativeElement.querySelector('.panel-layer');
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const lockBtn: HTMLButtonElement = fixture.nativeElement.querySelector('button[title="Bloquear"]');

    // Double-tapping inside an input does NOT call lookAtGrapheme.
    input.dispatchEvent(makePointerEvent('pointerdown'));
    input.dispatchEvent(makePointerEvent('pointerup'));
    vi.advanceTimersByTime(100);
    input.dispatchEvent(makePointerEvent('pointerdown'));
    input.dispatchEvent(makePointerEvent('pointerup'));
    expect(lookAtSpy).not.toHaveBeenCalled();

    // Pressing an action button guards card double-tap for 500ms.
    lockBtn.click();
    vi.advanceTimersByTime(100);
    card.dispatchEvent(makePointerEvent('pointerdown'));
    card.dispatchEvent(makePointerEvent('pointerup'));
    vi.advanceTimersByTime(100);
    card.dispatchEvent(makePointerEvent('pointerdown'));
    card.dispatchEvent(makePointerEvent('pointerup'));
    expect(lookAtSpy).not.toHaveBeenCalled();

    // After 500ms, card double-tap invokes lookAtGrapheme.
    vi.advanceTimersByTime(600);
    card.dispatchEvent(makePointerEvent('pointerdown'));
    card.dispatchEvent(makePointerEvent('pointerup'));
    vi.advanceTimersByTime(100);
    card.dispatchEvent(makePointerEvent('pointerdown'));
    card.dispatchEvent(makePointerEvent('pointerup'));
    expect(lookAtSpy).toHaveBeenCalledWith(hc.id);
  });
});
