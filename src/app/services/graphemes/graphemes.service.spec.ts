import { TestBed } from '@angular/core/testing';

import { GraphemesService } from './graphemes.service';
import { HeadGrapheme } from './models/head.model';
import { MovementGrapheme } from './models/movement.model';

describe('GraphemesService', () => {
  let service: GraphemesService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GraphemesService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should automatically compute AABB union for head attachments extending beyond head', () => {
    service.addHeadGrapheme(100, 200);
    const head = service.graphemes[0] as HeadGrapheme;

    // Base head footprint is [-550..550, -550..550]
    expect(head.getEffectiveMaxFootprint()).toEqual({ left: -550, right: 550, top: -550, bottom: 550 });

    // Add right ear (02), left ear (03), and neck (27)
    head.addAttach(2);
    head.addAttach(3);
    head.addAttach(27);

    expect(head.getEffectiveMaxFootprint()).toEqual({ left: -730, right: 730, top: -550, bottom: 1050 });
    expect(service.calculateRotatedGraphemeFootprintOnCanvas(head)).toEqual({
      minX: -630,
      maxX: 830,
      minY: -350,
      maxY: 1250
    });
  });

  it('should resolve precomposed movement icons from config.json', () => {
    const movements = service.getMovementGraphemes();
    expect(movements[0].src).toBe('assets/params/precomposed/movement/01.svg');
    expect(movements[1].src).toBe('assets/params/precomposed/movement/02.svg');
    expect(movements[2].src).toBe('assets/params/movement/03.svg');

    service.addMovementGrapheme(1, 0, 0);
    service.addMovementGrapheme(3, 0, 0);
    expect(service.getGraphemeIconSrc(service.graphemes[0] as MovementGrapheme)).toBe('assets/params/precomposed/movement/01.svg');
    expect(service.getGraphemeIconSrc(service.graphemes[1] as MovementGrapheme)).toBe('assets/params/movement/03.svg');
  });

  it('should resolve location flip pairs from config.json', () => {
    expect(service.getLocationFlipPartner(1)).toBeNull();
    expect(service.getLocationFlipPartner(2)).toBe(3);
    expect(service.getLocationFlipPartner(3)).toBe(2);
    expect(service.getLocationFlipPartner(4)).toBe(5);
    expect(service.getLocationFlipPartner(5)).toBe(4);
  });

  it('should flip rotated movement and handconf graphemes across the screen vertical axis', () => {
    service.addMovementGrapheme(10, 0, 0, 270, false);
    const movement = service.graphemes[0] as MovementGrapheme;
    const beforeCorners = service.calculateRotatedGraphemeCorners(movement);

    movement.toggleFlipped();

    expect(movement.styleData.flipped).toBe(true);
    expect(movement.rotation).toBe(90);

    const afterCorners = service.calculateRotatedGraphemeCorners(movement);
    // Horizontal screen-space mirror swaps left/right corners and negates x while preserving y
    expect(afterCorners.topLeft.x).toBeCloseTo(-beforeCorners.topRight.x, 5);
    expect(afterCorners.topLeft.y).toBeCloseTo(beforeCorners.topRight.y, 5);
    expect(afterCorners.topRight.x).toBeCloseTo(-beforeCorners.topLeft.x, 5);
    expect(afterCorners.topRight.y).toBeCloseTo(beforeCorners.topLeft.y, 5);
    expect(afterCorners.bottomLeft.x).toBeCloseTo(-beforeCorners.bottomRight.x, 5);
    expect(afterCorners.bottomLeft.y).toBeCloseTo(beforeCorners.bottomRight.y, 5);
    expect(afterCorners.bottomRight.x).toBeCloseTo(-beforeCorners.bottomLeft.x, 5);
    expect(afterCorners.bottomRight.y).toBeCloseTo(beforeCorners.bottomLeft.y, 5);

    // Flipping again restores original state
    movement.toggleFlipped();
    expect(movement.styleData.flipped).toBe(false);
    expect(movement.rotation).toBe(270);

    // Also verify unrotated (0°), 180°, and arbitrary angle (45°) on handconf
    service.addHandconfGrapheme(13, 0, 0, 0, false);
    const unrotated = service.graphemes[1];
    (unrotated as any).toggleFlipped();
    expect(unrotated.styleData.flipped).toBe(true);
    expect(unrotated.rotation).toBe(0);

    (unrotated as any).setRotation(45);
    (unrotated as any).toggleFlipped();
    expect(unrotated.styleData.flipped).toBe(false);
    expect(unrotated.rotation).toBe(315);

    (unrotated as any).setRotation(180);
    (unrotated as any).toggleFlipped();
    expect(unrotated.styleData.flipped).toBe(true);
    expect(unrotated.rotation).toBe(180);
  });

  it('should handle negative and fractional rotations cleanly when flipping', () => {
    service.addMovementGrapheme(10, 0, 0, 45.5, false, false);
    const movement = service.graphemes[0] as MovementGrapheme;

    movement.toggleFlipped();
    expect(movement.rotation).toBeCloseTo(314.5, 5);
    expect(movement.styleData.flipped).toBe(true);

    movement.toggleFlipped();
    expect(movement.rotation).toBeCloseTo(45.5, 5);
    expect(movement.styleData.flipped).toBe(false);

    movement.setRotation(720, false, false);
    movement.toggleFlipped();
    expect(movement.rotation).toBe(0);
    expect(Object.is(movement.rotation, -0)).toBe(false);
  });
});
