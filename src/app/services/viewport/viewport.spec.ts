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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should initialize scale to print width 2048 and ignore 0x0 rects', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 0, 0));
    expect(viewport.scale()).toBe(1);
    expect(viewport.isClientPointOverCanvas(0, 0)).toBe(true);

    viewport.updateCanvasRect(new DOMRect(100, 50, 1024, 512));
    expect(viewport.scale()).toBeCloseTo(0.5, 5);
  });

  it('should preserve world height in landscape and world width in portrait on resize', () => {
    viewport.updateCanvasRect(new DOMRect(100, 50, 1024, 512));
    expect(viewport.scale()).toBeCloseTo(0.5, 5);

    const centerBefore = viewport.center();
    viewport.updateCanvasRect(new DOMRect(100, 50, 1024, 1024));
    expect(viewport.scale()).toBeCloseTo(1, 5);
    expect(viewport.center().x).toBeCloseTo(centerBefore.x, 5);
    expect(viewport.center().y).toBeCloseTo(centerBefore.y, 5);

    // Portrait resize preserves world width (1024 / 1 = 1024).
    viewport.updateCanvasRect(new DOMRect(0, 0, 512, 1024));
    expect(viewport.scale()).toBeCloseTo(0.5, 5);
    expect(viewport.center().x).toBeCloseTo(centerBefore.x, 5);
    expect(viewport.center().y).toBeCloseTo(centerBefore.y, 5);
  });

  it('should pan, center, and recover safely from NaN offsets', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 800, 600));
    viewport.panTo(100, 200);
    viewport.panBy(50, -25);
    expect(viewport.offsetX()).toBe(50);
    expect(viewport.offsetY()).toBe(225);

    viewport.panCenterTo(300, 400);
    expect(viewport.center().x).toBeCloseTo(300, 5);
    expect(viewport.center().y).toBeCloseTo(400, 5);

    viewport.panTo(Number.NaN, Number.NaN);
    expect(viewport.offsetX()).toBe(0);
    expect(viewport.offsetY()).toBe(0);
  });

  it('should round-trip coordinate conversions and hit-test canvas bounds', () => {
    expect(viewport.isClientPointOverCanvas(100, 100)).toBe(false);

    viewport.updateCanvasRect(new DOMRect(50, 40, 800, 600));
    viewport.panTo(-100, 200);

    const world = { x: 123, y: -456 };
    const canvas = viewport.graphemeToCanvas(world);
    const backFromCanvas = viewport.canvasToGrapheme(canvas);
    expect(backFromCanvas.x).toBeCloseTo(world.x, 5);
    expect(backFromCanvas.y).toBeCloseTo(world.y, 5);

    const client = viewport.graphemeToClient(world);
    expect(viewport.clientToCanvas(client)).toEqual(canvas);
    const backToWorld = viewport.clientToGrapheme(client);
    expect(backToWorld.x).toBeCloseTo(world.x, 5);
    expect(backToWorld.y).toBeCloseTo(world.y, 5);

    expect(viewport.isClientPointOverCanvas(50, 40)).toBe(true);
    expect(viewport.isClientPointOverCanvas(850, 640)).toBe(true);
    expect(viewport.isClientPointOverCanvas(49, 40)).toBe(false);
    expect(viewport.isClientPointOverCanvas(851, 640)).toBe(false);
  });

  it('should keep anchor world point fixed when zooming around a client point or center', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    const clientAnchor = { x: 320, y: 240 };
    const worldBefore = viewport.clientToGrapheme(clientAnchor);

    viewport.zoomAtClientPoint(2, clientAnchor.x, clientAnchor.y);

    const worldAfter = viewport.clientToGrapheme(clientAnchor);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 5);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 5);

    const centerBefore = viewport.center();
    viewport.zoomAtClientPoint(1.5, Number.NaN, undefined);
    expect(viewport.center().x).toBeCloseTo(centerBefore.x, 5);
    expect(viewport.center().y).toBeCloseTo(centerBefore.y, 5);
  });

  it('should clamp scale to MIN_SCALE/MAX_SCALE and no-op at boundaries', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    viewport.zoomAtGraphemePoint(1e9);
    expect(viewport.scale()).toBe(ViewportService.MAX_SCALE);

    const offsetAtMax = viewport.offsetX();
    viewport.zoomAtGraphemePoint(2, 500, 500);
    expect(viewport.scale()).toBe(ViewportService.MAX_SCALE);
    expect(viewport.offsetX()).toBe(offsetAtMax);

    viewport.zoomAtGraphemePoint(1e-9);
    expect(viewport.scale()).toBe(ViewportService.MIN_SCALE);

    const offsetAtMin = viewport.offsetX();
    viewport.zoomAtGraphemePoint(0.5, 500, 500);
    expect(viewport.scale()).toBe(ViewportService.MIN_SCALE);
    expect(viewport.offsetX()).toBe(offsetAtMin);
  });

  it('should center immediately without animation and adjust scale when far outside range', () => {
    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    const hc = doc.createHandconf(13, 400, -250);
    doc.appendGraphemes([hc]);

    const initialScale = viewport.scale();
    viewport.lookAtGrapheme(hc.id, false);
    const clientCenter = viewport.graphemeToClient({ x: 400, y: -250 });
    expect(Math.abs(clientCenter.x - 512)).toBeLessThan(200);
    expect(Math.abs(clientCenter.y - 384)).toBeLessThan(200);
    expect(viewport.scale()).toBeCloseTo(initialScale, 5);

    // Zoom way out so lookAtGrapheme adjusts scale to fit.
    viewport.zoomAtGraphemePoint(0.01);
    viewport.lookAtGrapheme(hc.id, false);
    expect(viewport.scale()).toBeGreaterThan(initialScale * 0.5);
  });

  it('should animate lookAtGrapheme with requestAnimationFrame and cancel on pan', () => {
    let rafCallback: FrameRequestCallback | null = null;
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallback = cb;
      return 42;
    });
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    viewport.updateCanvasRect(new DOMRect(0, 0, 1024, 768));
    const hc = doc.createHandconf(13, 800, 600);
    doc.appendGraphemes([hc]);

    viewport.lookAtGrapheme(hc.id, true);
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Start frame at t = 0 and advance halfway (125ms).
    rafCallback!(0);
    rafCallback!(125);
    expect(rafSpy).toHaveBeenCalledTimes(3);

    // Panning cancels the active animation.
    viewport.panBy(10, 0);
    expect(cancelSpy).toHaveBeenCalledWith(42);

    // Run a full animation to completion.
    viewport.lookAtGrapheme(hc.id, true);
    rafCallback!(1000);
    rafCallback!(1300);
    expect(viewport.center().x).toBeGreaterThan(400);
  });
});
