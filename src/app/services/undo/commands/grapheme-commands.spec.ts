import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../sign-document/sign-document';
import { SelectionService } from '../../selection/selection';
import { UndoRedoService } from '../undo-redo';
import {
  FlipGraphemesCommand,
  MoveGraphemesCommand,
  RemoveGraphemesCommand,
  ReorderGraphemesCommand,
} from './grapheme-commands';

describe('grapheme-commands', () => {
  let doc: SignDocumentService;
  let selection: SelectionService;
  let undoRedo: UndoRedoService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    doc = TestBed.inject(SignDocumentService);
    selection = TestBed.inject(SelectionService);
    undoRedo = TestBed.inject(UndoRedoService);
  });

  it('should undo and redo ReorderGraphemesCommand and mark document dirty', async () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);
    undoRedo.markSaved();

    const prevOrder = doc.getOrder();
    doc.reorderGraphemes([c.id, a.id, b.id]);
    const nextOrder = doc.getOrder();
    undoRedo.execute(new ReorderGraphemesCommand('Reordenar grafemas', prevOrder, nextOrder, doc));

    expect(undoRedo.isDirty()).toBe(true);
    expect(doc.getOrder()).toEqual([c.id, a.id, b.id]);

    await undoRedo.undo();
    expect(doc.getOrder()).toEqual([a.id, b.id, c.id]);
    expect(undoRedo.isDirty()).toBe(false);

    await undoRedo.redo();
    expect(doc.getOrder()).toEqual([c.id, a.id, b.id]);
    expect(undoRedo.isDirty()).toBe(true);
  });

  it('should coalesce consecutive MoveGraphemesCommand entries sharing a key', async () => {
    const a = doc.createHandconf(1, 0, 0);
    doc.appendGraphemes([a]);

    const c1 = new MoveGraphemesCommand(
      'Mover',
      [{ id: a.id, fromX: 0, fromY: 0, toX: 10, toY: 0 }],
      doc,
      `move:${a.id}`,
    );
    const c2 = new MoveGraphemesCommand(
      'Mover',
      [{ id: a.id, fromX: 10, fromY: 0, toX: 25, toY: 0 }],
      doc,
      `move:${a.id}`,
    );

    doc.updateGrapheme(a.id, (g) => ({ ...g, x: 25 }));
    undoRedo.execute(c1);
    undoRedo.execute(c2);

    expect(undoRedo.undoStack().length).toBe(1);
    await undoRedo.undo();
    expect(doc.getById(a.id)?.x).toBe(0);
    await undoRedo.redo();
    expect(doc.getById(a.id)?.x).toBe(25);
  });

  it('should flip location graphemes in-place preserving ID and layer order across undo/redo', async () => {
    const a = doc.createHandconf(1);
    const loc = doc.createLocation(2, 10, 20);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, loc, c]);
    selection.selectOnly(loc.id);

    doc.updateGrapheme(loc.id, (g) => (g.type === 'location' ? { ...g, specId: 3 } : g));
    undoRedo.execute(new FlipGraphemesCommand(
      'Virar locação',
      [{ kind: 'location', id: loc.id, fromSpecId: 2, toSpecId: 3 }],
      doc,
    ));

    expect(doc.getOrder()).toEqual([a.id, loc.id, c.id]);
    expect(doc.getById(loc.id)).toMatchObject({ type: 'location', specId: 3 });
    expect(selection.mainSelectedId()).toBe(loc.id);

    await undoRedo.undo();
    expect(doc.getOrder()).toEqual([a.id, loc.id, c.id]);
    expect(doc.getById(loc.id)).toMatchObject({ type: 'location', specId: 2 });

    await undoRedo.redo();
    expect(doc.getById(loc.id)).toMatchObject({ type: 'location', specId: 3 });
  });

  it('should restore exact layer indices when undoing RemoveGraphemesCommand', async () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);
    selection.selectOnly(b.id);

    const removed = doc.removeGraphemes([b.id]);
    selection.pruneMissingIds();
    undoRedo.execute(new RemoveGraphemesCommand('Excluir', removed, doc, selection, [b.id], b.id));

    expect(doc.getOrder()).toEqual([a.id, c.id]);
    await undoRedo.undo();
    expect(doc.getOrder()).toEqual([a.id, b.id, c.id]);
    expect(selection.mainSelectedId()).toBe(b.id);
  });
});
