import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, Service, computed, inject, signal } from '@angular/core';
import { GraphemeSpecsService } from '../grapheme-specs/grapheme-specs';
import { type GraphemeId, type Point2D } from '../grapheme-specs/grapheme.interface';
import { SignDocumentService } from '../sign-document/sign-document';

/**
 * Manages the designer canvas camera (scale, world offsets, viewport rect),
 * coordinate space conversions, aspect-preserving resize adaptation, and smooth focus animations.
 */
@Service()
export class ViewportService {
  public static readonly MIN_SCALE = 0.001;
  public static readonly MAX_SCALE = 1000.0;
  public static readonly DEFAULT_PRINT_WIDTH = 2048;
  private static readonly LOOK_AT_DURATION_MS = 250;

  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly signDocumentService = inject(SignDocumentService);
  private readonly specsService = inject(GraphemeSpecsService);

  /** Zoom scale factor mapping world units to CSS pixels. */
  public readonly scale = signal<number>(1);

  /** World X coordinate aligned to the canvas left edge. */
  public readonly offsetX = signal<number>(0);

  /** World Y coordinate aligned to the canvas top edge. */
  public readonly offsetY = signal<number>(0);

  /** Bounding client rect of the live designer canvas element. */
  public readonly canvasRect = signal<DOMRectReadOnly | null>(null);

  /** World coordinate currently centered in the canvas viewport. */
  public readonly center = computed<Point2D>(() => {
    const rect = this.canvasRect();
    const scale = this.scale();
    const width = rect?.width ?? 0;
    const height = rect?.height ?? 0;

    return {
      x: this.offsetX() + width / 2 / scale,
      y: this.offsetY() + height / 2 / scale,
    };
  });

  private previousWidth = -1;
  private previousHeight = -1;
  private lookAtFrameId: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelLookAtAnimation();
    });
  }

  /**
   * Updates the tracked canvas rect and initializes or adapts the viewport scale to preserve the visible region.
   *
   * @param rect New bounding client rect of the canvas element.
   */
  public updateCanvasRect(rect: DOMRectReadOnly): void {
    const width = rect.width;
    const height = rect.height;
    const previousCenter = this.center();
    const hadPreviousSize = this.previousWidth > 0 && this.previousHeight > 0;

    this.canvasRect.set(rect);

    if (width <= 0 || height <= 0) {
      return;
    }

    if (!hadPreviousSize) {
      this.scale.set(this.clampScale(width / ViewportService.DEFAULT_PRINT_WIDTH));
    } else {
      const currentScale = this.scale();
      if (width < height) {
        const preservedWorldWidth = this.previousWidth / currentScale;
        this.scale.set(this.clampScale(width / preservedWorldWidth));
      } else {
        const preservedWorldHeight = this.previousHeight / currentScale;
        this.scale.set(this.clampScale(height / preservedWorldHeight));
      }

      this.setOffsetWithoutCancellingAnimation(
        previousCenter.x - width / 2 / this.scale(),
        previousCenter.y - height / 2 / this.scale(),
      );
    }

    this.previousWidth = width;
    this.previousHeight = height;
  }

  /**
   * Pans the viewport relative to its current position.
   *
   * @param dxWorld Horizontal pan delta in world units (positive drags content right, lowering `offsetX`).
   * @param dyWorld Vertical pan delta in world units (positive drags content down, lowering `offsetY`).
   */
  public panBy(dxWorld: number, dyWorld: number): void {
    this.cancelLookAtAnimation();
    this.panTo(this.offsetX() - dxWorld, this.offsetY() - dyWorld);
  }

  /**
   * Sets the world coordinate aligned to the canvas top-left corner.
   *
   * @param xWorld New world X offset.
   * @param yWorld New world Y offset.
   */
  public panTo(xWorld: number, yWorld: number): void {
    this.cancelLookAtAnimation();
    this.setOffsetWithoutCancellingAnimation(xWorld, yWorld);
  }

  /**
   * Centers the canvas viewport on the given world coordinate.
   *
   * @param xWorld Target center X in world units.
   * @param yWorld Target center Y in world units.
   */
  public panCenterTo(xWorld: number, yWorld: number): void {
    const rect = this.canvasRect();
    const width = rect?.width ?? 0;
    const height = rect?.height ?? 0;
    const scale = this.scale();
    this.panTo(xWorld - width / 2 / scale, yWorld - height / 2 / scale);
  }

  /**
   * Zooms the viewport around a client coordinate (or around the canvas center if omitted).
   *
   * @param scaleFactor Multiplicative zoom factor (`> 1` zooms in, `< 1` zooms out).
   * @param clientX Optional anchor X in client pixels.
   * @param clientY Optional anchor Y in client pixels.
   */
  public zoomAtClientPoint(scaleFactor: number, clientX?: number, clientY?: number): void {
    if (clientX === undefined || clientY === undefined || Number.isNaN(clientX) || Number.isNaN(clientY)) {
      this.zoomAtGraphemePoint(scaleFactor);
      return;
    }

    const anchor = this.clientToGrapheme({ x: clientX, y: clientY });
    this.zoomAtGraphemePoint(scaleFactor, anchor.x, anchor.y);
  }

  /**
   * Zooms the viewport around a world coordinate (or around the canvas center if omitted).
   *
   * @param scaleFactor Multiplicative zoom factor.
   * @param anchorX Optional anchor X in world units.
   * @param anchorY Optional anchor Y in world units.
   */
  public zoomAtGraphemePoint(scaleFactor: number, anchorX?: number, anchorY?: number): void {
    this.cancelLookAtAnimation();

    const currentScale = this.scale();
    if (
      (currentScale === ViewportService.MAX_SCALE && scaleFactor > 1) ||
      (currentScale === ViewportService.MIN_SCALE && scaleFactor < 1)
    ) {
      return;
    }

    const rawNextScale = currentScale * scaleFactor;
    let nextScale = this.clampScale(rawNextScale);
    if (!Number.isFinite(nextScale)) {
      const width = this.canvasRect()?.width ?? ViewportService.DEFAULT_PRINT_WIDTH;
      nextScale = this.clampScale(width / ViewportService.DEFAULT_PRINT_WIDTH);
    }

    const appliedFactor = nextScale / currentScale;
    const rect = this.canvasRect();
    const width = rect?.width ?? 0;
    const height = rect?.height ?? 0;

    if (anchorX === undefined || anchorY === undefined || Number.isNaN(anchorX) || Number.isNaN(anchorY)) {
      const currentCenter = this.center();
      this.scale.set(nextScale);
      this.setOffsetWithoutCancellingAnimation(
        currentCenter.x - width / 2 / nextScale,
        currentCenter.y - height / 2 / nextScale,
      );
    } else {
      const nextOffsetX = anchorX - (anchorX - this.offsetX()) / appliedFactor;
      const nextOffsetY = anchorY - (anchorY - this.offsetY()) / appliedFactor;
      this.scale.set(nextScale);
      this.setOffsetWithoutCancellingAnimation(nextOffsetX, nextOffsetY);
    }
  }

  /**
   * Focuses the camera on a target grapheme, zooming smoothly if the current scale differs substantially.
   *
   * @param id Target grapheme identifier.
   * @param animate Whether to animate the camera transition with cubic ease-out.
   */
  public lookAtGrapheme(id: GraphemeId, animate = true): void {
    const grapheme = this.signDocumentService.getById(id);
    const rect = this.canvasRect();
    if (!grapheme || !rect || rect.width <= 0 || rect.height <= 0) {
      return;
    }

    this.cancelLookAtAnimation();

    const rotatedCenter = this.specsService.calculateRotatedCenter(grapheme);
    const footprint = this.specsService.calculateRotatedFootprint(grapheme);
    const rotatedWidth = footprint.maxX - footprint.minX;
    const rotatedHeight = footprint.maxY - footprint.minY;

    let targetScale = rect.width > rect.height
      ? rect.width / rotatedWidth / 2
      : rect.height / rotatedHeight / 2;

    const currentScale = this.scale();
    if (
      !Number.isNaN(currentScale) &&
      currentScale / targetScale <= 4 &&
      currentScale / targetScale >= 0.25
    ) {
      targetScale = currentScale;
    }

    targetScale = this.clampScale(targetScale);
    const targetOffsetX = grapheme.x + rotatedCenter.x - rect.width / 2 / targetScale;
    const targetOffsetY = grapheme.y + rotatedCenter.y - rect.height / 2 / targetScale;

    if (!animate || !isPlatformBrowser(this.platformId) || typeof requestAnimationFrame !== 'function') {
      this.scale.set(targetScale);
      this.setOffsetWithoutCancellingAnimation(targetOffsetX, targetOffsetY);
      return;
    }

    const startOffsetX = this.offsetX();
    const startOffsetY = this.offsetY();
    const startScale = currentScale;
    let startTime = NaN;

    const step = (timestamp: number): void => {
      if (Number.isNaN(startTime)) {
        startTime = timestamp;
      }

      const elapsed = timestamp - startTime;
      const t = Math.min(elapsed / ViewportService.LOOK_AT_DURATION_MS, 1);
      const eased = 1 - Math.pow(1 - t, 3);

      this.scale.set(startScale + (targetScale - startScale) * eased);
      this.setOffsetWithoutCancellingAnimation(
        startOffsetX + (targetOffsetX - startOffsetX) * eased,
        startOffsetY + (targetOffsetY - startOffsetY) * eased,
      );

      if (elapsed < ViewportService.LOOK_AT_DURATION_MS) {
        this.lookAtFrameId = requestAnimationFrame(step);
      } else {
        this.lookAtFrameId = null;
        this.scale.set(targetScale);
        this.setOffsetWithoutCancellingAnimation(targetOffsetX, targetOffsetY);
      }
    };

    this.lookAtFrameId = requestAnimationFrame(step);
  }

  /**
   * Converts a world coordinate to canvas-local CSS pixel coordinates.
   *
   * @param point Point in grapheme/world units.
   * @returns Point in canvas CSS pixels.
   */
  public graphemeToCanvas(point: Point2D): Point2D {
    const scale = this.scale();
    return {
      x: (point.x - this.offsetX()) * scale,
      y: (point.y - this.offsetY()) * scale,
    };
  }

  /**
   * Converts a canvas-local CSS pixel coordinate to world coordinates.
   *
   * @param point Point in canvas CSS pixels.
   * @returns Point in grapheme/world units.
   */
  public canvasToGrapheme(point: Point2D): Point2D {
    const scale = this.scale();
    return {
      x: point.x / scale + this.offsetX(),
      y: point.y / scale + this.offsetY(),
    };
  }

  /**
   * Converts a world coordinate to browser viewport client coordinates.
   *
   * @param point Point in grapheme/world units.
   * @returns Point in client pixels.
   */
  public graphemeToClient(point: Point2D): Point2D {
    const rect = this.canvasRect();
    const canvasPoint = this.graphemeToCanvas(point);
    return {
      x: canvasPoint.x + (rect?.left ?? 0),
      y: canvasPoint.y + (rect?.top ?? 0),
    };
  }

  /**
   * Converts a browser viewport client coordinate to canvas-local CSS pixel coordinates.
   *
   * @param point Point in client pixels.
   * @returns Point in canvas CSS pixels.
   */
  public clientToCanvas(point: Point2D): Point2D {
    const rect = this.canvasRect();
    return {
      x: point.x - (rect?.left ?? 0),
      y: point.y - (rect?.top ?? 0),
    };
  }

  /**
   * Converts a browser viewport client coordinate to world coordinates.
   *
   * @param point Point in client pixels.
   * @returns Point in grapheme/world units.
   */
  public clientToGrapheme(point: Point2D): Point2D {
    return this.canvasToGrapheme(this.clientToCanvas(point));
  }

  /**
   * Checks whether a browser viewport client coordinate lies within the canvas bounds.
   *
   * @param clientX X coordinate in client pixels.
   * @param clientY Y coordinate in client pixels.
   * @returns `true` if the point lies inside the canvas rect.
   */
  public isClientPointOverCanvas(clientX: number, clientY: number): boolean {
    const rect = this.canvasRect();
    if (!rect) {
      return false;
    }

    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  /**
   * Cancels any active `lookAtGrapheme` animation frame.
   */
  public cancelLookAtAnimation(): void {
    if (this.lookAtFrameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.lookAtFrameId);
      this.lookAtFrameId = null;
    }
  }

  private setOffsetWithoutCancellingAnimation(xWorld: number, yWorld: number): void {
    this.offsetX.set(Number.isNaN(xWorld) ? 0 : xWorld);
    this.offsetY.set(Number.isNaN(yWorld) ? 0 : yWorld);
  }

  private clampScale(scale: number): number {
    return Math.min(Math.max(scale, ViewportService.MIN_SCALE), ViewportService.MAX_SCALE);
  }
}
