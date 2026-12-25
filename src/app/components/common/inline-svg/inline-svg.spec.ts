import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SvgAssetService } from '../../../services/svg-asset/svg-asset';
import { InlineSvg } from './inline-svg';

describe('InlineSvg', () => {
  it('should mount cached SVG markup inline and toggle fit class', () => {
    const assets = TestBed.inject(SvgAssetService);
    assets.seedCache('icons/test.svg', '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');

    const fixture = TestBed.createComponent(InlineSvg);
    fixture.componentRef.setInput('src', 'icons/test.svg');
    fixture.detectChanges();

    expect(fixture.nativeElement.classList.contains('fit-svg')).toBe(true);
    const mounted = fixture.nativeElement.querySelector('svg');
    expect(mounted).toBeTruthy();
    expect(mounted.querySelector('circle')).toBeTruthy();

    fixture.componentRef.setInput('fit', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.classList.contains('fit-svg')).toBe(false);
  });

  it('should ignore stale async responses when src changes mid-fetch', async () => {
    const assets = TestBed.inject(SvgAssetService);
    let resolveFirst!: (val: string) => void;
    let resolveSecond!: (val: string) => void;

    vi.spyOn(assets, 'getSvg').mockImplementation((src) => {
      if (src === 'slow.svg') {
        return new Promise<string>((resolve) => {
          resolveFirst = resolve;
        });
      }

      return new Promise<string>((resolve) => {
        resolveSecond = resolve;
      });
    });

    const fixture = TestBed.createComponent(InlineSvg);
    fixture.componentRef.setInput('src', 'slow.svg');
    fixture.detectChanges();

    fixture.componentRef.setInput('src', 'fast.svg');
    fixture.detectChanges();

    resolveSecond('<svg xmlns="http://www.w3.org/2000/svg" data-id="fast"></svg>');
    await Promise.resolve();
    await Promise.resolve();
    expect(fixture.nativeElement.querySelector('svg')?.getAttribute('data-id')).toBe('fast');

    // Stale response must NOT overwrite the newer SVG.
    resolveFirst('<svg xmlns="http://www.w3.org/2000/svg" data-id="slow"></svg>');
    await Promise.resolve();
    await Promise.resolve();
    expect(fixture.nativeElement.querySelector('svg')?.getAttribute('data-id')).toBe('fast');
  });

  it('should clear host on failed fetch, invalid markup, or empty src', async () => {
    const assets = TestBed.inject(SvgAssetService);
    assets.seedCache('bad.svg', '<div>not an svg</div>');
    vi.spyOn(assets, 'getSvg').mockRejectedValue(new Error('network error'));

    const fixture = TestBed.createComponent(InlineSvg);
    fixture.componentRef.setInput('src', 'bad.svg');
    fixture.detectChanges();
    expect(fixture.nativeElement.children.length).toBe(0);

    assets.seedCache('ok.svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
    fixture.componentRef.setInput('src', 'ok.svg');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('rect')).toBeTruthy();

    fixture.componentRef.setInput('src', '');
    fixture.detectChanges();
    expect(fixture.nativeElement.children.length).toBe(0);

    fixture.componentRef.setInput('src', 'fail.svg');
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    expect(fixture.nativeElement.children.length).toBe(0);
  });

  it('should avoid fetching or mounting during SSR', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
    });
    const assets = TestBed.inject(SvgAssetService);
    const spy = vi.spyOn(assets, 'getSvg');

    const fixture = TestBed.createComponent(InlineSvg);
    fixture.componentRef.setInput('src', 'icons/test.svg');
    fixture.detectChanges();

    expect(spy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.children.length).toBe(0);
  });
});
