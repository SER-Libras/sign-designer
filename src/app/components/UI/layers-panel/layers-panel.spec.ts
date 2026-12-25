import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../services/sign-document/sign-document';
import { LayersPanel } from './layers-panel';

describe('LayersPanel', () => {
  it('should render layers in canonical order and track reorder updates', () => {
    const doc = TestBed.inject(SignDocumentService);
    const a = doc.createHandconf(1);
    const b = doc.createHandconf(2);
    doc.appendGraphemes([a, b]);

    const fixture = TestBed.createComponent(LayersPanel);
    fixture.detectChanges();

    const getOrder = (): (string | null)[] => Array.from(
      fixture.nativeElement.querySelectorAll('.panel-layer'),
    ).map((el) => (el as HTMLElement).getAttribute('data-grapheme-id'));

    expect(getOrder()).toEqual([a.id, b.id]);

    doc.reorderGraphemes([b.id, a.id]);
    fixture.detectChanges();
    expect(getOrder()).toEqual([b.id, a.id]);
  });
});
