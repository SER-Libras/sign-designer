import { Service } from '@angular/core';
import handconfSpec from '../../../../public/params/handconf/spec.json';
import locationSpec from '../../../../public/params/location/spec.json';
import movementSpec from '../../../../public/params/movement/spec.json';
import attachSpec from '../../../../public/params/attach/spec.json';
import headSpec from '../../../../public/params/head/spec.json';
import planeSpec from '../../../../public/params/plane/spec.json';
import paramsConfig from '../../../../public/params/config.json';
import {
  type AddMenuCategory,
  type BoundingBox,
  type CatalogItem,
  type FacialExpressionPreset,
  type Footprint,
  type Grapheme,
  type LocationPreset,
  type Point2D,
  type RotatedCorners,
} from './grapheme.interface';

interface SpecEntry {
  readonly min: Footprint,
  readonly max: Footprint,
}

type KeyedSpecMap = Readonly<Record<string, SpecEntry>>;

/**
 * Single source of truth for static grapheme parameter specifications, catalog presets,
 * capability rules, asset paths, and pure geometric calculations.
 */
@Service()
export class GraphemeSpecsService {
  private readonly handconfSpecs: KeyedSpecMap = handconfSpec;
  private readonly locationSpecs: KeyedSpecMap = locationSpec;
  private readonly movementSpecs: KeyedSpecMap = movementSpec;
  private readonly attachSpecs: KeyedSpecMap = attachSpec;
  private readonly headEntry: SpecEntry = headSpec;
  private readonly planeEntry: SpecEntry = planeSpec;
  private readonly precomposedMovements: Readonly<Record<string, unknown>> = paramsConfig.precomposed.movement;
  private readonly nonRotatableMovements: readonly number[] = paramsConfig.graphemeRules.movement.nonRotatable;
  private readonly nonFlippableMovements: readonly number[] = paramsConfig.graphemeRules.movement.nonFlippable;
  private readonly locationFlipPairs: readonly (readonly number[])[] = paramsConfig.graphemeRules.location.flipPairs;

  private readonly locationPresets: readonly LocationPreset[] = paramsConfig.precomposed.locationAddList.map(
    (entry) => {
      const type = entry.type as 'location' | 'head';
      let icon: string;
      if ('precomposedId' in entry && entry.precomposedId) {
        icon = `params/precomposed/location/${entry.precomposedId}.svg`;
      } else if (type === 'location') {
        icon = `params/location/${this.formatSpecKey(entry.id)}.svg`;
      } else {
        icon = 'params/head/head.svg';
      }

      return {
        type,
        specId: entry.id,
        attachmentIds: entry.attachs,
        icon,
      };
    },
  );

  private readonly facialExpressionPresets: readonly FacialExpressionPreset[] = paramsConfig.precomposed.faceexpAddList
    .map((entry) => ({
      attachmentIds: entry.attachs,
      icon: `params/precomposed/faceexp/${entry.precomposedId}.svg`,
    }));

  /**
   * Formats a numeric spec ID into its two-digit zero-padded asset key.
   *
   * @param specId Numeric parameter identifier.
   * @returns Two-digit key string (for example, `'01'`).
   */
  public formatSpecKey(specId: number): string {
    return String(specId).padStart(2, '0');
  }

  /**
   * Returns the localized display name for a grapheme in the layers panel.
   *
   * @param grapheme Target grapheme.
   * @returns Human-readable Portuguese label.
   */
  public getDisplayName(grapheme: Grapheme): string {
    switch (grapheme.type) {
      case 'handconf':
        return `Configuração de mão ${grapheme.specId}`;
      case 'location':
        return `Locação ${grapheme.specId}`;
      case 'movement':
        return `Movimento ${grapheme.specId}`;
      case 'head':
        return 'Cabeça';
      case 'plane':
        return 'Plano';
    }
  }

  /**
   * Returns the compiled SVG asset path used on the designer canvas and during SVG export.
   *
   * @param grapheme Target grapheme.
   * @returns Relative URL inside `public/`.
   */
  public getSvgSrc(grapheme: Grapheme): string {
    switch (grapheme.type) {
      case 'handconf':
        return `params/handconf/${this.formatSpecKey(grapheme.specId)}.svg`;
      case 'location':
        return `params/location/${this.formatSpecKey(grapheme.specId)}.svg`;
      case 'movement':
        return `params/movement/${this.formatSpecKey(grapheme.specId)}.svg`;
      case 'head':
        return 'params/head/head.svg';
      case 'plane':
        return 'params/plane/plane.svg';
    }
  }

  /**
   * Returns the icon SVG path used in the layers panel, preferring precomposed movement icons when configured.
   *
   * @param grapheme Target grapheme.
   * @returns Relative URL inside `public/`.
   */
  public getIconSrc(grapheme: Grapheme): string {
    if (grapheme.type === 'movement') {
      const key = this.formatSpecKey(grapheme.specId);
      if (Object.prototype.hasOwnProperty.call(this.precomposedMovements, key)) {
        return `params/precomposed/movement/${key}.svg`;
      }
    }

    return this.getSvgSrc(grapheme);
  }

  /**
   * Returns the compiled SVG asset path for a head attachment.
   *
   * @param attachmentId Attachment parameter identifier.
   * @returns Relative URL inside `public/`.
   */
  public getAttachmentSvgSrc(attachmentId: number): string {
    return `params/attach/${this.formatSpecKey(attachmentId)}.svg`;
  }

  /**
   * Returns the sorted catalog items displayed inside an add-grapheme or add-attachment menu.
   *
   * @param category Menu category to list.
   * @returns Array of catalog items with IDs and icon paths.
   */
  public getCatalogItems(category: Exclude<AddMenuCategory, 'plane'>): readonly CatalogItem[] {
    switch (category) {
      case 'handconf':
        return Object.keys(this.handconfSpecs)
          .map((key) => ({
            id: parseInt(key, 10),
            src: `params/handconf/${key}.svg`,
          }))
          .sort((a, b) => a.id - b.id);
      case 'attach':
        return Object.keys(this.attachSpecs)
          .map((key) => ({
            id: parseInt(key, 10),
            src: `params/precomposed/attach/${key}.svg`,
          }))
          .sort((a, b) => a.id - b.id);
      case 'movement':
        return Object.keys(this.movementSpecs)
          .map((key) => {
            const hasPrecomposed = Object.prototype.hasOwnProperty.call(this.precomposedMovements, key);
            return {
              id: parseInt(key, 10),
              src: hasPrecomposed
                ? `params/precomposed/movement/${key}.svg`
                : `params/movement/${key}.svg`,
            };
          })
          .sort((a, b) => a.id - b.id);
      case 'location':
        return this.locationPresets.map((preset, index) => ({
          id: index,
          src: preset.icon,
        }));
      case 'faceexp':
        return this.facialExpressionPresets.map((preset, index) => ({
          id: index,
          src: preset.icon,
        }));
    }
  }

  /**
   * Returns the location menu preset at the given catalog index.
   *
   * @param index Preset index in the location add list.
   * @returns The matching location preset.
   * @throws If the index is out of bounds.
   */
  public getLocationPreset(index: number): LocationPreset {
    const preset = this.locationPresets[index];
    if (!preset) {
      throw new Error(`Invalid location preset index: ${index}`);
    }

    return preset;
  }

  /**
   * Returns the facial expression menu preset at the given catalog index.
   *
   * @param index Preset index in the facial expression add list.
   * @returns The matching facial expression preset.
   * @throws If the index is out of bounds.
   */
  public getFacialExpressionPreset(index: number): FacialExpressionPreset {
    const preset = this.facialExpressionPresets[index];
    if (!preset) {
      throw new Error(`Invalid facial expression preset index: ${index}`);
    }

    return preset;
  }

  /**
   * Checks whether a grapheme supports rotation.
   *
   * @param grapheme Target grapheme.
   * @returns `true` if the grapheme can be rotated.
   */
  public isRotatable(grapheme: Grapheme): boolean {
    switch (grapheme.type) {
      case 'handconf':
      case 'plane':
        return true;
      case 'movement':
        return !this.nonRotatableMovements.includes(grapheme.specId);
      case 'location':
      case 'head':
        return false;
    }
  }

  /**
   * Checks whether a grapheme supports flipping (direct mirror or location pair swap).
   *
   * @param grapheme Target grapheme.
   * @returns `true` if the grapheme can be flipped.
   */
  public isFlippable(grapheme: Grapheme): boolean {
    switch (grapheme.type) {
      case 'handconf':
        return true;
      case 'movement':
        return !this.nonFlippableMovements.includes(grapheme.specId);
      case 'location':
        return this.getLocationFlipPartner(grapheme.specId) !== null;
      case 'head':
      case 'plane':
        return false;
    }
  }

  /**
   * Finds the opposite-orientation partner ID for a paired location grapheme.
   *
   * @param specId Location parameter ID.
   * @returns Partner location ID, or `null` if the location is not paired.
   */
  public getLocationFlipPartner(specId: number): number | null {
    for (const pair of this.locationFlipPairs) {
      if (pair[0] === specId) {
        return pair[1];
      }

      if (pair[1] === specId) {
        return pair[0];
      }
    }

    return null;
  }

  /**
   * Checks whether a location parameter ID is the primary orientation in its flip pair.
   *
   * @param specId Location parameter ID.
   * @returns `true` if the ID is the first member of a flip pair.
   */
  public isLocationPrimaryOrientation(specId: number): boolean {
    return this.locationFlipPairs.some((pair) => pair[0] === specId);
  }

  /**
   * Normalizes a rotation angle with optional rounding and `[0, 360)` clamping while avoiding `-0`.
   *
   * @param angle Raw angle in degrees.
   * @param round Whether to round to the nearest integer degree.
   * @param clamp Whether to wrap into `[0, 360)`.
   * @returns Normalized angle in degrees.
   */
  public normalizeAngle(angle: number, round = true, clamp = true): number {
    let result = clamp ? ((angle % 360) + 360) % 360 : angle;
    if (round) {
      result = Math.round(result);
      if (clamp && result === 360) {
        result = 0;
      }
    }

    return result === 0 ? 0 : result;
  }

  /**
   * Computes the equivalent rotation angle when mirroring a rotated grapheme across the vertical screen axis:
   * `F_x * (R(theta) * F_x^f) = R(-theta) * F_x^(1-f)`.
   *
   * @param rotation Current rotation angle in degrees.
   * @returns Mirrored rotation angle normalized to `[0, 360)` without `-0`.
   */
  public computeHorizontallyMirroredAngle(rotation: number): number {
    const mirrored = ((-rotation % 360) + 360) % 360;
    return mirrored === 0 ? 0 : mirrored;
  }

  /**
   * Returns the maximum footprint (including border margin) for a grapheme's base SVG.
   *
   * @param grapheme Target grapheme.
   * @returns Base maximum footprint.
   */
  public getMaxFootprint(grapheme: Grapheme): Footprint {
    return this.getSpecEntry(grapheme).max;
  }

  /**
   * Returns the minimum tight footprint for a grapheme's base SVG.
   *
   * @param grapheme Target grapheme.
   * @returns Base minimum footprint.
   */
  public getMinFootprint(grapheme: Grapheme): Footprint {
    return this.getSpecEntry(grapheme).min;
  }

  /**
   * Returns the maximum footprint for a head attachment.
   *
   * @param attachmentId Attachment parameter ID.
   * @returns Attachment maximum footprint.
   */
  public getAttachmentMaxFootprint(attachmentId: number): Footprint {
    return this.getAttachSpecEntry(attachmentId).max;
  }

  /**
   * Returns the minimum footprint for a head attachment.
   *
   * @param attachmentId Attachment parameter ID.
   * @returns Attachment minimum footprint.
   */
  public getAttachmentMinFootprint(attachmentId: number): Footprint {
    return this.getAttachSpecEntry(attachmentId).min;
  }

  /**
   * Returns the effective maximum footprint for a grapheme.
   * For `head` graphemes, computes the AABB union of the base head and all attached items.
   *
   * @param grapheme Target grapheme.
   * @returns Effective maximum footprint.
   */
  public getEffectiveMaxFootprint(grapheme: Grapheme): Footprint {
    const base = this.getMaxFootprint(grapheme);
    if (grapheme.type !== 'head' || grapheme.attachmentIds.length === 0) {
      return base;
    }

    let left = base.left;
    let right = base.right;
    let top = base.top;
    let bottom = base.bottom;

    for (const attachmentId of grapheme.attachmentIds) {
      const attachMax = this.getAttachmentMaxFootprint(attachmentId);
      left = Math.min(left, attachMax.left);
      right = Math.max(right, attachMax.right);
      top = Math.min(top, attachMax.top);
      bottom = Math.max(bottom, attachMax.bottom);
    }

    return { left, right, top, bottom };
  }

  /**
   * Returns the local pivot offset from the SVG top-left corner to the grapheme's logical origin.
   *
   * @param grapheme Target grapheme.
   * @returns Center offset in SVG units.
   */
  public getCenterOffset(grapheme: Grapheme): Point2D {
    const max = this.getMaxFootprint(grapheme);
    return {
      x: -max.left,
      y: -max.top,
    };
  }

  /**
   * Returns the local pivot offset from an attachment SVG's top-left corner to the head's logical origin.
   *
   * @param attachmentId Attachment parameter ID.
   * @returns Center offset in SVG units.
   */
  public getAttachmentCenterOffset(attachmentId: number): Point2D {
    const max = this.getAttachmentMaxFootprint(attachmentId);
    return {
      x: -max.left,
      y: -max.top,
    };
  }

  /**
   * Returns the current rotation angle of a grapheme (`0` for non-rotatable types).
   *
   * @param grapheme Target grapheme.
   * @returns Rotation in degrees.
   */
  public getRotation(grapheme: Grapheme): number {
    if (grapheme.type === 'handconf' || grapheme.type === 'movement' || grapheme.type === 'plane') {
      return grapheme.rotation;
    }

    return 0;
  }

  /**
   * Returns whether a grapheme is currently horizontally flipped (`false` for non-mirrorable types).
   *
   * @param grapheme Target grapheme.
   * @returns `true` if horizontally flipped.
   */
  public isFlipped(grapheme: Grapheme): boolean {
    if (grapheme.type === 'handconf' || grapheme.type === 'movement') {
      return grapheme.flipped;
    }

    return false;
  }

  /**
   * Calculates the local axis-aligned bounding box of a grapheme after applying flip and rotation.
   *
   * @param grapheme Target grapheme.
   * @returns Bounding box relative to the grapheme's origin.
   */
  public calculateRotatedFootprint(grapheme: Grapheme): BoundingBox {
    if (!this.isRotatable(grapheme)) {
      const footprint = this.getEffectiveMaxFootprint(grapheme);
      return {
        minX: footprint.left,
        minY: footprint.top,
        maxX: footprint.right,
        maxY: footprint.bottom,
      };
    }

    const angle = this.getRotation(grapheme);
    const flipped = this.isFlipped(grapheme);
    const footprint = this.getMaxFootprint(grapheme);

    const minX = flipped ? -footprint.right : footprint.left;
    const minY = footprint.top;
    const maxX = flipped ? -footprint.left : footprint.right;
    const maxY = footprint.bottom;

    const radians = (angle * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const vertices = [
      { x: minX * cos - minY * sin, y: minX * sin + minY * cos },
      { x: maxX * cos - minY * sin, y: maxX * sin + minY * cos },
      { x: minX * cos - maxY * sin, y: minX * sin + maxY * cos },
      { x: maxX * cos - maxY * sin, y: maxX * sin + maxY * cos },
    ];

    return {
      minX: Math.min(...vertices.map((vertex) => vertex.x)),
      minY: Math.min(...vertices.map((vertex) => vertex.y)),
      maxX: Math.max(...vertices.map((vertex) => vertex.x)),
      maxY: Math.max(...vertices.map((vertex) => vertex.y)),
    };
  }

  /**
   * Calculates the four rotated world-space corner points of a grapheme's base footprint.
   *
   * @param grapheme Target grapheme.
   * @returns Rotated corner points in grapheme/world coordinates.
   */
  public calculateRotatedCorners(grapheme: Grapheme): RotatedCorners {
    const angle = this.isRotatable(grapheme) ? this.getRotation(grapheme) : 0;
    const flipped = this.isFlipped(grapheme);
    const footprint = this.getMaxFootprint(grapheme);

    const minX = flipped ? -footprint.right : footprint.left;
    const minY = footprint.top;
    const maxX = flipped ? -footprint.left : footprint.right;
    const maxY = footprint.bottom;

    const radians = (angle * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    return {
      topLeft: {
        x: grapheme.x + minX * cos - minY * sin,
        y: grapheme.y + minX * sin + minY * cos,
      },
      topRight: {
        x: grapheme.x + maxX * cos - minY * sin,
        y: grapheme.y + maxX * sin + minY * cos,
      },
      bottomLeft: {
        x: grapheme.x + minX * cos - maxY * sin,
        y: grapheme.y + minX * sin + maxY * cos,
      },
      bottomRight: {
        x: grapheme.x + maxX * cos - maxY * sin,
        y: grapheme.y + maxX * sin + maxY * cos,
      },
    };
  }

  /**
   * Calculates the world-space axis-aligned bounding box of a grapheme (including head attachments).
   *
   * @param grapheme Target grapheme.
   * @returns World-space bounding box.
   */
  public calculateRotatedBoundsOnCanvas(grapheme: Grapheme): BoundingBox {
    if (grapheme.type === 'head') {
      const footprint = this.getEffectiveMaxFootprint(grapheme);
      return {
        minX: footprint.left + grapheme.x,
        minY: footprint.top + grapheme.y,
        maxX: footprint.right + grapheme.x,
        maxY: footprint.bottom + grapheme.y,
      };
    }

    const corners = this.calculateRotatedCorners(grapheme);
    const xs = [corners.topLeft.x, corners.topRight.x, corners.bottomLeft.x, corners.bottomRight.x];
    const ys = [corners.topLeft.y, corners.topRight.y, corners.bottomLeft.y, corners.bottomRight.y];

    return {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    };
  }

  /**
   * Calculates the center point of a grapheme's rotated footprint relative to its origin.
   *
   * @param grapheme Target grapheme.
   * @returns Offset from grapheme origin to its visual bounding-box center.
   */
  public calculateRotatedCenter(grapheme: Grapheme): Point2D {
    const footprint = this.calculateRotatedFootprint(grapheme);
    return {
      x: (footprint.minX + footprint.maxX) / 2,
      y: (footprint.minY + footprint.maxY) / 2,
    };
  }

  /**
   * Computes the top-center anchor point of the axis-aligned bounding box enclosing a rotated rectangle.
   *
   * @param minX Minimum X coordinate before rotation.
   * @param minY Minimum Y coordinate before rotation.
   * @param maxX Maximum X coordinate before rotation.
   * @param maxY Maximum Y coordinate before rotation.
   * @param angleDeg Rotation angle in degrees.
   * @returns Anchor point relative to the rectangle's rotation origin.
   */
  public calculateToolbarAnchor(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    angleDeg: number,
  ): Point2D {
    const radians = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const vertices = [
      { x: minX * cos - minY * sin, y: minX * sin + minY * cos },
      { x: maxX * cos - minY * sin, y: maxX * sin + minY * cos },
      { x: minX * cos - maxY * sin, y: minX * sin + maxY * cos },
      { x: maxX * cos - maxY * sin, y: maxX * sin + maxY * cos },
    ];

    const leftMost = Math.min(...vertices.map((vertex) => vertex.x));
    const rightMost = Math.max(...vertices.map((vertex) => vertex.x));
    const topMost = Math.min(...vertices.map((vertex) => vertex.y));

    return {
      x: (leftMost + rightMost) / 2,
      y: topMost,
    };
  }

  private getSpecEntry(grapheme: Grapheme): SpecEntry {
    switch (grapheme.type) {
      case 'handconf':
        return this.lookupEntry(this.handconfSpecs, grapheme.specId, 'handconf');
      case 'location':
        return this.lookupEntry(this.locationSpecs, grapheme.specId, 'location');
      case 'movement':
        return this.lookupEntry(this.movementSpecs, grapheme.specId, 'movement');
      case 'head':
        return this.headEntry;
      case 'plane':
        return this.planeEntry;
    }
  }

  private getAttachSpecEntry(attachmentId: number): SpecEntry {
    return this.lookupEntry(this.attachSpecs, attachmentId, 'attach');
  }

  private lookupEntry(map: KeyedSpecMap, specId: number, category: string): SpecEntry {
    const key = this.formatSpecKey(specId);
    const entry = map[key];
    if (!entry) {
      throw new Error(`Missing ${category} spec entry for ID ${specId} (key "${key}").`);
    }

    return entry;
  }
}
