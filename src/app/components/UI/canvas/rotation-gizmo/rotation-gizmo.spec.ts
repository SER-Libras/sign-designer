import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { SelectionService } from '../../../../services/selection/selection';
import { ViewportService } from '../../../../services/viewport/viewport';
import { TransformService } from '../../../../services/transform/transform';
import { RotationGizmo } from './rotation-gizmo';

describe('RotationGizmo', () => {
  it('should display rotation line and cursor when rotating with mouse', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const viewport = TestBed.inject(ViewportService);
    const transform = TestBed.inject(TransformService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 800, 600));

    const hand = doc.createHandconf(13, 0, 0);
    doc.appendGraphemes([hand]);
    selection.selectOnly(hand.id);
    transform.startPointerRotate(200, 150, 'mouse');

    const fixture = TestBed.createComponent(RotationGizmo);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#rotation-line')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#rotation-cursor')).toBeTruthy();

    transform.endPointerRotate();
  });
});
