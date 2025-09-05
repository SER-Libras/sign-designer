import { Injectable } from '@angular/core';
import { GraphemesService } from './graphemes/graphemes.service';
import { SVG, Svg } from '@svgdotjs/svg.js';
import { Grapheme } from './graphemes/models/grapheme.model';
import { HandconfGrapheme } from './graphemes/models/handconf.model';
import { MovementGrapheme } from './graphemes/models/movement.model';
import { HeadGrapheme } from './graphemes/models/head.model';
import { LocationGrapheme } from './graphemes/models/location.model';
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

  constructor(private graphemesService: GraphemesService) { }

  public export(graphemes: Grapheme[] = []) {
    if (graphemes.length === 0) {
      graphemes = this.graphemesService.graphemes;
    }

    graphemes = graphemes.filter(grapheme => !grapheme.deleted)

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
    
    if (width === 0 || height === 0) {
      const svg = SVG().size(0, 0);
      this.saveFile(svg, 'export.svg');
      return;
    }

    const svg = SVG().size(width, height);
    const graphemeRequest: {type: 'handconf' | 'location' | 'movement' | 'plane' | 'attach' | 'head', id: number}[] = [];
    
    graphemes.forEach(grapheme => {
      if (grapheme instanceof HandconfGrapheme) {
        graphemeRequest.push({type: 'handconf', id: grapheme.id});
      } else if (grapheme instanceof MovementGrapheme) {
        graphemeRequest.push({type: 'movement', id: grapheme.id});
      } else if (grapheme instanceof LocationGrapheme) {
        graphemeRequest.push({type: 'location', id: grapheme.id});
      } else if (grapheme instanceof PlaneGrapheme) {
        graphemeRequest.push({type: 'plane', id: -1});
      } else if (grapheme instanceof HeadGrapheme) {
        graphemeRequest.push({type: 'head', id: -1});

        grapheme.attachs.forEach(attach => {
          graphemeRequest.push({type: 'attach', id: attach.id});
        });
      }
    });

    this.graphemesService.requestStreams(graphemeRequest).then(() => {
      graphemes.forEach((grapheme, index) => {
        let stream: string | undefined;
  
        if (grapheme instanceof HandconfGrapheme) {
          stream = this.graphemesService.handconfStreams[grapheme.id];
        } else if (grapheme instanceof MovementGrapheme) {
          stream = this.graphemesService.movementStreams[grapheme.id];
        } else if (grapheme instanceof LocationGrapheme) {
          stream = this.graphemesService.locationStreams[grapheme.id];
        } else if (grapheme instanceof PlaneGrapheme) {
          stream = this.graphemesService.planeStreams[0];
        } else if (grapheme instanceof HeadGrapheme) {
          stream = this.graphemesService.headStreams[0];
        }
  
        if (!stream) {
          throw new Error(`No stream found for ${grapheme.type} with id ${grapheme.id}`);
        };
  
        const group = svg.group();
        group.svg(stream);
  
        const flipped = grapheme instanceof HandconfGrapheme ? ((grapheme as HandconfGrapheme).styleData.flipped || false) : false;
        let rotation = 0;

        if (grapheme.rotatable) {
          if (grapheme instanceof HandconfGrapheme) {
            rotation = (grapheme as HandconfGrapheme).rotation;
          } else if (grapheme instanceof MovementGrapheme) {
            rotation = (grapheme as MovementGrapheme).rotation;
          } else if (grapheme instanceof PlaneGrapheme) {
            rotation = (grapheme as PlaneGrapheme).rotation;
          } else {
            throw new Error('Unhandled rotatable grapheme.');
          }
        }
  
        const matrix = this.generateTransformMatrix(
        grapheme.x - offsetX,
        grapheme.y - offsetY,
        grapheme.offsetX,
        grapheme.offsetY,
        rotation * (Math.PI / 180), // Convert to radians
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
          const attachStream = this.graphemesService.attachStreams[attach.id];
          
          if (!attachStream) {
            throw new Error(`No stream found for attach ${attach.id}`);
          };
  
          const attachGroup = svg.group();
          attachGroup.svg(attachStream);
  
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

  // Given the parameters:
  //   centerX, centerY: the position in the destination SVG where the center should be placed;
  //   offsetX, offsetY: the distance from the top-left of the source SVG to its center;
  //   rotation: the rotation angle (in radians);
  //   flipped: a boolean indicating whether to perform a horizontal flip relative to the original (unrotated) orientation,
  // this function generates the transform matrix.
  private generateTransformMatrix(
    centerX: number,
    centerY: number,
    offsetX: number,
    offsetY: number,
    rotation: number,
    flipped: boolean
  ): Matrix {
    // Step 1: Translate the element so that its center (offsetX, offsetY) moves to the origin.
    const translateToOrigin = this.translateMatrix(-offsetX, -offsetY);

    // Step 2: If the element is to be flipped, perform a horizontal flip.
    // Note: The flip is applied in the element’s original coordinate system.
    const flipMatrix = flipped ? this.scaleMatrix(-1, 1) : this.createIdentity();

    // Step 3: Apply the rotation.
    const rotationMatrix = this.rotateMatrix(rotation);

    // Step 4: Translate so that the center moves to (centerX, centerY).
    const translateToCenter = this.translateMatrix(centerX, centerY);

    // Compose the transformations. Because matrix multiplication is not commutative,
    // the order of operations is important.
    // The overall transformation is:
    //   T(center) * R(rotation) * (flip ? S(-1,1) : I) * T(-offset)
    const combinedMatrix = this.multiplyMatrices(
      translateToCenter,
      this.multiplyMatrices(
        rotationMatrix,
        this.multiplyMatrices(flipMatrix, translateToOrigin)
      )
    );

    return combinedMatrix;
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
