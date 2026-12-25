import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { ViewportService } from '../../../../services/viewport/viewport';
import { CanvasGrapheme } from './canvas-grapheme';

describe('CanvasGrapheme', () => {
  it('should compute transform reactively from viewport scale and grapheme state', () => {
    const doc = TestBed.inject(SignDocumentService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const hand = doc.createHandconf(13, 100, 50, 30, true);
    const fixture = TestBed.createComponent(CanvasGrapheme);
    fixture.componentRef.setInput('grapheme', hand);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement.querySelector('.grapheme');
    expect(element.style.transform).toContain('rotate(30deg)');
    expect(element.style.transform).toContain('scaleX(-1)');
    expect(element.style.transform).toContain(`scale(${viewport.scale()})`);
  });
});
