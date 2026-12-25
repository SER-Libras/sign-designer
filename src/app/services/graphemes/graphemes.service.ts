import { Injectable } from '@angular/core';
import handconfSpec from '../../../assets/params/handconf/spec.json';
import locationSpec from '../../../assets/params/location/spec.json';
import movementSpec from '../../../assets/params/movement/spec.json';
import attachSpec from '../../../assets/params/attach/spec.json';
import headSpec from '../../../assets/params/head/spec.json';
import planeSpec from '../../../assets/params/plane/spec.json';
import paramsConfig from '../../../assets/params/config.json';
import { Grapheme } from './models/grapheme.model';
import { HandconfGrapheme } from './models/handconf.model';
import { LocationGrapheme } from './models/location.model';
import { HeadGrapheme } from './models/head.model';
import { MovementGrapheme } from './models/movement.model';
import { PlaneGrapheme } from './models/plane.model';
import { SvgAssetService } from '../svg-asset.service';

export interface LocationAddItem {
  type: 'location' | 'head';
  attachs: number[];
  id: number;
  icon: string;
}

export interface FaceexpAddItem {
  attachs: number[];
  icon: string;
}

@Injectable({
  providedIn: 'root'
})
export class GraphemesService {
  constructor(private readonly svgAssetService: SvgAssetService) { }

  public getHandconfSpec() {
    return handconfSpec;
  }

  public getLocationSpec() {
    return locationSpec;
  }

  public getHeadSpec() {
    return headSpec;
  }

  public getAttachSpec() {
    return attachSpec;
  }

  public getMovementSpec() {
    return movementSpec;
  }

  public getPlaneSpec() {
    return planeSpec;
  }

  public getConfig() {
    return paramsConfig;
  }

  public graphemes: Grapheme[] = [];

  public addHandconfGrapheme(id: number, x: number = 0, y: number = 0, rotation: number = 0, flipped: boolean = false, round: boolean = true) {
    this.graphemes.push(new HandconfGrapheme(id, round ? Math.round(x) : x, round ? Math.round(y) : y, this, round ? Math.round(rotation) : rotation, flipped));
  }

  public addLocationGrapheme(id: number, x: number = 0, y: number = 0, round: boolean = true) {
    this.graphemes.push(new LocationGrapheme(id, round ? Math.round(x) : x, round ? Math.round(y) : y, this));
  }

  public addHeadGrapheme(x: number = 0, y: number = 0, round: boolean = true) {
    this.graphemes.push(new HeadGrapheme(x, y, this, round));
  }

  public addMovementGrapheme(id: number, x: number = 0, y: number = 0, rotation: number = 0, flipped: boolean = false, round: boolean = true) {
    this.graphemes.push(new MovementGrapheme(id, x, y, this, rotation, flipped, round));
  }

  public addPlaneGrapheme(x: number = 0, y: number = 0, rotation: number = 0, round: boolean = true) {
    this.graphemes.push(new PlaneGrapheme(x, y, this, rotation, round));
  }

  public deleteGrapheme(index: number) {
    this.graphemes[index].deleted = true;
  }

  public getHandconfGraphemes(): ({id: number, src: string})[] {
    const handconfSpecKeys: string[] = Object.keys(handconfSpec);

    const handconfInfo: {id: number, src: string}[] = handconfSpecKeys.map((key: string) => {
      return {
        id: parseInt(key, 10),
        src: `assets/params/handconf/${key}.svg`
      };
    });

    return handconfInfo.sort((a, b) => a.id - b.id);
  }
  
  public getAttachs(): ({id: number, src: string})[] {
    const attachSpecKeys: string[] = Object.keys(attachSpec);

    const attachInfo: {id: number, src: string}[] = attachSpecKeys.map((key: string) => {
      return {
        id: parseInt(key, 10),
        src: `assets/params/precomposed/attach/${key}.svg`
      };
    });

    return attachInfo.sort((a, b) => a.id - b.id);
  }

  public getMovementGraphemes(): ({id: number, src: string})[] {
    const movementSpecKeys: string[] = Object.keys(movementSpec);
    const precomposedMovements = paramsConfig.precomposed.movement as Record<string, unknown>;

    const movementInfo: {id: number, src: string}[] = movementSpecKeys.map((key: string) => {
      const hasPrecomposed = Object.prototype.hasOwnProperty.call(precomposedMovements, key);
      return {
        id: parseInt(key, 10),
        src: hasPrecomposed
          ? `assets/params/precomposed/movement/${key}.svg`
          : `assets/params/movement/${key}.svg`
      };
    });

    return movementInfo.sort((a, b) => a.id - b.id);
  }

  public getGraphemeIconSrc(grapheme: Grapheme): string {
    if (grapheme.type === 'movement') {
      const key = grapheme.idNumberToKey(grapheme.id);
      const precomposedMovements = paramsConfig.precomposed.movement as Record<string, unknown>;
      if (Object.prototype.hasOwnProperty.call(precomposedMovements, key)) {
        return `assets/params/precomposed/movement/${key}.svg`;
      }
    }
    return grapheme.src;
  }

  public getLocationFlipPartner(id: number): number | null {
    for (const pair of paramsConfig.graphemeRules.location.flipPairs) {
      if (pair[0] === id) {
        return pair[1];
      }
      if (pair[1] === id) {
        return pair[0];
      }
    }
    return null;
  }

  public isLocationPrimaryOrientation(id: number): boolean {
    return paramsConfig.graphemeRules.location.flipPairs.some((pair) => pair[0] === id);
  }

  public calculateRotatedGraphemeFootprint(grapheme: Grapheme): { minX: number, minY: number, maxX: number, maxY: number } {
    if (grapheme.rotatable) {
      const angle = grapheme.rotation;
      const flipped = grapheme.flippable && grapheme.type !== 'location' ? Boolean(grapheme.styleData.flipped) : false;
      const footprint = grapheme.getMaxFootprint();
  
      const effectiveFootprint = {
        minX: (flipped ? -footprint.right : footprint.left),
        minY: footprint.top,
        maxX: (flipped ? -footprint.left : footprint.right),
        maxY: footprint.bottom
      };
  
      const cos = Math.cos(angle * Math.PI / 180);
      const sin = Math.sin(angle * Math.PI / 180);
  
      const vertices = [
        { x: effectiveFootprint.minX * cos - effectiveFootprint.minY * sin, y: effectiveFootprint.minX * sin + effectiveFootprint.minY * cos },
        { x: effectiveFootprint.maxX * cos - effectiveFootprint.minY * sin, y: effectiveFootprint.maxX * sin + effectiveFootprint.minY * cos },
        { x: effectiveFootprint.minX * cos - effectiveFootprint.maxY * sin, y: effectiveFootprint.minX * sin + effectiveFootprint.maxY * cos },
        { x: effectiveFootprint.maxX * cos - effectiveFootprint.maxY * sin, y: effectiveFootprint.maxX * sin + effectiveFootprint.maxY * cos }
      ];
  
      return {
        minX: Math.min(vertices[0].x, vertices[1].x, vertices[2].x, vertices[3].x),
        minY: Math.min(vertices[0].y, vertices[1].y, vertices[2].y, vertices[3].y),
        maxX: Math.max(vertices[0].x, vertices[1].x, vertices[2].x, vertices[3].x),
        maxY: Math.max(vertices[0].y, vertices[1].y, vertices[2].y, vertices[3].y)
      };
    } else {
      const footprint = grapheme instanceof HeadGrapheme
        ? grapheme.getEffectiveMaxFootprint()
        : grapheme.getMaxFootprint();

      return {
        minX: footprint.left,
        minY: footprint.top,
        maxX: footprint.right,
        maxY: footprint.bottom
      };
    }
  }

  public calculateRotatedGraphemeCorners(grapheme: Grapheme): { topLeft: { x: number, y: number }, topRight: { x: number, y: number }, bottomLeft: { x: number, y: number }, bottomRight: { x: number, y: number } } {
    const angle = grapheme.rotatable ? grapheme.rotation : 0;
    const flipped = grapheme.flippable && grapheme.type !== 'location' ? Boolean(grapheme.styleData.flipped) : false;
    const footprint = grapheme.getMaxFootprint();

    const effectiveFootprint = {
      minX: (flipped ? -footprint.right : footprint.left),
      minY: footprint.top,
      maxX: (flipped ? -footprint.left : footprint.right),
      maxY: footprint.bottom
    };

    const cos = Math.cos(angle * Math.PI / 180);
    const sin = Math.sin(angle * Math.PI / 180);

    return {
      topLeft: { x: grapheme.x + effectiveFootprint.minX * cos - effectiveFootprint.minY * sin, y: grapheme.y + effectiveFootprint.minX * sin + effectiveFootprint.minY * cos },
      topRight: { x: grapheme.x + effectiveFootprint.maxX * cos - effectiveFootprint.minY * sin, y: grapheme.y + effectiveFootprint.maxX * sin + effectiveFootprint.minY * cos },
      bottomLeft: { x: grapheme.x + effectiveFootprint.minX * cos - effectiveFootprint.maxY * sin, y: grapheme.y + effectiveFootprint.minX * sin + effectiveFootprint.maxY * cos },
      bottomRight: { x: grapheme.x + effectiveFootprint.maxX * cos - effectiveFootprint.maxY * sin, y: grapheme.y + effectiveFootprint.maxX * sin + effectiveFootprint.maxY * cos }
    };
  }

  public calculateRotatedGraphemeFootprintOnCanvas(grapheme: Grapheme): { minX: number, minY: number, maxX: number, maxY: number } {
    if (grapheme instanceof HeadGrapheme) {
      const footprint = grapheme.getEffectiveMaxFootprint();

      return {
        minX: footprint.left + grapheme.x,
        minY: footprint.top + grapheme.y,
        maxX: footprint.right + grapheme.x,
        maxY: footprint.bottom + grapheme.y
      };
    } else {
      const corners = this.calculateRotatedGraphemeCorners(grapheme);
  
      return {
        minX: Math.min(corners.topLeft.x, corners.topRight.x, corners.bottomLeft.x, corners.bottomRight.x),
        minY: Math.min(corners.topLeft.y, corners.topRight.y, corners.bottomLeft.y, corners.bottomRight.y),
        maxX: Math.max(corners.topLeft.x, corners.topRight.x, corners.bottomLeft.x, corners.bottomRight.x),
        maxY: Math.max(corners.topLeft.y, corners.topRight.y, corners.bottomLeft.y, corners.bottomRight.y)
      };
    }
  }

  public calculateRotatedGraphemeCenter(grapheme: Grapheme): { x: number, y: number } {
    const rotatedFootprint = this.calculateRotatedGraphemeFootprint(grapheme);

    return {
      x: (rotatedFootprint.minX + rotatedFootprint.maxX) / 2,
      y: (rotatedFootprint.minY + rotatedFootprint.maxY) / 2
    };
  }

  public getSvgStream(src: string): Promise<string> {
    return this.svgAssetService.getSvg(src);
  }

  public static readonly locationAddList: LocationAddItem[] = paramsConfig.precomposed.locationAddList.map((entry) => {
    const type = entry.type as 'location' | 'head';
    let icon: string;
    if ('precomposedId' in entry && entry.precomposedId) {
      icon = `assets/params/precomposed/location/${entry.precomposedId}.svg`;
    } else if (type === 'location') {
      icon = `assets/params/location/${String(entry.id).padStart(2, '0')}.svg`;
    } else {
      icon = 'assets/params/head/head.svg';
    }
    return {
      type,
      attachs: entry.attachs,
      id: entry.id,
      icon,
    };
  });

  public static readonly faceexpAddList: FaceexpAddItem[] = paramsConfig.precomposed.faceexpAddList.map((entry) => ({
    attachs: entry.attachs,
    icon: `assets/params/precomposed/faceexp/${entry.precomposedId}.svg`,
  }));
}
