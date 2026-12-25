import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { LayerItem } from './layer-item';

describe('LayerItem', () => {
  it('should render unique input IDs per grapheme', () => {
    const doc = TestBed.inject(SignDocumentService);
    const a = doc.createHandconf(13, 10, 20, 45);
    const b = doc.createHandconf(14, 30, 40, 90);

    const fixtureA = TestBed.createComponent(LayerItem);
    fixtureA.componentRef.setInput('grapheme', a);
    fixtureA.detectChanges();

    const fixtureB = TestBed.createComponent(LayerItem);
    fixtureB.componentRef.setInput('grapheme', b);
    fixtureB.detectChanges();

    const idA = fixtureA.nativeElement.querySelector('input').getAttribute('id');
    const idB = fixtureB.nativeElement.querySelector('input').getAttribute('id');
    expect(idA).not.toBe(idB);
  });
});
