import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from '../sign-document/sign-document';
import { ViewportService } from './viewport';

describe('ViewportService', () => {
  let viewport: ViewportService;
  let doc: SignDocumentService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    viewport = TestBed.inject(ViewportService);
    doc = TestBed.inject(SignDocumentService);
  });

  it('should initialize scale to print width 2048 and adapt on resize preserving center', () => {
    viewport.updateCanvasRect(new DOMRect(100, 50, 1024, 512));
    expect(viewport.scale()).toBeCloseTo(0.5, 5);

    const centerBefore = viewport.center();
    viewport.updateCanvasRect(new DOMRect(100, 50, 1024, 1024));
    expect(viewport.scale()).toBeCloseTo(1, 5);
    expect(viewport.center().x).toBeCloseTo(centerBefore.x, 5);
    expect(viewport.center().y).toBeCloseTo(centerBefore.y, 5);
  });

  it('should round-trip coordinate conversions accurately', () => {
    viewport.updateCanvasRect(new DOMRect(50, 40, 800, 600));
    viewport.panTo(-100, 200);

    const world = { x: 123, y: -456 };
    const client = viewport.graphemeToClient(world);
    const backToWorld = viewport.clientToGrapheme(client);

    expect(backToWorld.x).toBeCloseTo(world.x, 5);
    expect(backToWorld.y).toBeCloseTo(world.y, 5);
  });

  it('should keep anchor world point fixed when zooming around a client point', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    const clientAnchor = { x: 320, y: 240 };
    const worldBefore = viewport.clientToGrapheme(clientAnchor);

    viewport.zoomAtClientPoint(2, clientAnchor.x, clientAnchor.y);

    const worldAfter = viewport.clientToGrapheme(clientAnchor);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 5);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 5);
  });

  it('should center immediately when lookAtGrapheme is called without animation', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    const hc = doc.createHandconf(13, 400, -250);
    doc.appendGraphemes([hc]);

    viewport.lookAtGrapheme(hc.id, false);
    const clientCenter = viewport.graphemeToClient({ x: 400, y: -250 });
    expect(Math.abs(clientCenter.x - 512)).toBeLessThan(200);
    expect(Math.abs(clientCenter.y - 384)).toBeLessThan(200);
  });
});
