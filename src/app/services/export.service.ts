import { Injectable } from '@angular/core';
import { GraphemesService } from './graphemes/graphemes.service';
import { SvgAssetService } from './svg-asset.service';
import { SVG, Svg } from '@svgdotjs/svg.js';
import { Grapheme } from './graphemes/models/grapheme.model';
import { HandconfGrapheme } from './graphemes/models/handconf.model';
import { MovementGrapheme } from './graphemes/models/movement.model';
import { HeadGrapheme } from './graphemes/models/head.model';
import { PlaneGrapheme } from './graphemes/models/plane.model';

// Define a type alias for a 2D affine transform matrix in SVG format:
// [ a, b, c, d, e, f ] corresponds to the matrix:
// [ a  c  e ]
// [ b  d  f ]
// [ 0  0  1 ]
type Matrix = [number, number, number, number, number, number];

@Injectable({
  providedIn: 'root'
})
export class ExportService {
  private static readonly EXPORT_COLOR_STROKE = '#000000';
  private static readonly EXPORT_COLOR_MOVEMENT = '#ff0000';

  constructor(
    private graphemesService: GraphemesService,
    private svgAssetService: SvgAssetService
  ) { }

  public resolveExportColors(svgMarkup: string): string {
    return svgMarkup
      .replace(/var\(--color-stroke\)/g, ExportService.EXPORT_COLOR_STROKE)
      .replace(/var\(--color-movement\)/g, ExportService.EXPORT_COLOR_MOVEMENT);
  }

  public export(graphemes: Grapheme[] = []) {
    if (graphemes.length === 0) {
      graphemes = this.graphemesService.graphemes;
    }

    graphemes = graphemes.filter(grapheme => !grapheme.deleted);

    const margin = 50;

    let smallestX = Infinity;
    let smallestY = Infinity;
    let largestX = -Infinity;
    let largestY = -Infinity;

    let offsetX: number = NaN;
    let offsetY: number = NaN;

    let width: number = 0;
    let height: number = 0;

    // Find the smallest x and y values in the rotated grapheme and calculate the offset
    graphemes.forEach(grapheme => {
      const footprint = this.graphemesService.calculateRotatedGraphemeFootprintOnCanvas(grapheme);

      if (footprint.minX < smallestX) {
        smallestX = footprint.minX;
        offsetX = smallestX - margin;
      }

      if (footprint.minY < smallestY) {
        smallestY = footprint.minY;
        offsetY = smallestY - margin;
      }
    });

    // Find the largest x and y values in the rotated grapheme and calculate the width and height of the SVG
    graphemes.forEach(grapheme => {
      const footprint = this.graphemesService.calculateRotatedGraphemeFootprintOnCanvas(grapheme);
      
      if (footprint.maxX > largestX) {
        largestX = footprint.maxX;
        width = largestX - smallestX + margin * 2;
      }

      if (footprint.maxY > largestY) {
        largestY = footprint.maxY;
        height = largestY - smallestY + margin * 2;
      }
    });

    height = Math.ceil(height);
    width = Math.ceil(width);
    offsetX = Math.floor(offsetX);
    offsetY = Math.floor(offsetY);
    
    if (width === 0 || height === 0) {
      const svg = SVG().size(0, 0);
      this.saveFile(svg, 'export.svg');
      return;
    }

    const svg = SVG().size(width, height);
    const srcsToFetch: string[] = [];
    
    graphemes.forEach(grapheme => {
      srcsToFetch.push(grapheme.src);
      if (grapheme instanceof HeadGrapheme) {
        grapheme.attachs.forEach(attach => {
          srcsToFetch.push(attach.src);
        });
      }
    });

    this.svgAssetService.preload(srcsToFetch).then(() => {
      graphemes.forEach((grapheme) => {
        const rawStream = this.svgAssetService.getCached(grapheme.src);
        if (!rawStream) {
          throw new Error(`No stream found for ${grapheme.type} with src ${grapheme.src}`);
        }
  
        const group = svg.group();
        group.svg(this.resolveExportColors(rawStream));
  
        const flipped = (grapheme instanceof HandconfGrapheme || grapheme instanceof MovementGrapheme)
          ? (grapheme.styleData.flipped || false)
          : false;
        let rotation = 0;

        if (grapheme.rotatable) {
          if (grapheme instanceof HandconfGrapheme) {
            rotation = grapheme.rotation;
          } else if (grapheme instanceof MovementGrapheme) {
            rotation = grapheme.rotation;
          } else if (grapheme instanceof PlaneGrapheme) {
            rotation = grapheme.rotation;
          } else {
            throw new Error('Unhandled rotatable grapheme.');
          }
        }
  
        const matrix = this.generateTransformMatrix(
          grapheme.x - offsetX,
          grapheme.y - offsetY,
          grapheme.offsetX,
          grapheme.offsetY,
          rotation * (Math.PI / 180),
          flipped
        );
  
        group.transform({
          a: matrix[0],
          b: matrix[1],
          c: matrix[2],
          d: matrix[3],
          e: matrix[4],
          f: matrix[5]
        });
  
        // Handle attaches for HeadGrapheme
        if (grapheme instanceof HeadGrapheme) {
          grapheme.attachs.forEach(attach => {
            const rawAttachStream = this.svgAssetService.getCached(attach.src);
            
            if (!rawAttachStream) {
              throw new Error(`No stream found for attach ${attach.id}`);
            }
    
            const attachGroup = svg.group();
            attachGroup.svg(this.resolveExportColors(rawAttachStream));
    
            const attachMatrix = this.generateTransformMatrix(
              grapheme.x - offsetX,
              grapheme.y - offsetY,
              attach.offsetX,
              attach.offsetY,
              0,
              false
            );
    
            attachGroup.transform({
              a: attachMatrix[0],
              b: attachMatrix[1],
              c: attachMatrix[2],
              d: attachMatrix[3],
              e: attachMatrix[4],
              f: attachMatrix[5]
            });
          });
        }
      });
  
      this.saveFile(svg, 'export.svg');
    });
  }

  // Create the identity matrix.
  private createIdentity(): Matrix {
    return [1, 0, 0, 1, 0, 0];
  }

  // Create a translation matrix that translates by (dx, dy).
  private translateMatrix(dx: number, dy: number): Matrix {
    return [1, 0, 0, 1, dx, dy];
  }

  // Create a rotation matrix for a rotation by 'angle' radians.
  private rotateMatrix(angle: number): Matrix {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [cos, sin, -sin, cos, 0, 0];
  }

  // Create a scaling matrix that scales by (sx, sy).
  private scaleMatrix(sx: number, sy: number): Matrix {
    return [sx, 0, 0, sy, 0, 0];
  }

  // Multiply two matrices. The multiplication is defined so that the resulting
  // transform is equivalent to applying m2 first, then m1.
  private multiplyMatrices(m1: Matrix, m2: Matrix): Matrix {
    const [a1, b1, c1, d1, e1, f1] = m1;
    const [a2, b2, c2, d2, e2, f2] = m2;
    return [
      a1 * a2 + c1 * b2,
      b1 * a2 + d1 * b2,
      a1 * c2 + c1 * d2,
      b1 * c2 + d1 * d2,
      a1 * e2 + c1 * f2 + e1,
      b1 * e2 + d1 * f2 + f1,
    ];
  }

  private generateTransformMatrix(
    centerX: number,
    centerY: number,
    offsetX: number,
    offsetY: number,
    rotation: number,
    flipped: boolean
  ): Matrix {
    const translateToOrigin = this.translateMatrix(-offsetX, -offsetY);
    const flipMatrix = flipped ? this.scaleMatrix(-1, 1) : this.createIdentity();
    const rotationMatrix = this.rotateMatrix(rotation);
    const translateToCenter = this.translateMatrix(centerX, centerY);

    return this.multiplyMatrices(
      translateToCenter,
      this.multiplyMatrices(
        rotationMatrix,
        this.multiplyMatrices(flipMatrix, translateToOrigin)
      )
    );
  }

  private saveFile(svg: Svg, filename: string = 'export.svg') {
    const svgData = svg.svg();
    const blob = new Blob([svgData], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
