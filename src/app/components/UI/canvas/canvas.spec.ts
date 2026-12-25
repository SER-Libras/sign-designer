import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { Canvas } from './canvas';

describe('Canvas', () => {
  it('should keep rendered grapheme DOM order synchronized across reorders without remounting', () => {
    const doc = TestBed.inject(SignDocumentService);
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    const c = doc.createHandconf(3);
    doc.appendGraphemes([a, b, c]);

    const fixture = TestBed.createComponent(Canvas);
    fixture.detectChanges();

    const getOrderIds = (): (string | null)[] => Array.from(
      fixture.nativeElement.querySelectorAll('.canvas-graphemes-layer .grapheme'),
    ).map((el) => (el as HTMLElement).getAttribute('data-grapheme-id'));

    const nodeA = fixture.nativeElement.querySelector(`[data-grapheme-id="${a.id}"]`);
    expect(getOrderIds()).toEqual([a.id, b.id, c.id]);

    doc.reorderGraphemes([c.id, a.id, b.id]);
    fixture.detectChanges();

    expect(getOrderIds()).toEqual([c.id, a.id, b.id]);
    const nodeAAfter = fixture.nativeElement.querySelector(`[data-grapheme-id="${a.id}"]`);
    expect(nodeAAfter).toBe(nodeA);
  });
});
