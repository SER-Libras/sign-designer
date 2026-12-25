import { TestBed } from '@angular/core/testing';
import { GraphemeSpecsService } from './grapheme-specs';
import {
  type GraphemeId,
  type HandconfGrapheme,
  type HeadGrapheme,
  type MovementGrapheme,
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
    expect(service.computeHorizontallyMirroredAngle(720)).toBe(0);
    expect(Object.is(service.computeHorizontallyMirroredAngle(720), -0)).toBe(false);
  });

  it('should normalize negative and out-of-range angles cleanly', () => {
    expect(service.normalizeAngle(-90)).toBe(270);
    expect(service.normalizeAngle(360)).toBe(0);
    expect(service.normalizeAngle(359.7)).toBe(0);
    expect(service.normalizeAngle(-0)).toBe(0);
    expect(Object.is(service.normalizeAngle(-0), -0)).toBe(false);
    expect(service.normalizeAngle(45.5, false, false)).toBeCloseTo(45.5, 5);
  });

  it('should report capabilities correctly for each grapheme type', () => {
    const handconf: HandconfGrapheme = {
      id: 'hc1' as GraphemeId,
      type: 'handconf',
      specId: 13,
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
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

    expect(service.isRotatable(handconf)).toBe(true);
    expect(service.isFlippable(handconf)).toBe(true);
    expect(service.isRotatable(nonRotatableMov)).toBe(false);
    expect(service.isFlippable(nonRotatableMov)).toBe(false);
  });
});
