import { TestBed } from '@angular/core/testing';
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

    selection.deselectAll();
    expect(selection.hasSelection()).toBe(false);
    expect(selection.mainSelectedId()).toBeNull();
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

  it('should prune missing grapheme IDs and removed attachments', () => {
    const head = doc.createHead(0, 0, [2, 3]);
    doc.appendGraphemes([head]);

    selection.selectOnly(head.id);
    selection.selectAttachment(head.id, 2);
    expect(selection.selectedAttachmentId()).toBe(2);

    doc.updateGrapheme(head.id, (g) => (g.type === 'head' ? { ...g, attachmentIds: [3] } : g));
    selection.pruneMissingIds();
    expect(selection.selectedAttachmentId()).toBeNull();

    doc.removeGraphemes([head.id]);
    selection.pruneMissingIds();
    expect(selection.hasSelection()).toBe(false);
  });
});
