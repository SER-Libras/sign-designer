import { TestBed } from '@angular/core/testing';
import { SvgAssetService } from './svg-asset';

describe('SvgAssetService', () => {
  let service: SvgAssetService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SvgAssetService);
  });

  it('should return seeded SVG markup from cache', async () => {
    service.seedCache('icons/plus.svg', '<svg></svg>');
    expect(service.getCached('icons/plus.svg')).toBe('<svg></svg>');
    await expect(service.getSvg('icons/plus.svg')).resolves.toBe('<svg></svg>');
  });
});
