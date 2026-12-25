import { Component, computed, inject, input } from '@angular/core';
import {
  PointerGesture,
  type GestureDragMoveEvent,
  type GestureDragStartEvent,
  type GesturePinchMoveEvent,
  type GestureTapEvent,
} from '../../../../directives/pointer-gesture';
import { GraphemeSpecsService } from '../../../../services/grapheme-specs/grapheme-specs';
import { type Grapheme } from '../../../../services/grapheme-specs/grapheme.interface';
import { SelectionService } from '../../../../services/selection/selection';
import { TransformService } from '../../../../services/transform/transform';
import { ViewportService } from '../../../../services/viewport/viewport';
import { InlineSvg } from '../../../common/inline-svg/inline-svg';

interface AttachmentViewModel {
  readonly id: number,
  readonly src: string,
  readonly topPx: number,
  readonly leftPx: number,
  readonly transformOrigin: string,
  readonly transform: string,
}

/**
 * Renders a single grapheme (and its attachments, if `head`) inside an isolated stacking context
 * so DOM order directly controls exact z-order without leaking attachments across layers.
 */
@Component({
  selector: 'app-canvas-grapheme',
  imports: [InlineSvg, PointerGesture],
  templateUrl: './canvas-grapheme.html',
  styleUrl: './canvas-grapheme.scss',
})
export class CanvasGrapheme {
  private readonly specsService = inject(GraphemeSpecsService);
  private readonly viewportService = inject(ViewportService);
  private readonly selectionService = inject(SelectionService);
  private readonly transformService = inject(TransformService);

  /** Immutable domain grapheme to render. */
  public readonly grapheme = input.required<Grapheme>();

  protected readonly svgSrc = computed<string>(() => this.specsService.getSvgSrc(this.grapheme()));

  protected readonly graphemeStyle = computed(() => {
    const grapheme = this.grapheme();
    const scale = this.viewportService.scale();
    const offset = this.specsService.getCenterOffset(grapheme);
    const canvasPoint = this.viewportService.graphemeToCanvas({ x: grapheme.x, y: grapheme.y });
    const rotatable = this.specsService.isRotatable(grapheme);
    const flipped = this.specsService.isFlipped(grapheme);

    let transform = `scale(${scale})`;
    if (grapheme.type !== 'head') {
      if (rotatable && flipped) {
        transform = `rotate(${this.specsService.getRotation(grapheme)}deg) scale(${scale}) scaleX(-1)`;
      } else if (rotatable) {
        transform = `rotate(${this.specsService.getRotation(grapheme)}deg) scale(${scale})`;
      } else if (flipped) {
        transform = `scale(${scale}) scaleX(-1)`;
      }
    }

    return {
      topPx: canvasPoint.y - offset.y,
      leftPx: canvasPoint.x - offset.x,
      transformOrigin: `${offset.x}px ${offset.y}px`,
      transform,
    };
  });

  protected readonly headHitboxStyle = computed(() => {
    const grapheme = this.grapheme();
    if (grapheme.type !== 'head' || grapheme.attachmentIds.length === 0) {
      return null;
    }

    const scale = this.viewportService.scale();
    const canvasPoint = this.viewportService.graphemeToCanvas({ x: grapheme.x, y: grapheme.y });
    const footprint = this.specsService.getEffectiveMaxFootprint(grapheme);

    return {
      topPx: canvasPoint.y + footprint.top * scale,
      leftPx: canvasPoint.x + footprint.left * scale,
      widthPx: (footprint.right - footprint.left) * scale,
      heightPx: (footprint.bottom - footprint.top) * scale,
    };
  });

  protected readonly attachments = computed<readonly AttachmentViewModel[]>(() => {
    const grapheme = this.grapheme();
    if (grapheme.type !== 'head') {
      return [];
    }

    const scale = this.viewportService.scale();
    const canvasPoint = this.viewportService.graphemeToCanvas({ x: grapheme.x, y: grapheme.y });
    const transform = `scale(${scale})`;

    return grapheme.attachmentIds.map((attachmentId) => {
      const offset = this.specsService.getAttachmentCenterOffset(attachmentId);
      return {
        id: attachmentId,
        src: this.specsService.getAttachmentSvgSrc(attachmentId),
        topPx: canvasPoint.y - offset.y,
        leftPx: canvasPoint.x - offset.x,
        transformOrigin: `${offset.x}px ${offset.y}px`,
        transform,
      };
    });
  });

  private isPanningLocked = false;

  protected onDragStart(event: GestureDragStartEvent): void {
    if (this.transformService.isKeyboardModal()) {
      return;
    }

    const grapheme = this.grapheme();
    const keepMulti = event.ctrlKey || event.metaKey || event.shiftKey;
    const startedMove = this.transformService.startPointerMove(grapheme.id, keepMulti);
    this.isPanningLocked = !startedMove;
  }

  protected onDragMove(event: GestureDragMoveEvent): void {
    if (this.isPanningLocked) {
      const scale = this.viewportService.scale();
      this.viewportService.panBy(event.dx / scale, event.dy / scale);
      return;
    }

    this.transformService.updatePointerMove(event.dx, event.dy);
  }

  protected onDragEnd(): void {
    if (this.isPanningLocked) {
      this.isPanningLocked = false;
      return;
    }

    this.transformService.endPointerMove();
  }

  protected onTap(event: GestureTapEvent, attachmentId: number | null): void {
    if (this.transformService.isKeyboardModal()) {
      return;
    }

    const grapheme = this.grapheme();
    const previousMainId = this.selectionService.mainSelectedId();
    const isMulti = event.ctrlKey || event.metaKey || event.shiftKey;

    if (isMulti) {
      this.selectionService.toggleMultiSelect(grapheme.id);
    } else {
      this.selectionService.selectOnly(grapheme.id);
    }

    if (!isMulti && attachmentId !== null && grapheme.type === 'head') {
      // Only select/toggle an attachment when its parent head was already the main selection.
      if (previousMainId === grapheme.id) {
        const currentAttach = this.selectionService.selectedAttachmentId();
        this.selectionService.selectAttachment(
          grapheme.id,
          currentAttach === attachmentId ? null : attachmentId,
        );
      } else {
        this.selectionService.clearAttachment();
      }
    } else {
      this.selectionService.clearAttachment();
    }
  }

  protected onHold(): void {
    this.selectionService.toggleMultiSelect(this.grapheme().id);
  }

  protected onPinchMove(event: GesturePinchMoveEvent): void {
    if (this.transformService.mode() !== 'idle') {
      return;
    }

    const scale = this.viewportService.scale();
    this.viewportService.panBy(event.dx / scale, event.dy / scale);
    this.viewportService.zoomAtClientPoint(event.scaleFactor, event.centerX, event.centerY);
  }
}
