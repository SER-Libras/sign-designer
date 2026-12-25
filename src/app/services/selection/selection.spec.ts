import { TestBed } from '@angular/core/testing';
import { type GraphemeId } from '../grapheme-specs/grapheme.interface';
import { SignDocumentService } from '../sign-document/sign-document';
import { SelectionService } from './selection';

describe('SelectionService', () => {
  let doc: SignDocumentService;
  let selection: SelectionService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    doc = TestBed.inject(SignDocumentService);
    selection = TestBed.inject(SelectionService);
  });

  it('should handle single, multi, invert, and select-all selection flows', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    selection.selectOnly(a.id);
    expect(selection.selectedIds()).toEqual([a.id]);
    expect(selection.mainSelectedId()).toBe(a.id);

    selection.toggleMultiSelect(b.id);
    expect(selection.selectedIds()).toEqual([a.id, b.id]);
    expect(selection.mainSelectedId()).toBe(b.id);

    selection.invertSelection();
    expect(selection.selectedIds()).toEqual([c.id]);
    expect(selection.mainSelectedId()).toBe(c.id);

    selection.selectAll();
    expect(selection.selectedIds()).toEqual([a.id, b.id, c.id]);
    expect(selection.mainSelectedId()).toBe(c.id);

    selection.selectOnly(null);
    expect(selection.hasSelection()).toBe(false);
    expect(selection.mainSelectedId()).toBeNull();
  });

  it('should handle selectOnly on same main ID and selectLast', () => {
    selection.selectLast();
    expect(selection.mainSelectedId()).toBeNull();

    const head = doc.createHead(0, 0, [2, 3]);
    const other = doc.createHandconf(1);
    doc.appendGraphemes([head, other]);

    selection.selectLast();
    expect(selection.mainSelectedId()).toBe(other.id);

    selection.selectOnly(head.id);
    selection.selectAttachment(head.id, 2);
    selection.toggleMultiSelect(other.id);

    // Re-promote head and keep attachment cleared on promotion.
    selection.toggleMultiSelect(head.id);
    selection.selectAttachment(head.id, 3);
    selection.selectOnly(head.id);
    expect(selection.selectedIds()).toEqual([head.id]);
    expect(selection.selectedAttachmentId()).toBe(3);
  });

  it('should handle toggleMultiSelect promotion and allowDeselectMain flag', () => {
    const head = doc.createHead(0, 0, [2]);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([head, b, c]);

    selection.selectOnly(head.id);
    selection.selectAttachment(head.id, 2);

    // allowDeselectMain = false keeps main selected and preserves attachment.
    selection.toggleMultiSelect(head.id, false);
    expect(selection.selectedIds()).toEqual([head.id]);
    expect(selection.mainSelectedId()).toBe(head.id);
    expect(selection.selectedAttachmentId()).toBe(2);

    // Adding another item promotes it to main and clears attachment.
    selection.toggleMultiSelect(b.id);
    expect(selection.selectedIds()).toEqual([head.id, b.id]);
    expect(selection.mainSelectedId()).toBe(b.id);
    expect(selection.selectedAttachmentId()).toBeNull();

    // Clicking non-main selected item promotes it to main.
    selection.toggleMultiSelect(head.id);
    expect(selection.selectedIds()).toEqual([b.id, head.id]);
    expect(selection.mainSelectedId()).toBe(head.id);

    // Clicking main with allowDeselectMain = true removes it and falls back to last remaining.
    selection.toggleMultiSelect(head.id, true);
    expect(selection.selectedIds()).toEqual([b.id]);
    expect(selection.mainSelectedId()).toBe(b.id);

    // Removing the last selected item clears main.
    selection.toggleMultiSelect(b.id, true);
    expect(selection.selectedIds()).toEqual([]);
    expect(selection.mainSelectedId()).toBeNull();
  });

  it('should filter invalid IDs and deduplicate in setSelection', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    doc.appendGraphemes([a, b]);

    selection.setSelection([a.id, 'missing' as GraphemeId, a.id, b.id], 'missing' as GraphemeId);
    expect(selection.selectedIds()).toEqual([a.id, b.id]);
    expect(selection.mainSelectedId()).toBe(b.id);

    selection.setSelection([a.id, b.id], a.id);
    expect(selection.mainSelectedId()).toBe(a.id);

    selection.setSelection(['missing' as GraphemeId], null);
    expect(selection.selectedIds()).toEqual([]);
    expect(selection.mainSelectedId()).toBeNull();
  });

  it('should update mainSelectedId appropriately on deselect and deselectMany', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    selection.deselectMany([]);
    selection.setSelection([a.id, b.id, c.id], b.id);

    // Removing secondary leaves main unchanged.
    selection.deselect(a.id);
    expect(selection.selectedIds()).toEqual([b.id, c.id]);
    expect(selection.mainSelectedId()).toBe(b.id);

    // Removing main falls back to last remaining.
    selection.deselect(b.id);
    expect(selection.selectedIds()).toEqual([c.id]);
    expect(selection.mainSelectedId()).toBe(c.id);

    selection.deselectMany([c.id]);
    expect(selection.selectedIds()).toEqual([]);
    expect(selection.mainSelectedId()).toBeNull();
  });

  it('should handle selectAll from empty and invertSelection from empty/full', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    doc.appendGraphemes([a, b]);

    selection.invertSelection();
    expect(selection.selectedIds()).toEqual([a.id, b.id]);
    expect(selection.mainSelectedId()).toBe(b.id);

    selection.invertSelection();
    expect(selection.selectedIds()).toEqual([]);
    expect(selection.mainSelectedId()).toBeNull();

    selection.selectAll();
    expect(selection.selectedIds()).toEqual([a.id, b.id]);
    expect(selection.mainSelectedId()).toBe(b.id);

    // Preserves valid main selection when calling selectAll again.
    selection.setSelection([a.id], a.id);
    selection.selectAll();
    expect(selection.selectedIds()).toEqual([a.id, b.id]);
    expect(selection.mainSelectedId()).toBe(a.id);
  });

  it('should preserve selection when graphemes are reordered', () => {
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    selection.selectOnly(a.id);
    selection.toggleMultiSelect(c.id);
    doc.reorderGraphemes([c.id, b.id, a.id]);

    expect(selection.mainSelectedId()).toBe(c.id);
    expect(selection.selectedIds()).toEqual([a.id, c.id]);
    expect(selection.selectedGraphemes().map((g) => g.id)).toEqual([c.id, a.id]);
  });

  it('should auto-select parent head on selectAttachment and prune missing IDs and attachments', () => {
    const head = doc.createHead(0, 0, [2, 3]);
    const other = doc.createHandconf(1);
    doc.appendGraphemes([head, other]);

    selection.selectOnly(other.id);
    selection.selectAttachment(head.id, 2);
    expect(selection.mainSelectedId()).toBe(head.id);
    expect(selection.selectedAttachmentId()).toBe(2);

    selection.clearAttachment();
    expect(selection.selectedAttachmentId()).toBeNull();
    expect(selection.mainSelectedId()).toBe(head.id);

    selection.selectAttachment(head.id, 2);
    doc.updateGrapheme(head.id, (g) => (g.type === 'head' ? { ...g, attachmentIds: [3] } : g));
    selection.pruneMissingIds();
    expect(selection.selectedAttachmentId()).toBeNull();

    doc.removeGraphemes([head.id]);
    selection.pruneMissingIds();
    expect(selection.hasSelection()).toBe(false);
    expect(selection.mainSelectedGrapheme()).toBeNull();
  });
});
