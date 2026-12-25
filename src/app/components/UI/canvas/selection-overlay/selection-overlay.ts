import { Component, computed, inject } from '@angular/core';
import {
  PointerGesture,
  type GestureDragMoveEvent,
  type GestureDragStartEvent,
} from '../../../../directives/pointer-gesture';
import { GraphemeSpecsService } from '../../../../services/grapheme-specs/grapheme-specs';
import { type GraphemeId } from '../../../../services/grapheme-specs/grapheme.interface';
import { SelectionService } from '../../../../services/selection/selection';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { InlineSvg } from '../../../common/inline-svg/inline-svg';

interface SelectionBoxViewModel {
  readonly id: GraphemeId,
  readonly isMain: boolean,
  readonly topPx: number,
  readonly leftPx: number,
  readonly widthPx: number,
  readonly heightPx: number,
  readonly transformOrigin: string,
  readonly transform: string,
}

/**
 * Renders selection bounding boxes (pointer-transparent so overlapping front-layer graphemes
 * remain clickable) and the interactive rotation center marker for the main selection.
 */
@Component({
  selector: 'app-selection-overlay',
  imports: [InlineSvg, PointerGesture],
  templateUrl: './selection-overlay.html',
  styleUrl: './selection-overlay.scss',
})
export class SelectionOverlay {
  private readonly specsService = inject(GraphemeSpecsService);
  private readonly selectionService = inject(SelectionService);
  private readonly viewportService = inject(ViewportService);
  private readonly transformService = inject(TransformService);

  protected readonly boxes = computed<readonly SelectionBoxViewModel[]>(() => {
    const selected = this.selectionService.selectedGraphemes();
    const mainId = this.selectionService.mainSelectedId();
    const scale = this.viewportService.scale();

    return selected.map((grapheme) => {
      const footprint = this.specsService.getEffectiveMaxFootprint(grapheme);
      const centerOffset = this.specsService.getCenterOffset(grapheme);
      const canvasPoint = this.viewportService.graphemeToCanvas({ x: grapheme.x, y: grapheme.y });
      const flipped = this.specsService.isFlipped(grapheme);
      const rotatable = this.specsService.isRotatable(grapheme);
      const rotation = this.specsService.getRotation(grapheme);

      const widthPx = (footprint.right - footprint.left) * scale;
      const heightPx = (footprint.bottom - footprint.top) * scale;
      const originX = (flipped ? footprint.right : -footprint.left) * scale;
      const originY = centerOffset.y * scale;

      return {
        id: grapheme.id,
        isMain: grapheme.id === mainId,
        topPx: canvasPoint.y + footprint.top * scale,
        leftPx: canvasPoint.x - originX,
        widthPx,
        heightPx,
        transformOrigin: `${originX}px ${originY}px`,
        transform: rotatable ? `rotate(${rotation}deg)` : 'none',
      };
    });
  });

  protected readonly rotationCenter = computed(() => {
    const main = this.selectionService.mainSelectedGrapheme();
    if (!main || !this.specsService.isRotatable(main)) {
      return null;
    }

    const canvasPoint = this.viewportService.graphemeToCanvas({ x: main.x, y: main.y });
    return {
      id: main.id,
      top: `calc(${canvasPoint.y}px - 0.6875rem)`,
      left: `calc(${canvasPoint.x}px - 0.6875rem)`,
    };
  });

  private isPanningLocked = false;

  protected onCenterDragStart(event: GestureDragStartEvent, id: GraphemeId): void {
    const keepMulti = event.ctrlKey || event.metaKey || event.shiftKey;
    const started = this.transformService.startPointerMove(id, keepMulti);
    this.isPanningLocked = !started;
  }

  protected onCenterDragMove(event: GestureDragMoveEvent): void {
    if (this.isPanningLocked) {
      const scale = this.viewportService.scale();
      this.viewportService.panBy(event.dx / scale, event.dy / scale);
      return;
    }

    this.transformService.updatePointerMove(event.dx, event.dy);
  }

  protected onCenterDragEnd(): void {
    if (this.isPanningLocked) {
      this.isPanningLocked = false;
      return;
    }

    this.transformService.endPointerMove();
  }
}
