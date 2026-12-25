import { TestBed } from '@angular/core/testing';
import { SignDocumentService } from './sign-document';
import { type GraphemeId } from '../grapheme-specs/grapheme.interface';

describe('SignDocumentService', () => {
  let service: SignDocumentService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SignDocumentService);
  });

  it('should create graphemes with unique IDs and round initial movement rotation', () => {
    const hc = service.createHandconf(13, 10.6, -4.2);
    const mov = service.createMovement(10, 0, 0, 44.7, false, true);

    expect(hc.id).not.toBe(mov.id);
    expect(hc.x).toBe(11);
    expect(hc.y).toBe(-4);
    expect(mov.rotation).toBe(45);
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
  });

  it('should step multi-selection forward/backward/front/back while preserving relative order', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    const c = service.createHandconf(3);
    const d = service.createHandconf(4);
    service.appendGraphemes([a, b, c, d]);

    // Step [b, d] forward: d is already pinned at front, so only b advances past c.
    expect(service.moveGraphemesByStep([b.id, d.id], 'forward')).toBe(true);
    expect(service.getOrder()).toEqual([a.id, c.id, b.id, d.id]);

    // Stepping [b, d] forward again is a no-op since both are pinned at front.
    expect(service.moveGraphemesByStep([b.id, d.id], 'forward')).toBe(false);

    // Step [c, d] backward: c moves past a; d moves past b.
    expect(service.moveGraphemesByStep([c.id, d.id], 'backward')).toBe(true);
    expect(service.getOrder()).toEqual([c.id, a.id, d.id, b.id]);

    // Move [a, b] to back preserving relative order (a before b).
    expect(service.moveGraphemesByStep([a.id, b.id], 'back')).toBe(true);
    expect(service.getOrder()).toEqual([a.id, b.id, c.id, d.id]);

    // Move [a, c] to front preserving relative order (a before c).
    expect(service.moveGraphemesByStep([a.id, c.id], 'front')).toBe(true);
    expect(service.getOrder()).toEqual([b.id, d.id, a.id, c.id]);
  });

  it('should remove and re-insert graphemes at their exact original indices', () => {
    const a = service.createHandconf(1);
    const b = service.createHandconf(2);
    const c = service.createHandconf(3);
    service.appendGraphemes([a, b, c]);

    const removed = service.removeGraphemes([a.id, c.id]);
    expect(service.getOrder()).toEqual([b.id]);

    service.insertGraphemesAt(removed);
    expect(service.getOrder()).toEqual([a.id, b.id, c.id]);
  });
});
