import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { LayersPanel } from './layers-panel';

describe('LayersPanel', () => {
  it('should render layers in document order, emit add/export events, and identify add button descendants', () => {
    const doc = TestBed.inject(SignDocumentService);
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    doc.appendGraphemes([a, b]);

    const fixture = TestBed.createComponent(LayersPanel);
    let addRect: DOMRect | undefined;
    let exportCount = 0;

    fixture.componentInstance.addGraphemeRequested.subscribe((rect) => {
      addRect = rect;
    });
    fixture.componentInstance.exportRequested.subscribe(() => {
      exportCount++;
    });
    fixture.detectChanges();

    const rows = Array.from(fixture.nativeElement.querySelectorAll('.panel-layer'));
    expect(rows.map((el) => (el as HTMLElement).getAttribute('data-grapheme-id'))).toEqual([a.id, b.id]);

    const addBtn: HTMLButtonElement = fixture.nativeElement.querySelector('#panel-add-button');
    const addText: HTMLElement = addBtn.querySelector('.add-text')!;
    const exportBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.export-button');

    expect(fixture.componentInstance.containsAddButton(addBtn)).toBe(true);
    expect(fixture.componentInstance.containsAddButton(addText)).toBe(true);
    expect(fixture.componentInstance.containsAddButton(exportBtn)).toBe(false);
    expect(fixture.componentInstance.containsAddButton(null)).toBe(false);

    addBtn.click();
    expect(addRect).toBeDefined();

    exportBtn.click();
    expect(exportCount).toBe(1);
  });
});
