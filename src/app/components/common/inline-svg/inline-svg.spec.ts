import { TestBed } from '@angular/core/testing';
import { SvgAssetService } from '../../../services/svg-asset/svg-asset';
import { InlineSvg } from './inline-svg';

describe('InlineSvg', () => {
  it('should mount cached SVG markup inline', () => {
    const assets = TestBed.inject(SvgAssetService);
    assets.seedCache('icons/test.svg', '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');

    const fixture = TestBed.createComponent(InlineSvg);
    fixture.componentRef.setInput('src', 'icons/test.svg');
    fixture.detectChanges();

    const mounted = fixture.nativeElement.querySelector('svg');
    expect(mounted).toBeTruthy();
    expect(mounted.querySelector('circle')).toBeTruthy();
  });
});
