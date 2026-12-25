import { TestBed } from '@angular/core/testing';
import { GraphemeSpecsService } from './grapheme-specs';
import {
  type GraphemeId,
  type HandconfGrapheme,
  type HeadGrapheme,
  type LocationGrapheme,
  type MovementGrapheme,
  type PlaneGrapheme,
} from './grapheme.interface';

describe('GraphemeSpecsService', () => {
  let service: GraphemeSpecsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GraphemeSpecsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should format single-digit and multi-digit spec keys', () => {
    expect(service.formatSpecKey(1)).toBe('01');
    expect(service.formatSpecKey(9)).toBe('09');
    expect(service.formatSpecKey(13)).toBe('13');
    expect(service.formatSpecKey(100)).toBe('100');
  });

  it('should return localized display names for all five grapheme types', () => {
    const hc: HandconfGrapheme = {
      id: 'hc1' as GraphemeId,
      type: 'handconf',
      specId: 13,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };
    const loc: LocationGrapheme = {
      id: 'l1' as GraphemeId,
      type: 'location',
      specId: 2,
      x: 0,
      y: 0,
      locked: false,
    };
    const mov: MovementGrapheme = {
      id: 'm1' as GraphemeId,
      type: 'movement',
      specId: 7,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };
    const head: HeadGrapheme = {
      id: 'h1' as GraphemeId,
      type: 'head',
      x: 0,
      y: 0,
      attachmentIds: [],
      locked: false,
    };
    const plane: PlaneGrapheme = {
      id: 'p1' as GraphemeId,
      type: 'plane',
      x: 0,
      y: 0,
      rotation: 0,
      locked: false,
    };

    expect(service.getDisplayName(hc)).toBe('Configuração de mão 13');
    expect(service.getDisplayName(loc)).toBe('Locação 2');
    expect(service.getDisplayName(mov)).toBe('Movimento 7');
    expect(service.getDisplayName(head)).toBe('Cabeça');
    expect(service.getDisplayName(plane)).toBe('Plano');
  });

  it('should resolve SVG and attachment asset paths for all types', () => {
    const hc: HandconfGrapheme = {
      id: 'hc1' as GraphemeId,
      type: 'handconf',
      specId: 5,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };
    const loc: LocationGrapheme = {
      id: 'l1' as GraphemeId,
      type: 'location',
      specId: 3,
      x: 0,
      y: 0,
      locked: false,
    };
    const mov: MovementGrapheme = {
      id: 'm1' as GraphemeId,
      type: 'movement',
      specId: 1,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };
    const head: HeadGrapheme = {
      id: 'h1' as GraphemeId,
      type: 'head',
      x: 0,
      y: 0,
      attachmentIds: [],
      locked: false,
    };
    const plane: PlaneGrapheme = {
      id: 'p1' as GraphemeId,
      type: 'plane',
      x: 0,
      y: 0,
      rotation: 0,
      locked: false,
    };

    expect(service.getSvgSrc(hc)).toBe('params/handconf/05.svg');
    expect(service.getIconSrc(hc)).toBe('params/handconf/05.svg');
    expect(service.getSvgSrc(loc)).toBe('params/location/03.svg');
    expect(service.getIconSrc(loc)).toBe('params/location/03.svg');
    expect(service.getSvgSrc(mov)).toBe('params/movement/01.svg');
    expect(service.getSvgSrc(head)).toBe('params/head/head.svg');
    expect(service.getIconSrc(head)).toBe('params/head/head.svg');
    expect(service.getSvgSrc(plane)).toBe('params/plane/plane.svg');
    expect(service.getIconSrc(plane)).toBe('params/plane/plane.svg');
    expect(service.getAttachmentSvgSrc(4)).toBe('params/attach/04.svg');
  });

  it('should return sorted catalog items for all catalog categories', () => {
    const handconfs = service.getCatalogItems('handconf');
    const attaches = service.getCatalogItems('attach');
    const movements = service.getCatalogItems('movement');
    const locations = service.getCatalogItems('location');
    const faceexps = service.getCatalogItems('faceexp');

    expect(handconfs.length).toBeGreaterThan(0);
    expect(handconfs.every((item, i, arr) => i === 0 || arr[i - 1].id < item.id)).toBe(true);
    expect(handconfs[0].src).toMatch(/^params\/handconf\/\d{2}\.svg$/);

    expect(attaches.length).toBeGreaterThan(0);
    expect(attaches.every((item, i, arr) => i === 0 || arr[i - 1].id < item.id)).toBe(true);
    expect(attaches[0].src).toMatch(/^params\/precomposed\/attach\/\d{2}\.svg$/);

    expect(movements.length).toBeGreaterThan(0);
    expect(movements.every((item, i, arr) => i === 0 || arr[i - 1].id < item.id)).toBe(true);

    expect(locations.length).toBe(16);
    expect(locations[0].id).toBe(0);
    expect(locations[1].src).toBe('params/head/head.svg');

    expect(faceexps.length).toBe(24);
    expect(faceexps[0].src).toMatch(/^params\/precomposed\/faceexp\/\d{2}\.svg$/);
  });

  it('should resolve location and facial expression presets and throw on out-of-bounds index', () => {
    expect(service.getLocationPreset(0)).toMatchObject({ type: 'location', specId: 1 });
    expect(service.getLocationPreset(1)).toMatchObject({ type: 'head', attachmentIds: [] });
    expect(service.getLocationPreset(3)).toMatchObject({ type: 'head', attachmentIds: [2, 3] });
    expect(() => service.getLocationPreset(-1)).toThrow(/Invalid location preset index/);
    expect(() => service.getLocationPreset(999)).toThrow(/Invalid location preset index/);

    expect(service.getFacialExpressionPreset(0)).toMatchObject({ attachmentIds: [19] });
    expect(service.getFacialExpressionPreset(11)).toMatchObject({ attachmentIds: [13, 14, 25] });
    expect(() => service.getFacialExpressionPreset(-1)).toThrow(/Invalid facial expression preset index/);
    expect(() => service.getFacialExpressionPreset(999)).toThrow(/Invalid facial expression preset index/);
  });

  it('should compute AABB union for head attachments extending beyond head', () => {
    const baseHead: HeadGrapheme = {
      id: 'h1' as GraphemeId,
      type: 'head',
      x: 100,
      y: 200,
      locked: false,
      attachmentIds: [],
    };

    expect(service.getEffectiveMaxFootprint(baseHead)).toEqual({
      left: -550,
      right: 550,
      top: -550,
      bottom: 550,
    });

    const headWithAttachments: HeadGrapheme = {
      ...baseHead,
      attachmentIds: [2, 3, 27],
    };

    expect(service.getEffectiveMaxFootprint(headWithAttachments)).toEqual({
      left: -730,
      right: 730,
      top: -550,
      bottom: 1050,
    });
    expect(service.calculateRotatedBoundsOnCanvas(headWithAttachments)).toEqual({
      minX: -630,
      maxX: 830,
      minY: -350,
      maxY: 1250,
    });
  });

  it('should return min/max footprints, center offsets, and throw on missing spec entries', () => {
    const hc: HandconfGrapheme = {
      id: 'hc1' as GraphemeId,
      type: 'handconf',
      specId: 13,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };

    const max = service.getMaxFootprint(hc);
    const min = service.getMinFootprint(hc);
    expect(min.left).toBeGreaterThanOrEqual(max.left);
    expect(min.right).toBeLessThanOrEqual(max.right);
    expect(min.top).toBeGreaterThanOrEqual(max.top);
    expect(min.bottom).toBeLessThanOrEqual(max.bottom);
    expect(service.getCenterOffset(hc)).toEqual({ x: -max.left, y: -max.top });

    const attachMax = service.getAttachmentMaxFootprint(2);
    const attachMin = service.getAttachmentMinFootprint(2);
    expect(attachMin.left).toBeGreaterThanOrEqual(attachMax.left);
    expect(attachMin.right).toBeLessThanOrEqual(attachMax.right);
    expect(service.getAttachmentCenterOffset(2)).toEqual({ x: -attachMax.left, y: -attachMax.top });

    const invalidHc: HandconfGrapheme = { ...hc, specId: 999 };
    expect(() => service.getMaxFootprint(invalidHc)).toThrow(/Missing handconf spec entry/);
    expect(() => service.getAttachmentMaxFootprint(999)).toThrow(/Missing attach spec entry/);
  });

  it('should resolve precomposed movement icons from config.json', () => {
    const movements = service.getCatalogItems('movement');
    expect(movements[0].src).toBe('params/precomposed/movement/01.svg');
    expect(movements[1].src).toBe('params/precomposed/movement/02.svg');
    expect(movements[2].src).toBe('params/movement/03.svg');

    const mov1: MovementGrapheme = {
      id: 'm1' as GraphemeId,
      type: 'movement',
      specId: 1,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };
    const mov3: MovementGrapheme = {
      ...mov1,
      id: 'm3' as GraphemeId,
      specId: 3,
    };

    expect(service.getIconSrc(mov1)).toBe('params/precomposed/movement/01.svg');
    expect(service.getIconSrc(mov3)).toBe('params/movement/03.svg');
  });

  it('should resolve location flip pairs from config.json', () => {
    expect(service.getLocationFlipPartner(1)).toBeNull();
    expect(service.getLocationFlipPartner(2)).toBe(3);
    expect(service.getLocationFlipPartner(3)).toBe(2);
    expect(service.getLocationFlipPartner(4)).toBe(5);
    expect(service.getLocationFlipPartner(5)).toBe(4);
    expect(service.isLocationPrimaryOrientation(2)).toBe(true);
    expect(service.isLocationPrimaryOrientation(3)).toBe(false);
    expect(service.isLocationPrimaryOrientation(1)).toBe(false);
  });

  it('should mirror rotated grapheme corners horizontally across the vertical screen axis', () => {
    const movement: MovementGrapheme = {
      id: 'm10' as GraphemeId,
      type: 'movement',
      specId: 10,
      x: 0,
      y: 0,
      rotation: 270,
      flipped: false,
      locked: false,
    };

    const beforeCorners = service.calculateRotatedCorners(movement);
    const flippedMovement: MovementGrapheme = {
      ...movement,
      flipped: true,
      rotation: service.computeHorizontallyMirroredAngle(movement.rotation),
    };

    expect(flippedMovement.rotation).toBe(90);

    const afterCorners = service.calculateRotatedCorners(flippedMovement);
    expect(afterCorners.topLeft.x).toBeCloseTo(-beforeCorners.topRight.x, 5);
    expect(afterCorners.topLeft.y).toBeCloseTo(beforeCorners.topRight.y, 5);
    expect(afterCorners.topRight.x).toBeCloseTo(-beforeCorners.topLeft.x, 5);
    expect(afterCorners.topRight.y).toBeCloseTo(beforeCorners.topLeft.y, 5);
    expect(afterCorners.bottomLeft.x).toBeCloseTo(-beforeCorners.bottomRight.x, 5);
    expect(afterCorners.bottomLeft.y).toBeCloseTo(beforeCorners.bottomRight.y, 5);
    expect(afterCorners.bottomRight.x).toBeCloseTo(-beforeCorners.bottomLeft.x, 5);
    expect(afterCorners.bottomRight.y).toBeCloseTo(beforeCorners.bottomLeft.y, 5);

    expect(service.computeHorizontallyMirroredAngle(0)).toBe(0);
    expect(Object.is(service.computeHorizontallyMirroredAngle(0), -0)).toBe(false);
    expect(service.computeHorizontallyMirroredAngle(45.5)).toBeCloseTo(314.5, 5);
    expect(service.computeHorizontallyMirroredAngle(-30)).toBe(30);
    expect(service.computeHorizontallyMirroredAngle(180)).toBe(180);
    expect(service.computeHorizontallyMirroredAngle(720)).toBe(0);
    expect(Object.is(service.computeHorizontallyMirroredAngle(720), -0)).toBe(false);
  });

  it('should compute rotated footprints, bounds on canvas, and centers', () => {
    const plane: PlaneGrapheme = {
      id: 'p1' as GraphemeId,
      type: 'plane',
      x: 50,
      y: -25,
      rotation: 90,
      locked: false,
    };
    const max = service.getMaxFootprint(plane);
    const rotated = service.calculateRotatedFootprint(plane);

    // 90 deg rotation swaps X and Y extents: (x', y') = (-y, x).
    expect(rotated.minX).toBeCloseTo(-max.bottom, 5);
    expect(rotated.maxX).toBeCloseTo(-max.top, 5);
    expect(rotated.minY).toBeCloseTo(max.left, 5);
    expect(rotated.maxY).toBeCloseTo(max.right, 5);

    const bounds = service.calculateRotatedBoundsOnCanvas(plane);
    expect(bounds.minX).toBeCloseTo(50 + rotated.minX, 5);
    expect(bounds.maxX).toBeCloseTo(50 + rotated.maxX, 5);
    expect(bounds.minY).toBeCloseTo(-25 + rotated.minY, 5);
    expect(bounds.maxY).toBeCloseTo(-25 + rotated.maxY, 5);

    const center = service.calculateRotatedCenter(plane);
    expect(center.x).toBeCloseTo((rotated.minX + rotated.maxX) / 2, 5);
    expect(center.y).toBeCloseTo((rotated.minY + rotated.maxY) / 2, 5);

    const nonRot: LocationGrapheme = {
      id: 'l1' as GraphemeId,
      type: 'location',
      specId: 1,
      x: 10,
      y: 20,
      locked: false,
    };
    const locMax = service.getMaxFootprint(nonRot);
    expect(service.calculateRotatedFootprint(nonRot)).toEqual({
      minX: locMax.left,
      minY: locMax.top,
      maxX: locMax.right,
      maxY: locMax.bottom,
    });
  });

  it('should compute toolbar anchors accurately at 0, 90, 180, and 45 degrees', () => {
    expect(service.calculateToolbarAnchor(-10, -20, 30, 40, 0)).toEqual({ x: 10, y: -20 });

    const at90 = service.calculateToolbarAnchor(-10, -20, 30, 40, 90);
    expect(at90.x).toBeCloseTo(-10, 5);
    expect(at90.y).toBeCloseTo(-10, 5);

    const at180 = service.calculateToolbarAnchor(-10, -20, 30, 40, 180);
    expect(at180.x).toBeCloseTo(-10, 5);
    expect(at180.y).toBeCloseTo(-40, 5);

    const at45 = service.calculateToolbarAnchor(-100, -100, 100, 100, 45);
    expect(at45.x).toBeCloseTo(0, 5);
    expect(at45.y).toBeCloseTo(-100 * Math.SQRT2, 5);
  });

  it('should normalize negative and out-of-range angles cleanly', () => {
    expect(service.normalizeAngle(-90)).toBe(270);
    expect(service.normalizeAngle(360)).toBe(0);
    expect(service.normalizeAngle(359.6)).toBe(0);
    expect(service.normalizeAngle(-0)).toBe(0);
    expect(Object.is(service.normalizeAngle(-0), -0)).toBe(false);
    expect(service.normalizeAngle(45.5, false, false)).toBeCloseTo(45.5, 5);
    expect(service.normalizeAngle(400, true, false)).toBe(400);
    expect(service.normalizeAngle(-45.4, true, false)).toBe(-45);
  });

  it('should report capabilities, rotation, and flip state correctly for each grapheme type', () => {
    const handconf: HandconfGrapheme = {
      id: 'hc1' as GraphemeId,
      type: 'handconf',
      specId: 13,
      x: 0,
      y: 0,
      rotation: 33,
      flipped: true,
      locked: false,
    };
    const nonRotatableMov: MovementGrapheme = {
      id: 'm1' as GraphemeId,
      type: 'movement',
      specId: 1,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      locked: false,
    };
    const mov5: MovementGrapheme = {
      ...nonRotatableMov,
      id: 'm5' as GraphemeId,
      specId: 5,
    };
    const mov7: MovementGrapheme = {
      ...nonRotatableMov,
      id: 'm7' as GraphemeId,
      specId: 7,
      rotation: 15,
      flipped: true,
    };
    const unpairedLoc: LocationGrapheme = {
      id: 'l1' as GraphemeId,
      type: 'location',
      specId: 1,
      x: 0,
      y: 0,
      locked: false,
    };
    const pairedLoc: LocationGrapheme = { ...unpairedLoc, id: 'l2' as GraphemeId, specId: 2 };
    const head: HeadGrapheme = {
      id: 'h1' as GraphemeId,
      type: 'head',
      x: 0,
      y: 0,
      attachmentIds: [],
      locked: false,
    };
    const plane: PlaneGrapheme = {
      id: 'p1' as GraphemeId,
      type: 'plane',
      x: 0,
      y: 0,
      rotation: 45,
      locked: false,
    };

    expect(service.isRotatable(handconf)).toBe(true);
    expect(service.isFlippable(handconf)).toBe(true);
    expect(service.getRotation(handconf)).toBe(33);
    expect(service.isFlipped(handconf)).toBe(true);

    expect(service.isRotatable(nonRotatableMov)).toBe(false);
    expect(service.isFlippable(nonRotatableMov)).toBe(false);
    expect(service.isRotatable(mov5)).toBe(true);
    expect(service.isFlippable(mov5)).toBe(false);
    expect(service.isRotatable(mov7)).toBe(true);
    expect(service.isFlippable(mov7)).toBe(true);
    expect(service.getRotation(mov7)).toBe(15);
    expect(service.isFlipped(mov7)).toBe(true);

    expect(service.isRotatable(unpairedLoc)).toBe(false);
    expect(service.isFlippable(unpairedLoc)).toBe(false);
    expect(service.isFlippable(pairedLoc)).toBe(true);
    expect(service.getRotation(pairedLoc)).toBe(0);
    expect(service.isFlipped(pairedLoc)).toBe(false);

    expect(service.isRotatable(head)).toBe(false);
    expect(service.isFlippable(head)).toBe(false);
    expect(service.getRotation(head)).toBe(0);
    expect(service.isFlipped(head)).toBe(false);

    expect(service.isRotatable(plane)).toBe(true);
    expect(service.isFlippable(plane)).toBe(false);
    expect(service.getRotation(plane)).toBe(45);
    expect(service.isFlipped(plane)).toBe(false);
  });
});
