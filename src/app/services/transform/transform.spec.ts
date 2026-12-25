import { TestBed } from '@angular/core/testing';
import { type GraphemeId } from '../grapheme-specs/grapheme.interface';
import { SelectionService } from '../selection/selection';
import { SignDocumentService } from '../sign-document/sign-document';
import { UndoRedoService } from '../undo/undo-redo';
import { ViewportService } from '../viewport/viewport';
import { TransformService, type RotationModifiers } from './transform';

const NO_MODS: RotationModifiers = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

describe('TransformService', () => {
  let doc: SignDocumentService;
  let selection: SelectionService;
  let viewport: ViewportService;
  let undoRedo: UndoRedoService;
  let transform: TransformService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    doc = TestBed.inject(SignDocumentService);
    selection = TestBed.inject(SelectionService);
    viewport = TestBed.inject(ViewportService);
    undoRedo = TestBed.inject(UndoRedoService);
    transform = TestBed.inject(TransformService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
  });

  afterEach(() => {
    transform.cancelKeyboardTransform();
    document.documentElement.style.removeProperty('cursor');
  });

  it('should handle pointer move lifecycle with sub-pixel residue and locked guards', () => {
    const unlocked = doc.createHandconf(13, 100, 100);
    const locked = doc.createHandconf(14, 0, 0, 0, false, true, true);
    doc.appendGraphemes([unlocked, locked]);

    expect(transform.startPointerMove('missing' as GraphemeId, false)).toBe(false);
    expect(transform.startPointerMove(locked.id, false)).toBe(false);

    viewport.zoomAtGraphemePoint(2 / viewport.scale());
    expect(transform.startPointerMove(unlocked.id, false)).toBe(true);
    expect(transform.mode()).toBe('pointer-move');

    // At scale 2, +0.9px -> +0.45 world (rounds to 0, stored in residue).
    transform.updatePointerMove(0.9, 0);
    expect(doc.getById(unlocked.id)?.x).toBe(100);

    // Another +0.9px -> total +0.9 world (rounds to +1).
    transform.updatePointerMove(0.9, 0);
    expect(doc.getById(unlocked.id)?.x).toBe(101);

    transform.endPointerMove();
    expect(transform.mode()).toBe('idle');
    expect(undoRedo.undoStack().length).toBe(1);

    // Starting and ending without movement does not push an undo command.
    expect(transform.startPointerMove(unlocked.id, false)).toBe(true);
    transform.endPointerMove();
    expect(undoRedo.undoStack().length).toBe(1);
  });

  it('should handle pointer rotation snapping and touch cursor visibility', () => {
    const hc = doc.createHandconf(13, 0, 0, 0);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);

    const center = viewport.graphemeToClient({ x: 0, y: 0 });
    expect(transform.startPointerRotate(center.x + 100, center.y, 'touch')).toBe(true);
    expect(transform.showRotationCursor()).toBe(false);

    // Move to ~37 deg clockwise from +X axis.
    const rad = (37 * Math.PI) / 180;
    const x = center.x + Math.cos(rad) * 100;
    const y = center.y + Math.sin(rad) * 100;

    transform.updatePointerRotate(x, y, NO_MODS);
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 37 });

    transform.refreshRotationSnap({ ...NO_MODS, ctrlKey: true });
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 35 });

    transform.refreshRotationSnap({ ...NO_MODS, shiftKey: true });
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 45 });

    transform.refreshRotationSnap({ ...NO_MODS, altKey: true });
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 0 });

    transform.refreshRotationSnap({ ...NO_MODS, metaKey: true });
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 35 });

    transform.endPointerRotate();
    expect(transform.mode()).toBe('idle');
    expect(undoRedo.undoStack().length).toBe(1);
  });

  it('should step-rotate selected unlocked rotatable graphemes with wrap-around', () => {
    const hc = doc.createHandconf(13, 0, 0, 358);
    const locked = doc.createHandconf(14, 0, 0, 0, false, true, true);
    const loc = doc.createLocation(1);
    doc.appendGraphemes([hc, locked, loc]);
    selection.selectAll();

    transform.stepRotateSelected(5);
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 0 });
    expect(doc.getById(locked.id)).toMatchObject({ rotation: 0 });

    transform.stepRotateSelected(45);
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 45 });
    expect(undoRedo.undoStack().length).toBe(2);
  });

  it('should support keyboard modal move with axis constraints, guide lines, and re-entry guard', async () => {
    const a = doc.createHandconf(13, 100, 200);
    const b = doc.createHandconf(14, 300, 400);
    doc.appendGraphemes([a, b]);
    selection.setSelection([a.id, b.id], a.id);

    transform.handlePointerMove(100, 100, NO_MODS);
    transform.startKeyboardMove();
    expect(transform.mode()).toBe('keyboard-move');

    const scale = viewport.scale();
    transform.handlePointerMove(100 + 50 * scale, 100 + 30 * scale, NO_MODS);
    expect(doc.getById(a.id)).toMatchObject({ x: 150, y: 230 });

    // Re-entering startKeyboardMove while already moving must not overwrite start entries.
    transform.startKeyboardMove();
    expect(doc.getById(a.id)).toMatchObject({ x: 150, y: 230 });

    transform.toggleAxisConstraint('x');
    expect(doc.getById(a.id)).toMatchObject({ x: 150, y: 200 });
    expect(transform.axisGuideLines().length).toBe(2);
    expect(transform.axisGuideLines().find((line) => line.primary)?.axis).toBe('x');

    transform.toggleAxisConstraint('y');
    expect(doc.getById(a.id)).toMatchObject({ x: 100, y: 230 });

    transform.toggleAxisConstraint('y');
    expect(transform.axisConstraint()).toBe('none');
    expect(transform.axisGuideLines()).toEqual([]);

    // Cancel restores exact original start positions even after re-entry attempt.
    transform.cancelKeyboardTransform();
    expect(doc.getById(a.id)).toMatchObject({ x: 100, y: 200 });
    expect(doc.getById(b.id)).toMatchObject({ x: 300, y: 400 });
    expect(undoRedo.undoStack().length).toBe(0);

    // Apply commits undo command.
    transform.handlePointerMove(100, 100, NO_MODS);
    transform.startKeyboardMove();
    transform.handlePointerMove(100 + 20 * scale, 100, NO_MODS);
    transform.applyKeyboardTransform();
    expect(doc.getById(a.id)).toMatchObject({ x: 120, y: 200 });
    expect(undoRedo.undoStack().length).toBe(1);

    await undoRedo.undo();
    expect(doc.getById(a.id)).toMatchObject({ x: 100, y: 200 });
  });

  it('should support keyboard modal rotate, gizmo geometry, cursor hiding, and mode switching', () => {
    const hc = doc.createHandconf(13, 0, 0, 0);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);

    const center = viewport.graphemeToClient({ x: 0, y: 0 });
    transform.handlePointerMove(center.x + 100, center.y, NO_MODS);
    transform.startKeyboardRotate();
    TestBed.tick();

    expect(transform.mode()).toBe('keyboard-rotate');
    expect(transform.rotationGizmo()).not.toBeNull();
    expect(document.documentElement.style.cursor).toBe('none');

    transform.allowCursorReplacement.set(false);
    TestBed.tick();
    expect(document.documentElement.style.cursor).toBe('');
    transform.allowCursorReplacement.set(true);

    // Switching to keyboard move cancels rotation first.
    transform.handlePointerMove(center.x, center.y + 100, NO_MODS);
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 90 });

    transform.startKeyboardMove();
    expect(transform.mode()).toBe('keyboard-move');
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 0 });

    // Switching back to keyboard rotate cancels move first.
    transform.startKeyboardRotate();
    expect(transform.mode()).toBe('keyboard-rotate');
    transform.cancelKeyboardTransform();
    expect(transform.mode()).toBe('idle');
    expect(transform.rotationGizmo()).toBeNull();
  });

  it('should support per-session coalescing and revert-to-start in commitFieldMove/Rotation', async () => {
    const hc = doc.createHandconf(13, 10, 20, 30);
    doc.appendGraphemes([hc]);

    // Session 1 moves 10 -> 50 -> back to 10.
    transform.commitFieldMove(hc.id, 10, 20, 50, 20, 'session-1');
    expect(doc.getById(hc.id)?.x).toBe(50);
    transform.commitFieldMove(hc.id, 10, 20, 10, 20, 'session-1');
    expect(doc.getById(hc.id)?.x).toBe(10);
    expect(undoRedo.undoStack().length).toBe(1);

    // Session 2 creates a distinct undo entry.
    transform.commitFieldMove(hc.id, 10, 20, 80, 20, 'session-2');
    expect(undoRedo.undoStack().length).toBe(2);

    // Rotation session: unfinalized then revert to start.
    transform.commitFieldRotation(hc.id, 30, 365.4, false, 'rot-1');
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 365.4 });
    transform.commitFieldRotation(hc.id, 30, 30, true, 'rot-1');
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 30 });
    expect(undoRedo.undoStack().length).toBe(3);

    // Separate rotation session creates another entry.
    transform.commitFieldRotation(hc.id, 30, 365.4, true, 'rot-2');
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 5 });
    expect(undoRedo.undoStack().length).toBe(4);

    await undoRedo.undo();
    expect(doc.getById(hc.id)).toMatchObject({ rotation: 30 });
  });

  it('should add graphemes from all menu categories and handle attachments', async () => {
    transform.addGraphemeFromMenu('handconf', 13, { x: 10, y: 20 });
    transform.addGraphemeFromMenu('movement', 7, { x: 30, y: 40 });
    transform.addGraphemeFromMenu('plane', -1, { x: 50, y: 60 });
    transform.addGraphemeFromMenu('location', 0, { x: 70, y: 80 });
    transform.addGraphemeFromMenu('location', 1, { x: 90, y: 100 });
    transform.addGraphemeFromMenu('faceexp', 0, { x: 110, y: 120 });

    expect(doc.graphemes().map((g) => g.type)).toEqual([
      'handconf',
      'movement',
      'plane',
      'location',
      'head',
      'head',
    ]);

    const headId = doc.graphemes()[5].id;
    selection.selectOnly(headId);
    const beforeAttachCount = (doc.getById(headId) as { attachmentIds: readonly number[] }).attachmentIds.length;

    transform.addGraphemeFromMenu('attach', 2, { x: 0, y: 0 });
    expect((doc.getById(headId) as { attachmentIds: readonly number[] }).attachmentIds.length)
      .toBe(beforeAttachCount + 1);

    // Duplicate attachment is ignored.
    const stackSize = undoRedo.undoStack().length;
    transform.addAttachment(headId, 2);
    expect(undoRedo.undoStack().length).toBe(stackSize);

    selection.selectAttachment(headId, 2);
    transform.removeSelectedAttachment();
    expect((doc.getById(headId) as { attachmentIds: readonly number[] }).attachmentIds.includes(2)).toBe(false);
    expect(selection.selectedAttachmentId()).toBeNull();

    await undoRedo.undo();
    expect((doc.getById(headId) as { attachmentIds: readonly number[] }).attachmentIds.includes(2)).toBe(true);
  });

  it('should flip, lock, duplicate, delete, and reorder graphemes with undo/redo', async () => {
    const hc = doc.createHandconf(13, 0, 0, 30, false);
    const loc = doc.createLocation(2, 10, 10);
    const locked = doc.createHandconf(1, 0, 0, 0, false, true, true);
    doc.appendGraphemes([hc, loc, locked]);

    transform.toggleFlip(hc.id);
    expect(doc.getById(hc.id)).toMatchObject({ flipped: true, rotation: 330 });

    selection.setSelection([hc.id, loc.id, locked.id], hc.id);
    transform.flipSelected();
    expect(doc.getById(hc.id)).toMatchObject({ flipped: false, rotation: 30 });
    expect(doc.getById(loc.id)).toMatchObject({ specId: 3 });

    // toggleLockSelected drives all selected items to opposite of main (unlocked -> locked).
    transform.toggleLockSelected();
    expect(doc.getById(hc.id)?.locked).toBe(true);
    expect(doc.getById(loc.id)?.locked).toBe(true);
    expect(doc.getById(locked.id)?.locked).toBe(true);

    transform.toggleLock(hc.id);
    transform.toggleLock(loc.id);
    expect(doc.getById(hc.id)?.locked).toBe(false);

    // Duplicate skips locked items and shifts unlocked clones by +50/+50.
    selection.setSelection([hc.id, locked.id], hc.id);
    transform.duplicateSelected();
    expect(doc.graphemes().length).toBe(4);
    const clone = doc.graphemes()[3];
    expect(clone).toMatchObject({ type: 'handconf', specId: 13, x: 50, y: 50, locked: false });
    expect(selection.mainSelectedId()).toBe(clone.id);

    transform.duplicateOne(locked.id);
    expect(doc.graphemes().length).toBe(4);

    // Delete skips locked items.
    transform.deleteOne(locked.id);
    expect(doc.graphemes().length).toBe(4);
    selection.setSelection([clone.id, locked.id], clone.id);
    transform.deleteSelected();
    expect(doc.graphemes().length).toBe(3);

    // Z-order undo/redo.
    expect(transform.moveGraphemeToIndexWithUndo(hc.id, 2)).toBe(true);
    expect(doc.getOrder()).toEqual([loc.id, locked.id, hc.id]);
    expect(transform.moveGraphemeToIndexWithUndo(hc.id, 2)).toBe(false);

    selection.selectOnly(loc.id);
    expect(transform.shiftSelectedZOrderWithUndo('front')).toBe(true);
    expect(doc.getOrder()).toEqual([locked.id, hc.id, loc.id]);

    await undoRedo.undo();
    expect(doc.getOrder()).toEqual([loc.id, locked.id, hc.id]);
  });
});
