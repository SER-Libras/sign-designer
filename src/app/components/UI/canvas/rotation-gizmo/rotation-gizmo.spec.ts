import { TestBed } from '@angular/core/testing';
import { SelectionService } from '../../../../services/selection/selection';
import { SignDocumentService } from '../../../../services/sign-document/sign-document';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { RotationGizmo } from './rotation-gizmo';

describe('RotationGizmo', () => {
  it('should render primary and secondary axis guide lines during constrained keyboard move', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const transform = TestBed.inject(TransformService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const a = doc.createHandconf(13, 0, 0);
    const b = doc.createHandconf(14, 100, 100);
    doc.appendGraphemes([a, b]);
    selection.setSelection([a.id, b.id], a.id);

    const fixture = TestBed.createComponent(RotationGizmo);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.axis-line').length).toBe(0);

    transform.startKeyboardMove();
    transform.toggleAxisConstraint('x');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.x-axis-primary').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.x-axis-secondary').length).toBe(1);

    transform.toggleAxisConstraint('y');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.y-axis-primary').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.y-axis-secondary').length).toBe(1);

    transform.cancelKeyboardTransform();
  });

  it('should render rotation line and hide custom rotation cursor for touch or disabled replacement', () => {
    const doc = TestBed.inject(SignDocumentService);
    const selection = TestBed.inject(SelectionService);
    const transform = TestBed.inject(TransformService);
    const viewport = TestBed.inject(ViewportService);
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));

    const hc = doc.createHandconf(13, 0, 0);
    doc.appendGraphemes([hc]);
    selection.selectOnly(hc.id);

    const fixture = TestBed.createComponent(RotationGizmo);
    transform.startPointerRotate(600, 384, 'mouse');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#rotation-line')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#rotation-cursor')).toBeTruthy();

    transform.allowCursorReplacement.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#rotation-line')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#rotation-cursor')).toBeNull();

    transform.allowCursorReplacement.set(true);
    transform.endPointerRotate();

    transform.startPointerRotate(600, 384, 'touch');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#rotation-line')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#rotation-cursor')).toBeNull();
    transform.endPointerRotate();
  });
});
