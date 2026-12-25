import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SvgAssetService } from './svg-asset';

describe('SvgAssetService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should fetch, cache, and deduplicate concurrent in-flight SVG requests', async () => {
    let resolveFetch!: (response: Response) => void;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () => new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    TestBed.configureTestingModule({});
    const service = TestBed.inject(SvgAssetService);

    const p1 = service.getSvg('params/test.svg');
    const p2 = service.getSvg('params/test.svg');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resolveFetch(new Response('<svg id="a"></svg>', { status: 200 }));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe('<svg id="a"></svg>');
    expect(r2).toBe('<svg id="a"></svg>');
    expect(service.getCached('params/test.svg')).toBe('<svg id="a"></svg>');

    // Subsequent call returns cached value without fetching again.
    const r3 = await service.getSvg('params/test.svg');
    expect(r3).toBe('<svg id="a"></svg>');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('should reject on HTTP error and clear pending map so retries succeed', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('not found', { status: 404 }))
      .mockResolvedValueOnce(new Response('<svg id="ok"></svg>', { status: 200 }));

    TestBed.configureTestingModule({});
    const service = TestBed.inject(SvgAssetService);

    await expect(service.getSvg('params/missing.svg')).rejects.toThrow(/HTTP 404/);
    expect(service.getCached('params/missing.svg')).toBeUndefined();

    const retried = await service.getSvg('params/missing.svg');
    expect(retried).toBe('<svg id="ok"></svg>');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('should deduplicate URLs in preload', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => new Response(`<svg data-src="${String(input)}"></svg>`, { status: 200 }));

    TestBed.configureTestingModule({});
    const service = TestBed.inject(SvgAssetService);

    await service.preload(['a.svg', 'b.svg', 'a.svg']);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(service.getCached('a.svg')).toContain('a.svg');
    expect(service.getCached('b.svg')).toContain('b.svg');
  });

  it('should return empty string during SSR without calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
    });
    const service = TestBed.inject(SvgAssetService);

    const result = await service.getSvg('params/handconf/13.svg');
    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
