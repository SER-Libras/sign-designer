import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../selection/selection';
import { SignDocumentService } from '../../sign-document/sign-document';
import {
  AddGraphemesCommand,
  FlipGraphemesCommand,
  ModifyHeadAttachmentCommand,
  MoveGraphemesCommand,
  RemoveGraphemesCommand,
  ReorderGraphemesCommand,
  RotateGraphemesCommand,
  SetGraphemesLockCommand,
} from './grapheme-commands';

describe('grapheme-commands', () => {
  let doc: SignDocumentService;
  let selection: SelectionService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    doc = TestBed.inject(SignDocumentService);
    selection = TestBed.inject(SelectionService);
  });

  it('should undo and redo AddGraphemesCommand restoring selection', () => {
    const existing = doc.createHandconf(1);
    doc.appendGraphemes([existing]);
    selection.selectOnly(existing.id);

    const added = doc.createHandconf(13);
    const entries = doc.appendGraphemes([added]);
    selection.selectOnly(added.id);

    const cmd = new AddGraphemesCommand(
      'Adicionar',
      entries,
      doc,
      selection,
      [existing.id],
      existing.id,
      [added.id],
      added.id,
    );

    cmd.undo();
    expect(doc.getOrder()).toEqual([existing.id]);
    expect(selection.selectedIds()).toEqual([existing.id]);
    expect(selection.mainSelectedId()).toBe(existing.id);

    cmd.redo();
    expect(doc.getOrder()).toEqual([existing.id, added.id]);
    expect(selection.selectedIds()).toEqual([added.id]);
    expect(selection.mainSelectedId()).toBe(added.id);
  });

  it('should undo and redo RemoveGraphemesCommand preserving exact layer indices', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);
    selection.setSelection([a.id, c.id], c.id);

    const removed = doc.removeGraphemes([a.id, c.id]);
    selection.deselectMany([a.id, c.id]);

    const cmd = new RemoveGraphemesCommand('Excluir', removed, doc, selection, [a.id, c.id], c.id);

    cmd.undo();
    expect(doc.getOrder()).toEqual([a.id, b.id, c.id]);
    expect(selection.selectedIds()).toEqual([a.id, c.id]);
    expect(selection.mainSelectedId()).toBe(c.id);

    cmd.redo();
    expect(doc.getOrder()).toEqual([b.id]);
    expect(selection.hasSelection()).toBe(false);
  });

  it('should undo, redo, and coalesce ReorderGraphemesCommand', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    const c1 = new ReorderGraphemesCommand('R1', [a.id, b.id, c.id], [b.id, a.id, c.id], doc, 'order');
    const c2 = new ReorderGraphemesCommand('R2', [b.id, a.id, c.id], [c.id, b.id, a.id], doc, 'order');
    const c3 = new ReorderGraphemesCommand('R3', [c.id, b.id, a.id], [a.id, c.id, b.id], doc, null);

    expect(c1.mergeWith(c2)).toBe(true);
    expect(c1.mergeWith(c3)).toBe(false);
    expect(c3.mergeWith(c2)).toBe(false);

    c1.redo();
    expect(doc.getOrder()).toEqual([c.id, b.id, a.id]);
    c1.undo();
    expect(doc.getOrder()).toEqual([a.id, b.id, c.id]);
  });

  it('should undo, redo, and coalesce MoveGraphemesCommand only for matching keys and IDs', () => {
    const a = doc.createHandconf(1, 0, 0);
    const b = doc.createHandconf(2, 10, 10);
    doc.appendGraphemes([a, b]);

    const m1 = new MoveGraphemesCommand('M1', [{ id: a.id, fromX: 0, fromY: 0, toX: 10, toY: 20 }], doc, 'k1');
    const m2 = new MoveGraphemesCommand('M2', [{ id: a.id, fromX: 10, fromY: 20, toX: 50, toY: 60 }], doc, 'k1');
    const wrongKey = new MoveGraphemesCommand('M3', [{ id: a.id, fromX: 50, fromY: 60, toX: 70, toY: 80 }], doc, 'k2');
    const wrongId = new MoveGraphemesCommand('M4', [{ id: b.id, fromX: 10, fromY: 10, toX: 20, toY: 20 }], doc, 'k1');
    const wrongLen = new MoveGraphemesCommand('M5', [
      { id: a.id, fromX: 0, fromY: 0, toX: 1, toY: 1 },
      { id: b.id, fromX: 10, fromY: 10, toX: 11, toY: 11 },
    ], doc, 'k1');

    expect(m1.mergeWith(wrongKey)).toBe(false);
    expect(m1.mergeWith(wrongId)).toBe(false);
    expect(m1.mergeWith(wrongLen)).toBe(false);
    expect(m1.mergeWith(m2)).toBe(true);

    m1.redo();
    expect(doc.getById(a.id)).toMatchObject({ x: 50, y: 60 });
    m1.undo();
    expect(doc.getById(a.id)).toMatchObject({ x: 0, y: 0 });
  });

  it('should undo, redo, and coalesce RotateGraphemesCommand across rotatable types', () => {
    const hc = doc.createHandconf(13, 0, 0, 0);
    const mov = doc.createMovement(7, 0, 0, 10);
    const plane = doc.createPlane(0, 0, 20);
    const head = doc.createHead(0, 0);
    doc.appendGraphemes([hc, mov, plane, head]);

    const r1 = new RotateGraphemesCommand('Rot1', [
      { id: hc.id, oldAngle: 0, newAngle: 30 },
      { id: mov.id, oldAngle: 10, newAngle: 40 },
      { id: plane.id, oldAngle: 20, newAngle: 50 },
      { id: head.id, oldAngle: 0, newAngle: 90 },
    ], doc, 'rot-k');
    const r2 = new RotateGraphemesCommand('Rot2', [
      { id: hc.id, oldAngle: 30, newAngle: 90 },
      { id: mov.id, oldAngle: 40, newAngle: 100 },
      { id: plane.id, oldAngle: 50, newAngle: 110 },
      { id: head.id, oldAngle: 0, newAngle: 90 },
    ], doc, 'rot-k');

    expect(r1.mergeWith(r2)).toBe(true);
    r1.redo();
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 90 });
    expect(doc.getById(mov.id)).toMatchObject({ rotation: 100 });
    expect(doc.getById(plane.id)).toMatchObject({ rotation: 110 });
    expect(doc.getById(head.id)?.type).toBe('head');

    r1.undo();
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 0 });
    expect(doc.getById(mov.id)).toMatchObject({ rotation: 10 });
    expect(doc.getById(plane.id)).toMatchObject({ rotation: 20 });

    const nonMerge = new RotateGraphemesCommand('Other', [{ id: hc.id, oldAngle: 0, newAngle: 15 }], doc, 'rot-k');
    expect(r1.mergeWith(nonMerge)).toBe(false);
  });

  it('should undo and redo FlipGraphemesCommand for direct mirrors and location pair swaps', () => {
    const hc = doc.createHandconf(13, 0, 0, 30, false);
    const loc = doc.createLocation(2);
    doc.appendGraphemes([hc, loc]);

    const cmd = new FlipGraphemesCommand('Virar', [
      { kind: 'direct', id: hc.id, fromFlipped: false, toFlipped: true, fromRotation: 30, toRotation: 330 },
      { kind: 'location', id: loc.id, fromSpecId: 2, toSpecId: 3 },
    ], doc);

    cmd.redo();
    expect(doc.getById(hc.id)).toMatchObject({ flipped: true, rotation: 330 });
    expect(doc.getById(loc.id)).toMatchObject({ specId: 3 });

    cmd.undo();
    expect(doc.getById(hc.id)).toMatchObject({ flipped: false, rotation: 30 });
    expect(doc.getById(loc.id)).toMatchObject({ specId: 2 });
  });

  it('should undo and redo SetGraphemesLockCommand', () => {
    const a = doc.createHandconf(1, 0, 0, 0, false, true, false);
    const b = doc.createHandconf(2, 0, 0, 0, false, true, true);
    doc.appendGraphemes([a, b]);

    const cmd = new SetGraphemesLockCommand('Bloquear', [
      { id: a.id, oldLocked: false, newLocked: true },
      { id: b.id, oldLocked: true, newLocked: true },
    ], doc);

    cmd.redo();
    expect(doc.getById(a.id)?.locked).toBe(true);
    expect(doc.getById(b.id)?.locked).toBe(true);

    cmd.undo();
    expect(doc.getById(a.id)?.locked).toBe(false);
    expect(doc.getById(b.id)?.locked).toBe(true);
  });

  it('should undo and redo ModifyHeadAttachmentCommand for add and remove operations', () => {
    const head = doc.createHead(0, 0, [2]);
    doc.appendGraphemes([head]);
    selection.selectOnly(head.id);

    const addCmd = new ModifyHeadAttachmentCommand('Add', head.id, 3, 'add', doc, selection);
    addCmd.redo();

    // Calling redo twice must not duplicate the attachment.
    addCmd.redo();
    expect(doc.getById(head.id)).toMatchObject({ attachmentIds: [2, 3] });

    selection.selectAttachment(head.id, 3);
    addCmd.undo();
    expect(doc.getById(head.id)).toMatchObject({ attachmentIds: [2] });
    expect(selection.selectedAttachmentId()).toBeNull();

    const removeCmd = new ModifyHeadAttachmentCommand('Rem', head.id, 2, 'remove', doc, selection);
    removeCmd.redo();
    expect(doc.getById(head.id)).toMatchObject({ attachmentIds: [] });
    removeCmd.undo();
    expect(doc.getById(head.id)).toMatchObject({ attachmentIds: [2] });
  });
});
