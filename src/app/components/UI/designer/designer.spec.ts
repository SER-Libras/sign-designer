import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { SelectionService } from '../../../services/selection/selection';
import { ViewportService } from '../../../services/viewport/viewport';
import { Designer } from './designer';

describe('Designer', () => {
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
});
