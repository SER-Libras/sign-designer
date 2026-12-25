import { TestBed } from '@angular/core/testing';
import { ExportService } from '../../../services/export/export';
import { SelectionService } from '../../../services/selection/selection';
import { ShortcutsService } from '../../../services/shortcuts/shortcuts';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { TransformService } from '../../../services/transform/transform';
import { ViewportService } from '../../../services/viewport/viewport';
import { Designer } from './designer';

describe('Designer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should defer creating the default grapheme until the canvas viewport is measured', () => {
    const fixture = TestBed.createComponent(Designer);
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);

    fixture.detectChanges();
    expect(doc.graphemes().length).toBe(0);
    expect(selection.mainSelectedId()).toBeNull();

    viewport.updateCanvasRect(new DOMRect(0, 0, 896, 672));
    fixture.detectChanges();

    expect(doc.graphemes().length).toBe(1);
    expect(doc.graphemes()[0]).toMatchObject({ type: 'handconf', specId: 13 });
    expect(selection.mainSelectedId()).toBe(doc.graphemes()[0].id);
  });

  it('should wire keyboard shortcuts for transform, selection, undo/redo announcements, zoom, and export', async () => {
    const fixture = TestBed.createComponent(Designer);
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const shortcuts = TestBed.inject(ShortcutsService);
    const transform = TestBed.inject(TransformService);
    const viewport = TestBed.inject(ViewportService);
    const exportService = TestBed.inject(ExportService);

    const exportSpy = vi.spyOn(exportService, 'export').mockResolvedValue(undefined);

    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    fixture.detectChanges();

    const hc = doc.graphemes()[0];
    expect(hc).toBeTruthy();

    // Flip via F shortcut.
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'f' }));
    fixture.detectChanges();
    expect(doc.getById(hc.id)).toMatchObject({ flipped: true });

    // Undo updates aria-live announcement.
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sr-only').textContent).toContain('Desfeito:');

    // Redo updates aria-live announcement.
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true }));
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sr-only').textContent).toContain('Refeito:');

    // Modal move G + X + Escape.
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'g' }));
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'x' }));
    expect(transform.mode()).toBe('keyboard-move');
    expect(transform.axisConstraint()).toBe('x');
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(transform.mode()).toBe('idle');

    // Duplicate & selection shortcuts.
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true }));
    expect(doc.graphemes().length).toBe(2);
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }));
    expect(selection.selectedIds().length).toBe(2);
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'A', ctrlKey: true, shiftKey: true }));
    expect(selection.hasSelection()).toBe(false);
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'i', ctrlKey: true }));
    expect(selection.selectedIds().length).toBe(2);

    // Zoom & export shortcuts (zoomIn = 1.25x, zoomOut = 0.75x).
    const scaleBefore = viewport.scale();
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: '=', ctrlKey: true }));
    expect(viewport.scale()).toBeCloseTo(scaleBefore * 1.25, 5);
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: '-', ctrlKey: true }));
    expect(viewport.scale()).toBeCloseTo(scaleBefore * 1.25 * 0.75, 5);

    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'e', ctrlKey: true }));
    expect(exportSpy).toHaveBeenCalledTimes(1);
  });

  it('should open grapheme menu from add button, add item, close on outside click/Escape, and block context', () => {
    const fixture = TestBed.createComponent(Designer);
    const doc = TestBed.inject(SignDocumentService);
    const shortcuts = TestBed.inject(ShortcutsService);
    const viewport = TestBed.inject(ViewportService);

    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    fixture.detectChanges();

    const contextEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    fixture.nativeElement.dispatchEvent(contextEvent);
    expect(contextEvent.defaultPrevented).toBe(true);

    const addBtn: HTMLButtonElement = fixture.nativeElement.querySelector('#panel-add-button');
    addBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeTruthy();

    // Selecting Plano adds a plane and closes the menu.
    const planeBtn = Array.from(
      fixture.nativeElement.querySelectorAll('app-add-type-menu button'),
    ).find((b) => (b as HTMLButtonElement).textContent?.includes('Plano')) as HTMLButtonElement;
    planeBtn.click();
    fixture.detectChanges();
    expect(doc.graphemes().length).toBe(2);
    expect(doc.graphemes()[1].type).toBe('plane');
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeNull();

    // Shift+A opens grapheme menu, Escape closes it.
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'A', shiftKey: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeTruthy();
    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeNull();

    // Clicking outside closes menu.
    addBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeTruthy();
    document.body.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeNull();
  });

  it('should open attachment menu when pressing Shift+A with pointer over an unlocked head selection box', () => {
    const fixture = TestBed.createComponent(Designer);
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const shortcuts = TestBed.inject(ShortcutsService);
    const transform = TestBed.inject(TransformService);
    const viewport = TestBed.inject(ViewportService);

    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    fixture.detectChanges();

    const head = doc.createHead(0, 0, []);
    doc.appendGraphemes([head]);
    selection.selectOnly(head.id);
    fixture.detectChanges();

    const box = document.querySelector(`[data-selection-id="${head.id}"]`) as HTMLElement;
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 300, 300));
    transform.handlePointerMove(200, 200, { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false });

    shortcuts.handleKeydown(new KeyboardEvent('keydown', { key: 'A', shiftKey: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-add-grapheme-menu')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-add-type-menu')).toBeNull();
  });
});
