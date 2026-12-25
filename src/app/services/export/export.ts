import { DOCUMENT } from '@angular/common';
import { Service, inject } from '@angular/core';
import { GraphemeSpecsService } from '../grapheme-specs/grapheme-specs';
import { type Grapheme } from '../grapheme-specs/grapheme.interface';
import { SignDocumentService } from '../sign-document/sign-document';
import { SvgAssetService } from '../svg-asset/svg-asset';
import { UndoRedoService } from '../undo/undo-redo';

// 2D affine transform matrix in SVG format: [a, b, c, d, e, f].
type Matrix = readonly [number, number, number, number, number, number];

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Generates standalone SVG exports natively using `DOMParser` and `XMLSerializer`
 * with resolved hex colors, exact affine transform matrices, and canonical z-order fidelity.
 */
@Service()
export class ExportService {
  private static readonly EXPORT_COLOR_STROKE = '#000000';
  private static readonly EXPORT_COLOR_MOVEMENT = '#ff0000';
  private static readonly EXPORT_MARGIN = 50;

  private readonly document = inject(DOCUMENT);
  private readonly signDocumentService = inject(SignDocumentService);
  private readonly specsService = inject(GraphemeSpecsService);
  private readonly svgAssetService = inject(SvgAssetService);
  private readonly undoRedoService = inject(UndoRedoService);

  private fileSaver: (svgMarkup: string, filename: string) => void = (svgMarkup, filename) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    this.document.body.appendChild(anchor);
    anchor.click();
    this.document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  /**
   * Overrides the download sink (useful for unit testing).
   *
   * @param saver Custom callback receiving serialized SVG markup and filename.
   */
  public setFileSaver(saver: (svgMarkup: string, filename: string) => void): void {
    this.fileSaver = saver;
  }

  /**
   * Replaces theme CSS custom properties in SVG markup with standalone export hex colors.
   *
   * @param svgMarkup Raw compiled SVG markup string.
   * @returns Markup with `--color-stroke` and `--color-movement` resolved to hex values.
   */
  public resolveExportColors(svgMarkup: string): string {
    return svgMarkup
      .replace(/var\(--color-stroke\)/g, ExportService.EXPORT_COLOR_STROKE)
      .replace(/var\(--color-movement\)/g, ExportService.EXPORT_COLOR_MOVEMENT);
  }

  /**
   * Builds a standalone SVG document string for the given graphemes (in exact render order).
   *
   * @param graphemes Graphemes to export; defaults to `SignDocumentService.graphemes()`.
   * @returns Serialized standalone SVG XML string.
   */
  public async buildSvgMarkup(graphemes?: readonly Grapheme[]): Promise<string> {
    const list = graphemes ?? this.signDocumentService.graphemes();
    const serializer = new XMLSerializer();

    if (list.length === 0) {
      const emptySvg = this.document.createElementNS(SVG_NS, 'svg');
      emptySvg.setAttribute('width', '0');
      emptySvg.setAttribute('height', '0');
      return serializer.serializeToString(emptySvg);
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const grapheme of list) {
      const bounds = this.specsService.calculateRotatedBoundsOnCanvas(grapheme);
      minX = Math.min(minX, bounds.minX);
      minY = Math.min(minY, bounds.minY);
      maxX = Math.max(maxX, bounds.maxX);
      maxY = Math.max(maxY, bounds.maxY);
    }

    const offsetX = Math.floor(minX - ExportService.EXPORT_MARGIN);
    const offsetY = Math.floor(minY - ExportService.EXPORT_MARGIN);
    const width = Math.ceil(maxX - minX + ExportService.EXPORT_MARGIN * 2);
    const height = Math.ceil(maxY - minY + ExportService.EXPORT_MARGIN * 2);

    const sources: string[] = [];
    for (const grapheme of list) {
      sources.push(this.specsService.getSvgSrc(grapheme));
      if (grapheme.type === 'head') {
        for (const attachmentId of grapheme.attachmentIds) {
          sources.push(this.specsService.getAttachmentSvgSrc(attachmentId));
        }
      }
    }

    await this.svgAssetService.preload(sources);

    const svgRoot = this.document.createElementNS(SVG_NS, 'svg');
    svgRoot.setAttribute('width', String(width));
    svgRoot.setAttribute('height', String(height));
    svgRoot.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const parser = new DOMParser();

    for (const grapheme of list) {
      const src = this.specsService.getSvgSrc(grapheme);
      const rawMarkup = this.svgAssetService.getCached(src);
      if (!rawMarkup) {
        throw new Error(`No cached SVG found for ${grapheme.type} at "${src}".`);
      }

      const centerOffset = this.specsService.getCenterOffset(grapheme);
      const rotationRad = (this.specsService.getRotation(grapheme) * Math.PI) / 180;
      const flipped = this.specsService.isFlipped(grapheme);
      const matrix = this.generateTransformMatrix(
        grapheme.x - offsetX,
        grapheme.y - offsetY,
        centerOffset.x,
        centerOffset.y,
        rotationRad,
        flipped,
      );

      const group = this.createTransformedGroup(rawMarkup, matrix, parser);
      group.setAttribute('data-grapheme-id', grapheme.id);
      svgRoot.appendChild(group);

      if (grapheme.type === 'head') {
        for (const attachmentId of grapheme.attachmentIds) {
          const attachSrc = this.specsService.getAttachmentSvgSrc(attachmentId);
          const rawAttachMarkup = this.svgAssetService.getCached(attachSrc);
          if (!rawAttachMarkup) {
            throw new Error(`No cached SVG found for attach ${attachmentId} at "${attachSrc}".`);
          }

          const attachOffset = this.specsService.getAttachmentCenterOffset(attachmentId);
          const attachMatrix = this.generateTransformMatrix(
            grapheme.x - offsetX,
            grapheme.y - offsetY,
            attachOffset.x,
            attachOffset.y,
            0,
            false,
          );

          const attachGroup = this.createTransformedGroup(rawAttachMarkup, attachMatrix, parser);
          attachGroup.setAttribute('data-attach-id', String(attachmentId));
          svgRoot.appendChild(attachGroup);
        }
      }
    }

    return serializer.serializeToString(svgRoot);
  }

  /**
   * Generates the SVG export, triggers download, and marks the undo stack as saved.
   *
   * @param graphemes Optional explicit list of graphemes to export.
   * @param filename Output filename (defaults to `'export.svg'`).
   */
  public async export(graphemes?: readonly Grapheme[], filename = 'export.svg'): Promise<void> {
    const svgMarkup = await this.buildSvgMarkup(graphemes);
    this.fileSaver(svgMarkup, filename);
    this.undoRedoService.markSaved();
  }

  private createTransformedGroup(rawMarkup: string, matrix: Matrix, parser: DOMParser): SVGGElement {
    const resolved = this.resolveExportColors(rawMarkup);
    const parsed = parser.parseFromString(resolved, 'image/svg+xml');
    const sourceRoot = parsed.documentElement;
    const group = this.document.createElementNS(SVG_NS, 'g');
    group.setAttribute('transform', `matrix(${matrix.join(' ')})`);

    for (const child of Array.from(sourceRoot.children)) {
      const localName = child.localName.toLowerCase();
      if ((localName === 'defs' || localName === 'metadata') && child.children.length === 0) {
        continue;
      }

      group.appendChild(this.document.importNode(child, true));
    }

    return group;
  }

  private createIdentity(): Matrix {
    return [1, 0, 0, 1, 0, 0];
  }

  private translateMatrix(dx: number, dy: number): Matrix {
    return [1, 0, 0, 1, dx, dy];
  }

  private rotateMatrix(angleRad: number): Matrix {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    return [cos, sin, -sin, cos, 0, 0];
  }

  private scaleMatrix(sx: number, sy: number): Matrix {
    return [sx, 0, 0, sy, 0, 0];
  }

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
    rotationRad: number,
    flipped: boolean,
  ): Matrix {
    const translateToOrigin = this.translateMatrix(-offsetX, -offsetY);
    const flipMatrix = flipped ? this.scaleMatrix(-1, 1) : this.createIdentity();
    const rotationMatrix = this.rotateMatrix(rotationRad);
    const translateToCenter = this.translateMatrix(centerX, centerY);

    return this.multiplyMatrices(
      translateToCenter,
      this.multiplyMatrices(
        rotationMatrix,
        this.multiplyMatrices(flipMatrix, translateToOrigin),
      ),
    );
  }
}
