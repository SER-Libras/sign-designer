import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { SelectionService } from '../../../../services/selection/selection';
import { ViewportService } from '../../../../services/viewport/viewport';
import { GraphemeToolbar } from './grapheme-toolbar';

describe('GraphemeToolbar', () => {
  it('should render semantic action buttons for the main selected grapheme', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const hand = doc.createHandconf(13, 0, 0);
    doc.appendGraphemes([hand]);
    selection.selectOnly(hand.id);

    const fixture = TestBed.createComponent(GraphemeToolbar);
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button.toolbar-item');
    expect(buttons.length).toBe(5);
  });
});
