import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from './sign-document';
import { type GraphemeId } from '../grapheme-specs/grapheme.interface';

describe('SignDocumentService', () => {
  let service: SignDocumentService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SignDocumentService);
  });

  it('should create all five grapheme types with unique IDs and expected defaults', () => {
    const hc = service.createHandconf(13, 10.6, -4.2, 22.4, true, true, true);
    const mov = service.createMovement(10, 0, 0, 44.7, false, true);
    const loc = service.createLocation(2, 5.4, 9.6, true, true);
    const head = service.createHead(1.2, 2.8, [2, 3, 2, 4], true, false);
    const plane = service.createPlane(3.4, 7.6, 88.6, false, true);

    const ids = new Set([hc.id, mov.id, loc.id, head.id, plane.id]);
    expect(ids.size).toBe(5);

    expect(hc).toMatchObject({
      type: 'handconf',
      specId: 13,
      x: 11,
      y: -4,
      rotation: 22,
      flipped: true,
      locked: true,
    });
    expect(mov).toMatchObject({
      type: 'movement',
      specId: 10,
      x: 0,
      y: 0,
      rotation: 45,
      flipped: false,
      locked: false,
    });
    expect(loc).toMatchObject({ type: 'location', specId: 2, x: 5, y: 10, locked: true });
    expect(head).toMatchObject({ type: 'head', x: 1, y: 3, attachmentIds: [2, 3, 4], locked: false });
    expect(plane).toMatchObject({ type: 'plane', x: 3.4, y: 7.6, rotation: 88.6, locked: true });
  });

  it('should clone all five grapheme types as unlocked copies with deep-copied head attachments', () => {
    const hc = service.createHandconf(13, 10, 20, 45, true, true, true);
    const mov = service.createMovement(7, 30, 40, 90, true, true, true);
    const loc = service.createLocation(2, 50, 60, true, true);
    const plane = service.createPlane(70, 80, 120, true, true);
    const head = service.createHead(90, 100, [2, 3], true, true);

    const hcClone = service.cloneGrapheme(hc, 50, 60);
    const movClone = service.cloneGrapheme(mov);
    const locClone = service.cloneGrapheme(loc);
    const planeClone = service.cloneGrapheme(plane);
    const headClone = service.cloneGrapheme(head);

    expect(hcClone).toMatchObject({
      type: 'handconf',
      specId: 13,
      x: 60,
      y: 80,
      rotation: 45,
      flipped: true,
      locked: false,
    });
    expect(hcClone.id).not.toBe(hc.id);
    expect(movClone).toMatchObject({
      type: 'movement',
      specId: 7,
      x: 80,
      y: 90,
      rotation: 90,
      flipped: true,
      locked: false,
    });
    expect(locClone).toMatchObject({ type: 'location', specId: 2, x: 100, y: 110, locked: false });
    expect(planeClone).toMatchObject({ type: 'plane', x: 120, y: 130, rotation: 120, locked: false });
    expect(headClone).toMatchObject({ type: 'head', x: 140, y: 150, attachmentIds: [2, 3], locked: false });
    if (headClone.type === 'head') {
      expect(headClone.attachmentIds).not.toBe(head.attachmentIds);
    }
  });

  it('should support lookup maps, index queries, and clear', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    expect(service.appendGraphemes([])).toEqual([]);

    service.appendGraphemes([a, b]);
    expect(service.getById(a.id)).toBe(a);
    expect(service.getById('missing' as GraphemeId)).toBeUndefined();
    expect(service.getIndexById(a.id)).toBe(0);
    expect(service.getIndexById(b.id)).toBe(1);
    expect(service.getIndexById('missing' as GraphemeId)).toBe(-1);
    expect(service.graphemeMap().size).toBe(2);
    expect(service.graphemeIndexMap().get(b.id)).toBe(1);

    service.clear();
    expect(service.graphemes()).toEqual([]);
    expect(service.getIndexById(a.id)).toBe(-1);
  });

  it('should preserve array reference identity on no-op updates and handle missing IDs', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    service.appendGraphemes([a, b]);

    const refBefore = service.graphemes();
    service.updateGrapheme('missing' as GraphemeId, (g) => ({ ...g, x: 99 }));
    expect(service.graphemes()).toBe(refBefore);

    service.updateGrapheme(a.id, (g) => g);
    expect(service.graphemes()).toBe(refBefore);

    service.updateGraphemes(new Map());
    expect(service.graphemes()).toBe(refBefore);

    service.updateGraphemes(new Map([[a.id, (g) => g]]));
    expect(service.graphemes()).toBe(refBefore);

    service.updateGraphemes(new Map([[a.id, (g) => ({ ...g, x: 42 })]]));
    expect(service.graphemes()).not.toBe(refBefore);
    expect(service.getById(a.id)?.x).toBe(42);
  });

  it('should support exact permutation reordering and reject invalid permutations', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    const c = service.createHandconf(3);
    service.appendGraphemes([a, b, c]);

    expect(service.reorderGraphemes([a.id, b.id, c.id])).toBe(false);
    expect(service.reorderGraphemes([c.id, a.id, b.id])).toBe(true);
    expect(service.getOrder()).toEqual([c.id, a.id, b.id]);

    expect(() => service.reorderGraphemes([a.id, b.id])).toThrow();
    expect(() => service.reorderGraphemes([a.id, a.id, b.id])).toThrow();
    expect(() => service.reorderGraphemes([a.id, b.id, 'missing' as GraphemeId])).toThrow();
  });

  it('should move a single grapheme to a clamped index', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    const c = service.createHandconf(3);
    service.appendGraphemes([a, b, c]);

    expect(service.moveGraphemeToIndex(a.id, 99)).toBe(true);
    expect(service.getOrder()).toEqual([b.id, c.id, a.id]);

    expect(service.moveGraphemeToIndex(a.id, -5)).toBe(true);
    expect(service.getOrder()).toEqual([a.id, b.id, c.id]);

    expect(service.moveGraphemeToIndex(b.id, 1)).toBe(false);
    expect(service.moveGraphemeToIndex('missing' as GraphemeId, 0)).toBe(false);
  });

  it('should step multi-selection forward/backward/front/back while preserving relative order', () => {
    const a = service.createHandconf(1);
    expect(service.moveGraphemesByStep([], 'forward')).toBe(false);
    service.appendGraphemes([a]);
    expect(service.moveGraphemesByStep([a.id], 'forward')).toBe(false);

    const b = service.createHandconf(2);
    const c = service.createHandconf(3);
    const d = service.createHandconf(4);
    service.appendGraphemes([b, c, d]);

    // Step [b, d] forward: d is already pinned at front, so only b advances past c.
    expect(service.moveGraphemesByStep([b.id, d.id], 'forward')).toBe(true);
    expect(service.getOrder()).toEqual([a.id, c.id, b.id, d.id]);

    // Stepping [b, d] forward again is a no-op since both are pinned at front.
    expect(service.moveGraphemesByStep([b.id, d.id], 'forward')).toBe(false);

    // Step [c, d] backward: c moves past a; d moves past b.
    expect(service.moveGraphemesByStep([c.id, d.id], 'backward')).toBe(true);
    expect(service.getOrder()).toEqual([c.id, a.id, d.id, b.id]);

    // Stepping [c, a] backward when pinned at back is a no-op.
    expect(service.moveGraphemesByStep([c.id, a.id], 'backward')).toBe(false);

    // Move [a, b] to back preserving relative order (a before b).
    expect(service.moveGraphemesByStep([a.id, b.id], 'back')).toBe(true);
    expect(service.getOrder()).toEqual([a.id, b.id, c.id, d.id]);
    expect(service.moveGraphemesByStep([a.id, b.id], 'back')).toBe(false);

    // Move [a, c] to front preserving relative order (a before c).
    expect(service.moveGraphemesByStep([a.id, c.id], 'front')).toBe(true);
    expect(service.getOrder()).toEqual([b.id, d.id, a.id, c.id]);
  });

  it('should remove and re-insert graphemes at their exact clamped indices', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    const c = service.createHandconf(3);
    service.appendGraphemes([a, b, c]);

    expect(service.removeGraphemes([])).toEqual([]);
    expect(service.removeGraphemes(['missing' as GraphemeId])).toEqual([]);

    const removed = service.removeGraphemes([a.id, c.id]);
    expect(service.getOrder()).toEqual([b.id]);

    // Re-insert in unsorted order to verify ascending sort.
    service.insertGraphemesAt([removed[1], removed[0]]);
    expect(service.getOrder()).toEqual([a.id, b.id, c.id]);

    // Empty insert is a no-op and out-of-range indices clamp cleanly.
    service.insertGraphemesAt([]);
    const d = service.createHandconf(4);
    const e = service.createHandconf(5);
    service.insertGraphemesAt([
      { grapheme: e, index: 99 },
      { grapheme: d, index: -10 },
    ]);
    expect(service.getOrder()).toEqual([d.id, a.id, b.id, c.id, e.id]);
  });
});
