import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../sign-document/sign-document';
import { SvgAssetService } from '../svg-asset/svg-asset';
import { UndoRedoService } from '../undo/undo-redo';
import { ExportService } from './export';

describe('ExportService', () => {
  let exportService: ExportService;
  let doc: SignDocumentService;
  let assets: SvgAssetService;
  let undoRedo: UndoRedoService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    exportService = TestBed.inject(ExportService);
    doc = TestBed.inject(SignDocumentService);
    assets = TestBed.inject(SvgAssetService);
    undoRedo = TestBed.inject(UndoRedoService);
  });

  it('should replace CSS color variables with standalone hex colors on export', () => {
    const input =
      '<svg><path style="stroke:var(--color-stroke);fill:none"/>' +
      '<circle style="fill:var(--color-movement)"/></svg>';
    const resolved = exportService.resolveExportColors(input);
    expect(resolved).toContain('stroke:#000000');
    expect(resolved).toContain('fill:#ff0000');
    expect(resolved).not.toContain('var(--color-');
  });

  it('should return a clean empty SVG when there are no graphemes', async () => {
    const markup = await exportService.buildSvgMarkup([]);
    expect(markup).toContain('width="0"');
    expect(markup).toContain('height="0"');
    expect(markup).not.toContain('NaN');
  });

  it('should preserve reordered grapheme sequence and place head attachments right after their head', async () => {
    assets.seedCache(
      'params/head/head.svg',
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="10" cy="10" r="5" style="stroke:var(--color-stroke)"/></svg>',
    );
    assets.seedCache(
      'params/attach/02.svg',
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0,0 L10,10" style="stroke:var(--color-stroke)"/></svg>',
    );
    assets.seedCache(
      'params/handconf/13.svg',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" style="stroke:var(--color-stroke)"/></svg>',
    );

    const head = doc.createHead(0, 0, [2]);
    const hand = doc.createHandconf(13, 50, 50);
    doc.appendGraphemes([head, hand]);
    doc.reorderGraphemes([hand.id, head.id]);

    let savedMarkup = '';
    exportService.setFileSaver((markup) => {
      savedMarkup = markup;
    });

    await exportService.export();
    expect(undoRedo.isDirty()).toBe(false);

    const parsed = new DOMParser().parseFromString(savedMarkup, 'image/svg+xml');
    const groups = Array.from(parsed.documentElement.querySelectorAll(':scope > g'));
    expect(groups.length).toBe(3);
    expect(groups[0].getAttribute('data-grapheme-id')).toBe(hand.id);
    expect(groups[1].getAttribute('data-grapheme-id')).toBe(head.id);
    expect(groups[2].getAttribute('data-attach-id')).toBe('2');
    expect(savedMarkup).toContain('#000000');
    expect(savedMarkup).not.toContain('var(--color-');
  });
});
