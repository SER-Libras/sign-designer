import { TestBed } from '@angular/core/testing';
import { GraphemeSpecsService } from '../grapheme-specs/grapheme-specs';
import { SignDocumentService } from '../sign-document/sign-document';
import { SvgAssetService } from '../svg-asset/svg-asset';
import { UndoRedoService } from '../undo/undo-redo';
import { ExportService } from './export';

describe('ExportService', () => {
  let exportService: ExportService;
  let doc: SignDocumentService;
  let specs: GraphemeSpecsService;
  let assets: SvgAssetService;
  let undoRedo: UndoRedoService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    exportService = TestBed.inject(ExportService);
    doc = TestBed.inject(SignDocumentService);
    specs = TestBed.inject(GraphemeSpecsService);
    assets = TestBed.inject(SvgAssetService);
    undoRedo = TestBed.inject(UndoRedoService);
  });

  it('should produce a 0x0 SVG for an empty document', async () => {
    const svg = await exportService.buildSvgMarkup([]);
    expect(svg).toContain('width="0"');
    expect(svg).toContain('height="0"');
  });

  it('should resolve CSS custom properties to standalone hex export colors', () => {
    const raw = '<path stroke="var(--color-stroke)" fill="var(--color-movement)"/>';
    const resolved = exportService.resolveExportColors(raw);
    expect(resolved).toBe('<path stroke="#000000" fill="#ff0000"/>');
  });

  it('should compute bounding box with 50px margin, strip empty defs/metadata, and export in z-order', async () => {
    const hc = doc.createHandconf(13, 0, 0, 0, false);
    const mov = doc.createMovement(7, 200, 100, 0, false);
    doc.appendGraphemes([hc, mov]);

    assets.seedCache(
      specs.getSvgSrc(hc),
      '<svg xmlns="http://www.w3.org/2000/svg"><defs/><metadata/><path stroke="var(--color-stroke)"/></svg>',
    );
    assets.seedCache(
      specs.getSvgSrc(mov),
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"/></defs>' +
      '<path stroke="var(--color-movement)"/></svg>',
    );

    const markup = await exportService.buildSvgMarkup();
    const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const root = parsed.documentElement;

    const b1 = specs.calculateRotatedBoundsOnCanvas(hc);
    const b2 = specs.calculateRotatedBoundsOnCanvas(mov);
    const expectedWidth = Math.ceil(Math.max(b1.maxX, b2.maxX) - Math.min(b1.minX, b2.minX) + 100);
    const expectedHeight = Math.ceil(Math.max(b1.maxY, b2.maxY) - Math.min(b1.minY, b2.minY) + 100);

    expect(root.getAttribute('width')).toBe(String(expectedWidth));
    expect(root.getAttribute('height')).toBe(String(expectedHeight));

    const groups = Array.from(root.querySelectorAll('g[data-grapheme-id]'));
    expect(groups.map((g) => g.getAttribute('data-grapheme-id'))).toEqual([hc.id, mov.id]);

    // Empty defs/metadata stripped on first group, non-empty defs kept on second.
    expect(groups[0].querySelector('defs')).toBeNull();
    expect(groups[0].querySelector('metadata')).toBeNull();
    expect(groups[1].querySelector('defs')).not.toBeNull();
    expect(markup).toContain('#000000');
    expect(markup).toContain('#ff0000');
  });

  it('should compute accurate affine transform matrix for rotated and flipped graphemes', async () => {
    const hc = doc.createHandconf(13, 100, 200, 90, true);
    assets.seedCache(specs.getSvgSrc(hc), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>');

    const markup = await exportService.buildSvgMarkup([hc]);
    const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const group = parsed.querySelector('g[data-grapheme-id]')!;
    const transform = group.getAttribute('transform')!;
    const match = transform.match(/^matrix\(([^)]+)\)$/);
    expect(match).toBeTruthy();

    const [a, b, c, d] = match![1].split(' ').map(Number);

    // Rotate(90) * Scale(-1, 1) = [cos -sin; sin cos] * [-1 0; 0 1] = [0 -1; -1 0] -> SVG [a b c d] = [0 -1 -1 0].
    expect(a).toBeCloseTo(0, 5);
    expect(b).toBeCloseTo(-1, 5);
    expect(c).toBeCloseTo(-1, 5);
    expect(d).toBeCloseTo(0, 5);
  });

  it('should export head graphemes with their attachments in order', async () => {
    const head = doc.createHead(0, 0, [2, 3]);
    assets.seedCache(specs.getSvgSrc(head), '<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>');
    assets.seedCache(specs.getAttachmentSvgSrc(2), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1"/></svg>');
    assets.seedCache(specs.getAttachmentSvgSrc(3), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M2 2"/></svg>');

    const markup = await exportService.buildSvgMarkup([head]);
    const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const groups = Array.from(parsed.documentElement.children);
    expect(groups.length).toBe(3);
    expect(groups[0].getAttribute('data-grapheme-id')).toBe(head.id);
    expect(groups[1].getAttribute('data-attach-id')).toBe('2');
    expect(groups[2].getAttribute('data-attach-id')).toBe('3');
  });

  it('should throw when a required SVG is missing from cache', async () => {
    const hc = doc.createHandconf(13);
    vi.spyOn(assets, 'preload').mockResolvedValue(undefined);
    vi.spyOn(assets, 'getCached').mockReturnValue(undefined);

    await expect(exportService.buildSvgMarkup([hc])).rejects.toThrow(/No cached SVG found/);
  });

  it('should invoke custom fileSaver and mark UndoRedoService saved on export()', async () => {
    const saver = vi.fn();
    exportService.setFileSaver(saver);
    undoRedo.execute({
      description: 'Edit',
      category: 'document',
      undo: () => undefined,
      redo: () => undefined,
    });
    expect(undoRedo.isDirty()).toBe(true);

    await exportService.export([], 'custom.svg');
    expect(saver).toHaveBeenCalledTimes(1);
    expect(saver.mock.calls[0][1]).toBe('custom.svg');
    expect(undoRedo.isDirty()).toBe(false);
  });
});
