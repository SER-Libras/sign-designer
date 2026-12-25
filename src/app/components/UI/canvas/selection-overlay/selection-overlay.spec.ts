import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { SelectionService } from '../../../../services/selection/selection';
import { ViewportService } from '../../../../services/viewport/viewport';
import { SelectionOverlay } from './selection-overlay';

describe('SelectionOverlay', () => {
  it('should render bounding boxes only for selected graphemes', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const a = doc.createHandconf(13, 0, 0);
    const b = doc.createHandconf(14, 100, 100);
    doc.appendGraphemes([a, b]);
    selection.selectOnly(a.id);

    const fixture = TestBed.createComponent(SelectionOverlay);
    fixture.detectChanges();

    const boxes = fixture.nativeElement.querySelectorAll('.grapheme-selection-bounding-box');
    expect(boxes.length).toBe(1);
    expect(boxes[0].classList.contains('main-selection')).toBe(true);
    expect(fixture.nativeElement.querySelector('.grapheme-center')).toBeTruthy();
  });
});
