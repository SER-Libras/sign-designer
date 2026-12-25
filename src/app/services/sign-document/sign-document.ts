import { Service, computed, inject, signal } from '@angular/core';
import { GraphemeSpecsService } from '../grapheme-specs/grapheme-specs';
import {
  type Grapheme,
  type GraphemeId,
  type HandconfGrapheme,
  type HeadGrapheme,
  type LocationGrapheme,
  type MovementGrapheme,
  type PlaneGrapheme,
  type ZOrderStepDirection,
} from '../grapheme-specs/grapheme.interface';

export interface IndexedGrapheme {
  readonly grapheme: Grapheme,
  readonly index: number,
}

/**
 * Holds the canonical immutable list of graphemes in painter's-algorithm render order
 * (index `0` is back-most, index `length - 1` is front-most) and provides pure CRUD
 * and z-order reordering primitives keyed exclusively by `GraphemeId`.
 */
@Service()
export class SignDocumentService {
  private readonly specsService = inject(GraphemeSpecsService);
  private idCounter = 0;

  /** Canonical ordered list of active graphemes (no tombstones). */
  public readonly graphemes = signal<readonly Grapheme[]>([]);

  /** O(1) lookup map from `GraphemeId` to `Grapheme`. */
  public readonly graphemeMap = computed<ReadonlyMap<GraphemeId, Grapheme>>(() => {
    const map = new Map<GraphemeId, Grapheme>();
    for (const grapheme of this.graphemes()) {
      map.set(grapheme.id, grapheme);
    }

    return map;
  });

  /** O(1) lookup map from `GraphemeId` to current render/layer index. */
  public readonly graphemeIndexMap = computed<ReadonlyMap<GraphemeId, number>>(() => {
    const map = new Map<GraphemeId, number>();
    const list = this.graphemes();
    for (let i = 0; i < list.length; i++) {
      map.set(list[i].id, i);
    }

    return map;
  });

  /**
   * Generates a unique branded `GraphemeId`.
   *
   * @returns A new unique `GraphemeId`.
   */
  public createId(): GraphemeId {
    this.idCounter++;
    return `g-${this.idCounter}` as GraphemeId;
  }

  /**
   * Creates an immutable `HandconfGrapheme` instance.
   *
   * @param specId Hand configuration parameter ID.
   * @param x World X coordinate.
   * @param y World Y coordinate.
   * @param rotation Rotation in degrees.
   * @param flipped Whether horizontally mirrored.
   * @param round Whether to round coordinates and angle.
   * @param locked Whether editing is locked.
   * @returns The newly constructed `HandconfGrapheme`.
   */
  public createHandconf(
    specId: number,
    x = 0,
    y = 0,
    rotation = 0,
    flipped = false,
    round = true,
    locked = false,
  ): HandconfGrapheme {
    return {
      id: this.createId(),
      type: 'handconf',
      specId,
      x: round ? Math.round(x) : x,
      y: round ? Math.round(y) : y,
      rotation: this.specsService.normalizeAngle(rotation, round, false),
      flipped,
      locked,
    };
  }

  /**
   * Creates an immutable `LocationGrapheme` instance.
   *
   * @param specId Location parameter ID.
   * @param x World X coordinate.
   * @param y World Y coordinate.
   * @param round Whether to round coordinates.
   * @param locked Whether editing is locked.
   * @returns The newly constructed `LocationGrapheme`.
   */
  public createLocation(
    specId: number,
    x = 0,
    y = 0,
    round = true,
    locked = false,
  ): LocationGrapheme {
    return {
      id: this.createId(),
      type: 'location',
      specId,
      x: round ? Math.round(x) : x,
      y: round ? Math.round(y) : y,
      locked,
    };
  }

  /**
   * Creates an immutable `HeadGrapheme` instance with unique attachment IDs.
   *
   * @param x World X coordinate.
   * @param y World Y coordinate.
   * @param attachmentIds Initial attachment parameter IDs.
   * @param round Whether to round coordinates.
   * @param locked Whether editing is locked.
   * @returns The newly constructed `HeadGrapheme`.
   */
  public createHead(
    x = 0,
    y = 0,
    attachmentIds: readonly number[] = [],
    round = true,
    locked = false,
  ): HeadGrapheme {
    return {
      id: this.createId(),
      type: 'head',
      x: round ? Math.round(x) : x,
      y: round ? Math.round(y) : y,
      attachmentIds: Array.from(new Set(attachmentIds)),
      locked,
    };
  }

  /**
   * Creates an immutable `MovementGrapheme` instance.
   * Consistently rounds initial rotation when `round` is `true`.
   *
   * @param specId Movement parameter ID.
   * @param x World X coordinate.
   * @param y World Y coordinate.
   * @param rotation Rotation in degrees.
   * @param flipped Whether horizontally mirrored.
   * @param round Whether to round coordinates and angle.
   * @param locked Whether editing is locked.
   * @returns The newly constructed `MovementGrapheme`.
   */
  public createMovement(
    specId: number,
    x = 0,
    y = 0,
    rotation = 0,
    flipped = false,
    round = true,
    locked = false,
  ): MovementGrapheme {
    return {
      id: this.createId(),
      type: 'movement',
      specId,
      x: round ? Math.round(x) : x,
      y: round ? Math.round(y) : y,
      rotation: this.specsService.normalizeAngle(rotation, round, false),
      flipped,
      locked,
    };
  }

  /**
   * Creates an immutable `PlaneGrapheme` instance.
   *
   * @param x World X coordinate.
   * @param y World Y coordinate.
   * @param rotation Rotation in degrees.
   * @param round Whether to round coordinates and angle.
   * @param locked Whether editing is locked.
   * @returns The newly constructed `PlaneGrapheme`.
   */
  public createPlane(
    x = 0,
    y = 0,
    rotation = 0,
    round = true,
    locked = false,
  ): PlaneGrapheme {
    return {
      id: this.createId(),
      type: 'plane',
      x: round ? Math.round(x) : x,
      y: round ? Math.round(y) : y,
      rotation: this.specsService.normalizeAngle(rotation, round, false),
      locked,
    };
  }

  /**
   * Duplicates a grapheme with a new `GraphemeId` and position offset, preserving all other properties.
   *
   * @param source Grapheme to clone.
   * @param offsetX Horizontal offset in world units.
   * @param offsetY Vertical offset in world units.
   * @returns The new cloned grapheme (unlocked).
   */
  public cloneGrapheme(source: Grapheme, offsetX = 50, offsetY = 50): Grapheme {
    const id = this.createId();
    const base = {
      id,
      x: source.x + offsetX,
      y: source.y + offsetY,
      locked: false,
    };

    switch (source.type) {
      case 'handconf':
        return {
          ...base,
          type: 'handconf',
          specId: source.specId,
          rotation: source.rotation,
          flipped: source.flipped,
        };
      case 'movement':
        return {
          ...base,
          type: 'movement',
          specId: source.specId,
          rotation: source.rotation,
          flipped: source.flipped,
        };
      case 'location':
        return {
          ...base,
          type: 'location',
          specId: source.specId,
        };
      case 'plane':
        return {
          ...base,
          type: 'plane',
          rotation: source.rotation,
        };
      case 'head':
        return {
          ...base,
          type: 'head',
          attachmentIds: [...source.attachmentIds],
        };
    }
  }

  /**
   * Retrieves a grapheme by its `GraphemeId`.
   *
   * @param id Target grapheme identifier.
   * @returns The grapheme, or `undefined` if not present.
   */
  public getById(id: GraphemeId): Grapheme | undefined {
    return this.graphemeMap().get(id);
  }

  /**
   * Retrieves the current render/layer index for a grapheme.
   *
   * @param id Target grapheme identifier.
   * @returns Zero-based index, or `-1` if not present.
   */
  public getIndexById(id: GraphemeId): number {
    return this.graphemeIndexMap().get(id) ?? -1;
  }

  /**
   * Returns a snapshot of the current render/layer order as `GraphemeId`s.
   *
   * @returns Immutable array of IDs from back-most to front-most.
   */
  public getOrder(): readonly GraphemeId[] {
    return this.graphemes().map((grapheme) => grapheme.id);
  }

  /**
   * Appends one or more graphemes to the front (end) of the document.
   *
   * @param newGraphemes Graphemes to append.
   * @returns Inserted entries paired with their resulting indices.
   */
  public appendGraphemes(newGraphemes: readonly Grapheme[]): readonly IndexedGrapheme[] {
    if (newGraphemes.length === 0) {
      return [];
    }

    const startIndex = this.graphemes().length;
    this.graphemes.update((current) => [...current, ...newGraphemes]);

    return newGraphemes.map((grapheme, offset) => ({
      grapheme,
      index: startIndex + offset,
    }));
  }

  /**
   * Inserts graphemes at exact target indices (sorted ascending before insertion).
   *
   * @param entries Grapheme snapshots paired with their original indices.
   */
  public insertGraphemesAt(entries: readonly IndexedGrapheme[]): void {
    if (entries.length === 0) {
      return;
    }

    const sorted = [...entries].sort((a, b) => a.index - b.index);
    this.graphemes.update((current) => {
      const next = [...current];
      for (const entry of sorted) {
        const clampedIndex = Math.max(0, Math.min(entry.index, next.length));
        next.splice(clampedIndex, 0, entry.grapheme);
      }

      return next;
    });
  }

  /**
   * Removes graphemes matching the given IDs without altering relative ordering of remaining items.
   *
   * @param ids Identifiers of graphemes to remove.
   * @returns Removed entries paired with their original indices, sorted ascending.
   */
  public removeGraphemes(ids: readonly GraphemeId[]): readonly IndexedGrapheme[] {
    if (ids.length === 0) {
      return [];
    }

    const idSet = new Set(ids);
    const current = this.graphemes();
    const removed: IndexedGrapheme[] = [];
    const remaining: Grapheme[] = [];

    for (let i = 0; i < current.length; i++) {
      const grapheme = current[i];
      if (idSet.has(grapheme.id)) {
        removed.push({ grapheme, index: i });
      } else {
        remaining.push(grapheme);
      }
    }

    if (removed.length > 0) {
      this.graphemes.set(remaining);
    }

    return removed;
  }

  /**
   * Replaces a single grapheme immutably while preserving its position in the render stack.
   *
   * @param id Target grapheme identifier.
   * @param updater Pure updater returning the next grapheme state.
   */
  public updateGrapheme(id: GraphemeId, updater: (grapheme: Grapheme) => Grapheme): void {
    this.graphemes.update((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index === -1) {
        return current;
      }

      const previous = current[index];
      const updated = updater(previous);
      if (updated === previous) {
        return current;
      }

      const next = [...current];
      next[index] = updated;
      return next;
    });
  }

  /**
   * Applies batch immutable updates to multiple graphemes in a single signal notification.
   *
   * @param updates Map of `GraphemeId` to pure updater functions.
   */
  public updateGraphemes(updates: ReadonlyMap<GraphemeId, (grapheme: Grapheme) => Grapheme>): void {
    if (updates.size === 0) {
      return;
    }

    this.graphemes.update((current) => {
      let changed = false;
      const next = current.map((grapheme) => {
        const updater = updates.get(grapheme.id);
        if (!updater) {
          return grapheme;
        }

        const updated = updater(grapheme);
        if (updated !== grapheme) {
          changed = true;
        }

        return updated;
      });

      return changed ? next : current;
    });
  }

  /**
   * Reorders all graphemes to match the given exact permutation of IDs.
   *
   * @param orderedIds Target ordering from index `0` (back-most) to `length - 1` (front-most).
   * @returns `true` if the order changed, `false` if already in that order.
   * @throws If `orderedIds` is not an exact permutation of the current document's grapheme IDs.
   */
  public reorderGraphemes(orderedIds: readonly GraphemeId[]): boolean {
    const current = this.graphemes();
    if (orderedIds.length !== current.length) {
      throw new Error(
        `Invalid reorder permutation: expected ${current.length} IDs, received ${orderedIds.length}.`,
      );
    }

    const byId = new Map<GraphemeId, Grapheme>();
    for (const grapheme of current) {
      byId.set(grapheme.id, grapheme);
    }

    const seen = new Set<GraphemeId>();
    const next: Grapheme[] = [];
    let changed = false;

    for (let i = 0; i < orderedIds.length; i++) {
      const id = orderedIds[i];
      if (seen.has(id)) {
        throw new Error(`Duplicate grapheme ID "${id}" in reorder permutation.`);
      }

      const grapheme = byId.get(id);
      if (!grapheme) {
        throw new Error(`Unknown grapheme ID "${id}" in reorder permutation.`);
      }

      seen.add(id);
      next.push(grapheme);
      if (current[i].id !== id) {
        changed = true;
      }
    }

    if (!changed) {
      return false;
    }

    this.graphemes.set(next);
    return true;
  }

  /**
   * Moves a single grapheme to `targetIndex`, clamping to `[0, length - 1]`.
   *
   * @param id Target grapheme identifier.
   * @param targetIndex Desired zero-based render index.
   * @returns `true` if the order changed, `false` otherwise.
   */
  public moveGraphemeToIndex(id: GraphemeId, targetIndex: number): boolean {
    const current = this.graphemes();
    const currentIndex = current.findIndex((item) => item.id === id);
    if (currentIndex === -1) {
      return false;
    }

    const clampedIndex = Math.max(0, Math.min(Math.trunc(targetIndex), current.length - 1));
    if (clampedIndex === currentIndex) {
      return false;
    }

    const next = [...current];
    const [moved] = next.splice(currentIndex, 1);
    next.splice(clampedIndex, 0, moved);
    this.graphemes.set(next);
    return true;
  }

  /**
   * Moves one or more graphemes within the render stack while preserving their relative order
   * and preventing boundary-pinned items from being leapfrogged by other selected items.
   *
   * @param ids Identifiers of graphemes to reorder.
   * @param direction Z-order step direction (`'forward'`, `'backward'`, `'front'`, or `'back'`).
   * @returns `true` if the order changed, `false` otherwise.
   */
  public moveGraphemesByStep(ids: readonly GraphemeId[], direction: ZOrderStepDirection): boolean {
    const current = this.graphemes();
    if (ids.length === 0 || current.length <= 1) {
      return false;
    }

    const idSet = new Set(ids);
    let next: Grapheme[];

    switch (direction) {
      case 'front': {
        const unselected = current.filter((item) => !idSet.has(item.id));
        const selected = current.filter((item) => idSet.has(item.id));
        next = [...unselected, ...selected];
        break;
      }
      case 'back': {
        const selected = current.filter((item) => idSet.has(item.id));
        const unselected = current.filter((item) => !idSet.has(item.id));
        next = [...selected, ...unselected];
        break;
      }
      case 'forward': {
        next = [...current];
        for (let i = next.length - 2; i >= 0; i--) {
          if (idSet.has(next[i].id) && !idSet.has(next[i + 1].id)) {
            const temp = next[i];
            next[i] = next[i + 1];
            next[i + 1] = temp;
          }
        }
        break;
      }
      case 'backward': {
        next = [...current];
        for (let i = 1; i < next.length; i++) {
          if (idSet.has(next[i].id) && !idSet.has(next[i - 1].id)) {
            const temp = next[i];
            next[i] = next[i - 1];
            next[i - 1] = temp;
          }
        }
        break;
      }
    }

    let changed = false;
    for (let i = 0; i < current.length; i++) {
      if (current[i].id !== next[i].id) {
        changed = true;
        break;
      }
    }

    if (!changed) {
      return false;
    }

    this.graphemes.set(next);
    return true;
  }

  /**
   * Removes all graphemes from the document.
   */
  public clear(): void {
    this.graphemes.set([]);
  }
}
