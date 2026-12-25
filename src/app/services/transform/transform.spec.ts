import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../sign-document/sign-document';
import { SelectionService } from '../selection/selection';
import { UndoRedoService } from '../undo/undo-redo';
import { TransformService } from './transform';

describe('TransformService', () => {
  let doc: SignDocumentService;
  let selection: SelectionService;
  let undoRedo: UndoRedoService;
  let transform: TransformService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    doc = TestBed.inject(SignDocumentService);
    selection = TestBed.inject(SelectionService);
    undoRedo = TestBed.inject(UndoRedoService);
    transform = TestBed.inject(TransformService);
  });

  it('should skip locked graphemes cleanly when duplicating selection', () => {
    const unlocked = doc.createHandconf(13, 0, 0);
    const locked = doc.createHandconf(14, 10, 10, 0, false, true, true);
    doc.appendGraphemes([unlocked, locked]);
    selection.setSelection([unlocked.id, locked.id], unlocked.id);

    transform.duplicateSelected();

    expect(doc.graphemes().length).toBe(3);
    expect(selection.selectedIds().length).toBe(1);
    expect(undoRedo.undoStack().length).toBe(1);
  });

  it('should mirror rotated graphemes and undo/redo cleanly', async () => {
    const mov = doc.createMovement(10, 0, 0, 270, false);
    doc.appendGraphemes([mov]);
    selection.selectOnly(mov.id);

    transform.flipSelected();
    expect(doc.getById(mov.id)).toMatchObject({ flipped: true, rotation: 90 });

    await undoRedo.undo();
    expect(doc.getById(mov.id)).toMatchObject({ flipped: false, rotation: 270 });

    await undoRedo.redo();
    expect(doc.getById(mov.id)).toMatchObject({ flipped: true, rotation: 90 });
  });

  it('should support undoable z-order reordering', async () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    selection.selectOnly(a.id);
    expect(transform.shiftSelectedZOrderWithUndo('forward')).toBe(true);
    expect(doc.getOrder()).toEqual([b.id, a.id, c.id]);

    await undoRedo.undo();
    expect(doc.getOrder()).toEqual([a.id, b.id, c.id]);

    expect(transform.moveGraphemeToIndexWithUndo(c.id, 0)).toBe(true);
    expect(doc.getOrder()).toEqual([c.id, a.id, b.id]);
  });

  it('should rollback keyboard move when cancelled', () => {
    const hc = doc.createHandconf(13, 10, 20);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);

    transform.handlePointerMove(100, 100, {
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
    });
    transform.startKeyboardMove();
    transform.toggleAxisConstraint('x');
    transform.handlePointerMove(250, 300, {
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
    });

    expect(doc.getById(hc.id)?.x).not.toBe(10);
    expect(doc.getById(hc.id)?.y).toBe(20);

    transform.cancelKeyboardTransform();
    expect(doc.getById(hc.id)).toMatchObject({ x: 10, y: 20 });
    expect(undoRedo.canUndo()).toBe(false);
  });
});
