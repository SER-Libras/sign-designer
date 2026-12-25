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
});
